// ===========================================================================
// PLAYER STATS RESOLVER — single chokepoint for every performance number.
//
// The Monte Carlo engine NEVER reads player.rating / player.goals_per_90 etc.
// directly. It always goes through resolveStats() below. This is the seam
// where paid data plugs in.
//
// TODAY (free): every stat is ESTIMATED from caps + international goals,
// scraped from Wikipedia. Good enough to rank players, not truly accurate.
//
// TO UPGRADE TO PAID DATA: a paid importer only has to write a `real_stats`
// object onto each player — nothing in the engine changes:
//
//   player.real_stats = {
//     rating, goals_per_90, assists_per_90, xg_per_90, xa_per_90,
//     defensive_actions_per_90, form_score, pressure_rating,
//     set_piece_threat, big_tournament_performance, injury_risk
//   }
//
// resolveStats() prefers real_stats automatically and reports the source.
//
// WHAT EACH PAID TIER WOULD UNLOCK:
//   API-Football  — real fixtures, confirmed lineups, season goals/assists,
//                   recent form, standings.            (~$19/mo)
//   Sportmonks    — confirmed lineups WITH formations, proprietary xG &
//                   Pressure Index, predicted lineups.  (~EUR 69-129/mo)
//   Opta / StatsBomb — shot-level xG/xA, granular defensive event data,
//                   positional tracking.               (enterprise)
// ===========================================================================

function pick(...vals) {
  for (const v of vals) {
    if (v !== undefined && v !== null && !Number.isNaN(v)) return v;
  }
  return 0;
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// Only trust real_stats if the lookup actually matched AND returned a
// meaningful sample. An empty/0-minute API result must NOT override the
// estimate — otherwise a regular starter gets modelled as if he never plays.
function usableRealStats(player) {
  const r = player.real_stats;
  if (!r || r.matched === false) return null;
  if (r.minutes != null && r.minutes < 270) return null; // < ~3 full matches
  if (r.goals_per_90 == null && r.rating == null && r.xg_per_90 == null) return null;
  return r;
}

// Recent international warm-up form, only when there's a real sample. This is
// the freshest "current form" signal — it outranks the club-season baseline.
function usableRecentForm(player) {
  const rf = player.recent_form;
  if (!rf || rf.trusted === false) return null;
  if (rf.minutes != null && rf.minutes < 60) return null;
  if (typeof rf.form_score !== 'number') return null;
  return rf;
}

// Returns a normalized stat block for one player, regardless of data source.
function resolveStats(player) {
  const r = usableRealStats(player) || {};
  const hasReal = Object.keys(r).length > 0;
  const recent = usableRecentForm(player);
  return {
    rating: pick(r.rating, player.rating, 75),
    // a paid feed's xG/xA is preferred over raw goals when present
    goals_per_90: pick(r.xg_per_90, r.goals_per_90, player.goals_per_90, 0.1),
    assists_per_90: pick(r.xa_per_90, r.assists_per_90, player.assists_per_90, 0.08),
    defensive_actions_per_90: pick(r.defensive_actions_per_90, player.defensive_actions_per_90, 5),
    // Form prefers RECENT national-team matches, then club-season, then default.
    form_score: pick(recent?.form_score, r.form_score, player.form_score, 70),
    pressure_rating: pick(r.pressure_rating, player.pressure_rating, 70),
    set_piece_threat: pick(r.set_piece_threat, player.set_piece_threat, 45),
    big_tournament_performance: pick(r.big_tournament_performance, player.big_tournament_performance, 70),
    injury_risk: pick(r.injury_risk, player.injury_risk, 10),
    // position-specific factors (real when enriched, neutral defaults otherwise)
    // These are ratios/rates — clamped to sane ranges because lower-league API
    // data undercounts shots/duels, which can blow ratios well past 1.0.
    key_passes_per_90: clamp(pick(r.key_passes_per_90, player.key_passes_per_90, 0.5), 0, 4),
    duel_win_pct: clamp(pick(r.duel_win_pct, player.duel_win_pct, 0.5), 0, 1),
    shot_accuracy: clamp(pick(r.shot_accuracy, player.shot_accuracy, 0.4), 0, 1),
    conversion: clamp(pick(r.conversion, player.conversion, 0.12), 0, 0.5),
    cards_per_90: clamp(pick(r.cards_per_90, player.cards_per_90, 0.25), 0, 2),
    source: hasReal ? 'paid-api' : 'estimated',
    form_source: recent ? 'recent-friendlies' : (r.form_score != null ? 'club-season' : 'estimated'),
  };
}

// Reports whether a squad is running on estimated or real API data.
function squadDataSource(squad) {
  if (!squad || !squad.length) return 'none';
  const real = squad.filter(p => usableRealStats(p)).length;
  if (real === 0) return 'estimated';
  if (real === squad.length) return 'api';
  return 'mixed';
}

module.exports = { resolveStats, squadDataSource, usableRealStats };
