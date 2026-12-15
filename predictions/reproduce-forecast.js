#!/usr/bin/env node
// Re-run the whole-tournament forecast against any checkout of this repo.
//
// Usage:
//   node predictions/reproduce-forecast.js <repo-checkout> [--iterations 3000] [--out file.json]
//
// <repo-checkout> is a folder holding this repository at the commit you want
// to test, e.g. the June 7, 2026 pre-tournament data:
//   git worktree add ../wc-2026-06-07 7614b7e
//   node predictions/reproduce-forecast.js ../wc-2026-06-07
//
// It calls the engine directly and never writes server/data/forecast.json.
// The engine is not seeded, so each run differs slightly (a team's win
// chance moves by up to about 2 points between runs at 3,000 iterations).

const fs = require('fs');
const path = require('path');

const DEFAULT_ITERATIONS = 3000;
const TOP_N = 12;

function parseArgs(argv) {
  const args = { checkout: null, iterations: DEFAULT_ITERATIONS, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--iterations') args.iterations = Number(argv[++i]);
    else if (a === '--out') args.out = argv[++i];
    else if (!args.checkout) args.checkout = a;
    else throw new Error(`Unexpected argument: ${a}`);
  }
  if (!args.checkout) throw new Error('Give the path to a repo checkout, e.g. ../wc-2026-06-07');
  if (!Number.isInteger(args.iterations) || args.iterations < 100) {
    throw new Error('--iterations must be a whole number of at least 100');
  }
  return args;
}

function loadEngine(checkout) {
  const enginePath = path.resolve(checkout, 'server', 'engine', 'tournament.js');
  if (!fs.existsSync(enginePath)) throw new Error(`No engine found at ${enginePath}`);
  return require(enginePath);
}

const pct = x => `${(x * 100).toFixed(1)}%`;

function main() {
  const args = parseArgs(process.argv.slice(2));
  const { forecast } = loadEngine(args.checkout);
  const result = forecast({ iterations: args.iterations, injuries: false });
  const teams = [...result.teams].sort((a, b) => b.pWin - a.pWin);

  console.log(`Forecast: ${args.iterations} tournament runs, ${result.teamsWithSquads}/${result.totalTeams} squads`);
  console.log('Rank | Team | Final | Win');
  teams.slice(0, TOP_N).forEach((t, i) => {
    console.log(`${i + 1} | ${t.name} | ${pct(t.pFinal)} | ${pct(t.pWin)}`);
  });

  if (args.out) {
    fs.writeFileSync(args.out, JSON.stringify(result, null, 2));
    console.log(`Saved full result to ${args.out}`);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
