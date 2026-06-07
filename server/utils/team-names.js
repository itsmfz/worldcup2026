// Resolve free-form team names (from openfootball historical data) to our codes.
const TEAMS = require('../scripts/team-data');

function norm(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '');
}

const ALIASES = {
  IRN: ['iran', 'iriran'],
  CIV: ['ivorycoast', 'cotedivoire'],
  CZE: ['czechia', 'czechrepublic'],
  KOR: ['southkorea', 'korearepublic', 'korea'],
  USA: ['unitedstates', 'usa', 'unitedstatesofamerica'],
  TUR: ['turkey', 'turkiye'],
};

const lookup = new Map();
for (const t of TEAMS) {
  lookup.set(norm(t.name), t.code);
  for (const a of ALIASES[t.code] || []) lookup.set(norm(a), t.code);
}

function resolveCode(name) {
  return lookup.get(norm(name)) || null;
}

module.exports = { resolveCode, norm };
