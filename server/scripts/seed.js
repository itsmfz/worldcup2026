#!/usr/bin/env node
// Seed all 48 team containers, 16 venues, and cache 2018/2022/2026 openfootball JSONs.
// Idempotent — re-running won't overwrite squads you've edited.

const path = require('path');
const axios = require('axios');
const fs = require('fs');

const {
  TEAMS_DIR, VENUES_DIR, DATA_DIR,
  readJSON, writeJSON, writeHistorical,
} = require('../utils/storage');

const TEAMS = require('./team-data');
const VENUES = require('./venue-data');

const OPENFOOTBALL = {
  2026: 'https://raw.githubusercontent.com/openfootball/worldcup.json/master/2026/worldcup.json',
  2022: 'https://raw.githubusercontent.com/openfootball/worldcup.json/master/2022/worldcup.json',
  2018: 'https://raw.githubusercontent.com/openfootball/worldcup.json/master/2018/worldcup.json',
};

async function fetchHistorical() {
  for (const [year, url] of Object.entries(OPENFOOTBALL)) {
    process.stdout.write(`  → fetching ${year} openfootball... `);
    try {
      const { data } = await axios.get(url, { timeout: 20000 });
      writeHistorical(year, data);
      if (year === '2026') writeJSON(path.join(DATA_DIR, 'fixtures.json'), data);
      console.log('ok');
    } catch (e) {
      console.log(`failed (${e.message}) — skipping`);
    }
  }
}

function seedTeams() {
  let created = 0, kept = 0;
  for (const t of TEAMS) {
    const file = path.join(TEAMS_DIR, `${t.code}.json`);
    if (fs.existsSync(file)) { kept++; continue; }
    writeJSON(file, {
      code: t.code,
      name: t.name,
      iso: t.iso,
      flag: t.flag,
      group: t.group,
      coach: '',
      squad: [],
      meta: { seeded_at: new Date().toISOString() },
    });
    created++;
  }
  console.log(`  → teams: ${created} created, ${kept} kept`);
}

function seedVenues() {
  let created = 0, kept = 0;
  for (const v of VENUES) {
    const file = path.join(VENUES_DIR, `${v.id}.json`);
    if (fs.existsSync(file)) { kept++; continue; }
    writeJSON(file, v);
    created++;
  }
  console.log(`  → venues: ${created} created, ${kept} kept`);
}

(async () => {
  console.log('[seed] starting...');
  seedTeams();
  seedVenues();
  await fetchHistorical();
  console.log('[seed] done.');
})();
