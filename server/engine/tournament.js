// Whole-tournament Monte Carlo forecast.
// Runs the full 104-match World Cup thousands of times and aggregates each
// team's probability of reaching the knockouts, each round, and winning.
//
// Uses the REAL openfootball group structure (data/fixtures.json) so the
// forecast reflects the actual draw, and resolves each team's squad from the
// local team files — teams without a squad yet fall back to baseline strength,
// so the forecast naturally sharpens as squads get imported.

const path = require('path');
const { simulateOneMatch, buildTeamModel } = require('./monte-carlo');
const { readJSON, DATA_DIR, getTeam } = require('../utils/storage');
const { resolveCode } = require('../utils/team-names');

const STAGES = ['group', 'r32', 'r16', 'qf', 'sf', 'final', 'champion'];
const KO_SEQUENCE = ['r32', 'r16', 'qf', 'sf', 'final'];
const NEUTRAL_VENUE = { attack: 1, defense: 1 };
const NEUTRAL_H2H = { teamA: 1, teamB: 1 };
const DEFAULT_FORMATION = '4-3-3';

// ---------- load real groups + fixtures ----------

function loadGroups() {
  const fixtures = readJSON(path.join(DATA_DIR, 'fixtures.json'));
  if (!fixtures?.matches) throw new Error('fixtures.json missing — run `npm run seed` first');

  const groupMatches = fixtures.matches.filter(m => m.group);
  const groupList = {};         // 'A' -> [name, name, ...]
  const matchesByGroup = {};    // 'A' -> [match, ...]
  for (const m of groupMatches) {
    const g = m.group.replace(/group/i, '').trim().toUpperCase();
    groupList[g] = groupList[g] || [];
    matchesByGroup[g] = matchesByGroup[g] || [];
    matchesByGroup[g].push(m);
    if (!groupList[g].includes(m.team1)) groupList[g].push(m.team1);
    if (!groupList[g].includes(m.team2)) groupList[g].push(m.team2);
  }
  return { groupList, matchesByGroup };
}

function resolveTeam(name) {
  const code = resolveCode(name);
  const t = code ? getTeam(code) : null;
  const squad = t?.squad || [];
  return {
    name,
    code: code || name,
    squad,
    squadType: t?.meta?.squad_type || (squad.length ? 'partial' : 'none'),
    hasSquad: squad.length > 0,
  };
}

// ---------- injuries ----------

// Each tournament run, a player may be unavailable based on injury_risk.
// injury_risk is a season-long figure, scaled to a per-tournament chance.
function rollInjuries(squad) {
  return squad.map(p => {
    const chance = ((p.injury_risk || 0) / 100) * 0.5;
    return Math.random() < chance ? { ...p, injured: true } : p;
  });
}

// ---------- models ----------

function buildModelMap(teamObjs, names) {
  const map = new Map();
  for (const n of names) {
    for (const st of ['group', ...KO_SEQUENCE]) {
      map.set(`${n}|${st}`, buildTeamModel(teamObjs[n], st, DEFAULT_FORMATION));
    }
  }
  return map;
}

// ---------- match play ----------

function playMatch(modelA, modelB, stage) {
  return simulateOneMatch(modelA, modelB, NEUTRAL_VENUE, NEUTRAL_VENUE, NEUTRAL_H2H, { stage });
}

function playKnockout(teamA, teamB, stage, models) {
  const A = models.get(`${teamA.name}|${stage}`);
  const B = models.get(`${teamB.name}|${stage}`);
  const r = playMatch(A, B, stage);
  if (r.goalsA > r.goalsB) return teamA;
  if (r.goalsB > r.goalsA) return teamB;
  // level after 90/120 — penalty shootout, lightly weighted by overall strength
  const sA = A.attack + A.midfield + A.defense;
  const sB = B.attack + B.midfield + B.defense;
  let pA = sA / (sA + sB);
  pA = 0.5 + (pA - 0.5) * 0.4; // shootouts are near coin-flips
  return Math.random() < pA ? teamA : teamB;
}

// ---------- one full tournament ----------

function groupTable(teams, matches, models) {
  const rows = new Map();
  for (const t of teams) rows.set(t.name, { team: t, pts: 0, gf: 0, ga: 0 });
  for (const m of matches) {
    const a = rows.get(m.team1);
    const b = rows.get(m.team2);
    if (!a || !b) continue;
    const r = playMatch(models.get(`${m.team1}|group`), models.get(`${m.team2}|group`), 'group');
    a.gf += r.goalsA; a.ga += r.goalsB;
    b.gf += r.goalsB; b.ga += r.goalsA;
    if (r.goalsA > r.goalsB) a.pts += 3;
    else if (r.goalsB > r.goalsA) b.pts += 3;
    else { a.pts += 1; b.pts += 1; }
  }
  return [...rows.values()]
    .map(r => ({ ...r, gd: r.gf - r.ga }))
    .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || Math.random() - 0.5);
}

