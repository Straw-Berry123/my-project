/* 薄膜光学与解析解对照：菲涅耳、Airy、能量守恒、ATR 有效厚度、Brewster 角、表面选律、Kramers–Kronig */
const F = require('./load.cjs'), { near, ok, title, done } = require('./check.cjs'), RAD = Math.PI / 180, R = (l, nu, s2, p) => ({ ...F.stack(l, nu, s2, p) }), AIR = { er: 1, ei: 0 };
const eps = (n, k) => ({ er: n * n - k * k, ei: 2 * n * k });

title('菲涅耳与 Airy');
near('空气/n=1.5 垂直入射反射率', R([AIR, eps(1.5, 0)], 1000, 0, 0).R, 0.04, 1e-12);
{ // 自支撑吸收膜，与复数闭式解比较
  const n = 1.6, k = 0.02, d = 5, nu = 1234, c = { mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div: (a, b) => { const q = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / q, (a[1] * b[0] - a[0] * b[1]) / q]; } };
  const N = [n, k], r = c.div([1 - n, -k], [1 + n, k]), b = 2 * Math.PI * nu * 1e-4 * d, e = [Math.exp(-b * k) * Math.cos(b * n), Math.exp(-b * k) * Math.sin(b * n)], r2 = c.mul(r, r), e2 = c.mul(e, e), D = [1 - c.mul(r2, e2)[0], -c.mul(r2, e2)[1]], t = c.div(c.mul([1 - r2[0], -r2[1]], e), D), T = t[0] ** 2 + t[1] ** 2;
  near('5 µm 吸收膜透过率（闭式解）', R([AIR, { ...eps(n, k), d }, AIR], nu, 0, 0).T, T, 1e-10);
}
let worst = 0; const rnd = F.rng(7);
for (let q = 0; q < 400; q++) { const l = [AIR, ...Array.from({ length: 3 }, () => ({ ...eps(1.2 + 2.5 * rnd(), 0), d: 6 * rnd() })), eps(1 + 2 * rnd(), 0)], s = R(l, 400 + 3600 * rnd(), Math.sin(88 * RAD * rnd()) ** 2, q % 2); worst = Math.max(worst, Math.abs(s.R + s.T - 1)); }
ok('400 组随机无吸收膜系 R + T = 1', worst < 1e-10, `最大偏差 ${worst.toExponential(1)}`);
{ // s 偏振：1−R−T 应等于各层 ε″|E|² 的积分
  const nu = 1700, s2 = Math.sin(50 * RAD) ** 2, l = [AIR, { ...eps(1.5, 0.1), d: 1.3 }, { ...eps(1.7, 0.3), d: 0.8 }, eps(1.4, 0)], s = R(l, nu, s2, 0), fl = F.fields(l, nu, s2, 0).layers, k0 = 2 * Math.PI * nu * 1e-4; let A = 0;
  for (let j = 1; j < 3; j++) { const { kz, f, b } = fl[j], M = 4000, h = l[j].d / M; for (let i = 0; i < M; i++) { const z = (i + 0.5) * h, p = Math.exp(-kz[1] * z), m = 1 / p, c = Math.cos(kz[0] * z), t = Math.sin(kz[0] * z), x = p * (f[0] * c - f[1] * t) + m * (b[0] * c + b[1] * t), y = p * (f[0] * t + f[1] * c) + m * (b[1] * c - b[0] * t); A += l[j].ei * (x * x + y * y) * h; } }
  near('吸收 = 场强积分（微观视图所画的场）', (A * k0) / Math.sqrt(1 - s2), 1 - s.R - s.T, 1e-5);
}
near('Brewster 角 p 偏振反射率', R([AIR, eps(1.5, 0)], 1000, Math.sin(Math.atan(1.5)) ** 2, 1).R, 0, 1e-12);

