/* 从试样到谱图：各基团的位移、浓度与弛豫 → 谱线 → 自由感应衰减（FID）→ 傅里叶变换与相位、基线校正 → 寻峰、积分、多重峰分析。
 * 可在 Node 中直接调用。浓度单位 mM，信号强度以 mM 核计；频率 Hz，时间 s，温度参数为 °C。 */
(function (g) {
  const N = (g.NMR = g.NMR || {}), { sqrt, exp, cos, sin, PI, abs, max, min, round, floor, ceil, hypot, atan2 } = Math, RAD = PI / 180, clamp = N.clamp, GH = N.nuc.H.g;
  N.fields = [60, 200, 300, 400, 500, 600, 800];
  N.HW = { H: { p90: 10e-6, s0: 0.0038, ph: 63 }, C: { p90: 10e-6, s0: 10.2, ph: -48 }, de: 6.5e-6, full: 110000, rg: [0.25, 203], spin: 20, base: 0.18 };
  N.sfo = (P, nuc = P.nuc) => (nuc === 'H' ? P.B : (P.B * N.nuc.C.xi)); // 观测频率 MHz

  /* ---------- 试样中有哪些核 ---------- */
  N.solventsOf = (sid) => { const s = N.samples[sid], L = s.c.map(([id]) => { const c = N.compounds[id]; return [c.sol || (c.S || s.c.length > 1 ? 'cdcl3' : s.sol), s.sol, ...Object.keys(c.S || {})]; }); return Object.keys(N.solvents).filter((k) => k === s.sol || L.every((q) => q.includes(k))); };
  N.Trange = (P) => { const s = N.solvents[P.sol]; return [max(-90, ceil((s.mp + 3) / 5) * 5), min(150, floor((s.bp - 3) / 5) * 5)]; };
  const label = (i) => String.fromCharCode(97 + (i % 26)) + (i >= 26 ? "'" : '');
  const kindH = (G) => { if (G.ex) return G.ex === 'NH' ? (G.n > 1 ? 'NH₂' : 'NH') : G.ex; const m = G.c.mol, k = m.A[G.hs[0]].on, a = m.A[k], n = m.hs[k].length; if (a.ar) return 'ArH'; if (a.nb.some((e) => e.o === 2 && m.A[m.other(e, k)].el === 'O')) return 'CHO'; if (a.nb.some((e) => e.o === 2)) return n > 1 ? '=CH₂' : '=CH'; return ['C', 'CH', 'CH₂', 'CH₃'][n]; };
  const kindC = (G) => { const m = G.c.mol, k = G.at[0], a = m.A[k]; if (a.nb.some((e) => e.o === 2 && m.A[m.other(e, k)].el === 'O')) return G.nH ? 'CHO' : 'C=O'; return (a.ar ? 'Ar' : a.nb.some((e) => e.o === 2) ? '=' : '') + ['C', 'CH', 'CH₂', 'CH₃'][G.nH]; };

  let last = {};
  N.sites = function (P) {
    const key = [P.sample, P.sol, P.T, P.conc, P.B, !!P.d2o].join(); if (last.key === key) return last.v; const s = N.samples[P.sample], sol = N.solvents[P.sol], gr = N.groups(P.sample), TK = P.T + 273.15, dT = P.T - 25, B0 = P.B / GH, H = [], C = [], sys = [], protic = P.sol === 'd2o' || P.sol === 'cd3od', wet = protic || P.d2o; let water = sol.w.c * 1000, nl = 0, nc = 0;
    s.c.forEach(([id, x], ci) => {
      const c = N.compound(id), cm = P.conc * x, tau = N.tauc(c.M, sol, TK, c.hyd || 1), sh = (c.S && c.S[P.sol]) || {}, idx = [], pre = s.c.length > 1 && !s.hide ? c.name + ' ' : ''; let nn = 0; const lb = {}, exH = c.mol.A.filter((a) => a.ex).length; if (wet) water += (exH * cm) / 2;
      for (const G of c.HG) {
        const o = { ...G, c, ci, cm: cm * G.m, k: H.length, kind: G.x ? G.x : '', T1: 3, T2: 2, w: G.w || 0 }; if (!G.ex && !G.x) { if (sh.H && sh.H[nn] !== undefined) o.d = sh.H[nn]; nn++; }
        if (!G.x) { o.kind = kindH({ ...G, c }); { /* 化学等价而磁不等价的氢（如对位取代苯的邻位氢）共用一个代号 */ const e = G.ex ? 'x' + G.i : c.CG.findIndex((q) => q.at.includes(G.at[0])) + '/' + G.d; o.lab = lb[e] || (lb[e] = label(nl++)); } o.name = pre + o.kind; if (G.ex) { if (wet) { o.gone = true; } else { o.d = exShift(G, P, cm, sol, dT, TK); o.T1 = 1.6; o.T2 = 0.4; o.w = P.sol === 'dmso' ? min(3, G.w || 0.6) : G.w || 2.5; } } else Object.assign(o, N.relaxH(c.mol, G.hs, B0, tau)); }
        idx.push(o.k); H.push(o);
      }
      const J = c.Jm.map((r) => r.slice()); if (P.sol === 'dmso' && !wet) c.HG.forEach((G, i) => { for (const [j, v] of G.jd || []) J[i][j] = J[j][i] = v; }); sys.push({ idx, J, c, cm, x });
      for (const G of c.CG) { const o = { ...G, c, ci, cm, k: C.length, d: sh.C ? sh.C[G.i] : G.d, kind: kindC({ ...G, c }), lab: String(++nc), ...N.relaxC(c.mol, G.at, B0, tau) }; if (G.D) { o.T1 = 12; o.eta = 0.6; } o.name = pre + o.kind; const h = c.HG.find((q) => !q.x && !q.ex && q.at.includes(G.at[0])), hh = h && H[idx[h.i]]; o.dH = hh ? hh.d : 7; o.T1H = hh ? hh.T1 : 3; C.push(o); }
      if (c.swap) { const k = N.eyring(TK, c.swap.dH, c.swap.dS); sys[sys.length - 1].k = k; }
    });
    /* 酸与醇的活泼氢交换很快，合成一个峰 */
    const ac = H.filter((q) => q.ex === 'COOH' && !q.gone), oh = H.filter((q) => q.ex === 'OH' && !q.ar && !q.gone); if (ac.length && oh.length && P.sol !== 'dmso') { const L = [...ac, ...oh]; let a = 0, b = 0; for (const q of L) { a += q.d * q.n * q.cm; b += q.n * q.cm; } for (const q of L) { q.d = a / b; q.w = 9; } }
    const add = (o) => { o.k = H.length; o.n = o.n || 1; H.push(o); return o; }, fr = s.frac || 1; if (sol.r) add({ kind: 'sol', name: '溶剂残余氢', d: sol.H[0], n: 1, cm: sol.r * 1000 * fr, T1: 6, T2: 4, w: 0, D: sol.H[1], JD: sol.H[2] });
    const two = P.d2o && P.sol === 'cdcl3'; add({ kind: 'water', name: protic || P.d2o ? 'HDO' : '水', d: two ? 4.75 : sol.w.d + (sol.w.k || 0) * dT, n: 2, cm: water * (two ? 0.35 : 1), T1: protic ? 5 : 2.5, T2: protic ? 1.2 : 0.8, w: two ? 5 : 0.4 }); if (P.sol === 'cd3od') H[H.length - 1].cm = min(H[H.length - 1].cm, 4000);
    const ref = P.sol === 'd2o'; add({ kind: 'tms', name: ref ? 'TSP' : 'TMS', d: 0, n: ref ? 9 : 12, cm: ref ? 0.6 : 2.2, T1: 4.5, T2: 3, w: 0 });
    for (const [d, n, nD, J, T1] of sol.C) C.push({ k: C.length, kind: 'sol', name: '溶剂', d, cn: n, cm: sol.c * 1000 * fr, nH: 0, D: nD, JD: J, T1, T2: 0.5, eta: 0, lr: [] }); C.push({ k: C.length, kind: 'tms', name: ref ? 'TSP' : 'TMS', d: 0, cn: ref ? 3 : 4, cm: ref ? 0.6 : 2.2, nH: 3, j: 118, dH: 0, T1: 14, T1H: 4.5, T2: 3, eta: 0.9, lr: [] });
    last = { key, v: { H, C, sys, sol, s, TK } }; return last.v;
  };
  /* 活泼氢的位移：醇在惰性溶剂里按单体–二聚体平衡成键；在 DMSO 中与溶剂成键，只随温度缓慢移动 */
  function exShift(G, P, cm, sol, dT, TK) {
    if (P.sol === 'dmso') return (G.dm || G.d) - 0.005 * dT; if (G.ex === 'COOH') return G.d - 0.008 * dT; if (G.ex === 'NH') return G.d - 0.003 * dT; if (G.ar) return G.d + 0.15 * Math.log2(max(0.2, P.conc / 60)) * 0.6 - 0.004 * dT;
    if (P.sol === 'acetone') return G.d + 2.1 - 0.008 * dT; const d0 = P.sol === 'c6d6' ? G.d - 0.8 : G.d, K = 0.65 * exp((-21000 / 8.314462618) * (1 / 298.15 - 1 / TK)) ** -1, c = (P.conc / 1000) * 1, a = 2 * K * c, f = 1 - (sqrt(1 + 4 * a) - 1) / (2 * a); return d0 + (5.4 - d0) * f;
  }
  N.exRate = (P) => { const s = N.sites(P).sys.find((q) => q.k); return s ? s.k : 0; };

  /* ---------- 谱线 ---------- */
  const HB2 = 90; // 同核去耦场强 γB₂/2π，Hz
  const lkeep = new Map();
  N.lines = function (P, nuc = P.nuc) { const k = [nuc, P.sample, P.sol, P.T, P.conc, P.B, !!P.d2o, nuc === 'H' ? (P.prog === 'zghd' ? 'hd' + P.irr : '') : { zggd: 'gd', zgor: 'or' }[P.prog] || ''].join(); if (lkeep.has(k)) return lkeep.get(k); const v = nuc === 'H' ? linesH(P) : linesC(P); lkeep.set(k, v); if (lkeep.size > 24) lkeep.delete(lkeep.keys().next().value); return v; };
  function linesH(P) {
    const st = N.sites(P), B = P.B, out = [], hd = P.prog === 'zghd', fi = (P.irr || 0) * B, R2 = (G) => 1 / G.T2 + PI * G.w; let exact = true;
    for (const { idx, J, c, cm, k } of st.sys) {
      const L = idx.filter((q) => !st.H[q].gone), G = L.map((q) => st.H[q]), sw = k ? c.swap.H.map((i) => idx[i]) : []; if (k) { const [a, b] = sw.map((q) => st.H[q]), n = (a.n + b.n) * a.cm; for (const e of N.exchange(a.d * B, b.d * B, k, R2(a), R2(b))) out.push({ f: e.f, r: e.r, a: n * e.re, im: n * e.im, c: [[a.k, (n * e.re) / 2], [b.k, (n * e.re) / 2]] }); }
      const rest = L.map((q, i) => i).filter((i) => !sw.includes(L[i])), S = rest.map((i) => ({ n: G[i].n, f: G[i].x ? 0 : G[i].d * B, x: !!G[i].x })), Jm = rest.map((i) => rest.map((j) => J[L[i] - idx[0]][L[j] - idx[0]] || 0));
      if (hd) { const sc = S.map((s) => (s.x ? 1 : abs(s.f - fi) / hypot(s.f - fi, HB2))); for (let i = 0; i < S.length; i++) for (let j = 0; j < S.length; j++) if (i !== j) Jm[i][j] *= min(sc[i], sc[j]) < 0.95 ? min(sc[i], sc[j]) : 1; S.forEach((s) => { if (!s.x && abs(s.f - fi) > HB2) s.f += HB2 ** 2 / (2 * (s.f - fi)); }); }
      const r = N.spectrum(S, Jm); if (r.info.some((q) => !q.exact)) exact = false; for (const q of r.lines) { let a = 0, w = 0; const cc = []; for (let i = 0; i < rest.length; i++) if (abs(q.c[i]) > 1e-7) { const Gk = G[rest[i]], v = q.c[i] * Gk.cm; a += v; w += v * R2(Gk); cc.push([Gk.k, v]); } if (abs(a) > 1e-9) out.push({ f: q.f, a, r: clamp(w / a, 0.1, 400), c: cc }); }
    }
    for (const G of st.H) if (!G.c) { const w = G.D ? N.multiplet([[G.JD, G.D, 1]]) : G.kind === 'tms' && G.n === 12 ? [[-3.3, 0.0234], [0, 0.9532], [3.3, 0.0234]] : [[0, 1]]; for (const [o, a] of w) out.push({ f: G.d * B + o, a: a * G.n * G.cm, r: R2(G), c: [[G.k, a * G.n * G.cm]] }); }
    /* ¹³C 卫星峰：连在 ¹³C 上的那 1.07% 氢，被一键耦合分到两侧 */
    const jOf = (k) => { const G = st.H[k]; if (!G.c) return G.kind === 'sol' && P.sol === 'cdcl3' ? 209 : G.kind === 'tms' ? 118 : 0; if (G.ex || G.x) return 0; const q = G.c.CG.find((c) => c.at.includes(G.at[0])); return q ? q.j : 0; }, sat = []; for (const q of out) { let cut = 0; const by = new Map(); for (const [k, v] of q.c) { const j = jOf(k); if (!j) continue; cut += v * 0.0107; by.set(j, [...(by.get(j) || []), [k, v * 0.00535]]); } for (const [j, cc] of by) { const a = cc.reduce((s, v) => s + v[1], 0); if (abs(a) > 1e-3) for (const sg of [-1, 1]) sat.push({ f: q.f + (sg * j) / 2, a, r: q.r, c: cc, sat: true }); } q.a -= cut; q.c = q.c.map(([k, v]) => [k, jOf(k) ? v * 0.9893 : v]); }
    return { L: out.concat(sat), exact, B: P.B, k: st.sys.map((q) => q.k || 0) };
  }
  function linesC(P) {
    const st = N.sites(P), nu = P.B * N.nuc.C.xi, out = [], gd = P.prog === 'zggd', or = P.prog === 'zgor'; for (const { c, k, idx } of st.sys) if (k && c.swap.C) { const [a, b] = c.swap.C.map((i) => st.C.find((q) => q.c === c && q.i === i)); a.sw = b.sw = true; if (!gd && !or) { const n = 2 * a.cn * a.cm; for (const e of N.exchange(a.d * nu, b.d * nu, k, 1 / a.T2 + 0.6, 1 / b.T2 + 0.6)) out.push({ f: e.f, r: e.r, a: n * e.re, im: n * e.im, c: [[a.k, (n * e.re) / 2], [b.k, (n * e.re) / 2]] }); } }
    for (const G of st.C) {
      if (G.sw && !gd && !or) continue; const m = []; if (G.F) m.push([G.F, G.nF || 1]); if (G.P) m.push([G.P, 1]); if (G.D) m.push([G.JD, G.D, 1]); if (gd && G.nH && G.kind !== 'sol') m.push([G.j, G.nH], ...G.lr); if (gd && !G.nH && G.lr) m.push(...G.lr); if (or && G.nH && G.kind !== 'sol') { const d = (G.dH + 2) * P.B; m.push([(G.j * d) / hypot(d, 5000), G.nH]); }
      for (const [o, a] of N.multiplet(m)) if (a > 1e-4) out.push({ f: G.d * nu + o, a: a * G.cn * G.cm, r: 1 / G.T2 + 0.6 + (or ? 6 : gd ? 1.5 : 0), c: [[G.k, a * G.cn * G.cm]] });
    }
    return { L: out, exact: true, B: P.B, k: st.sys.map((q) => q.k || 0) };
  }

  /* ---------- 激发与饱和 ---------- */
  /* 有限功率的硬脉冲：偏离载频 Ω 处的磁化矢量绕倾斜的有效场转动 */
  N.pulse = function (off, fa, p90) { const w1 = PI / 2 / p90, W = 2 * PI * off, we = hypot(w1, W), n = w1 / we, z = W / we, b = we * p90 * (fa / 90); return [n * z * (1 - cos(b)), -n * sin(b), cos(b) + z * z * (1 - cos(b))]; };
  /* 一个基团在稳态下、脉冲之前的纵向磁化强度（以平衡值为 1），含 NOE */
  N.steady = function (P, nuc, G, cz) {
    const T1 = G.T1, D = P.d1, A = P.aq, E = (t) => exp(-t / T1); if (nuc === 'H') { if (P.prog === 't1ir') return 1 - (2 - E(D + A)) * E(P.vd); let s = 1; if (P.prog === 'zgpr') { const w = 2 * PI * 45, o = 2 * PI * (G.d - P.irr) * P.B, T2 = min(G.T2, 0.5); s = (1 + (o * T2) ** 2) / (1 + (o * T2) ** 2 + w * w * T1 * T2); } if (P.prog === 'zghd') { const o = (G.d - P.irr) * P.B; s = 1 - 1 / (1 + (o / (0.7 * HB2)) ** 4); } const e = E(D + A); return (s * (1 - e)) / (1 - e * cz); }
    const up = 1 + (G.eta || 0), dec = P.prog !== 'zgig', aq = P.prog === 'zgpg' || P.prog === 'zgor'; const eA = E(A), eD = E(D), mA = aq ? up : 1, mD = dec ? up : 1; return ((mA * (1 - eA)) * eD + mD * (1 - eD)) / (1 - cz * eA * eD);
  };
  N.isDept = (p) => /^dept/.test(p); N.ernst = (T1, TR) => Math.acos(exp(-TR / T1)) / RAD;

  /* 供合成 FID 的谱线：幅度、相位、衰减都已就位，频率以载频为零 */
  N.signals = function (P, nuc = P.nuc) {
    const st = N.sites(P), S = nuc === 'H' ? st.H : st.C, L = N.lines(P, nuc), sf = N.sfo(P, nuc), hw = N.HW[nuc], o1 = P.o1p * sf, sw = P.sw * sf, de = N.HW.de, dept = nuc === 'C' && N.isDept(P.prog), th = dept ? +P.prog.slice(4) : 0, out = [], memo = new Map(); const fac = (k) => { if (memo.has(k)) return memo.get(k); const G = S[k], cz = N.pulse(G.d * sf - o1, P.fa, hw.p90)[2]; let v = N.steady(P, nuc, G, cz); if (dept) v = G.kind === 'sol' ? 0 : N.dept(G.nH, th, G.j || 145) * (1 - exp(-(P.d1 + P.aq) / (G.T1H || 3))) * (G.F ? 0 : 1); if (dept && G.F && G.nH) v = N.dept(G.nH, th, G.j) * (1 - exp(-(P.d1 + P.aq) / (G.T1H || 3))); memo.set(k, v); return v; };
    for (const q of L.L) {
      let s = 0, t = 0; for (const [k, v] of q.c) { s += v * fac(k); t += v; } const sc = abs(t) > 1e-9 ? s / t : 0, off = q.f - o1; let ax = 0, ay = 1; if (!dept) { const p = N.pulse(off, P.fa, hw.p90); ax = -p[1]; ay = p[0]; const T = hypot(ax, ay), ph = atan2(ay, ax); ax = T * cos(ph); ay = T * sin(ph); } else { ax = 1; ay = 0; }
      let re = (q.a * ax - (q.im || 0) * ay) * sc, im = (q.a * ay + (q.im || 0) * ax) * sc; const u = abs(off) / sw, flt = P.df === false ? 1 / (1 + (u / 1.6) ** 8) : u < 0.49 ? 1 : u > 0.53 ? 0 : 0.5 + 0.5 * cos(((u - 0.49) / 0.04) * PI); if (flt < 1e-6) continue;
      const p = hw.ph * RAD + 2 * PI * off * de, c = cos(p) * flt * exp(-q.r * de), d = sin(p) * flt * exp(-q.r * de); [re, im] = [re * c - im * d, re * d + im * c]; if (re * re + im * im < 1e-16) continue; out.push({ f: off, r: q.r, re, im });
    }
    return out;
  };

  /* ---------- 傅里叶变换 ---------- */
  const tw = new Map(); function twid(n) { let t = tw.get(n); if (!t) { t = { c: new Float64Array(n / 2), s: new Float64Array(n / 2), r: new Uint32Array(n) }; for (let i = 0; i < n / 2; i++) { t.c[i] = cos((2 * PI * i) / n); t.s[i] = -sin((2 * PI * i) / n); } const b = Math.log2(n); for (let i = 0; i < n; i++) t.r[i] = (t.r[i >> 1] >> 1) | ((i & 1) << (b - 1)); tw.set(n, t); } return t; }
  N.fft = function (re, im, inv = false) {
    const n = re.length, { c, s, r } = twid(n); if (inv) [re, im] = [im, re]; for (let i = 0; i < n; i++) { const j = r[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let i = 0; i < n; i += 2) { const a = re[i], b = im[i], p = re[i + 1], q = im[i + 1]; re[i] = a + p; im[i] = b + q; re[i + 1] = a - p; im[i + 1] = b - q; }
    for (let h = 2; h < n; h <<= 1) { const st = n / (2 * h); for (let k = 0; k < h; k++) { const wr = c[k * st], wi = s[k * st]; for (let i = k; i < n; i += 2 * h) { const j = i + h, a = re[j] * wr - im[j] * wi, b = re[j] * wi + im[j] * wr; re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b; } } }
  };

  /* 由谱线合成 FID。谱线少时逐条递推；谱线多时按衰减速率分批，摊到频率网格上做一次变换（非均匀 FFT，误差约 1e-6） */
  N.synth = function (L, n, dw) {
    const re = new Float64Array(n), im = new Float64Array(n), by = new Map(), qs = L.length > 400 ? 0.14 : 0.03; for (const q of L) { const k = round(Math.log(max(0.05, q.r)) / qs); (by.get(k) || by.set(k, []).get(k)).push(q); } let M = 2; while (M < 2 * n) M *= 2; const fast = L.length * n * 2.4 > by.size * M * (Math.log2(M) * 1.5 + 4);
    if (!fast) { for (const q of L) { const w = 2 * PI * q.f * dw, e = exp(-q.r * dw), c = cos(w) * e, s = sin(w) * e; let a = q.re, b = q.im; for (let i = 0; i < n; i++) { re[i] += a; im[i] += b; const t = a * c - b * s; b = a * s + b * c; a = t; } } return { re, im }; }
    const W = 7, R = M / n, t = (W * R) / (4 * PI * (R - 0.5)), G = new Float64Array(M), I = new Float64Array(M), h = n >> 1;
    for (const [k, Q] of by) { const r = exp(k * qs); G.fill(0); I.fill(0); for (const q of Q) { let u = q.f * dw; const p = 2 * PI * u * h, a = q.re * cos(p) - q.im * sin(p), b = q.re * sin(p) + q.im * cos(p); u -= floor(u); const x = u * M, m0 = round(x); for (let m = m0 - W; m <= m0 + W; m++) { const w = exp(-((m - x) ** 2) / (4 * t)), j = ((m % M) + M) % M; G[j] += a * w; I[j] += b * w; } } N.fft(G, I, true); const nr = 1 / sqrt(4 * PI * t); for (let i = 0; i < n; i++) { const v = i - h, j = v < 0 ? v + M : v, w = nr * exp(4 * PI * PI * t * (v / M) ** 2 - r * dw * i); re[i] += G[j] * w; im[i] += I[j] * w; } }
    return { re, im };
  };

  /* ---------- 磁场均匀性 ---------- */
  const J0 = (x) => { x = abs(x); if (x < 8) { const y = x * x; return (57568490574 + y * (-13362590354 + y * (651619640.7 + y * (-11214424.18 + y * (77392.33017 - y * 184.9052456))))) / (57568490411 + y * (1029532985 + y * (9494680.718 + y * (59272.64853 + y * (267.8532712 + y))))); } const z = 8 / x, y = z * z, u = x - 0.785398164; return sqrt(0.636619772 / x) * (cos(u) * (1 + y * (-0.1098628627e-2 + y * 0.2734510407e-4)) - z * sin(u) * (-0.1562499995e-1 + y * 0.1430488765e-3)); };
  N.J0 = J0;
  /* 各线圈电流的最佳值随试样而变 */
  N.best = (sid) => { let h = 7; for (const c of sid) h = (h * 31 + c.charCodeAt(0)) >>> 0; const r = N.rng(h); return { z1: round((r() - 0.5) * 60), z2: round((r() - 0.5) * 60), xy: round((r() - 0.5) * 40) }; };
  /* 残余梯度（¹H，Hz，400 MHz 下每单位电流约 0.45 Hz） */
  N.grad = (P) => { const b = N.best(P.sample), k = P.B / 400; return { a: (P.z1 - b.z1) * 0.45 * k, b: (P.z2 - b.z2) * 0.4 * k, c: (P.xy - b.xy) * 0.3 * k }; };
  /* 磁场分布造成的衰减函数 g(t)：沿管轴的 Z1、Z2 不受旋转影响；横向梯度在旋转时被平均，只剩旋转边带 */
  N.shimDecay = function (P, nuc, n, dw) {
    const { a, b, c } = N.grad(P), k = N.nuc[nuc].g / GH, m = min(n, 4096), st = n / m, re = new Float64Array(m + 1), im = new Float64Array(m + 1), nz = 180, spin = P.spin, still = !a && !b, dr = P.lock === false ? 0.02 * (P.B / 400) * k * (P.d1 + P.aq) : 0, base = N.HW.base * (P.B / 400) ** 0.5 * k + (nuc === 'C' ? 0.12 : 0);
    const cr = new Float64Array(nz), ci = new Float64Array(nz), dr1 = new Float64Array(nz), di1 = new Float64Array(nz), dt = st * dw; for (let i = 0; i < nz; i++) { const z = -1 + (2 * i + 1) / nz, w = 2 * PI * k * (a * z + b * (z * z - 1 / 3) * 1.2) * dt; cr[i] = 1; dr1[i] = cos(w); di1[i] = sin(w); }
    for (let j = 0; j <= m; j++) { const t = j * dt; let x = 0, y = 0; if (still) x = 1; else { for (let i = 0; i < nz; i++) { x += cr[i]; y += ci[i]; const u = cr[i] * dr1[i] - ci[i] * di1[i]; ci[i] = cr[i] * di1[i] + ci[i] * dr1[i]; cr[i] = u; } x /= nz; y /= nz; } let w = exp(-PI * base * t); const g0 = abs(c * k) + 0.25 * k; if (spin) w *= J0(((2 * g0) / N.HW.spin) * 2 * sin(PI * N.HW.spin * t)); else { const u = 2 * PI * g0 * 0.8 * t; w *= u < 0.02 ? 1 : exp(-u * u / 12); } if (dr) { /* 失锁：磁场逐次漂移，各次扫描的频率依次错开 */ const u = PI * dr * t, K = P.ns, q = sin(u), h = abs(q) < 1e-9 ? 1 : sin(K * u) / (K * q), c = cos((K - 1) * u) * h, d = sin((K - 1) * u) * h; [x, y] = [x * c - y * d, x * d + y * c]; } re[j] = x * w; im[j] = y * w; }
    return { re, im, st };
  };
  /* 锁场电平：溶剂氘信号的峰高，以均匀磁场为 100 */
  N.lockLevel = function (P) { const Q = { ...P, lock: true, ns: 1 }, area = (p) => { const g = N.shimDecay(p, 'H', 600, 0.005); let s = 0, q = 0; for (let i = 0; i < 600; i++) { const w = exp(-PI * 0.8 * i * 0.005); s += g.re[i] * w; q += g.im[i] * w; } return hypot(s, q); }, b = N.best(P.sample); return (100 * area(Q)) / area({ ...Q, ...b, spin: true }); };

  /* ---------- 采集 ---------- */
  let GT = null; const gauss = () => { if (GT) return GT; const r = N.rng(20240611), n = 1 << 18; GT = new Float32Array(n); for (let i = 0; i < n; i += 2) { const u = sqrt(-2 * Math.log(r() + 1e-12)), v = 2 * PI * r(); GT[i] = u * cos(v); GT[i + 1] = u * sin(v); } return GT; };
  N.points = (P, nuc = P.nuc) => { const sw = P.sw * N.sfo(P, nuc); return clamp(round(P.aq * sw), 256, 131072); };
  N.time = (P, dept4 = false) => (P.d1 + P.aq + (P.prog === 't1ir' ? P.vd : 0)) * (P.ns + (P.nuc === 'H' ? 2 : 4)) * (dept4 ? 4 : 1);
  N.sigma = function (P, nuc, rg) { const sw = P.sw * N.sfo(P, nuc), hw = N.HW[nuc]; return hw.s0 * (400 / P.B) ** 1.5 * (P.probe === 'cryo' ? 0.25 : 1) * sqrt(sw) * sqrt(1 + (8 / rg) ** 2) * (P.df === false ? 1.25 : 1); };
  /* 无噪声的单次信号；shim 单独乘上，调匀场时不必重算谱线 */
  N.signal = function (P, nuc = P.nuc) { const sf = N.sfo(P, nuc), sw = P.sw * sf, n = N.points(P, nuc), dw = 1 / sw, L = N.signals(P, nuc); return { ...N.synth(L, n, dw), n, dw, sw, sf, nuc, o1: P.o1p, L }; };
  N.shimmed = function (S, P) { const g = N.shimDecay(P, S.nuc, S.n, S.dw), n = S.n, re = new Float64Array(n), im = new Float64Array(n); let pk = 0; for (let i = 0; i < n; i++) { const u = i / g.st, j = floor(u), f = u - j, a = g.re[j] + (g.re[j + 1] - g.re[j]) * f, b = g.im[j] + (g.im[j + 1] - g.im[j]) * f; re[i] = S.re[i] * a - S.im[i] * b; im[i] = S.re[i] * b + S.im[i] * a; if (i < 400) pk = max(pk, abs(re[i]), abs(im[i])); } return { ...S, re, im, pk }; };
  /* 自动增益：使最强的一点用到量程的 60% */
  N.autoRG = (pk, nuc) => { const v = (0.6 * N.HW.full * (nuc === 'C' ? 90 : 1)) / max(pk, 1e-6), S = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 45, 64, 90, 128, 181, 203]; return S.filter((q) => q <= v).pop() || 0.25; };
  /* 噪声的随机行走：依次给出累加 k 次后的噪声，k 逐步增大时前后相承 */
  N.Noise = class { constructor(n, seed = 1) { this.n = n; this.re = new Float64Array(n); this.im = new Float64Array(n); this.k = 0; this.r = N.rng(seed * 9973 + 5); }
    to(k) { if (k <= this.k) return this; const g = gauss(), M = g.length - 1, s = sqrt(k - this.k), a = floor(this.r() * M), b = floor(this.r() * M), u = this.r() < 0.5 ? s : -s; for (let i = 0; i < this.n; i++) { this.re[i] += u * g[(a + i) & M]; this.im[i] += s * g[(b + i) & M]; } this.k = k; return this; } };
  /* 累加 k 次并取平均。增益过高时每次都在同一处削顶 */
  N.acquire = function (S, P, noise, rg, k = P.ns) {
    const { n } = S, re = new Float64Array(n), im = new Float64Array(n), s = N.sigma(P, S.nuc, rg) / k, lim = (N.HW.full * (S.nuc === 'C' ? 90 : 1)) / rg; let clip = 0; noise.to(k); const cyc = k % 4 === 0, iq = P.df === false ? (cyc ? 2e-4 : 0.012) : 0, dc = P.df === false && !cyc ? 0.006 * S.pk + 3 * N.sigma(P, S.nuc, rg) / sqrt(n) : 0;
    for (let i = 0; i < n; i++) { let a = S.re[i], b = S.im[i]; if (a > lim) { a = lim; clip++; } else if (a < -lim) { a = -lim; clip++; } if (b > lim) { b = lim; clip++; } else if (b < -lim) { b = -lim; clip++; } if (iq) { const t = a + iq * a; b = b - iq * b; a = t; } re[i] = a + dc + noise.re[i] * s; im[i] = b + dc * 0.6 + noise.im[i] * s; }
    return { ...S, re, im, k, rg, clip: clip > 3, sigma: s * sqrt(k) };
  };

  /* ---------- 处理 ---------- */
  N.window = function (V, n, dw) { const w = new Float64Array(n), T = n * dw; for (let i = 0; i < n; i++) { const t = i * dw; w[i] = V.win === 'none' ? 1 : V.win === 'sine' ? cos((PI / 2) * (t / T)) : V.win === 'gm' ? exp(PI * abs(V.lb) * t - (PI * abs(V.lb) * t * t) / (2 * max(0.02, V.gb) * T)) : exp(-PI * V.lb * t); } return w; };
  /* 返回频率递增的复谱；x 轴由载频与谱宽换算成 ppm */
  N.transform = function (F, V) { const { n, dw } = F; let M = 256; while (M < n) M *= 2; const z = V.zf === undefined ? 1 : V.zf; M = min(262144, M << z); const re = new Float64Array(M), im = new Float64Array(M), w = N.window(V, n, dw); let s2 = 0; for (let i = 0; i < n; i++) { const c = (i ? 1 : 0.5) * w[i]; re[i] = F.re[i] * c; im[i] = F.im[i] * c; s2 += w[i] * w[i]; } N.fft(re, im); const h = M / 2, R = new Float64Array(M), I = new Float64Array(M); for (let i = 0; i < M; i++) { const j = (i + h) % M; R[i] = re[j] * dw; I[i] = im[j] * dw; } return { re: R, im: I, M, df: F.sw / M, x0: F.o1 - F.sw / 2 / F.sf, dx: F.sw / F.sf / M, sf: F.sf, sw: F.sw, nuc: F.nuc, noise: F.sigma * sqrt(s2) * dw, k: F.k, clip: F.clip, rg: F.rg }; };
  const rms = (y, m = 64) => { const n = y.length, b = floor(n / m), L = []; for (let i = 0; i < m; i++) { let s = 0, q = 0; for (let j = i * b; j < (i + 1) * b; j++) { s += y[j]; q += y[j] * y[j]; } s /= b; L.push(sqrt(max(0, q / b - s * s))); } L.sort((a, b) => a - b); return L[floor(m * 0.2)] * 1.04; };
  N.rms = rms;
  /* 自动相位：色散型峰的两翼按 1/Δν 缓慢下降，使谱线绝对值的总和变大；取这个总和最小的零级与一级相位。
   * 一级相位主要由脉冲后的空隙时间决定，仪器已知，偏离它越远代价越大。相位只能定到 180°，正负由仪器已知的接收相位定，因此 DEPT 的负峰、反转恢复的倒峰都保留符号 */
  N.autoPhase = function (S) {
    const { re, im, M } = S, p1 = -360 * S.sw * N.HW.de, p0 = -N.HW[S.nuc].ph; let mx = 0, at = 0; for (let i = 0; i < M; i++) { const m = re[i] * re[i] + im[i] * im[i]; if (m > mx) { mx = m; at = i; } } const th = max(4 * S.noise, 3e-4 * sqrt(mx)) ** 2, L = []; for (let i = 0; i < M; i++) if (re[i] * re[i] + im[i] * im[i] > th) L.push(i); if (L.length < 6) return { ph0: p0, ph1: p1 };
    const st = max(1, floor(L.length / 8000)), n = floor(L.length / st), a = new Float64Array(n), b = new Float64Array(n), x = new Float64Array(n), xp = at / M - 0.5; for (let i = 0; i < n; i++) { const j = L[i * st], u = j / M - 0.5, f = (p0 + p1 * u) * RAD, c = cos(f), d = sin(f); a[i] = re[j] * c - im[j] * d; b[i] = re[j] * d + im[j] * c; x[i] = u - xp; }
    const cost = (q0, q1) => { let s = 0; const u0 = q0 * RAD, u1 = q1 * RAD; for (let i = 0; i < n; i++) { const f = u0 + u1 * x[i]; s += abs(a[i] * cos(f) - b[i] * sin(f)); } return s * (1 + 1e-4 * q1 * q1); }, gold = (f, c, w) => { let l = c - w, h = c + w, p = h - 0.618034 * (h - l), q = l + 0.618034 * (h - l), fp = f(p), fq = f(q); for (let k = 0; k < 9; k++) { if (fp < fq) { h = q; q = p; fq = fp; p = h - 0.618034 * (h - l); fp = f(p); } else { l = p; p = q; fp = fq; q = l + 0.618034 * (h - l); fq = f(q); } } return (l + h) / 2; };
    let q0 = 0, q1 = 0, w = 1; for (let k = 0; k < 6; k++) { q0 = gold((v) => cost(v, q1), q0, 20 * w); q1 = gold((v) => cost(q0, v), q1, 40 * w); w *= 0.5; } return { ph0: p0 + q0 - q1 * xp, ph1: p1 + q1 };
  };
  N.phase = function (S, ph0, ph1) { const { re, im, M } = S, y = new Float64Array(M), q = new Float64Array(M), d = (ph1 / M) * RAD, c1 = cos(d), s1 = sin(d); let a = (ph0 - ph1 / 2) * RAD, c = cos(a), s = sin(a); for (let i = 0; i < M; i++) { if (i % 1024 === 0) { a = (ph0 - ph1 / 2) * RAD + d * i; c = cos(a); s = sin(a); } y[i] = re[i] * c - im[i] * s; q[i] = re[i] * s + im[i] * c; const t = c * c1 - s * s1; s = c * s1 + s * c1; c = t; } return { y, q }; };
  /* 基线：把谱分成小段，取没有信号的段，用五次多项式拟合 */
  N.baseline = function (y, sg) { const n = y.length, m = 256, b = n / m, X = [], Y = []; for (let i = 0; i < m; i++) { let s = 0, q = 0; for (let j = i * b; j < (i + 1) * b; j++) { s += y[j]; q += y[j] * y[j]; } s /= b; const sd = sqrt(max(0, q / b - s * s)); X.push((2 * (i + 0.5)) / m - 1); Y.push([s, sd]); } const d = Y.map((v) => v[1]).sort((a, b) => a - b)[floor(m * 0.3)], ok = Y.map((v) => v[1] < 1.5 * max(d, sg * 0.8)); let c = null; for (let it = 0; it < 4; it++) { const I = X.map((_, i) => i).filter((i) => ok[i]); if (I.length < 24) return null; const K = 6, A = Array.from({ length: K }, () => new Float64Array(K + 1)); for (const i of I) { const p = [1]; for (let k = 1; k < K; k++) p.push(p[k - 1] * X[i]); for (let r = 0; r < K; r++) { for (let k = 0; k < K; k++) A[r][k] += p[r] * p[k]; A[r][K] += p[r] * Y[i][0]; } } c = N.solve(A); let s = 0; const v = (x) => c.reduceRight((a, q) => a * x + q, 0); for (const i of I) s += (Y[i][0] - v(X[i])) ** 2; s = sqrt(s / I.length); let ch = false; for (const i of I) if (abs(Y[i][0] - v(X[i])) > 2.5 * s) { ok[i] = false; ch = true; } if (!ch) break; } const o = new Float64Array(n); for (let i = 0; i < n; i++) { const x = (2 * (i + 0.5)) / n - 1; o[i] = y[i] - c.reduceRight((a, q) => a * x + q, 0); } return o; };
  N.solve = (A) => { const n = A.length; for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (abs(A[j][i]) > abs(A[p][i])) p = j; [A[i], A[p]] = [A[p], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k]; } } return A.map((r, i) => r[n] / r[i]); };
  /* V：win lb gb zf；auto 为真时自动定相，否则用 V.ph0、V.ph1；blc 基线校正；定标以 TMS（或 TSP）为零 */
  N.process = function (F, V) {
    const S = N.transform(F, V), ph = V.auto === false ? { ph0: V.ph0, ph1: V.ph1 } : N.autoPhase(S), p = N.phase(S, ph.ph0, ph.ph1), sg = max(S.noise, 1e-9), y = (V.blc !== false && N.baseline(p.y, sg)) || p.y; let shift = 0; const i0 = round((0 - S.x0) / S.dx), w = round(0.12 / S.dx); if (V.ref !== false && i0 > w && i0 < S.M - w) { let m = i0; for (let i = i0 - w; i <= i0 + w; i++) if (y[i] > y[m]) m = i; if (y[m] > 7 * sg) shift = -(S.x0 + S.dx * (m + vertex(y, m))); }
    return { ...S, y, q: p.q, ...ph, shift, x0: S.x0 + shift, sg };
  };
  const vertex = (y, i) => { const a = y[i - 1], b = y[i], c = y[i + 1], d = a - 2 * b + c; return d ? clamp((a - c) / (2 * d), -0.5, 0.5) : 0; };
  N.xAt = (S, i) => S.x0 + S.dx * i; N.iAt = (S, x) => clamp(round((x - S.x0) / S.dx), 0, S.M - 1);

  /* ---------- 分析 ---------- */
  N.peaks = function (S, { k = 5, neg = false } = {}) {
    const { y, M, sg } = S; let tp = 0; for (let i = 0; i < M; i++) tp = max(tp, abs(y[i])); const th = max(k * sg, 4e-4 * tp) /* 强峰附近的微小起伏不算峰 */, gap = max(1, round(0.35 / S.df)), out = []; for (let i = 2; i < M - 2; i++) { const s = y[i] < 0 ? -1 : 1; if (s < 0 && !neg) continue; const v = y[i] * s; if (v < th || v < y[i - 1] * s || v <= y[i + 1] * s) continue; let ok = true; for (let j = 1; j <= gap && ok; j++) if (y[i - j] * s > v || y[i + j] * s > v) ok = false; if (!ok) continue;
      let lo = v, a = i, b = i, L = v, R = v; while (a > 0 && y[a] * s <= v && i - a < 4000) { L = min(L, y[a] * s); a--; } while (b < M - 1 && y[b] * s <= v && b - i < 4000) { R = min(R, y[b] * s); b++; } lo = max(L, R); if (v - lo < max((lo > 4 * sg ? 7.5 : 3.4) * sg, 0.03 * v)) continue; const d = vertex(y, i); let l = i, r = i; while (l > 0 && y[l] * s > v / 2) l--; while (r < M - 1 && y[r] * s > v / 2) r++; out.push({ i, x: S.x0 + S.dx * (i + d), h: y[i], w: (r - l - 1) * S.df, snr: v / (2 * sg) }); }
    /* 紧挨着强峰、高度不到其 1.8% 的小峰多半是卫星峰或旋转边带，另作标记，不参与积分分段与裂分分析 */
    const near = 130 / S.df; for (const p of out) p.minor = out.some((q) => abs(q.i - p.i) < near && abs(p.h) < 0.018 * abs(q.h)); return out.reverse();
  };
  /* 给每个实测峰找到对应的理论谱线，得到归属 */
  N.assign = function (S, P, pk) { const nuc = S.nuc, L = N.lines(P, nuc).L, sf = S.sf, tol = max(1.2, 3 * S.df); const F = L.map((q) => ({ x: q.f / sf + (S.shift ? 0 : 0), q })).sort((a, b) => a.x - b.x); for (const p of pk) { const t = max(tol, p.w * 0.8) / sf, by = new Map(); let sat = 0, all = 0; for (const { x, q } of F) if (abs(x - p.x) < t) { all += abs(q.a); if (q.sat) sat += abs(q.a); for (const [k, v] of q.c) by.set(k, (by.get(k) || 0) + abs(v)); } p.g = [...by].sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0.12 * all).map((v) => v[0]); p.sat = all > 0 && sat > 0.6 * all; } return pk; };

  /* 积分分段：相距不到 19 Hz 的峰归为一组 */
  N.regions = function (S, P, pk) {
    const st = N.sites(P).H, T = N.lines(P, 'H').L, sf = S.sf, L = pk.filter((p) => !p.sat && !p.minor && p.h > 0), out = [], sv = (k) => /^(sol|water|tms)$/.test(st[k].kind), own = L.filter((p) => p.g.some((k) => !sv(k))); const kin = (p) => (p.g.length && p.g.every(sv) && !own.some((q) => abs(q.x - p.x) * sf < 12) ? st[p.g[0]].kind : ''); for (const p of L) { const k = kin(p), q = out[out.length - 1]; if (q && (q.lo - p.x) * sf < (k === q.kind ? 19 : 3) && k === q.kind) { q.lo = p.x; q.pk.push(p); } else out.push({ hi: p.x, lo: p.x, pk: [p], kind: k }); }
    let mx = 0; for (const r of out) { r.top = max(...r.pk.map((p) => p.h)); if (!r.kind) mx = max(mx, r.top); } const keep = out.filter((r) => r.kind || (r.top > 0.006 * mx && r.pk.some((p) => p.g.length || p.snr > 8))); keep.forEach((r, i) => { const a = keep[i - 1], b = keep[i + 1], m = max(22, 9 * max(...r.pk.map((p) => p.w))) / sf; r.a = min(r.hi + m, a ? (r.hi + a.lo) / 2 : 1e9); r.b = max(r.lo - m, b ? (r.lo + b.hi) / 2 : -1e9); let s = 0; const i0 = N.iAt(S, r.b), i1 = N.iAt(S, r.a); for (let j = i0; j <= i1; j++) s += S.y[j]; r.I = s * S.df; r.i0 = i0; r.i1 = i1; r.mid = (r.hi + r.lo) / 2; { /* 强耦合会让相邻基团在个别弱线中占一小份：自身强度落在本段不足 15% 的不算归属 */ const f = (k) => { let s = 0, t = 0; for (const q of T) for (const [j, v] of q.c) if (j === k) { t += abs(v); if (q.f / sf > r.b && q.f / sf < r.a) s += abs(v); } return s / (t || 1); }; r.g = [...new Set(r.pk.flatMap((p) => p.g))].filter((k) => sv(k) || f(k) > 0.15); } r.mix = !r.kind && r.g.some(sv); }); return keep;
  };
  /* 把积分值化成最简整数比：逐个假定某一组是 1、2、3…个氢，取偏差最小的 */
  N.ratio = function (R) { const L = R.filter((r) => !r.kind && r.I > 0), mx = max(...L.map((r) => r.I), 0), pure = L.filter((r) => r.I > 0.03 * mx && !r.mix), big = pure.length ? pure : L; let best = null; for (const r of big) for (let n = 1; n <= 9; n++) { const s = n / r.I; let e = 0, tot = 0, bad = 0; for (const q of big) { const v = q.I * s, k = max(1, round(v)), d = abs(v - k) / (0.4 + 0.12 * k); e += d; bad = max(bad, d); tot += v; } const c = e / big.length + 0.35 * bad + 0.007 * tot; if (!best || c < best.c) best = { c, s }; } return best ? best.s : 1; };

  const NAME = ['单峰', '双重峰', '三重峰', '四重峰', '五重峰', '六重峰', '七重峰', '八重峰', '九重峰'], AB = ['s', 'd', 't', 'q', 'quint', 'sext', 'sept', 'oct', 'non'];
  /* 一级多重峰：用不超过三个耦合常数去套观测到的峰位与强度，取偏差最小的样式；套不上则记为 m。
   * hint 为 [已知的耦合级 [[J, 个数]…], 该段所有可能的 J]：先按已知耦合去套，套出的 J 若与已知值对不上也记为 m */
  N.pattern = function (r, sf, hint) {
    const L = r.pk.filter((p) => p.h > 0).map((p) => ({ f: p.x * sf, h: p.h, w: p.w })).sort((a, b) => a.f - b.f), n = L.length; let w = max(...L.map((p) => p.w)); if (n === 1) return { ab: w > 6 ? 'br s' : 's', name: w > 6 ? '宽单峰' : '单峰', J: [] }; const top = max(...L.map((p) => p.h)), M2 = L.filter((p) => p.h > 0.35 * top); if (n > 2 && M2.length === 2 && M2[0].h + M2[1].h > 0.62 * L.reduce((a, p) => a + p.h, 0) && min(M2[0].h, M2[1].h) > 0.6 * top) { const d = M2[1].f - M2[0].f; if (d > 5 && L.every((p) => p.f > M2[0].f - 4 && p.f < M2[1].f + 4)) return { ab: 'd', name: '双重峰（AA′XX′）', J: [d], aa: true }; } if (n > 16) return { ab: 'm', name: '多重峰', J: [] };
    /* 靠得很近的两条线，半高宽会连成一片，改用最小线宽与线距估计 */ w = min(...L.map((p) => p.w), ...L.slice(1).map((p, i) => max(0.45, 0.8 * (p.f - L[i].f)))); const sum = L.reduce((a, p) => a + p.h, 0), F = L.map((p) => p.f), c0 = L.reduce((a, p) => a + p.f * p.h, 0) / sum, tol = max(0.35, 0.22 * w), dif = [...new Set(F.slice(1).map((f) => round((f - F[0]) * 20) / 20).concat(F.slice(1).map((f, i) => round((f - F[i]) * 20) / 20)))].filter((d) => d > 0.5 && d < 25), mid = (F[0] + F[n - 1]) / 2, span = F[n - 1] - F[0]; let best = null;
    const test = (ns, Js) => { for (let i = 1; i < Js.length; i++) if (Js[i] > Js[i - 1] - 0.3) return; const m = N.multiplet(Js.map((J, i) => [J, ns[i]])); const g = []; for (const [f, a] of m) { const q = g[g.length - 1]; if (q && f - q[0] / q[1] < 0.75 * max(0.7, w)) { q[0] += f * a; q[1] += a; } else g.push([f * a, a]); } const T = g.map(([f, a]) => [f / a, a]), top = max(...T.map((t) => t[1])), vis = T.filter((t) => t[1] > (0.16 * top * min(1, 8 / (L.reduce((a, p) => max(a, p.h), 0) / min(...L.map((p) => p.h)))) || 0)); let e = 0, hit = 0; const used = new Set(); for (const [f, a] of T) { let k = -1, d = 1e9; for (let i = 0; i < n; i++) { const q = abs(F[i] - mid - f); if (q < d) { d = q; k = i; } } if (d < 2.2 * tol) { if (used.has(k)) e += 0.5; used.add(k); hit++; e += (d / tol) ** 2 * 0.12 + abs(L[k].h / sum - a) * 3; } else e += a * 9; } e += (n - used.size) * 1.3 + 0.22 * ns.length + 0.03 * ns.reduce((a, b) => a + b, 0); if (abs((T[T.length - 1][0] - T[0][0]) - span) > 2.2 * tol && ns[0] < 5) e += 0.8; if (!best || e < best.e) best = { e, ns, Js }; };
    for (let k = 1; k <= 8; k++) if (k + 1 >= n && k + 1 <= n + 2) { const J = n > 1 ? span / (n - 1) : 0; test([k], [J]); } for (const a of dif) for (const b of dif) if (a > b) for (const [p, q] of [[1, 1], [1, 2], [2, 1], [1, 3], [3, 1], [2, 2], [2, 3], [3, 2]]) if ((p + 1) * (q + 1) >= n * 0.8) test([p, q], [a, b]); if (n > 4 && n <= 8) for (const a of dif) for (const b of dif) for (const c of dif) if (a > b && b > c && a + b + c < span + 3 * tol && a + b + c > span - 3 * tol) test([1, 1, 1], [a, b, c]);
    const lim = 1.15 + 0.12 * n; if (hint) { const free = best, [lv, all] = hint; best = null; for (let m = lv.length; m > 0; m--) test(lv.slice(0, m).map((q) => q[1]), lv.slice(0, m).map((q) => q[0])); if (!best || best.e > lim) best = free && free.Js.every((J, i) => all.filter((v) => abs(v - J) < 0.7 + 0.03 * J).length >= free.ns[i]) ? free : null; else { const s = best.Js; /* 用实测的总宽修正 */ const d = abs(best.Js.reduce((a, J, i) => a + J * best.ns[i], 0) - span); if (d < 1.5 && s.length === 1) best = { ...best, Js: [span / best.ns[0]] }; } } if (!best || best.e > lim) return { ab: 'm', name: '多重峰', J: [] }; const { ns, Js } = best; return { ab: ns.length > 1 ? ns.map((k) => AB[k]).join('') : AB[ns[0]], name: ns.length > 2 ? '多级裂分' : ns.length > 1 ? (ns.map((k) => AB[k]).join('') === 'dd' ? '双二重峰' : '两级裂分') : NAME[ns[0]], J: Js, ns, e: best.e };
  };

  /* 已知结构的纯物质：以一组单独出峰、不含活泼氢的信号定标，积分即氢的个数；混合物与未知样仍由最简整数比定标 */
  const calib = (R, P) => { const S = N.samples[P.sample], st = N.sites(P); if (S.hide || S.c.length > 1) return 0; let b = null; for (const r of R) { if (r.kind || r.mix || !(r.I > 0)) continue; const G = r.g.map((k) => st.H[k]).filter((g) => g && g.c && !g.x); if (!G.length || G.some((g) => g.ex) || (st.sys.some((q) => q.k) && G.length > 1)) continue; const n = G.reduce((a, g) => a + g.n * g.m, 0); if (R.some((q) => q !== r && !q.kind && q.g.some((k) => r.g.includes(k)))) continue; if (!b || n > b.n) b = { n, I: r.I }; } return b ? b.n / b.I : 0; };
  const hintOf = (r, P) => {
    const st = N.sites(P), G = r.g.map((k) => st.H[k]).filter((g) => g && g.c && !g.x && !g.gone), all = [], irr = P.prog === 'zghd' ? (g) => abs(g.d - P.irr) * P.B < 40 : () => false; let lv = []; G.forEach((g, n) => { const s = st.sys.find((q) => q.idx.includes(g.k)), L = []; if (!s) return; s.idx.forEach((k, j) => { const h = st.H[k], J = abs(s.J[g.i][j]); if (k === g.k || h.gone || !(J >= 0.5) || irr(h)) return; for (let c = 0; c < h.n; c++) all.push(J); const q = L.find((v) => abs(v[0] - J) < 0.7); if (q) { q[0] = (q[0] * q[1] + J * h.n) / (q[1] + h.n); q[1] += h.n; } else L.push([J, h.n]); }); if (!n) lv = L.sort((a, b) => b[0] - a[0]).slice(0, 4); }); return [new Set(G.map((g) => g.lab)).size > 1 ? [] : lv, all];
  };
  N.analyze = function (S, P, { k = 5 } = {}) {
    const dept = N.isDept(P.prog) || P.prog === 't1ir', pk = N.assign(S, P, N.peaks(S, { k, neg: dept })), o = { pk, R: [], s: 1 }; if (S.nuc === 'H') { o.R = N.regions(S, P, pk); o.s = calib(o.R, P) || N.ratio(o.R); for (const r of o.R) r.m = r.kind ? { ab: '', J: [] } : N.pattern(r, S.sf, hintOf(r, P)); } const top = pk.filter((p) => !p.g.length || !/^(sol|water|tms)$/.test((S.nuc === 'H' ? N.sites(P).H : N.sites(P).C)[p.g[0]].kind)).reduce((a, p) => (abs(p.h) > abs(a ? a.h : 0) ? p : a), null); o.top = top; o.snr = top ? top.snr : 0; return o;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
