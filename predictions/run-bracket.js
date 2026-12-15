#!/usr/bin/env node
// Plays one full tournament bracket against any checkout of this repo, the
// way the app's Bracket page does (client/src/pages/Bracket.jsx), and saves
// it in the same format as bracket_2026-06-04.json.
//
// Usage:
//   git worktree add ../wc-2026-06-07 7614b7e
//   node predictions/run-bracket.js ../wc-2026-06-07 --out predictions/bracket_2026-06-07-data_rerun.json
//
// Mirrors the page step by step: teams in /api/teams order (by code), groups
// A-L, every group pair simulated at 400 iterations, standings by points,
// goal difference, goals; top two plus the eight best thirds; the 32
// qualifiers ordered by points and goal difference and paired neighbour to
// neighbour; winners by the most likely score, a draw going to the higher
// win chance. Each match goes through the same engine call and head-to-head
// lookup as POST /api/simulate (server/routes/simulate.js), but nothing is
// written into the checkout's server/data. The engine is not seeded, so
// every run is a different sample.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ITERATIONS = 400;
const HISTORICAL_YEARS = [2018, 2022];
const KO_STAGES = ['r32', 'r16', 'qf', 'sf', 'final'];

function parseArgs(argv) {
  const args = { checkout: null, out: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = argv[++i];
    else if (!args.checkout) args.checkout = argv[i];
    else throw new Error(`Unexpected argument: ${argv[i]}`);
  }
  if (!args.checkout || !args.out) throw new Error('Usage: run-bracket.js <repo-checkout> --out <file.json>');
  return args;
}

function loadServer(checkout) {
  const server = path.resolve(checkout, 'server');
  if (!fs.existsSync(path.join(server, 'engine', 'monte-carlo.js'))) {
    throw new Error(`No engine found under ${server}`);
  }
  const req = p => require(path.join(server, p));
  return {
    runSimulation: req('engine/monte-carlo').runSimulation,
    storage: req('utils/storage'),
    resolveCode: req('utils/team-names').resolveCode,
  };
}

// Same lookup as buildH2H in server/routes/simulate.js.
function buildH2H({ storage, resolveCode }, a, b) {
  const matches = [];
  for (const year of HISTORICAL_YEARS) {
    for (const m of storage.readHistorical(year)?.matches || []) {
      const c1 = resolveCode(m.team1), c2 = resolveCode(m.team2);
      if (c1 && c2 && [a, b].includes(c1) && [a, b].includes(c2)) {
        matches.push({ teamA: c1, teamB: c2, scoreA: m.score?.ft?.[0] ?? 0, scoreB: m.score?.ft?.[1] ?? 0, date: m.date });
      }
    }
  }
  return { matches, formA: [], formB: [] };
}

function makeSimulator(server, log) {
  return (codeA, codeB, stage) => {
    const a = server.storage.getTeam(codeA), b = server.storage.getTeam(codeB);
    const result = server.runSimulation(a, b, null, buildH2H(server, codeA, codeB), { iterations: ITERATIONS, stage });
    const timestamp = new Date().toISOString();
    log.push({ stage, sim: { id: `rerun_${log.length + 1}`, timestamp, ...result } });
    const [sa, sb] = (result.mostLikelyScore || '0-0').split('-').map(Number);
    let winner;
    if (sa > sb) winner = codeA;
    else if (sb > sa) winner = codeB;
    else winner = result.teamA.winPct > result.teamB.winPct ? codeA : codeB;
    return { scoreA: sa, scoreB: sb, winner };
  };
}

function playGroups(teams, simulate) {
  const byGroup = {};
  for (const t of teams) (byGroup[t.group] = byGroup[t.group] || []).push(t);
  const winners = [], seconds = [], thirds = [];
  for (const g of Object.keys(byGroup).sort()) {
    const pool = byGroup[g];
    const table = pool.map(t => ({ code: t.code, pts: 0, gf: 0, ga: 0 }));
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        const m = simulate(pool[i].code, pool[j].code, 'group');
        const a = table.find(r => r.code === pool[i].code), b = table.find(r => r.code === pool[j].code);
        a.gf += m.scoreA; a.ga += m.scoreB; b.gf += m.scoreB; b.ga += m.scoreA;
        if (m.scoreA > m.scoreB) a.pts += 3;
        else if (m.scoreB > m.scoreA) b.pts += 3;
        else { a.pts += 1; b.pts += 1; }
      }
    }
    table.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf);
    winners.push(table[0]); seconds.push(table[1]); thirds.push(table[2]);
  }
  const byGd = (x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga);
  const bestThirds = [...thirds].sort(byGd).slice(0, 8);
  return [...winners, ...seconds, ...bestThirds].sort(byGd).map(t => t.code);
}

function playKnockouts(entrants, simulate) {
  let bracket = entrants;
  for (const stage of KO_STAGES) {
    const next = [];
    for (let i = 0; i < bracket.length; i += 2) next.push(simulate(bracket[i], bracket[i + 1], stage).winner);
    bracket = next;
  }
  return bracket[0];
}

function checkoutCommit(checkout) {
  try {
    return execFileSync('git', ['-C', checkout, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const server = loadServer(args.checkout);
  const teams = server.storage.listTeams();
  if (teams.length !== 48) throw new Error(`Expected 48 teams, found ${teams.length}`);
  const log = [];
  const simulate = makeSimulator(server, log);
  const champion = playKnockouts(playGroups(teams, simulate), simulate);
  const out = {
    description: 'One full tournament bracket run (72 group + 31 knockout match simulations) on the pre-tournament data in the given checkout, played with the Bracket page\'s rules by predictions/run-bracket.js. This is a rerun made after the tournament, not a record from before it.',
    source: `commit ${checkoutCommit(args.checkout)}, run ${log[0].sim.timestamp}`,
    matches: log,
  };
  fs.writeFileSync(args.out, JSON.stringify(out, null, 2));
  console.log(`Played ${log.length} matches; champion ${champion}. Saved ${args.out}`);
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
