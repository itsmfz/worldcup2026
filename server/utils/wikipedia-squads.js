// Free squad source: Wikipedia "2026 FIFA World Cup squads" page.
// Parses the article wikitext (no key, no card) into our player schema.

const axios = require('axios');
const TEAMS = require('../scripts/team-data');
const { defaultPlayer } = require('./player-schema');
const { climateProfile } = require('./climate-profiles');

const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const PAGE = '2026 FIFA World Cup squads';
const TOURNAMENT_YEAR = 2026;

// ---- team-name matching ----------------------------------------------------

function norm(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '');
}

// Wikipedia sometimes uses different names than our containers.
const ALIASES = {
  IRN: ['iran', 'iriran'],
  CIV: ['ivorycoast', 'cotedivoire'],
  CZE: ['czechia', 'czechrepublic'],
  KOR: ['southkorea', 'korearepublic', 'korea'],
  USA: ['unitedstates', 'usa', 'unitedstatesofamerica'],
  TUR: ['turkey', 'turkiye'],
  BIH: ['bosniaandherzegovina', 'bosniaherzegovina'],
  RSA: ['southafrica'],
  CPV: ['capeverde', 'caboverde'],
  COD: ['drcongo', 'congodr', 'democraticrepublicofthecongo'],
  CUW: ['curacao'],
};

function buildTeamLookup() {
  const map = new Map();
  for (const t of TEAMS) {
    map.set(norm(t.name), t.code);
    for (const a of ALIASES[t.code] || []) map.set(norm(a), t.code);
  }
  return map;
}

// ---- wikitext parsing ------------------------------------------------------

// Split a template's inner text on top-level "|" (ignores nested {{}} and [[]]).
function splitTopLevel(inner) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    const two = inner.substr(i, 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if (two === '}}' || two === ']]') { depth = Math.max(0, depth - 1); cur += two; i++; continue; }
    if (inner[i] === '|' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += inner[i];
  }
  parts.push(cur);
  return parts;
}

// Find every {{...}} template whose name passes `predicate`. Returns {index, inner}.
function extractTemplates(text, predicate) {
  const out = [];
  for (let i = 0; i < text.length - 1; i++) {
    if (text[i] !== '{' || text[i + 1] !== '{') continue;
    let depth = 0;
    let j = i;
    for (; j < text.length - 1; j++) {
      if (text[j] === '{' && text[j + 1] === '{') { depth++; j++; }
      else if (text[j] === '}' && text[j + 1] === '}') { depth--; j++; if (depth === 0) break; }
    }
    const inner = text.slice(i + 2, j - 1);
    const name = (inner.split('|')[0] || '').trim().toLowerCase();
    if (predicate(name)) out.push({ index: i, inner });
    i = j;
  }
  return out;
}

function cleanWikiText(v) {
  return (v || '')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a)
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[{}[\]]/g, '')
    .trim();
}

function cleanName(v) {
  v = (v || '').trim();
  const sn = v.match(/\{\{\s*sortname\s*\|([^|}]*)\|([^|}]*)/i);
  if (sn) return `${sn[1].trim()} ${sn[2].trim()}`.replace(/\s+/g, ' ').trim();
  return cleanWikiText(v);
}

function ageFromBirthTemplate(v) {
  if (!v) return 0;
  const years = (v.match(/\b(19[6-9]\d|20[01]\d)\b/g) || []).map(Number)
    .filter(y => y >= 1965 && y <= 2011);
  if (!years.length) return 0;
  return TOURNAMENT_YEAR - years[0];
}

