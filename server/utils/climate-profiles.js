// Per-nation environmental adaptation. Players are assumed to be conditioned by
// the climate/altitude they grew up and play in — this gives player
// `pitch_performance` real signal so the venue modifier (altitude / heat / cold)
// genuinely differentiates teams instead of treating everyone the same.
//
// Approximate by design — a heuristic, not measured data.

// Nations whose footballers are heat-adapted (hot domestic climates).
const HOT = new Set([
  'Mexico', 'Ecuador', 'Australia', 'Jordan', 'Morocco', 'Saudi Arabia', 'Brazil',
  'Colombia', 'Senegal', 'Egypt', 'Paraguay', 'Tunisia', 'Ivory Coast', 'Iran',
  'Panama', 'Ghana', 'Costa Rica', 'Nigeria', 'Algeria', 'Cameroon', 'Qatar', 'Uzbekistan',
]);

// Nations whose footballers are cold-adapted.
const COLD = new Set([
  'Canada', 'Netherlands', 'Belgium', 'England', 'Germany', 'Switzerland',
  'Denmark', 'Austria', 'Norway', 'Scotland', 'Poland', 'Czechia', 'Serbia',
  'Croatia', 'New Zealand',
]);

// Nations with a strong high-altitude football culture.
const ALTITUDE = new Set(['Mexico', 'Ecuador', 'Colombia', 'Iran']);

// Nations that play a lot on artificial turf.
const TURF = new Set(['Canada', 'Norway', 'Sweden', 'Russia', 'United States', 'New Zealand']);

function climateProfile(country) {
  const hot = HOT.has(country);
  const cold = COLD.has(country);
  const alt = ALTITUDE.has(country);
  const turf = TURF.has(country);
  return {
    natural_grass: 82,
    artificial_turf: turf ? 84 : 73,
    high_altitude: alt ? 89 : 71,
    hot_climate: hot ? 87 : cold ? 66 : 77,
    cold_climate: cold ? 86 : hot ? 67 : 77,
    indoor_dome: 80,
  };
}

module.exports = { climateProfile };
