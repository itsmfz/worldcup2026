#!/usr/bin/env node
// Migrate the team containers to the real 48-team draw (see team-data.js).
//   node server/scripts/rebuild-teams.js
//
// - Teams still in the draw keep their squad / enrichment / EA FC data; only
//   their name, group, iso and flag are refreshed.
// - Newly-added nations get a fresh empty container.
// - Nations no longer in the tournament are moved to data/teams/_retired/
//   (non-destructive — nothing is deleted).

const fs = require('fs');
const path = require('path');
const TEAMS = require('./team-data');

const dir = path.join(__dirname, '..', 'data', 'teams');
const retiredDir = path.join(dir, '_retired');
const valid = new Set(TEAMS.map(t => t.code));

if (!fs.existsSync(retiredDir)) fs.mkdirSync(retiredDir, { recursive: true });

// 1. retire teams no longer in the draw
let retired = 0;
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.json')) continue;
  const code = f.replace('.json', '');
  if (valid.has(code)) continue;
  const dest = path.join(retiredDir, f);
  if (fs.existsSync(dest)) fs.unlinkSync(dest);
  fs.renameSync(path.join(dir, f), dest);
  retired++;
  console.log(`  retired  ${code}`);
}

// 2. create / refresh each real team
let created = 0, refreshed = 0;
for (const t of TEAMS) {
  const file = path.join(dir, `${t.code}.json`);
  let team;
  if (fs.existsSync(file)) {
    team = JSON.parse(fs.readFileSync(file, 'utf8'));
    team.name = t.name;
    team.iso = t.iso;
    team.flag = t.flag;
    team.group = t.group;          // real group — was placeholder before
    refreshed++;
  } else {
    team = {
      code: t.code, name: t.name, iso: t.iso, flag: t.flag, group: t.group,
      coach: '', squad: [], meta: { seeded_at: new Date().toISOString() },
    };
    created++;
    console.log(`  created  ${t.code}  ${t.name}`);
  }
  fs.writeFileSync(file, JSON.stringify(team, null, 2));
}

console.log(`[rebuild] ${TEAMS.length} teams · ${refreshed} refreshed · ${created} new · ${retired} retired`);
