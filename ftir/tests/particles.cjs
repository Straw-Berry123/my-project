/* 颗粒散射与 Wiscombe (1979)、Bohren & Huffman (1983) 的表值对照，以及粉末模型的极限 */
const F = require('./load.cjs'), { near, ok, title, done } = require('./check.cjs');
title('Mie 效率因子');
for (const [x, m, k, e, s, g, src] of [[5.21282, 1.55, 0, 3.10543, 3.10543, 0.63314, 'B&H 附录 A'], [10, 1.5, 0, 2.881999, 2.881999, 0.742913, 'Wiscombe'], [100, 1.5, 0, 2.094388, 2.094388, 0.818246, 'Wiscombe'], [1, 1.5, 1, 2.336321, 0.663454, 0.192136, 'Wiscombe'], [100, 1.5, 1, 2.097502, 1.283697, 0.850252, 'Wiscombe'], [1, 1.33, 1e-5, 0.093952, 0.093923, 0.184517, 'Wiscombe']]) {
  F.mie(x, m, k, 0); const Q = { ...F.Q }, t = `x=${x}，m=${m}${k ? `+${k}i` : ''}（${src}）`; near(t + ' Q_ext', Q.ext, e, 2e-3 * e); near(t + ' Q_sca', Q.sca, s, 2e-3 * s); near(t + ' g', Q.g, g, 2e-3); }
F.mie(3, 1, 0, 0.5); ok('壳层与介质相同时不散射', Math.abs(F.Q.ext) < 1e-8);
{ const x = 0.02, m = 1.5, k = 0.01, er = m * m - k * k, ei = 2 * m * k, d = (er + 2) ** 2 + ei * ei; F.mie(x, m, k, 0); near('小颗粒吸收趋于瑞利极限', F.Q.abs, (4 * x * 3 * ei) / d, 2e-3 * F.Q.abs); }

title('粉末趋势');
const kbr = (id, size, mg = 1) => { const r = F.simulate({ mode: 'kbr', mat: F.byId(id), size, mg, dry: true }), A = F.idealAbs(r); return (v) => F.at(r.nu, A, v); };
{ const h = (m) => { const a = kbr('aspirin', 1, m); return a(1692) - a(2000); }; near('KBr 压片：稀样品吸光度正比于用量', h(0.1) / h(0.05), 2, 0.03); ok('KBr 压片：混合不均使强峰增长变慢', h(2) / h(1) < 1.85, `用量加倍，吸光度变为 ${(h(2) / h(1)).toFixed(2)} 倍`); }
{ const f = kbr('calcite', 1), c = kbr('calcite', 20); ok('颗粒变粗，方解石 872 峰变矮', f(874) - f(850) > 2 * (c(874) - c(850)), `${(f(874) - f(850)).toFixed(3)} → ${(c(874) - c(850)).toFixed(3)}`); ok('颗粒变粗，高波数基线抬高', c(3500) > f(3500), `${f(3500).toFixed(3)} → ${c(3500).toFixed(3)}`); }
{ const km = (w) => { const r = F.simulate({ mode: 'drifts', mat: F.byId('aspirin'), size: 3, wt: w, dry: true }), i = r.nu.findIndex((v) => v >= 1692), R = r.s[i] / r.r[i]; return (1 - R) ** 2 / (2 * R); }; const q = km(2) / km(1); ok('漫反射稀释样品：K–M 值近似正比于浓度', q > 1.7 && q < 2.15, `浓度加倍，K–M 变为 ${q.toFixed(2)} 倍`); }
done();
