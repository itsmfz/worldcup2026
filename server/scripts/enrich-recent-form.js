#!/usr/bin/env node
// Enrich players with CURRENT form from recent international warm-up matches.
//
// The club-season enrichment (enrich-stats.js) gives a 2022-25 baseline. But
// in the weeks before a tournament what matters is RECENT national-team form —
// the warm-up friendlies. This script pulls every finished international
// friendly (API-Football league 10) in a date window, reads each player's
// match rating, and writes `player.recent_form`:
//
//   recent_form: {
//     matches, minutes, goals, avg_rating, form_score,
//     last_match_date, log: [{ date, opp, min, rating, goals }, ...],
//     source: 'api-football-friendlies', updated_at
//   }
//
// The stats resolver (engine/data-sources.js) then prefers recent_form.form_score
// for a player's Form whenever there's a real recent sample, falling back to the
// club-season form otherwise.
//
//   npm run enrich:recent           → last 30 days of friendlies
//   npm run enrich:recent 45        → last 45 days
//
// Throttled + resumable-safe (saves per team). Cheap: ~1 call per fixture.

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const axios = require('axios');
const { listTeams, saveTeam } = require('../utils/storage');

const KEY = process.env.API_FOOTBALL_KEY;
const BASE = 'https://v3.football.api-sports.io';
const FRIENDLIES_LEAGUE = 10;     // "Friendlies" (international)
const SEASON = 2026;
const THROTTLE_MS = 500;          // Pro tier ~300/min — gentle
const MIN_MINUTES = 60;           // need a real sample to trust recent form

const sleep = ms => new Promise(r => setTimeout(r, ms));
let callCount = 0;

function norm(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
}

// API-Football match rating (~5.5-8.0) -> 0-100 form score.
// IDENTICAL mapping to enrich-stats.js so recent & baseline form are comparable.
function ratingToForm(avgRating) {
  if (!avgRating) return null;
  return Math.max(45, Math.min(99, Math.round((avgRating - 5.7) / 2.0 * 100)));
}

async function apiGet(endpoint, params, retried = false) {
  await sleep(THROTTLE_MS);
  callCount++;
  let data;
  try {
    ({ data } = await axios.get(BASE + endpoint, {
      params, headers: { 'x-apisports-key': KEY }, timeout: 20000,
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

function fmtDate(d) { return d.toISOString().slice(0, 10); }

(async () => {
  if (!KEY || KEY === 'your_free_key_here') {
    console.error('[recent-form] API_FOOTBALL_KEY not configured in .env');
    process.exit(1);
  }
  const days = Number(process.argv[2]) || 30;
  const to = new Date();
  const from = new Date(to.getTime() - days * 86400000);
  console.log(`[recent-form] Friendlies ${fmtDate(from)} → ${fmtDate(to)} (last ${days} days).`);

  // 1. List finished friendlies in the window.
  const fixData = await apiGet('/fixtures', {
    league: FRIENDLIES_LEAGUE, season: SEASON, from: fmtDate(from), to: fmtDate(to),
  });
  const fixtures = (fixData.response || []).filter(f => f.fixture.status.short === 'FT');
  console.log(`[recent-form] ${fixtures.length} finished friendlies found. Pulling player ratings...`);

  // 2. Build a per-player log of recent matches.
  //    byId:   api_football_id -> [entries]   (primary, exact)
  //    byName: norm(name)       -> Set(player.id) + [entries]  (fallback, only if unambiguous)
  const byId = new Map();
  const nameToIds = new Map();   // norm name -> Set of api ids (to detect homonyms)
  const nameEntries = new Map(); // norm name -> [entries]

  const pushEntry = (map, key, entry) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(entry);
  };

  let processed = 0;
  for (const fx of fixtures) {
    const fid = fx.fixture.id;
    const date = fx.fixture.date.slice(0, 10);
    const homeName = fx.teams.home.name, awayName = fx.teams.away.name;
    let pdata;
    try {
      pdata = await apiGet('/fixtures/players', { fixture: fid });
    } catch (e) {
      console.log(`    ! fixture ${fid} players failed: ${e.message}`);
      continue;
    }
    for (const side of pdata.response || []) {
      const teamName = side.team?.name;
      const opp = teamName === homeName ? awayName : homeName;
      for (const p of side.players || []) {
        const st = p.statistics?.[0] || {};
        const min = st.games?.minutes || 0;
        const rating = parseFloat(st.games?.rating);
        if (!min || !Number.isFinite(rating)) continue; // unused sub / no rating
        const entry = {
          id: p.player.id, name: p.player.name, date, opp,
          min, rating, goals: st.goals?.total || 0,
        };
        pushEntry(byId, p.player.id, entry);
        const nk = norm(p.player.name);
        if (!nameToIds.has(nk)) nameToIds.set(nk, new Set());
        nameToIds.get(nk).add(p.player.id);
        pushEntry(nameEntries, nk, entry);
      }
    }
    processed++;
    if (processed % 25 === 0) console.log(`    ...${processed}/${fixtures.length} fixtures`);
  }
  console.log(`[recent-form] Collected ratings for ${byId.size} players across ${processed} fixtures.`);

  // 3. Aggregate onto each squad player.
  function aggregate(entries) {
    let wSum = 0, mSum = 0, goals = 0;
    let last = '';
    const log = [];
    for (const e of entries) {
      wSum += e.rating * e.min;
      mSum += e.min;
      goals += e.goals;
      if (e.date > last) last = e.date;
      log.push({ date: e.date, opp: e.opp, min: e.min, rating: e.rating, goals: e.goals });
    }
    log.sort((a, b) => b.date.localeCompare(a.date));
    const avg = mSum > 0 ? wSum / mSum : 0;
    return {
      matches: entries.length,
      minutes: mSum,
      goals,
      avg_rating: Number(avg.toFixed(3)),
      form_score: ratingToForm(avg),
      last_match_date: last,
      log: log.slice(0, 5),
      source: 'api-football-friendlies',
      updated_at: new Date().toISOString(),
    };
  }

  let updated = 0, thin = 0, unmatched = 0;
  for (const team of listTeams()) {
    let dirty = false;
    for (const player of team.squad || []) {
      let entries = null;
      if (player.api_football_id && byId.has(player.api_football_id)) {
        entries = byId.get(player.api_football_id);
      } else {
        // name fallback — only if that name maps to exactly one player id
        const nk = norm(player.name);
        const ids = nameToIds.get(nk);
        if (ids && ids.size === 1) entries = nameEntries.get(nk);
      }
      if (!entries || !entries.length) { unmatched++; continue; }

      const rf = aggregate(entries);
      // record api id if we matched by a unique name and didn't have one
      if (!player.api_football_id && entries[0]?.id) player.api_football_id = entries[0].id;
      if (rf.minutes < MIN_MINUTES) { rf.trusted = false; thin++; }
      else { rf.trusted = true; updated++; }
      player.recent_form = rf;
      dirty = true;
    }
    if (dirty) saveTeam(team);
  }

  console.log(`[recent-form] Done. ${updated} players with trusted recent form, ${thin} thin samples (<${MIN_MINUTES} min), ${unmatched} not in friendlies. ~${callCount} API calls.`);
})().catch(e => { console.error('[recent-form] FATAL', e.message); process.exit(1); });