function runOneTournament(teamObjs, groupList, matchesByGroup, models) {
  const finish = {}; // name -> furthest stage reached

  const winners = [];
  const runnersUp = [];
  const thirds = [];

  for (const g of Object.keys(groupList)) {
    const teams = groupList[g].map(n => teamObjs[n]);
    const table = groupTable(teams, matchesByGroup[g], models);
    table.forEach((row, i) => {
      finish[row.team.name] = 'group';
      if (i === 0) winners.push(row);
      else if (i === 1) runnersUp.push(row);
      else if (i === 2) thirds.push(row);
    });
  }

  // 12 winners + 12 runners-up + 8 best third-placed = 32
  thirds.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || Math.random() - 0.5);
  const qualified = [...winners, ...runnersUp, ...thirds.slice(0, 8)];
  for (const q of qualified) finish[q.team.name] = 'r32';

  // Approximate seeded bracket: order qualifiers by group performance,
  // pair strongest vs weakest. (A model — not the official R32 template.)
  qualified.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || Math.random() - 0.5);
  let bracket = qualified.map(q => q.team);

  let round = [];
  for (let i = 0; i < bracket.length / 2; i++) {
    round.push([bracket[i], bracket[bracket.length - 1 - i]]);
  }

  for (let s = 0; s < KO_SEQUENCE.length; s++) {
    const stage = KO_SEQUENCE[s];
    const advancing = [];
    for (const [a, b] of round) {
      const w = playKnockout(a, b, stage, models);
      const loser = w === a ? b : a;
      finish[loser.name] = stage;
      advancing.push(w);
    }
    if (stage === 'final') {
      finish[advancing[0].name] = 'champion';
      break;
    }
    const next = KO_SEQUENCE[s + 1];
    for (const w of advancing) finish[w.name] = next;
    round = [];
    for (let i = 0; i < advancing.length; i += 2) {
      round.push([advancing[i], advancing[i + 1]]);
    }
  }
  return finish;
}

// ---------- public: forecast ----------

function forecast({ iterations = 1500, injuries = false } = {}) {
  const { groupList, matchesByGroup } = loadGroups();
  const names = [].concat(...Object.values(groupList));
  const groupOf = {};
  for (const g of Object.keys(groupList)) for (const n of groupList[g]) groupOf[n] = g;

  const baseTeams = {};
  for (const n of names) baseTeams[n] = resolveTeam(n);

  const tally = {};
  for (const n of names) tally[n] = Object.fromEntries(STAGES.map(s => [s, 0]));

  // No injuries: squads are static — build models once and reuse every run.
  let staticModels = null;
  if (!injuries) staticModels = buildModelMap(baseTeams, names);

  for (let run = 0; run < iterations; run++) {
    let teamObjs = baseTeams;
    let models = staticModels;
    if (injuries) {
      teamObjs = {};
      for (const n of names) teamObjs[n] = { ...baseTeams[n], squad: rollInjuries(baseTeams[n].squad) };
      models = buildModelMap(teamObjs, names);
    }
    const finish = runOneTournament(teamObjs, groupList, matchesByGroup, models);
    for (const n of names) tally[n][finish[n] || 'group']++;
  }

  const reachedFrom = (counts, stage) => {
    let c = 0;
    for (let i = STAGES.indexOf(stage); i < STAGES.length; i++) c += counts[STAGES[i]];
    return c / iterations;
  };

  const teams = names.map(n => {
    const c = tally[n];
    return {
      name: n,
      code: baseTeams[n].code,
      group: groupOf[n],
      hasSquad: baseTeams[n].hasSquad,
      squadType: baseTeams[n].squadType,
      pKnockout: reachedFrom(c, 'r32'),
      pR16: reachedFrom(c, 'r16'),
      pQF: reachedFrom(c, 'qf'),
      pSF: reachedFrom(c, 'sf'),
      pFinal: reachedFrom(c, 'final'),
      pWin: reachedFrom(c, 'champion'),
    };
  }).sort((a, b) => b.pWin - a.pWin || b.pFinal - a.pFinal || b.pSF - a.pSF);

  return {
    iterations,
    injuries,
    ranAt: new Date().toISOString(),
    totalTeams: names.length,
    teamsWithSquads: names.filter(n => baseTeams[n].hasSquad).length,
    groups: groupList,
    teams,
  };
}

module.exports = { forecast };
