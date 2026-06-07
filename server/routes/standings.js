const express = require('express');
const axios = require('axios');
const { isoFor } = require('../utils/iso-codes');

const router = express.Router();

// Live group standings from API-Football — points update automatically as
// matches are played. Cached 5 min to stay light.
let cache = null;
let cacheAt = 0;
const TTL = 5 * 60 * 1000;

router.get('/', async (_req, res, next) => {
  try {
    if (cache && Date.now() - cacheAt < TTL) return res.json(cache);

    const key = process.env.API_FOOTBALL_KEY;
    if (!key || key === 'your_free_key_here') {
      return res.status(400).json({ error: 'API_FOOTBALL_KEY not configured' });
    }

    const { data } = await axios.get('https://v3.football.api-sports.io/standings', {
      params: { league: 1, season: 2026 },
      headers: { 'x-apisports-key': key },
      timeout: 15000,
    });

    const raw = data.response?.[0]?.league?.standings || [];
    const groups = {};
    for (const grp of raw) {
      for (const row of grp) {
        const g = (row.group || '').replace(/group/i, '').trim().toUpperCase();
        if (!g) continue;
        (groups[g] = groups[g] || []).push({
          name: row.team?.name,
          iso: isoFor(row.team?.name),
          rank: row.rank,
          points: row.points || 0,
          played: row.all?.played || 0,
          win: row.all?.win || 0,
          draw: row.all?.draw || 0,
          lose: row.all?.lose || 0,
          gf: row.all?.goals?.for || 0,
          ga: row.all?.goals?.against || 0,
          gd: row.goalsDiff || 0,
        });
      }
    }
    for (const g of Object.keys(groups)) groups[g].sort((a, b) => a.rank - b.rank);

    cache = { groups, updatedAt: new Date().toISOString() };
    cacheAt = Date.now();
    res.json(cache);
  } catch (e) { next(e); }
});

module.exports = router;
