#!/usr/bin/env node
// ============================================================================
// ELO LAB — build Elo ratings from international football history and backtest
// them against the 2018 & 2022 World Cups.  node server/elo-lab/run-elo.js
//
// Standalone — reads only the historical results dataset + team-data (for
// display). Writes elo-ratings.json + elo-backtest.json into this folder.
// Does not touch or depend on the live prediction engine.
// ============================================================================

const fs = require('fs');
const path = require('path');
const axios = require('axios');
const elo = require('./elo-engine');
const TEAMS = require('../scripts/team-data');

const DATA_DIR = path.join(__dirname, 'data');
const CSV_PATH = path.join(DATA_DIR, 'results.csv');
const CSV_URL = 'https://raw.githubusercontent.com/martj42/international_results/master/results.csv';

function norm(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
}
// our team name -> dataset name aliases
const ALIAS = {
  usa: ['unitedstates'], czechrepublic: ['czechia'], southkorea: ['korearepublic'],
  ivorycoast: ['cotedivoire'], bosniaherzegovina: ['bosniaandherzegovina'],
};

async function loadCSV() {
  if (fs.existsSync(CSV_PATH)) return fs.readFileSync(CSV_PATH, 'utf8');
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  console.log('[elo] downloading international results dataset...');
  const { data } = await axios.get(CSV_URL, { timeout: 30000, responseType: 'text' });
  fs.writeFileSync(CSV_PATH, data);
  return data;
}

function mean(arr) { return arr.reduce((s, x) => s + x, 0) / (arr.length || 1); }
function fmt(n, d = 3) { return Number(n).toFixed(d); }

