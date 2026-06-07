require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const teams = require('./routes/teams');
const fixtures = require('./routes/fixtures');
const players = require('./routes/players');
const venues = require('./routes/venues');
const h2h = require('./routes/h2h');
const simulate = require('./routes/simulate');
const forecast = require('./routes/forecast');
const standings = require('./routes/standings');
const elo = require('./routes/elo');
const admin = require('./routes/admin');
const parseImage = require('./routes/parse-image');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    keys: {
      api_football: Boolean(process.env.API_FOOTBALL_KEY && process.env.API_FOOTBALL_KEY !== 'your_free_key_here'),
      balldontlie: Boolean(process.env.BALLDONTLIE_KEY && process.env.BALLDONTLIE_KEY !== 'your_free_key_here'),
    },
  });
});

app.use('/api/teams', teams);
app.use('/api/fixtures', fixtures);
app.use('/api/players', players);
app.use('/api/venues', venues);
app.use('/api/h2h', h2h);
app.use('/api/simulate', simulate);
app.use('/api/forecast', forecast);
app.use('/api/standings', standings);
app.use('/api/elo', elo);
app.use('/api/admin', admin);
app.use('/api/parse-image', parseImage);

// In production (hosted), the frontend is built to client/dist and Express
// serves it from the same origin so /api/* and the React app share a URL.
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.use((err, req, res, _next) => {
  // axios errors carry huge config/response objects — log only what matters
  const status = err.response?.status;
  console.error(`[err] ${req.method} ${req.path} ::`, err.code || '', err.message, status ? `(upstream ${status})` : '');
  res.status(500).json({ error: err.message || 'Internal error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`[worldcup2026] server on http://localhost:${PORT}`);
});