title('ATR 弱吸收极限与 Harrick 有效厚度');
for (const [n1, n2, th, name] of [[2.38, 1.5, 45, '金刚石 45°'], [4, 1.5, 45, 'Ge 45°'], [2.4, 1.5, 60, 'ZnSe 60°']]) {
  const nu = 1700, k = 1e-6, x = n2 / n1, s = Math.sin(th * RAD), lam = 1e4 / nu / n1, w = Math.sqrt(s * s - x * x), ds = (x * Math.cos(th * RAD) * lam) / (Math.PI * (1 - x * x) * w), dp = (ds * (2 * s * s - x * x)) / ((1 + x * x) * s * s - x * x), al = 4 * Math.PI * k * nu * 1e-4;
  for (const [p, d] of [[0, ds], [1, dp]]) near(`${name} ${p ? 'p' : 's'} 偏振有效厚度`, (1 - R([eps(n1, 0), eps(n2, k)], nu, (n1 * s) ** 2, p).R) / al, d, d * 2e-3, ' µm');
}
near('穿透深度 dₚ（金刚石 45°，n=1.5，1000 cm⁻¹）', F.dp(2.38, 45, 1.5, 1000), 10 / (2 * Math.PI * Math.sqrt((2.38 * Math.SQRT1_2) ** 2 - 2.25)), 1e-9, ' µm');

title('金属表面');
{ const e = eps(1.45, 0.3), d = 0.002, nu = 2920, th = 60 * RAD, m = { er: -1e8, ei: 1e3 }, s2 = Math.sin(th) ** 2, r0 = R([AIR, m], nu, s2, 1).R, r1 = R([AIR, { ...e, d }, m], nu, s2, 1).R;
  near('理想金属上 2 nm 膜 ΔR/R（McIntyre–Aspnes）', (r0 - r1) / r0, ((8 * Math.PI * d * nu * 1e-4 * s2) / Math.cos(th)) * (e.ei / (e.er ** 2 + e.ei ** 2)), 2e-5);
  const pk = (o) => { const r = F.simulate({ mode: 'ras', mat: F.byId('odt'), metal: 'au', d: 0.0024, theta: 82, pol: 'p', ...o }), A = F.idealAbs(r); return F.at(r.nu, A, 2919) - F.at(r.nu, A, 2990); }, p = pk({}), s = pk({ pol: 's' }), n = pk({ theta: 30 });
  ok('单分子层：p 偏振掠射远强于 s 偏振', p > 200 * Math.abs(s), `${p.toExponential(2)} 对 ${s.toExponential(2)}`); ok('单分子层：82° 远强于 30°', p > 10 * n, `${(p / n).toFixed(1)} 倍`); }

title('干涉条纹');
{ const n = 1.5, d = 20, m = [], X = (nu) => R([AIR, { ...eps(n, 0), d }, AIR], nu, 0, 0).T; for (let v = 1000; v < 3000; v += 0.25) if (X(v) > X(v - 0.25) && X(v) >= X(v + 0.25)) m.push(v); near('条纹间距 1/(2nd)', (m[m.length - 1] - m[0]) / (m.length - 1), 1e4 / (2 * n * d), 0.1, ' cm⁻¹'); }

title('Kramers–Kronig 自洽');
for (const [id, tol] of [['ptfe', 0.01], ['caffeine', 0.01], ['pmma', 0.03], ['pet', 0.03], ['ps', 0.02], ['h2o', 0.03]]) { // 由 k 反算 n；常数项由有限波段决定，故只比较起伏
  const x = Float64Array.from({ length: 3601 }, (_, i) => 400 + i), q = F.nk(F.byId(id), x)[0], h = F.kk(x, q.k, 1.5), D = [], w = []; for (let i = 0; i < x.length; i++) if (x[i] > 800 && x[i] < 3600) { D.push(q.n[i] - h[i]); w.push(x[i]); }
  // 扣除窗口外吸收造成的缓变部分 a + b/ν² + cν²
  const B = w.map((v) => [1, (1000 / v) ** 2, (v / 1000) ** 2]), M = [0, 1, 2].map((a) => [0, 1, 2].map((b) => B.reduce((s, r) => s + r[a] * r[b], 0)).concat(B.reduce((s, r, i) => s + r[a] * D[i], 0)));
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { const g = M[b][a] / M[a][a]; for (let c = a; c < 4; c++) M[b][c] -= g * M[a][c]; } const c = M.map((r, i) => r[3] / r[i]);
  const rms = Math.sqrt(D.reduce((s, v, i) => s + (v - B[i].reduce((t, u, j) => t + u * c[j], 0)) ** 2, 0) / D.length); ok(`${F.byId(id).name}：n 与 k 的 KK 变换一致`, rms < tol, `均方根偏差 ${rms.toFixed(4)}`);
}
done();
