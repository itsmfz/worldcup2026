// Apply venue conditions to a team's effective attack/defense.
// Returns { attack: 1.0, defense: 1.0 } multipliers.

function avg(arr, key, sub) {
  if (!arr.length) return 0;
  let s = 0;
  for (const p of arr) {
    const obj = sub ? (p[sub] || {}) : p;
    s += Number(obj[key]) || 0;
  }
  return s / arr.length;
}

function applyVenueModifiers(team, venue, stage) {
  let attack = 1.0;
  let defense = 1.0;

  if (!venue) return { attack, defense };

  const squad = team.squad || [];
  if (!squad.length) return { attack, defense };

  // Altitude — >1500m hurts non-acclimatized teams
  if ((venue.altitude_m || 0) > 1500) {
    const accl = avg(squad, 'high_altitude', 'pitch_performance');
    // 80 = neutral; below that, take a hit
    if (accl < 70) attack *= 0.92;
    else if (accl < 80) attack *= 0.96;
  }

  // Hot climate — >30°C drains high-press teams after 60'
  if ((venue.avg_temp_c || 0) > 30 && !venue.roof_closed) {
    const heat = avg(squad, 'hot_climate', 'pitch_performance');
    const press = avg(squad, 'pressure_rating');
    if (press > 75 && heat < 75) {
      attack *= 0.95;
      defense *= 0.97;
    }
  }

  // Cold climate — <5°C
  if ((venue.avg_temp_c || 99) < 5 && !venue.roof_closed) {
    const cold = avg(squad, 'cold_climate', 'pitch_performance');
    if (cold < 70) attack *= 0.97;
  }

  // Artificial turf
  if (venue.surface === 'artificial_turf') {
    const turf = avg(squad, 'artificial_turf', 'pitch_performance');
    if (turf < 75) attack *= 0.96;
  }

  // Indoor dome — neutralizes weather edges, slight precision boost
  if (venue.roof_closed) {
    attack *= 1.01;
  }

  return { attack, defense };
}

module.exports = { applyVenueModifiers };
