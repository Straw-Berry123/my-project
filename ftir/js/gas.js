/* 气体振转谱：由分子常数逐线计算。水为不对称陀螺（Watson A 约化哈密顿量），其余为线形分子与球陀螺。 */
FTIR.define(function (F) {
  const HCK = 1.438777, NA_CM = 7.3389e21; // cm·K；n = 7.3389e21·P[atm]/T [cm⁻³]
  const T0 = 296;

  /* ---------- 对称矩阵本征值（Jacobi） ---------- */
  function eig(M) {
    const n = M.length, A = M.map((r) => Float64Array.from(r)), V = A.map((_, i) => { const v = new Float64Array(n); v[i] = 1; return v; });
    for (let sw = 0; sw < 40; sw++) {
      let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2; if (off < 1e-20) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-14) continue; const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const a = A[k][p], b = A[k][q]; A[k][p] = c * a - s * b; A[k][q] = s * a + c * b; }
        for (let k = 0; k < n; k++) { const a = A[p][k], b = A[q][k]; A[p][k] = c * a - s * b; A[q][k] = s * a + c * b; }
        for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
      }
    }
    return A.map((r, i) => ({ e: r[i], v: V.map((row) => row[i]) }));
  }
  /* 不对称陀螺能级，Iʳ 表象，Wang 对称化分块；返回按能量排序的 {e, v[K+J]} */
  function rotor(J, c) {
    const X = J * (J + 1), f = (K) => Math.sqrt((X - K * (K + 1)) * (X - (K + 1) * (K + 2)));
    const dg = (K) => { const k2 = K * K; return ((c.B + c.C) / 2) * X + (c.A - (c.B + c.C) / 2) * k2 - c.DJ * X * X - c.DJK * X * k2 - c.DK * k2 * k2 + (c.HJ || 0) * X ** 3 + (c.HJK || 0) * X * X * k2 + (c.HKJ || 0) * X * k2 * k2 + (c.HK || 0) * k2 ** 3 + (c.LK || 0) * k2 ** 4 + (c.PK || 0) * k2 ** 5; };
    const od = (K) => { const a = K * K, b = (K + 2) ** 2; return f(K) * ((c.B - c.C) / 4 - c.dJ * X - (c.dK * (a + b)) / 2 + (c.hJ || 0) * X * X + ((c.hJK || 0) * X * (a + b)) / 2 + ((c.hK || 0) * (a * a + b * b)) / 2); }; // K → K+2
    const out = [];
    for (const [par, sgn] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
      const Ks = []; for (let K = par || (sgn > 0 ? 0 : 2); K <= J; K += 2) Ks.push(K); if (!Ks.length) continue;
      const M = Ks.map((a, i) => Ks.map((b, j) => { if (i === j) return dg(a) + (a === 1 ? sgn * od(-1) : 0); if (Math.abs(i - j) !== 1) return 0; const lo = Math.min(a, b); return od(lo) * (lo === 0 ? Math.SQRT2 : 1); }));
      for (const s of eig(M)) { const v = new Float64Array(2 * J + 1); Ks.forEach((K, i) => { if (K === 0) v[J] = s.v[i]; else { v[J + K] = s.v[i] / Math.SQRT2; v[J - K] = (sgn * s.v[i]) / Math.SQRT2; } }); out.push({ e: s.e, v }); }
    }
    out.sort((a, b) => a.e - b.e); out.forEach((s, i) => { s.Ka = (i + 1) >> 1; s.Kc = J - (i >> 1); });
    return out;
  }
  F.rotor = rotor;
  const LF = [0]; for (let i = 1; i < 90; i++) LF[i] = LF[i - 1] + Math.log(i);
  function w3j1(J, K, q, Jp, Kp) { // (J 1 J'; -K q K')，要求 -K+q+K'=0
    const m1 = -K, m2 = q, m3 = Kp, a = J, b = 1, c = Jp; if (m1 + m2 + m3 || Math.abs(a - b) > c || a + b < c || Math.abs(m1) > a || Math.abs(m3) > c) return 0;
    const pre = 0.5 * (LF[a + b - c] + LF[a - b + c] + LF[-a + b + c] - LF[a + b + c + 1] + LF[a + m1] + LF[a - m1] + LF[b + m2] + LF[b - m2] + LF[c + m3] + LF[c - m3]); let s = 0;
    for (let t = 0; t <= 2; t++) { const u = [t, c - b + t + m1, c - a + t - m2, a + b - c - t, a - t - m1, b - t + m2]; if (u.some((x) => x < 0)) continue; s += (t % 2 ? -1 : 1) * Math.exp(pre - u.reduce((x, y) => x + LF[y], 0)); }
    return ((a - b - m3) % 2 ? -1 : 1) * s;
  }

  /* NIST 微波常数（MHz → cm⁻¹），ν2 上态常数由 J≤3 的实验能级拟合 */
  const mh = 1 / 29979.2458, G0 = { A: 835840.288 * mh, B: 435351.717 * mh, C: 278138.7 * mh, DJ: 37.59422 * mh, DJK: -172.9128 * mh, DK: 973.29052 * mh, dJ: 15.210402 * mh, dK: 41.0502 * mh, HJ: 1.56556e-2 * mh, HJK: -4.2081e-2 * mh, HKJ: -0.509508 * mh, HK: 3.733028 * mh, hJ: 7.79579e-3 * mh, hJK: -2.5165e-2 * mh, hK: 1.0971 * mh, LK: -2.340138e-2 * mh, PK: 5.19841e-5 * mh };
  const up = (p) => Object.assign({}, G0, p);
  F.h2oStates = { g: G0, v2: up({ A: 31.13235, B: 14.68616, C: 9.130485, DJ: 1.414821e-3, DJK: -7.780278e-3, DK: 5.915048e-2, dJ: 5.514299e-4, dK: 3.420671e-3, HK: 4.0e-4, LK: 0, PK: 0 }), v1: up({ A: 27.12221, B: 14.29668, C: 9.10432 }), v3: up({ A: 26.63033, B: 14.42243, C: 9.14157 }) };

  function h2oLines(Jmax) {
    const st = F.h2oStates, R = (c) => Array.from({ length: Jmax + 2 }, (_, J) => rotor(J, c)), g = R(st.g), L = [];
    let Q = 0; g.forEach((a, J) => a.forEach((s) => (Q += (2 * J + 1) * ((s.Ka + s.Kc) % 2 ? 3 : 1) * Math.exp((-HCK * s.e) / T0))));
    const band = (u, v0, S, axis, nm) => {
      let tot = 0; const B = [];
      for (let J = 0; J <= Jmax; J++) for (let Jp = Math.max(0, J - 1); Jp <= J + 1; Jp++) {
        if (J === 0 && Jp === 0) continue; const nr = Math.sqrt((2 * J + 1) * (2 * Jp + 1));
        for (const a of g[J]) { const wt = ((a.Ka + a.Kc) % 2 ? 3 : 1) * Math.exp((-HCK * a.e) / T0); if (wt < 1e-5) continue;
          for (const b of u[Jp]) {
            let m = 0; for (let K = -J; K <= J; K++) { if (!a.v[K + J]) continue; const sg = K % 2 ? -1 : 1; for (const q of axis === 'a' ? [0] : [-1, 1]) { const Kp = K - q; if (Math.abs(Kp) > Jp || !b.v[Kp + Jp]) continue; m += a.v[K + J] * b.v[Kp + Jp] * sg * w3j1(J, K, q, Jp, Kp) * (axis === 'a' ? 1 : -q / Math.SQRT2); } }
            const hl = (nr * m) ** 2; if (hl < 1e-6) continue; const v = v0 + b.e - a.e; if (v0 === 0 && v <= 0) continue;
            const s = v0 ? (wt * hl * v) / v0 : wt * hl * v * (1 - Math.exp((-HCK * v) / T0)); tot += s; B.push([v, s, a.e, `${Jp}${b.Ka}${b.Kc} ← ${J}${a.Ka}${a.Kc}`]);
          } }
      }
      const cut = 2e-6 * tot; for (const l of B) if (l[1] > cut) L.push([l[0], (l[1] / tot) * S, l[2], 0.075, nm, l[3]]);
    };
    band(R(st.v2), 1594.746, 1.06e-17, 'b', 'ν₂'); band(R(st.v3), 3755.929, 7.2e-18, 'a', 'ν₃'); band(R(st.v1), 3657.053, 4.96e-19, 'b', 'ν₁'); band(g, 0, 5.27e-17, 'b', '转动');
    return L;
  }

  /* 线形分子振转带。给出 Bq 时为垂直带，含 Q 支；only 限定下态 J 的奇偶（核自旋） */
  function linear({ v0, S, B0, B1, D = 0, D1 = D, Bq = null, only = null, g = 0.07, E0 = 0, Jmax = 90, nm = '' }) {
    const L = [], w = []; let Q = 0; for (let J = 0; J <= Jmax; J++) { if (only !== null && J % 2 !== only) { w[J] = 0; continue; } const e = B0 * J * (J + 1) - D * (J * (J + 1)) ** 2; w[J] = (2 * J + 1) * Math.exp((-HCK * e) / T0); Q += w[J]; }
    const E = (B, d, J) => B * J * (J + 1) - d * (J * (J + 1)) ** 2;
    for (let J = 0; J <= Jmax; J++) {
      if (!w[J]) continue; const e = E(B0, D, J), f = [];
      if (Bq !== null) { if (J > 0) f.push([J, 0.5, Bq]); f.push([J + 1, (0.5 * (J + 2)) / (2 * J + 1) , B1]); if (J > 1) f.push([J - 1, (0.5 * (J - 1)) / (2 * J + 1), B1]); }
      else { f.push([J + 1, (J + 1) / (2 * J + 1), B1]); if (J > 0) f.push([J - 1, J / (2 * J + 1), B1]); }
      for (const [Jp, hl, B] of f) { const v = v0 + E(B, D1, Jp) - e, s = (S * (w[J] / Q) * hl * v) / v0; if (s > S * 1e-6) L.push([v, s, e + Math.max(E0, 0), g, nm, 'PQR'[Jp - J + 1], J]); }
    }
    return L;
  }
  /* 球陀螺（CH4）：P、Q、R 支，含一级 Coriolis 分裂，忽略四面体精细分裂 */
  function sphere({ v0, S, B0, B1, zeta, g = 0.06, Jmax = 24, nm = '' }) {
    const L = [], w = []; let Q = 0; for (let J = 0; J <= Jmax; J++) { w[J] = (2 * J + 1) ** 2 * Math.exp((-HCK * B0 * J * (J + 1)) / T0); Q += w[J]; }
    for (let J = 0; J <= Jmax; J++) { const e = B0 * J * (J + 1), z = 2 * B1 * zeta, a = w[J] / Q / (3 * (2 * J + 1));
      L.push([v0 + B1 * (J + 1) * (J + 2) - z * (J + 1) - e, S * a * (2 * J + 3), e, g, nm, 'R', J]); if (J) { L.push([v0 + B1 * J * (J + 1) - e, S * a * (2 * J + 1), e, g, nm, 'Q', J]); L.push([v0 + B1 * J * (J - 1) + z * J - e, S * a * (2 * J - 1), e, g, nm, 'P', J]); } }
    return L;
  }

  const co2 = () => [].concat(
    linear({ nm: 'ν₃', v0: 2349.143, S: 9.16e-17, B0: 0.3902189, B1: 0.3871414, D: 1.333e-7, D1: 1.33e-7, only: 0 }),
    linear({ nm: 'ν₃ 热带', v0: 2336.632, S: 7.3e-18, B0: 0.39094, B1: 0.38787, D: 1.35e-7, g: 0.07 }), // 01¹1–01¹0 热带
    linear({ nm: '¹³CO₂ ν₃', v0: 2283.488, S: 9.6e-19, B0: 0.3902376, B1: 0.3872732, D: 1.33e-7, only: 0 }), // ¹³CO₂
    linear({ nm: 'ν₂', v0: 667.380, S: 7.97e-18, B0: 0.3902189, B1: 0.3906389, Bq: 0.3912546, D: 1.333e-7, only: 0 }),
    linear({ nm: 'ν₂ 热带', v0: 667.75, S: 6.2e-19, B0: 0.39095, B1: 0.39124, Bq: 0.3917, D: 1.35e-7 }),
    linear({ nm: 'ν₂ 热带', v0: 618.029, S: 1.44e-19, B0: 0.39095, B1: 0.390482, Bq: 0.3912, D: 1.35e-7 }), linear({ nm: 'ν₂ 热带', v0: 720.805, S: 1.85e-19, B0: 0.39095, B1: 0.390189, Bq: 0.3909, D: 1.35e-7 }),
    linear({ nm: '合频', v0: 3612.842, S: 1.04e-18, B0: 0.3902189, B1: 0.387502, D: 1.333e-7, only: 0 }), linear({ nm: '合频', v0: 3714.783, S: 1.5e-18, B0: 0.3902189, B1: 0.387063, D: 1.333e-7, only: 0 }));
  F.gases = {
    h2o: { name: '水蒸气', lines: () => h2oLines(15) },
    co2: { name: '二氧化碳', lines: co2 },
    co: { name: '一氧化碳', lines: () => linear({ v0: 2143.271, S: 9.8e-18, B0: 1.9225288, B1: 1.9050252, D: 6.121e-6, g: 0.06, Jmax: 40 }).concat(linear({ nm: '¹³CO', v0: 2096.067, S: 1.05e-19, B0: 1.8379715, B1: 1.8216054, D: 5.593e-6, g: 0.06, Jmax: 40 })) },
    hcl: { name: '氯化氢', lines: () => linear({ nm: 'H³⁵Cl', v0: 2885.977, S: 3.95e-18, B0: 10.440254, B1: 10.136228, D: 5.2828e-4, D1: 5.2157e-4, g: 0.07, Jmax: 20 }).concat(linear({ nm: 'H³⁷Cl', v0: 2883.871, S: 1.27e-18, B0: 10.424, B1: 10.1211, D: 5.266e-4, D1: 5.2e-4, g: 0.07, Jmax: 20 })) },
    n2o: { name: '一氧化二氮', lines: () => [].concat(linear({ nm: 'ν₃', v0: 2223.757, S: 4.96e-17, B0: 0.4190110, B1: 0.4155595, D: 1.761e-7 }), linear({ nm: 'ν₃ 热带', v0: 2209.52, S: 5.6e-18, B0: 0.41957, B1: 0.41615, D: 1.79e-7 }), linear({ nm: 'ν₁', v0: 1284.903, S: 8.2e-18, B0: 0.4190110, B1: 0.4172551, D: 1.761e-7 }), linear({ nm: 'ν₁ 热带', v0: 1291.5, S: 9.5e-19, B0: 0.41957, B1: 0.41795, D: 1.79e-7 }), linear({ nm: 'ν₂', v0: 588.768, S: 9.8e-19, B0: 0.4190110, B1: 0.4191778, Bq: 0.4199697, D: 1.761e-7 }), linear({ nm: '2ν₂', v0: 1168.132, S: 3.3e-19, B0: 0.4190110, B1: 0.4199200, D: 1.761e-7 }), linear({ nm: '2ν₁', v0: 2563.339, S: 1.34e-18, B0: 0.4190110, B1: 0.4156, D: 1.761e-7 }))  },
    ch4: { name: '甲烷', lines: () => sphere({ nm: 'ν₃', v0: 3018.92, S: 1.02e-17, B0: 5.2410, B1: 5.2012, zeta: 0.055 }).concat(sphere({ nm: 'ν₄', v0: 1305.96, S: 5.1e-18, B0: 5.2410, B1: 5.1788, zeta: 0.4636 })) },
  };
  const LC = {}; F.gasLines = (id) => LC[id] || (LC[id] = F.gases[id].lines());

  F.gases.co.gap = 3.8; F.gases.hcl.gap = 20.9; F.gases.co2.gap = 1.6; F.gases.n2o.gap = 0.84; F.gases.ch4.gap = 10;
  /* 峰对应的跃迁：分辨率足够时给出 R(J)、P(J)，否则只给出谱带与分支 */
  F.gasAssign = function (id, v, res) {
    let b = null; for (const l of F.gasLines(id)) if (Math.abs(l[0] - v) < Math.max(0.45 * res, 0.25) && (!b || l[1] > b[1])) b = l; if (!b) return ''; const [, , , , nm, br, J] = b; if (id === 'h2o') return res <= 2 ? `${nm} ${br}` : nm + ' 振转线';
    const single = br !== 'Q' && res <= F.gases[id].gap * 0.75; return `${nm} ${single ? `${br}(${J})` : br + ' 支'}`.trim();
  };

  /* 吸收系数 cm⁻¹：均匀网格 ν = i·dv。P 总压 atm，x 摩尔分数，T 温度 K。洛伦兹线型，谱线中心处含多普勒展宽下限 */
  F.gasAlpha = function (id, dv, N, { P = 1, x = 1, T = T0 } = {}) {
    const a = new Float64Array(N), n = (NA_CM * P * x) / T, rot = (T0 / T) ** (id === 'h2o' || id === 'ch4' ? 1.5 : 1);
    for (const [v0, s0, e, g0] of F.gasLines(id)) {
      const s = s0 * rot * Math.exp(-HCK * e * (1 / T - 1 / T0)) * n, g = Math.max(g0 * P * (T0 / T) ** 0.7 * (1 + 0.4 * x), 0.6 * dv, 0.004), cut = Math.min(25, 400 * g), i0 = Math.max(1, Math.floor((v0 - cut) / dv)), i1 = Math.min(N - 1, Math.ceil((v0 + cut) / dv)), k = (s * g) / Math.PI;
      for (let i = i0; i <= i1; i++) { const d = i * dv - v0; a[i] += k / (d * d + g * g); }
    }
    return a;
  };
});
