#!/usr/bin/env node
// Renders the June 4, 2026 bracket run as PNGs that look like the app's
// Bracket page: the same markup as client/src/pages/Bracket.jsx and the
// app's own built CSS, filled from each bracket_<run>.json listed in RUNS.
//
// Outputs, per run:
//   predictions/bracket_<run>.png  knockout bracket
//   predictions/groups_<run>.png   group stage
//
// Winners and standings follow the app's rules (Bracket.jsx): the side ahead
// in the most likely score wins, a most-likely draw goes to the higher win
// chance, and groups rank by points, goal difference, then goals scored.
// The script stops with an error if those rules don't reproduce the saved
// Round of 32 entrants or each later round's entrants.
//
// Needs: client/dist (run `npm run build` in client/), Chrome (or Edge), and a network connection for fonts and flag images.
// Usage: node predictions/render-bracket.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TEAMS = require(path.join(ROOT, 'server', 'scripts', 'team-data'));
const { resolveCode } = require(path.join(ROOT, 'server', 'utils', 'team-names'));

const KO_STAGES = [
  ['r32', 'Round of 32'], ['r16', 'Round of 16'], ['qf', 'Quarter-finals'],
  ['sf', 'Semi-finals'], ['final', 'Final'],
];
const RUNS = [
  { id: '2026-06-04', label: 'Simulated 4 June 2026, 08:05 UTC — one week before kickoff' },
  { id: '2026-06-07-data_rerun', label: 'Rerun in December 2026 on the 7 June 2026 pre-tournament data — not a pre-tournament record' },
];
const PAGE_WIDTH = 1320;
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
// UK home nations use flagcdn subdivision codes (client/src/components/Flag.jsx).
const FLAG_OVERRIDE = { ENG: 'gb-eng', SCO: 'gb-sct', WAL: 'gb-wls', NIR: 'gb-nir' };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function teamMeta(name) {
  const code = resolveCode(name);
  const team = TEAMS.find(t => t.code === code);
  if (!team) throw new Error(`Unknown team name: ${name}`);
  return { code, name: team.name, flag: FLAG_OVERRIDE[code] || team.iso.toLowerCase() };
}

function toMatch(sim) {
  const [scoreA, scoreB] = (sim.mostLikelyScore || '0-0').split('-').map(Number);
  let winner;
  if (scoreA > scoreB) winner = sim.teamA.name;
  else if (scoreB > scoreA) winner = sim.teamB.name;
  else winner = sim.teamA.winPct > sim.teamB.winPct ? sim.teamA.name : sim.teamB.name;
  return { teamA: sim.teamA.name, teamB: sim.teamB.name, scoreA, scoreB, winner };
}

// ---------- rebuild the run with the app's rules ----------

function buildGroups(groupMatches) {
  const groups = new Map();
  for (const m of groupMatches) {
    const g = m.group;
    if (!groups.has(g)) groups.set(g, { matches: [], rows: new Map() });
    const entry = groups.get(g);
    entry.matches.push(m);
    for (const t of [m.teamA, m.teamB]) {
      if (!entry.rows.has(t)) entry.rows.set(t, { team: t, pts: 0, gf: 0, ga: 0 });
    }
    const a = entry.rows.get(m.teamA), b = entry.rows.get(m.teamB);
    a.gf += m.scoreA; a.ga += m.scoreB; b.gf += m.scoreB; b.ga += m.scoreA;
    if (m.scoreA > m.scoreB) a.pts += 3;
    else if (m.scoreB > m.scoreA) b.pts += 3;
    else { a.pts += 1; b.pts += 1; }
  }
  const byGd = (x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga);
  const result = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([g, e]) => {
    const table = [...e.rows.values()].sort((x, y) => byGd(x, y) || y.gf - x.gf);
    return { group: g, matches: e.matches, table: table.map((r, i) => ({ ...r, qualified: i < 2 })) };
  });
  const bestThirds = new Set(result.map(g => g.table[2]).sort(byGd).slice(0, 8).map(r => r.team));
  return result.map(g => ({
    ...g, table: g.table.map(r => ({ ...r, qualified: r.qualified || bestThirds.has(r.team) })),
  }));
}

