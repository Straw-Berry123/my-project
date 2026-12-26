/* 命名空间与数值工具。每个模块用 F.define 登记：主线程立即执行，同一份源码再送进后台线程。 */
(function (g) {
  const F = (g.FTIR = g.FTIR || {});
  F.mods = [];
  F.define = function (fn) { F.mods.push(fn); fn(F); };

  F.define(function (F) {
    const SQPI = Math.sqrt(Math.PI);
    F.clamp = (x, a, b) => Math.max(a, Math.min(b, x));

    /* Faddeeva 函数 w(z)，Im z ≥ 0。Weideman 有理展开，远处用渐近式。结果写入 F.wr、F.wi */
    const N = 24, L = Math.sqrt(N / Math.SQRT2), A = new Float64Array(N);
    (function () {
      const M = 2 * N, M2 = 2 * M, f = new Float64Array(M2);
      for (let k = -M + 1; k < M; k++) { const t = L * Math.tan((k * Math.PI) / M / 2); f[k + M] = Math.exp(-t * t) * (L * L + t * t); }
      for (let n = 1; n <= N; n++) { let s = 0; for (let j = 0; j < M2; j++) s += f[(j + M) % M2] * Math.cos((2 * Math.PI * j * n) / M2); A[N - n] = s / M2; }
    })();
    F.faddeeva = function (x, y) {
      if (x * x + y * y > 144) { // i/(√π z)·(1 + 1/(2z²) + 3/(4z⁴))
        const d = x * x + y * y, zr = x / d, zi = -y / d, r2 = zr * zr - zi * zi, i2 = 2 * zr * zi, sr = 1 + 0.5 * r2 + 0.75 * (r2 * r2 - i2 * i2), si = 0.5 * i2 + 1.5 * r2 * i2, ur = zr * sr - zi * si, ui = zr * si + zi * sr;
        F.wr = -ui / SQPI; F.wi = ur / SQPI; return F.wr;
      }
      const ar = L - y, ai = x, br = L + y, bi = -x, bd = br * br + bi * bi, Zr = (ar * br + ai * bi) / bd, Zi = (ai * br - ar * bi) / bd;
      let pr = A[0], pi = 0; for (let i = 1; i < N; i++) { const t = pr * Zr - pi * Zi + A[i]; pi = pr * Zi + pi * Zr; pr = t; }
      const b2r = br * br - bi * bi, b2i = 2 * br * bi, b2 = b2r * b2r + b2i * b2i;
      F.wr = (2 * (pr * b2r + pi * b2i)) / b2 + br / bd / SQPI; F.wi = (2 * (pi * b2r - pr * b2i)) / b2 - bi / bd / SQPI; return F.wr;
    };

    /* 原位复数 FFT，长度为 2 的幂；sign = -1 正变换，+1 逆变换（均不归一化） */
    const tw = {};
    F.fft = function (re, im, sign) {
      const n = re.length, T = tw[n] || (tw[n] = (() => { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos((2 * Math.PI * i) / n); s[i] = Math.sin((2 * Math.PI * i) / n); } return { c, s }; })());
      for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
      for (let len = 2; len <= n; len <<= 1) {
        const h = len >> 1, st = n / len;
        for (let k = 0; k < h; k++) {
          const wr = T.c[k * st], wi = sign * T.s[k * st];
          for (let i = k; i < n; i += len) { const j = i + h, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr; re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi; }
        }
      }
    };

    /* 升序网格上的线性插值（批量，单调前进） */
    F.resample = function (x, y, q, out) {
      out = out || new Float64Array(q.length); let j = 0; const n = x.length;
      for (let i = 0; i < q.length; i++) { const v = q[i]; if (v <= x[0]) { out[i] = y[0]; continue; } if (v >= x[n - 1]) { out[i] = y[n - 1]; continue; } while (x[j + 1] < v) j++; while (x[j] > v) j--; out[i] = y[j] + ((y[j + 1] - y[j]) * (v - x[j])) / (x[j + 1] - x[j]); }
      return out;
    };
    F.at = function (x, y, v) { const n = x.length; if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1]; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; x[m] > v ? (b = m) : (a = m); } return y[a] + ((y[b] - y[a]) * (v - x[a])) / (x[b] - x[a]); };

    /* 可复现的正态随机数 */
    F.rng = function (seed) {
      let a = seed >>> 0; const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      let s = null; u.normal = () => { if (s !== null) { const r = s; s = null; return r; } const r = Math.sqrt(-2 * Math.log(1 - u())), p = 2 * Math.PI * u(); s = r * Math.sin(p); return r * Math.cos(p); };
      return u;
    };
    /* Gauss–Legendre 节点（区间 [-1,1]） */
    F.gauss = { 1: [[0, 2]], 2: [[-0.5773502692, 1], [0.5773502692, 1]], 3: [[-0.7745966692, 0.5555555556], [0, 0.8888888889], [0.7745966692, 0.5555555556]], 5: [[-0.9061798459, 0.2369268851], [-0.5384693101, 0.4786286705], [0, 0.5688888889], [0.5384693101, 0.4786286705], [0.9061798459, 0.2369268851]] };
  });
})(typeof window !== 'undefined' ? window : globalThis);
