const express = require('express');
const { readHistorical } = require('../utils/storage');
const { summarizeH2H } = require('../engine/h2h-weights');
const { resolveCode } = require('../utils/team-names');

const router = express.Router();

// openfootball historical data is flat { matches: [...] } with team NAME strings.
function extractMatches(historical, codeA, codeB) {
  if (!historical?.matches) return [];
  const result = [];
  for (const m of historical.matches) {
    const c1 = resolveCode(m.team1);
    const c2 = resolveCode(m.team2);
    if (!c1 || !c2) continue;
    if ((c1 === codeA && c2 === codeB) || (c1 === codeB && c2 === codeA)) {
      result.push({
        date: m.date,
        teamA: c1, teamB: c2,
        scoreA: m.score?.ft?.[0] ?? 0,
        scoreB: m.score?.ft?.[1] ?? 0,
      });
    }
  }
  return result;
}

router.get('/', (req, res) => {
  const { team1, team2 } = req.query;
  if (!team1 || !team2) return res.status(400).json({ error: 'team1 and team2 required' });
  const all = [];
  for (const year of [2018, 2022]) {
    const data = readHistorical(year);
    all.push(...extractMatches(data, team1, team2));
  }
  const summary = summarizeH2H(all, team1.toUpperCase(), team2.toUpperCase());
  res.json({ ...summary, matches: all });
});

module.exports = router;
