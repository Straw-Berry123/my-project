/* 衍射仪引擎：X 射线管 → 试样 → 测角仪 → 计数。
 * 强度按运动学理论的多晶积分强度公式取绝对值，荧光、康普顿散射与热漫散射用同一入射光子数计算，因此峰背比由物理量决定。 */
(function (g) {
  const X = g.XRD, RAD = Math.PI / 180, { clamp } = X, LN2 = Math.LN2;
  const R = (X.R = 185); // 测角仪半径 mm
  X.tth = (d, lam) => { const s = lam / (2 * d); return s < 1 ? 2 * Math.asin(s) / RAD : NaN; };
  X.dOf = (tth, lam) => lam / (2 * Math.sin((tth / 2) * RAD));

  /* ---------- X 射线管 ---------- */
  const FIL = { V: [17, 6.0], Mn: [17, 7.21], Fe: [17, 7.87], Ni: [20, 8.9], Zr: [90, 6.5] };
  X.filterT = (el, lam) => Math.exp(-X.muAt(el, lam) * FIL[el][1] * FIL[el][0] * 1e-4);
  const C = (U) => (U > 1 ? (U - 1) ** 1.63 / (1 + (U / 14) ** 2) : 0);
  /* 到达试样的特征辐射光子数（1° 发散狭缝，个/秒）与连续谱的相对量 */
  X.tube = function (P) {
    const t = X.targets[P.target], U = P.kv / t.k, cu = X.targets.Cu, base = (1e9 * (P.ma / 40) * C(U)) / C(40 / cu.k), br = (0.05 * (P.ma / 40) * (t.Z / 29) * (P.kv / 40) ** 2), o = { base, br, a: 1, b: t.wb / 1.5, U };
    if (P.filter === 'beta') { o.a = X.filterT(t.filter, t.am); o.b *= X.filterT(t.filter, t.b); o.br *= 0.45; } else if (P.filter === 'mono') { o.a = 0.3; o.b = 0; o.br *= 0.012; }
    return o;
  };
  /* 管谱（波长 Å → 相对强度），供“射线谱”一屏使用 */
  X.tubeSpec = function (P, n = 900) {
    const t = X.targets[P.target], swl = 12.39842 / P.kv, L0 = 0.15, L1 = 2.8, lam = new Float64Array(n), y = new Float64Array(n), raw = new Float64Array(n), T = X.tube({ ...P, filter: 'none' }), k = P.ma / 40, f = t.filter, w = (l, d) => Math.max(0.006, l * d);
    const lines = [['Kα₁', t.a1, 1 / 1.5], ['Kα₂', t.a2, 0.5 / 1.5], ['Kβ', t.b, t.wb / 1.5]], G = (x, s) => Math.exp(-(x * x) / (2 * s * s)) / s;
    for (let i = 0; i < n; i++) { const l = (lam[i] = L0 + ((L1 - L0) * i) / (n - 1)); let v = l > swl ? (((l / swl - 1) / (l * l)) * t.Z * k * 0.017) * Math.exp(-0.32 * l ** 2.6) : 0; for (const q of lines) v += ((q[2] * T.base) / 1e9) * G(l - q[1], 0.007) * 0.022; raw[i] = v; y[i] = P.filter === 'beta' ? v * X.filterT(f, l) : P.filter === 'mono' ? v * 0.5 * Math.exp(-(((l - t.am) / 0.02) ** 2)) : v; }
    return { lam, y, raw, swl, lines, edge: P.filter === 'beta' ? 12.39842 / X.el[f].K : 0, fil: f, kFac: T.base > 0 };
  };

  /* ---------- 线形 ---------- */
  /* Thompson–Cox–Hastings 赝 Voigt */
  X.tch = function (fG, fL) { const f = (fG ** 5 + 2.69269 * fG ** 4 * fL + 2.42843 * fG ** 3 * fL ** 2 + 4.47163 * fG ** 2 * fL ** 3 + 0.07842 * fG * fL ** 4 + fL ** 5) ** 0.2, q = fL / f; return [f, clamp(1.36603 * q - 0.47719 * q * q + 0.11116 * q ** 3, 0, 1)]; };
  X.untch = (f, e) => [f * Math.sqrt(Math.max(0, 1 - 0.74417 * e - 0.24781 * e * e - 0.0081 * e ** 3)), f * (0.72928 * e + 0.19289 * e * e + 0.07783 * e ** 3)];
  // 准随机节点：轴向发散 β、γ（三角分布），水平发散 u，穿透深度 t（指数分布）
  const NODES = (n) => { const o = []; for (let i = 0; i < n; i++) { const q = [0.5, 0.5, 0.5, 0.5].map((v, j) => (v + (i + 1) * [0.8566748838545029, 0.733891856627126, 0.6287067210378087, 0.5385972572236101][j]) % 1), tri = (v) => (v < 0.5 ? Math.sqrt(2 * v) - 1 : 1 - Math.sqrt(2 * (1 - v))); o.push([tri(q[0]), tri(q[1]), 2 * q[2] - 1, -Math.log(1 - q[3] * 0.985)]); } return o; }, N16 = NODES(16), N40 = NODES(40);
  /* 仪器几何：返回某一角度处的固有宽度与不对称偏移 */
  function optics(P, muL) {
    const rs = P.det === 'psd' ? 0.075 : P.rs, box = rs / R / RAD, fG0 = Math.hypot(0.68 * box, (0.68 * 0.04) / R / RAD, 0.026), bm = 1.25 * RAD, u0 = (P.ds / 2) * RAD, tr = muL ? 1 / (2 * muL * (R / 10)) : 0;
    return { rs, fG: fG0, shift(tth, q) { const t = (tth / 2) * RAD, s2 = Math.sin(2 * t), c2 = Math.cos(2 * t), b = q[0] * bm, c = q[1] * bm, u = q[2] * u0; return (-((b * b + c * c) / 2) * (c2 / s2) + (b * c) / s2 - u * u / Math.tan(t) - q[3] * tr * s2) / RAD; } };
  }

  /* ---------- 衍射谱 ---------- */
  X.sampleOf = (P) => X.samples[P.sample];
  /* 混合物对入射线的质量吸收系数 */
  X.muMix = function (S, f) { let m = 0; for (const [id, w] of S.c) { const c = X.phase(id); for (const e in c.w) m += w * c.w[e] * f(e); } for (const [id, w] of S.a) { const a = X.amorph[id]; for (const e in a.w) m += w * a.w[e] * f(e); } return m; };
  X.rhoMix = function (S) { let v = 0; for (const [id, w] of S.c) v += w / X.phase(id).rho; for (const [id, w] of S.a) v += w / X.amorph[id].rho; return 1 / v; };
  /* March–Dollase 取向因子：织构轴平行试样法线；ψ 为试样倾角 */
  X.march = function (c, fam, ax, r, psi = 0) {
    if (!ax || r > 0.999) return 1; const n = c.g(ax), nl = Math.hypot(...n); let s = 0;
    for (const h of fam) { const v = c.g(h), ca = clamp((v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / (nl * Math.hypot(...v)), -1, 1), sa = Math.sqrt(1 - ca * ca), f = (x) => (r * r * x * x + (1 - x * x) / r) ** -1.5; if (!psi) s += f(ca); else { let q = 0; for (let k = 0; k < 12; k++) q += f(Math.cos(psi * RAD) * ca + Math.sin(psi * RAD) * sa * Math.cos((k + 0.5) * 30 * RAD)); s += q / 12; } }
    return s / fam.length;
  };
  /* 双轴等应力下 ψ 方向的晶面应变 */
  X.strainAt = (S, s, psi) => (s ? (s / (S.E * 1000)) * ((1 + S.nu) * Math.sin(psi * RAD) ** 2 - 2 * S.nu) : 0);

  X.lp = (tth, mono) => { const t = (tth / 2) * RAD, c = Math.cos(2 * t) ** 2, m = mono ? mono : 1; return (1 + m * c) / (Math.sin(t) ** 2 * Math.cos(t)); };
  const RE2 = 7.9408e-26, KC = (1e24 * RE2) / (32 * Math.PI * (R / 10)), NA = 6.02214e23;

  /* 理想（无噪声）谱，单位为计数率 cps。返回网格、总谱、背底与反射表 */
  X.pattern = function (P, win) {
    const S = X.sampleOf(P), t = X.targets[P.target], ti = t.i, T = X.tube(P), a0 = win ? win[0] : P.start, a1 = win ? win[1] : P.end, st = P.step, n = Math.max(2, Math.round((a1 - a0) / st) + 1), x = new Float64Array(n), y = new Float64Array(n), bg = new Float64Array(n), refl = []; for (let i = 0; i < n; i++) x[i] = a0 + i * st;
    const mu = X.muMix(S, (e) => X.muEl(e, ti)), rho = X.rhoMix(S), O = optics(P, mu * rho), gain = P.det === 'psd' ? 60 : 1, Phi = T.base * P.ds * gain, mc = P.filter === 'mono' ? Math.cos(2 * Math.asin(t.am / 6.708)) ** 2 : 0, rsr = O.rs / R, sl = (tth) => Math.min(1, (20 * Math.sin((tth / 2) * RAD)) / (R * P.ds * RAD)), hs = (P.h || 0) / R; // 样品长 20 mm
    const muB = T.b ? X.muMix(S, (e) => X.muAt(e, t.b)) : 1, lines = [[t.a1, (T.a * 2) / 3, mu, 0], [t.a2, T.a / 3, mu, 1]]; if (T.b > 1e-4) lines.push([t.b, T.b, muB, 2]); if (P.only1) lines.length = 1;
    const dmin = t.b < t.a1 && T.b > 1e-4 ? t.b / 2 / Math.sin(Math.min(89, (a1 + 2) / 2) * RAD) : t.a1 / 2 / Math.sin(Math.min(89, (a1 + 2) / 2) * RAD);
    S.c.forEach(([id, w], pi) => {
      const c = X.phase(id), eps = X.strainAt(S, P.s, P.psi || 0), lo = a0 - 6, hi = a1 + 6;
      for (const q of c.list(dmin, ti)) {
        const tex = X.march(c, q.fam, S.ax, P.r, P.psi || 0), d = q.d * (1 + eps); let main = null;
        for (const [lam, wt, m, li] of lines) {
          const t2 = X.tth(d, lam); if (!(t2 > lo && t2 < hi && t2 < 172)) continue; const th = (t2 / 2) * RAD, lpf = (1 + (mc || 1) * Math.cos(2 * th) ** 2) / (Math.sin(th) ** 2 * Math.cos(th)), I = (Phi * wt * KC * lam ** 3 * q.m * q.F2 * lpf * tex * (w / c.rho)) / (c.V * c.V * 2 * m) * rsr * sl(t2) / RAD;
          const fL = (2 * Math.tan(th) * t.dw + (0.9 * lam) / (P.D * 10 * Math.cos(th)) + 4 * (P.e / 100) * Math.tan(th)) / RAD, [f, eta] = X.tch(O.fG, fL), x0 = t2 + (2 * hs * Math.cos(th)) / RAD + (P.z || 0);
          add(x, y, x0, t2, I, f, eta, O); if (li === 0) main = { p: pi, id, h: q.h, m: q.m, F2: q.F2, d: q.d, tth: t2, x: x0, I: I * 1.5, w: f, tex }; else if (li === 2 && main) main.beta = x0;
        }
        if (main) refl.push(main);
      }
    });
    /* 背底：先在粗网格上算，再插值 */
    const m = Math.max(3, Math.ceil((a1 - a0) / 0.4) + 1), cb = new Float64Array(m), dO = ((O.rs / 10) * 1) / (R / 10) ** 2, fl = X.fluor(P, S, mu), am = [];
    for (let k = 0; k < m; k++) {
      const tt = a0 + ((a1 - a0) * k) / (m - 1), th = (tt / 2) * RAD, s = Math.sin(th) / t.am, s2 = s * s, q = 4 * Math.PI * s, pol = (1 + Math.cos(2 * th) ** 2) / 2; let sc = 0, all = 0;
      for (const [id, w] of S.c) { const c = X.phase(id); let u = 0, v = 0; for (const z of c.sites) { const e = X.el[z.el], f = Math.max(0, X.f0(z.el, s2)), f2 = f * f; u += z.occ * (Math.max(0, e.Z - f2 / e.Z) * 0.8 + f2 * (1 - Math.exp(-2 * z.B * s2))); v += z.occ * (f2 + e.Z * 0.3); } sc += (w * u) / c.mass; all += (w * v) / c.mass; }
      for (const [id, w] of S.a) { const a = X.amorph[id]; let u = 0, f2s = 0; for (const e in a.comp) { const f = Math.max(0, X.f0(e, s2)); f2s += a.comp[e] * f * f; u += a.comp[e] * Math.max(0, X.el[e].Z - (f * f) / X.el[e].Z) * 0.8; } const H = a.S.reduce((z, [qi, si, A]) => z + A * Math.exp(-((q - qi) ** 2) / (2 * si * si)), (1 - Math.exp(-((q / a.q0 / 1.4) ** 4))) * 1) * (q < a.q0 * 0.6 ? 0.25 + 0.75 * (q / a.q0 / 0.6) ** 2 : 1); sc += (w * u) / a.mass; all += (w * (f2s + u)) / a.mass; const v = ((Phi * T.a * w * f2s * H) / a.mass) * NA * RE2 * pol / (2 * mu) * dO * sl(tt); sc += 0; (am[k] = (am[k] || 0) + v); }
      const kk = (NA * RE2 * pol * dO * sl(tt)) / (2 * mu); cb[k] = Phi * T.a * sc * kk + Phi * T.br * all * kk * 0.6 + fl * dO / (4 * Math.PI) * sl(tt) + (Phi / 1e9) * (T.a * 9 * Math.exp(-(tt - 5) / 7) + 0.5 * (T.a + T.br)) * (O.rs / 0.15) + 0.25 * gain ** 0.5;
    }
    const amo = new Float64Array(n); for (let i = 0; i < n; i++) { const u = ((m - 1) * i) / (n - 1), k = Math.min(m - 2, Math.floor(u)), f = u - k; bg[i] = cb[k] + (cb[k + 1] - cb[k]) * f; if (am.length) amo[i] = am[k] + (am[k + 1] - am[k]) * f; y[i] += bg[i] + amo[i]; }
    refl.sort((p, q) => p.x - q.x); return { x, y, bg, amo, refl, mu, rho, T, fw: O, max: y.reduce((a, b) => Math.max(a, b), 0) };
  };
  function add(x, y, x0, t2, I, f, eta, O) {
    const n = x.length, a0 = x[0], st = x[1] - x[0], W = clamp(60 * f, 0.8, 14), sp = Math.abs(O.shift(t2, [0.9, 0.9, 1, 2])), nd = sp > 0.8 * f ? N40 : N16, k = I / nd.length, L = (2 * eta) / (Math.PI * f), G = ((1 - eta) * 2 * Math.sqrt(LN2 / Math.PI)) / f, near = 5 * f + sp; let sh = nd.map((q) => O.shift(t2, q)); const ms = sh.reduce((a, b) => a + b, 0) / sh.length;
    for (let i = Math.max(0, Math.ceil((x0 - W - a0) / st)), e = Math.min(n - 1, Math.floor((x0 + W - a0) / st)); i <= e; i++) { const dx = x[i] - x0; if (Math.abs(dx) > near) { const u = (dx - ms) / f; y[i] += (I * L) / (1 + 4 * u * u); } else { let s = 0; for (const h of sh) { const u = (dx - h) / f, v = u * u; s += L / (1 + 4 * v) + (v < 8 ? G * Math.exp(-4 * LN2 * v) : 0); } y[i] += k * s; } }
  }
  /* 试样发出的荧光：吸收 × 产额，再计入荧光自身在试样与空气中的吸收，以及探测器能量甄别的部分抑制 */
  X.fluor = function (P, S, mu) {
    const t = X.targets[P.target], T = X.tube(P), Phi = T.base * P.ds * (P.det === 'psd' ? 60 : 1); let f = 0; const el = {}; for (const [id, w] of S.c) { const c = X.phase(id); for (const e in c.w) el[e] = (el[e] || 0) + w * c.w[e]; } for (const [id, w] of S.a) for (const e in X.amorph[id].w) el[e] = (el[e] || 0) + w * X.amorph[id].w[e];
    for (const e in el) { const q = X.el[e]; if (!q.K || q.K > t.E || q.K < 2.5) continue; const lf = 12.39842 / (q.K * 0.9), mf = X.muMix(S, (z) => X.muAt(z, lf)); const Ef = q.K * 0.9; f += ((el[e] * X.muEl(e, t.i) * 0.87 * q.w) / (mu + mf)) * Math.exp(-X.muAt('N', lf) * 0.0012 * (R / 10)) * (0.02 + 0.98 * Math.exp(-(((1 - Ef / t.E) / 0.28) ** 2))); }
    return Phi * f * T.a * (P.filter === 'mono' ? 0.004 : 1);
  };
  X.fluorList = (P) => { const t = X.targets[P.target], S = X.sampleOf(P), o = new Set(); for (const [id] of S.c) for (const e in X.phase(id).w) if (X.el[e].K > 2.5 && X.el[e].K < t.E && X.el[e].Z > 20 && t.E / X.el[e].K < 1.75) o.add(e); return [...o]; };

  /* ---------- 计数 ---------- */
  X.rng = function (seed) { let a = seed >>> 0; const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; u.normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); return u; };
  X.poisson = (m, u) => { if (m > 60) return Math.max(0, Math.round(m + Math.sqrt(m) * u.normal())); const L = Math.exp(-m); let k = 0, p = 1; do { k++; p *= u(); } while (p > L); return k - 1; };
  X.count = function (y, time, seed) { const u = X.rng(seed * 7919 + 13), o = new Float64Array(y.length); for (let i = 0; i < y.length; i++) o[i] = X.poisson(y[i] * time, u); return o; };

  /* ---------- 数据处理 ---------- */
  X.smooth = function (y, m) { if (m < 1) return Float64Array.from(y); const n = y.length, o = new Float64Array(n), c = []; const N = 2 * m + 1; for (let k = -m; k <= m; k++) c.push((3 * (3 * m * m + 3 * m - 1 - 5 * k * k)) / ((2 * m - 1) * N * (2 * m + 3))); for (let i = 0; i < n; i++) { let s = 0; for (let k = -m; k <= m; k++) s += c[k + m] * y[clamp(i + k, 0, n - 1)]; o[i] = s; } return o; };
  /* 背底：对数–平方根变换后的峰剪切（SNIP） */
  X.background = function (x, y, win = 2.6) {
    const n = y.length, st = x[1] - x[0], box = (v, w) => { const c = new Float64Array(n + 1), o = new Float64Array(n); for (let i = 0; i < n; i++) c[i + 1] = c[i] + v[i]; for (let i = 0; i < n; i++) { const k = Math.min(w, i, n - 1 - i); o[i] = (c[i + k + 1] - c[i - k]) / (2 * k + 1); } return o; };
    const f = (v) => Math.log(Math.log(Math.sqrt(Math.max(0, v) + 1) + 1) + 1), inv = (v) => (Math.exp(Math.exp(v) - 1) - 1) ** 2 - 1, w = Math.max(2, Math.round(0.1 / st)); let a = Float64Array.from(box(box(y, w), w), (v) => f(v)), b = new Float64Array(n); const M = Math.round(win / st), sq = Math.max(1, Math.floor(M / 60));
    for (let p = M; p >= 1; p -= sq) { for (let i = 0; i < n; i++) { const k = Math.min(p, i, n - 1 - i); b[i] = Math.min(a[i], (a[i - k] + a[i + k]) / 2); } [a, b] = [b, a]; }
    const k = Math.round(0.4 / st); return box(box(Float64Array.from(a, (v) => Math.max(0, inv(v))), k), k);
  };
  /* Rachinger 法剥离 Kα2 */
  X.strip = function (x, y, tg) { const t = X.targets[tg], n = x.length, o = new Float64Array(n), st = x[1] - x[0]; for (let i = 0; i < n; i++) { const s = (Math.sin((x[i] / 2) * RAD) * t.a1) / t.a2, u = 2 * Math.asin(s) / RAD, k = (u - x[0]) / st; if (k < 0) { o[i] = (y[i] * 2) / 3; continue; } const j = Math.floor(k), f = k - j; o[i] = Math.max(0, y[i] - 0.5 * (o[j] * (1 - f) + (j + 1 < i ? o[j + 1] : o[j]) * f)); } return o; };

  /* 一组赝 Voigt 双线（Kα1 + Kα2）的最小二乘拟合；q 为 [位置, 高度, 宽度]… 初值 */
  X.fit = function (x, y, i0, i1, seeds, rat, k21, it = 24) {
    const np = seeds.length, M = 3 * np + 3, N = i1 - i0 + 1, xm = (x[i0] + x[i1]) / 2, hw = (x[i1] - x[i0]) / 2 || 1; const p = new Float64Array(M); seeds.forEach((s, j) => { p[3 * j] = s[0]; p[3 * j + 1] = s[1]; p[3 * j + 2] = s[2]; }); p[M - 3] = 0.6; p[M - 2] = seeds.b0 ?? Math.min(y[i0], y[i1]); p[M - 1] = 0;
    const J = new Float64Array(M), eva = (q, i, der) => {
      const e = q[M - 3], z = (x[i] - xm) / hw; let v = q[M - 2] + q[M - 1] * z; if (der) { J.fill(0); J[M - 2] = 1; J[M - 1] = z; }
      for (let j = 0; j < np; j++) { const x0 = q[3 * j], h = q[3 * j + 1], w = q[3 * j + 2]; for (let c = 0; c < (rat ? 2 : 1); c++) { const xc = c ? (2 * Math.asin(clamp(Math.sin((x0 / 2) * RAD) * k21, 0, 1))) / RAD : x0, r = c ? rat : 1, u = (x[i] - xc) / w, u2 = u * u, L = 1 / (1 + 4 * u2), G = u2 < 12 ? Math.exp(-4 * LN2 * u2) : 0, s = e * L + (1 - e) * G; v += r * h * s; if (der) { const du = r * h * ((e * 8 * u * L * L + (1 - e) * 8 * LN2 * u * G) / w); J[3 * j] += du; J[3 * j + 1] += r * s; J[3 * j + 2] += du * u; J[M - 3] += r * h * (L - G); } } }
      return v;
    }; const wy = seeds.wy || y, wt = (i) => 1 / Math.max(4, wy[i]), cost = (q) => { let s = 0; for (let i = i0; i <= i1; i++) { const r = y[i] - eva(q, i); s += r * r * wt(i); } return s; };
    let c0 = cost(p), lam = 1e-2, H; const wmin = 1.2 * (x[1] - x[0]);
    for (let k = 0; k < it; k++) {
      const A = Array.from({ length: M }, () => new Float64Array(M)), b = new Float64Array(M); for (let i = i0; i <= i1; i++) { const r = y[i] - eva(p, i, 1), w = wt(i); for (let a = 0; a < M; a++) { const ja = J[a] * w; if (!ja) continue; b[a] += ja * r; for (let q = a; q < M; q++) A[a][q] += ja * J[q]; } } for (let a = 0; a < M; a++) for (let q = 0; q < a; q++) A[a][q] = A[q][a]; H = A;
      let ok = false; for (let tr = 0; tr < 6; tr++) { const B = A.map((r, a) => { const o = Float64Array.from(r); o[a] = o[a] * (1 + lam) + 1e-12; return o; }), d = X.solve(B, Float64Array.from(b)); const q = Float64Array.from(p, (v, a) => v + (d[a] || 0)); for (let j = 0; j < np; j++) { q[3 * j] = clamp(q[3 * j], seeds[j][0] - 1.2 * seeds[j][2], seeds[j][0] + 1.2 * seeds[j][2]); q[3 * j + 1] = Math.max(0, q[3 * j + 1]); q[3 * j + 2] = clamp(q[3 * j + 2], wmin, (seeds.cap || 8) * seeds[j][2]); } q[M - 3] = clamp(q[M - 3], 0, 1); const c1 = cost(q); if (c1 < c0) { const rel = (c0 - c1) / c0; p.set(q); c0 = c1; lam = Math.max(1e-7, lam / 6); ok = rel > 1e-6; break; } lam *= 5; } if (!ok) break;
    }
    const V = H && X.inverse(H), e = p[M - 3], chi = Math.sqrt(c0 / Math.max(1, N - M)); return { chi, eta: e, bg: [p[M - 2], p[M - 1]], peaks: seeds.map((s, j) => { const h = p[3 * j + 1], w = p[3 * j + 2], er = V ? Math.sqrt(Math.max(0, V[3 * j][3 * j])) * Math.max(1, chi) : 0, ew = V ? Math.sqrt(Math.max(0, V[3 * j + 2][3 * j + 2])) * Math.max(1, chi) : 0; return { x: p[3 * j], h, w, eta: e, sx: er, sw: ew, sh: V ? Math.sqrt(Math.max(0, V[3 * j + 1][3 * j + 1])) * Math.max(1, chi) : 0, area: h * w * ((e * Math.PI) / 2 + (1 - e) * Math.sqrt(Math.PI / LN2) / 2) * (1 + rat) }; }) };
  };
  X.solve = function (A, b) { const n = b.length; for (let i = 0; i < n; i++) { let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; const p = A[i][i]; if (Math.abs(p) < 1e-300) continue; for (let r = i + 1; r < n; r++) { const f = A[r][i] / p; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } } const x = new Float64Array(n); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = Math.abs(A[i][i]) < 1e-300 ? 0 : s / A[i][i]; } return x; };
  X.inverse = function (A) { const n = A.length, o = Array.from({ length: n }, () => new Float64Array(n)); for (let k = 0; k < n; k++) { const e = new Float64Array(n); e[k] = 1; const c = X.solve(A.map((r) => Float64Array.from(r)), e); for (let i = 0; i < n; i++) o[i][k] = c[i]; } return o; };

  /* 某角度处的预期半高宽，用于确定平滑与拟合窗口 */
  X.widthAt = function (P) { const O = optics(P, 200), t = X.targets[P.target]; return (tt) => { const th = (clamp(tt, 5, 168) / 2) * RAD; return X.tch(O.fG, (2 * Math.tan(th) * t.dw + (0.9 * t.a1) / (P.D * 10 * Math.cos(th)) + 4 * (P.e / 100) * Math.tan(th)) / RAD)[0]; }; };
  /* 寻峰：平滑后的二阶导数定位，分组拟合；再从数据中扣除其他各组的拟合峰，放宽窗口重拟合，使宽峰的长尾不被并入背底 */
  X.peaks = function (x, y, { fw = () => 0.1, target = 'Cu', stripped = false, bg = null, min = 4.5, beta = true, tpl = null, deep = false } = {}) {
    if (typeof fw === 'number') { const v = fw; fw = () => v; }
    const st = x[1] - x[0], n = x.length, t = X.targets[target], k21 = t.a2 / t.a1, rat = stripped ? 0 : 0.5, fm = fw((x[0] + x[n - 1]) / 2), a2 = (v) => (2 * Math.asin(clamp(Math.sin((v / 2) * RAD) * k21, 0, 1))) / RAD; bg = bg || X.background(x, y, clamp(9 * fm, 2.2, 14)); let c = [];
    // 按角度分段，每段用各自的平滑宽度
    for (let a = 0, seg = Math.ceil(12 / st); a < n; a += seg) {
      const f = fw(x[Math.min(n - 1, a + (seg >> 1))]), m = Math.max(2, Math.round((0.42 * f) / st)), h = Math.max(1, Math.round((0.45 * f) / st)), e = 2 * h, lo = Math.max(0, a - m - e - 2), hi = Math.min(n, a + seg + m + e + 2), s = X.smooth(y.subarray(lo, hi), m), N = hi - lo, dd = new Float64Array(N), c0 = (3 * (3 * m * m + 3 * m - 1)) / ((2 * m - 1) * (2 * m + 1) * (2 * m + 3)); for (let i = h; i < N - h; i++) dd[i] = 2 * s[i] - s[i - h] - s[i + h];
      for (let i = Math.max(e, a - lo); i < Math.min(N - e, a + seg - lo); i++) { const v = dd[i]; if (v <= 0 || v < dd[i - 1] || v <= dd[i + 1]) continue; let mx = true; for (let k = 1; k <= h; k++) if (dd[i - k] > v || dd[i + k] > v) { mx = false; break; } if (!mx) continue; const g = i + lo, net = s[i] - bg[g], sg = Math.sqrt(Math.max(1, s[i]) * c0); if (net > min * sg && v > 5.4 * sg) c.push([x[g], net, f, g]); }
    }
    const top = c.reduce((a, q) => Math.max(a, q[1]), 0); c = c.filter((q) => q[1] > 0.0012 * top);
    if (deep) c = c.filter((q) => !c.some((p) => p[1] > q[1] && p[0] > q[0] && p[0] - q[0] < 0.35)); // 吸收很弱时光束穿透很深，峰的低角侧拖尾，不当作另一个峰
    if (!stripped) c = c.filter((q) => !c.some((p) => { if (p === q || p[1] < q[1]) return false; const e2 = a2(p[0]); return e2 - p[0] > 0.35 * q[2] && Math.abs(q[0] - e2) < Math.max(0.35 * q[2], 1.6 * st) && q[1] < 0.72 * p[1]; }));
    const G = []; for (const q of c) { const g = G[G.length - 1], l = g && g[g.length - 1]; if (l && g.length < 7 && q[0] - l[0] < 3.2 * q[2] + (stripped ? 0 : 0.7 * (a2(l[0]) - l[0]))) g.push(q); else G.push([q]); }
    // 含非晶时，用纯非晶试样的晕形与空白背底作模板；晕、背底与各峰的份量在同一次线性最小二乘中定出
    const base = new Float64Array(n); let hal = 0; const under = () => {
      const pk = G.flatMap((g) => g.F.peaks), N = pk.length + 2, B = [tpl[0], tpl[1], ...pk.map((p) => { const o = new Float64Array(n), h = p.h; M.fill(0); p.h = 1; draw({ peaks: [p] }, 1); p.h = h; o.set(M); return o; })], A = Array.from({ length: N }, () => new Float64Array(N)), b = new Float64Array(N);
      for (let i = 0; i < n; i++) { const w = 1 / Math.max(4, y[i]); for (let u = 0; u < N; u++) { const v = B[u][i] * w; if (!v) continue; b[u] += v * y[i]; for (let k = u; k < N; k++) A[u][k] += v * B[k][i]; } } for (let u = 0; u < N; u++) { for (let k = 0; k < u; k++) A[u][k] = A[k][u]; A[u][u] *= 1 + 1e-9; }
      const k = X.solve(A, b); hal = Math.max(0, k[0]); M.fill(0); pk.forEach((p, q) => { p.h = Math.max(1e-3, k[q + 2]); }); for (const g of G) draw(g.F, 1); for (let i = 0; i < n; i++) base[i] = hal * tpl[0][i] + k[1] * tpl[1][i];
    };
    const M = new Float64Array(n), draw = (F, sg) => { for (const p of F.peaks) { const W = Math.min(16, 40 * p.w); for (let u = 0; u < (rat ? 2 : 1); u++) { const xc = u ? a2(p.x) : p.x, H = (u ? rat : 1) * p.h * sg; for (let i = Math.max(0, Math.ceil((xc - W - x[0]) / st)), e = Math.min(n - 1, Math.floor((xc + W - x[0]) / st)); i <= e; i++) { const v = ((x[i] - xc) / p.w) ** 2; M[i] += H * (p.eta / (1 + 4 * v) + (v < 10 ? (1 - p.eta) * Math.exp(-4 * LN2 * v) : 0)); } } } };
    if (tpl) { for (const g of G) g.F = { peaks: g.map((q) => ({ x: q[0], h: q[1], w: q[2], eta: 0.85 })) }; under(); }
    for (let pass = tpl ? 1 : 0; pass < 3; pass++) { if (tpl && pass > 1) under(); for (const g of G) {
      if (g.F) draw(g.F, -1); const f = g[0][2], l = g[g.length - 1], ex = clamp((pass ? 9 : 3.5) * l[2], 6 * st, 12), i0 = Math.max(0, g[0][3] - Math.round(ex / st)), i1 = Math.min(n - 1, l[3] + Math.round((ex + a2(l[0]) - l[0]) / st)), d = new Float64Array(i1 - i0 + 1), xs = x.subarray(i0, i1 + 1); for (let i = i0; i <= i1; i++) d[i - i0] = y[i] - M[i] - base[i];
      const sd = g.F && g.F.peaks.every((p) => p.h > 0 && p.w > 0) ? g.F.peaks.map((p, j) => [clamp(p.x, g[j][0] - f, g[j][0] + f), p.h, p.w]) : g; sd.b0 = tpl && pass ? 0 : Math.min(bg[i0], bg[i1]); sd.cap = tpl ? 1.6 : 4; sd.wy = y.subarray(i0, i1 + 1); g.F = X.fit(xs, d, 0, d.length - 1, sd, rat, k21, pass ? 10 : 20); draw(g.F, 1);
    } }
    const out = []; for (const g of G) g.F.peaks.forEach((p, j) => { if (p.h > 0.25 * g[j][1] && p.sx < 0.4 * p.w && p.h > 4 * p.sh) out.push(Object.assign(p, { d: X.dOf(p.x, t.a1), chi: g.F.chi, grp: g.length })); });
    if (tpl) { const w = out.map((p) => p.h); under(); out.forEach((p, i) => { if (w[i]) p.area *= p.h / w[i]; }); }
    out.sort((a, b) => a.x - b.x); const mI = out.reduce((a, q) => Math.max(a, q.h), 1); for (const p of out) p.I = (100 * p.h) / mI;
    if (beta) for (const p of out) p.beta = out.some((q) => q.h > 5 * p.h && Math.abs(X.tth(q.d, t.b) - p.x) < 0.6 * p.w + 0.03);
    return { bg, peaks: out, model: M, halo: tpl ? hal * tpl[0].reduce((a, v) => a + v, 0) : null, base: tpl ? base : null };
  };
  /* 标定仪器宽化：以无宽化的假想标样在各角度上拟合，得到高斯与洛伦兹半高宽 */
  const instC = {};
  X.inst = function (P) {
    const k = [P.target, P.ds, P.det === 'psd' ? 0 : P.rs].join(); if (instC[k]) return instC[k]; const t = X.targets[P.target], O = optics(P, 200), pts = [];
    for (let tt = 16; tt <= 160; tt += 9) { const x = new Float64Array(401), y = new Float64Array(401); for (let i = 0; i < 401; i++) x[i] = tt - 1.6 + i * 0.01; const th = (tt / 2) * RAD, [f, e] = X.tch(O.fG, (2 * Math.tan(th) * t.dw) / RAD), t2 = X.tth(X.dOf(tt, t.a1), t.a2); add(x, y, tt, tt, 1000, f, e, O); if (t2 < 172) add(x, y, t2, t2, 500, f, e, O); const p = X.fit(x, y, 0, 400, Object.assign([[tt, 1000 / f, f]], { b0: 0 }), 0.5, t.a2 / t.a1).peaks[0]; pts.push([tt, ...X.untch(p.w, p.eta), p.w, p.x - tt]); }
    return (instC[k] = (tt) => { let i = 0; while (i < pts.length - 2 && pts[i + 1][0] < tt) i++; const a = pts[i], b = pts[i + 1], f = clamp((tt - a[0]) / (b[0] - a[0]), 0, 1); return [1, 2, 3, 4].map((j) => a[j] + (b[j] - a[j]) * f); });
  };

  /* 给实测峰配上计算指数 */
  X.assign = function (peaks, pat) { for (const p of peaks) { p.ref = null; if (p.beta) continue; let s = 0, best = null; for (const r of pat.refl) { const dx = Math.abs(r.x - p.x); if (dx < 0.55 * p.w + 0.05) { const v = r.I * Math.exp(-((dx / (0.4 * p.w + 0.03)) ** 2)); if (v > s) { s = v; best = r; } } } p.ref = best; p.also = best ? pat.refl.filter((r) => r !== best && Math.abs(r.x - p.x) < 0.5 * p.w && r.I > 0.12 * best.I) : []; } return peaks; };

  const line = (P) => { let sw = 0, sx = 0, sy = 0, xx = 0, xy = 0; for (const [x, y, w = 1] of P) { sw += w; sx += w * x; sy += w * y; xx += w * x * x; xy += w * x * y; } const D = sw * xx - sx * sx, k = D ? (sw * xy - sx * sy) / D : 0, b = (sy - k * sx) / sw; let r = 0; for (const [x, y, w = 1] of P) r += w * (y - b - k * x) ** 2; const s2 = P.length > 2 ? r / (P.length - 2) : 0; return { k, b, sk: Math.sqrt((s2 * sw) / D), sb: Math.sqrt((s2 * xx) / D) }; };
  X.line = line;
  /* 由总半高宽与已知的高斯分量反求洛伦兹分量（Olivero–Longbothum 公式的逆） */
  const lor = (f, G) => (f <= G ? 0 : (1.0692 * f - Math.sqrt(1.0692 ** 2 * f * f - 4 * 0.0692 * (f * f - G * G))) / (2 * 0.0692)); X.lor = lor;
  /* 晶粒与微应变：扣除仪器宽化后作 Williamson–Hall 图 */
  X.wh = function (peaks, P, id) {
    const I = X.inst(P), t = X.targets[P.target], pts = []; const top = peaks.reduce((a, p) => Math.max(a, p.ref && p.ref.id === id ? p.h : 0), 0);
    for (const p of peaks) { if (!p.ref || p.ref.id !== id || p.also.length || p.h < 0.025 * top || p.sw > 0.12 * p.w) continue; if (peaks.some((q) => q !== p && Math.abs(q.x - p.x) < 1.1 * p.w && q.h > 0.12 * p.h)) continue; const [fG, , wi] = I(p.x), th = (p.x / 2) * RAD, b = Math.max(0, lor(p.w, fG) - lor(wi, fG)) * RAD; pts.push({ p, th, w: p.w, wi: I(p.x)[2], b, X: 4 * Math.sin(th), Y: b * Math.cos(th), D: b > 1e-6 ? (0.9 * t.a1) / (b * Math.cos(th)) / 10 : Infinity, wt: 1 / Math.max(1e-10, ((p.sw * RAD * Math.cos(th)) ** 2 + (0.02 * b * Math.cos(th)) ** 2 + 1e-9)) }); }
    if (!pts.length) return null; const L = pts.length > 2 ? line(pts.map((q) => [q.X, q.Y, q.wt])) : { k: 0, b: pts.reduce((a, q) => a + q.Y, 0) / pts.length }; return { pts, fit: L, D: L.b > 2e-5 ? (0.9 * t.a1) / L.b / 10 : Infinity, e: Math.max(0, L.k) * 100 };
  };
  X.nr = (tth) => { const t = (tth / 2) * RAD; return 0.5 * (Math.cos(t) ** 2 / Math.sin(t) + Math.cos(t) ** 2 / t); };
  /* 立方晶系：点阵参数对外推函数作图 */
  X.lattice = function (peaks, P, id) {
    const c = X.phase(id), [a, b, cc, al, be, ga] = c.cell, t = X.targets[P.target], use = peaks.filter((p) => p.ref && p.ref.id === id && !p.also.length && p.sx < 0.02 && p.h > 0.004 * peaks.reduce((m, q) => Math.max(m, q.h), 0)); if (use.length < 2) return null;
    const cubic = a === b && b === cc && al === 90 && ga === 90, pts = use.map((p) => { const I = X.inst(P)(p.x), x = p.x - I[3], d = X.dOf(x, t.a1); return { p, x, d, N: X.nr(p.x), s: Math.max(0.0015, p.sx) }; });
    if (cubic) { const Q = pts.map((q) => { const y = q.d * Math.hypot(...q.p.ref.h), e = (y / Math.tan((q.x / 2) * RAD)) * (q.s / 2) * RAD; return Object.assign(q, { a: y, e }); }), L = line(Q.map((q) => [q.N, q.a, 1 / (q.e * q.e)])); return { cubic, pts: Q, fit: L, a: L.b, sa: L.sb }; }
    // 其他晶系：对 a、b、c、β 与试样高度作最小二乘
    const hex = ga === 120, tet = !hex && a === b, mono = be !== 90, par = hex || tet ? [a, cc, 0] : mono ? [a, b, cc, be, 0] : [a, b, cc, 0], cell = (q) => (hex ? [q[0], q[0], q[1], 90, 90, 120] : tet ? [q[0], q[0], q[1], 90, 90, 90] : mono ? [q[0], q[1], q[2], 90, q[3], 90] : [q[0], q[1], q[2], 90, 90, 90]), pred = (q) => { const G = metric(cell(q)); return use.map((p) => { const h = p.ref.h, g2 = h[0] ** 2 * G[0] + h[1] ** 2 * G[1] + h[2] ** 2 * G[2] + 2 * (h[0] * h[1] * G[3] + h[0] * h[2] * G[4] + h[1] * h[2] * G[5]), tt = X.tth(1 / Math.sqrt(g2), t.a1); return tt + (2 * q[q.length - 1] * Math.cos((tt / 2) * RAD)) / R / RAD; }); };
    if (use.length < par.length + 1) return null; let q = par.slice(), A, s2 = 0; for (let k = 0; k < 8; k++) { const f = pred(q), n = q.length, J = q.map((v, j) => { const e = j === n - 1 ? 0.01 : v * 1e-5, z = q.slice(); z[j] += e; return pred(z).map((u, i) => (u - f[i]) / e); }); A = q.map(() => new Float64Array(n)); const b2 = new Float64Array(n); s2 = 0; pts.forEach((p, i) => { const r = p.x - f[i], w = 1 / p.s ** 2; s2 += r * r * w; for (let a2 = 0; a2 < n; a2++) { b2[a2] += J[a2][i] * r * w; for (let c2 = 0; c2 < n; c2++) A[a2][c2] += J[a2][i] * J[c2][i] * w; } }); const d = X.solve(A.map((r) => Float64Array.from(r)), b2); q = q.map((v, j) => v + d[j]); }
    const V = X.inverse(A), sc = Math.sqrt(Math.max(1, s2 / Math.max(1, use.length - q.length))), f = pred(q); return { cubic: false, pts: pts.map((p, i) => Object.assign(p, { res: p.x - f[i] })), cell: cell(q), h: q[q.length - 1], err: cell(q).map((v, i) => { const j = hex || tet ? [0, 0, 1][i] : mono ? [0, 1, 2, -1, 3][i] : i < 3 ? i : -1; return j >= 0 && j !== undefined ? Math.sqrt(Math.abs(V[j][j])) * sc : 0; }) };
  };
  const metric = ([a, b, c, al, be, ga]) => { const ca = Math.cos(al * RAD), cb = Math.cos(be * RAD), cg = Math.cos(ga * RAD), w = 1 - ca * ca - cb * cb - cg * cg + 2 * ca * cb * cg, V2 = a * a * b * b * c * c * w; return [(b * b * c * c * (1 - ca * ca)) / V2, (a * a * c * c * (1 - cb * cb)) / V2, (a * a * b * b * (1 - cg * cg)) / V2, (a * b * c * c * (ca * cb - cg)) / V2, (a * b * b * c * (ca * cg - cb)) / V2, (a * a * b * c * (cb * cg - ca)) / V2]; };

  /* ---------- 物相检索与定量 ---------- */
  const cards = {};
  /* 由结构计算的标准卡片：d 与相对强度，另给参比强度 I/Ic */
  X.card = function (id, target = 'Cu') {
    const k = id + target; if (cards[k]) return cards[k]; const c = X.phase(id), t = X.targets[target], dm = t.a1 / 2 / Math.sin(70 * RAD), L = c.list(dm, t.i), q = []; for (const r of L) { const tt = X.tth(r.d, t.a1), I = r.m * r.F2 * X.lp(tt), last = q[q.length - 1]; if (last && Math.abs(last.d / r.d - 1) < 2e-4) { last.I += I; if (I > last.im) { last.h = r.h; last.im = I; } } else q.push({ d: r.d, I, im: I, h: r.h, tth: tt }); }
    const mx = q.reduce((a, r) => Math.max(a, r.I), 0), rel = mx / (c.V * c.V * c.rho); for (const r of q) r.I = (100 * r.I) / mx; return (cards[k] = { id, lines: q.filter((r) => r.I > 0.3), rel, name: c.name, formula: c.formula });
  };
  X.rir = (id, target = 'Cu') => X.card(id, target).rel / X.card('cor', target).rel;
  X.library = () => X.phaseIds;
  /* 检索：卡片强线是否都被观察到，观察到的峰有多少得到解释 */
  X.match = function (peaks, P, chosen = [], lib = X.library()) {
    const t = X.targets[P.target], tol = (tt) => 0.12 + 0.0009 * tt, use = peaks.filter((p) => !p.beta && p.I > 0.25), res = [];
    const near = (tt, p) => Math.abs(tt - p.x) < tol(tt) + 0.22 * p.w, left = use.map((p) => { let I = p.h; for (const id of chosen) { const c = X.card(id, P.target), s = scale(c); for (const l of c.lines) if (near(l.tth, p)) I -= (s * l.I) / 100; } return { ...p, h: Math.max(0, I), free: I > 0.35 * p.h }; });
    function scale(c) { let s = Infinity, k = 0; for (const l of c.lines) { if (l.I < 25 || l.tth < P.start + 0.3 || l.tth > P.end - 0.3) continue; const p = use.filter((q) => near(l.tth, q)).sort((a, b) => b.h - a.h)[0]; if (!p) continue; s = Math.min(s, (100 * p.h) / l.I); k++; } return k ? s : 0; }
    const free = left.filter((p) => p.free), tot = free.reduce((a, p) => a + Math.sqrt(p.h), 0) || 1;
    for (const id of lib) {
      if (chosen.includes(id)) continue; const c = X.card(id, P.target), L = c.lines.filter((l) => l.I >= 4 && l.tth > P.start + 0.2 && l.tth < P.end - 0.2).sort((a, b) => b.I - a.I).slice(0, 14); if (L.length < 2) continue; let a = 0, w = 0, dx = 0, nx = 0; const hit = new Set(), top = [...L].slice(0, 3); let miss = 0;
      for (const l of L) { const q = Math.sqrt(l.I), p = left.filter((z) => near(l.tth, z)).sort((u, v) => v.h - u.h)[0]; w += q; if (p && p.h > 0) { const e = Math.abs(p.x - l.tth) / (tol(l.tth) + 0.22 * p.w); a += q * (1 - 0.6 * e * e); hit.add(p); dx += e; nx++; } else if (top.includes(l)) miss++; }
      if (!hit.size) continue; // 相对强度是否相符
      const pr = L.map((l) => [l, left.filter((z) => near(l.tth, z)).sort((u, v) => v.h - u.h)[0]]).filter((z) => z[1]), lr = pr.map(([l, p]) => Math.log(Math.max(1e-3, p.h) / l.I)), mu = lr.reduce((u, v) => u + v, 0) / lr.length, sd = Math.sqrt(lr.reduce((u, v) => u + (v - mu) ** 2, 0) / lr.length), ex = free.filter((p) => hit.has(p) || c.lines.some((l) => near(l.tth, p))).reduce((u, p) => u + Math.sqrt(p.h), 0) / tot;
      const fom = (100 * (a / w) * (0.45 + 0.55 * ex) * Math.exp(-0.28 * sd)) / (1 + 0.9 * miss); res.push({ id, name: c.name, formula: c.formula, fom, cover: a / w, ex, n: hit.size, of: L.length });
    }
    return res.sort((a, b) => b.fom - a.fom).slice(0, 8);
  };
  /* K 值法：每相取一条不重叠的强线，I/(I/Ic) 归一 */
  X.quant = function (peaks, P, ids) {
    const o = []; for (const id of ids) { const c = X.card(id, P.target); let best = null; for (const l of c.lines) { if (l.I < 8 || l.tth < P.start + 0.3 || l.tth > P.end - 0.3) continue; const p = peaks.filter((q) => Math.abs(q.x - l.tth) < 0.18 + 0.3 * q.w).sort((a, b) => b.h - a.h)[0]; if (!p) continue; let ov = 0; for (const j of ids) if (j !== id) for (const m of X.card(j, P.target).lines) if (Math.abs(m.tth - l.tth) < 1.1 * p.w) ov += m.I; for (const m of c.lines) if (m !== l && Math.abs(m.tth - l.tth) < 1.1 * p.w && m.I > 3) ov += m.I * 0.4; const s = l.I / (1 + 0.4 * ov); if (!best || s > best.s) best = { s, l, p }; }
      if (best) o.push({ id, name: c.name, h: best.l.h, x: best.p.x, area: best.p.area, Irel: best.l.I, K: X.rir(id, P.target), v: (100 * best.p.area) / (best.l.I * X.rir(id, P.target)) }); }
    const s = o.reduce((a, q) => a + q.v, 0); for (const q of o) q.w = q.v / s; return o;
  };
  /* 结晶度：晶峰面积 /（晶峰面积 + 非晶晕面积） */
  X.crystallinity = function (x, A) { const c = A.peaks.reduce((s, p) => s + p.area, 0) / (x[1] - x[0]), a = A.halo || 0; return { c, a, x: c + a ? c / (c + a) : 0 }; };
  /* 一次完整的数据处理 */
  X.analyze = function (P, pat, y, stripped = false) { const S = X.sampleOf(P), A = X.peaks(pat.x, y, { fw: X.widthAt(P), target: P.target, stripped, beta: P.filter !== 'mono', tpl: S.a.length ? [pat.amo, pat.bg] : null, deep: pat.mu < 10 }); X.assign(A.peaks, pat); return A; };

  /* 残余应力：sin²ψ 法，逐个 ψ 扫描并拟合一条高角峰 */
  X.stress = function (P, seed = 1, peak = null) {
    const S = X.sampleOf(P), pat = X.pattern(P), t = X.targets[P.target], cand = pat.refl.filter((r) => r.x < P.end - 3), hi = peak || cand.filter((r) => r.I > 0.05 * Math.max(...cand.map((q) => q.I))).sort((a, b) => b.x - a.x)[0]; if (!hi) return null; const pts = [], k21 = t.a2 / t.a1, half = clamp(6 * hi.w, 2, 5);
    [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach((s2, i) => { const psi = Math.asin(Math.sqrt(s2)) / RAD, Q = { ...P, psi, step: 0.04 }, q = X.pattern(Q, [hi.x - half, Math.min(168, hi.x + half)]), y = X.count(q.y, Math.max(P.time, 1) * 6, seed * 31 + i), w0 = q.refl.length ? hi.w : 0.3, k = y.indexOf(Math.max(...y)); const f = X.fit(q.x, y, 0, q.x.length - 1, Object.assign([[q.x[k], y[k], w0]], { b0: Math.min(y[0], y[y.length - 1]) }), 0.5, k21).peaks[0]; pts.push({ psi, s2, x: f.x, sx: f.sx, d: X.dOf(f.x, t.a1) }); });
    const L = line(pts.map((p) => [p.s2, p.d])), d0 = pts[0].d, m = pts.reduce((a, p) => a + p.s2, 0) / pts.length, sd = (p) => ((p.sx / 2) * RAD * p.d) / Math.tan((p.x / 2) * RAD);
    const sk = Math.max(L.sk, Math.sqrt(pts.reduce((a, p) => a + ((p.s2 - m) * sd(p)) ** 2, 0)) / pts.reduce((a, p) => a + (p.s2 - m) ** 2, 0)); // 点太少，离散程度本身也不可靠，取它与计数误差传递结果中的大者
    return { h: hi.h, x0: hi.x, pts, fit: L, sigma: ((L.k / d0) * S.E * 1000) / (1 + S.nu), err: ((sk / d0) * S.E * 1000) / (1 + S.nu) };
  };
  /* 极图：轴对称织构下 hkl 极密度随 χ 的变化 */
  X.pole = function (id, h, ax, r, n = 46) { const c = X.phase(id), fam = c.family(h), o = []; for (let i = 0; i < n; i++) o.push(X.march(c, fam, ax, r, (i * 90) / (n - 1) || 1e-6)); return o; };

  X.scanTime = (P) => ((P.end - P.start) / P.step) * P.time;
  if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
