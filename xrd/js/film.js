/* 二维衍射花样：劳厄法、转晶法、粉末法。实验室坐标 x 沿入射束，y 竖直（转晶轴），z 水平。
 * 平板底片距试样 60 mm；圆筒底片半径 57.3 mm，沿赤道 1 mm 对应 1°。 */
(function (g) {
  const X = g.XRD, RAD = Math.PI / 180, { clamp } = X;
  const F = (X.geo = { D: 60, half: 60, R: 57.3, hy: 60 });

  /* 晶体直角坐标 → 实验室坐标：c* 竖直、a 沿入射束，再倾转 χ（绕 z）与旋转 ω（绕 y） */
  X.orient = function (om, chi) {
    const co = Math.cos(om * RAD), so = Math.sin(om * RAD), cc = Math.cos(chi * RAD), sc = Math.sin(chi * RAD);
    return (v) => { const a = v[0], b = v[2], c = -v[1], x = a * cc - b * sc, y = a * sc + b * cc; return [x * co + c * so, y, -x * so + c * co]; };
  };
  /* 倒易点列表：hkl、直角坐标、|F|² */
  X.points = function (c, ti, dmin, cap = 6000) {
    const k = `pt${ti},${dmin.toFixed(3)}`; if (c.cache[k]) return c.cache[k]; const [a, b, cc] = c.cell; let gm = 1 / (dmin * dmin); const n = (4.19 * c.V) / dmin ** 3; if (n > cap) gm *= (cap / n) ** (2 / 3);
    const r = Math.sqrt(gm), H = Math.ceil(a * r), K = Math.ceil(b * r), L = Math.ceil(cc * r), o = []; let mx = 0; for (let h = -H; h <= H; h++) for (let kk = -K; kk <= K; kk++) for (let l = -L; l <= L; l++) { if (!(h || kk || l)) continue; const q = c.g2(h, kk, l); if (q > gm) continue; const F2 = c.F2([h, kk, l], ti); if (F2 > mx) mx = F2; o.push({ h: [h, kk, l], g: c.g([h, kk, l]), q, F2 }); }
    for (const p of o) p.ext = p.F2 < 1e-3 * mx && p.F2 < 0.02 * c.sites.length; o.max = mx; return (c.cache[k] = o);
  };
  const flat = (k) => (k[0] > 1e-4 ? [(F.D * k[2]) / k[0], (F.D * k[1]) / k[0]] : null), cyl = (k) => [Math.atan2(k[2], k[0]) / RAD, (F.R * k[1]) / Math.max(1e-6, Math.hypot(k[0], k[2]))];
  X.toFilm = (kind, k) => (kind === 'flat' ? flat(k) : cyl(k));

  /* 劳厄法：每个倒易点自选波长 λ = −2(ẑ·g)/g² */
  X.laue = function (P, c) {
    const S = X.tubeSpec({ ...P, filter: 'none' }), l0 = S.swl, l1 = 2.5, at = (l) => { const i = clamp(((l - S.lam[0]) / (S.lam[1] - S.lam[0])) | 0, 0, S.lam.length - 1); return S.raw[i]; }, U = X.orient(P.om, P.chi), ti = X.targets[P.target].i, o = new Map();
    for (const p of X.points(c, ti, 0.42, 9000)) { if (p.ext) continue; const v = U(p.g); if (v[0] >= -1e-6) continue; const l = (-2 * v[0]) / p.q; if (l < l0 || l > l1) continue; const k = [1 / l + v[0], v[1], v[2]], f = flat(k); if (!f || Math.abs(f[0]) > F.half || Math.abs(f[1]) > F.half) continue; const s2 = p.q / 4, I = (at(l) * l ** 4 * p.F2) / Math.max(1e-4, s2 * l * l) / c.V ** 2, id = Math.round(f[0] * 8) + ',' + Math.round(f[1] * 8), q = o.get(id); if (q) { q.I += I; q.n++; if (p.q < q.q) { q.h = p.h; q.q = p.q; q.l = l; } } else o.set(id, { u: f[0], v: f[1], h: p.h, q: p.q, l, I, n: 1, k: [k[0] * l, k[1] * l, k[2] * l] }); }
    return [...o.values()];
  };
  /* 转晶法：绕 y 轴旋转一周，倒易点两次穿过反射球 */
  X.rotation = function (P, c) {
    const t = X.targets[P.target], lam = t.am, U = X.orient(0, P.chi), o = [];
    for (const p of X.points(c, t.i, lam / 2, 9000)) { if (p.ext) continue; const v = U(p.g), x = (-lam * p.q) / 2, r = p.q - v[1] * v[1] - x * x; if (r < 1e-9) continue; for (const s of [1, -1]) { const z = s * Math.sqrt(r), k = [1 + lam * x, lam * v[1], lam * z], f = cyl(k); if (Math.abs(f[1]) > F.hy) continue; const st = (lam * Math.sqrt(p.q)) / 2, tt = 2 * Math.asin(Math.min(1, st)); o.push({ u: f[0], v: f[1], h: p.h, q: p.q, l: lam, I: ((p.F2 / c.V ** 2) * (1 + Math.cos(tt) ** 2)) / Math.max(0.05, lam * Math.abs(z)), k, tt: tt / RAD }); } }
    // 同一位置的等效点合并
    const m = new Map(); for (const s of o) { const id = Math.round(s.u * 4) + ',' + Math.round(s.v * 4), q = m.get(id); if (q) { q.I += s.I; q.n++; if (X.nice([q.h, s.h]) === s.h) q.h = s.h; } else m.set(id, Object.assign(s, { n: 1 })); } return [...m.values()];
  };
  /* 粉末法：各晶面族的圆锥 */
  X.cones = function (P, S) {
    const t = X.targets[P.target], T = X.tube(P), o = [], O = X.widthAt(P); let mx = 0;
    for (const [id, w] of S.c) { const c = X.phase(id); for (const q of c.list(t.am / 2 / Math.sin(86 * RAD), t.i)) for (const [lam, wt, b] of T.b > 1e-3 ? [[t.am, T.a, 0], [t.b, T.b, 1]] : [[t.am, T.a, 0]]) { const tt = X.tth(q.d, lam); if (!(tt < 176)) continue; const th = (tt / 2) * RAD, I = (wt * q.m * q.F2 * w * (1 + Math.cos(2 * th) ** 2)) / (c.V * c.V * c.rho * Math.sin(th) ** 2 * Math.cos(th)); mx = Math.max(mx, I); o.push({ id, h: q.h, fam: q.fam, d: q.d, m: q.m, tt, I, b, w: Math.max(0.42, O(tt) * 1.1), pole: S.ax && P.r < 0.999 ? X.pole(id, q.h, S.ax, P.r, 46) : null }); } }
    for (const r of o) r.I /= mx || 1; return o.filter((r) => r.I > 0.002);
  };

  /* 生成底片：返回宽高、黑度数组（0–1）、斑点或圆锥列表 */
  X.film = function (P, seed = 7) {
    const S = X.sampleOf(P), c = S.c.length ? X.phase(S.c[0][0]) : null, me = P.method, kind = me === 'laue' ? 'flat' : me === 'rot' ? 'cyl' : P.plate, W = kind === 'flat' ? 512 : 1080, H = kind === 'flat' ? 512 : 360, D = new Float32Array(W * H), hx = kind === 'flat' ? F.half : 180, hy = kind === 'flat' ? F.half : F.hy, u = X.rng(seed), px = (2 * hx) / W; let spots = [], cones = [];
    if (me === 'powder') {
      cones = X.cones(P, S); const nb = 1800, B = Array.from({ length: nb }, () => []), halo = new Float64Array(nb); cones.forEach((r, i) => { for (let k = Math.max(0, Math.floor((r.tt - 5 * r.w) * 10)); k <= Math.min(nb - 1, (r.tt + 5 * r.w) * 10); k++) B[k].push(i); });
      if (S.a.length) { const q = X.pattern({ ...P, start: 3, end: 160, step: 0.2, ds: 1, h: 0, s: 0, psi: 0 }), m = q.refl.reduce((a, r) => Math.max(a, r.I / 0.45), 1e-9) || 1, z = q.amo.reduce((a, v) => Math.max(a, v), 0); for (let k = 0; k < nb; k++) halo[k] = q.amo[clamp(Math.round((k / 10 - 3) / 0.2), 0, q.amo.length - 1)] / (S.c.length ? Math.max(m, z) : z * 1.4); }
      const NA = 1440; for (const r of cones) { const N = (r.m * 40) / (P.D / 1e4) ** 3; if (N > 4e4) { r.az = null; continue; } r.az = new Float32Array(NA); const per = N / NA; for (let i = 0; i < NA; i++) { const n = X.poisson(per, u); if (n) { const v = n / per; r.az[i] += v * 0.5; r.az[(i + 1) % NA] += v * 0.25; r.az[(i + NA - 1) % NA] += v * 0.25; } } }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const a = ((i + 0.5) / W) * 2 * hx - hx, b = hy - ((j + 0.5) / H) * 2 * hy; let kx, ky, kz; if (kind === 'flat') { const l = Math.hypot(F.D, a, b); kx = F.D / l; ky = b / l; kz = a / l; } else { const l = Math.hypot(F.R, b); kx = (Math.cos(a * RAD) * F.R) / l; kz = (Math.sin(a * RAD) * F.R) / l; ky = b / l; }
        const tt = Math.acos(clamp(kx, -1, 1)) / RAD, k = Math.min(nb - 1, (tt * 10) | 0); let v = halo[k] * 0.8; const L = B[k]; if (L.length) { const del = Math.atan2(kz, ky), ia = ((((del / (2 * Math.PI)) * NA) % NA) + NA) % NA; for (const q of L) { const r = cones[q], x = (tt - r.tt) / r.w; let I = r.I * (0.55 * Math.exp(-2.77 * x * x) + 0.45 / (1 + 4 * x * x)); if (r.pole) { const ca = Math.abs(Math.cos((r.tt / 2) * RAD) * Math.cos(del)), z = (Math.acos(Math.min(1, ca)) / RAD / 90) * 45, z0 = Math.min(44, z | 0); I *= r.pole[z0] + (r.pole[z0 + 1] - r.pole[z0]) * (z - z0); } if (r.az) I *= r.az[ia | 0]; v += I; } }
        D[j * W + i] = v;
      }
    } else if (c) {
      spots = me === 'laue' ? X.laue(P, c) : X.rotation(P, c); const mx = spots.reduce((a, s) => Math.max(a, s.I), 1e-30); for (const s of spots) s.I /= mx; spots = spots.filter((s) => s.I > 2e-5).sort((a, b) => b.I - a.I);
      for (const s of spots) { const A = s.I ** 0.55, sg = (kind === 'flat' ? 0.62 : 0.75) * (1 + 0.9 * s.I ** 0.3), x0 = (s.u + hx) / px, y0 = (hy - s.v) / ((2 * hy) / H), r = Math.ceil((3.4 * sg) / px), k = 1 / (2 * (sg / px) ** 2); for (let y = Math.max(0, Math.floor(y0 - r)); y <= Math.min(H - 1, y0 + r); y++) for (let x = Math.max(0, Math.floor(x0 - r)); x <= Math.min(W - 1, x0 + r); x++) D[y * W + x] += A * Math.exp(-((x + 0.5 - x0) ** 2 + (y + 0.5 - y0) ** 2) * k); }
    }
    // 透射束附近的散射背景与底片颗粒；光束挡片留下阴影
    const bs = 2.6, tex = cones.some((r) => r.pole); /* 有织构时缩短曝光，免得强弱弧段都饱和 */ for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = ((i + 0.5) / W) * 2 * hx - hx, b = hy - ((j + 0.5) / H) * 2 * hy, r = Math.hypot(kind === 'flat' ? a : a, b), q = j * W + i; let v = 0.05 * Math.exp(-r / 14) + 0.008; if (me === 'laue') v += 0.03 * Math.exp(-((r / 26) ** 2)); v = 1 - Math.exp(-(tex ? 1.7 * D[q] ** 0.85 + 3.1 * v ** 0.62 : 3.1 * (D[q] + v) ** 0.62)); if (r < bs) v *= 0.12; else if (r < bs + 0.8) v *= 0.12 + (0.88 * (r - bs)) / 0.8; D[q] = clamp(v + (u() - 0.5) * 0.035 * (0.5 + v), 0, 1); }
    return { kind, W, H, hx, hy, D, spots, cones, method: me };
  };

  /* 布拉格反射的示意振幅：N 层晶面、相邻光程差 2d sinθ */
  X.layers = (d, th, lam, N = 12) => { const p = (2 * Math.PI * 2 * d * Math.sin(th * RAD)) / lam, s = Math.sin(p / 2); return Math.abs(s) < 1e-7 ? 1 : (Math.sin((N * p) / 2) / (N * s)) ** 2; };
  if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
