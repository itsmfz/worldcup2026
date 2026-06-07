// Default player object used when seeding or adding via UI.
function defaultPlayer(overrides = {}) {
  return {
    id: overrides.id || `p_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
    name: '',
    age: 0,
    club: '',
    club_logo: null,
    position: '',
    rating: 75,
    form_score: 70,
    goals_per_90: 0.2,
    assists_per_90: 0.15,
    defensive_actions_per_90: 5,
    big_tournament_performance: 70,
    injury_risk: 10,
    pitch_performance: {
      natural_grass: 80,
      artificial_turf: 75,
      high_altitude: 75,
      hot_climate: 75,
      cold_climate: 75,
      indoor_dome: 80,
    },
    set_piece_threat: 50,
    pressure_rating: 70,
    h2h_vs_top10: 70,
    balldontlie_id: null,
    api_football_id: null,
    // EA Sports FC (Ultimate Team) ratings — displayed on cards only, NOT used
    // in the Monte Carlo calculations. Populated by `npm run import:fc`.
    ea_fc: {
      overall: null,
      pace: null,
      shooting: null,
      passing: null,
      dribbling: null,
      defending: null,
      physical: null,
    },
    notes: '',
    suspended: false,
    injured: false,
    ...overrides,
  };
}

module.exports = { defaultPlayer };
