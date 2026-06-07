// Compute H2H + recent form modifier from historical record.
// h2h shape: { matches: [{ teamA, teamB, scoreA, scoreB, date }, ...], formA: [W,L,D,W,W], formB: [...] }

function computeH2HModifier(h2h, teamACode, teamBCode) {
  let modA = 1.0;
  let modB = 1.0;

  if (!h2h) return { teamA: modA, teamB: modB };

  // Last 6 meetings
  const recent = (h2h.matches || []).slice(-6);
  let aWins = 0;
  let bWins = 0;
  for (const m of recent) {
    const aIsHome = m.teamA === teamACode;
    const aScore = aIsHome ? m.scoreA : m.scoreB;
    const bScore = aIsHome ? m.scoreB : m.scoreA;
    if (aScore > bScore) aWins++;
    else if (bScore > aScore) bWins++;
  }
  if (aWins >= 4) modA *= 1.04;
  if (bWins >= 4) modB *= 1.04;

  // Last 3 same-result continuation bias
  if (recent.length >= 3) {
    const last3 = recent.slice(-3).map(m => {
      const aIsHome = m.teamA === teamACode;
      const aScore = aIsHome ? m.scoreA : m.scoreB;
      const bScore = aIsHome ? m.scoreB : m.scoreA;
      if (aScore > bScore) return 'A';
      if (bScore > aScore) return 'B';
      return 'D';
    });
    if (last3[0] === last3[1] && last3[1] === last3[2]) {
      if (last3[0] === 'A') modA *= 1.02;
      if (last3[0] === 'B') modB *= 1.02;
    }
  }

  // Recent form (last 5 in any competition)
  const formMod = (form) => {
    if (!form?.length) return 1.0;
    let m = 1.0;
    for (const r of form.slice(-5)) {
      if (r === 'W') m *= 1.03;
      else if (r === 'L') m *= 0.97;
    }
    return m;
  };
  modA *= formMod(h2h.formA);
  modB *= formMod(h2h.formB);

  return { teamA: modA, teamB: modB };
}

function summarizeH2H(matches, teamACode, teamBCode) {
  let wins = 0, draws = 0, losses = 0, goalsA = 0, goalsB = 0;
  const last6 = (matches || []).slice(-6);
  for (const m of matches || []) {
    const aIsHome = m.teamA === teamACode;
    const aScore = aIsHome ? m.scoreA : m.scoreB;
    const bScore = aIsHome ? m.scoreB : m.scoreA;
    goalsA += aScore;
    goalsB += bScore;
    if (aScore > bScore) wins++;
    else if (aScore < bScore) losses++;
    else draws++;
  }
  return {
    teamA: teamACode,
    teamB: teamBCode,
    played: (matches || []).length,
    wins, draws, losses,
    goalsA, goalsB,
    last6,
  };
}

module.exports = { computeH2HModifier, summarizeH2H };
