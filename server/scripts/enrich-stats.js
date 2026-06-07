#!/usr/bin/env node
// Enrich players with REAL 2023-2025 club stats from API-Football.
//
// Strategy: API-Football's /players/profiles IDs don't work in the stats
// endpoint, so this resolves each player's CLUB to a team ID and pulls the
// whole club roster per season (/players?team=&season=) — every player in that
// response carries valid stats. One club call covers all its squad players.
//
//   npm run enrich:players          → process every club (Pro tier)
//   npm run enrich:players 20       → limit to N clubs (useful on a free key)
//
// Writes player.real_stats — the engine prefers it automatically (with a guard
// so empty/partial results never override the estimate harmfully). Re-run after
// importing newly-announced squads to cover the new players.

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const axios = require('axios');
const { listTeams, saveTeam } = require('../utils/storage');

const KEY = process.env.API_FOOTBALL_KEY;
const BASE = 'https://v3.football.api-sports.io';
const SEASONS = [2023, 2024, 2025]; // last 3 seasons — "recent form"
const THROTTLE_MS = 600;            // Pro tier (~300 req/min) — gentle pacing

const sleep = ms => new Promise(r => setTimeout(r, ms));
let callCount = 0;

function norm(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
}

async function apiGet(endpoint, params, retried = false) {
  await sleep(THROTTLE_MS);
  callCount++;
  let data;
  try {
    ({ data } = await axios.get(BASE + endpoint, {
      params, headers: { 'x-apisports-key': KEY }, timeout: 15000,
    }));
  } catch (e) {
    if (e.response?.status === 429 && !retried) {
      console.log('    (429 rate-limit — waiting 65s)');
      await sleep(65000);
      return apiGet(endpoint, params, true);
    }
    throw e;
  }
  const errs = data.errors;
  if (errs && !Array.isArray(errs) && (errs.requests || errs.rateLimit || errs.token || errs.plan)) {
    throw new Error('API daily limit/plan reached: ' + JSON.stringify(errs));
  }
  return data;
}

// generic club-type words that add no matching signal
const STOP = new Set(['fc', 'cf', 'sc', 'ac', 'afc', 'club', 'de', 'the', 'cd', 'ca', 'fk', 'sk', 'if', 'us', 'as', 'ss', 'rc']);

function clubTokens(name) {
  return (name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w));
}

