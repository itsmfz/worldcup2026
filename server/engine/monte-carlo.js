// Monte Carlo match simulation engine — pure JS, no external dependencies.
//
// v2: line-based & formation-aware.
//   - Picks a starting XI per the chosen formation (1 GK + def + mid + fwd).
//   - Computes ATTACK, MIDFIELD and DEFENSE strength as separate lines.
//   - Midfield is a real factor: it contributes to attack AND defense, and the
//     midfield battle decides territory/possession share each match.
//   - All player numbers flow through data-sources.js so paid stats can be
//     dropped in later with zero engine changes.

const { applyVenueModifiers } = require('./venue-modifiers');
const { computeH2HModifier } = require('./h2h-weights');
const { getFormation, DEFAULT_FORMATION } = require('./formations');
const { resolveStats, squadDataSource } = require('./data-sources');
const { eloMultiplier, getElo } = require('./elo-ratings');

// ---------- math helpers ----------

function samplePoisson(lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

function sampleGaussian(mean, std) {
  const u1 = Math.random() || 1e-9;
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

function lineAvg(players, fn) {
  if (!players.length) return 0;
  return players.reduce((s, p) => s + fn(resolveStats(p)), 0) / players.length;
}

const STAGE_MULT = { group: 1.0, r32: 1.2, r16: 1.25, qf: 1.3, sf: 1.5, final: 1.8 };

// ---------- squad → starting XI ----------

function lineOf(pos) {
  const p = (pos || '').toUpperCase().trim();
  if (p === 'GK' || p.startsWith('G')) return 'GK';
  if (['MF', 'DM', 'CM', 'AM', 'RM', 'LM'].includes(p)) return 'MF';
  if (['DF', 'CB', 'LB', 'RB', 'WB'].includes(p) || p.startsWith('D')) return 'DF';
  if (['FW', 'ST', 'CF', 'LW', 'RW'].includes(p) || p.startsWith('F') || p.startsWith('S')) return 'FW';
  if (p.startsWith('M')) return 'MF';
  return 'MF';
}

// Choose the best XI for a formation: best GK, then best N per line by rating,
// backfilling short lines from the remaining best outfield players.
function selectXI(team, formationName) {
  const f = getFormation(formationName);
  const squad = (team.squad || []).filter(p => !p.suspended && !p.injured);
  const byLine = { GK: [], DF: [], MF: [], FW: [] };
  for (const p of squad) byLine[lineOf(p.position)].push(p);
  for (const k of Object.keys(byLine)) {
    byLine[k].sort((a, b) => (b.rating || 0) - (a.rating || 0));
  }

  const xi = {
    formation: formationName,
    gk: byLine.GK[0] || null,
    def: byLine.DF.slice(0, f.def),
    mid: byLine.MF.slice(0, f.mid),
    fwd: byLine.FW.slice(0, f.fwd),
  };

  const used = new Set([xi.gk, ...xi.def, ...xi.mid, ...xi.fwd].filter(Boolean));
  const leftover = squad.filter(p => !used.has(p)).sort((a, b) => (b.rating || 0) - (a.rating || 0));
  let i = 0;
  while (i < leftover.length && (xi.def.length < f.def || xi.mid.length < f.mid || xi.fwd.length < f.fwd)) {
    if (xi.mid.length < f.mid) xi.mid.push(leftover[i]);
    else if (xi.def.length < f.def) xi.def.push(leftover[i]);
    else xi.fwd.push(leftover[i]);
    i++;
  }
  xi.bench = leftover.slice(i);
  return xi;
}

function xiSummary(xi) {
  return {
    formation: xi.formation,
    gk: xi.gk ? xi.gk.name : null,
    def: xi.def.map(p => p.name),
    mid: xi.mid.map(p => p.name),
    fwd: xi.fwd.map(p => p.name),
    bench_size: (xi.bench || []).length,
  };
}

// ---------- team model (line strengths) ----------

function buildTeamModel(team, stage = 'group', formationName = DEFAULT_FORMATION) {
  const f = getFormation(formationName);
  const xi = selectXI(team, formationName);
  const stageMult = STAGE_MULT[stage] || 1.0;
  const xiAll = [xi.gk, ...xi.def, ...xi.mid, ...xi.fwd].filter(Boolean);

  // GK quality folds into defense
  const gkScore = (xi.gk ? resolveStats(xi.gk).rating : 70) / 100;

  // ATTACK — driven by the forward line
  const fwdGoals = lineAvg(xi.fwd, s => s.goals_per_90);
  const fwdAssist = lineAvg(xi.fwd, s => s.assists_per_90);
  const fwdRating = lineAvg(xi.fwd, s => s.rating);
  const fwdSetPiece = lineAvg(xi.fwd, s => s.set_piece_threat);
  let attack = (fwdGoals * 0.7 + fwdAssist * 0.3) + fwdRating * 0.012 + fwdSetPiece * 0.002;

  // MIDFIELD — controls territory; more bodies = more control (count-weighted)
  const midRating = lineAvg(xi.mid, s => s.rating);
  const midGoals = lineAvg(xi.mid, s => s.goals_per_90);
  const midDef = lineAvg(xi.mid, s => s.defensive_actions_per_90);
  const midPress = lineAvg(xi.mid, s => s.pressure_rating);
  const midCountW = Math.sqrt((xi.mid.length || 3) / 4); // 4 mids ≈ neutral
  let midfield = (midRating * 0.014 + midPress * 0.004 + midDef * 0.02) * midCountW * f.midBias;

  // DEFENSE — defenders + GK, count-weighted
  const defActions = lineAvg(xi.def, s => s.defensive_actions_per_90);
  const defRating = lineAvg(xi.def, s => s.rating);
  const defCountW = Math.sqrt((xi.def.length || 4) / 4);
  let defense = (defActions * 0.045 + defRating * 0.012) * defCountW * f.defenseBias + gkScore * 0.35;

  // *** midfield now feeds BOTH attack and defense (v1 ignored midfielders) ***
  attack += midGoals * 0.35 + midfield * 0.15;
  defense += midDef * 0.012 + midfield * 0.12;

  // ---- position-specific factors (real data when a player is enriched) ----
  // Forwards: finishing quality. Midfield: creativity (key passes) + duels.
  // Defenders: duel success, and discipline risk in knockout football.
  const fwdConversion = lineAvg(xi.fwd, s => s.conversion);
  const midKeyPasses = lineAvg(xi.mid, s => s.key_passes_per_90);
  const midDuelWin = lineAvg(xi.mid, s => s.duel_win_pct);
  const defDuelWin = lineAvg(xi.def, s => s.duel_win_pct);
  const defCards = lineAvg(xi.def, s => s.cards_per_90);
  // pressing index — how hard the mid + forward lines work off the ball
  const pressing = lineAvg([...xi.mid, ...xi.fwd], s => s.defensive_actions_per_90);

  attack += midKeyPasses * 0.10;                       // chances created
  attack *= 0.97 + fwdConversion * 0.30;               // finishing quality ±~3%
  midfield += (midDuelWin - 0.5) * 0.5;                // winning the midfield battle
  defense += (defDuelWin - 0.5) * 0.7;                 // defensive duels
  if (stage !== 'group') defense -= defCards * 0.12;   // red-card risk in knockouts

  attack *= f.attackBias;

  // ---- Elo calibration ----------------------------------------------------
  // The squad model captures texture but compresses overall strength. Blend in
  // the validated, results-based Elo rating: strong teams get a multiplier >1
  // on both attack AND defense (score more, concede less); weak teams <1. This
  // is what gives a top side a realistic ~2:1 edge over a minnow.
  const eloMult = eloMultiplier(team.code);
  attack *= eloMult;
  defense *= eloMult;

  // tournament intangibles
  const form = (lineAvg(xiAll, s => s.form_score) / 100) || 0.7;
  const injury = lineAvg(xiAll, s => s.injury_risk) / 100;
  const stamina = Math.max(0.7, 1 - injury * 0.3);
  const bigGame = stage === 'group'
    ? 1.0
    : 1.0 + (lineAvg(xiAll, s => s.big_tournament_performance) / 100) * 0.15;
  const pressure = (lineAvg(xiAll, s => s.pressure_rating) * stageMult) || stageMult;

  return {
    code: team.code,
    name: team.name,
    formation: formationName,
    elo: getElo(team.code),
    eloMult: Number(eloMult.toFixed(3)),
    attack: Math.max(0.4, attack),
    midfield: Math.max(0.3, midfield),
    defense: Math.max(0.4, defense),
    pressing: Math.max(1, pressing),
    form, stamina, bigGame, pressure,
    xi,
    lines: {
      attack: Number(attack.toFixed(3)),
      midfield: Number(midfield.toFixed(3)),
      defense: Number(defense.toFixed(3)),
      pressing: Number(pressing.toFixed(2)),
      gk: Number(gkScore.toFixed(3)),
    },
  };
}

// ---------- single match ----------

function simulateOneMatch(A, B, venA, venB, h2h, opts = {}) {
  const stage = opts.stage || 'group';
  const BASE = 1.35;

  // midfield battle → territory / possession share
  const totalMid = (A.midfield + B.midfield) || 1;
  const shareA = A.midfield / totalMid;
  const territoryA = 0.75 + 0.5 * shareA;        // 0.75 .. 1.25
  const territoryB = 0.75 + 0.5 * (1 - shareA);

  let xgA = (A.attack / Math.max(0.3, B.defense)) * BASE * territoryA;
  let xgB = (B.attack / Math.max(0.3, A.defense)) * BASE * territoryB;

  xgA *= venA.attack * A.form * A.bigGame * h2h.teamA;
  xgB *= venB.attack * B.form * B.bigGame * h2h.teamB;

  // pressing — out-pressing the opponent disrupts their build-up (±7% cap)
  const pressGap = (A.pressing || 5) - (B.pressing || 5);
  const clampP = v => Math.max(-0.07, Math.min(0.07, v));
  xgB *= 1 - clampP(pressGap * 0.012);
  xgA *= 1 - clampP(-pressGap * 0.012);

  // stamina drain — bites harder in knockout football
  const fatigue = stage !== 'group' ? 0.92 : 0.97;
  xgA *= A.stamina ** (1 - fatigue);
  xgB *= B.stamina ** (1 - fatigue);

  // Gaussian noise — football is chaos
  xgA = Math.max(0.05, xgA + sampleGaussian(0, 0.15));
  xgB = Math.max(0.05, xgB + sampleGaussian(0, 0.15));

  return {
    goalsA: samplePoisson(xgA),
    goalsB: samplePoisson(xgB),
    xgA, xgB,
  };
}

// ---------- aggregate ----------

function aggregateRuns(runs, teamA, teamB) {
  const N = runs.length;
  let wA = 0, draw = 0, wB = 0;
  let sumXgA = 0, sumXgB = 0;
  const scoreCounts = new Map();

  for (const r of runs) {
    if (r.goalsA > r.goalsB) wA++;
    else if (r.goalsA < r.goalsB) wB++;
    else draw++;
    sumXgA += r.xgA;
    sumXgB += r.xgB;
    const key = `${r.goalsA}-${r.goalsB}`;
    scoreCounts.set(key, (scoreCounts.get(key) || 0) + 1);
  }

  const sortedScores = [...scoreCounts.entries()]
    .map(([score, count]) => ({ score, count, frequency: count / N }))
    .sort((a, b) => b.count - a.count);

  const heatmap = Array.from({ length: 8 }, () => Array(8).fill(0));
  for (const r of runs) {
    if (r.goalsA < 8 && r.goalsB < 8) heatmap[r.goalsA][r.goalsB]++;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) heatmap[i][j] /= N;
  }

  return {
    iterations: N,
    teamA: { code: teamA.code, name: teamA.name, winPct: wA / N, avgXg: sumXgA / N },
    teamB: { code: teamB.code, name: teamB.name, winPct: wB / N, avgXg: sumXgB / N },
    drawPct: draw / N,
    mostLikelyScore: sortedScores[0]?.score || '0-0',
    topScores: sortedScores.slice(0, 5),
    heatmap,
  };
}

// ---------- public API ----------

function runSimulation(teamA, teamB, venue, h2h, opts = {}) {
  const iterations = opts.iterations || 1000;
  const stage = opts.stage || 'group';
  const fA = opts.formationA || teamA.formation || DEFAULT_FORMATION;
  const fB = opts.formationB || teamB.formation || DEFAULT_FORMATION;

  const modelA = buildTeamModel(teamA, stage, fA);
  const modelB = buildTeamModel(teamB, stage, fB);

  const venueModA = applyVenueModifiers(teamA, venue, stage);
  const venueModB = applyVenueModifiers(teamB, venue, stage);
  const h2hMod = computeH2HModifier(h2h, teamA.code, teamB.code);

  const runs = [];
  for (let i = 0; i < iterations; i++) {
    runs.push(simulateOneMatch(modelA, modelB, venueModA, venueModB, h2hMod, { stage }));
  }

  const result = aggregateRuns(runs, teamA, teamB);
  result.venue = { id: venue?.id, name: venue?.name };
  result.stage = stage;
  result.formations = { teamA: fA, teamB: fB };
  result.dataSource = {
    teamA: squadDataSource(teamA.squad),
    teamB: squadDataSource(teamB.squad),
  };
  result.modifiers = {
    venueModA, venueModB, h2hMod,
    teamA: { lines: modelA.lines, xi: xiSummary(modelA.xi) },
    teamB: { lines: modelB.lines, xi: xiSummary(modelB.xi) },
  };
  return result;
}

// Re-run with each of Team A's top-5 rated players removed; measure win% delta.
function keyPlayerImpact(teamA, teamB, venue, h2h, baseResult, opts = {}) {
  const iterations = Math.max(300, Math.floor((opts.iterations || 1000) / 3));
  const stars = [...(teamA.squad || [])]
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .slice(0, 5);

  const impacts = [];
  for (const star of stars) {
    const trimmed = { ...teamA, squad: (teamA.squad || []).filter(p => p !== star) };
    const r = runSimulation(trimmed, teamB, venue, h2h, { ...opts, iterations });
    impacts.push({
      player: star.name,
      position: star.position,
      rating: star.rating,
      winPctWithout: r.teamA.winPct,
      delta: r.teamA.winPct - baseResult.teamA.winPct,
    });
  }
  return impacts.sort((a, b) => a.delta - b.delta);
}

module.exports = {
  runSimulation,
  keyPlayerImpact,
  buildTeamModel,
  selectXI,
  simulateOneMatch,
  samplePoisson,
  sampleGaussian,
};
