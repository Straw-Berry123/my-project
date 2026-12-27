/* 控制台部件：旋钮、指针表、按键、示波剖面。 */
(function () {
  const SEM = window.SEM;
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const polar = (cx, cy, r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };

  /* 旋钮：拖动 / 滚轮 / 方向键 / 双击复位 */
  class Knob {
    constructor(o) {
      Object.assign(this, { size: 6.4, unit: '', format: (v) => v, log: false, step: 0.02, sweep: 270 }, o);
      this.def = this.value;
      const root = (this.root = el('div', 'knob')); root.style.setProperty('--w', this.size + 'rem');
      const id = 'k' + Math.random().toString(36).slice(2, 7);
      let ticks = '', labels = '';
      for (const t of this.marks) {
        const v = Array.isArray(t) ? t[0] : t, lab = Array.isArray(t) ? t[1] : t, a = this.angle(v);
        const [x0, y0] = polar(50, 50, 35.5, a), [x1, y1] = polar(50, 50, lab === '' ? 38.5 : 40.5, a), [tx, ty] = polar(50, 50, 47.2, a);
        ticks += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`; if (lab !== '') labels += `<text x="${tx}" y="${ty}">${lab}</text>`;
      }
      let knurl = ''; for (let i = 0; i < 48; i++) { const a = i * 7.5, [x0, y0] = polar(50, 50, 28.4, a), [x1, y1] = polar(50, 50, 31.6, a); knurl += `M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`; }
      root.innerHTML = `<span class="cap" id="${id}">${this.label}</span>
        <div class="dial" role="slider" tabindex="0" aria-label="${this.label}"><svg viewBox="0 0 100 100">
          <defs><radialGradient id="${id}a" cx=".38" cy=".28" r=".9"><stop offset="0" stop-color="#55595c"/><stop offset=".45" stop-color="#2a2d2f"/><stop offset="1" stop-color="#121415"/></radialGradient>
          <linearGradient id="${id}b" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#4a4e51"/><stop offset=".5" stop-color="#232628"/><stop offset="1" stop-color="#34383a"/></linearGradient>
          <filter id="${id}s" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="1.5" dy="4" stdDeviation="3" flood-opacity=".45"/></filter></defs>
          <g class="ticks">${ticks}</g>${labels}
          <circle cx="50" cy="50" r="31.8" fill="#0d0e0f" filter="url(#${id}s)"/><circle cx="50" cy="50" r="31.8" fill="url(#${id}a)"/>
          <g class="rot"><path d="${knurl}" stroke="#000" stroke-opacity=".55" stroke-width="1.3"/></g>
          <circle cx="50" cy="50" r="26.5" fill="#0b0c0d"/><circle cx="50" cy="50" r="25.8" fill="url(#${id}b)"/>
          <g class="rot"><line x1="50" y1="26" x2="50" y2="38" stroke="#f4f3ec" stroke-width="2.6" stroke-linecap="round"/><line x1="50" y1="18.6" x2="50" y2="21.8" stroke="#f4f3ec" stroke-width="2.6"/></g>
          <path d="M33 34a24 24 0 0 1 20-8.6" stroke="#fff" stroke-opacity=".16" stroke-width="2" fill="none" stroke-linecap="round"/>
        </svg></div><span class="out"></span>`;
      this.dial = root.querySelector('.dial'); this.rots = root.querySelectorAll('.rot'); this.out = root.querySelector('.out');
      this.dial.setAttribute('aria-valuemin', this.min); this.dial.setAttribute('aria-valuemax', this.max);
      this.bind(); this.show();
    }
    norm(v) { return this.log ? Math.log(v / this.min) / Math.log(this.max / this.min) : (v - this.min) / (this.max - this.min); }
    denorm(t) { t = clamp(t, 0, 1); return this.log ? this.min * (this.max / this.min) ** t : this.min + (this.max - this.min) * t; }
    angle(v) { return (this.norm(v) - 0.5) * this.sweep; }
    bind() {
      const d = this.dial; let on = null;
      d.addEventListener('pointerdown', (e) => { if (e.button) return; d.setPointerCapture(e.pointerId); on = { x: e.clientX, y: e.clientY, t: this.norm(this.value) }; e.preventDefault(); d.focus({ preventScroll: true }); });
      d.addEventListener('pointermove', (e) => { if (!on) return; const k = e.shiftKey ? 900 : 190; on.t = clamp(on.t + (e.clientX - on.x - (e.clientY - on.y)) / k, 0, 1); on.x = e.clientX; on.y = e.clientY; this.user(this.denorm(on.t)); });
      const up = () => (on = null); d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up);
      d.addEventListener('wheel', (e) => { e.preventDefault(); this.nudge(-Math.sign(e.deltaY)); }, { passive: false });
      d.addEventListener('dblclick', () => this.user(this.def));
      d.addEventListener('keydown', (e) => {
        const m = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
        if (m) { e.preventDefault(); e.stopPropagation(); this.nudge(m); } else if (e.key === 'Home') this.user(this.min); else if (e.key === 'End') this.user(this.max);
      });
    }
    nudge(n) { this.wheel = this.discrete ? this.discrete(this.value, n) : this.denorm(this.norm(this.value) + n * this.step); this.user(this.wheel); }
    user(v) { if (this.snap) v = this.snap(v); if (v === this.value) return; this.value = v; this.show(); this.onInput(v); }
    set(v) { if (v === this.value) return; this.value = v; this.show(); }
    show() {
      const t = this.format(this.value); this.rots.forEach((r) => r.setAttribute('transform', `rotate(${this.angle(this.value)} 50 50)`));
      const h = `${t}<small>${this.unitOf ? this.unitOf(this.value) : this.unit}</small>`; if (h !== this._h) { this.out.innerHTML = this._h = h; }
      this.dial.setAttribute('aria-valuenow', +(+this.value).toPrecision(4)); this.dial.setAttribute('aria-valuetext', `${t} ${this.unitOf ? this.unitOf(this.value) : this.unit}`);
    }
  }

  /* 对数刻度指针表 */
  class Meter {
    constructor({ title, unit, left, right, ticks, zone, zoneLabel }) {
      Object.assign(this, { left, right });
      const root = (this.root = el('div', 'meter')), cx = 100, cy = 132, R = 100;
      const pt = (t, r) => polar(cx, cy, r, (t - 0.5) * 84);
      let s = '';
      for (const [v, lab] of ticks) { const t = this.norm(v), [a, b] = pt(t, R), [c, d] = pt(t, lab ? R - 9 : R - 5), [e, f] = pt(t, R + 8); s += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#23282a" stroke-width="${lab ? 1.3 : 0.7}"/>`; if (lab) s += `<text x="${e}" y="${f}" font-size="8.6" text-anchor="middle" dominant-baseline="central">${lab}</text>`; }
      const arc = (t0, t1, r) => { const [a, b] = pt(t0, r), [c, d] = pt(t1, r); return `M${a} ${b}A${r} ${r} 0 0 1 ${c} ${d}`; };
      if (zone) { s += `<path d="${arc(0, this.norm(zone), R - 3)}" stroke="#c8402c" stroke-width="5" fill="none" opacity=".85"/>`; const [x, y] = pt(this.norm(zone) * 0.55, R - 14); s += `<text x="${x}" y="${y}" font-size="7.4" fill="#9c2d1c" text-anchor="middle" style="fill:#9c2d1c">${zoneLabel}</text>`; }
      root.innerHTML = `<div class="face"><svg viewBox="0 0 200 104" role="img"><path d="${arc(0, 1, R)}" stroke="#23282a" stroke-width="1" fill="none"/>${s}
        <text x="100" y="66" font-size="10.5" font-weight="600" text-anchor="middle">${title}</text><text x="100" y="78" font-size="8" text-anchor="middle" style="fill:#5b6366">${unit}</text>
        <g class="needle"><line x1="101.4" y1="134" x2="101.4" y2="40" stroke="#000" stroke-opacity=".16" stroke-width="2.2"/><line x1="100" y1="132" x2="100" y2="36" stroke="#c8402c" stroke-width="1.5"/></g>
        <circle cx="100" cy="110" r="17" fill="#1b1d1f"/></svg></div><p><b></b><span></span></p>`;
      this.needle = root.querySelector('.needle'); this.b = root.querySelector('b'); this.s = root.querySelector('span'); this.svg = root.querySelector('svg');
    }
    norm(v) { return Math.log(v / this.left) / Math.log(this.right / this.left); }
    set(v, text, note) {
      const t = Number.isFinite(v) && v > 0 ? clamp(this.norm(v), -0.03, 1.03) : -0.03;
      this.needle.style.transform = `rotate(${(t - 0.5) * 84}deg)`; if (this.b.textContent !== text) this.b.textContent = text; if (this.s.textContent !== note) this.s.textContent = note;
      this.svg.setAttribute('aria-label', text);
    }
  }

  /* 单选按键组 */
  function radioKeys(host, items, get, set) {
    const btns = items.map(([v, label, led, tip]) => { const b = el('button', '', label); b.type = 'button'; b.setAttribute('role', 'radio'); if (tip) b.title = tip; if (led) b.style.setProperty('--led', led); b.onclick = () => { set(v); sync(); }; b.dataset.v = v; host.append(b); return b; });
    host.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const i = btns.findIndex((b) => b.dataset.v === String(get())), b = btns[(i + d + btns.length) % btns.length]; b.click(); b.focus(); });
    const sync = () => btns.forEach((b) => { const on = b.dataset.v === String(get()); if (b.getAttribute('aria-checked') !== String(on)) { b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; } });
    sync(); return sync;
  }

  /* 三联剖面：形貌 / SE / BSE，横轴与上方图像逐像素对齐 */
  class Scope {
    constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.max = [0.2, 0.2]; }
    draw(E, pad, active) {
      const c = this.c, dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
      if (!w || !E.truth || !E.image || !E.beamPx) return;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const x = this.x; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
      const W = E.W, H = E.H, row = clamp(Math.floor(E.beamPx[1]), 0, H - 1), L = pad, PW = w - 2 * pad, sx = PW / W, T = E.truth, I = E.image, rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const lh = Math.min(1.12 * rem, h * 0.105), lanes = [0, 1, 2].map((i) => [(i * h) / 3 + lh, ((i + 1) * h) / 3 - 0.32 * rem]);
      const F = E.F, p = E.params, yb = (H - 1 - row) * W;
      // 形貌（沿光轴方向的高度）
      const hs = new Float32Array(W); let lo = -0.9, hi = 1.8;
      for (let i = 0; i < W; i++) { const j = (yb + i) * 4; hs[i] = (T[j] - p.cx) * F.up[0] + T[j + 1] * F.up[1]; lo = Math.min(lo, hs[i]); hi = Math.max(hi, hs[i]); }
      const [a0, b0] = lanes[0], Y = (v) => b0 - ((v - lo) / (hi - lo)) * (b0 - a0);
      const cols = [0, 1, 2].map((m) => { const k = E.element(m).color.map((v) => Math.round(60 + 175 * v)); return `rgb(${k})`; });
      let s = 0; const mat = (i) => T[(yb + i) * 4 + 3];
      for (let i = 1; i <= W; i++) if (i === W || mat(i) !== mat(s)) {
        x.beginPath(); x.moveTo(L + s * sx, b0); for (let k = s; k < i; k++) x.lineTo(L + k * sx, Y(hs[k])); x.lineTo(L + i * sx, Y(hs[Math.min(W - 1, i)])); x.lineTo(L + i * sx, b0); x.closePath(); x.fillStyle = cols[mat(s)]; x.globalAlpha = 0.85; x.fill(); s = i;
      }
      x.globalAlpha = 1;
      // 信号
      const rows = E.head.bh > 1 ? 3 : 1, val = [new Float32Array(W), new Float32Array(W)];
      for (let i = 0; i < W; i++) { let q = [0, 0], d = 0; for (let k = 0; k < rows; k++) { const j = ((H - 1 - clamp(row - k + 1, 0, H - 1)) * W + i) * 4; q[0] += I[j]; q[1] += I[j + 1]; d += I[j + 2]; } val[0][i] = d ? q[0] / d : NaN; val[1][i] = d ? q[1] / d : NaN; }
      const css = [getVar('--se'), getVar('--bse')], names = ['SE 产额', 'BSE 产额'];
      for (const ch of [0, 1]) {
        const [a, b] = lanes[ch + 1], v = val[ch]; const sorted = Array.from(v).filter(Number.isFinite).sort((m, n) => m - n), top = Math.max(0.04, (sorted[Math.floor(sorted.length * 0.985)] || 0.1) * 1.15);
        this.max[ch] += (top - this.max[ch]) * 0.12; const mx = this.max[ch], on = active === 'SPLIT' || active === ['SE', 'BSE'][ch];
        x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 1; x.beginPath(); x.moveTo(L, Math.round(b) + 0.5); x.lineTo(L + PW, Math.round(b) + 0.5); x.stroke();
        x.strokeStyle = css[ch]; x.globalAlpha = on ? 1 : 0.42; x.lineWidth = on ? 1.4 : 1; x.beginPath(); let pen = false;
        for (let i = 0; i < W; i++) { if (!Number.isFinite(v[i])) { pen = false; continue; } const X = L + (i + 0.5) * sx, yy = b - clamp(v[i] / mx, 0, 1.02) * (b - a); pen ? x.lineTo(X, yy) : x.moveTo(X, yy); pen = true; } x.stroke();
        x.globalAlpha = 1; x.font = `${0.75 * rem}px ${getVar('--font')}`; x.textBaseline = 'top'; x.fillStyle = css[ch]; x.fillText(p.scan === 'spot' ? `${names[ch]}　光束处 ${E.local[ch ? 'bse' : 'se'].toFixed(3)}` : names[ch], L + 2, a - lh + 2); x.textAlign = 'right'; x.fillText(`满刻度 ${mx.toFixed(2)} e⁻/入射电子`, L + PW - 2, a - lh + 2); x.textAlign = 'left';
      }
      x.font = `${0.75 * rem}px ${getVar('--font')}`; x.fillStyle = '#dfe4e6'; x.fillText('形貌与物相剖面', L + 2, a0 - lh + 2);
      const bx = L + (E.beamPx[0] + 0.5) * sx; x.strokeStyle = getVar('--ebeam'); x.globalAlpha = 0.9; x.lineWidth = 1; x.beginPath(); x.moveTo(bx, 0); x.lineTo(bx, h); x.stroke(); x.globalAlpha = 1;
    }
  }
  const vars = {}; const getVar = (n) => vars[n] || (vars[n] = getComputedStyle(document.documentElement).getPropertyValue(n).trim());

  Object.assign(SEM, { Knob, Meter, Scope, radioKeys, el, clamp, NS });
})();
