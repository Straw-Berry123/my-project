/* 光谱仪：光源、分束器、探测器 → 干涉图（逐点采样、相位误差、噪声）→ 切趾、相位校正、傅里叶变换。 */
FTIR.define(function (F) {
  const VH = 15798.0, VN = VH / 2, DX = 1 / VH; // He–Ne 波数、奈奎斯特波数、采样间隔 cm
  const NF = 1 << 17, DV = VN / NF, NS = 512;   // 精细网格点数与步长；双边区半长
  F.bench = { VH, VN, DX, NF, DV };
  const fine = new Float64Array(NF); for (let i = 0; i < NF; i++) fine[i] = i * DV; F.bench.fine = fine;

  F.detectors = {
    dtgs: { name: 'DTGS', cutLo: 370, noise: 1, sat: 0, vel: 0.158 },
    mct: { name: 'MCT', cutLo: 650, noise: 0.08, sat: 0.045, vel: 1.9 },
  };
  /* 切趾函数，u = |x|/L ∈ [0,1] */
  F.apod = {
    box: { name: '无切趾', f: () => 1 },
    tri: { name: '三角', f: (u) => 1 - u },
    hg: { name: 'Happ–Genzel', f: (u) => 0.54 + 0.46 * Math.cos(Math.PI * u) },
    nb: { name: 'Norton–Beer 中', f: (u) => { const a = 1 - u * u; return 0.152442 - 0.136176 * a + 0.983734 * a * a; } },
    bh: { name: 'Blackman–Harris', f: (u) => 0.42323 + 0.49755 * Math.cos(Math.PI * u) + 0.07922 * Math.cos(2 * Math.PI * u) },
  };
  /* 仪器线形半高宽（以 1/L 为单位），数值求解一次 */
  const fw = {}; F.ilsWidth = (id) => { if (fw[id]) return fw[id]; const f = F.apod[id].f, S = (s) => { let t = 0; for (let i = 0; i <= 400; i++) { const u = i / 400; t += (i % 400 ? 1 : 0.5) * f(u) * Math.cos(2 * Math.PI * s * u); } return t; }, h = S(0) / 2; let a = 0, b = 1.2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; S(m) > h ? (a = m) : (b = m); } return (fw[id] = 2 * a); };

  /* 光源 × 光学元件 × 探测器：开放光路单光束的形状，峰值归一 */
  const sys = {}; F.system = function (det) {
    if (sys[det]) return sys[det]; const d = F.detectors[det], y = new Float64Array(NF), T = 1400; let m = 0;
    for (let i = 1; i < NF; i++) {
      const v = fine[i]; if (v < 250) continue;
      const pl = v ** 3 / (Math.exp((1.438777 * v) / T) - 1), bs = Math.sin(Math.min(1, v / 1500) * 1.35) ** 2 * (0.55 + 0.45 * Math.exp(-(((v - 1500) / 2600) ** 2))) * Math.exp(-((v / 7300) ** 6)), win = Math.exp(-6077 * Math.exp(-0.0234 * v) * 1.4);
      let r = 1; if (det === 'mct') r = (v / 900) ** -0.35 / (1 + Math.exp(-(v - d.cutLo - 40) / 16)) * (v < d.cutLo - 40 ? Math.exp((v - d.cutLo + 40) / 25) : 1); else r = 1 / Math.sqrt(1 + (v / 5200) ** 2);
      y[i] = pl * bs * win * r; if (y[i] > m) m = y[i];
    }
    for (let i = 0; i < NF; i++) y[i] /= m; return (sys[det] = y);
  };

  /* 大气光程：水汽与 CO₂ 的精细透过率。h2o、co2 为相对室内空气的残余比例 */
  let aW = null, aC = null; const AIR = { rh: 0.45, xw: 0.0125, xc: 450e-6, path: 230 };
  F.atmosphere = function (h2o, co2, extra) {
    if (!aW) { aW = F.gasAlpha('h2o', DV, NF, { x: AIR.xw }); aC = F.gasAlpha('co2', DV, NF, { x: AIR.xc }); }
    const t = new Float64Array(NF), a = h2o * AIR.path, b = co2 * AIR.path + (extra || 0); for (let i = 0; i < NF; i++) t[i] = Math.exp(-aW[i] * a - aC[i] * b); return t;
  };

  /* 光阑：视场发散使谱线展宽 ν·α²/2（中心位置按仪器校准） */
  function fieldStop(y, mm) { const w = ((mm / 200) ** 2) / 2; if (w * 4000 < DV) return y; const c = new Float64Array(NF + 1); for (let i = 0; i < NF; i++) c[i + 1] = c[i] + y[i]; const o = new Float64Array(NF), C = (p) => { p = F.clamp(p, 0, NF); const j = Math.min(NF - 1, Math.floor(p)); return c[j] + (p - j) * y[j]; };
    for (let i = 0; i < NF; i++) { const h = Math.max(0.5, (i * w) / 2); o[i] = (C(i + 0.5 + h) - C(i + 0.5 - h)) / (2 * h); } return o; }
  F.jstop = (res, vmax = 4000) => 200 * Math.sqrt((2 * res) / vmax); // 不损失分辨率的最大光阑
  const flux = (mm) => Math.min(1, (mm / 8) ** 2);

  /* 由精细单光束谱得到无噪干涉图。a、b 两路共用一次变换。返回 {A,B: Float64Array(NS+n), n, dc} */
  F.interferogram = function (a, b, o) {
    // 分辨率要求不高时先把精细谱按 D 点合并，变换后再除以 sinc 还原，速度快 D 倍
    const n = Math.round(1 / o.res / DX), D = o.res >= 4 ? 4 : o.res >= 2 ? 2 : 1, nf = NF / D, dv = DV * D, N = nf * 2, re = new Float64Array(N), im = new Float64Array(N), fl = flux(o.aperture), pa = fieldStop(a, o.aperture), pb = fieldStop(b, o.aperture);
    let da = 0, db = 0;
    for (let i = 0; i < nf; i++) { // 相位误差：分束器色散 + 采样零点偏移
      let x = 0, y = 0; if (D === 1) { x = pa[i]; y = pb[i]; } else { const h = D / 2; for (let j = -h; j <= h; j++) { const m = Math.max(0, i * D + j), w = Math.abs(j) === h ? 0.5 : 1; x += w * pa[m]; y += w * pb[m]; } x /= D; y /= D; } // 居中梯形平均
      const v = i * dv, ph = 0.22 + 0.55 * (v / VN) - 0.38 * (v / VN) ** 2 + (2 * Math.PI * v * DX * 0.31), c = Math.cos(ph) * fl, s = Math.sin(ph) * fl; da += x * fl; db += y * fl; if (!i) continue;
      // A + iB 打包：正频率放 (x + iy)e^{iφ}/2，负频率放 (x + iy)e^{-iφ}/2
      re[i] = (x * c - y * s) / 2; im[i] = (x * s + y * c) / 2; re[N - i] = (x * c + y * s) / 2; im[N - i] = (-x * s + y * c) / 2;
    }
    F.fft(re, im, 1); const L = NS + n + 1, A = new Float64Array(L), B = new Float64Array(L), sat = F.detectors[o.detector].sat;
    for (let j = -NS; j <= n; j++) { const k = (j + N) % N, u = (Math.PI * j) / N / D, w = (j && D > 1 ? (D * Math.sin(u)) / Math.sin(D * u) / Math.cos(u) : 1) * dv; A[j + NS] = re[k] * w; B[j + NS] = im[k] * w; }
    da *= dv; db *= dv;
    if (sat) for (let j = 0; j < L; j++) { const p = A[j] + da, q = B[j] + db; A[j] = p - (sat / 3500) * p * p * 1; B[j] = q - (sat / 3500) * q * q * 1; } // 光子通量过大时的非线性
    let ma = 0, mb = 0; if (sat) { for (let j = L >> 1; j < L; j++) { ma += A[j]; mb += B[j]; } ma /= L - (L >> 1); mb /= L - (L >> 1); for (let j = 0; j < L; j++) { A[j] -= ma; B[j] -= mb; } }
    return { A, B, n, dcA: da, dcB: db };
  };
  /* 单次扫描的干涉图噪声标准差：以 4 cm⁻¹、Happ–Genzel、DTGS、1 次扫描时谱噪声 5e-5（开放光路峰值为 1）标定 */
  const SIG = 5e-5; let sig0 = null;
  F.scanNoise = function (det) { if (!sig0) { const n = Math.round(0.25 / DX); let s = 0; for (let j = -NS; j <= n; j++) { const w = 4 * DX * ramp(j) * F.apod.hg.f(Math.abs(j) / n); s += w * w; } sig0 = SIG / Math.sqrt(s / 2); } return sig0 * F.detectors[det].noise; };
  const ramp = (j) => (j <= -NS ? 0 : j >= NS ? 1 : (j + NS) / (2 * NS));

  /* 干涉图 → 单光束谱：低分辨相位谱 + Mertz 校正。两路一次变换 */
  F.transform = function (A, B, n, apod, zf = 2) {
    const f = F.apod[apod].f, M = 2048, pr = new Float64Array(M), pi = new Float64Array(M);
    for (let j = -NS + 1; j < NS; j++) { const w = 1 - Math.abs(j) / NS, k = (j + M) % M; pr[k] = A[j + NS] * w; pi[k] = B[j + NS] * w; }
    F.fft(pr, pi, -1); const H = M / 2, cA = new Float64Array(H + 1), sA = new Float64Array(H + 1), cB = new Float64Array(H + 1), sB = new Float64Array(H + 1);
    for (let k = 0; k <= H; k++) { const m = (M - k) % M, ar = (pr[k] + pr[m]) / 2, ai = (pi[k] - pi[m]) / 2, br = (pi[k] + pi[m]) / 2, bi = (pr[m] - pr[k]) / 2, da = Math.hypot(ar, ai) || 1, db = Math.hypot(br, bi) || 1; cA[k] = ar / da; sA[k] = ai / da; cB[k] = br / db; sB[k] = bi / db; }
    let N = 1; while (N < 2 * n) N <<= 1; N *= zf / 2 >= 1 ? zf / 2 : 1; N = Math.max(N, 4096); const re = new Float64Array(N), im = new Float64Array(N);
    for (let j = -NS; j <= n; j++) { const w = 4 * DX * ramp(j) * f(Math.min(1, Math.abs(j) / n)), k = (j + N) % N; re[k] += A[j + NS] * w; im[k] += B[j + NS] * w; }
    F.fft(re, im, -1); const K = N / 2, dv = VN / K, i0 = Math.ceil(350 / dv), i1 = Math.floor(4100 / dv), nu = new Float64Array(i1 - i0 + 1), a = new Float64Array(nu.length), b = new Float64Array(nu.length);
    for (let k = i0; k <= i1; k++) {
      const m = N - k, ar = (re[k] + re[m]) / 2, ai = (im[k] - im[m]) / 2, br = (im[k] + im[m]) / 2, bi = (re[m] - re[k]) / 2, t = (k * H) / K, j = Math.min(H - 1, Math.floor(t)), u = t - j;
      const rot = (c, s, x, y) => { const p = c[j] + (c[j + 1] - c[j]) * u, q = s[j] + (s[j + 1] - s[j]) * u, d = Math.hypot(p, q) || 1; return (x * p + y * q) / d; };
      const i = k - i0; nu[i] = k * dv; a[i] = rot(cA, sA, ar, ai); b[i] = rot(cB, sB, br, bi);
    }
    return { nu, a, b, dv };
  };
  F.bench.NS = NS;
});
