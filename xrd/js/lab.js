/* 实验台状态：参数、扫描进度与各项数据处理结果的缓存。不涉及界面，可在 Node 中直接调用。 */
(function (g) {
  const X = g.XRD, RAD = Math.PI / 180, { clamp } = X;
  const SCAN = ['sample', 'target', 'kv', 'ma', 'filter', 'det', 'ds', 'rs', 'start', 'end', 'step', 'time', 'D', 'e', 'r', 's', 'h', 'z'], FILM = ['sample', 'target', 'kv', 'ma', 'filter', 'D', 'e', 'r', 'method', 'plate', 'om', 'chi'];
  const INSTR = { target: 'Cu', kv: 40, ma: 40, filter: 'beta', det: 'psd', ds: 1, rs: 0.15, step: 0.02, time: 0.5, h: 0, z: 0, psi: 0, hkl: [1, 1, 1], th: 20, om: 0, chi: 0, method: 'laue', plate: 'flat' };
  X.hues = ['#9cc0ff', '#86e3b4', '#d9a8ff', '#ff9aa6'];

  class Lab {
    constructor(sample = 'si') { this.P = { ...INSTR, ...this.preset(sample) }; this.V = { chosen: null, strip: false, smooth: 0 }; this.pins = []; this.seed = 1; this.v = { pat: 0, ana: 0, film: 0, set: 0 }; this.sw = 1; this.at = 0; this.to = 0; this.wait = 0; this.rebuild(); this.finish(); this.at = this.to; }
    preset(id) { const s = X.samples[id]; return { sample: id, D: s.D, e: s.e, r: s.r, s: s.s, start: s.range[0], end: s.range[1], h: 0, z: 0 }; }
    static defaults() { return { ...INSTR }; }
    get S() { return X.samples[this.P.sample]; }
    /* 主相；非晶试样没有晶体 */
    get crystal() { const c = this.S.c[0]; return c ? X.phase(c[0]) : null; }
    get lam() { return X.targets[this.P.target].a1; }
    get lamK() { return X.targets[this.P.target].am; }
    /* 已选定的物相：未指定时，已知试样取其组成，未知样留空 */
    get phases() { return this.V.chosen || (this.S.hide || this.S.id === 'cuni' ? [] : this.S.c.map((c) => c[0])); }

    set(p, { sweep = false } = {}) {
      const P = this.P, old = { ...P }; Object.assign(P, p); const t = X.targets[P.target];
      if (P.filter === 'mono' && P.det === 'psd') { if (p.det === 'psd') P.filter = 'beta'; else P.det = 'point'; } // 弯晶单色器配点探测器
      const lim = Math.floor((t.W * 1000) / P.kv / 5) * 5; if (P.ma > lim) P.ma = lim; if (P.end - P.start < 2) P.end = P.start + 2;
      const ch = (L) => L.some((k) => P[k] !== old[k]); if (p.sample !== undefined && p.sample !== old.sample) { this.V.chosen = null; this.sel = -1; }
      this.v.set++; if (ch(SCAN) || sweep) { this.rebuild(); if (sweep) this.sweep(); else if (this.sw < 1 && ch(['sample'])) this.sweep(); } if (ch(FILM)) this.filmOld = true; return this;
    }
    view(p) { const s = this.V.strip, m = this.V.smooth; Object.assign(this.V, p); if (s !== this.V.strip || m !== this.V.smooth) { this.process(); this.stale = true; this.wait = 0; } else if ('chosen' in p) this.identify(); this.v.set++; }
    rebuild() { this.pat = X.pattern(this.P); this.raw = X.count(this.pat.y, this.P.time, this.seed); this.process(); this.stale = true; this.wait = 0.28; this.extra = {}; this.v.pat++; }
    process() { const { pat, V, P } = this; let y = this.raw; if (V.strip) y = X.strip(pat.x, y, P.target); if (V.smooth) { const n = Math.max(2, Math.round((0.35 * X.widthAt(P)((P.start + P.end) / 2)) / P.step)); y = Float64Array.from(X.smooth(y, n), (v) => Math.max(0, v)); } this.y = y; }
    sweep(d = 2.6) { this.sw = 0; this.dur = d; }
    rescan(d) { this.seed++; this.rebuild(); this.sweep(d); this.v.set++; }
    /* 叠加一条对照谱；o 为相对当前参数的改动，省略时留存当前谱 */
    pin(label, o) { const cols = ['#8fd3ff', '#c8a6ff', '#86e3b4', '#ff9aa6'], col = cols.find((c) => !this.pins.some((p) => p.col === c)) || cols[0]; let x = this.pat.x, y = this.y; if (o) { const P = { ...this.P, ...(o.sample ? this.preset(o.sample) : {}), start: this.P.start, end: this.P.end, ...o }, q = X.pattern(P); x = q.x; y = Float64Array.from(q.y, (v) => v * P.time); } this.pins.push({ x, y, label, col }); if (this.pins.length > 4) this.pins.shift(); this.v.set++; }
    get busy() { return this.sw < 1 || this.stale; }

    /* 推进扫描；扫描完毕且参数停稳后再做数据处理 */
    step(dt) {
      if (this.sw < 1) { this.sw = Math.min(1, this.sw + dt / (this.dur || 2.6)); this.at = this.P.start + (this.P.end - this.P.start) * this.sw; if (this.sw >= 1) this.to = this.park; return; }
      if (this.at !== this.to) { this.at += (this.to - this.at) * (this.jump ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(this.to - this.at) < 0.01) this.at = this.to; } // 扫描以外的时候，测角仪平稳地转到 to
      if (this.stale) { this.wait -= dt; if (this.wait <= 0) this.finish(); }
    }
    finish() { this.sw = 1; this.A = X.analyze(this.P, this.pat, this.y, this.V.strip); this.stale = false; this.identify(); const p = this.A.peaks.reduce((a, b) => (b.h > (a ? a.h : 0) ? b : a), null); this.to = this.park = p ? p.x : (this.P.start + this.P.end) / 2; }
    settle() { if (this.stale || this.sw < 1) this.finish(); this.at = this.to; return this; }
    identify() {
      const { P, A } = this, ids = this.phases; this.hits = X.match(A.peaks, P, ids); this.qt = ids.length ? X.quant(A.peaks, P, ids) : []; this.xc = this.S.a.length ? X.crystallinity(this.pat.x, A) : null; this.extra = {}; this.v.ana++;
    }

    /* 已选物相都不能解释的衍射峰 */
    get left() { return this.A.peaks.filter((q) => !q.beta && !this.phases.some((id) => X.card(id, this.P.target).lines.some((l) => Math.abs(l.tth - q.x) < 0.15 + 0.35 * q.w))); }

    /* 按需计算的几项分析 */
    lazy(k, f) { return k in this.extra ? this.extra[k] : (this.extra[k] = f()); }
    get wh() { return this.lazy('wh', () => { const c = this.S.c[0]; return c ? X.wh(this.A.peaks, this.P, c[0]) : null; }); }
    get lattice() { return this.lazy('lat', () => { const c = this.S.c[0]; return c ? X.lattice(this.A.peaks, this.P, c[0]) : null; }); }
    get stress() { return this.lazy('st', () => (this.S.c.length ? X.stress(this.P, this.seed) : null)); }
    get pole() {
      return this.lazy('pole', () => { const c = this.S.c[0]; if (!c) return null; const C = X.phase(c[0]), ax = this.S.ax || C.list(1, 0)[0].h, seen = [], out = []; for (const q of [{ h: ax }, ...this.pat.refl.filter((r) => r.id === c[0]).sort((a, b) => b.F2 * b.m - a.F2 * a.m)]) { const n = Math.abs(gcd3(q.h)), h = q.h.map((v) => v / n), k = X.hklText(X.nice(C.family(h))); if (seen.includes(k)) continue; seen.push(k); out.push({ h, y: X.pole(c[0], h, ax, this.P.r, 61) }); if (out.length > 3) break; } return { ax, L: out, random: !this.S.ax || this.P.r > 0.999 }; });
    }
    get film() { if (this.filmOld || !this._film) { this._film = X.film(this.P, 7); this.filmOld = false; this.v.film++; } return this._film; }
    get tube() { const { target, kv, ma, filter } = this.P, k = [target, kv, ma, filter].join(); if (this.tk !== k) { this.tk = k; this._tube = X.tubeSpec(this.P); } return this._tube; }

    /* 选定晶面 (hkl) 的反射：级数 m = 2d sinθ/λ，沿 [hkl]* 方向连续变化 */
    get plane() {
      const c = this.crystal, { hkl, th } = this.P; if (!c || !hkl.some(Boolean)) return null; const k = [this.P.sample, hkl, this.lamK].join(); if (this.pk !== k) {
        this.pk = k; const d = 1 / Math.sqrt(c.g2(...hkl)), lam = this.lamK, ti = X.targets[this.P.target].i, n = 1400, x = new Float64Array(n), y = new Float64Array(n), ord = []; let mx = 0; const F0 = c.sites.reduce((s, a) => s + a.occ * X.el[a.el].Z, 0) ** 2;
        for (let i = 0; i < n; i++) { const t = 1 + (88 * i) / (n - 1), m = (2 * d * Math.sin(t * RAD)) / lam; x[i] = t; y[i] = (X.layers(d, t, lam, 14) * c.F2(hkl.map((v) => v * m), ti)) / F0; mx = Math.max(mx, y[i]); }
        for (let m = 1; m <= 12; m++) { const s = (m * lam) / (2 * d); if (s >= 1) break; const F2 = c.F2(hkl.map((v) => v * m), ti); ord.push({ m, th: Math.asin(s) / RAD, F2, ext: F2 < 1e-5 * F0 }); }
        this._pl = { d, lam, x, y, mx, ord, F0 };
      }
      const q = this._pl, m = (2 * q.d * Math.sin(th * RAD)) / q.lam; return Object.assign(q, { m, near: Math.max(1, Math.round(m)), I: X.layers(q.d, th, q.lam, 14) });
    }
    /* 结构因子的矢量合成：各原子的散射振幅与相位 */
    argand(h) { const c = this.crystal; if (!c) return null; const ti = X.targets[this.P.target].i, s2 = c.g2(...h) / 4, L = c.sites.map((s) => { const e = X.el[s.el], [f1, f2] = e.ano[ti], T = s.occ, f0 = X.f0(s.el, s2), ph = 2 * Math.PI * (h[0] * s.p[0] + h[1] * s.p[1] + h[2] * s.p[2]), re = (f0 + f1) * T, im = f2 * T; return { el: s.el, p: s.p, ph, f: re, x: re * Math.cos(ph) - im * Math.sin(ph), y: re * Math.sin(ph) + im * Math.cos(ph) }; }); const x = L.reduce((a, v) => a + v.x, 0), y = L.reduce((a, v) => a + v.y, 0); return { L, x, y, F: Math.hypot(x, y), sum: L.reduce((a, v) => a + Math.abs(v.f), 0) }; }
  }
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a)), gcd3 = (h) => gcd(gcd(h[0], h[1]), h[2]) || 1;
  X.gcd3 = gcd3; X.Lab = Lab; if (typeof module !== 'undefined' && module.exports) module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);
