const express = require('express');
const axios = require('axios');
const { listTeams, readHistorical } = require('../utils/storage');

const router = express.Router();
const BDL_BASE = 'https://api.balldontlie.io/fifa/worldcup/v1';

function bdlHeaders() {
  const key = process.env.BALLDONTLIE_KEY;
  return key && key !== 'your_free_key_here' ? { Authorization: key } : null;
}

router.get('/search', async (req, res, next) => {
  try {
    const headers = bdlHeaders();
    if (!headers) return res.status(400).json({ error: 'BALLDONTLIE_KEY not configured' });
    const { data } = await axios.get(`${BDL_BASE}/players`, {
      params: { search: req.query.name || '' },
      headers, timeout: 15000,
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.get('/:id/stats', async (req, res, next) => {
  try {
    const headers = bdlHeaders();
    if (!headers) return res.status(400).json({ error: 'BALLDONTLIE_KEY not configured' });
    const { data } = await axios.get(`${BDL_BASE}/stats`, {
      params: { 'player_ids[]': req.params.id, 'seasons[]': 2026 },
      headers, timeout: 15000,
    });
    res.json(data);
  } catch (e) { next(e); }
});

router.get('/:id/history', (req, res) => {
  const id = Number(req.params.id);
  const history = [];
  for (const year of [2018, 2022, 2026]) {
    const data = readHistorical(year);
    if (!data) continue;
    const teams = listTeams();
    for (const t of teams) {
      for (const p of t.squad || []) {
        if (p.balldontlie_id === id) {
          history.push({ year, team: t.name, name: p.name, position: p.position });
        }
      }
    }
  }
  res.json({ id, history });
});

module.exports = router;
