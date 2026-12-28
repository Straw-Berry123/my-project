/* 自旋体系：哈密顿量对角化、谱线强度、自旋回波类脉冲序列的密度矩阵、两点化学交换。
 * 磁等价的 n 个自旋 1/2 合成总自旋 F = n/2, n/2−1, …，各自带重数，因此 CH₃、异丙基这样的基团不会让矩阵变大，结果仍是严格的。
 * 不涉及界面，可在 Node 中直接调用。频率单位 Hz，时间单位 s。 */
(function (g) {
  const N = (g.NMR = g.NMR || {}), { sqrt, exp, cos, sin, PI, abs, max, min, round } = Math;
  /* 核素：旋磁比（MHz/T）与 TMS 处的相对频率 Ξ */
  N.nuc = { H: { g: 42.577479, xi: 1, I: 0.5, ab: 0.99985 }, C: { g: 10.708398, xi: 0.25145020, I: 0.5, ab: 0.0107 }, F: { g: 40.0776, xi: 0.94094011, I: 0.5, ab: 1 }, P: { g: 17.2515, xi: 0.40480742, I: 0.5, ab: 1 }, D: { g: 6.5359, xi: 0.15350609, I: 1, ab: 0.000115 } };
  N.clamp = (x, a, b) => max(a, min(b, x)); N.kB = 1.380649e-23; N.h = 6.62607015e-34;

  /* 实对称矩阵的本征分解：Householder 三对角化加隐式 QL。返回本征值 d 与按列存放的本征矢 V（V[i*n+k] 为第 k 个本征矢的第 i 个分量） */
  function eigen(A, n) {
    const V = Float64Array.from(A), d = new Float64Array(n), e = new Float64Array(n); if (n === 1) { d[0] = A[0]; V[0] = 1; return { d, V }; } const v = (i, j) => i * n + j;
    for (let j = 0; j < n; j++) d[j] = V[v(n - 1, j)];
    for (let i = n - 1; i > 0; i--) {
      let sc = 0, h = 0; for (let k = 0; k < i; k++) sc += abs(d[k]);
      if (sc === 0) { e[i] = d[i - 1]; for (let j = 0; j < i; j++) { d[j] = V[v(i - 1, j)]; V[v(i, j)] = 0; V[v(j, i)] = 0; } }
      else {
        for (let k = 0; k < i; k++) { d[k] /= sc; h += d[k] * d[k]; } let f = d[i - 1], q = sqrt(h); if (f > 0) q = -q; e[i] = sc * q; h -= f * q; d[i - 1] = f - q; for (let j = 0; j < i; j++) e[j] = 0;
        for (let j = 0; j < i; j++) { f = d[j]; V[v(j, i)] = f; q = e[j] + V[v(j, j)] * f; for (let k = j + 1; k <= i - 1; k++) { q += V[v(k, j)] * d[k]; e[k] += V[v(k, j)] * f; } e[j] = q; }
        f = 0; for (let j = 0; j < i; j++) { e[j] /= h; f += e[j] * d[j]; } const hh = f / (h + h); for (let j = 0; j < i; j++) e[j] -= hh * d[j];
        for (let j = 0; j < i; j++) { f = d[j]; q = e[j]; for (let k = j; k <= i - 1; k++) V[v(k, j)] -= f * e[k] + q * d[k]; d[j] = V[v(i - 1, j)]; V[v(i, j)] = 0; }
      }
      d[i] = h;
    }
    for (let i = 0; i < n - 1; i++) { V[v(n - 1, i)] = V[v(i, i)]; V[v(i, i)] = 1; const h = d[i + 1]; if (h !== 0) { for (let k = 0; k <= i; k++) d[k] = V[v(k, i + 1)] / h; for (let j = 0; j <= i; j++) { let q = 0; for (let k = 0; k <= i; k++) q += V[v(k, i + 1)] * V[v(k, j)]; for (let k = 0; k <= i; k++) V[v(k, j)] -= q * d[k]; } } for (let k = 0; k <= i; k++) V[v(k, i + 1)] = 0; }
    for (let j = 0; j < n; j++) { d[j] = V[v(n - 1, j)]; V[v(n - 1, j)] = 0; } V[v(n - 1, n - 1)] = 1; e[0] = 0;
    for (let i = 1; i < n; i++) e[i - 1] = e[i]; e[n - 1] = 0; let f = 0, t1 = 0; const eps = 2 ** -52;
    for (let l = 0; l < n; l++) {
      t1 = max(t1, abs(d[l]) + abs(e[l])); let m = l; while (m < n) { if (abs(e[m]) <= eps * t1) break; m++; }
      if (m > l) for (let it = 0; it < 60; it++) {
        let q = d[l], p = (d[l + 1] - q) / (2 * e[l]), r = Math.hypot(p, 1); if (p < 0) r = -r; d[l] = e[l] / (p + r); d[l + 1] = e[l] * (p + r); const dl1 = d[l + 1]; let h = q - d[l]; for (let i = l + 2; i < n; i++) d[i] -= h; f += h; p = d[m]; let c = 1, c2 = c, c3 = c, el1 = e[l + 1], s = 0, s2 = 0;
        for (let i = m - 1; i >= l; i--) { c3 = c2; c2 = c; s2 = s; q = c * e[i]; h = c * p; r = Math.hypot(p, e[i]); e[i + 1] = s * r; s = e[i] / r; c = p / r; p = c * d[i] - s * q; d[i + 1] = h + s * (c * q + s * d[i]); for (let k = 0; k < n; k++) { h = V[v(k, i + 1)]; V[v(k, i + 1)] = s * V[v(k, i)] + c * h; V[v(k, i)] = c * V[v(k, i)] - s * h; } }
        p = (-s * s2 * c3 * el1 * e[l]) / dl1; e[l] = s * p; d[l] = c * p; if (abs(e[l]) <= eps * t1) break;
      }
      d[l] += f; e[l] = 0;
    }
    return { d, V };
  }
  N.eigen = eigen;

  const binom = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return round(r); };
  N.binom = binom;
  /* n 个等价自旋 1/2 的总自旋及其重数 */
  const totals = (n) => { const o = []; for (let k = 0; k <= n / 2; k++) o.push([n / 2 - k, binom(n, k) - binom(n, k - 1)]); return o; };

  /* 谱线表：按 0.01 Hz 归并，每条记下各基团的贡献 */
  class Lines {
    constructor(n) { this.n = n; this.m = new Map(); }
    add(f, a, c, w) { const k = round(f * 100); let q = this.m.get(k); if (!q) this.m.set(k, (q = { f: 0, a: 0, c: new Float64Array(this.n) })); q.f += f * a * w; q.a += a * w; for (let i = 0; i < this.n; i++) q.c[i] += c[i] * w; }
    out(cut = 1e-6) { const o = []; for (const q of this.m.values()) if (q.a > cut) o.push({ f: q.f / q.a, a: q.a, c: q.c }); return o.sort((a, b) => a.f - b.f); }
  }

  /* 一个耦合体系的全部单量子跃迁。
   * S = [{ n 等价核数, f 频率, x 异核 }]，J(i, j) 为耦合常数。异核只以久期项参与，按其各取向分别计算。
   * 返回 [{ f, a, c }]：a 为强度（全部加起来等于质子数），c[i] 为其中来自第 i 组的部分 */
  N.system = function (S, J) {
    const n = S.length, H = S.map((s, i) => i).filter((i) => !S[i].x), X = S.map((s, i) => i).filter((i) => S[i].x), L = new Lines(n), Nh = H.reduce((a, i) => a + S[i].n, 0), norm = 2 ** (Nh - 1); if (!H.length) return [];
    const xs = [[S.map((s) => s.f), 1]]; for (const x of X) { const cur = xs.splice(0), k = S[x].n; for (const [f, w] of cur) for (let q = 0; q <= k; q++) { const m = k / 2 - q; xs.push([f.map((v, i) => (S[i].x ? v : v + J(i, x) * m)), (w * binom(k, q)) / 2 ** k]); } }
    const F = H.map((i) => totals(S[i].n)), go = (k, sel, w) => { if (k === H.length) { for (const [f, wx] of xs) solve(sel, f, w * wx); return; } for (const [Fk, gk] of F[k]) go(k + 1, [...sel, Fk], w * gk); };
    function solve(sel, fr, w) {
      const m = sel.length, dim = sel.map((q) => round(2 * q + 1)), D = dim.reduce((a, b) => a * b, 1), st = new Array(m); let s = 1; for (let k = m - 1; k >= 0; k--) { st[k] = s; s *= dim[k]; } if (D === 1) return;
      const mz = (idx, k) => sel[k] - (Math.floor(idx / st[k]) % dim[k]), blocks = new Map(), pos = new Int32Array(D); for (let i = 0; i < D; i++) { let M = 0; for (let k = 0; k < m; k++) M += mz(i, k); const key = round(2 * M); if (!blocks.has(key)) blocks.set(key, []); pos[i] = blocks.get(key).length; blocks.get(key).push(i); }
      const keys = [...blocks.keys()].sort((a, b) => b - a), sol = new Map();
      for (const key of keys) {
        const B = blocks.get(key), n1 = B.length, A = new Float64Array(n1 * n1);
        for (let p = 0; p < n1; p++) { const i = B[p]; let e = 0; for (let k = 0; k < m; k++) { const a = mz(i, k); e += fr[H[k]] * a; for (let l = k + 1; l < m; l++) { const Jk = J(H[k], H[l]); if (!Jk) continue; const b = mz(i, l); e += Jk * a * b; if (a > -sel[k] && b < sel[l]) { const j = i + st[k] - st[l], q = pos[j], t = (Jk / 2) * sqrt((sel[k] * (sel[k] + 1) - a * (a - 1)) * (sel[l] * (sel[l] + 1) - b * (b + 1))); A[p * n1 + q] += t; A[q * n1 + p] += t; } } } A[p * n1 + p] += e; }
        sol.set(key, { B, ...eigen(A, n1) });
      }
      const c = new Float64Array(n);
      for (const key of keys) { const a = sol.get(key), b = sol.get(key - 2); if (!b) continue; const na = a.B.length, nb = b.B.length, U = [];
        for (let k = 0; k < m; k++) { // <b|F⁻_k|a>
          const T = new Float64Array(nb * na); let any = false; for (let p = 0; p < na; p++) { const i = a.B[p], z = mz(i, k); if (z <= -sel[k] + 1e-9) continue; const q = pos[i + st[k]], t = sqrt(sel[k] * (sel[k] + 1) - z * (z - 1)); any = true; for (let u = 0; u < na; u++) T[q * na + u] += t * a.V[p * na + u]; } if (!any) { U.push(null); continue; }
          const R = new Float64Array(nb * na); for (let v = 0; v < nb; v++) for (let q = 0; q < nb; q++) { const t = b.V[q * nb + v]; if (abs(t) < 1e-12) continue; const r0 = v * na, q0 = q * na; for (let u = 0; u < na; u++) R[r0 + u] += t * T[q0 + u]; } U.push(R);
        }
        for (let v = 0; v < nb; v++) for (let u = 0; u < na; u++) { let s = 0; const at = v * na + u; for (let k = 0; k < m; k++) if (U[k]) s += U[k][at]; if (s * s < 1e-7) continue; let A = 0; for (let k = 0; k < m; k++) { c[H[k]] = U[k] ? U[k][at] * s : 0; A += c[H[k]]; } L.add(a.d[u] - b.d[v], A, c, w / norm); } }
    }
    go(0, [], 1); return L.out();
  };

  /* 由耦合网络划出互不相连的体系；体系太大时，逐组取“自己加上耦合对象”的小团近似计算 */
  N.spectrum = function (S, Jm, { limit = 700 } = {}) {
    const n = S.length, J = (i, j) => (Jm[i] && Jm[i][j]) || 0, seen = new Array(n).fill(false), out = [], info = []; const size = (L) => L.reduce((a, i) => a * (S[i].x ? 1 : S[i].n + 1), 1);
    for (let i = 0; i < n; i++) {
      if (seen[i] || S[i].x) continue; const Q = [i], G = []; seen[i] = true; while (Q.length) { const a = Q.shift(); G.push(a); for (let b = 0; b < n; b++) if (!seen[b] && J(a, b)) { seen[b] = true; Q.push(b); } }
      G.sort((a, b) => a - b); const run = (L, only) => { const r = N.system(L.map((k) => S[k]), (a, b) => J(L[a], L[b])); for (const q of r) { const c = new Float64Array(n); let a = 0; L.forEach((k, j) => { if (only === undefined || only === k) { c[k] = q.c[j]; a += q.c[j]; } }); if (abs(a) > 1e-6) out.push({ f: q.f, a, c }); } };
      if (size(G) <= limit) { run(G); info.push({ G, exact: true }); continue; }
      for (const k of G.filter((q) => !S[q].x)) { const w = (a, b) => abs(J(a, b)) / (abs(S[a].f - S[b].f) + 3 * abs(J(a, b)) + 1e-9), near = G.filter((q) => q !== k && J(k, q)).sort((a, b) => abs(J(k, b)) - abs(J(k, a))), L = [k]; for (const q of near) if (size([...L, q]) <= limit) L.push(q); const far = G.filter((q) => !L.includes(q) && near.some((p) => J(p, q))).sort((a, b) => max(...near.map((p) => w(p, b))) - max(...near.map((p) => w(p, a)))); for (const q of far) if (max(...near.map((p) => w(p, q))) > 0.12 && size([...L, q]) <= limit) L.push(q); run(L, k); }
      info.push({ G, exact: false });
    }
    return { lines: out.sort((a, b) => a.f - b.f), info };
  };

  /* 一级多重峰：[J, n, 核自旋] 逐个卷积，返回 [[偏移, 相对强度]]，总和为 1 */
  N.multiplet = function (L) { let m = [[0, 1]]; for (const [J, n = 1, I = 0.5] of L) { for (let k = 0; k < n; k++) { const q = new Map(), w = 2 * I + 1; for (const [f, a] of m) for (let z = -I; z <= I + 1e-9; z++) { const v = f + J * z, key = round(v * 200); const o = q.get(key); if (o) o[1] += a / w; else q.set(key, [v, a / w]); } m = [...q.values()]; } } return m.sort((a, b) => a[0] - b[0]); };

  /* ---------- 小型密度矩阵：一个 ¹³C 与 n 个 ¹H（n ≤ 3），用于 DEPT ---------- */
  function ops(k) { // k 个自旋 1/2 的单自旋算符（复矩阵，实部虚部分开）
    const D = 2 ** k, mk = () => ({ r: new Float64Array(D * D), i: new Float64Array(D * D) }), X = [], Y = [], Z = []; for (let s = 0; s < k; s++) { const x = mk(), y = mk(), z = mk(), b = 1 << (k - 1 - s); for (let a = 0; a < D; a++) { const up = !(a & b), c = a ^ b; z.r[a * D + a] = up ? 0.5 : -0.5; x.r[a * D + c] = 0.5; y.i[a * D + c] = up ? -0.5 : 0.5; } X.push(x); Y.push(y); Z.push(z); } return { D, X, Y, Z };
  }
  const mul = (A, B, D) => { const C = { r: new Float64Array(D * D), i: new Float64Array(D * D) }; for (let i = 0; i < D; i++) for (let k = 0; k < D; k++) { const ar = A.r[i * D + k], ai = A.i[i * D + k]; if (!ar && !ai) continue; for (let j = 0; j < D; j++) { const br = B.r[k * D + j], bi = B.i[k * D + j]; C.r[i * D + j] += ar * br - ai * bi; C.i[i * D + j] += ar * bi + ai * br; } } return C; };
  const dag = (A, D) => { const C = { r: new Float64Array(D * D), i: new Float64Array(D * D) }; for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) { C.r[j * D + i] = A.r[i * D + j]; C.i[j * D + i] = -A.i[i * D + j]; } return C; }, sand = (U, R, D) => mul(mul(U, R, D), dag(U, D), D);
  const keep = new Map();
  /* DEPT：90x(H) – τ – 180x(H)90x(C) – τ – θy(H)180x(C) – τ – 去耦采样。
   * 返回一个碳的信号相对于它自身平衡磁化强度的倍数，已含极化转移的 γH/γC */
  N.dept = function (nH, theta, J, J0 = 145) {
    if (!nH) return 0; const key = [nH, theta, J, J0].join(); if (keep.has(key)) return keep.get(key); const k = nH + 1, { D, X, Y, Z } = ops(k), I = () => { const o = { r: new Float64Array(D * D), i: new Float64Array(D * D) }; for (let a = 0; a < D; a++) o.r[a * D + a] = 1; return o; }, tau = 1 / (2 * J0), HS = [...Array(nH).keys()].map((q) => q + 1);
    const rot = (spins, ax, ang) => { let U = I(); for (const s of spins) { const O = (ax === 'x' ? X : Y)[s], R = I(); for (let q = 0; q < D * D; q++) { R.r[q] = R.r[q] * cos(ang / 2) + 2 * sin(ang / 2) * O.i[q]; R.i[q] = -2 * sin(ang / 2) * O.r[q]; } U = mul(U, R, D); } return U; };
    const U = I(); for (let a = 0; a < D; a++) { let e = 0; for (const s of HS) e += 2 * PI * J * Z[0].r[a * D + a] * Z[s].r[a * D + a]; U.r[a * D + a] = cos(e * tau); U.i[a * D + a] = -sin(e * tau); }
    /* 末尾 ±y 的 θ 脉冲相减，只留下极化转移产生的信号 */ const run = (sg) => { let R = { r: new Float64Array(D * D), i: new Float64Array(D * D) }; for (const s of HS) for (let q = 0; q < D * D; q++) R.r[q] += Z[s].r[q]; for (const V of [rot(HS, 'x', PI / 2), U, mul(rot(HS, 'x', PI), rot([0], 'x', PI / 2), D), U, mul(rot(HS, 'y', (sg * theta * PI) / 180), rot([0], 'x', PI), D), U]) R = sand(V, R, D); let re = 0, im = 0; for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) { const xr = X[0].r[b * D + a], yi = Y[0].i[b * D + a]; re += R.r[a * D + b] * xr; im += -R.i[a * D + b] * yi; } return [re, im]; };
    const p = run(1), q = run(-1), nrm = D / 4, v = ((p[0] - q[0]) / 2 / nrm) * (N.nuc.H.g / N.nuc.C.g); keep.set(key, v); return v;
  };

  /* 两点交换：A ⇌ B，k 为 A→B 的速率，pa 为 A 的占比。返回两条复谱线 [{ f, r, re, im }]，r 为衰减速率 */
  N.exchange = function (fa, fb, k, ra, rb, pa = 0.5) {
    const kb = (k * pa) / (1 - pa), w = 2 * PI, a = [-ra - k, w * fa], d = [-rb - kb, w * fb], hs = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], hd = [(a[0] - d[0]) / 2, (a[1] - d[1]) / 2], q = [hd[0] * hd[0] - hd[1] * hd[1] + k * kb, 2 * hd[0] * hd[1]], m = Math.hypot(...q), s = [sqrt(max(0, (m + q[0]) / 2)), sqrt(max(0, (m - q[0]) / 2)) * (q[1] < 0 ? -1 : 1)];
    const l1 = [hs[0] + s[0], hs[1] + s[1]], l2 = [hs[0] - s[0], hs[1] - s[1]], pb = 1 - pa, der = [a[0] * pa + kb * pb + k * pa + d[0] * pb, a[1] * pa + d[1] * pb]; // S(0) = 1，S'(0) = Σ(矩阵·初值)
    const den = [l1[0] - l2[0], l1[1] - l2[1]], dd = den[0] ** 2 + den[1] ** 2; if (dd < 1e-18) return [{ f: l1[1] / w, r: -l1[0], re: 1, im: 0 }]; const nu = [der[0] - l2[0], der[1] - l2[1]], A = [(nu[0] * den[0] + nu[1] * den[1]) / dd, (nu[1] * den[0] - nu[0] * den[1]) / dd];
    return [{ f: l1[1] / w, r: -l1[0], re: A[0], im: A[1] }, { f: l2[1] / w, r: -l2[0], re: 1 - A[0], im: -A[1] }];
  };
  /* 艾林方程，ΔH‡ 与 ΔS‡ 以 kJ/mol、J/(mol·K) 计 */
  N.eyring = (T, dH, dS = 0) => ((N.kB * T) / N.h) * exp(-(dH * 1000 - T * dS) / (8.314462618 * T));

  if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
