const express = require('express');
const { runSimulation, keyPlayerImpact } = require('../engine/monte-carlo');
const { getTeam, getVenue, saveSimulation, listSimulations, readHistorical } = require('../utils/storage');
const { summarizeH2H } = require('../engine/h2h-weights');
const { resolveCode } = require('../utils/team-names');

const router = express.Router();

function buildH2H(teamA, teamB) {
  const matches = [];
  for (const year of [2018, 2022]) {
    const data = readHistorical(year);
    if (!data?.matches) continue;
    for (const m of data.matches) {
      const c1 = resolveCode(m.team1);
      const c2 = resolveCode(m.team2);
      if (!c1 || !c2) continue;
      if ([teamA, teamB].includes(c1) && [teamA, teamB].includes(c2)) {
        matches.push({
          teamA: c1, teamB: c2,
          scoreA: m.score?.ft?.[0] ?? 0,
          scoreB: m.score?.ft?.[1] ?? 0,
          date: m.date,
        });
      }
    }
  }
  return { matches, formA: [], formB: [] };
}

router.post('/', (req, res, next) => {
  try {
    const {
      teamA, teamB, venueId, iterations = 1000, stage = 'group',
      impact = true, formationA, formationB,
    } = req.body || {};
    if (!teamA || !teamB) return res.status(400).json({ error: 'teamA and teamB required' });

    const a = getTeam(teamA);
    const b = getTeam(teamB);
    if (!a || !b) return res.status(404).json({ error: 'team not found' });
    const venue = venueId ? getVenue(venueId) : null;
    const h2h = buildH2H(teamA.toUpperCase(), teamB.toUpperCase());

    const simOpts = { iterations, stage, formationA, formationB };
    const result = runSimulation(a, b, venue, h2h, simOpts);
    result.h2h = summarizeH2H(h2h.matches, teamA.toUpperCase(), teamB.toUpperCase());

    if (impact) {
      result.keyPlayers = keyPlayerImpact(a, b, venue, h2h, result, simOpts);
    }

    const saved = saveSimulation(result);
    res.json(saved);
  } catch (e) { next(e); }
});

router.get('/history', (_req, res) => {
  const items = listSimulations().slice(0, 50).map(s => ({
    id: s.id,
    timestamp: s.timestamp,
    teamA: s.teamA, teamB: s.teamB,
    drawPct: s.drawPct,
    mostLikelyScore: s.mostLikelyScore,
    venue: s.venue,
  }));
  res.json(items);
});

module.exports = router;