function checkRun(groups, rounds) {
  const qualified = groups.flatMap(g => g.table.filter(r => r.qualified).map(r => r.team)).sort();
  const r32 = rounds[0].matches.flatMap(m => [m.teamA, m.teamB]).sort();
  if (qualified.join('|') !== r32.join('|')) throw new Error('Group standings do not reproduce the saved Round of 32');
  for (let i = 0; i < rounds.length - 1; i++) {
    const winners = rounds[i].matches.map(m => m.winner).join('|');
    const next = rounds[i + 1].matches.flatMap(m => [m.teamA, m.teamB]).join('|');
    if (winners !== next) throw new Error(`${rounds[i].name} winners do not match ${rounds[i + 1].name} entrants`);
  }
}

function loadRun(id) {
  const { matches } = JSON.parse(fs.readFileSync(path.join(__dirname, `bracket_${id}.json`), 'utf8'));
  const groupOf = {};
  for (const t of TEAMS) groupOf[t.code] = t.group;
  const groupMatches = matches.filter(m => m.stage === 'group').map(({ sim }) => ({
    ...toMatch(sim), group: groupOf[teamMeta(sim.teamA.name).code],
  }));
  const rounds = KO_STAGES.map(([stage, name]) => ({
    name, matches: matches.filter(m => m.stage === stage).map(({ sim }) => toMatch(sim)),
  }));
  const groups = buildGroups(groupMatches);
  checkRun(groups, rounds);
  return { groups, rounds, champion: rounds[rounds.length - 1].matches[0].winner };
}

// ---------- markup copied from client/src/pages/Bracket.jsx ----------

const flag = (name, cls, style = '') =>
  `<img src="https://flagcdn.com/${teamMeta(name).flag}.svg" alt="" class="${cls}" style="display:inline-block;object-fit:cover;${style}">`;

function teamRow(name, score, win) {
  return `<div class="flex items-center gap-2 px-2.5 py-1.5" style="opacity:${win ? 1 : 0.5}">
    ${flag(name, 'w-5 h-3.5 rounded-sm shrink-0')}
    <span class="text-sm truncate flex-1 ${win ? 'font-semibold' : ''}">${esc(teamMeta(name).name)}</span>
    <span class="text-sm font-semibold ${win ? 'text-accent' : ''}">${score}</span></div>`;
}

function matchBox(m) {
  const aWin = m.winner === m.teamA;
  return `<div class="rounded-lg overflow-hidden surface-2" style="border:1px solid var(--border)">
    ${teamRow(m.teamA, m.scoreA, aWin)}<div class="hairline"></div>${teamRow(m.teamB, m.scoreB, !aWin)}</div>`;
}

function knockout({ rounds, champion }) {
  const colHeight = Math.max(rounds[0].matches.length * 76, 360);
  const cols = rounds.map(r => `<div class="flex flex-col" style="min-width:188px">
    <div class="label mb-3">${r.name}</div>
    <div class="flex-1 flex flex-col justify-around" style="min-height:${colHeight}px">${r.matches.map(matchBox).join('')}</div></div>`);
  cols.push(`<div class="flex flex-col" style="min-width:170px"><div class="label mb-3">Champion</div>
    <div class="flex-1 flex flex-col justify-around" style="min-height:${colHeight}px">
      <div class="card text-center" style="border-color:var(--accent)">
        ${flag(champion, 'w-12 h-8 rounded mx-auto mb-2', 'box-shadow:0 0 0 1px var(--border)')}
        <div class="display text-lg text-accent leading-tight">${esc(teamMeta(champion).name)}</div>
        <div class="label mt-1">Winner</div></div></div></div>`);
  return section('02', 'Knockout Bracket', `<div class="card overflow-hidden"><div class="pb-2"><div class="flex gap-4 min-w-max">${cols.join('')}</div></div></div>`);
}

