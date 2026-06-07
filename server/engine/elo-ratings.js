// Loads the validated Elo ratings (from the Elo lab) and exposes a team-strength
// multiplier used to calibrate the squad model. The squad model captures texture
// (which lines are relatively stronger) but compresses overall strength; Elo is
// results-based and backtested, so it sets the baseline separation between teams.

const fs = require('fs');
const path = require('path');

let RATINGS = {};   // code -> elo
let MEAN = 1880;
let loaded = false;

function load() {
  if (loaded) return;
  loaded = true;
  try {
    const file = path.join(__dirname, '..', 'elo-lab', 'elo-ratings.json');
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const vals = [];
    for (const t of data.teams || []) {
      if (t.elo != null) { RATINGS[t.code] = t.elo; vals.push(t.elo); }
    }
    if (vals.length) MEAN = vals.reduce((s, x) => s + x, 0) / vals.length;
  } catch { /* lab not generated — multiplier stays neutral */ }
}

// ELO_EXP controls how strongly Elo separates teams. 0 = ignore Elo entirely
// (pure squad model); higher = wider, more Elo-driven separation. Calibrated so
// a top side beats a minnow ~2:1 in a single match (see scripts/calibrate-elo).
const ELO_EXP = 2.2;

function getElo(code) {
  load();
  return RATINGS[code] ?? null;
}

// Multiplier applied to BOTH a team's attack and defense. >1 for strong teams
// (score more, concede less); <1 for weak teams. Neutral (1.0) when Elo missing.
function eloMultiplier(code) {
  load();
  const r = RATINGS[code];
  if (r == null) return 1;
  return Math.pow(r / MEAN, ELO_EXP);
}

module.exports = { getElo, eloMultiplier, get mean() { load(); return MEAN; }, ELO_EXP };
