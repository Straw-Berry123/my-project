/* 样品与附件：把材料的光学常数变成样品光路与参比光路的透过（反射）因子。 */
FTIR.define(function (F) {
  const RAD = Math.PI / 180, clamp = F.clamp, AIR = { er: 1, ei: 0 };
  /* 波数网格：主区间步长随薄膜干涉条纹间距收窄 */
  function grid(step) { const g = []; for (let v = 20; v < 380; v += 20) g.push(v); for (let v = 380; v < 4200; v += step) g.push(v); for (let v = 4200; v <= 7900; v += 20) g.push(v); return Float64Array.from(g); }
  const coarse = () => { const g = []; for (let v = 20; v < 380; v += 40) g.push(v); for (let v = 380; v < 2000; v += 2) g.push(v); for (let v = 2000; v < 4200; v += 5) g.push(v); for (let v = 4200; v <= 7900; v += 100) g.push(v); return Float64Array.from(g); };
  const eps = (nk) => { const N = nk.n.length, er = new Float64Array(N), ei = new Float64Array(N); for (let i = 0; i < N; i++) { er[i] = nk.n[i] ** 2 - nk.k[i] ** 2; ei[i] = 2 * nk.n[i] * nk.k[i]; } return { er, ei }; };
  const gapOf = (hard, P) => (hard > 0 ? [0.25, 0.9, 2.4][hard - 1] * Math.exp(-P / [14, 22, 34][hard - 1]) : 0);

  /* 组分：主材料加可选的第二组分（质量分数） */
  function phases(p) { const a = [{ m: p.mat, w: 1 }]; if (p.mix && p.mix.wt > 0) { a[0].w = 1 - p.mix.wt; a.push({ m: p.mix.mat, w: p.mix.wt }); } let V = 0; for (const x of a) V += x.w / x.m.rho; for (const x of a) x.v = x.w / x.m.rho / V; return a; }
  const density = (ph) => 1 / ph.reduce((s, x) => s + x.w / x.m.rho, 0);
  /* 致密样品的等效介电函数：多晶取平均，复合物用 Bruggeman */
  function dense(p, nu) {
    const one = (m) => { const ax = F.nk(m, nu), N = nu.length, er = new Float64Array(N), ei = new Float64Array(N); for (const a of ax) { const e = eps(a); for (let i = 0; i < N; i++) { er[i] += a.w * e.er[i]; ei[i] += a.w * e.ei[i]; } } return { er, ei }; };
    const ph = phases(p), a = one(ph[0].m); if (ph.length === 1) return a; const b = one(ph[1].m);
    for (let i = 0; i < nu.length; i++) { F.bruggeman(b.er[i], b.ei[i], a.er[i], a.ei[i], ph[1].v); a.er[i] = F.er; a.ei[i] = F.ei; } return a;
  }
  F.dense = dense;
  const pols = (pol) => (pol === 's' ? [[0, 1]] : pol === 'p' ? [[1, 1]] : [[0, 0.5], [1, 0.5]]);
  const cone = (deg, half, n) => (half ? F.gauss[n].map(([x, w]) => [Math.abs(deg + half * x), w / 2]) : [[deg, 1]]);

  /* 相干膜堆置于厚基底（非相干）上的透过率 */
  function onSubstrate(film, ns, ks, nu, dmm, sin2, pol) { // film: [{er,ei,d}] 空气侧在前
    const sub = { er: ns * ns - ks * ks, ei: 2 * ns * ks }, a = F.stack([AIR, ...film, sub], nu, sin2, pol), Rf = a.R, Tf = a.T, ns2 = { er: ns * ns, ei: 0 };
    const b = F.stack([ns2, ...film.slice().reverse(), AIR], nu, sin2, pol), Rb = b.R, Tb = b.T, c = F.stack([ns2, AIR], nu, sin2, pol), R2 = c.R, T2 = c.T;
    const at = Math.exp((-4 * Math.PI * ks * nu * dmm * 0.1) / Math.sqrt(Math.max(0.05, 1 - sin2 / (ns * ns)))), den = 1 - Rb * R2 * at * at;
    F.Tsub = (Tf * at * T2) / den; F.Rsub = Rf + (Tf * Tb * at * at * R2) / den; return F.Tsub;
  }

  const M = (F.modes = {});
  /* ---------- 透射：自支撑膜、基底上的膜、液体池 ---------- */
  M.trans = function (p) {
    const liquid = p.mat.phase === 'liquid', w = liquid ? p.window : p.sub, d = p.d, nRough = 1.6, step = clamp(1e4 / (2 * nRough * d) / 14, 0.12, 1), nu = grid(step), N = nu.length, s = new Float64Array(N), r = new Float64Array(N).fill(1), e = dense(p, nu);
    const W = w && w !== 'none' ? F.windowNK(w, nu) : null, th = liquid ? 0 : p.theta, dv = liquid ? 0.01 : 0.006, PO = pols(p.pol), AN = cone(th, 7, 2), DV = F.gauss[3].map(([x, k]) => [1 + dv * x * 1.3, k / 2]);
    for (const [pol, wp] of PO) for (const [ang, wa] of AN) { const s2 = Math.sin(ang * RAD) ** 2;
      for (let i = 0; i < N; i++) { const f = { er: e.er[i], ei: e.ei[i], d: 0 }; let t = 0;
        if (liquid) { const win = { er: W.n[i] ** 2, ei: 0 }, si = F.stack([AIR, win], nu[i], s2, pol).T, bulk = Math.exp(-4 * Math.PI * W.k[i] * nu[i] * 0.4 * 2); for (const [q, k] of DV) { f.d = d * q; t += k * F.stack([win, f, win], nu[i], s2, pol).T; } t *= si * si * bulk; if (!pol && ang === AN[0][0]) r[i] = p.ref === 'air' ? 1 : si * si * bulk; }
        else if (W) for (const [q, k] of DV) { f.d = d * q; t += k * onSubstrate([f], W.n[i], W.k[i], nu[i], 0.5, s2, pol); }
        else for (const [q, k] of DV) { f.d = d * q; t += k * F.stack([AIR, f, AIR], nu[i], s2, pol).T; }
        s[i] += wp * wa * t; } }
    if (!liquid && W && p.ref !== 'air') { r.fill(0); for (const [pol, wp] of PO) for (const [ang, wa] of AN) { const s2 = Math.sin(ang * RAD) ** 2; for (let i = 0; i < N; i++) r[i] += wp * wa * onSubstrate([], W.n[i], W.k[i], nu[i], 0.5, s2, pol); } }
    return { nu, s, r, kind: 'T' };
  };

  /* ---------- KBr 压片：颗粒在 KBr 中的吸收与散射（空心球 Mie），部分前向散射光仍被收集 ---------- */
  const HG = (g, th) => { if (Math.abs(g) < 1e-3) return (1 - Math.cos(th)) / 2; return ((1 - g * g) / (2 * g)) * (1 / (1 - g) - 1 / Math.sqrt(1 + g * g - 2 * g * Math.cos(th))); };
  F.crossSections = function (ph, nu, nm, d50) { // 各组分、各光轴加权的单位颗粒体积截面
    const N = nu.length, a = new Float64Array(N), s = new Float64Array(N), g = new Float64Array(N);
    for (const x of ph) for (const ax of F.nk(x.m, nu)) { const q = F.powder(ax, nm, nu, d50, 1.7, !!x.m.phonon); for (let i = 0; i < N; i++) { const w = x.v * ax.w; a[i] += w * q.abs[i]; s[i] += w * q.sca[i]; g[i] += w * q.sca[i] * q.g[i]; } }
    for (let i = 0; i < N; i++) g[i] = s[i] > 0 ? g[i] / s[i] : 0; return { abs: a, sca: s, g };
  };
  /* 混合不均：局部面密度服从 Γ 分布，相对标准差 0.35，强峰因此提前变平 */
  const CV2 = 0.35 ** 2, uneven = (t) => Math.pow(1 + t * CV2, -1 / CV2);
  M.kbr = function (p) {
    const nu = coarse(), N = nu.length, K = F.windowNK('kbr', nu), ph = phases(p), x = F.crossSections(ph, nu, K.n, p.size), s = new Float64Array(N), r = new Float64Array(N), area = 1.327, tot = 0.2, ms = p.mg / 1000, v = ms / density(ph) / area, L = (tot - ms) / 2.75 / area; // cm
    const w = F.nk({ optics: { table: 'h2o' } }, nu)[0], dw = p.dry ? 3e-6 : 2.2e-5;
    for (let i = 0; i < N; i++) {
      const R = ((K.n[i] - 1) / (K.n[i] + 1)) ** 2, base = (1 - R) / (1 + R) * Math.exp(-4 * Math.PI * K.k[i] * nu[i] * L), wat = Math.exp(-4 * Math.PI * w.k[i] * nu[i] * dw), loss = Math.exp(-0.11 * (nu[i] / 4000) ** 1.6);
      s[i] = base * wat * loss * uneven(v * (x.abs[i] + x.sca[i] * (1 - HG(x.g[i], 11 * RAD)))); r[i] = p.ref === 'air' ? 1 : base * Math.exp(-4 * Math.PI * w.k[i] * nu[i] * 3e-6) * Math.exp(-0.07 * (nu[i] / 4000) ** 1.6);
    }
    return { nu, s, r, kind: 'T', mc: { ma: x.abs.map((q) => (q * v) / L), ms: x.sca.map((q) => (q * v) / L), g: x.g, L } };
  };

  /* ---------- 漫反射：两流近似，参比为纯 KBr 粉末 ---------- */
  M.drifts = function (p) {
    const nu = coarse(), N = nu.length, one = new Float64Array(N).fill(1), K = F.windowNK('kbr', nu), ph = phases(p), x = F.crossSections(ph, nu, one, p.size), kb = F.powder(K, one, nu, 25, 1.7, false), rs = density(ph), wt = clamp(p.wt / 100, 0, 1), vs = wt / rs / (wt / rs + (1 - wt) / 2.75), pack = 0.55, w = F.nk({ optics: { table: 'h2o' } }, nu)[0], vw = p.dry ? 2e-6 : 4e-5;
    const s = new Float64Array(N), r = new Float64Array(N), ma = new Float64Array(N), msr = new Float64Array(N), g = new Float64Array(N), ms = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const wa = 4 * Math.PI * w.k[i] * nu[i] * vw, a = pack * (vs * x.abs[i] + (1 - vs) * kb.abs[i]) + wa, sc = pack * (vs * x.sca[i] * (1 - x.g[i]) + (1 - vs) * kb.sca[i] * (1 - kb.g[i])), a0 = pack * kb.abs[i] + 2e-6 * 4 * Math.PI * w.k[i] * nu[i], s0 = pack * kb.sca[i] * (1 - kb.g[i]);
      const rinf = (A, S) => { const q = (8 * A) / (3 * Math.max(S, 1e-9)); return 1 + q - Math.sqrt(q * q + 2 * q); }; // K/S = 8μa/3μs'
      s[i] = rinf(a, sc); r[i] = rinf(a0, s0); ma[i] = a; msr[i] = sc; ms[i] = pack * (vs * x.sca[i] + (1 - vs) * kb.sca[i]); g[i] = ms[i] > 0 ? 1 - sc / ms[i] : 0;
    }
    return { nu, s, r, kind: 'R', mc: { ma, ms, g, L: 0 } };
  };

  /* ---------- 衰减全反射 ---------- */
  F.atrCrystals = { diamond: { name: '金刚石', path: 1.6, half: 6 }, znse: { name: 'ZnSe', path: 6, half: 4 }, ge: { name: 'Ge', path: 4, half: 5 }, si: { name: 'Si', path: 1.2, half: 5 } };
  F.atrStack = function (p, e, i, nu, g) { // 晶体之上的膜层，g 为空气隙 µm
    const L = []; if (g > 1e-4) L.push({ er: 1, ei: 0, d: g });
    if (p.form === 'film') { L.push({ er: e.er[i], ei: e.ei[i], d: p.d }); const W = p.subNK; L.push(W ? { er: W.n[i] ** 2 - W.k[i] ** 2, ei: 2 * W.n[i] * W.k[i] } : AIR); } else L.push({ er: e.er[i], ei: e.ei[i] });
    return L;
  };
  F.atrSample = function (p, nu) { // 粉末按压实程度与空气做有效介质；紧贴晶面的一层堆积比内部疏松
    const e = dense(p, nu); if (p.form !== 'powder') return e; const h = clamp((p.mat.hard || 1) - 1, 0, 2), f = [0.2, 0.14, 0.09][h] + [0.38, 0.2, 0.09][h] * (1 - Math.exp(-p.press / 25)); // 软颗粒压得实，硬颗粒压不实
    for (let i = 0; i < nu.length; i++) { F.packed(e.er[i], e.ei[i], f, !!p.mat.phonon); e.er[i] = F.er; e.ei[i] = F.ei; } return e;
  };
  F.atrGap = (p) => (p.mat.phase === 'liquid' ? 0 : p.form === 'powder' ? 0.03 + 0.12 * Math.min(p.size || 3, 6) * Math.exp(-p.press / 24) : gapOf(p.mat.hard || 1, p.press));
  M.atr = function (p) {
    const C = F.atrCrystals[p.crystal], thin = p.form === 'film' && p.d > 3, step = thin ? clamp(1e4 / (3.2 * p.d) / 12, 0.2, 1) : 1, nu = grid(step), N = nu.length, K = F.windowNK(p.crystal, nu), e = F.atrSample(p, nu), s = new Float64Array(N), r = new Float64Array(N), gp = F.atrGap(p), GP = gp > 0.002 ? [[0.3, 0.5], [1, 0.33], [2.4, 0.17]] : [[0, 1]];
    p.subNK = p.form === 'film' && p.sub !== 'none' ? F.windowNK(p.sub, nu) : null; const AN = cone(p.theta, C.half * (p.bounce > 1 ? 0.5 : 1), 3);
    for (const [pol, wp] of pols(p.pol)) for (const [ang, wa] of AN) for (let i = 0; i < N; i++) {
      const n = K.n[i], s2 = (n * Math.sin(ang * RAD)) ** 2, c = { er: n * n, ei: 0 }; let R = 0; for (const [q, k] of GP) R += k * F.stack([c, ...F.atrStack(p, e, i, nu[i], gp * q)], nu[i], s2, pol).R;
      s[i] += wp * wa * Math.pow(R, p.bounce);
    }
    for (let i = 0; i < N; i++) { const t = Math.exp(-4 * Math.PI * K.k[i] * nu[i] * C.path * 0.1 * Math.max(1, p.bounce * 0.5)), f = 4 * K.n[i] / (K.n[i] + 1) ** 2, th = t * f * f * 0.55; s[i] *= th; r[i] = th; }
    return { nu, s, r, kind: 'ATR' };
  };
  F.dp = (n1, th, n2, v) => { const q = (n1 * Math.sin(th * RAD)) ** 2 - n2 * n2; return q > 0 ? 1e4 / v / (2 * Math.PI * Math.sqrt(q)) : Infinity; };

  /* ---------- 镜面与掠角反射（金属基底上的薄膜，或块体表面） ---------- */
  M.ras = function (p) {
    const bulk = p.metal === 'none', step = !bulk && p.d > 3 ? clamp(1e4 / (3.2 * p.d) / 12, 0.2, 1) : 1, nu = grid(step), N = nu.length, e = dense(p, nu), m = bulk ? null : F.metalNK(p.metal, nu), au = F.metalNK('au', nu), s = new Float64Array(N), r = new Float64Array(N);
    const uni = !bulk && p.mat.uniaxial ? F.nk({ optics: p.mat.uniaxial }, nu)[0] : null, uz = uni && eps(uni);
    for (const [pol, wp] of pols(p.pol)) for (const [ang, wa] of cone(p.theta, Math.min(2.5, 89 - p.theta), 3)) { const s2 = Math.sin(ang * RAD) ** 2; for (let i = 0; i < N; i++) {
      const f = { er: e.er[i], ei: e.ei[i], d: p.d }; if (uz) { f.zr = uz.er[i]; f.zi = uz.ei[i]; } const q = bulk ? au : m, sub = { er: q.n[i] ** 2 - q.k[i] ** 2, ei: 2 * q.n[i] * q.k[i] };
      s[i] += wp * wa * (bulk ? F.stack([AIR, f], nu[i], s2, pol).R : F.stack([AIR, f, sub], nu[i], s2, pol).R); r[i] += wp * wa * F.stack([AIR, sub], nu[i], s2, pol).R; } }
    return { nu, s, r, kind: 'R' };
  };

  /* ---------- 气体池 ---------- */
  M.gas = function (p) {
    const { NF, DV } = F.bench, a = F.gasAlpha(p.mat.gas, DV, NF, { P: p.ptot, x: clamp(p.pp / 1000 / p.ptot, 0, 1), T: 296 }), s = new Float64Array(NF), r = new Float64Array(NF).fill(0.85); for (let i = 0; i < NF; i++) s[i] = 0.85 * Math.exp(-a[i] * p.L); return { fine: true, s, r, kind: 'T' };
  };

  // 附件的光通效率：漫反射只收集到一小部分散射光，掠角附件照明面积小，偏振片去掉一半光
  const EFF = { trans: 1, kbr: 0.9, atr: 1, drifts: 0.12, ras: 0.45, gas: 1 };
  F.simulate = function (p) { const o = M[p.mode](p), k = EFF[p.mode] * ((p.mode === 'trans' && p.mat.phase !== 'liquid') || p.mode === 'atr' || p.mode === 'ras' ? (p.pol && p.pol !== 'u' ? 0.42 : 1) : 1); if (k !== 1) for (let i = 0; i < o.s.length; i++) { o.s[i] *= k; o.r[i] *= k; } return o; };
  /* 校正到吸光度（或反射吸光度） */
  F.idealAbs = (o) => { const n = o.s.length, a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = -Math.log10(Math.max(o.s[i], 1e-12) / Math.max(o.r[i], 1e-12)); return a; };
});
