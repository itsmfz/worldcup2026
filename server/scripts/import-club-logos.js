#!/usr/bin/env node
// Stamp every player with their club's crest (logo URL) from API-Football.
//   npm run import:logos
//
// Resolves each unique club name to an API-Football team once, caches the
// result in data/club-logos.json (so re-runs are instant), and writes
// `club_logo` onto each player. Throttled for the API rate limit.

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const fs = require('fs');
const axios = require('axios');
const { listTeams, saveTeam, DATA_DIR } = require('../utils/storage');

const KEY = process.env.API_FOOTBALL_KEY;
const BASE = 'https://v3.football.api-sports.io';
const CACHE_FILE = path.join(DATA_DIR, 'club-logos.json');
const THROTTLE_MS = 600;
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STOP = new Set(['fc', 'cf', 'sc', 'ac', 'afc', 'club', 'de', 'the', 'cd', 'ca', 'fk', 'sk', 'if', 'us', 'as', 'ss', 'rc']);
function tokens(name) {
  return (name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w));
}
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

let calls = 0;
async function resolveLogo(clubName) {
  const tk = tokens(clubName);
  if (!tk.length) return null;
  const searchWord = [...tk].sort((a, b) => b.length - a.length)[0];
  await sleep(THROTTLE_MS);
  calls++;
  let data;
  try {
    ({ data } = await axios.get(BASE + '/teams', {
      params: { search: searchWord }, headers: { 'x-apisports-key': KEY }, timeout: 15000,
    }));
  } catch (e) {
    if (e.response?.status === 429) { await sleep(60000); return resolveLogo(clubName); }
    throw e;
  }
  let best = null, score = 0;
  for (const c of data.response || []) {
    const ct = tokens(c.team?.name || '');
    let s = 0;
    for (const t of tk) if (ct.some(x => x === t || x.startsWith(t.slice(0, 3)) || t.startsWith(x.slice(0, 3)))) s++;
    if (s > score) { score = s; best = c; }
  }
  if (score < 1 || !best) return null;
  return { teamId: best.team.id, logo: best.team.logo, matched: best.team.name };
}

(async () => {
  if (!KEY || KEY === 'your_free_key_here') {
    console.error('[logos] API_FOOTBALL_KEY not configured'); process.exit(1);
  }
  const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};

  // unique clubs
  const teams = listTeams();
  const clubSet = new Set();
  for (const t of teams) for (const p of t.squad || []) if (p.club) clubSet.add(p.club.trim());
  const clubs = [...clubSet];
  const todo = clubs.filter(c => !(norm(c) in cache));
  console.log(`[logos] ${clubs.length} unique clubs · ${clubs.length - todo.length} cached · resolving ${todo.length}…`);

  let resolved = 0, missed = 0;
  for (const club of todo) {
    try {
      const r = await resolveLogo(club);
      cache[norm(club)] = r || { logo: null, matched: null };
      if (r) { resolved++; if (resolved % 25 === 0) console.log(`  …${resolved} resolved`); }
      else missed++;
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2)); // crash-safe
    } catch (e) {
      console.log(`  ! stopped at ${club}: ${e.message}`); break;
    }
  }

  // stamp players
  let stamped = 0;
  for (const t of teams) {
    let touched = false;
    for (const p of t.squad || []) {
      const hit = cache[norm(p.club)];
      if (hit && hit.logo && p.club_logo !== hit.logo) { p.club_logo = hit.logo; stamped++; touched = true; }
    }
    if (touched) saveTeam(t);
  }
  console.log(`[logos] ${resolved} clubs resolved, ${missed} unmatched · ${stamped} players stamped · ~${calls} API calls.`);
})();
