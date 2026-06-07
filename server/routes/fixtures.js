const express = require('express');
const axios = require('axios');
const path = require('path');
const { readJSON, writeJSON, DATA_DIR } = require('../utils/storage');

const router = express.Router();
const FIXTURES_FILE = path.join(DATA_DIR, 'fixtures.json');

async function loadFixtures() {
  const cached = readJSON(FIXTURES_FILE);
  if (cached) return cached;
  const url = 'https://raw.githubusercontent.com/openfootball/worldcup.json/master/2026/worldcup.json';
  try {
    const { data } = await axios.get(url, { timeout: 15000 });
    writeJSON(FIXTURES_FILE, data);
    return data;
  } catch (e) {
    return { error: e.message, rounds: [] };
  }
}

router.get('/', async (_req, res, next) => {
  try { res.json(await loadFixtures()); } catch (e) { next(e); }
});

router.get('/group/:group', async (req, res, next) => {
  try {
    const data = await loadFixtures();
    const target = req.params.group.toUpperCase();
    // openfootball worldcup.json is a flat { name, matches: [...] } structure
    const matches = (data.matches || []).filter(m =>
      (m.group || '').toUpperCase().includes(target)
    );
    res.json({ group: target, matches });
  } catch (e) { next(e); }
});

router.get('/live', async (_req, res, next) => {
  try {
    const key = process.env.API_FOOTBALL_KEY;
    if (!key || key === 'your_free_key_here') {
      return res.status(400).json({
        error: 'API_FOOTBALL_KEY not configured. Register free at dashboard.api-football.com',
      });
    }
    const { data } = await axios.get('https://v3.football.api-sports.io/fixtures', {
      params: { league: 1, season: 2026, live: 'all' },
      headers: { 'x-apisports-key': key },
      timeout: 15000,
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.get('/:id/lineups', async (req, res, next) => {
  try {
    const key = process.env.API_FOOTBALL_KEY;
    if (!key || key === 'your_free_key_here') {
      return res.status(400).json({ error: 'API_FOOTBALL_KEY not configured' });
    }
    const { data } = await axios.get('https://v3.football.api-sports.io/fixtures/lineups', {
      params: { fixture: req.params.id },
      headers: { 'x-apisports-key': key },
      timeout: 15000,
    });
    res.json(data);
  } catch (e) { next(e); }
});

module.exports = router;
