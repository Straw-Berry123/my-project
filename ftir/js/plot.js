/* 谱图屏：坐标、曲线、峰标、光标与缩放。波数轴按惯例从大到小。 */
(function () {
  const F = window.FTIR, clamp = F.clamp, FONT = '"Bahnschrift","DIN Alternate","Noto Sans SC","Microsoft YaHei UI","PingFang SC",system-ui,sans-serif';
  const GROUPS = [[3700, 3110, 'O–H / N–H'], [3110, 2780, 'C–H'], [2300, 2060, '三键 / 累积双键'], [1850, 1650, 'C=O'], [1650, 1480, 'C=C / N–H'], [1480, 400, '指纹区']];
  const nice = (span, n) => { const r = span / n, p = 10 ** Math.floor(Math.log10(r)), q = r / p; return (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10) * p; };
  class Plot {
    constructor(c) { this.c = c; this.x = c.getContext('2d'); this.full = [400, 4000]; this.v = [400, 4000]; this.iv = null; this.mode = 'A'; this.cur = null; this.pins = []; this.y = [0, 1]; this.hot = -1; }
    size() { const c = this.c; if (this.fixed) { const q = this.fixed; Object.assign(this, { d: q.d, W: q.w, Hh: q.h, rem: q.rem, L: 3.5 * q.rem, R: q.w - 0.9 * q.rem, T: 3.45 * q.rem, B: q.h - 1.75 * q.rem }); return; } const d = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); this.dirty = true; } this.d = d; this.W = w; this.Hh = h; const r = (this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize)); this.L = 3.5 * r; this.R = w - 0.9 * r; const h0 = c.nextElementSibling, ex = h0 ? Math.max(0, h0.offsetHeight - 2 * r) : 0; if (ex !== this.ex) { this.ex = ex; this.dirty = true; c.parentNode.style.setProperty('--ph', ex + 'px'); } this.T = 3.45 * r + ex; this.B = h - 1.75 * r; }
    get span() { return this.mode === 'I' ? this.iv || (this.iv = [-0.04, 0.12]) : this.v; }
    X(nu) { const [a, b] = this.span, t = (nu - a) / (b - a); return this.mode === 'I' ? this.L + t * (this.R - this.L) : this.R - t * (this.R - this.L); }
    inv(px) { const [a, b] = this.span, t = (px - this.L) / (this.R - this.L); return this.mode === 'I' ? a + t * (b - a) : b - t * (b - a); }
    Y(v) { return this.B - ((v - this.y[0]) / (this.y[1] - this.y[0])) * (this.B - this.T); }
    pinCol(c) { return this.light ? ({ '#ffb245': '#c46a00', '#b9c4ff': '#4356d6', '#ff8f9c': '#c2334a', '#8fd3ff': '#1a7ab8', '#d8e06a': '#7f8a00' })[c] || c : c; }
    zoom(k, px) { const s = this.span, c = this.inv(px), lim = this.mode === 'I' ? this.ilim || [-0.04, 0.3] : this.full, min = this.mode === 'I' ? 0.002 : 24, w = clamp((s[1] - s[0]) * k, min, lim[1] - lim[0]), u = (c - s[0]) / (s[1] - s[0]); s[0] = clamp(c - u * w, lim[0], lim[1] - w); s[1] = s[0] + w; this.dirty = true; }
    pan(dx) { const s = this.span, lim = this.mode === 'I' ? this.ilim || [-0.04, 0.3] : this.full, w = s[1] - s[0], d = (dx / (this.R - this.L)) * w * (this.mode === 'I' ? -1 : 1); s[0] = clamp(s[0] + d, lim[0], lim[1] - w); s[1] = s[0] + w; this.dirty = true; }
    reset() { if (this.mode === 'I') this.iv = null; else this.v = [...this.full]; this.dirty = true; }
    get zoomed() { return this.mode !== 'I' && this.v[1] - this.v[0] < this.full[1] - this.full[0] - 1; }

    /* 纵轴范围：只看可见且有光通量的区段 */
    range(D) {
      const [a, b] = this.span; if (this.mode === 'I') { const I = D.ifg; if (!I) return [-1, 1]; let m = 0; const NS = F.bench.NS, dx = F.bench.DX, i0 = clamp(Math.floor(a / dx) + NS, 0, I.length), i1 = clamp(Math.ceil(b / dx) + NS, 0, I.length); for (let i = i0; i < i1; i++) m = Math.max(m, Math.abs(I[i])); m = m || 1; return [-m * 1.12, m * 1.12]; }
      if (this.mode === 'S') { let m = 0; for (let i = 0; i < D.nu.length; i++) if (D.nu[i] >= a && D.nu[i] <= b) m = Math.max(m, D.b[i], D.s[i]); return [Math.min(0, -m * 0.02), m * 1.08 || 1]; }
      let lo = Infinity, hi = -Infinity; const scan = (nu, y, dark) => { for (let i = 0; i < nu.length; i++) { const v = nu[i]; if (v < a || v > b || (dark && dark.some((r) => v > r[0] && v < r[1]))) continue; const q = y[i]; if (q < lo) lo = q; if (q > hi) hi = q; } }; scan(D.nu, D.y, D.dark); for (const p of this.pins) if (p.on !== false && p.y) scan(p.nu, p.y, D.dark);
      if (!(hi > lo)) { lo = 0; hi = 1; }
      if (this.mode === 'T') { hi = Math.min(Math.max(hi, lo + 0.002), 1.4); lo = Math.max(lo, -0.05); const s = hi - lo; return [lo < 0.25 ? Math.min(0, lo) : lo - s * 0.3, hi + s * 0.06]; }
      const s = Math.max(hi - lo, 1e-6); return [lo < 0 ? lo - s * 0.05 : lo < 0.35 * hi ? 0 - s * 0.02 : lo - s * 0.06, hi + s * (this.showPeaks ? 0.22 : 0.08)];
    }

    curve(nu, y, col, w, alpha = 1, dash) {
      const x = this.x, [a, b] = this.span, n = nu.length, PW = (this.R - this.L) * this.d; x.save(); x.beginPath(); x.rect(this.L, this.T - 0.6 * this.rem, this.R - this.L, this.B - this.T + 0.6 * this.rem); x.clip(); x.strokeStyle = col; x.lineWidth = w; x.globalAlpha = alpha; x.lineJoin = 'round'; if (dash) x.setLineDash(dash); x.beginPath();
      let i0 = 0, i1 = n - 1; while (i0 < n - 1 && nu[i0 + 1] < a) i0++; while (i1 > 0 && nu[i1 - 1] > b) i1--; const dense = i1 - i0 > PW * 2.5;
      if (!dense) { for (let i = i0; i <= i1; i++) { const X = this.X(nu[i]), Y = this.Y(y[i]); i === i0 ? x.moveTo(X, Y) : x.lineTo(X, Y); } }
      else { let px = null, mn = 0, mx = 0, f = 0, l = 0; const put = () => { const X = px / this.d; x.lineTo(X, this.Y(f)); x.lineTo(X, this.Y(mn)); x.lineTo(X, this.Y(mx)); x.lineTo(X, this.Y(l)); }; for (let i = i0; i <= i1; i++) { const p = Math.round(this.X(nu[i]) * this.d), v = y[i]; if (p !== px) { if (px !== null) put(); px = p; mn = mx = f = v; } if (v < mn) mn = v; if (v > mx) mx = v; l = v; } put(); }
      x.stroke(); x.restore();
    }

    draw(D) {
      this.size(); if (!this.W || !D) return; const x = this.x, r = this.rem, d = this.d, m = this.mode; x.setTransform(d, 0, 0, d, 0, 0); const K = this.light ? { line: '#04705a', text: '#1f2426', dim: '#464e51', grid: 'rgba(0,0,0,.10)', ideal: '#000' } : { line: '#45e6bd', text: '#dfe4e6', dim: '#a3adb2', grid: 'rgba(255,255,255,.085)', ideal: '#ffffff' }; if (this.light) { x.fillStyle = '#fff'; x.fillRect(0, 0, this.W, this.Hh + 200); } else x.clearRect(0, 0, this.W, this.Hh);
      const goal = this.range(D); if (this.last !== m) { this.y = goal; this.last = m; } else { const k = 0.34, e = Math.abs(goal[0] - this.y[0]) + Math.abs(goal[1] - this.y[1]); if (e > (goal[1] - goal[0]) * 0.003) { this.y = [this.y[0] + (goal[0] - this.y[0]) * k, this.y[1] + (goal[1] - this.y[1]) * k]; this.dirty = true; } else { this.y = goal; this.dirty = false; } }
      const { L, R, T, B } = this, fs = 0.75 * r; x.font = `${fs}px ${FONT}`; x.textBaseline = 'middle'; const [a, b] = this.span;
      // 无光通量与无实测数据的区段
      const notes = []; if (m !== 'I') { const band = (p, q, col, txt, hatch) => { const X0 = clamp(this.X(q), L, R), X1 = clamp(this.X(p), L, R); if (X1 - X0 < 1) return; x.fillStyle = col; x.fillRect(X0, T, X1 - X0, B - T); if (hatch) { x.save(); x.beginPath(); x.rect(X0, T, X1 - X0, B - T); x.clip(); x.strokeStyle = 'rgba(255,217,138,.16)'; x.lineWidth = 1; x.beginPath(); for (let i = X0 - (B - T); i < X1; i += 7) { x.moveTo(i, B); x.lineTo(i + (B - T), T); } x.stroke(); x.restore(); } if (X1 - X0 > 2.2 * r) notes.push([(X0 + X1) / 2, X1 - X0 < txt.length * fs * 1.05, txt]); }; // 文字留到曲线之后再写，免得被噪声盖住
        for (const q of D.dark || []) band(q[0], q[1], 'rgba(255,255,255,.055)', '无光通量'); if (m !== 'S') for (const q of D.nodata || []) band(q[0], q[1], 'rgba(255,217,138,.03)', '无实测数据', true); }
      // 网格与刻度
      x.strokeStyle = K.grid; x.lineWidth = 1; x.fillStyle = K.dim; x.beginPath(); const sx = nice(b - a, clamp((R - L) / (5.2 * r), 3, 12)); x.textAlign = 'center'; const nd = m === 'I' ? Math.max(0, -Math.floor(Math.log10(sx) + 1e-9)) : 0; for (let v = Math.ceil(a / sx - 1e-9) * sx; v <= b + 1e-9; v += sx) { const X = Math.round(this.X(v)) + 0.5; x.moveTo(X, T); x.lineTo(X, B); x.fillText(Math.abs(v) < 1e-9 ? '0' : v.toFixed(nd), clamp(X, L + 0.8 * r, R - 0.8 * r), B + 0.75 * r); }
      const [y0, y1] = this.y, pc = m === 'T' ? 100 : 1, sy = nice((y1 - y0) * pc, clamp((B - T) / (2.6 * r), 2, 8)), yd = Math.max(0, -Math.floor(Math.log10(sy) + 1e-9)); x.textAlign = 'right'; if (m !== 'I') for (let v = Math.ceil((y0 * pc) / sy) * sy; v <= y1 * pc; v += sy) { const Y = Math.round(this.Y(v / pc)) + 0.5; if (Y < T - 2) continue; x.moveTo(L, Y); x.lineTo(R, Y); const t = Math.abs(v) < sy * 1e-6 ? '0' : sy < 1e-3 ? (v * 1000).toFixed(Math.max(0, yd - 3)) : v.toFixed(yd); x.fillText(t, L - 0.45 * r, Y); } x.stroke();
      x.textAlign = 'left'; x.fillStyle = K.text; const milli = m !== 'I' && sy < 1e-3, unit = ({ A: D.unit || '吸光度', T: (D.refl ? '反射率' : '透过率') + ' / %', S: '单光束强度 / 相对值', I: '探测器信号 / 相对值' })[m] + (milli ? ' × 10⁻³' : ''); x.fillText(unit, L, T - 0.8 * r); const uL = L + x.measureText(unit).width + 0.9 * r, uR = R - x.measureText('波数 / cm⁻¹').width - 0.9 * r; x.textAlign = 'right'; x.fillText(m === 'I' ? '光程差 / cm' : '波数 / cm⁻¹', R, T - 0.8 * r);
      if (m === 'A' || m === 'T') { x.font = `${0.7 * r}px ${FONT}`; x.textAlign = 'center'; for (const [p, q, t] of GROUPS) { const X0 = clamp(this.X(p), L, R), X1 = clamp(this.X(q), L, R), w = X1 - X0; if (w < t.length * 0.5 * r) continue; x.fillStyle = 'rgba(163,173,178,.75)'; const lw = x.measureText(t).width, xx = clamp((X0 + X1) / 2, uL + lw / 2, uR - lw / 2); if (Math.abs(xx - (X0 + X1) / 2) < Math.max(4, w / 2 - lw * 0.3) && uL + lw < uR) x.fillText(t, xx, T - 0.8 * r); } x.font = `${fs}px ${FONT}`; }
      // 曲线
      if (m === 'I') { if (D.ifg) { const n = D.ifg.length; if (this.ix?.length !== n) { this.ix = new Float32Array(n); for (let i = 0; i < n; i++) this.ix[i] = (i - F.bench.NS) * F.bench.DX; } this.ilim = [this.ix[0], this.ix[n - 1]]; if (!this.iv || this.iv[1] > this.ilim[1] + 1e-6) this.iv = [Math.max(-0.03, this.ilim[0]), Math.min(0.06, this.ilim[1])]; this.curve(this.ix, D.ifg, K.line, 1.1); } return; }
      const write = () => { for (const [X, turn, txt] of notes) { x.save(); x.font = `${fs}px ${FONT}`; x.translate(X, (T + B) / 2); if (turn) x.rotate(-Math.PI / 2); const w = x.measureText(txt).width + 0.7 * r; x.fillStyle = this.light ? 'rgba(255,255,255,.88)' : 'rgba(12,14,15,.88)'; x.fillRect(-w / 2, -0.7 * r, w, 1.4 * r); x.textAlign = 'center'; x.fillStyle = this.light ? '#6b4e00' : '#ffd98a'; x.fillText(txt, 0, 0); x.restore(); } };
      if (m === 'S') { this.curve(D.nu, D.b, K.dim, 1.1); this.curve(D.nu, D.s, K.line, 1.3); write(); x.textAlign = 'right'; x.fillStyle = K.dim; x.fillText('背景', R - 0.4 * r, T + 0.8 * r); x.fillStyle = K.line; x.fillText('样品', R - 2.8 * r, T + 0.8 * r); this.cursor(D); return; }
      if (D.ideal && this.showIdeal) this.curve(D.ideal.nu, D.ideal.y, K.ideal, 1, 0.5, [5, 4]);
      for (const p of this.pins) if (p.on !== false && p.y) this.curve(p.nu, p.y, this.pinCol(p.color), 1.15, 0.92);
      this.curve(D.nu, D.y, K.line, 1.45); write();
      // 峰标
      if (this.showPeaks && D.peaks) { const up = m === 'A', used = []; x.font = `${0.72 * r}px ${FONT}`; const P = D.peaks.map((p, i) => ({ p, i })).filter(({ p, i }) => p.nu > a && p.nu < b && (i === this.hot || !/^大气/.test(p.as))).sort((u, w) => (w.i === this.hot) - (u.i === this.hot) || w.p.prom - u.p.prom); for (const { p, i } of P) { const X = this.X(p.nu); if (used.some((u) => Math.abs(u - X) < 0.86 * r)) continue; used.push(X); const Y = this.Y(up ? p.y : F.pow10(-p.y)), hot = i === this.hot, e = up ? -1 : 1, Y1 = clamp(Y + e * 0.45 * r, T + 2.4 * r, B - 2.4 * r); x.strokeStyle = hot ? '#fff' : this.light ? '#8b918e' : 'rgba(223,228,230,.45)'; x.beginPath(); x.moveTo(X, Y1 - e * 0.3 * r); x.lineTo(X, Y1); x.stroke(); x.save(); x.translate(X, Y1 + e * 0.2 * r); x.rotate(-Math.PI / 2); x.textAlign = up ? 'left' : 'right'; x.fillStyle = hot ? '#fff' : K.text; x.fillText(p.nu < 1000 && D.dv < 0.3 ? p.nu.toFixed(1) : p.nu.toFixed(D.dv < 0.3 ? 1 : 0), 0, 0); x.restore(); } x.font = `${fs}px ${FONT}`; }
      this.cursor(D);
    }
    cursor(D) { if (this.cur === null) return; const x = this.x, X = this.X(this.cur); if (X < this.L || X > this.R) return; x.strokeStyle = this.lock ? '#b9c4ff' : 'rgba(185,196,255,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(X, this.T); x.lineTo(X, this.B); x.stroke(); const y = this.mode === 'S' ? D.s : D.y; if (!y) return; const v = F.at(D.nu, y, this.cur), Y = this.Y(v); if (Y > this.T - 4 && Y < this.B + 4) { x.fillStyle = '#b9c4ff'; x.beginPath(); x.arc(X, Y, 3, 0, 7); x.fill(); } }
  }
  F.pow10 = (v) => Math.exp(v * Math.LN10); F.Plot = Plot; F.FONT = FONT;
})();
