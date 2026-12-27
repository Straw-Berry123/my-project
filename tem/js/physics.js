/* 电子光学与衍射的物理核心。长度 nm，倒易长度 nm⁻¹，电压 kV，势 V。
 * 该文件同时被浏览器（全局 TEM）和 tests/ 下的 Node 脚本使用。 */
(function (root) {
  const T = (root.TEM = root.TEM || {}), PI = Math.PI;

  T.lambda = (kv) => 1.226426 / Math.sqrt(kv * 1e3 * (1 + 0.978476e-3 * kv));                     // 相对论修正的波长 nm
  T.sigma = (kv) => ((2 * PI) / (T.lambda(kv) * kv * 1e3)) * ((511 + kv) / (1022 + kv));           // 相互作用常数 rad/(V·nm)
  T.beta2 = (kv) => 1 - (511 / (511 + kv)) ** 2;

  /* 元素：电子散射因子取 Doyle–Turner（1968）四高斯式 f(s) = Σ a·exp(−b s²)，f 为 Å，s = g/2 为 Å⁻¹；B 为德拜–沃勒因子 Å² */
  T.elements = {
    C: { Z: 6, A: 12.011, a: [0.7307, 1.1951, 0.4563, 0.1247], b: [36.9951, 11.2966, 2.8139, 0.3456], B: 0.8 },
    O: { Z: 8, A: 15.999, a: [0.4548, 0.9173, 0.4719, 0.1384], b: [23.7803, 7.622, 2.144, 0.2959], B: 0.8 },
    Al: { Z: 13, A: 26.982, a: [2.2756, 2.428, 0.8578, 0.3166], b: [72.322, 19.7729, 3.0799, 0.4076], B: 0.8 },
    Si: { Z: 14, A: 28.086, a: [2.1293, 2.5333, 0.8349, 0.3216], b: [57.7748, 16.4756, 2.8796, 0.386], B: 0.46 },
    Fe: { Z: 26, A: 55.845, a: [2.544, 2.3434, 1.7588, 0.5062], b: [64.4244, 14.8806, 2.8539, 0.3502], B: 0.34 },
    Cu: { Z: 29, A: 63.546, a: [1.5792, 1.8197, 1.6576, 0.5323], b: [62.9403, 12.4527, 2.5042, 0.3331], B: 0.55 },
    Au: { Z: 79, A: 196.967, a: [2.388, 4.2259, 2.6886, 1.2551], b: [42.8656, 9.743, 2.2641, 0.3067], B: 0.62 },
  };
  T.fe = (el, g, B = 0) => { const s2 = (g / 20) ** 2, e = T.elements[el]; let f = 0; for (let i = 0; i < 4; i++) f += e.a[i] * Math.exp(-(e.b[i] + B) * s2); return f; }; // g 为 nm⁻¹，f 为 Å

  /* 立方晶体。Si 的原点取在键的中点，结构因子为实数 */
  const fcc = [[0, 0, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.5, 0.5, 0]];
  const mk = (o) => Object.assign(o, { V: {}, vol: o.a ** 3 });
  T.crystals = {
    Cu: mk({ el: 'Cu', name: '铜', a: 0.3615, basis: fcc, lattice: '面心立方', kappa: 0.027 }),
    Al: mk({ el: 'Al', name: '铝', a: 0.4049, basis: fcc, lattice: '面心立方', kappa: 0.018 }),
    Au: mk({ el: 'Au', name: '金', a: 0.4078, basis: fcc, lattice: '面心立方', kappa: 0.055 }),
    Fe: mk({ el: 'Fe', name: 'α-铁', a: 0.2866, basis: [[0, 0, 0], [0.5, 0.5, 0.5]], lattice: '体心立方', kappa: 0.025 }),
    Si: mk({ el: 'Si', name: '硅', a: 0.5431, basis: fcc.flatMap((p) => [p.map((x) => x + 0.125), p.map((x) => x - 0.125)]), lattice: '金刚石型', kappa: 0.012 }),
  };
  /* 晶体势的傅里叶系数 V_g（V），已乘德拜–沃勒因子 */
  T.Vg = (X, h, k, l) => {
    const key = (h + 60) * 14641 + (k + 60) * 121 + l + 60; if (X.V[key] !== undefined) return X.V[key];
    let F = 0; for (const [x, y, z] of X.basis) F += Math.cos(2 * PI * (h * x + k * y + l * z)); if (Math.abs(F) < 1e-6) F = 0;
    return (X.V[key] = F ? (47.878 / (X.vol * 1e3)) * F * T.fe(X.el, Math.hypot(h, k, l) / X.a, T.elements[X.el].B) : 0);
  };
  /* 吸收势（热漫散射）V'_g：平均值取 κV0，随 g 的衰减远慢于弹性势，且始终不大于 V'_0 */
  T.Vabs = (X, h, k, l) => {
    let F = 0; for (const [x, y, z] of X.basis) F += Math.cos(2 * PI * (h * x + k * y + l * z)); F /= X.basis.length;
    return Math.abs(F) < 1e-6 ? 0 : X.kappa * T.Vg(X, 0, 0, 0) * F * Math.exp(-((Math.hypot(h, k, l) / X.a / 13) ** 2));
  };
  T.xi = (X, hkl, kv) => PI / (T.sigma(kv) * Math.abs(T.Vg(X, ...hkl)));                              // 消光距离 nm
  T.dhkl = (X, hkl) => X.a / Math.hypot(...hkl);

  /* 3×3 矩阵按行存放 */
  const mul3 = (a, b) => a.map((r) => [0, 1, 2].map((j) => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
  const app3 = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
  const tr3 = (m) => [0, 1, 2].map((i) => [m[0][i], m[1][i], m[2][i]]), nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* 测角台：先绕 x 轴转 α，再绕 y 轴转 β。z 轴沿电子前进方向 */
  T.tiltMatrix = (a, b) => { const p = (a * PI) / 180, q = (b * PI) / 180, ca = Math.cos(p), sa = Math.sin(p), cb = Math.cos(q), sb = Math.sin(q); return mul3([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]], [[1, 0, 0], [0, ca, -sa], [0, sa, ca]]); };
  T.orient = (z, x) => { const Z = nrm(z), X = nrm(x.map((v, i) => v - Z[i] * dot(x, Z))); return [X, cross(Z, X), Z]; };
  T.mirror = (O, n) => { const N = nrm(n); return O.map((r) => { const d = dot(r, N); return r.map((v, i) => v - 2 * d * N[i]); }); }; // 关于晶面 n 成镜像（孪晶）
  Object.assign(T, { mul3, app3, tr3, nrm, dot, cross });

  /* 倒易点列表（晶体坐标系 → 试样坐标系），gmax 以内 */
  T.reflections = (X, O, gmax = 14) => {
    const n = Math.ceil(gmax * X.a), out = [];
    for (let h = -n; h <= n; h++) for (let k = -n; k <= n; k++) for (let l = -n; l <= n; l++) { const m = Math.hypot(h, k, l) / X.a; if (m > gmax) continue; const V = T.Vg(X, h, k, l); if (!V && !(X.el === 'Si' && (h + k + l) % 2 === 0 && h % 2 === 0 && k % 2 === 0)) continue; out.push({ h, k, l, m, V, g0: app3(O, [h / X.a, k / X.a, l / X.a]) }); }
    return out;
  };
  /* 偏离参量 s：倒易点在埃瓦尔德球内为正 */
  T.excitation = (g, kv) => { const K = 1 / T.lambda(kv); return -g[2] - dot(g, g) / (2 * K); };

  /* 选取参与动力学计算的 n 束；bend 为视场内的弯曲幅度（rad），避免漏掉弯曲区才激发的束 */
  T.beams = (X, refl, R, kv, n = 16, bend = 0) => {
    const sg = T.sigma(kv), L = [];
    for (const r of refl) { const g = app3(R, r.g0), s = T.excitation(g, kv), q = (sg * Math.max(Math.abs(r.V), 0.25)) / PI, e = Math.max(0, Math.abs(s) - Math.hypot(g[0], g[1]) * bend); L.push({ ...r, g, s, q, w: r.m === 0 ? 9 : (q * q) / (q * q + e * e) * (r.V ? 1 : 0.35) - r.m * 1e-4 }); }
    L.sort((a, b) => b.w - a.w); return L.slice(0, n);
  };
  /* 多束传递矩阵 exp(iMΔz)，M = 2πs·δ + σ(V + iV')。返回实部、虚部（按行） */
  T.transfer = (X, B, kv, dz, ds = null) => {
    const n = B.length, sg = T.sigma(kv), re = new Float64Array(n * n), im = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const h = B[i].h - B[j].h, k = B[i].k - B[j].k, l = B[i].l - B[j].l, v = sg * T.Vg(X, h, k, l); re[i * n + j] = -sg * T.Vabs(X, h, k, l) * dz; im[i * n + j] = (i === j ? 2 * PI * (B[i].s + (ds ? ds[i] : 0)) : v) * dz; }
    return expm(re, im, n);
  };
  function cmm(ar, ai, br, bi, n) { const r = new Float64Array(n * n), m = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const x = ar[i * n + k], y = ai[i * n + k]; if (x === 0 && y === 0) continue; for (let j = 0; j < n; j++) { const u = br[k * n + j], v = bi[k * n + j]; r[i * n + j] += x * u - y * v; m[i * n + j] += x * v + y * u; } } return [r, m]; }
  function expm(ar, ai, n) {
    let nm = 0; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < n; j++) s += Math.hypot(ar[i * n + j], ai[i * n + j]); nm = Math.max(nm, s); }
    const q = Math.max(0, Math.ceil(Math.log2(nm / 0.5))), f = 2 ** -q; ar = ar.map((v) => v * f); ai = ai.map((v) => v * f);
    let R = new Float64Array(n * n), I = new Float64Array(n * n), P = new Float64Array(n * n), Q = new Float64Array(n * n); for (let i = 0; i < n; i++) R[i * n + i] = P[i * n + i] = 1;
    for (let k = 1; k <= 9; k++) { [P, Q] = cmm(P, Q, ar, ai, n); for (let i = 0; i < n * n; i++) { P[i] /= k; Q[i] /= k; R[i] += P[i]; I[i] += Q[i]; } }
    for (let k = 0; k < q; k++) [R, I] = cmm(R, I, R, I, n);
    return { re: R, im: I, n };
  }
  /* 入射束单位振幅，厚 t 的完整晶体出射各束强度 */
  T.exitBeams = (X, B, kv, t, ds) => { const M = T.transfer(X, B, kv, t, ds), n = B.length, o = new Float64Array(n), z = B.findIndex((b) => b.m === 0); for (let i = 0; i < n; i++) o[i] = M.re[i * n + z] ** 2 + M.im[i * n + z] ** 2; return o; };
  /* 强度随深度的变化（m 步） */
  T.depth = (X, B, kv, t, m = 80, ds) => { const M = T.transfer(X, B, kv, t / m, ds), n = B.length; let r = new Float64Array(n), i = new Float64Array(n); r[B.findIndex((b) => b.m === 0)] = 1; const out = [r.map((v) => v * v)]; for (let k = 0; k < m; k++) { const a = new Float64Array(n), b = new Float64Array(n); for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) { const x = M.re[p * n + q], y = M.im[p * n + q]; a[p] += x * r[q] - y * i[q]; b[p] += x * i[q] + y * r[q]; } r = a; i = b; out.push(r.map((v, j) => v * v + i[j] * i[j])); } return out; };
  T.twoBeam = (t, s, xi) => { const e = Math.sqrt(s * s + 1 / (xi * xi)); return (Math.sin(PI * t * e) / (xi * e)) ** 2; };

  /* 质厚衬度：散射到物镜光阑之外（≥ α）的总截面 nm²，弹性与非弹性均取 Lenz 模型 */
  T.crossBeyond = (Z, kv, al) => {
    const L = T.lambda(kv), aH = 0.0529, R = aH * Z ** (-1 / 3), t0 = L / (2 * PI * R), rel = (1 + kv / 511) ** 2, el = ((Z ** (4 / 3) * L * L * rel) / PI) / (1 + (al / t0) ** 2), tE = (13.5e-3 * Z) / (4 * kv);
    let inel = 0; const n = 60, lo = Math.log(Math.max(al, tE * 1e-2)), hi = Math.log(0.4), C = (L ** 4 * rel * Z) / (4 * PI ** 4 * aH * aH); for (let i = 0; i < n; i++) { const th = Math.exp(lo + ((hi - lo) * (i + 0.5)) / n), q = th * th + tE * tE; inel += C * ((1 - 1 / (1 + q / (t0 * t0)) ** 2) / (q * q)) * 2 * PI * th * th * ((hi - lo) / n); }
    return { el, inel };
  };
  /* 衰减系数 nm⁻¹；crystal 为晶体时布拉格散射另算，只计热漫散射一部分 */
  T.attenuation = (el, rho, kv, al, crystal = false) => { const c = T.crossBeyond(T.elements[el].Z, kv, al), N = (rho * 602.214) / T.elements[el].A; return N * (c.el * (crystal ? 0.45 : 1) + c.inel); };

  /* 物镜：χ(k) = πλΔf k² + ½πCsλ³k⁴，欠焦 Δf 为负。o = { kv, df nm, cs mm, a1 nm, phi } */
  T.optics = { cc: 1.2, dE: 0.8, alpha: 0.25e-3, phi: 0.6 };
  T.spread = (kv) => T.optics.cc * 1e6 * (T.optics.dE / 2.355 / (kv * 1e3)) * ((1 + kv / 511) / (1 + kv / 1022));                // 焦距散布 nm
  T.chi = (k, o, az = null) => { const L = T.lambda(o.kv), f = o.df + (az === null ? 0 : (o.a1 || 0) * Math.cos(2 * (az - T.optics.phi))); return PI * L * f * k * k + 0.5 * PI * o.cs * 1e6 * L ** 3 * k ** 4; };
  T.envelope = (k, o) => { const L = T.lambda(o.kv), D = T.spread(o.kv), g = o.cs * 1e6 * L ** 3 * k ** 3 + o.df * L * k; return Math.exp(-0.5 * (PI * L * D * k * k) ** 2) * Math.exp(-(((PI * T.optics.alpha) / L) ** 2) * g * g); };
  T.scherzer = (o) => -1.2 * Math.sqrt(Math.max(o.cs, 1e-4) * 1e6 * T.lambda(o.kv));
  T.pointRes = (o) => 0.66 * (Math.max(o.cs, 1e-4) * 1e6) ** 0.25 * T.lambda(o.kv) ** 0.75;
  T.infoLimit = (o) => { for (let k = 1; k < 25; k += 0.02) if (T.envelope(k, o) < 0.135) return 1 / k; return 0.04; };
  /* 可直接解释的分辨率：相位衬度第一次反号处；球差与离焦都很小时取信息极限 */
  T.imageRes = (o) => { const inf = T.infoLimit(o); let pk = 0, sg = 0; for (let k = 0.3; k < 1 / inf; k += 0.02) { const v = Math.sin(T.chi(k, o)); if (!sg && Math.abs(v) > 0.35) sg = Math.sign(v); pk = Math.max(pk, Math.abs(v)); if (sg && v * sg < 0) return 1 / k; } return inf; };
  /* 物镜光阑：直径 µm → 半角 rad（焦距取 2.5 mm） */
  T.FOC = 2.5; T.apAngle = (um) => um / 2 / (T.FOC * 1e3);
  T.apK = (um, kv) => T.apAngle(um) / T.lambda(kv);

  if (typeof module !== 'undefined') module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
