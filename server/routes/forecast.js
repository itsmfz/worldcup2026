const express = require('express');
const path = require('path');
const { forecast } = require('../engine/tournament');
const { readJSON, writeJSON, DATA_DIR } = require('../utils/storage');

const router = express.Router();
const FORECAST_FILE = path.join(DATA_DIR, 'forecast.json');

// Run a fresh whole-tournament forecast.
router.post('/', (req, res, next) => {
  try {
    const { iterations = 1500, injuries = false } = req.body || {};
    const capped = Math.min(Math.max(Number(iterations) || 1500, 100), 5000);
    const result = forecast({ iterations: capped, injuries: Boolean(injuries) });
    writeJSON(FORECAST_FILE, result);
    res.json(result);
  } catch (e) { next(e); }
});

// Return the most recent forecast (so the tab shows something on load).
router.get('/', (_req, res) => {
  res.json(readJSON(FORECAST_FILE) || { empty: true, teams: [] });
});

module.exports = router;
