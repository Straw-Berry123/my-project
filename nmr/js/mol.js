/* 分子：解析 SMILES，按键长、键角、共平面与构型搭出三维结构，再由核间距和转动相关时间算出弛豫时间与 NOE。
 * 结构只求键长、键角、构型合理，不是最优构象。可在 Node 中直接调用。坐标单位 Å。 */
(function (g) {
  const N = (g.NMR = g.NMR || {}), { sqrt, exp, cos, sin, PI, abs, max, min, hypot } = Math, RAD = PI / 180;
  const MASS = { H: 1.008, D: 2.014, C: 12.011, N: 14.007, O: 15.999, F: 18.998, P: 30.974, S: 32.06, Cl: 35.45, Br: 79.904, Si: 28.085 }, VAL = { C: 4, N: 3, O: 2, F: 1, P: 5, S: 2, Cl: 1, Br: 1, Si: 4 };

  /* 支持有机子集、方括号原子、环、支链、双键顺反与 @ 手性 */
  N.parse = function (src) {
    const A = [], B = [], st = [], ring = {}, up = []; let prev = -1, bond = 0, dir = 0, i = 0;
    const link = (a, b, o) => { const e = { a, b, o: o || (A[a].ar && A[b].ar ? 1.5 : 1) }; B.push(e); A[a].nb.push(e); A[b].nb.push(e); return e; }, add = (o) => { A.push({ el: 'C', ar: false, h: -1, q: 0, nb: [], ord: [], ...o }); const k = A.length - 1; if (prev >= 0) { const e = link(prev, k, bond); if (dir) e.dir = [prev, k, dir]; A[prev].ord.push(k); A[k].ord.unshift(prev); } if (o.h && o.chi) A[k].ord.push('H'); prev = k; bond = 0; dir = 0; };
    while (i < src.length) {
      const c = src[i]; if (c === '(') { st.push(prev); i++; } else if (c === ')') { prev = st.pop(); i++; } else if ('-=#'.includes(c)) { bond = { '-': 1, '=': 2, '#': 3 }[c]; i++; } else if (c === '/' || c === '\\') { dir = c === '/' ? 1 : -1; i++; } else if (c === '.') { prev = -1; i++; }
      else if (c === '[') { const e = src.indexOf(']', i), m = src.slice(i + 1, e).match(/^(\d*)([A-Z][a-z]?|[cnos])(@{0,2})(H\d*)?([+-]\d*)?$/); if (!m) throw new Error('无法识别 ' + src.slice(i, e + 1)); const ar = /^[a-z]/.test(m[2]); add({ el: ar ? m[2].toUpperCase() : m[2], ar, h: m[4] ? +(m[4].slice(1) || 1) : 0, chi: m[3] ? (m[3] === '@' ? -1 : 1) : 0, q: m[5] ? +(m[5] + (m[5].length === 1 ? '1' : '')) : 0, iso: +m[1] || 0 }); i = e + 1; }
      else if (/\d/.test(c)) { if (ring[c]) { const [a, o, at] = ring[c]; link(a, prev, bond || o); A[a].ord[at] = prev; A[prev].ord.push(a); delete ring[c]; } else { ring[c] = [prev, bond, A[prev].ord.length]; A[prev].ord.push(-1); } bond = 0; i++; }
      else { const two = src.slice(i, i + 2), el = /^(Cl|Br|Si)$/.test(two) ? two : c; if (/^[cnos]$/.test(el)) add({ el: el.toUpperCase(), ar: true }); else if (VAL[el]) add({ el }); else throw new Error('无法识别 ' + el); i += el.length; }
    }
    A.forEach((a, k) => { a.id = k; if (a.h < 0) { let v = 0; for (const b of a.nb) v += b.o === 1.5 ? 1 : b.o; if (a.ar && 'CN'.includes(a.el) && !(a.el === 'N' && a.nb.length > 2) && !a.nb.some((b) => b.o === 2)) v++; a.h = max(0, VAL[a.el] - v); } });
    const other = (e, a) => (e.a === a ? e.b : e.a), rings = [], seen = new Set();
    for (const e of B) { const p = new Map([[e.a, -1]]), Q = [e.a]; let ok = false; while (Q.length && !ok) { const u = Q.shift(); for (const b of A[u].nb) { if (b === e) continue; const w = other(b, u); if (p.has(w)) continue; p.set(w, u); if (w === e.b) { ok = true; break; } Q.push(w); } } if (!ok) continue; const r = []; let u = e.b; while (u !== -1) { r.push(u); u = p.get(u); } if (r.length > 8) continue; const key = [...r].sort((x, y) => x - y).join(); if (!seen.has(key)) { seen.add(key); rings.push(r); } }
    const heavy = A.length, hs = A.map(() => []); for (let k = 0; k < heavy; k++) for (let j = 0; j < A[k].h; j++) { A.push({ el: 'H', id: A.length, nb: [], h: 0, on: k }); link(k, A.length - 1, 1); hs[k].push(A.length - 1); }
    const cnt = {}; let M = 0; for (const a of A) { const el = a.el; cnt[el] = (cnt[el] || 0) + 1; M += MASS[el]; }
    return { A, B, rings, heavy, hs, M, cnt, other, nbr: (k) => A[k].nb.map((e) => other(e, k)), bond: (a, b) => A[a].nb.find((e) => other(e, a) === b) };
  };
  N.formula = (cnt) => ['C', 'H', ...Object.keys(cnt).filter((e) => e !== 'C' && e !== 'H').sort()].filter((e) => cnt[e]).map((e) => e + (cnt[e] > 1 ? String(cnt[e]).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]) : '')).join('');

  const LEN = { 'C-C': [1.53, 1.395, 1.34, 1.2], 'C-H': [1.09], 'H-O': [0.96], 'H-N': [1.01], 'C-O': [1.43, 1.37, 1.22], 'C-N': [1.47, 1.34, 1.29, 1.16], 'N-O': [1.36, 1.3, 1.22], 'C-F': [1.35], 'C-Cl': [1.77], 'C-Br': [1.94], 'O-P': [1.58, 1.5, 1.46], 'C-Si': [1.87], 'N-N': [1.38, 1.33], 'C-S': [1.8, 1.72] }, VDW = { H: 1.2, C: 1.7, N: 1.55, O: 1.5, F: 1.45, P: 1.8, S: 1.8, Cl: 1.75, Br: 1.85, Si: 2.0 };
  N.vdw = VDW; N.mass = MASS;

  function rng(s) { return () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  N.rng = rng;

  /* 三维结构：从随机坐标出发，用带动量的梯度法同时满足各项几何约束；换几个起点，取残差最小的一个 */
  N.build = function (mol, seeds = 24) {
    const { A, B, rings, nbr, bond } = mol, n = A.length, sp2 = A.map((a, k) => a.ar || a.nb.some((e) => e.o === 2) || (a.el === 'N' && nbr(k).some((j) => A[j].ar || A[j].nb.some((e) => e.o === 2 && A[mol.other(e, j)].el === 'O')))), sp = A.map((a) => a.nb.some((e) => e.o === 3) || a.nb.filter((e) => e.o === 2).length > 1 && a.el === 'C'), inR = (...k) => rings.filter((r) => k.every((q) => r.includes(q)));
    const conj = (a, b) => (sp2[a] || A[a].el === 'O') && (sp2[b] || A[b].el === 'O') && (sp2[a] || sp2[b]) && A[a].el !== 'P' && A[b].el !== 'P', D = [], V = [], done = new Set(), pk = (a, b) => min(a, b) * n + max(a, b), put = (a, b, r, k) => { if (a === b || done.has(pk(a, b))) return; done.add(pk(a, b)); D.push([a, b, r, k]); };
    const len = (a, b) => { const e = bond(a, b), L = LEN[[A[a].el, A[b].el].sort().join('-')] || [1.6, 1.5, 1.4, 1.3], i = { 1: 0, 1.5: 1, 2: 2, 3: 3 }[e.o]; if (i === 0 && conj(a, b) && L[1]) return A[a].el === 'C' && A[b].el === 'C' ? 1.48 : L[1]; return L[min(i, L.length - 1)]; }; for (const e of B) put(e.a, e.b, len(e.a, e.b), 1);
    const angle = (a, c, b) => { const R = inR(a, c, b).sort((x, y) => x.length - y.length)[0]; if (R) { if (R.length === 3) return 60; if (R.length === 4) return 90; if (R.length === 5) return sp2[c] || rings.some((r) => r === R && r.filter((k) => sp2[k]).length > 3) ? 108 : 105; return sp2[c] ? 120 : 111; } if (sp[c]) return 180; const f = inR(c).find((r) => r.length === 5 && sp2[c] && (r.includes(a) || r.includes(b))); if (f) return 126; const f3 = inR(c).find((r) => r.length === 3); if (f3) return 117; return sp2[c] ? 120 : A[c].el === 'O' ? 112 : 109.5; };
    for (let c = 0; c < n; c++) { const L = nbr(c); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const x = len(c, L[i]), y = len(c, L[j]), t = angle(L[i], c, L[j]) * RAD; put(L[i], L[j], sqrt(x * x + y * y - 2 * x * y * cos(t)), 0.7); } if (L.length === 3 && sp2[c]) V.push([c, ...L, 0, 1.2]); if (A[c].chi) { const o = A[c].ord.map((q) => (q === 'H' ? mol.hs[c][0] : q)), all = o.length === 4 ? o : [...o, ...L.filter((q) => !o.includes(q))]; if (all.length === 4) V.push([c, all[1], all[2], all[3], A[c].chi * 1.3, 2.5]); } }
    for (const r of rings) if (r.length === 6 && r.filter((k) => !sp2[k]).length > 4) for (let i = 0; i < 3; i++) put(r[i], r[i + 3], 2.95, 2); // 饱和六元环取椅式
    /* 双键与共轭单键两侧共平面，并定下顺反 */
    for (const e of B) { const { a, b } = e; if (A[a].el === 'H' || A[b].el === 'H') continue; const dbl = e.o >= 1.5, amide = !dbl && conj(a, b); if (!dbl && !amide) continue; const La = nbr(a).filter((q) => q !== b), Lb = nbr(b).filter((q) => q !== a), ring = inR(a, b).length; for (const p of La) for (const q of Lb) if (p !== q && (A[p].el !== 'H' || A[q].el !== 'H' || dbl)) V.push([a, b, p, q, 0, dbl || ring ? 0.8 : 0.35]);
      const far = (p, q, cis) => { const x = len(a, p), y = len(a, b), z = len(b, q), t1 = angle(p, a, b) * RAD, t2 = angle(a, b, q) * RAD, X = y - x * cos(t1) - z * cos(t2), Y = cis ? x * sin(t1) - z * sin(t2) : x * sin(t1) + z * sin(t2); put(p, q, hypot(X, Y), 0.5); }, dA = La.map((q) => [q, bond(a, q).dir]).find((q) => q[1]), dB = Lb.map((q) => [q, bond(b, q).dir]).find((q) => q[1]);
      if (e.o === 2 && dA && dB) { const s = (d, at) => (d[1][1] === at ? -d[1][2] : d[1][2]); far(dA[0], dB[0], s(dA, a) === s(dB, b)); } else if (amide && !ring) { const o = (L, k) => L.find((q) => A[q].el === 'O' && bond(k, q).o === 2), oa = o(La, a), ob = o(Lb, b), Oa = A[a].el !== 'C' ? La.find((q) => A[q].el !== 'H') : undefined, Ob = A[b].el !== 'C' ? Lb.find((q) => A[q].el !== 'H') : undefined; if (oa !== undefined && Ob !== undefined) far(oa, Ob, true); else if (ob !== undefined && Oa !== undefined) far(Oa, ob, true); } }
    /* 不成键的原子互相排斥；sp³–sp³ 键两端相隔三键的原子，间距不小于邻位交叉时的数值，于是单键自然取交叉式 */
    const near = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) near[i * n + j] = done.has(pk(i, j)) ? 0 : (VDW[A[i].el] + VDW[A[j].el]) * 0.98;
    for (const e of B) for (const p of nbr(e.a)) for (const q of nbr(e.b)) { if (p === e.b || q === e.a || p === q) continue; const k = min(p, q) * n + max(p, q); if (!near[k]) continue; if (sp2[e.a] || sp2[e.b]) { near[k] = min(near[k], (VDW[A[p].el] + VDW[A[q].el]) * 0.78); continue; } const x = len(e.a, p), y = len(e.a, e.b), z = len(e.b, q), t1 = angle(p, e.a, e.b) * RAD, t2 = angle(e.a, e.b, q) * RAD, u = x * sin(t1), w = z * sin(t2), X = y - x * cos(t1) - z * cos(t2); near[k] = sqrt(X * X + u * u + w * w - 2 * u * w * cos(56 * RAD)); }
    const pairs = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (near[i * n + j]) pairs.push([4 * i, 4 * j, near[i * n + j]]);
    /* 坐标取四维，后段再把第四维压到零：构型不对的中心可以借道翻转，不会卡在错误的手性里 */
    const G = new Float64Array(4 * n), run = (seed) => {
      const R = rng(seed * 7919 + 13), X = new Float64Array(4 * n), v = new Float64Array(4 * n), box = 1.5 * Math.cbrt(n); for (let i = 0; i < 4 * n; i++) X[i] = (R() - 0.5) * 2 * box; let E = 0;
      const pull = (i, j, f, x, y, z, w) => { G[i] += f * x; G[i + 1] += f * y; G[i + 2] += f * z; G[i + 3] += f * w; G[j] -= f * x; G[j + 1] -= f * y; G[j + 2] -= f * z; G[j + 3] -= f * w; };
      for (let it = 0; it < 900; it++) {
        G.fill(0); E = 0; const soft = it < 200 ? 0.1 : it < 420 ? 0.4 : 1, k4 = it < 250 ? 0.005 : min(1, 0.005 * 1.03 ** (it - 250));
        for (const [a, b, r, k] of D) { const i = 4 * a, j = 4 * b, x = X[i] - X[j], y = X[i + 1] - X[j + 1], z = X[i + 2] - X[j + 2], w = X[i + 3] - X[j + 3], d = sqrt(x * x + y * y + z * z + w * w) + 1e-9; E += k * (d - r) ** 2; pull(i, j, (2 * k * (d - r)) / d, x, y, z, w); }
        for (const [i, j, r] of pairs) { const x = X[i] - X[j]; if (x > r || x < -r) continue; const y = X[i + 1] - X[j + 1], z = X[i + 2] - X[j + 2], w = X[i + 3] - X[j + 3], d2 = x * x + y * y + z * z + w * w; if (d2 >= r * r) continue; const d = sqrt(d2) + 1e-6, k = 0.3 * soft; E += k * (r - d) ** 2; pull(i, j, (-2 * k * (r - d)) / d, x, y, z, w); }
        for (const [c0, p0, q0, s0, t, k] of V) {
          const c = 4 * c0, p = 4 * p0, q = 4 * q0, s = 4 * s0, cx = X[c], cy = X[c + 1], cz = X[c + 2], a0 = X[p] - cx, a1 = X[p + 1] - cy, a2 = X[p + 2] - cz, b0 = X[q] - cx, b1 = X[q + 1] - cy, b2 = X[q + 2] - cz, e0 = X[s] - cx, e1 = X[s + 1] - cy, e2 = X[s + 2] - cz, u0 = b1 * e2 - b2 * e1, u1 = b2 * e0 - b0 * e2, u2 = b0 * e1 - b1 * e0, v0 = e1 * a2 - e2 * a1, v1 = e2 * a0 - e0 * a2, v2 = e0 * a1 - e1 * a0, w0 = a1 * b2 - a2 * b1, w1 = a2 * b0 - a0 * b2, w2 = a0 * b1 - a1 * b0, vol = a0 * u0 + a1 * u1 + a2 * u2;
          let w = vol - t; if (t && w * t > 0) w = 0; const kk = k * 0.035, f = max(-4, min(4, w)) * 2 * kk; E += kk * w * w; G[p] += f * u0; G[p + 1] += f * u1; G[p + 2] += f * u2; G[q] += f * v0; G[q + 1] += f * v1; G[q + 2] += f * v2; G[s] += f * w0; G[s + 1] += f * w1; G[s + 2] += f * w2; G[c] -= f * (u0 + v0 + w0); G[c + 1] -= f * (u1 + v1 + w1); G[c + 2] -= f * (u2 + v2 + w2);
        }
        for (let i = 3; i < 4 * n; i += 4) { E += k4 * X[i] ** 2; G[i] += 2 * k4 * X[i]; }
        const lr = it < 650 ? 0.1 : 0.05, mo = it < 650 ? 0.86 : 0.8; for (let i = 0; i < 4 * n; i++) { v[i] = mo * v[i] - lr * max(-3, min(3, G[i])); X[i] += v[i]; }
      }
      return { E, X };
    };
    let best = null; for (let s = 1; s <= seeds; s++) { const r = run(s); if (!best || r.E < best.E - 1e-6) best = r; if (best.E < 0.0011 * n) break; } const X = best.X;
    /* 转到主轴方向：最长轴沿 x，最薄的方向朝向观察者 */
    const c = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < n; i++) s += X[4 * i + k]; return s / n; }), T = new Float64Array(9); for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) T[3 * a + b] += (X[4 * i + a] - c[a]) * (X[4 * i + b] - c[b]) * (A[i].el === 'H' ? 0.4 : 1); const { d: ev, V: W } = N.eigen(T, 3), ax = [0, 1, 2].sort((a, b) => ev[b] - ev[a]).map((k) => [W[k], W[3 + k], W[6 + k]]), cr = [ax[0][1] * ax[1][2] - ax[0][2] * ax[1][1], ax[0][2] * ax[1][0] - ax[0][0] * ax[1][2], ax[0][0] * ax[1][1] - ax[0][1] * ax[1][0]]; if (cr[0] * ax[2][0] + cr[1] * ax[2][1] + cr[2] * ax[2][2] < 0) ax[2] = ax[2].map((v) => -v);
    mol.E = best.E; mol.P = A.map((_, i) => ax.map((u) => u[0] * (X[4 * i] - c[0]) + u[1] * (X[4 * i + 1] - c[1]) + u[2] * (X[4 * i + 2] - c[2]))); return mol;
  };
  N.dist = (mol, a, b) => hypot(...[0, 1, 2].map((i) => mol.P[a][i] - mol.P[b][i]));
  N.dihedral = (mol, a, b, c, d) => { const s = (p, q) => p.map((v, i) => v - q[i]), x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p.reduce((t, v, i) => t + v * q[i], 0), P = mol.P, u = s(P[b], P[a]), v = s(P[c], P[b]), w = s(P[d], P[c]), n1 = x(u, v), n2 = x(v, w); return Math.atan2(dot(x(n1, n2), v) / hypot(...v), dot(n1, n2)) / RAD; };

  /* ---------- 弛豫 ---------- */
  const MU = 1e-7, HB = 1.054571817e-34, gm = (k) => N.nuc[k].g * 2e6 * PI, KCH = (MU * gm('H') * gm('C') * HB) ** 2 * 1e60, KHH = (MU * gm('H') ** 2 * HB) ** 2 * 1e60; // × Å⁻⁶ → s⁻²
  /* 转动相关时间：斯托克斯–爱因斯坦关系乘以 Gierer–Wirtz 修正（溶剂分子与溶质大小相近时，摩擦小于连续介质） */
  N.tauc = (M, sol, T, hyd = 1) => { const V = (M / 1.1 / 6.02214e23) * 1e-6 * hyd, eta = N.viscosity(sol, T), q = Math.cbrt(sol.M / sol.rho / (M * hyd / 1.1)); return ((eta * 1e-3 * V) / (N.kB * T)) / (6 * q + (1 + q) ** -3); };
  N.viscosity = (sol, T) => sol.eta * exp(((sol.Ea * 1000) / 8.314462618) * (1 / T - 1 / 298.15));
  const Jw = (w, t) => t / (1 + (w * t) ** 2);
  /* 碳：偶极–偶极（对全部氢求和）、化学位移各向异性、自旋–转动与溶解氧。返回 T1、T2 与 NOE 增强 η */
  N.relaxC = function (mol, atoms, B0, tau, { deg = false } = {}) {
    const wH = gm('H') * B0, wC = gm('C') * B0; let s = 0; for (const a of atoms) for (let k = 0; k < mol.A.length; k++) if (mol.A[k].el === 'H' && !mol.A[k].ex) { const r = N.dist(mol, a, k), own = mol.A[k].on === a && mol.hs[a].length === 3; s += r ** -6 * (own ? 0.38 : 1); } s /= atoms.length;
    const A = mol.A[atoms[0]], sp2 = A.ar || A.nb.some((e) => e.o >= 2), J = [Jw(wH - wC, tau), Jw(wC, tau), Jw(wH + wC, tau)], dd = (KCH * s * (J[0] + 3 * J[1] + 6 * J[2])) / 10, d2 = (KCH * s * (4 * Jw(0, tau) + J[0] + 3 * J[1] + 6 * Jw(wH, tau) + 6 * J[2])) / 20, sg = (KCH * s * (6 * J[2] - J[0])) / 10, csa = sp2 ? (2 / 15) * (wC * 180e-6) ** 2 * tau : 0, oth = mol.hs[atoms[0]].length === 3 ? 0.022 : 0.006, R1 = dd + csa + oth + (deg ? 0 : 0.008);
    return { T1: 1 / R1, T2: 1 / (d2 + csa * 1.17 + oth + 0.01), eta: ((gm('H') / gm('C')) * sg) / R1, dd: dd / R1 };
  };
  /* 氢：分子内偶极–偶极，加上溶解氧与分子间作用 */
  N.relaxH = function (mol, hs, B0, tau, { deg = false } = {}) {
    const w = gm('H') * B0; let s = 0; for (const a of hs) for (let k = 0; k < mol.A.length; k++) if (k !== a && mol.A[k].el === 'H' && !mol.A[k].ex) { const r = N.dist(mol, a, k), own = mol.A[k].on === mol.A[a].on && mol.hs[mol.A[a].on].length === 3; s += r ** -6 * (own ? 0.38 : 1); } s /= hs.length;
    const R1 = 0.3 * KHH * s * (Jw(w, tau) + 4 * Jw(2 * w, tau)), R2 = 0.15 * KHH * s * (3 * Jw(0, tau) + 5 * Jw(w, tau) + 2 * Jw(2 * w, tau)), o = (deg ? 0 : 0.11) + 0.03; return { T1: 1 / (R1 + o), T2: 1 / (R2 + o + 0.05) };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
