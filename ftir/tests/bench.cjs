/* 干涉仪：线形宽度、波数准确度、相位校正、噪声平均、光阑、探测器非线性、分辨率 */
const F = require('./load.cjs'), { near, ok, title, done } = require('./check.cjs'), { NF, DV } = F.bench;
const flat = () => new Float64Array(NF).fill(1), opt = { res: 2, aperture: 1, detector: 'dtgs' };
const lineAt = (v0, g) => { const y = flat(); for (let i = 0; i < NF; i++) { const d = i * DV - v0; y[i] = 1 - 0.02 * Math.exp((-4 * Math.LN2 * d * d) / (g * g)); } return y; };
const ratio = (a, o, ap, zf = 8) => { const sys = F.system(o.detector), A = a.map((v, i) => v * sys[i]), B = sys.slice(), I = F.interferogram(A, B, o), t = F.transform(I.A, I.B, I.n, ap, zf), y = t.a.map((v, i) => 1 - v / t.b[i]); return { nu: t.nu, y, a: t.a, b: t.b }; };
const half = (r, v0) => { let m = 0; for (let i = 0; i < r.nu.length; i++) if (Math.abs(r.nu[i] - v0) < 6 && r.y[i] > r.y[m]) m = i; let a = m, b = m; const h = r.y[m] / 2, X = (i, j) => r.nu[i] + ((h - r.y[i]) / (r.y[j] - r.y[i])) * (r.nu[j] - r.nu[i]); while (r.y[a] > h) a--; while (r.y[b] > h) b++; return { w: X(b - 1, b) - X(a, a + 1), v: r.nu[m] + (0.5 * (r.y[m - 1] - r.y[m + 1])) / (r.y[m - 1] - 2 * r.y[m] + r.y[m + 1]) * (r.nu[1] - r.nu[0]) }; };

title('仪器线形（窄线，光程差 0.5 cm）');
for (const [ap, w] of [['box', 0.605], ['tri', 0.886], ['hg', 0.908], ['nb', 0.845]]) { const q = half(ratio(lineAt(2000, 0.12), opt, ap), 2000); near(`${F.apod[ap].name} 半高宽 × 光程差`, q.w * 0.5, w, 0.035); if (ap === 'hg') near('谱线位置', q.v, 2000, 0.01, ' cm⁻¹'); }

title('相位校正与光阑');
{ const y = flat(); for (let i = 0; i < NF; i++) y[i] = 0.6 + 0.2 * Math.sin((i * DV) / 150); const r = ratio(y, { ...opt, res: 4 }, 'hg'); let e = 0; for (let i = 0; i < r.nu.length; i++) if (r.nu[i] > 700 && r.nu[i] < 3800) e = Math.max(e, Math.abs(1 - r.y[i] - (0.6 + 0.2 * Math.sin(r.nu[i] / 150)))); ok('有相位误差时仍还原平缓谱', e < 2e-3, `最大误差 ${e.toExponential(1)}`); }
{ const s = half(ratio(lineAt(3800, 0.12), { ...opt, res: 0.5, aperture: 1 }, 'box'), 3800).w, b = half(ratio(lineAt(3800, 0.12), { ...opt, res: 0.5, aperture: 8 }, 'box'), 3800).w; ok('光阑过大使高波数谱线变宽', b > 1.8 * s, `${s.toFixed(2)} → ${b.toFixed(2)} cm⁻¹`); }

title('探测器');
{ const zero = (det, ap) => { const r = ratio(flat(), { ...opt, res: 4, aperture: ap, detector: det }, 'hg'); let m = 0, z = 0; r.nu.forEach((v, i) => { m = Math.max(m, r.b[i]); if (v > 380 && v < 520) z = Math.max(z, Math.abs(r.b[i])); }); return z / m; }, a = zero('mct', 1.5), b = zero('mct', 8); ok('MCT 光通量过大时，截止波数以下出现假信号', b > 0.003 && b > 5 * a, `小光阑 ${(a * 100).toFixed(2)}%，大光阑 ${(b * 100).toFixed(2)}%`); }

title('噪声与分辨率（完整采集流程）');
(async () => {
  let sp; const S = new F.Session((m) => { if (m.type === 'spec' && m.fin) sp = m; }), P = { mode: 'trans', mat: F.byId('ptfe'), d: 0.02, sub: 'none', theta: 0, pol: 'u', ref: 'air' }, I = { res: 4, scans: 4, aperture: 5, detector: 'dtgs', apod: 'hg', purge: 0.003, pace: 0 };
  const run = async (i, seed, p = P) => { await S.acquire({ p, inst: { ...I, ...i }, which: 'both', seed, id: 1 }); return { nu: sp.nu, A: F.absorb(sp.t), noise: sp.noise }; };
  const meas = async (i) => { let s = 0, n = 0, d = 0, q = 0; for (let k = 0; k < 4; k++) { const a = await run(i, 100 + 2 * k), b = await run(i, 101 + 2 * k); const z = [], w = 60; a.nu.forEach((v, j) => { if (v > 2450 && v < 2750) { z.push(a.A[j] - b.A[j]); d += a.noise[j]; q++; } }); // 分段扣除直线（光源慢漂移不算噪声）
    for (let o = 0; o + w <= z.length; o += w) { let sy = 0, sx = 0; const c = (w - 1) / 2; for (let j = 0; j < w; j++) { sy += z[o + j]; sx += z[o + j] * (j - c); } sy /= w; sx /= (w * (w * w - 1)) / 12; for (let j = 0; j < w; j++) { s += (z[o + j] - sy - sx * (j - c)) ** 2 / 2; n++; } } } return [Math.sqrt(s / n), d / q]; };
  const m = {}; for (const N of [4, 16, 64, 256]) m[N] = await meas({ scans: N });
  near('扫描 4 → 64 次，噪声之比', m[4][0] / m[64][0], 4, 0.8); near('扫描 16 → 256 次，噪声之比', m[16][0] / m[256][0], 4, 0.8); near('报告噪声 / 实测噪声', m[16][1] / m[16][0], 1, 0.2);
  const r1 = await meas({ res: 1, scans: 16 }); ok('分辨率 4 → 1 cm⁻¹，相同次数噪声升高', r1[0] > 1.6 * m[16][0], `${(r1[0] / m[16][0]).toFixed(1)} 倍`);
  const M = await meas({ detector: 'mct', aperture: 4, scans: 16 }); ok('MCT 噪声低于 DTGS', M[0] < 0.4 * m[16][0], `${M[0].toExponential(1)} 对 ${m[16][0].toExponential(1)}`);
  const g = { mode: 'gas', mat: F.byId('g_hcl') || F.materials.find((q) => q.gas === 'hcl'), pp: 5, ptot: 1, L: 10 }, dip = async (res, ap) => { const r = await run({ res, aperture: ap, scans: 16 }, 5, g), A = (v) => { let k = 0; r.nu.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(r.nu[k] - v)) k = i; }); return r.A[k]; }; return A(2904.11) / Math.max(A(2905.2), 1e-9); };
  const hi = await dip(0.5, 2), lo = await dip(4, 5); ok('0.5 cm⁻¹ 分开 H³⁵Cl 与 H³⁷Cl，4 cm⁻¹ 分不开', hi > 2 && lo < 1.3, `峰谷比 ${hi.toFixed(1)} 与 ${lo.toFixed(2)}`);
  done();
})();
