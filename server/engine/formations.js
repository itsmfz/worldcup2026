// Formation presets. Each XI = 1 GK + def + mid + fwd = 11 outfield slots.
// Biases nudge line strength: a 5-4-1 defends better but attacks worse, etc.

const FORMATIONS = {
  '4-3-3':   { def: 4, mid: 3, fwd: 3, attackBias: 1.06, defenseBias: 0.99, midBias: 0.99 },
  '4-4-2':   { def: 4, mid: 4, fwd: 2, attackBias: 1.00, defenseBias: 1.02, midBias: 1.03 },
  '4-2-3-1': { def: 4, mid: 5, fwd: 1, attackBias: 0.97, defenseBias: 1.03, midBias: 1.09 },
  '4-5-1':   { def: 4, mid: 5, fwd: 1, attackBias: 0.90, defenseBias: 1.05, midBias: 1.10 },
  '3-5-2':   { def: 3, mid: 5, fwd: 2, attackBias: 1.04, defenseBias: 0.94, midBias: 1.12 },
  '3-4-3':   { def: 3, mid: 4, fwd: 3, attackBias: 1.10, defenseBias: 0.90, midBias: 1.02 },
  '5-3-2':   { def: 5, mid: 3, fwd: 2, attackBias: 0.93, defenseBias: 1.12, midBias: 0.97 },
  '5-4-1':   { def: 5, mid: 4, fwd: 1, attackBias: 0.86, defenseBias: 1.16, midBias: 1.01 },
};

const DEFAULT_FORMATION = '4-3-3';
const FORMATION_NAMES = Object.keys(FORMATIONS);

function getFormation(name) {
  return FORMATIONS[name] || FORMATIONS[DEFAULT_FORMATION];
}

module.exports = { FORMATIONS, FORMATION_NAMES, DEFAULT_FORMATION, getFormation };