(async () => {
  const rows = elo.parseCSV(await loadCSV());
  const head = rows[0];
  const ix = {};
  head.forEach((h, i) => { ix[h.trim()] = i; });

  // played matches only (future fixtures carry NA scores)
  const matches = [];
  for (const r of rows.slice(1)) {
    const hs = Number(r[ix.home_score]);
    const as = Number(r[ix.away_score]);
    if (!Number.isFinite(hs) || !Number.isFinite(as)) continue;
    matches.push({
      date: r[ix.date], home: r[ix.home_team], away: r[ix.away_team],
      hs, as, tournament: r[ix.tournament],
      neutral: String(r[ix.neutral]).toUpperCase() === 'TRUE',
    });
  }
  matches.sort((a, b) => a.date.localeCompare(b.date));
  console.log(`[elo] processed ${matches.length.toLocaleString()} played internationals (${matches[0].date} → ${matches[matches.length - 1].date})`);

  const { ratings, records } = elo.runElo(matches);

  // --- empirical draw model: draw rate vs |effective rating gap| -------------
  const isTestMatch = rec => rec.tournament === 'FIFA World Cup' &&
    (rec.date.startsWith('2018') || rec.date.startsWith('2022'));
  const BUCKET = 40;
  const drawTally = {}; // bucket -> {draws, total}
  for (const rec of records) {
    if (isTestMatch(rec)) continue; // don't fit the draw model on the test set
    const b = Math.min(12, Math.floor(Math.abs(rec.dr) / BUCKET));
    (drawTally[b] = drawTally[b] || { draws: 0, total: 0 });
    drawTally[b].total++;
    if (rec.outcome === 'D') drawTally[b].draws++;
  }
  const pDrawForGap = absDr => {
    const b = Math.min(12, Math.floor(absDr / BUCKET));
    const t = drawTally[b];
    return t && t.total > 30 ? t.draws / t.total : 0.22;
  };

  // --- backtest on the 2018 & 2022 World Cups --------------------------------
  function backtest(year) {
    const set = records.filter(r => isTestMatch(r) && r.date.startsWith(year));
    const eloM = { brier: [], log: [], rps: [], hit: [] };
    const naiveM = { brier: [], log: [], rps: [], hit: [] };
    const naive = { H: 1 / 3, D: 1 / 3, A: 1 / 3 };
    let draws = 0;
    for (const r of set) {
      const p = elo.outcomeProbs(r.expHome, pDrawForGap(Math.abs(r.dr)));
      eloM.brier.push(elo.brier(p, r.outcome));
      eloM.log.push(elo.logLoss(p, r.outcome));
      eloM.rps.push(elo.rps(p, r.outcome));
      eloM.hit.push((['H', 'D', 'A'].sort((a, b) => p[b] - p[a])[0]) === r.outcome ? 1 : 0);
      naiveM.brier.push(elo.brier(naive, r.outcome));
      naiveM.log.push(elo.logLoss(naive, r.outcome));
      naiveM.rps.push(elo.rps(naive, r.outcome));
      naiveM.hit.push(0);
      if (r.outcome === 'D') draws++;
    }
    return {
      year, matches: set.length, drawRate: set.length ? draws / set.length : 0,
      elo: { accuracy: mean(eloM.hit), brier: mean(eloM.brier), logLoss: mean(eloM.log), rps: mean(eloM.rps) },
      naive: { brier: mean(naiveM.brier), logLoss: mean(naiveM.log), rps: mean(naiveM.rps) },
    };
  }

  const r2018 = backtest('2018');
  const r2022 = backtest('2022');
  const allTest = records.filter(isTestMatch);
  const combined = (() => {
    const m = { brier: [], log: [], rps: [], hit: [] };
    for (const r of allTest) {
      const p = elo.outcomeProbs(r.expHome, pDrawForGap(Math.abs(r.dr)));
      m.brier.push(elo.brier(p, r.outcome));
      m.log.push(elo.logLoss(p, r.outcome));
      m.rps.push(elo.rps(p, r.outcome));
      m.hit.push((['H', 'D', 'A'].sort((a, b) => p[b] - p[a])[0]) === r.outcome ? 1 : 0);
    }
    return { matches: allTest.length, accuracy: mean(m.hit), brier: mean(m.brier), logLoss: mean(m.log), rps: mean(m.rps) };
  })();

  // --- current Elo ratings for the 48 World Cup 2026 teams -------------------
  const ratingByNorm = new Map();
  for (const [name, r] of ratings) ratingByNorm.set(norm(name), r);
  const lookup = ourName => {
    const n = norm(ourName);
    if (ratingByNorm.has(n)) return ratingByNorm.get(n);
    for (const a of ALIAS[n] || []) if (ratingByNorm.has(a)) return ratingByNorm.get(a);
    return null;
  };
  const wcRatings = TEAMS
    .map(t => ({ code: t.code, name: t.name, group: t.group, elo: lookup(t.name) }))
    .sort((a, b) => (b.elo || 0) - (a.elo || 0));

  // --- report ----------------------------------------------------------------
  const line = '─'.repeat(64);
  console.log('\n' + line);
  console.log('  ELO BACKTEST — World Cup match outcome prediction');
  console.log(line);
  for (const r of [r2018, r2022]) {
    console.log(`\n  ${r.year} World Cup — ${r.matches} matches (${fmt(r.drawRate * 100, 1)}% draws)`);
    console.log(`    Elo    · accuracy ${fmt(r.elo.accuracy * 100, 1)}%  Brier ${fmt(r.elo.brier)}  log-loss ${fmt(r.elo.logLoss)}  RPS ${fmt(r.elo.rps)}`);
    console.log(`    Naive  ·                  Brier ${fmt(r.naive.brier)}  log-loss ${fmt(r.naive.logLoss)}  RPS ${fmt(r.naive.rps)}`);
  }
  console.log(`\n  COMBINED (2018 + 2022) — ${combined.matches} matches`);
  console.log(`    Elo accuracy ${fmt(combined.accuracy * 100, 1)}%  ·  Brier ${fmt(combined.brier)}  ·  log-loss ${fmt(combined.logLoss)}  ·  RPS ${fmt(combined.rps)}`);
  const naiveRps = (r2018.naive.rps * r2018.matches + r2022.naive.rps * r2022.matches) / combined.matches;
  console.log(`    naive baseline RPS ${fmt(naiveRps)}  →  Elo improves it by ${fmt((1 - combined.rps / naiveRps) * 100, 1)}%`);

  console.log('\n' + line);
  console.log('  WORLD CUP 2026 — current Elo ratings');
  console.log(line);
  wcRatings.forEach((t, i) => {
    const bar = '█'.repeat(Math.round(((t.elo || 1400) - 1400) / 20));
    console.log(`  ${String(i + 1).padStart(2)}. ${t.name.padEnd(22)} ${t.elo ? Math.round(t.elo) : ' n/a'}  ${bar}`);
  });

  fs.writeFileSync(path.join(__dirname, 'elo-ratings.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), teams: wcRatings }, null, 2));
  fs.writeFileSync(path.join(__dirname, 'elo-backtest.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), wc2018: r2018, wc2022: r2022, combined }, null, 2));
  console.log('\n[elo] wrote elo-ratings.json + elo-backtest.json\n');
})();