function toInt(v) {
  const m = (v || '').replace(/<[^>]*>/g, '').match(/-?\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

function normalizePosition(p) {
  const up = (p || '').toUpperCase().trim();
  if (['GK', 'DF', 'MF', 'FW'].includes(up)) return up;
  if (up.startsWith('G')) return 'GK';
  if (up.startsWith('D')) return 'DF';
  if (up.startsWith('M')) return 'MF';
  if (up.startsWith('F') || up.startsWith('A') || up.startsWith('S')) return 'FW';
  return 'MF';
}

// Strength of the league a player's club belongs to (by club nation code).
// This is the key signal that separates elite teams (players in top-5 leagues)
// from minnows (players in domestic/lower leagues). 0..10 scale.
const LEAGUE_TIER = {
  ENG: 10, ESP: 10, ITA: 9, GER: 9, FRA: 8,
  POR: 6, NED: 6, BEL: 5, TUR: 5, SAU: 5, BRA: 5,
  USA: 4, MEX: 4, ARG: 4, GRE: 4, SCO: 4, AUT: 4, SUI: 4, RUS: 4,
  JPN: 3, KOR: 3, CRO: 3, DEN: 3, NOR: 3, CZE: 3, UKR: 3, SRB: 3,
};
const DEFAULT_LEAGUE_TIER = 2;

// Genuine elite clubs get an extra bump on top of their league.
const ELITE_CLUBS = [
  'real madrid', 'barcelona', 'manchester city', 'liverpool', 'arsenal',
  'bayern', 'paris saint-germain', 'inter milan', 'internazionale',
  'atletico madrid', 'atlético madrid', 'napoli', 'chelsea',
  'manchester united', 'tottenham', 'juventus', 'milan',
  'borussia dortmund', 'bayer leverkusen', 'newcastle', 'aston villa', 'atalanta',
];

// 0..16 — combined club quality factor.
function clubFactor(clubName, clubNat) {
  const league = LEAGUE_TIER[(clubNat || '').toUpperCase()] ?? DEFAULT_LEAGUE_TIER;
  const name = (clubName || '').toLowerCase();
  const elite = ELITE_CLUBS.some(c => name.includes(c)) ? 6 : 0;
  return league + elite;
}

// Age/peak curve — rises to ~21, plateaus through the prime, declines after 29.
// This is what stops 33-35 yr-old veterans (banked caps + career goals) being
// rated like peak-age players.
function ageMultiplier(age) {
  if (!age || age < 17) return 0.93;
  if (age <= 20) return 0.90 + (age - 17) * 0.0333;     // 17→0.90 .. 20→1.0
  if (age <= 29) return 1.0;                            // prime plateau
  if (age <= 32) return 1.0 - (age - 29) * 0.035;       // 30→.965 .. 32→.895
  return Math.max(0.70, 0.895 - (age - 32) * 0.052);    // 33→.843 .. 36→.687
}

const POS_BASE_G = { FW: 0.34, MF: 0.12, DF: 0.045, GK: 0 };

// Derive playing-stat estimates from caps + intl goals + age + club tier.
// NOTE: career international goals are deliberately given LOW weight — they
// inflate veterans. Real recent (2022-24) output comes from the API-Football
// enrichment, which writes player.real_stats and overrides these.
function deriveStats(pos, caps, intlGoals, age, clubName, clubNat) {
  caps = Math.max(0, caps || 0);
  intlGoals = Math.max(0, intlGoals || 0);
  const exp = Math.min(caps, 130) / 130;
  const goalsPerCap = caps > 8 ? intlGoals / caps : 0;
  const cf = clubFactor(clubName, clubNat);      // 2..16
  const cMul = 0.82 + cf / 26;                   // club output scaler
  const ageM = ageMultiplier(age);

  // goals/90 = position baseline + a LIGHT career-rate nudge, scaled by club & age
  const goalWeight = pos === 'FW' ? 0.45 : pos === 'MF' ? 0.32 : pos === 'DF' ? 0.14 : 0;
  let g = (POS_BASE_G[pos] || 0.1) + goalsPerCap * goalWeight;
  g *= cMul * ageM;
  const gCap = pos === 'FW' ? 0.95 : pos === 'MF' ? 0.5 : pos === 'DF' ? 0.2 : 0;
  g = Math.min(g, gCap);

  let def = pos === 'GK' ? 1.2 : pos === 'DF' ? 9.5 : pos === 'MF' ? 6.5 : 2.5;
  def *= (0.9 + cf / 55) * (0.92 + ageM * 0.08);

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // rating = experience + club quality, then an age adjustment (veterans decline)
  const baseRating = 63 + exp * 9 + cf * 1.4 + (intlGoals > 25 ? 2 : 0);
  const rating = clamp(Math.round(baseRating + (ageM - 1) * 22), 52, 95);

  return {
    rating,
    form_score: 70,
    goals_per_90: Number(g.toFixed(2)),
    assists_per_90: Number((g * 0.55).toFixed(2)),
    defensive_actions_per_90: Number(def.toFixed(1)),
    big_tournament_performance: Math.round(60 + exp * 22 + cf * 0.9),
    injury_risk: age > 33 ? 22 : age > 30 ? 14 : age > 27 ? 9 : 7,
    set_piece_threat: pos === 'FW' || pos === 'MF' ? 55 : 35,
    pressure_rating: clamp(Math.round(62 + exp * 18 + cf), 55, 95),
    h2h_vs_top10: clamp(Math.round(60 + exp * 16 + cf * 1.2), 55, 95),
  };
}

function parsePlayerTemplate(inner) {
  const params = {};
  for (const part of splitTopLevel(inner).slice(1)) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    params[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
  }
  const name = cleanName(params.name || params.player || '');
  if (!name) return null;

  const pos = normalizePosition(params.pos || params.position || '');
  const caps = toInt(params.caps);
  const goals = toInt(params.goals);
  const age = ageFromBirthTemplate(params.age || params.dob || params.birthdate || '');
  const club = cleanWikiText(params.club || '');
  const clubNat = (params.clubnat || '').toUpperCase().trim();
  const shirt = toInt(params.no);

  return defaultPlayer({
    name,
    position: pos,
    club,
    club_nation: clubNat || null,
    age,
    shirt_number: shirt || null,
    caps,
    international_goals: goals,
    ...deriveStats(pos, caps, goals, age, club, clubNat),
    notes: 'Imported from Wikipedia (2026 FIFA World Cup squads)',
  });
}

// ---- public API ------------------------------------------------------------

async function fetchWikitext() {
  const { data } = await axios.get(WIKI_API, {
    params: {
      action: 'parse', page: PAGE, prop: 'wikitext',
      format: 'json', formatversion: 2, redirects: 1,
    },
    headers: { 'User-Agent': 'WorldCup2026PredictionLab/1.0 (study project; contact: local)' },
    timeout: 25000,
  });
  if (!data?.parse?.wikitext) throw new Error('Wikipedia returned no wikitext');
  return data.parse.wikitext;
}

// Returns { CODE: [player, ...], ... } for every team Wikipedia currently lists.
async function fetchAllSquads() {
  const wikitext = await fetchWikitext();
  const lookup = buildTeamLookup();

  // headers: == X == (level 2, e.g. groups) / === X === (level 3, teams) / ====
  const headers = [];
  const headerRe = /^(={2,4})\s*(.+?)\s*\1\s*$/gm;
  let hm;
  while ((hm = headerRe.exec(wikitext)) !== null) {
    headers.push({ index: hm.index, title: hm[2].trim(), level: hm[1].length });
  }

  const playerTpls = extractTemplates(
    wikitext,
    name => name.startsWith('nat fs') && name.includes('player')
  );

  const squads = {};
  for (const tpl of playerTpls) {
    // Attribute to the team whose header DIRECTLY precedes this player.
    // If the nearest header is an unrecognized team (not in our 48), skip the
    // player rather than absorbing it into the previous recognized team.
    let nearest = null;
    for (let h = headers.length - 1; h >= 0; h--) {
      if (headers[h].index < tpl.index) { nearest = headers[h]; break; }
    }
    if (!nearest || nearest.level < 3) continue; // not inside a team subsection
    const code = lookup.get(norm(nearest.title));
    if (!code) continue; // team not among our 48 — don't misattribute
    const player = parsePlayerTemplate(tpl.inner);
    if (!player) continue;
    (squads[code] = squads[code] || []).push(player);
  }

  // Stamp each player's pitch_performance from their nation's climate profile,
  // so the venue modifier (altitude / heat / cold) has real signal.
  const codeToCountry = {};
  for (const t of TEAMS) codeToCountry[t.code] = t.name;
  for (const code of Object.keys(squads)) {
    const profile = climateProfile(codeToCountry[code] || '');
    for (const p of squads[code]) p.pitch_performance = { ...profile };
  }
  return squads;
}

module.exports = { fetchAllSquads, fetchWikitext, _internals: { parsePlayerTemplate, deriveStats } };
