/* 谱图处理：寻峰与归属、基线、平滑、ATR 校正、Kubelka–Munk、Kramers–Kronig、读写谱图文件。 */
FTIR.define(function (F) {
  const LN10 = Math.LN10;
  F.absorb = (t) => { const a = new Float64Array(t.length); for (let i = 0; i < t.length; i++) a[i] = -Math.log(Math.max(t[i], 1e-6)) / LN10; return a; };
  F.km = (a) => a.map((v) => { const R = Math.min(Math.pow(10, -v), 1.2); return R >= 1 ? -((1 - R) ** 2) / 2 / R : ((1 - R) ** 2) / 2 / R; });
  /* 橡皮筋基线：下凸包 */
  F.baseline = function (x, y) {
    const n = x.length, h = [], lo = 3; const f = (i) => { let s = 0, c = 0; for (let j = Math.max(0, i - lo); j <= Math.min(n - 1, i + lo); j++) { s += y[j]; c++; } return s / c; }, g = new Float64Array(n); for (let i = 0; i < n; i++) g[i] = f(i);
    for (let i = 0; i < n; i++) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((g[b] - g[a]) * (x[i] - x[a]) >= (g[i] - g[a]) * (x[b] - x[a])) h.pop(); else break; } h.push(i); }
    const o = new Float64Array(n); let j = 0; for (let i = 0; i < n; i++) { while (j < h.length - 2 && i > h[j + 1]) j++; const a = h[j], b = h[Math.min(j + 1, h.length - 1)]; o[i] = y[i] - (b === a ? g[a] : g[a] + ((g[b] - g[a]) * (x[i] - x[a])) / (x[b] - x[a])); } return o;
  };
  /* Savitzky–Golay 二次平滑，半宽 m */
  F.smooth = function (y, m) {
    if (m < 1) return y; const n = y.length, o = new Float64Array(n), w = [], D = ((2 * m + 1) * (4 * m * m + 4 * m - 3)) / 3; for (let j = -m; j <= m; j++) w.push((3 * m * m + 3 * m - 1 - 5 * j * j) / D);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -m; j <= m; j++) s += w[j + m] * y[F.clamp(i + j, 0, n - 1)]; o[i] = s; } return o;
  };
  /* ATR 校正：按 dp ∝ 1/ν 折算到 1000 cm⁻¹ 处的穿透深度 */
  F.atrCorrect = (x, y) => y.map((v, i) => (v * x[i]) / 1000);

  /* 由 k(ν) 求 n(ν)：Maclaurin 隔点求和 */
  F.kk = function (x, k, ninf) {
    const n = x.length, h = (x[n - 1] - x[0]) / (n - 1), o = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = (i + 1) & 1; j < n; j += 2) s += (x[j] * k[j]) / (x[j] * x[j] - x[i] * x[i]); o[i] = ninf + (4 * h * s) / Math.PI; } return o;
  };

  /* 寻峰：极大值 + 突出度，抛物线内插定位 */
  F.peaks = function (x, y, { min = 0.03, noise = 0, max = 24, lo = 400, hi = 3950, skip = null } = {}) {
    let i0 = 0, i1 = x.length - 1; while (x[i0] < lo) i0++; while (x[i1] > hi) i1--;
    const nz = typeof noise === 'number' ? null : noise; // skip：光通量太低的点（探测器截止以外）不参与
    let a = Infinity, b = -Infinity; for (let i = i0; i <= i1; i++) { if (skip && skip(i)) continue; if (y[i] < a) a = y[i]; if (y[i] > b) b = y[i]; }
    const th = (b - a) * min, out = []; if (!(b > a)) return out;
    for (let i = i0 + 1; i < i1; i++) {
      if (!(y[i] > y[i - 1] && y[i] >= y[i + 1]) || (skip && skip(i))) continue;
      let l = y[i], r = y[i], j = i; while (j > i0 && y[--j] <= y[i]) if (y[j] < l) l = y[j]; const L = j; j = i; while (j < i1 && y[++j] <= y[i]) if (y[j] < r) r = y[j]; const R = j;
      const prom = y[i] - (L === i0 && y[L] <= y[i] ? (R === i1 && y[R] <= y[i] ? Math.min(l, r) : r) : R === i1 && y[R] <= y[i] ? l : Math.max(l, r)); if (prom < Math.max(th, 6 * (nz ? nz[i] : noise))) continue;
      const d = y[i - 1] - 2 * y[i] + y[i + 1], s = d ? (0.5 * (y[i - 1] - y[i + 1])) / d : 0, half = y[i] - prom / 2; let p = i, q = i; while (p > i0 && y[p] > half) p--; while (q < i1 && y[q] > half) q++;
      if (x[q] - x[p] > 120) { const w = (x[q] - x[p]) / 4; let a = i, c = i; while (a > i0 && x[i] - x[a] < w) a--; while (c < i1 && x[c] - x[i] < w) c++; if (y[i] - (y[a] + y[c]) / 2 < Math.max(0.06 * prom, 4 * (nz ? nz[i] : noise))) continue; } // 平坦基线的最高点不算峰
      let la = y[i], lb = y[i]; for (let a = i; a > i0 && x[i] - x[a] < 20; a--) la = Math.min(la, y[a]); for (let a = i; a < i1 && x[a] - x[i] < 20; a++) lb = Math.min(lb, y[a]);
      out.push({ loc: Math.min(prom, y[i] - Math.max(la, lb)), nu: x[i] + s * (s > 0 ? x[i + 1] - x[i] : x[i] - x[i - 1]), y: y[i] - 0.25 * (y[i - 1] - y[i + 1]) * s, i, prom, fwhm: x[q] - x[p] });
    }
    return out.sort((p, q) => q.prom - p.prom).slice(0, max).sort((p, q) => q.nu - p.nu);
  };
  /* 归属：把峰表与材料的谱带归属逐一配对，近者先得 */
  F.assign = function (pk, mats, { shift = 0, atm = null, res = 4, noise = 0 } = {}) {
    const ref = []; for (const m of mats) for (const [v, t] of m.as || []) ref.push({ v, t, m }); const pair = [];
    pk.forEach((p, i) => { p.as = ''; ref.forEach((r, j) => { const d = p.nu - r.v, tol = Math.max(14, r.v * 0.011, Math.min(160, p.fwhm * 0.4)) + shift, bias = shift ? d + shift * 0.35 : d; if (Math.abs(bias) < tol) pair.push([Math.abs(bias), i, j]); }); });
    const used = new Set(); pair.sort((a, b) => a[0] - b[0]).forEach(([, i, j]) => { if (pk[i].as || used.has(j)) return; pk[i].as = ref[j].t; pk[i].mat = ref[j].m; used.add(j); });
    // 背景与样品之间的大气差异 atm = [水汽, CO₂]（相对室内空气）决定残留谱线最多有多高
    if (atm) { const g = Math.max(1, (4 / res) ** 0.7), sat = (q) => (5 * q * g) / (1 + 2 * q) + 9 * noise, W = sat(atm[0]), C = sat(atm[1]); for (const p of pk) if (!p.as) { if (((p.nu > 2280 && p.nu < 2390) || (p.nu > 664 && p.nu < 672)) && p.loc < C) p.as = '大气 CO₂'; else if (((p.nu > 1390 && p.nu < 1900) || p.nu > 3540) && p.fwhm < 30 + 100 * Math.min(1, atm[0]) && p.loc < W) p.as = '大气水汽'; } }
    return pk;
  };

  /* ---------- 文件 ---------- */
  F.parseSpectrum = function (text) {
    const meta = {}, rows = []; let mode = 'table', dx = null;
    if (/^\s*##TITLE=/im.test(text)) { // JCAMP-DX（AFFN、PAC 及常见 DIFDUP）
      for (const m of text.matchAll(/^##([^=\r\n]+)=\s*(.*)$/gm)) meta[m[1].trim().toUpperCase()] = m[2].trim();
      const xf = +meta.XFACTOR || 1, yf = +meta.YFACTOR || 1, fx = +meta.FIRSTX, lx = +meta.LASTX, np = +meta.NPOINTS; dx = (lx - fx) / (np - 1); mode = 'jcamp';
      const body = (text.match(/##XYDATA=[^\n]*\n([\s\S]*?)(?:##END|##[A-Z])/i) || text.match(/##XYPOINTS=[^\n]*\n([\s\S]*?)(?:##END|##[A-Z])/i) || [])[1]; if (!body) throw new Error('JCAMP-DX 中没有可识别的数据段');
      if (/##XYPOINTS=/i.test(text)) for (const m of body.matchAll(/([-+\d.eE]+)\s*[,;\s]\s*([-+\d.eE]+)/g)) rows.push([+m[1] * xf, +m[2] * yf]);
      else { let k = 0, last = null, chk = false; for (const ln of body.split(/\r?\n/)) { const t = ln.replace(/\$\$.*/, '').trim(); if (!t) continue; const v = asdf(t); const ys = v.y; if (chk && ys.length) ys.shift(); chk = v.dif; if (v.dif && last !== null && ys.length) void 0; for (const y of ys) rows.push([(fx + k++ * dx), y * yf]); last = ys[ys.length - 1]; } }
    } else { const spec = /absorb|transm|reflect|ratio|吸光|透过|透射|反射/i.test(text.slice(0, 800)); for (const ln of text.split(/\r?\n/)) { const v = ln.trim().split(/[,;\t ]+/).map(Number); if (v.length >= 2 && v.slice(0, 2).every(Number.isFinite) && ln.trim()) rows.push(v.slice(0, spec ? 2 : 3)); } }
    const s = rows.filter((r) => r.every(Number.isFinite)).sort((a, b) => a[0] - b[0]).filter((r, i, a) => !i || r[0] > a[i - 1][0]); if (s.length < 20) throw new Error('有效数据不足 20 行');
    const um = /MICROM/i.test(meta.XUNITS || '') || s[s.length - 1][0] < 60; if (um) { for (const r of s) r[0] = 1e4 / r[0]; s.reverse(); }
    const x = s.map((r) => r[0]), y = s.map((r) => r[1]), z = s[0].length > 2 ? s.map((r) => r[2]) : null; let mx = -Infinity, md = [...y].sort((a, b) => a - b)[y.length >> 1]; for (const v of y) if (v > mx) mx = v;
    let kind = /ABSORB/i.test(meta.YUNITS || '') ? 'A' : /TRANSMIT|REFLECT/i.test(meta.YUNITS || '') ? 'T' : mx > 20 ? 'T' : md > 0.5 && mx < 1.3 ? 'T' : 'A', pct = kind === 'T' && mx > 2;
    return { title: meta.TITLE || '', x, y: pct ? y.map((v) => v / 100) : y, z, kind, mode };
  };
  function asdf(t) { // ASDF 解码：SQZ、DIF、DUP
    const SQ = '@ABCDEFGHI', sq = 'abcdefghi', DF = '%JKLMNOPQR', df = 'jklmnopqr', DU = 'STUVWXYZs', y = []; const m = t.match(/^\s*[-+]?[\d.]+(?:[eE][-+]?\d+)?/); let s = m ? t.slice(m[0].length) : t, dif = false, v = null, d = 0, md = 'v';
    for (const tk of s.match(/[@A-Ia-i%J-Rj-rS-Zs+\-]?[\d.]*(?:[eE][-+]?\d+)?/g) || []) {
      if (!tk) continue; const c = tk[0], rest = tk.slice(1); let k;
      if ((k = SQ.indexOf(c)) >= 0) { v = +(k + rest); md = 'v'; y.push(v); dif = false; } else if ((k = sq.indexOf(c)) >= 0) { v = -+(k + 1 + rest); md = 'v'; y.push(v); dif = false; }
      else if ((k = DF.indexOf(c)) >= 0) { d = +(k + rest); v += d; md = 'd'; y.push(v); dif = true; } else if ((k = df.indexOf(c)) >= 0) { d = -+(k + 1 + rest); v += d; md = 'd'; y.push(v); dif = true; }
      else if ((k = DU.indexOf(c)) >= 0) { let n = +(k + 1 + rest) - 1; while (n-- > 0) { if (md === 'd') v += d; y.push(v); } } else if (/[-+\d.]/.test(c) && Number.isFinite(+tk)) { v = +tk; md = 'v'; y.push(v); dif = false; }
    } return { y, dif };
  }
  const stamp = (h) => Object.entries(h).map(([k, v]) => `# ${k}: ${v}`).join('\n');
  F.toCSV = (nu, cols, head) => `${stamp(head)}\nwavenumber_cm-1,${Object.keys(cols).join(',')}\n` + Array.from(nu, (v, i) => [v.toFixed(3), ...Object.values(cols).map((c) => c[i].toPrecision(6))].join(',')).reverse().join('\n') + '\n';
  F.toJCAMP = function (nu, y, unit, title, head) {
    const n = nu.length, st = (nu[n - 1] - nu[0]) / (n - 1); let mx = 0; for (const v of y) mx = Math.max(mx, Math.abs(v)); const yf = mx / 1e6 || 1e-6, L = []; for (let i = 0; i < n; i += 8) L.push([(nu[0] + i * st).toFixed(4), ...Array.from(y.slice(i, i + 8), (v) => Math.round(v / yf))].join(' '));
    return [`##TITLE=${title} (SIMULATED)`, '##JCAMP-DX=4.24', '##DATA TYPE=INFRARED SPECTRUM', '##ORIGIN=FTIR simulator, not experimental data', '##OWNER=PUBLIC DOMAIN', ...Object.entries(head).map(([k, v]) => `##$${k}=${v}`), '##XUNITS=1/CM', `##YUNITS=${unit}`, '##XFACTOR=1.0', `##YFACTOR=${yf}`, `##FIRSTX=${nu[0]}`, `##LASTX=${nu[n - 1]}`, `##NPOINTS=${n}`, `##FIRSTY=${y[0]}`, `##DELTAX=${st}`, '##XYDATA=(X++(Y..Y))', ...L, '##END='].join('\r\n') + '\r\n';
  };
  /* 透过谱反演光学常数：k = A·ln10/(4πνd)，n 由 KK 关系求得，迭代扣除界面反射 */
  F.invert = function (x, A, dum, ninf) {
    const st = 2, lo = Math.ceil(x[0]), hi = Math.floor(x[x.length - 1]), N = Math.floor((hi - lo) / st) + 1, X = new Float64Array(N), k = new Float64Array(N); for (let i = 0; i < N; i++) X[i] = lo + i * st;
    const a = F.resample(x, A, X), base = F.baseline(X, a); for (let i = 0; i < N; i++) k[i] = Math.max(0, (base[i] * LN10) / (4 * Math.PI * X[i] * dum * 1e-4)); let n = F.kk(X, k, ninf);
    for (let it = 0; it < 4; it++) { const L = [{ er: 1, ei: 0 }, { er: 0, ei: 0, d: dum }, { er: 1, ei: 0 }], m = new Float64Array(N); for (let i = 0; i < N; i++) { L[1].er = n[i] ** 2 - k[i] ** 2; L[1].ei = 2 * n[i] * k[i]; const r = ((n[i] - 1) ** 2 + k[i] ** 2) / ((n[i] + 1) ** 2 + k[i] ** 2), t = Math.exp(-4 * Math.PI * k[i] * X[i] * dum * 1e-4); m[i] = -Math.log(((1 - r) ** 2 * t) / (1 - r * r * t * t)) / LN10; } const b = F.baseline(X, m); for (let i = 0; i < N; i++) k[i] = Math.max(0, k[i] + ((base[i] - b[i]) * LN10) / (4 * Math.PI * X[i] * dum * 1e-4)); n = F.kk(X, k, ninf); }
    return { x: X, n, k };
  };
});
