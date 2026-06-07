const express = require('express');
const path = require('path');
const fs = require('fs');

const router = express.Router();
const LAB = path.join(__dirname, '..', 'elo-lab');

function read(file) {
  try { return JSON.parse(fs.readFileSync(path.join(LAB, file), 'utf8')); }
  catch { return null; }
}

// Read-only view of the standalone Elo lab's output. Independent of the live
// Monte Carlo prediction engine — it only serves the pre-computed JSON.
router.get('/', (_req, res) => {
  const ratings = read('elo-ratings.json');
  const backtest = read('elo-backtest.json');
  if (!ratings || !backtest) {
    return res.json({ empty: true, hint: 'Run `npm run elo:test` to generate the Elo data.' });
  }
  res.json({
    generatedAt: ratings.generatedAt,
    teams: ratings.teams || [],
    backtest,
  });
});

module.exports = router;
