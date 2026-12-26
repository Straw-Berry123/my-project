/* 颗粒散射：分层球的精确解（Yang 2003 递推），不规则颗粒的吸收用椭球连续分布，散射用空心球平均。 */
FTIR.define(function (F) {
  const MAXN = 260, mk = () => new Float64Array(MAXN * 2 + 4);
  const D1 = [mk(), mk(), mk(), mk()], D3 = [mk(), mk(), mk(), mk()];
  /* 对数导数 D1（下行递推）、D3（上行递推），z = a + ib */
  function logder(a, b, n, d1, d3) {
    const m2 = a * a + b * b, zr = a / m2, zi = -b / m2; let r = 0, i = 0; const top = Math.max(n, Math.ceil(Math.sqrt(m2))) + 16;
    for (let k = top; k > 0; k--) { const xr = k * zr, xi = k * zi, yr = r + xr, yi = i + xi, d = yr * yr + yi * yi; r = xr - yr / d; i = xi + yi / d; if (k - 1 <= n) { d1[2 * (k - 1)] = r; d1[2 * (k - 1) + 1] = i; } }
    const e = Math.exp(-2 * b); let pr = 0.5 * (1 - Math.cos(2 * a) * e), pi = -0.5 * Math.sin(2 * a) * e; d3[0] = 0; d3[1] = 1;
    for (let k = 1; k <= n; k++) {
      const xr = k * zr, xi = k * zi, ur = xr - d1[2 * k - 2], ui = xi - d1[2 * k - 1], vr = xr - d3[2 * k - 2], vi = xi - d3[2 * k - 1], wr = ur * vr - ui * vi, wi = ur * vi + ui * vr, t = pr * wr - pi * wi; pi = pr * wi + pi * wr; pr = t;
      const d = pr * pr + pi * pi || 1e-300; d3[2 * k] = d1[2 * k] + pi / d; d3[2 * k + 1] = d1[2 * k + 1] + pr / d;
    }
  }
  const out = (F.Q = { ext: 0, sca: 0, abs: 0, g: 0 });
  /* 球：x 为外径尺寸参数，m = mr + i·mi 为壳层相对折射率；c>0 时内部半径比为 c 的核与外部介质相同 */
  F.mie = function (x, mr, mi, c) {
    const nmax = Math.min(MAXN - 2, Math.ceil(x + 4.05 * Math.cbrt(x) + 2)), N = nmax, core = c > 0.01;
    logder(mr * x, mi * x, N, D1[0], D3[0]);
    if (core) { logder(mr * x * c, mi * x * c, N, D1[1], D3[1]); logder(x * c, 0, N, D1[2], D3[2]); }
    // 外部实宗量的 ψ、χ
    let p0 = Math.cos(x), p1 = Math.sin(x), c0 = -Math.sin(x), c1 = Math.cos(x); // ψ₋₁ ψ₀ χ₋₁ χ₀，ζ = ψ - iχ
    // ψ 上行递推在 n > x 时失稳，改由 D1(x) 得到
    logder(x, 0, N, D1[3], D3[3]);
    let Qr = 0, Qi = 0;
    if (core) { // Q0
      const a1 = mr * x * c, b1 = mi * x * c, a2 = mr * x, b2 = mi * x, e1 = Math.exp(-2 * b1), e2 = Math.exp(-2 * b2), nr = Math.cos(2 * a1) - e1, ni = -Math.sin(2 * a1), dr = Math.cos(2 * a2) - e2, di = -Math.sin(2 * a2), d = dr * dr + di * di, k = Math.exp(-2 * (b2 - b1)); Qr = (k * (nr * dr + ni * di)) / d; Qi = (k * (ni * dr - nr * di)) / d;
    }
    let ext = 0, sca = 0, gg = 0, par = 0, pai = 0, pbr = 0, pbi = 0, psi = p1, chi = c1, chim = c0;
    for (let n = 1; n <= N; n++) {
      const i = 2 * n, d1r = D1[0][i], d1i = D1[0][i + 1]; let Har = d1r, Hai = d1i, Hbr = d1r, Hbi = d1i;
      if (core) {
        // Q 递推
        const z1r = mr * x * c, z1i = mi * x * c, z2r = mr * x, z2i = mi * x, A = D1[1], B = D3[1], C = D3[0];
        const u2r = z2r * d1r - z2i * d1i + n, u2i = z2r * d1i + z2i * d1r, u1r = z1r * A[i] - z1i * A[i + 1] + n, u1i = z1r * A[i + 1] + z1i * A[i];
        const v2r = n - (z2r * C[i - 2] - z2i * C[i - 1]), v2i = -(z2r * C[i - 1] + z2i * C[i - 2]), v1r = n - (z1r * B[i - 2] - z1i * B[i - 1]), v1i = -(z1r * B[i - 1] + z1i * B[i - 2]);
        const nr = u2r * v2r - u2i * v2i, ni = u2r * v2i + u2i * v2r, dr = u1r * v1r - u1i * v1i, di = u1r * v1i + u1i * v1r, d = dr * dr + di * di, fr = ((nr * dr + ni * di) / d) * c * c, fi = ((ni * dr - nr * di) / d) * c * c, t = Qr * fr - Qi * fi; Qi = Qr * fi + Qi * fr; Qr = t;
        const hr = D1[2][i], s1r = A[i], s1i = A[i + 1], s3r = B[i], s3i = B[i + 1], o3r = C[i], o3i = C[i + 1]; // 核 m=1，H = D1(x·c)（实数）
        const comb = (g1r, g1i, g2r, g2i) => { const qr = Qr * g1r - Qi * g1i, qi = Qr * g1i + Qi * g1r, ur = g2r * d1r - g2i * d1i - (qr * o3r - qi * o3i), ui = g2r * d1i + g2i * d1r - (qr * o3i + qi * o3r), wr = g2r - qr, wi = g2i - qi, w = wr * wr + wi * wi; return [(ur * wr + ui * wi) / w, (ui * wr - ur * wi) / w]; };
        const a = comb(mr * hr - s1r, mi * hr - s1i, mr * hr - s3r, mi * hr - s3i), b = comb(hr - (mr * s1r - mi * s1i), -(mr * s1i + mi * s1r), hr - (mr * s3r - mi * s3i), -(mr * s3i + mi * s3r));
        Har = a[0]; Hai = a[1]; Hbr = b[0]; Hbi = b[1];
      }
      const ps1 = psi, psn = ps1 / (D1[3][i] + n / x), chn = ((2 * n - 1) / x) * chi - chim; // ψn = ψ(n-1)/(D1n + n/x)
      const md = mr * mr + mi * mi, ar = (Har * mr + Hai * mi) / md + n / x, ai = (Hai * mr - Har * mi) / md, br = mr * Hbr - mi * Hbi + n / x, bi = mr * Hbi + mi * Hbr;
      const co = (r, im) => { const nr = r * psn - ps1, ni = im * psn, dr = nr + im * chn, di = ni - r * chn + chi, d = dr * dr + di * di; return [(nr * dr + ni * di) / d, (ni * dr - nr * di) / d]; };
      const A = co(ar, ai), B = co(br, bi), w = 2 * n + 1;
      ext += w * (A[0] + B[0]); sca += w * (A[0] * A[0] + A[1] * A[1] + B[0] * B[0] + B[1] * B[1]);
      gg += (w / (n * (n + 1))) * (A[0] * B[0] + A[1] * B[1]); if (n > 1) gg += (((n - 1) * (n + 1)) / n) * (par * A[0] + pai * A[1] + pbr * B[0] + pbi * B[1]);
      par = A[0]; pai = A[1]; pbr = B[0]; pbi = B[1]; chim = chi; chi = chn; psi = psn;
    }
    const k = 2 / (x * x); out.ext = k * ext; out.sca = k * sca; out.abs = Math.max(0, out.ext - out.sca); out.g = sca > 0 ? (2 * gg) / sca : 0; return out;
  };

  /* 椭球连续分布（CDE，Bohren & Huffman 12.36）的体积平均极化率 ᾱ/V = 2[ε·lnε/(ε-1) - 1]，写入 F.ar、F.ai */
  function cde(er, ei) {
    const dr = er - 1, d = dr * dr + ei * ei; if (d < 1e-10) { F.ar = dr; F.ai = ei; return; }
    const lr = 0.5 * Math.log(er * er + ei * ei), li = Math.atan2(ei, er), qr = (er * dr + ei * ei) / d, qi = (ei * dr - er * ei) / d; F.ar = 2 * (qr * lr - qi * li - 1); F.ai = 2 * (qr * li + qi * lr);
  }
  /* 粉末堆积体的等效介电函数：平均极化率 + Clausius–Mossotti，fill 为颗粒体积分数，周围为空气 */
  F.packed = function (er, ei, fill, irregular) {
    let br, bi; if (irregular) { cde(er, ei); br = F.ar / 3; bi = F.ai / 3; } else { const d = (er + 2) ** 2 + ei * ei; br = ((er - 1) * (er + 2) + ei * ei) / d; bi = (3 * ei) / d; }
    const xr = 1 + 2 * fill * br, xi = 2 * fill * bi, yr = 1 - fill * br, yi = -fill * bi, d = yr * yr + yi * yi; F.er = (xr * yr + xi * yi) / d; F.ei = Math.max(0, (xi * yr - xr * yi) / d);
  };
  const HOLLOW = [[0.1, 1 / 3], [0.3, 1 / 3], [0.5, 1 / 3]];

  /* 粉末的单位体积截面（cm⁻¹）：d50 体积中位径 µm，对数正态分布，几何标准差 sg。
   * 有机物等弱振子：实心球精确解。矿物等强声子（irregular）：吸收取 CDE 并按几何截面饱和，散射取空心球平均。 */
  F.powder = function (nk, nm, nu, d50, sg, irregular) {
    const N = nu.length, abs = new Float64Array(N), sca = new Float64Array(N), g = new Float64Array(N), ls = Math.log(sg);
    const Z = [-1.7, -0.85, 0, 0.85, 1.7], zw = Z.map((z) => Math.exp((-z * z) / 2)), zs = zw.reduce((a, b) => a + b), FV = irregular ? HOLLOW : [[0, 1]];
    for (let i = 0; i < N; i++) {
      const mr = nk.n[i] / nm[i], mi = nk.k[i] / nm[i], k0 = 2 * Math.PI * nm[i] * nu[i]; let a = 0, s = 0, gs = 0, vol = 0, qm = 1, dip = 0;
      if (irregular) { const er = mr * mr - mi * mi, ei = Math.max(2 * mr * mi, 1e-6); cde(er, ei); vol = k0 * F.ai; dip = (k0 ** 4 * F.ai * ((er - 1) ** 2 + ei * ei)) / (6 * Math.PI * ei); qm = 1.15 * (1 - ((mr - 1) ** 2 + mi * mi) / ((mr + 1) ** 2 + mi * mi)); } // vol：单位体积吸收截面
      for (let j = 0; j < Z.length; j++) { const r = (d50 / 2) * Math.exp(Z[j] * ls), wj = zw[j] / zs, q0 = (vol * 4 * r * 1e-4) / 3;
        if (irregular) { const q = qm + 0.75 / (k0 * r * 1e-4) ** 2; a += (wj * 3 * q * (1 - Math.exp(-q0 / q))) / (4 * r * 1e-4); } // 上限：大颗粒取几何截面，小颗粒取偶极通道极限
        const cap = irregular ? dip * (4 / 3) * Math.PI * (r * 1e-4) ** 3 : Infinity; let sj = 0, gj = 0;
        for (const [f, w] of FV) { const R = r / Math.cbrt(1 - f), q = F.mie(Math.max(k0 * 1e-4 * R, 1e-3), mr, mi, Math.cbrt(f)), c = ((wj * w * 3 * R * R) / (4 * r * r * r)) * 1e4; if (!irregular) a += c * q.abs; sj += c * q.sca; gj += c * q.sca * q.g; }
        const t = Math.min(1, cap / (sj || 1)); s += t * sj; gs += t * gj; } // 小颗粒散射不超过椭球偶极极限（B&H 5.32）
      abs[i] = a; sca[i] = s; g[i] = s > 0 ? gs / s : 0;
    }
    if (irregular) { smooth(nu, sca, g); }
    return { abs, sca, g };
  };
  /* 真实粉末形状各异，散射共振不会成尖峰：在 ±28 cm⁻¹ 内平均 */
  function smooth(nu, sca, g) {
    const N = nu.length, s0 = sca.slice(), sg = sca.map((v, i) => v * g[i]); let a = 0, b = 0;
    for (let i = 0; i < N; i++) { while (nu[i] - nu[a] > 28) a++; while (b < N - 1 && nu[b + 1] - nu[i] <= 28) b++; let s = 0, t = 0; for (let j = a; j <= b; j++) { s += s0[j]; t += sg[j]; } sca[i] = s / (b - a + 1); g[i] = s > 0 ? t / s : 0; }
  }
});
