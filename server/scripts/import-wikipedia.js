#!/usr/bin/env node
// Import confirmed WC2026 squads from Wikipedia into all team containers.
// Run: npm run import:squads
// Idempotent — re-run as more teams announce. Only overwrites teams Wikipedia lists.

require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });
const { fetchAllSquads } = require('../utils/wikipedia-squads');
const { getTeam, saveTeam, listTeams } = require('../utils/storage');

const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

// Carry enrichment + manual edits from the old squad onto the freshly-imported
// one, matched by player name — so re-importing never wipes real_stats/ea_fc.
function mergePreserved(oldSquad, newSquad) {
  const prev = new Map((oldSquad || []).map(p => [norm(p.name), p]));
  for (const np of newSquad) {
    const op = prev.get(norm(np.name));
    if (!op) continue;
    np.id = op.id;
    if (op.real_stats) np.real_stats = op.real_stats;
    if (op.ea_fc && op.ea_fc.overall != null) np.ea_fc = op.ea_fc;
    if (op.api_football_id) np.api_football_id = op.api_football_id;
    np.injured = !!op.injured;
    np.suspended = !!op.suspended;
    if (op.notes && !/^Imported from Wikipedia/.test(op.notes)) np.notes = op.notes;
  }
  return newSquad;
}

(async () => {
  console.log('[import] fetching Wikipedia "2026 FIFA World Cup squads"...');
  let squads;
  try {
    squads = await fetchAllSquads();
  } catch (e) {
    console.error('[import] failed:', e.message);
    process.exit(1);
  }

  const codes = Object.keys(squads).sort();
  console.log(`[import] Wikipedia lists ${codes.length} squad(s).`);

  let updated = 0;
  for (const code of codes) {
    const team = getTeam(code);
    if (!team) { console.log(`  ? ${code} — no local container, skipped`); continue; }
    const players = squads[code];
    const squadType = players.length <= 28 ? 'final' : 'preliminary';
    team.squad = mergePreserved(team.squad, players);
    team.meta = {
      ...(team.meta || {}),
      squad_source: 'wikipedia',
      squad_type: squadType,
      squad_imported_at: new Date().toISOString(),
    };
    saveTeam(team);
    updated++;
    console.log(`  ✓ ${code} ${team.name} — ${players.length} players (${squadType})`);
  }

  const empty = listTeams().filter(t => !(t.squad || []).length).length;
  console.log(`[import] done. ${updated} team(s) populated, ${empty} still awaiting announcement.`);
  if (empty) console.log('[import] re-run this command as more teams announce their final squads.');
})();
