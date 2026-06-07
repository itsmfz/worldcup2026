// Browser-side mirror of the server Monte Carlo engine — useful for in-page preview
// without round-tripping to the server. Same algorithm, ES module export.
// Source of truth is server/engine/monte-carlo.js — keep changes in sync.

export function samplePoisson(lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k += 1; p *= Math.random(); } while (p > L);
  return k - 1;
}

export function sampleGaussian(mean, std) {
  const u1 = Math.random() || 1e-9;
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

export function quickSimulate(attackA, defenseA, attackB, defenseB, iterations = 1000) {
  let wA = 0, wB = 0, draw = 0;
  for (let i = 0; i < iterations; i++) {
    const xgA = Math.max(0.05, (attackA / Math.max(0.3, defenseB)) * 1.35 + sampleGaussian(0, 0.15));
    const xgB = Math.max(0.05, (attackB / Math.max(0.3, defenseA)) * 1.15 + sampleGaussian(0, 0.15));
    const gA = samplePoisson(xgA), gB = samplePoisson(xgB);
    if (gA > gB) wA++; else if (gB > gA) wB++; else draw++;
  }
  return { winA: wA / iterations, winB: wB / iterations, draw: draw / iterations };
}
