const express = require('express');
const axios = require('axios');
const { listTeams, getTeam, saveTeam } = require('../utils/storage');
const { defaultPlayer } = require('../utils/player-schema');
const { fetchAllSquads } = require('../utils/wikipedia-squads');

const router = express.Router();

// ---- predicted squad (for nations that haven't announced yet) --------------
const PREDICT_CACHE = new Map();
const PREDICT_TTL = 60 * 60 * 1000; // 1 hour
const POS_MAP = { Goalkeeper: 'GK', Defender: 'DF', Midfielder: 'MF', Attacker: 'FW' };

router.get('/', (_req, res) => {
  const teams = listTeams().map(t => ({
    code: t.code,
    name: t.name,
    group: t.group,
    flag: t.flag,
    iso: t.iso,
    squad_count: (t.squad || []).length,
  }));
  res.json(teams);
});

router.get('/:code', (req, res) => {
  const team = getTeam(req.params.code);
  if (!team) return res.status(404).json({ error: 'team not found' });
  res.json(team);
});

// Sync roster from Wikipedia's "2026 FIFA World Cup squads" page (free, no key).
// Replaces the squad with the currently-published list for this team.
router.post('/:code/sync', async (req, res, next) => {
  try {
    const team = getTeam(req.params.code);
    if (!team) return res.status(404).json({ error: 'team not found' });

    let squads;
    try {
      squads = await fetchAllSquads();
    } catch (e) {
      return res.status(502).json({ error: `Wikipedia upstream: ${e.message}` });
    }

    const players = squads[team.code];
    if (!players || !players.length) {
      return res.status(404).json({
        error: `Wikipedia has no squad for ${team.name} yet — final squads are published as teams announce them.`,
      });
    }

    const squadType = players.length <= 28 ? 'final' : 'preliminary';
    team.squad = players;
    team.meta = {
      ...(team.meta || {}),
      squad_source: 'wikipedia',
      squad_type: squadType,
      squad_imported_at: new Date().toISOString(),
    };
    saveTeam(team);
    res.json({ ok: true, synced: players.length, squad_type: squadType, squad_size: players.length, team });
  } catch (e) { next(e); }
});

// Predicted squad — for nations yet to announce. Uses the current national-team
// call-up from API-Football (reflects recent selections / past results).
router.get('/:code/predicted', async (req, res, next) => {
  try {
    const team = getTeam(req.params.code);
    if (!team) return res.status(404).json({ error: 'team not found' });

    const cached = PREDICT_CACHE.get(team.code);
    if (cached && Date.now() - cached.at < PREDICT_TTL) return res.json(cached.data);

    const key = process.env.API_FOOTBALL_KEY;
    if (!key || key === 'your_free_key_here') {
      return res.status(400).json({ error: 'API_FOOTBALL_KEY not configured' });
    }
    const headers = { 'x-apisports-key': key };

    const td = await axios.get('https://v3.football.api-sports.io/teams', {
      params: { search: team.name.slice(0, 30) }, headers, timeout: 15000,
    });
    const nat = (td.data.response || []).find(x => x.team?.national === true);
    if (!nat) return res.status(404).json({ error: `No national team found for ${team.name}` });

    const sd = await axios.get('https://v3.football.api-sports.io/players/squads', {
      params: { team: nat.team.id }, headers, timeout: 15000,
    });
    const players = (sd.data.response?.[0]?.players || []).map(p => ({
      name: p.name,
      age: p.age || null,
      position: POS_MAP[p.position] || 'MF',
      shirt_number: p.number || null,
      photo: p.photo || null,
      api_football_id: p.id || null,
      predicted: true,
    }));

    const out = {
      ok: true, code: team.code, name: team.name,
      source: 'API-Football national-team call-up',
      count: players.length, squad: players,
    };
    PREDICT_CACHE.set(team.code, { at: Date.now(), data: out });
    res.json(out);
  } catch (e) { next(e); }
});

router.put('/:code/player', (req, res) => {
  const team = getTeam(req.params.code);
  if (!team) return res.status(404).json({ error: 'team not found' });
  team.squad = team.squad || [];
  const incoming = defaultPlayer(req.body);
  const idx = team.squad.findIndex(p => p.id === incoming.id);
  if (idx >= 0) team.squad[idx] = { ...team.squad[idx], ...incoming };
  else team.squad.push(incoming);
  saveTeam(team);
  res.json({ ok: true, player: incoming, team });
});

router.delete('/:code/player/:id', (req, res) => {
  const team = getTeam(req.params.code);
  if (!team) return res.status(404).json({ error: 'team not found' });
  const before = (team.squad || []).length;
  team.squad = (team.squad || []).filter(p => p.id !== req.params.id);
  saveTeam(team);
  res.json({ ok: true, removed: before - team.squad.length, team });
});

module.exports = router;
