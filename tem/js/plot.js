/* 监视器下方的曲线：强度随深度的振荡、物镜传递函数、衍射强度随 1/d 的分布。 */
(function () {
  const SEM = window.SEM, T = window.TEM, col = { bf: '#9cc0ff', df: '#ffb245', ph: '#a6f0a0', tx: '#dfe4e6', dim: '#a3adb2', ax: 'rgba(255,255,255,.16)' };

  class Plot {
    constructor(c) { this.c = c; this.x = c.getContext('2d'); }
    begin() {
      const c = this.c, d = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return null; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
      const x = this.x, r = (this.r = parseFloat(getComputedStyle(document.documentElement).fontSize)); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); x.font = `${0.75 * r}px ${getComputedStyle(document.documentElement).getPropertyValue('--font')}`; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.lineWidth = 1;
      return { x, w, h, L: 0.9 * r, R: w - 0.8 * r, T: 1.9 * r, B: h - 1.45 * r };
    }
    axis(g, ticks, X, unit) { const { x, L, R, B } = g, r = this.r; x.strokeStyle = col.ax; x.beginPath(); x.moveTo(L, B + 0.5); x.lineTo(R, B + 0.5); x.stroke(); x.fillStyle = col.dim; const uw = x.measureText(unit).width; x.textAlign = 'right'; x.fillText(unit, R, B + 1.1 * r); for (const t of ticks) { const p = X(t); if (p > R - uw - 1.4 * r) continue; x.textAlign = p < L + r ? 'left' : 'center'; x.fillText(String(t), p, B + 1.1 * r); x.beginPath(); x.moveTo(p, B); x.lineTo(p, B + 0.25 * r); x.stroke(); } x.textAlign = 'left'; }
    legend(g, items) { // 宽度不够时先收紧间距，仍放不下的靠右写到第二行
      const { x, L, R } = g, r = this.r, q = items.filter((t) => t[0]), sum = q.reduce((a, t) => a + x.measureText(t[0]).width, 0), gap = SEM.clamp((R - L - sum) / Math.max(1, q.length - 1), 0.35 * r, 1.1 * r); let p = L, e = R, over = false; const rest = [];
      for (const [t, c] of q) { const w = x.measureText(t).width; if (over || p + w > R + 3) { over = true; rest.unshift([t, c, w]); continue; } x.fillStyle = c; x.fillText(t, p, 1.15 * r); p += w + gap; }
      for (const [t, c, w] of rest) { x.fillStyle = c; x.fillText(t, e - w, 2.35 * r); e -= w + gap; }
    }
    draw(E) {
      const g = this.begin(); if (!g) return; const p = E.params, s = E.spec;
      if (p.mode === 'dp') this.radial(g, E); else if (s.kind === 'foil') this.depth(g, E); else this.ctf(g, E);
    }
    depth(g, E) {
      const { x, L, R, T: top, B } = g, D = E.depthCurve(); if (!D) { this.legend(g, [['视场中心在孔内，没有试样', col.dim]]); return; } const tm = D.t, X = (v) => L + (v / tm) * (R - L), Y = (v) => B - v * (B - top), n = D.I.length - 1, xi = T.xi(E.spec.X, [D.B[D.j].h, D.B[D.j].k, D.B[D.j].l], E.params.kv);
      const st = [5, 10, 20, 50, 100].find((v) => tm / v < 6) || 100, tk = []; for (let v = 0; v < tm; v += st) tk.push(v); this.axis(g, tk, X, '深度 nm');
      for (const [j, c] of [[0, col.bf], [D.j, col.df]]) { x.strokeStyle = c; x.lineWidth = 1.5; x.beginPath(); D.I.forEach((r, i) => (i ? x.lineTo(X((tm * i) / n), Y(r[j])) : x.moveTo(X(0), Y(r[j])))); x.stroke(); } x.lineWidth = 1;
      const b = D.B[D.j], hide = E.spec.sym === '?'; this.legend(g, [['透射束', col.bf], [hide ? '最强衍射束' : `${(D.grain ? ['', '孪晶 ', '邻晶 '][D.grain] : '')}${[b.h, b.k, b.l].map((v) => (v < 0 ? '-' + -v : v)).join(' ')} 衍射束`, col.df], [hide ? '' : `ξ = ${xi.toFixed(0)} nm`, col.dim], [hide ? '' : `s = ${(b.s + D.ds[D.j]).toFixed(3).replace('-0.000', '0.000').replace('-', '−')}`, col.dim]]); this.xi = xi;
    }
    ctf(g, E) {
      const { x, L, R, T: top, B } = g, o = E.optic, a = E.aperture(), lim = T.infoLimit(o), km = Math.min(14, Math.max(1.2, Math.min(lim ? 1 / lim : 6, E.params.fov > 40 ? 480 / 2 / E.params.fov : 14) * 1.12)), X = (k) => L + (k / km) * (R - L), m = (top + B) / 2, Y = (v) => m - v * (B - top) * 0.48;
      const st = [0.2, 0.5, 1, 2, 5].find((v) => km / v < 7) || 5, tk = []; for (let v = 0; v < km; v += st) tk.push(+v.toFixed(1)); this.axis(g, tk, X, '空间频率 nm⁻¹'); x.strokeStyle = col.ax; x.beginPath(); x.moveTo(L, m); x.lineTo(R, m); x.stroke();
      if (a.r && a.r < km && !E.params.dark) { x.fillStyle = 'rgba(156,192,255,.10)'; x.fillRect(X(a.r), top, R - X(a.r), B - top); x.strokeStyle = 'rgba(156,192,255,.6)'; x.beginPath(); x.moveTo(X(a.r), top); x.lineTo(X(a.r), B); x.stroke(); }
      const N = Math.min(900, Math.round((R - L) * 2)); x.setLineDash([3, 3]); x.strokeStyle = 'rgba(223,228,230,.35)'; for (const sg of [1, -1]) { x.beginPath(); for (let i = 0; i <= N; i++) { const k = (km * i) / N, y = Y(sg * T.envelope(k, o)); i ? x.lineTo(X(k), y) : x.moveTo(X(k), y); } x.stroke(); } x.setLineDash([]);
      x.strokeStyle = col.ph; x.lineWidth = 1.4; x.beginPath(); for (let i = 0; i <= N; i++) { const k = (km * i) / N, y = Y(Math.sin(T.chi(k, o)) * T.envelope(k, o)); i ? x.lineTo(X(k), y) : x.moveTo(X(k), y); } x.stroke(); x.lineWidth = 1;
      this.legend(g, [['传递函数 sin χ', col.ph], [`首个零点 ${T.imageRes(o).toFixed(o.df < -500 ? 2 : 3)} nm`, col.dim]]);
    }
    radial(g, E) {
      const { x, L, R, T: top, B } = g, km = Math.min(E.kScale()[0] / 2, 14), X = (k) => L + (k / km) * (R - L), n = 260, v = new Float32Array(n), au = E.spec.id === 'au';
      const tk = [], st = [0.5, 1, 2, 5].find((q) => km / q < 8) || 5; for (let q = 0; q < km; q += st) tk.push(+q.toFixed(1)); this.axis(g, tk, X, '1/d  nm⁻¹');
      for (const s of E.spots) { const k = Math.hypot(s.x, s.y); if (k < 0.5 || k > km) continue; const sg = au ? 0.07 : 0.03, c = (k / km) * n, w = Math.max(1, (sg / km) * n); for (let i = Math.max(0, Math.floor(c - 4 * w)); i < Math.min(n, c + 4 * w); i++) v[i] += s.I * Math.exp(-0.5 * ((i + 0.5 - c) / w) ** 2); }
      if (E.bg) for (const h of E.bg.halo) if (h[0]) for (let i = 0; i < n; i++) v[i] += h[0] * 0.5 * Math.exp(-0.5 * ((((i + 0.5) / n) * km - h[1]) / h[2]) ** 2);
      const m = Math.max(...v) || 1, Y = (q) => B - Math.sqrt(q / m) * (B - top - 0.9 * this.r); x.strokeStyle = col.df; x.lineWidth = 1.4; x.beginPath(); v.forEach((q, i) => (i ? x.lineTo(X(((i + 0.5) / n) * km), Y(q)) : x.moveTo(X(0), Y(q)))); x.stroke(); x.lineWidth = 1;
      x.fillStyle = col.dim; x.textAlign = 'center'; let last = -99; for (let i = 2; i < n - 2; i++) if (v[i] > v[i - 1] && v[i] >= v[i + 1] && v[i] > 0.012 * m) { const k = ((i + 0.5) / n) * km, p = X(k); if (p - last < 2.5 * this.r || p > R - this.r) continue; last = p; x.fillText((1 / k).toFixed(3), p, Y(v[i]) - 0.3 * this.r); } x.textAlign = 'left';
      this.legend(g, [['衍射强度', col.df], ['峰上数字为 d，单位 nm', col.dim]]);
    }
  }
  T.Plot = Plot;
})();
