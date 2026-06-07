const express = require('express');
const multer = require('multer');
const Tesseract = require('tesseract.js');
const axios = require('axios');
const { defaultPlayer } = require('../utils/player-schema');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

const POSITION_RE = /\b(GK|DF|MF|FW|CB|LB|RB|WB|DM|CM|AM|LW|RW|ST|CF)\b/i;
const NUMBER_RE = /^\s*(\d{1,2})[\s.\-]+(.+)$/;

async function bdlLookup(name) {
  const key = process.env.BALLDONTLIE_KEY;
  if (!key || key === 'your_free_key_here') return null;
  try {
    const { data } = await axios.get('https://api.balldontlie.io/fifa/worldcup/v1/players', {
      params: { search: name },
      headers: { Authorization: key },
      timeout: 10000,
    });
    return data?.data?.[0] || null;
  } catch { return null; }
}

router.post('/', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'image file required (field "image")' });

    const { data: { text } } = await Tesseract.recognize(req.file.buffer, 'eng');
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

    const players = [];
    for (const raw of lines) {
      let shirt = null;
      let rest = raw;
      const m = raw.match(NUMBER_RE);
      if (m) { shirt = Number(m[1]); rest = m[2]; }

      const posMatch = rest.match(POSITION_RE);
      const position = posMatch ? posMatch[1].toUpperCase() : '';
      const cleaned = rest.replace(POSITION_RE, '').trim();
      const parts = cleaned.split(/\s{2,}|\s\|\s|,/).map(s => s.trim()).filter(Boolean);

      const name = parts[0] || '';
      const club = parts[1] || '';
      if (!name || name.length < 3) continue;
      // skip noise like "STARTING XI"
      if (/^[A-Z\s]{8,}$/.test(name) && !/[a-z]/.test(name)) continue;

      const bdl = await bdlLookup(name);
      players.push(defaultPlayer({
        name,
        club,
        position,
        shirt_number: shirt,
        balldontlie_id: bdl?.id || null,
      }));
    }

    res.json({ ok: true, raw_text: text, players });
  } catch (e) { next(e); }
});

module.exports = router;