function groupCard(g) {
  const rows = g.table.map((r, i) => `<li class="flex items-center gap-2 text-sm ${r.qualified ? '' : 'text-dim'}">
    <span class="label w-4">${i + 1}</span>${flag(r.team, 'w-5 h-3.5 rounded-sm shrink-0')}
    <span class="truncate flex-1">${esc(teamMeta(r.team).name)}</span>
    ${r.qualified ? '<span class="pill pill-accent">Q</span>' : ''}
    <span class="display text-sm w-6 text-right">${r.pts}</span></li>`).join('');
  const results = g.matches.map(m => `<li class="flex items-center gap-2 text-xs">
    <span class="flex-1 text-right truncate">${esc(teamMeta(m.teamA).name)}</span>${flag(m.teamA, 'w-4 h-3 rounded-sm')}
    <span class="display surface-2 rounded px-1.5">${m.scoreA}–${m.scoreB}</span>${flag(m.teamB, 'w-4 h-3 rounded-sm')}
    <span class="flex-1 truncate">${esc(teamMeta(m.teamB).name)}</span></li>`).join('');
  return `<div class="card"><div class="display text-2xl mb-3">Group ${g.group}</div>
    <div class="flex justify-between label mb-1"><span>Standings</span><span>Pts</span></div>
    <ul class="space-y-1 mb-4">${rows}</ul><div class="label mb-1">Results</div><ul class="space-y-1">${results}</ul></div>`;
}

const groupStage = ({ groups }) =>
  section('01', 'Group Stage', `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">${groups.map(groupCard).join('')}</div>`);

function section(num, title, body) {
  return `<section><div class="flex items-center gap-3 mb-5"><span class="label">${num}</span>
    <span class="hairline flex-1"></span><span class="label">${title}</span></div>${body}</section>`;
}

function page(css, label, body) {
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700;800;900&family=Archivo+Expanded:wght@600;700;800;900&display=swap" rel="stylesheet">
<style>${css}</style></head><body><div class="theme-dark shell">
<div style="padding:40px">
  <div class="flex items-baseline gap-2 mb-6"><span class="display text-xl">WC</span><span class="display text-xl text-accent">26</span><span class="label ml-1">Match Prediction Lab</span></div>
  <div class="space-y-12">
    <header><div class="flex items-center gap-3 mb-6"><span class="label">Bracket</span><span class="hairline flex-1"></span><span class="label">End-to-End Simulation</span></div>
      <h1 class="display text-6xl lg:text-8xl">The<br>Bracket</h1>
      <p class="text-dim mt-4">${esc(label)}</p></header>
    ${body}
  </div></div></div></body></html>`;
}

// ---------- render ----------

function loadCss() {
  const dir = path.join(ROOT, 'client', 'dist', 'assets');
  const file = fs.existsSync(dir) && fs.readdirSync(dir).find(f => f.endsWith('.css'));
  if (!file) throw new Error('client/dist has no CSS — run `npm run build` in client/ first');
  return fs.readFileSync(path.join(dir, file), 'utf8');
}

function screenshot(html, outFile, height) {
  const browser = BROWSERS.find(b => fs.existsSync(b));
  if (!browser) throw new Error('No Edge or Chrome found for rendering');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wc-render-'));
  const htmlFile = path.join(tmp, 'page.html');
  fs.writeFileSync(htmlFile, html);
  try {
    execFileSync(browser, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
      `--user-data-dir=${path.join(tmp, 'profile')}`, `--window-size=${PAGE_WIDTH},${height}`,
      '--virtual-time-budget=8000', `--screenshot=${outFile}`, `file:///${htmlFile.replace(/\\/g, '/')}`,
    ], { stdio: 'pipe', timeout: 60000 });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (!fs.existsSync(outFile)) throw new Error(`Browser did not write ${outFile}`);
}

function main() {
  const css = loadCss();
  for (const { id, label } of RUNS) {
    const run = loadRun(id);
    screenshot(page(css, label, knockout(run)), path.join(__dirname, `bracket_${id}.png`), 1830);
    screenshot(page(css, label, groupStage(run)), path.join(__dirname, `groups_${id}.png`), 2090);
    console.log(`Rendered ${id}: champion ${run.champion}`);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