async function resolveTeamId(clubName) {
  const tokens = clubTokens(clubName);
  if (!tokens.length) return null;
  // /teams?search rejects punctuation — search by the longest distinctive word
  const searchWord = [...tokens].sort((a, b) => b.length - a.length)[0];
  const data = await apiGet('/teams', { search: searchWord });
  const cands = data.response || [];

  let best = null, bestScore = 0;
  for (const c of cands) {
    const ct = clubTokens(c.team?.name || '');
    let score = 0;
    for (const t of tokens) {
      if (ct.some(x => x === t || x.startsWith(t.slice(0, 3)) || t.startsWith(x.slice(0, 3)))) score++;
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return bestScore >= 1 ? best.team.id : null;
}

async function teamRoster(teamId, season) {
  const out = [];
  let page = 1;
  while (page <= 3) {
    const data = await apiGet('/players', { team: teamId, season, page });
    out.push(...(data.response || []));
    const total = data.paging?.total || 1;
    if (page >= total) break;
    page++;
  }
  return out;
}

function findInRoster(roster, playerName) {
  const want = norm(playerName);
  const wantLast = norm(playerName.split(/\s+/).pop());
  for (const entry of roster) {
    const p = entry.player || {};
    const full = norm((p.firstname || '') + (p.lastname || ''));
    const nm = norm(p.name || '');
    const last = norm(p.lastname || '');
    if (full === want || nm === want) return entry;
    if (last && last === wantLast && (nm.includes(wantLast) || full.includes(wantLast))) return entry;
  }
  // looser fallback
  return roster.find(e => norm(e.player?.name || '').includes(wantLast)) || null;
}

const STAT_FIELDS = [
  'goals', 'assists', 'minutes', 'apps', 'shots', 'shotsOn', 'keyPasses',
  'tackles', 'interceptions', 'blocks', 'duels', 'duelsWon',
  'dribbles', 'dribblesWon', 'fouls', 'cards', 'ratingSum', 'ratingApps',
];

function emptyStats() {
  return Object.fromEntries(STAT_FIELDS.map(f => [f, 0]));
}

// Sum one roster entry's per-competition statistics into a flat block.
function sumStats(entry) {
  const o = emptyStats();
  for (const st of entry.statistics || []) {
    const a = st.games?.appearences || 0;
    o.goals += st.goals?.total || 0;
    o.assists += st.goals?.assists || 0;
    o.minutes += st.games?.minutes || 0;
    o.apps += a;
    o.shots += st.shots?.total || 0;
    o.shotsOn += st.shots?.on || 0;
    o.keyPasses += st.passes?.key || 0;
    o.tackles += st.tackles?.total || 0;
    o.interceptions += st.tackles?.interceptions || 0;
    o.blocks += st.tackles?.blocks || 0;
    o.duels += st.duels?.total || 0;
    o.duelsWon += st.duels?.won || 0;
    o.dribbles += st.dribbles?.attempts || 0;
    o.dribblesWon += st.dribbles?.success || 0;
    o.fouls += st.fouls?.committed || 0;
    o.cards += (st.cards?.yellow || 0) + (st.cards?.red || 0);
    const r = parseFloat(st.games?.rating);
    if (Number.isFinite(r) && a > 0) { o.ratingSum += r * a; o.ratingApps += a; }
  }
  return o;
}

// API-Football match rating (~5.5–8.0) -> 0-100 form score.
function ratingToForm(avgRating) {
  if (!avgRating) return null;
  return Math.max(45, Math.min(99, Math.round((avgRating - 5.7) / 2.0 * 100)));
}

(async () => {
  if (!KEY || KEY === 'your_free_key_here') {
    console.error('[enrich] API_FOOTBALL_KEY not configured in .env');
    process.exit(1);
  }
  // Pro tier: default to processing every club in one run.
  const batchClubs = Number(process.argv[2]) || 9999;

  // group unenriched players by club
  const clubs = new Map();
  for (const team of listTeams()) {
    for (const player of team.squad || []) {
      if (player.real_stats?.enriched_at) continue;
      const club = (player.club || '').trim();
      if (!club) continue;
      const key = norm(club);
      if (!clubs.has(key)) clubs.set(key, { clubName: club, players: [] });
      clubs.get(key).players.push({ team, player });
    }
  }
  const clubList = [...clubs.values()].sort((a, b) => b.players.length - a.players.length);
  console.log(`[enrich] ${clubList.length} clubs with unenriched players. Processing ${Math.min(batchClubs, clubList.length)} (throttled — a few minutes).`);

  const dirty = new Set();
  let enriched = 0, partial = 0, clubsDone = 0;
  for (const club of clubList.slice(0, batchClubs)) {
    try {
      const teamId = await resolveTeamId(club.clubName);
      if (!teamId) {
        console.log(`  ? ${club.clubName} — no API-Football team match (${club.players.length} players skipped)`);
        const touched = new Set();
        for (const { team, player } of club.players) {
          player.real_stats = { source: 'api-football', matched: false, enriched_at: new Date().toISOString() };
          touched.add(team);
        }
        for (const t of touched) saveTeam(t);
        clubsDone++;
        continue;
      }
      const rosters = {};
      for (const s of SEASONS) rosters[s] = await teamRoster(teamId, s);

      for (const { team, player } of club.players) {
        const acc = emptyStats();
        const found = [];
        let apiId = null, photo = null;
        for (const s of SEASONS) {
          const entry = findInRoster(rosters[s], player.name);
          if (!entry) continue;
          if (!apiId && entry.player) { apiId = entry.player.id; photo = entry.player.photo; }
          const st = sumStats(entry);
          if (st.minutes > 0) found.push(s);
          for (const f of STAT_FIELDS) acc[f] += st[f];
        }
        if (apiId) {
          player.api_football_id = apiId;
          if (photo) player.photo = photo;
        }
        const M = acc.minutes;
        const per90 = M > 0 ? 90 / M : 0;
        const usable = M >= 270;
        const r2 = n => Number(n.toFixed(3));
        const avgRating = acc.ratingApps > 0 ? acc.ratingSum / acc.ratingApps : 0;
        player.real_stats = {
          goals_per_90: r2(acc.goals * per90),
          assists_per_90: r2(acc.assists * per90),
          // tackles + interceptions + blocks — a REAL defensive workrate
          defensive_actions_per_90: r2((acc.tackles + acc.interceptions + acc.blocks) * per90),
          key_passes_per_90: r2(acc.keyPasses * per90),
          shots_per_90: r2(acc.shots * per90),
          // ratios need a minimum sample — lower-league feeds undercount
          // shots/duels, so goals/shots etc. explode past 1.0 on thin data.
          duel_win_pct: acc.duels >= 20 ? r2(acc.duelsWon / acc.duels) : null,
          dribble_success_pct: acc.dribbles >= 20 ? r2(acc.dribblesWon / acc.dribbles) : null,
          shot_accuracy: acc.shots >= 15 ? r2(acc.shotsOn / acc.shots) : null,
          conversion: acc.shots >= 15 ? r2(Math.min(0.5, acc.goals / acc.shots)) : null,
          cards_per_90: r2(acc.cards * per90),
          fouls_per_90: r2(acc.fouls * per90),
          avg_rating: r2(avgRating),
          form_score: ratingToForm(avgRating),
          goals: acc.goals, assists: acc.assists, minutes: M, appearances: acc.apps,
          seasons: found,
          source: 'api-football',
          matched: usable,
          enriched_at: new Date().toISOString(),
        };
        dirty.add(team);
        if (usable) { enriched++; }
        else { partial++; }
      }
      // Persist progress AFTER EVERY CLUB so a crash mid-run doesn't lose work.
      const touchedThisClub = new Set(club.players.map(p => p.team));
      for (const t of touchedThisClub) { saveTeam(t); dirty.delete(t); }
      clubsDone++;
      console.log(`  ✓ ${club.clubName} (team ${teamId}) — ${club.players.length} squad players checked`);
    } catch (e) {
      console.log(`  ! stopped at ${club.clubName}: ${e.message}`);
      break;
    }
  }
  for (const t of dirty) saveTeam(t);
  const remaining = clubList.length - clubsDone;
  console.log(`[enrich] ${clubsDone} clubs done · ${enriched} players enriched, ${partial} partial/insufficient · ~${callCount} API calls.`);
  console.log(`[enrich] ${remaining} clubs remain — re-run another day.`);
})();
