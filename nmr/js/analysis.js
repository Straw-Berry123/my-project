/* 数据处理页用到的各项分析：组分比例、DEPT 判定碳类型、线形指标、不同场强下的多重峰、变温线形、未知样候选结构的比对。
 * 不涉及界面，可在 Node 中直接调用。 */
(function (g) {
  const N = g.NMR, { PI, sin, cos, exp, sqrt, abs, max, min, round, floor } = Math, { clamp } = N, SERV = /^(sol|water|tms)$/;

  /* 由谱线直接画出洛伦兹线形。L 为 [{ f, a, r, im }]，w 为另加的半高宽 Hz */
  N.trace = function (L, f0, f1, n, w = 0) { const y = new Float64Array(n), d = (f1 - f0) / (n - 1); for (const q of L) { const h = (q.r / PI + w) / 2; for (let i = 0; i < n; i++) { const u = f0 + d * i - q.f, m = 1 / (u * u + h * h); y[i] += (q.a * h + (q.im || 0) * u) * m / PI; } } return y; };

  /* 混合物：只用完全属于某一组分的积分段，算出各组分的摩尔分数与质量分数 */
  N.moles = function (lab) {
    const { P, A } = lab, S = N.samples[P.sample]; if (S.c.length < 2 || P.nuc !== 'H' || !A || !A.R.length) return null; const st = N.sites(P).H, o = S.c.map(([id]) => ({ c: N.compound(id), I: 0, n: 0, r: [] })); for (const r of A.R) { if (r.kind || r.mix) continue; const G = r.g.map((k) => st[k]).filter((q) => q && q.c && !q.x), ci = G.length ? G[0].ci : -1; if (ci < 0 || !G.every((q) => q.ci === ci && !q.ex)) continue; o[ci].I += r.I; o[ci].n += G.reduce((a, q) => a + q.n * q.m, 0); o[ci].r.push(r); }
    for (const q of o) q.x = q.n ? q.I / q.n : NaN; const bad = o.filter((q) => !q.n); if (bad.length) return { bad: bad.map((q) => q.c.name) }; const t = o.reduce((a, q) => a + (q.x || 0), 0), w = o.reduce((a, q) => a + (q.x || 0) * q.c.M, 0); return o.map((q, i) => ({ ...q, mol: q.x / t, wt: (q.x * q.c.M) / w, real: S.c[i][1] / S.c.reduce((a, v) => a + v[1], 0) }));
  };

  /* 由 DEPT 三张谱上同一位置的信号判定碳的类型 */
  N.carbons = function (lab) {
    const Q = lab.Q; if (!Q || !Q[0].A) return []; const S = lab.sites, amp = (R, x, w) => { let m = 0; const i = N.iAt(R, x), h = max(2, round(w / R.df)); for (let j = max(0, i - h); j <= min(R.M - 1, i + h); j++) if (abs(R.y[j]) > abs(m)) m = R.y[j]; return m; };
    return Q[0].A.pk.filter((p) => !p.minor && !(p.g.length && p.g.every((k) => SERV.test(S[k].kind)))).map((p) => { const v = [1, 2, 3].map((i) => amp(Q[i].R, p.x, max(3, p.w))), s = [1, 2, 3].map((i) => (abs(v[i - 1]) > 5 * Q[i].R.sg ? Math.sign(v[i - 1]) : 0)); if (abs(v[1]) < 0.32 * abs(v[0])) s[1] = 0; return { p, x: p.x, g: p.g, v, s, type: !s[0] && !s[2] ? 'C' : s[2] < 0 ? 'CH₂' : s[1] > 0 ? 'CH' : 'CH₃' }; });
  };

  /* 线形：由匀场造成的衰减函数求出标准单峰在半高、0.55%、0.11% 处的宽度，以及第一旋转边带的高度 */
  let sk = '', sv = null;
  N.lineshape = function (P, nuc = P.nuc) {
    const k = [nuc, P.sample, P.B, P.z1, P.z2, P.xy, P.spin, P.lock, P.lock === false ? [P.ns, P.d1, P.aq] : ''].join(); if (k === sk) return sv; const n = 32768, dw = 5e-4, D = N.shimDecay({ ...P, d1: P.d1, aq: P.aq }, nuc, n, dw), M = 65536, re = new Float64Array(M), im = new Float64Array(M), r2 = nuc === 'H' ? 0.35 : 0.5; for (let i = 0; i < n; i++) { const u = i / D.st, j = floor(u), f = u - j, w = exp(-r2 * i * dw) * (i ? 1 : 0.5); re[i] = (D.re[j] + (D.re[j + 1] - D.re[j]) * f) * w; im[i] = (D.im[j] + (D.im[j + 1] - D.im[j]) * f) * w; } N.fft(re, im);
    const df = 1 / (M * dw), h = M / 2, at = (i) => re[(((i - h) % M) + M) % M]; let m = h; const R = round(60 / df); for (let i = h - R; i <= h + R; i++) if (at(i) > at(m)) m = i; const T = at(m), wd = (q) => { let a = m, b = m; while (at(a) > q * T && m - a < R) a--; while (at(b) > q * T && b - m < R) b++; const L = a + (q * T - at(a)) / (at(a + 1) - at(a)), Rr = b - (q * T - at(b)) / (at(b - 1) - at(b)); return (Rr - L) * df; }; let sb = 0; const c = round(N.HW.spin / df); for (let i = -20; i <= 20; i++) sb = max(sb, at(m + c + i)); const y = []; for (let i = h - round(25 / df); i <= h + round(25 / df); i += 1) y.push([(i - h) * df, at(i) / T]);
    sk = k; return (sv = { y, w50: wd(0.5), w055: wd(0.0055), w011: wd(0.0011), sb: P.spin ? sb / T : 0, top: T });
  };

  /* 同一组氢在另一场强下的样子：以该组中心为零，横轴 Hz */
  const mk = new Map();
  N.atField = function (P, k, B, span) {
    const key = [P.sample, P.sol, P.T, P.conc, k, B, span.toFixed(1)].join(); if (mk.has(key)) return mk.get(key); const Q = { ...P, B, prog: 'zg30' }, c = N.sites(Q).H[k].d * B, L = N.lines(Q, 'H').L.filter((q) => abs(q.f - c) < span * 1.4 && !q.sat).map((q) => ({ ...q, f: q.f - c })); const n = 700, y = N.trace(L, -span, span, n, max(0.35, span / 160)); let m = 0; for (const v of y) m = max(m, v); const o = { B, y: y.map((v) => v / (m || 1)), span, c }; mk.set(key, o); if (mk.size > 60) mk.delete(mk.keys().next().value); return o;
  };
  /* 与 k 组耦合的各组：位移差、耦合常数、二者之比 */
  N.partners = function (P, k) { const st = N.sites(P), G = st.H[k], sy = st.sys.find((s) => s.idx.includes(k)); if (!sy) return []; return sy.idx.map((q, j) => ({ q, J: sy.J[G.i][j] })).filter((o) => o.q !== k && abs(o.J) > 0.25 && !st.H[o.q].gone).map((o) => ({ G: st.H[o.q], J: o.J, dv: st.H[o.q].x ? Infinity : abs(st.H[o.q].d - G.d) * P.B })).sort((a, b) => abs(b.J) - abs(a.J)); };

  /* 两点交换体系：合并温度，以及一组温度下的线形 */
  N.swapInfo = function (P) {
    const st = N.sites(P), s = st.sys.find((q) => q.c.swap); if (!s) return null; const sw = s.c.swap, L = P.nuc === 'C' && sw.C ? sw.C.map((i) => st.C.find((q) => q.c === s.c && q.i === i)) : sw.H.map((i) => st.H[s.idx[i]]), sf = P.nuc === 'C' && sw.C ? N.sfo(P, 'C') : P.B, dv = abs(L[0].d - L[1].d) * sf, kc = (PI * dv) / sqrt(2), kT = (T) => N.eyring(T + 273.15, sw.dH, sw.dS); let a = -150, b = 250; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (kT(m) < kc) a = m; else b = m; } const R = N.Trange(P); const cv = (T, n = 260) => N.trace(N.exchange((L[0].d - (L[0].d + L[1].d) / 2) * sf, (L[1].d - (L[0].d + L[1].d) / 2) * sf, kT(T), 1.6, 1.6).map((e) => ({ f: e.f, r: e.r, a: e.re, im: e.im })), -dv * 1.3 - 12, dv * 1.3 + 12, n);
    return { what: sw.what || '绕酰胺键旋转', L, dv, kc, Tc: a, k: kT(P.T), kT, cv, span: dv * 1.3 + 12, sf, range: R, dG: (sw.dH - ((P.T + 273.15) * sw.dS) / 1000) };
  };

  /* 未知样：同分异构体候选，各自预测的峰位，与实测谱的相符程度 */
  N.isomers = (f) => Object.keys(N.compounds).filter((id) => (N.compounds[id].f = N.compounds[id].f || N.formula(N.parse(N.compounds[id].smi).cnt)) === f).map((id) => N.compounds[id]);
  const cand = (id, P) => { const k = '_' + id; if (!N.samples[k]) N.samples[k] = { id: k, cat: '', name: N.compounds[id].name, c: [[id, 1]], sol: 'cdcl3', conc: 60, note: '' }; return N.sites({ ...P, sample: k }); };
  N.predict = (id, P) => { const st = cand(id, P); return (P.nuc === 'H' ? st.H.filter((G) => G.c && !G.x && !G.gone && !G.ex) : st.C.filter((G) => G.c)).map((G) => ({ d: G.d, n: P.nuc === 'H' ? G.n * G.m : 1, kind: G.kind })); };
  /* 两张谱各作归一化的累积积分，曲线间的面积即把一张搬成另一张所需的平均移动量 */
  const move = (a, b) => { const na = a.reduce((s, q) => s + q.n, 0), nb = b.reduce((s, q) => s + q.n, 0); if (!na || !nb) return Infinity; const E = [...a.map((q) => [q.d, q.n / na]), ...b.map((q) => [q.d, -q.n / nb])].sort((u, v) => u[0] - v[0]); let s = 0, c = 0; for (let i = 0; i < E.length - 1; i++) { c += E[i][1]; s += abs(c) * (E[i + 1][0] - E[i][0]); } return s; };
  N.matchTo = function (lab, id) {
    const { P, A } = lab, S = lab.sites; let obs; if (P.nuc === 'H') obs = A.R.filter((r) => !r.kind && r.I > 0 && !(r.m.ab === 'br s')).map((r) => ({ d: r.mid, n: r.I })); else obs = A.pk.filter((p) => !p.minor && p.h > 0 && !(p.g.length && p.g.every((k) => SERV.test(S[k].kind)))).map((p) => ({ d: p.x, n: 1 })); if (!obs.length) return 0; const pr = N.predict(id, P), d = move(obs, pr), extra = P.nuc === 'C' ? abs(obs.length - new Set(pr.map((q) => q.d)).size) * 6 : 0; return clamp(100 * exp(-((d / (P.nuc === 'H' ? 0.28 : 5)) ** 1.3)) - extra, 0, 100);
  };

  /* 化学位移对照表：[名称, 下限, 上限] */
  N.ranges = {
    H: [['烷基 C–CH₃', 0.8, 1.4], ['烷基 C–CH₂–C', 1.2, 1.8], ['烯丙位 C=C–CH', 1.6, 2.3], ['羰基旁 O=C–CH', 2.0, 2.7], ['苄位 Ar–CH', 2.2, 3.1], ['胺 N–CH', 2.3, 3.4], ['卤代 X–CH', 3.0, 4.2], ['醇、醚、酯 O–CH', 3.3, 5.1], ['烯氢 C=CH', 4.6, 7.8], ['芳氢 Ar–H', 6.4, 8.6], ['醛氢 CHO', 9.3, 10.2], ['羧酸 COOH', 10, 13], ['醇 OH', 0.5, 5.5], ['酚 OH', 4.5, 10], ['氨基、酰胺 NH', 0.8, 10]],
    C: [['CH₃', 8, 30], ['CH₂', 15, 45], ['CH 与季碳', 25, 55], ['C–Br、C–Cl', 25, 55], ['C–N', 30, 60], ['C–O', 50, 90], ['烯碳 C=C', 100, 150], ['芳碳', 108, 165], ['腈 C≡N', 112, 126], ['酸、酯、酰胺 C=O', 160, 182], ['醛、酮 C=O', 188, 215]],
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
