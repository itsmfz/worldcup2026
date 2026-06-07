// ============================================================================
// ELO ENGINE — standalone experiment. Does NOT touch the live prediction model.
//
// Computes an Elo rating for every national team from the full history of
// international results, and provides outcome-probability + scoring helpers so
// the rating can be backtested against past World Cups.
// ============================================================================

// --- CSV ---------------------------------------------------------------------

function parseCSV(text) {
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// --- Elo parameters ----------------------------------------------------------

const HFA = 70;            // home-field advantage, in Elo points (0 if neutral)
const START_RATING = 1500;

// K-factor base by match importance (World Football Elo style).
function tournamentWeight(t) {
  const s = (t || '').toLowerCase();
  if (s.includes('world cup') && !s.includes('qualif')) return 60;
  if (s.includes('confederations')) return 50;
  if ((s.includes('euro') || s.includes('copa am') || s.includes('african cup') ||
       s.includes('asian cup') || s.includes('gold cup')) && !s.includes('qualif')) return 50;
  if (s.includes('nations league')) return 40;
  if (s.includes('qualif')) return 40;
  if (s.includes('friendly')) return 20;
  return 30;
}

// Goal-difference multiplier — bigger wins move the rating more.
function goalMultiplier(margin) {
  const m = Math.abs(margin);
  if (m <= 1) return 1.0;
  if (m === 2) return 1.5;
  if (m === 3) return 1.75;
  return 1.75 + (m - 3) / 8;
}

function expectedScore(ratingDiff) {
  return 1 / (1 + Math.pow(10, -ratingDiff / 400));
}

// --- run ---------------------------------------------------------------------

// Process matches chronologically. Returns final ratings + a pre-match record
// for every game (so any subset can be backtested without look-ahead).
function runElo(matches) {
  const ratings = new Map();
  const get = t => (ratings.has(t) ? ratings.get(t) : START_RATING);
  const records = [];

  for (const m of matches) {
    const rH = get(m.home);
    const rA = get(m.away);
    const dr = rH - rA + (m.neutral ? 0 : HFA);
    const expHome = expectedScore(dr);
    const actual = m.hs > m.as ? 1 : m.hs < m.as ? 0 : 0.5;

    records.push({
      date: m.date, home: m.home, away: m.away, tournament: m.tournament,
      preH: rH, preA: rA, neutral: m.neutral, dr, expHome,
      outcome: m.hs > m.as ? 'H' : m.hs < m.as ? 'A' : 'D',
    });

    const k = tournamentWeight(m.tournament) * goalMultiplier(m.hs - m.as);
    const delta = k * (actual - expHome);
    ratings.set(m.home, rH + delta);
    ratings.set(m.away, rA - delta);
  }
  return { ratings, records };
}

// --- probabilities + scoring -------------------------------------------------

// Split an expected score into Win/Draw/Loss given a draw probability.
function outcomeProbs(expHome, pDraw) {
  let pH = expHome - pDraw / 2;
  let pA = 1 - expHome - pDraw / 2;
  pH = Math.max(0.001, pH);
  pA = Math.max(0.001, pA);
  const pD = Math.max(0.001, pDraw);
  const s = pH + pD + pA;
  return { H: pH / s, D: pD / s, A: pA / s };
}

function brier(p, outcome) {
  const o = { H: 0, D: 0, A: 0 }; o[outcome] = 1;
  return (p.H - o.H) ** 2 + (p.D - o.D) ** 2 + (p.A - o.A) ** 2;
}

function logLoss(p, outcome) {
  return -Math.log(Math.max(1e-9, p[outcome]));
}

// Ranked Probability Score — the standard metric for ordered W/D/L forecasts.
function rps(p, outcome) {
  const o = { H: 0, D: 0, A: 0 }; o[outcome] = 1;
  const c1 = p.H - o.H;
  const c2 = (p.H + p.D) - (o.H + o.D);
  return 0.5 * (c1 * c1 + c2 * c2);
}

module.exports = {
  parseCSV, runElo, expectedScore, tournamentWeight, goalMultiplier,
  outcomeProbs, brier, logLoss, rps, HFA, START_RATING,
};
