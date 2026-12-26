/* 气体振转谱：线位对照 HITRAN／NIST，带强求和，Beer 定律 */
const F = require('./load.cjs'), { near, ok, title, done } = require('./check.cjs');
const line = (id, v, w = 0.4) => F.gasLines(id).filter((l) => Math.abs(l[0] - v) < w).sort((a, b) => b[1] - a[1])[0] || [NaN];
title('线位 cm⁻¹');
for (const [id, name, v, tol] of [['co', 'CO R(0)', 2147.081, 0.01], ['co', 'CO P(1)', 2139.426, 0.01], ['co2', 'CO₂ ν₃ R(0)', 2349.917, 0.01], ['co2', 'CO₂ ν₃ P(2)', 2347.576, 0.01], ['co2', 'CO₂ ν₂ Q 支', 667.4, 0.3], ['hcl', 'H³⁵Cl R(0)', 2906.247, 0.03], ['hcl', 'H³⁵Cl P(1)', 2865.099, 0.03], ['hcl', 'H³⁷Cl R(0)', 2904.11, 0.05], ['n2o', 'N₂O ν₃ R(0)', 2224.59, 0.03], ['ch4', 'CH₄ ν₃ R(0)', 3028.752, 0.2], ['ch4', 'CH₄ ν₄ R(0)', 1311.43, 0.3],
  ['h2o', 'H₂O ν₂', 1653.27, 0.25], ['h2o', 'H₂O ν₂', 1684.84, 0.25], ['h2o', 'H₂O ν₂', 1717.41, 0.25], ['h2o', 'H₂O ν₂', 1772.71, 0.25], ['h2o', 'H₂O ν₂', 1792.66, 0.25], ['h2o', 'H₂O ν₂', 1869.35, 0.25]]) near(name, line(id, v, id === 'n2o' ? 0.1 : 0.6)[0], v, tol);

title('带强 cm/molecule（296 K）');
const sum = (id, a, b) => F.gasLines(id).reduce((s, l) => s + (l[0] > a && l[0] < b ? l[1] : 0), 0);
for (const [id, name, a, b, S, r] of [['co2', 'CO₂ 2200–2400', 2200, 2400, 1.0e-16, 0.12], ['co2', 'CO₂ 600–750', 600, 750, 1.0e-17, 0.25], ['co', 'CO 基频', 2000, 2300, 1.0e-17, 0.08], ['h2o', 'H₂O ν₂', 1200, 2100, 1.05e-17, 0.15], ['h2o', 'H₂O ν₁+ν₃', 3400, 4100, 7.7e-18, 0.2], ['n2o', 'N₂O ν₃', 2150, 2270, 5.5e-17, 0.12], ['ch4', 'CH₄ ν₃', 2850, 3200, 1.05e-17, 0.12], ['hcl', 'HCl 基频', 2600, 3150, 5.3e-18, 0.12]]) near(name, sum(id, a, b), S, S * r);

title('吸收系数');
{ const { DV, NF } = F.bench, a = F.gasAlpha('co', DV, NF, { P: 1, x: 0.01 }), b = F.gasAlpha('co', DV, NF, { P: 1, x: 0.02 }), i = Math.round(2147.08 / DV); near('分压加倍，吸收系数加倍', b[i] / a[i], 2, 0.02);
  let S = 0; for (const v of a) S += v * DV; near('谱线面积 = 带强 × 分子数密度', S, sum('co', 0, 9999) * ((7.33899e21 * 0.01) / 296), S * 0.03);
  const hw = (P) => { const q = F.gasAlpha('co', DV, NF, { P, x: 0.001 }), m = q[i]; let k = i; while (q[k] > m / 2) k++; return (k - i) * DV; }; ok('压力展宽：5 atm 比 1 atm 宽约 5 倍', Math.abs(hw(5) / hw(1) - 5) < 1.5, `半宽 ${hw(1).toFixed(2)} → ${hw(5).toFixed(2)} cm⁻¹`); }
done();
