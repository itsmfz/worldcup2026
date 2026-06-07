#!/usr/bin/env node
// Data-quality sweep across all 48 teams. Flags anomalies that would distort
// the prediction model: inflated ratios, attack/defense line outliers, low
// enrichment coverage, and squad-strength vs Elo mismatches.
//   node server/scripts/data-check.js

const fs = require('fs');
const path = require('path');
const { buildTeamModel } = require('../engine/monte-carlo');
const { resolveStats } = require('../engine/data-sources');
const { listTeams } = require('../utils/storage');

let elo = {};
try {
  const e = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'elo-lab', 'elo-ratings.json'), 'utf8'));
  for (const t of e.teams) elo[t.code] = t.elo;
} catch { /* elo lab not generated */ }

const teams = listTeams().filter(t => (t.squad || []).length);
const rows = [];

for (const t of teams) {
  const squad = t.squad || [];
  const enriched = squad.filter(p => p.real_stats && p.real_stats.matched).length;
  const m = buildTeamModel(t, 'group', '4-3-3');

  // raw stat anomalies (pre-clamp values stored on players)
  const anomalies = [];
  for (const p of squad) {
    const rs = p.real_stats;
    if (!rs || !rs.matched) continue;
    if (rs.conversion != null && rs.conversion > 0.6) anomalies.push(`${p.name} conv ${rs.conversion}`);
    if (rs.goals_per_90 != null && rs.goals_per_90 > 1.3) anomalies.push(`${p.name} g/90 ${rs.goals_per_90}`);
    if (rs.key_passes_per_90 != null && rs.key_passes_per_90 > 4.5) anomalies.push(`${p.name} kp/90 ${rs.key_passes_per_90}`);
  }

  rows.push({
    code: t.code, name: t.name,
    squad: squad.length, enriched,
    cov: squad.length ? Math.round(enriched / squad.length * 100) : 0,
    att: m.lines.attack, mid: m.lines.midfield, def: m.lines.defense,
    overall: Number((m.lines.attack + m.lines.midfield + m.lines.defense).toFixed(2)),
    elo: elo[t.code] ? Math.round(elo[t.code]) : null,
    anomalies,
  });
}

// model-strength rank vs Elo rank — large gaps are suspicious
const byModel = [...rows].sort((a, b) => b.overall - a.overall);
byModel.forEach((r, i) => { r.modelRank = i + 1; });
const withElo = rows.filter(r => r.elo != null).sort((a, b) => b.elo - a.elo);
withElo.forEach((r, i) => { r.eloRank = i + 1; });

const line = '─'.repeat(78);
console.log('\n' + line);
console.log('  DATA-QUALITY SWEEP · ' + rows.length + ' teams with squads');
console.log(line);
console.log('  CODE  TEAM            SQUAD  ENR%   ATT   MID   DEF  OVERALL   ELO   M#/E#');
console.log('  ' + '-'.repeat(74));
for (const r of byModel) {
  const gap = (r.eloRank && r.modelRank) ? Math.abs(r.eloRank - r.modelRank) : 0;
  const flag = gap >= 12 ? '  ⚠ rank gap ' + gap : '';
  console.log(
    '  ' + r.code.padEnd(5),
    r.name.slice(0, 15).padEnd(15),
    String(r.squad).padStart(4),
    String(r.cov + '%').padStart(5),
    r.att.toFixed(2).padStart(6),
    r.mid.toFixed(2).padStart(5),
    r.def.toFixed(2).padStart(5),
    r.overall.toFixed(2).padStart(7),
    String(r.elo || '—').padStart(6),
    ('  ' + (r.modelRank || '-') + '/' + (r.eloRank || '-')).padStart(8) + flag
  );
}

// anomaly + coverage callouts
const anomTeams = rows.filter(r => r.anomalies.length);
console.log('\n' + line);
console.log('  STAT ANOMALIES (post-clamp these no longer reach the engine, but flag bad source data)');
console.log(line);
if (!anomTeams.length) console.log('  none — all ratios within sane bounds.');
for (const r of anomTeams) console.log(`  ${r.code}: ${r.anomalies.slice(0, 4).join(' · ')}`);

const lowCov = rows.filter(r => r.cov < 50).sort((a, b) => a.cov - b.cov);
console.log('\n  LOW ENRICHMENT COVERAGE (<50% real stats):');
if (!lowCov.length) console.log('  none.');
for (const r of lowCov) console.log(`  ${r.code} ${r.name} — ${r.cov}% (${r.enriched}/${r.squad})`);

const bigGaps = byModel.filter(r => r.eloRank && Math.abs(r.eloRank - r.modelRank) >= 12)
  .sort((a, b) => Math.abs(b.eloRank - b.modelRank) - Math.abs(a.eloRank - a.modelRank));
console.log('\n  BIGGEST MODEL-vs-ELO DISAGREEMENTS:');
if (!bigGaps.length) console.log('  none — model strength tracks Elo well.');
for (const r of bigGaps) console.log(`  ${r.name}: model #${r.modelRank} vs Elo #${r.eloRank}`);
console.log('');
