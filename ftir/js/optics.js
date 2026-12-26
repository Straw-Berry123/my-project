/* 光学常数与多层膜光学。约定：N = n + ik，时间因子 e^(-iωt)，波数 ν 单位 cm⁻¹，长度 µm。 */
FTIR.define(function (F) {
  const LN = Math.log, SQ = Math.sqrt;

  /* ---------- 实测表格解码 ---------- */
  const cache = {};
  function table(id) {
    if (cache[id]) return cache[id];
    const t = F.nkTables[id], e = F.nkEncoding, dec = {}; for (let i = 0; i < e.CH.length; i++) dec[e.CH[i]] = i;
    const Q = 91 * 91 - 1, x = new Float64Array(t.N), n = new Float64Array(t.N), k = new Float64Array(t.N), an = Math.asinh(e.NMAX / e.NS), lk = LN(e.K1 / e.K0);
    for (let i = 0; i < t.N; i++) { const c = (s) => (dec[s[2 * i]] * 91 + dec[s[2 * i + 1]]) / Q; x[i] = t.lo + i * t.step; n[i] = e.NS * Math.sinh(c(t.n) * an); const u = c(t.k); k[i] = u <= 0 ? 0 : e.K0 * Math.exp(u * lk); }
    return (cache[id] = { x, n, k, lo: x[0], hi: x[t.N - 1], sp: t.sp, cite: t.cite });
  }

  /* 椭偏反演在透明波段常留下虚假吸收：以滑动极小值作本底扣除。lo 以下沿用 lo 处的本底 */
  const clean = {};
  function cleaned(id, { lo, w, zero = [] }) {
    if (clean[id]) return clean[id]; const t = table(id), N = t.x.length, h = Math.round(w / (t.x[1] - t.x[0])), i0 = t.x.findIndex((v) => v >= lo), mn = new Float64Array(N), k = new Float64Array(N);
    for (let i = i0; i < N; i++) { let m = Infinity; for (let j = Math.max(i0, i - h); j <= Math.min(N - 1, i + h); j++) if (t.k[j] < m) m = t.k[j]; mn[i] = m; }
    for (let i = 0; i < N; i++) { const c = Math.max(i, i0); let s = 0, q = 0; for (let j = Math.max(i0, c - h); j <= Math.min(N - 1, c + h); j++) { s += mn[j]; q++; } k[i] = Math.max(0, t.k[i] - s / q); }
    for (const [a, b] of zero) for (let i = 0; i < N; i++) if (t.x[i] > a && t.x[i] < b) k[i] = 0;
    return (clean[id] = k);
  }

  /* 复数平方根，虚部非负 */
  function csqrt(a, b) { const m = Math.hypot(a, b), r = SQ(Math.max(0, (m + a) / 2)), i = SQ(Math.max(0, (m - a) / 2)); F.cr = b < 0 ? -r : r; F.ci = i; }
  F.csqrt = csqrt;

  /* ---------- 介电函数模型：在 er、ei 上叠加 ---------- */
  /* 谱带 [ν0, k 峰值, 半高宽, 洛伦兹占比=0.5]：Voigt 型，经 Faddeeva 函数自动满足 Kramers–Kronig 关系 */
  function addBands(nu, er, ei, bands, n0) {
    for (const [v0, kp, fw, p = 0.5] of bands) {
      if (!kp) continue;
      const fl = fw * p, fg = fw * SQ(Math.max(1e-4, (1 - 0.5346 * p) ** 2 - 0.2166 * p * p)), s = fg / (2 * SQ(LN(2))), y = fl / 2 / s, A = (2 * n0 * kp) / F.faddeeva(0, y);
      for (let i = 0; i < nu.length; i++) { F.faddeeva((nu[i] - v0) / s, y); const a = F.wr, b = F.wi; F.faddeeva((nu[i] + v0) / s, y); er[i] += -A * (b - F.wi); ei[i] += A * (a - F.wr); }
    }
  }
  function model(m, nu) {
    const N = nu.length, er = new Float64Array(N), ei = new Float64Array(N);
    if (m.table) { const t = table(m.table), n = F.resample(t.x, t.n, nu), k = F.resample(t.x, m.floor ? cleaned(m.table, m.floor) : t.k, nu); for (let i = 0; i < N; i++) { er[i] = n[i] * n[i] - k[i] * k[i]; ei[i] = 2 * n[i] * k[i]; } }
    else if (m.xy) { const n = F.resample(m.xy.x, m.xy.n, nu), k = F.resample(m.xy.x, m.xy.k, nu); for (let i = 0; i < N; i++) { er[i] = n[i] * n[i] - k[i] * k[i]; ei[i] = 2 * n[i] * k[i]; } }
    else er.fill(m.eps);
    if (m.fpsq) for (let i = 0; i < N; i++) { // 四参数半量子模型（TO、γTO、LO、γLO）
      let a = m.eps, b = 0; const w = nu[i];
      for (const [to, gt, lo, gl] of m.fpsq) { const nr = lo * lo - w * w, ni = -gl * w, dr = to * to - w * w, di = -gt * w, d = dr * dr + di * di, qr = (nr * dr + ni * di) / d, qi = (ni * dr - nr * di) / d, t = a * qr - b * qi; b = a * qi + b * qr; a = t; }
      er[i] += a - m.eps; ei[i] += b;
    }
    if (m.lorentz) for (const [to, om, g] of m.lorentz) for (let i = 0; i < N; i++) { const w = nu[i], dr = to * to - w * w, di = -g * w, d = dr * dr + di * di; er[i] += (om * om * dr) / d; ei[i] -= (om * om * di) / d; }
    if (m.drude) for (let i = 0; i < N; i++) { const w = Math.max(nu[i], 1), [wp, wt] = m.drude, d = w * w + wt * wt; er[i] -= (wp * wp) / d; ei[i] += (wp * wp * wt) / (w * d); }
    if (m.bands) addBands(nu, er, ei, m.bands, SQ(m.eps || 2.2));
    const n = new Float64Array(N), k = new Float64Array(N);
    for (let i = 0; i < N; i++) { csqrt(er[i], Math.max(ei[i], 0)); n[i] = Math.max(F.cr, 1e-4); k[i] = F.ci; }
    return { n, k };
  }
  /* 材料 → 各光轴的 n、k 与取向权重（单轴晶体按 2/3、1/3 平均） */
  F.nk = function (mat, nu) {
    const o = mat.optics;
    if (o.o) return [Object.assign({ w: 2 / 3 }, model(o.o, nu)), Object.assign({ w: 1 / 3 }, model(o.e, nu))];
    return [Object.assign({ w: 1 }, model(o, nu))];
  };
  F.dataRange = function (mat) { const o = mat.optics.o || mat.optics; if (o.table) { const t = table(o.table); return [o.bandLo || t.lo, t.hi]; } if (o.xy) return [o.xy.x[0], o.xy.x[o.xy.x.length - 1]]; return [350, 4000]; };
  F.tableInfo = (id) => table(id);

  /* ---------- 窗片、晶体与金属 ---------- */
  const sell = (a, T) => (v) => { const l2 = (1e4 / v) ** 2; let s = 1 + a; for (const [b, c] of T) s += (b * l2) / (l2 - c); return SQ(Math.max(s, 1)); };
  const sq = (x) => x * x, edge = (A, s) => (v) => A * Math.exp(-v * s);
  /* n(ν) 用 Sellmeier 公式，alpha(ν) 为多声子吸收边（cm⁻¹） */
  F.windows = {
    kbr: { name: 'KBr', n: sell(0.39408, [[0.79221, sq(0.146)], [0.01981, sq(0.173)], [0.15587, sq(0.187)], [0.17673, sq(60.61)], [2.06217, sq(87.72)]]), alpha: edge(6077, 0.0234), cut: 385 },
    nacl: { name: 'NaCl', n: sell(0.00055, [[0.198, sq(0.05)], [0.48398, sq(0.1)], [0.38696, sq(0.128)], [0.25998, sq(0.158)], [0.08796, sq(40.5)], [3.17064, sq(60.98)], [0.30038, sq(120.34)]]), alpha: edge(24273, 1 / 56), cut: 590 },
    caf2: { name: 'CaF₂', n: sell(0.33973, [[0.69913, sq(0.09374)], [0.11994, sq(21.18)], [4.35181, sq(38.46)]]), alpha: edge(105680, 0.01087), cut: 1050 },
    baf2: { name: 'BaF₂', n: sell(0.33973, [[0.8107, sq(0.10065)], [0.19652, sq(29.87)], [4.52469, sq(53.82)]]), alpha: edge(49641, 0.0139), cut: 780 },
    znse: { name: 'ZnSe', n: sell(0, [[4.45813734, sq(0.200859853)], [0.467216334, sq(0.391371166)], [2.8956629, sq(47.1362108)]]), alpha: edge(1.63e6, 0.03), cut: 520 },
    ge: { name: 'Ge', n: sell(0, [[0.4886331, 1.393959], [14.5142535, 0.1626427], [0.0091224, 752.19]]), alpha: (v) => 0.02 + 9 * Math.exp(-sq((v - 345) / 60)) + 1.9 * Math.exp(-sq((v - 520) / 45)) + 0.8 * Math.exp(-sq((v - 600) / 35)) + 0.28 * Math.exp(-sq((v - 750) / 80)), cut: 600 },
    diamond: { name: '金刚石', n: sell(0, [[0.3306, sq(0.175)], [4.3356, sq(0.106)]]), alpha: (v) => 4 * Math.PI * v * F.at(table('diamond').x, table('diamond').k, v), cut: 380 },
    si: { name: 'Si', n: (v) => F.at(table('si').x, table('si').n, v), alpha: (v) => 4 * Math.PI * v * F.at(table('si').x, table('si').k, v) + 1.1 / (1 + sq((v - 1107) / 16)), cut: 380 },
    glass: { name: '载玻片', table: 'sodalime', cut: 2200 },
  };
  /* Drude 参数 [等离子波数, 弛豫波数]，Ordal 等 1985、1987 */
  F.metals = { au: { name: '金', drude: [72500, 216] }, al: { name: '铝', drude: [119000, 660] }, cu: { name: '铜', drude: [59600, 73] }, ag: { name: '银', drude: [72700, 145] }, pt: { name: '铂', drude: [41500, 558] } };
  F.metalNK = (id, nu) => model({ eps: 1, drude: F.metals[id].drude }, nu);
  F.windowNK = function (id, nu) {
    const w = F.windows[id], N = nu.length, n = new Float64Array(N), k = new Float64Array(N);
    if (w.table) return model({ table: w.table }, nu);
    for (let i = 0; i < N; i++) { const v = Math.max(nu[i], 150); n[i] = w.n(v); k[i] = w.alpha(v) / (4 * Math.PI * v); }
    return { n, k };
  };

  /* ---------- 相干多层膜：由底向上递推 Airy 公式，厚吸收层也不会溢出 ----------
   * lay: [{er,ei, zr,zi(单轴 z 分量,可省), d(µm)}]，首层为入射介质，末层半无限。
   * 返回写入 F.S = {R, T, rr, ri}；T 已含出射角与折射率因子。 */
  const q = [], S = (F.S = { R: 0, T: 0, rr: 0, ri: 0 });
  F.stack = function (lay, nu, sin2, pol) { // sin2 = (n0 sinθ)²
    const L = lay.length;
    for (let j = 0; j < L; j++) {
      const a = lay[j]; let xr = a.er - sin2, xi = a.ei;
      if (pol && a.zr !== undefined) { const d = a.zr * a.zr + a.zi * a.zi, ur = 1 - (sin2 * a.zr) / d, ui = (sin2 * a.zi) / d; xr = a.er * ur - a.ei * ui; xi = a.er * ui + a.ei * ur; }
      csqrt(xr, xi); const o = q[j] || (q[j] = { r: 0, i: 0, ar: 0, ai: 0 }); o.r = F.cr; o.i = F.ci; if (o.r < 0) { o.r = -o.r; o.i = -o.i; }
      if (pol) { const d = a.er * a.er + a.ei * a.ei; o.ar = (o.r * a.er + o.i * a.ei) / d; o.ai = (o.i * a.er - o.r * a.ei) / d; } else { o.ar = o.r; o.ai = o.i; } // 导纳：p 偏振 q/ε（磁场），s 偏振 q
    }
    let rr = 0, ri = 0, tr = 1, ti = 0;
    for (let j = L - 2; j >= 0; j--) {
      const a = q[j], b = q[j + 1], sr = a.ar + b.ar, si = a.ai + b.ai, sd = sr * sr + si * si, dr = a.ar - b.ar, di = a.ai - b.ai;
      const fr = (dr * sr + di * si) / sd, fi = (di * sr - dr * si) / sd, gr = 1 + fr, gi = fi; // 界面 r、t
      let er = 0, ei = 0, pr = 1, pi = 0;
      if (j < L - 2) { const ph = 2 * Math.PI * nu * 1e-4 * lay[j + 1].d, e = Math.exp(-ph * b.i), c = Math.cos(ph * b.r), s = Math.sin(ph * b.r); pr = e * c; pi = e * s; const e2r = pr * pr - pi * pi, e2i = 2 * pr * pi; er = rr * e2r - ri * e2i; ei = rr * e2i + ri * e2r; }
      const nr = fr + er, ni = fi + ei, kr = 1 + fr * er - fi * ei, ki = fr * ei + fi * er, kd = kr * kr + ki * ki;
      const xr = gr * pr - gi * pi, xi = gr * pi + gi * pr, yr = xr * tr - xi * ti, yi = xr * ti + xi * tr;
      tr = (yr * kr + yi * ki) / kd; ti = (yi * kr - yr * ki) / kd; rr = (nr * kr + ni * ki) / kd; ri = (ni * kr - nr * ki) / kd;
    }
    S.rr = rr; S.ri = ri; S.R = rr * rr + ri * ri; S.T = (tr * tr + ti * ti) * Math.max(q[L - 1].ar, 0) / q[0].ar; return S;
  };

  /* 膜系内的电场分布（供微观视图）：返回各层上、下行波振幅 */
  F.fields = function (lay, nu, sin2, pol) {
    F.stack(lay, nu, sin2, pol); const L = lay.length, k0 = 2 * Math.PI * nu * 1e-4, C = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], D = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
    const Y = [], K = []; for (let j = 0; j < L; j++) { Y.push([q[j].ar, q[j].ai]); K.push([q[j].r * k0, q[j].i * k0]); }
    const out = [{ kz: K[0], f: [1, 0], b: [S.rr, S.ri], er: lay[0].er, ei: lay[0].ei, z0: 0 }]; let z = 0;
    for (let j = 1; j < L; j++) { // 界面 j-1|j 处场及导数连续
      const p = out[j - 1], d = j - 1 > 0 ? lay[j - 1].d : 0, ph = (s) => { const e = Math.exp(-s * K[j - 1][1] * d), a = s * K[j - 1][0] * d; return [e * Math.cos(a), e * Math.sin(a)]; };
      const f = C(p.f, ph(1)), b = C(p.b, ph(-1)), u = [f[0] + b[0], f[1] + b[1]], v = C([f[0] - b[0], f[1] - b[1]], D(Y[j - 1], Y[j])); z += d;
      out.push({ kz: K[j], f: [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], b: j === L - 1 ? [0, 0] : [(u[0] - v[0]) / 2, (u[1] - v[1]) / 2], er: lay[j].er, ei: lay[j].ei, zr: lay[j].zr, zi: lay[j].zi, z0: z });
    }
    return { layers: out, kx: k0 * SQ(sin2), pol };
  };

  /* Bruggeman 有效介质：体积分数 f 的颗粒与介质 b */
  F.bruggeman = function (ar, ai, br, bi, f) {
    const g = 1 - f, xr = (3 * f - 1) * ar + (3 * g - 1) * br, xi = (3 * f - 1) * ai + (3 * g - 1) * bi, dr = xr * xr - xi * xi + 8 * (ar * br - ai * bi), di = 2 * xr * xi + 8 * (ar * bi + ai * br);
    csqrt(dr, di); let sr = F.cr, si = F.ci; if (xi + si < -1e-12 || (Math.abs(xi + si) < 1e-12 && xr + sr < 0)) { sr = -sr; si = -si; }
    F.er = (xr + sr) / 4; F.ei = Math.max((xi + si) / 4, 0);
  };
});
