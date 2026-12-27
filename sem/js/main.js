/* 装配：布局、控制台、监视器交互、引导实验与主循环。 */
(function () {
  const SEM = window.SEM, { Knob, Meter, Scope, radioKeys, el, clamp, V } = SEM;
  const $ = (id) => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = $('gl'), root = document.documentElement;
  let G, E, R, ui = {}, rect = {}, mon = {}, dpr = 1, lesson = null, tween = null;

  /* ---------- 布局 ---------- */
  function layout() {
    const w = innerWidth, h = innerHeight, stack = w < 900 || h < 520;
    const rem = stack ? 15 : clamp(Math.min(w / 1440, h / 860) * 16, 12, 34);
    root.style.fontSize = rem + 'px'; document.body.classList.toggle('stack', stack);
    if (!stack) {
      const free = h - 14.6 * rem - (3.4 + 2.3 + 10.6 + 1.4) * rem;
      root.style.setProperty('--col', clamp(Math.min((free * 4) / 3 + 2.1 * rem, w * 0.345), 20 * rem, 46 * rem) + 'px');
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const oy = stack ? scrollY : 0, box = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top + oy, w: b.width, h: b.height }; };
    rect = box($('chamber')); mon = box($('screen'));
    const ch = stack ? mon.y + mon.h + 4 : h, cw = stack ? root.clientWidth : w; // 竖向滚动条不算进画布宽度
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  }

  /* ---------- 参数 ---------- */
  const sig2 = (v) => +(+v).toPrecision(2);
  function apply(patch, { animate = 0 } = {}) {
    if (!animate || reduced) { tween = null; E.set(patch); syncUI(); return; }
    const from = {}, to = {}, now = {};
    for (const k in patch) (['kv', 'spot', 'tilt', 'dwell', 'fov', 'cx', 'cz'].includes(k) && patch[k] !== E.params[k] ? (from[k] = E.params[k], to[k] = patch[k]) : (now[k] = patch[k]));
    E.set(now); tween = Object.keys(to).length ? { from, to, t: 0, d: animate } : null; syncUI();
  }
  function stepTween(dt) {
    if (!tween) return;
    tween.t = Math.min(1, tween.t + dt / tween.d); const k = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2, p = {};
    for (const i in tween.to) { const a = tween.from[i], b = tween.to[i]; p[i] = tween.t === 1 ? b : ['kv', 'spot', 'dwell', 'fov'].includes(i) ? a * (b / a) ** k : a + (b - a) * k; }
    E.set(p); if (tween.t === 1) tween = null; syncUI();
  }
  const user = (patch) => { tween = null; E.set(patch); syncUI(); };

  function buildConsole() {
    const p = E.params, els = SEM.elements, beam = $('bankBeam').lastElementChild, smp = $('bankSample').lastElementChild, res = $('bankResult').lastElementChild;
    const K = (ui.knobs = {});
    K.kv = new Knob({ label: '加速电压', unit: 'kV', size: 7.4, min: 1, max: 30, log: true, value: p.kv, marks: [1, 2, [3, ''], 5, [7, ''], 10, [15, ''], 20, 30], step: 0.03, snap: (v) => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v * 2) / 2), format: (v) => v.toFixed(1), onInput: (kv) => user({ kv }) });
    K.spot = new Knob({ label: '束斑直径', unit: 'nm', size: 6.1, min: 5, max: 500, log: true, value: p.spot, marks: [5, 10, [20, ''], [50, 50], 100, [200, ''], 500], step: 0.035, snap: sig2, format: (v) => String(sig2(v)), onInput: (spot) => user({ spot }) });
    K.dwell = new Knob({ label: '驻留时间', size: 6.1, min: 0.05, max: 30, log: true, value: p.dwell, marks: [[0.05, '.05'], [0.1, ''], [0.2, ''], [0.5, '.5'], [1, 1], [2, ''], [5, 5], [10, ''], 30], step: 0.035, snap: sig2, format: (v) => (v < 1 ? String(Math.round(v * 1000)) : String(sig2(v))), unitOf: (v) => (v < 1 ? 'ns' : 'µs'), onInput: (dwell) => user({ dwell }) });
    K.tilt = new Knob({ label: '入射角', unit: '°', size: 6.1, min: 0, max: 60, value: p.tilt, marks: [0, [10, ''], [15, 15], [20, ''], 30, [40, ''], 45, [50, ''], 60], step: 1 / 30, snap: Math.round, format: (v) => String(Math.round(v)), onInput: (tilt) => user({ tilt }) });
    K.z = new Knob({ label: '原子序数', size: 6.1, min: 0, max: els.length - 1, value: SEM.nearestElementIndex(p.Z[0]), marks: [4, 14, 29, 47, 74, 83].map((z) => [SEM.nearestElementIndex(z), z]), discrete: (v, n) => clamp(v + Math.sign(n), 0, els.length - 1), snap: Math.round, format: (i) => 'Z ' + els[Math.round(i)].Z, onInput: (i) => { const Z = [...E.params.Z]; Z[E.params.region] = els[i].Z; R.selFlash = 0.7; user({ Z }); } });
    const cp = el('div', 'couple', `<button type="button" role="switch" aria-labelledby="cpT"><i></i></button><b id="cpT"></b><span id="cpI"></span>`);
    ui.couple = cp.firstElementChild; ui.couple.onclick = () => user({ couple: !E.params.couple });
    beam.append(K.kv.root, K.spot.root, K.dwell.root, cp);
    const ph = el('div', 'phase', '<div class="tile"></div><div class="phases" role="radiogroup" aria-label="选择物相"></div>'); ui.tile = ph.firstElementChild;
    ui.syncPhase = radioKeys(ph.lastElementChild, [[0, '<i></i>A 基底'], [1, '<i></i>B 晶体与片层'], [2, '<i></i>C 颗粒与埋藏球']], () => E.params.region, (r) => { R.selFlash = 0.9; user({ region: r }); });
    ui.swatch = [...ph.querySelectorAll('.phases i')];
    smp.append(K.tilt.root, ph, K.z.root);
    ui.res = new Meter({ title: '空间分辨率', unit: '等效刀口宽度', left: 5000, right: 2, ticks: [[5000, '5 µm'], [2000], [1000, '1 µm'], [500], [200], [100, '100'], [50], [20], [10, '10'], [5], [2, '2 nm']] });
    ui.snr = new Meter({ title: '信噪比', unit: '单像素，平坦区', left: 0.5, right: 50, zone: 5, zoneLabel: '难以辨认', ticks: [[0.5, '0.5'], [1, '1'], [2, '2'], [3], [5, '5'], [10, '10'], [20, '20'], [30], [50, '50']] });
    res.append(ui.res.root, ui.snr.root);
    $('bAbout').onclick = openAbout; $('bSave').onclick = saveImage;
    $('bReset').onclick = () => { endLesson(); apply({ kv: 10, spot: 40, tilt: 0, dwell: 3, couple: true, Z: [14, 29, 79], region: 0, fov: 9.6, cx: 0, cz: 0, mode: 'SE', scan: 'slow' }, { animate: 0.7 }); setView('chamber'); };
  }

  function buildMonitor() {
    ui.syncMode = radioKeys($('modeKeys'), [['SE', 'SE', '#17b894', 'SE 二次电子：形貌衬度'], ['BSE', 'BSE', '#ef8a17', 'BSE 背散射电子：成分衬度'], ['SPLIT', '对照', '#5468ff', '对照：左 SE，右 BSE']], () => E.params.mode, (mode) => user({ mode }));
    ui.syncScan = radioKeys($('scanKeys'), [['trace', '逐点', 0, '逐点：放慢到能看清每一行'], ['slow', '慢扫'], ['fast', '快扫'], ['spot', '定点', 0, '定点：电子束停在一处']], () => E.params.scan, (scan) => { if (scan === 'spot' && !E.park) E.park = E.beamPx ? [...E.beamPx] : [240, 180]; user({ scan }); });
    const s = $('screen'), sp = $('splitter');
    const at = (e) => { const b = s.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width, 0, 0.999), clamp((e.clientY - b.top) / b.height, 0, 0.999)]; };
    let down = false;
    s.addEventListener('pointerdown', (e) => { if (e.target === sp || e.button) return; down = true; s.setPointerCapture(e.pointerId); const [u, v] = at(e); park(u * E.W, v * E.H); });
    s.addEventListener('pointermove', (e) => { if (down) { const [u, v] = at(e); park(u * E.W, v * E.H); } });
    s.addEventListener('pointerup', () => (down = false)); s.addEventListener('pointercancel', () => (down = false));
    s.addEventListener('wheel', (e) => { e.preventDefault(); const [u, v] = at(e); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016), u, v); }, { passive: false });
    s.addEventListener('keydown', (e) => { if (e.target === sp) return; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const k = e.shiftKey ? 20 : 4, b = E.park && E.params.scan === 'spot' ? E.park : E.beamPx; park(clamp(b[0] + d[0] * k, 0, E.W - 1), clamp(b[1] + d[1] * k, 0, E.H - 1)); });
    let sd = false; const setS = (u) => { R.split = clamp(u, 0.02, 0.98); sp.style.left = R.split * 100 + '%'; sp.setAttribute('aria-valuenow', Math.round(R.split * 100)); };
    sp.addEventListener('pointerdown', (e) => { sd = true; sp.setPointerCapture(e.pointerId); e.stopPropagation(); }); sp.addEventListener('pointermove', (e) => sd && setS(at(e)[0])); sp.addEventListener('pointerup', () => (sd = false));
    sp.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.03, ArrowRight: 0.03 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setS(R.split + d); } });
    ui.setSplit = setS; setS(0.5);
    $('databar').innerHTML = `<span id="dbA"></span><span class="z"><button type="button" id="zo" aria-label="放大视场">−</button><span id="dbF"></span><button type="button" id="zi" aria-label="缩小视场">+</button></span><span><i class="bar" id="dbB"></i> <span id="dbS"></span></span><span class="sim">模拟图像，非实验数据</span>`;
    $('zo').onclick = () => zoom(1.35, 0.5, 0.5); $('zi').onclick = () => zoom(1 / 1.35, 0.5, 0.5);
    ui.scope = new Scope($('scopeCanvas'));
  }
  function zoom(k, u, v) {
    const p = E.params, fov = clamp(p.fov * k, 2, 9.6), ar = E.H / E.W, d = p.fov - fov;
    const lim = (9.6 - fov) / 2 + 1e-6, cx = clamp(p.cx + (u - 0.5) * d, -lim, lim), cz = clamp(p.cz + (v - 0.5) * d * ar, -lim * ar, lim * ar);
    if (fov !== p.fov) user({ fov, cx, cz });
  }
  function park(px, row) { E.park = [px, row]; if (E.params.scan !== 'spot') user({ scan: 'spot' }); }
  function parkAtSample(q) { // 样品坐标 → 当前视场像素（按真值图匹配最近点）
    const T = E.truth; if (!T) return false; let b = -1, bd = 1e9;
    for (let i = 0, n = E.W * E.H; i < n; i += 3) { const j = i * 4, d = (T[j] - q[0]) ** 2 + (T[j + 2] - q[1]) ** 2; if (d < bd) { bd = d; b = i; } }
    E.park = [b % E.W, E.H - 1 - Math.floor(b / E.W)]; return true;
  }

  /* ---------- 样品室交互 ---------- */
  const VIEWS = {
    chamber: { label: '样品室', az: -0.34, el: 0.235, dist: 46, tx: 1.4, ty: 4.9, tz: 0 },
    sample: { label: '样品', az: -0.32, el: 0.66, dist: 22, tx: 0.2, ty: -0.6, tz: 0, cut: false },
    volume: { label: '作用体积', az: -0.10, el: 0.16, dist: 15, follow: true },
    column: { label: '镜筒', az: -0.42, el: 0.10, dist: 92, tx: 0, ty: 16, tz: 0 },
  };
  function setView(name) {
    const v = VIEWS[name]; ui.view = name; R.cam.follow = v.follow ? 1 : 0; R.cam.rate = 2.6;
    for (const k of ['az', 'el', 'dist', 'tx', 'ty', 'tz']) if (v[k] !== undefined) R.cam.goal[k] = v[k];
    [...$('views').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === name));
    setToggle('cut', v.cut !== false);
  }
  function setToggle(k, on) { R.view[k] = k === 'proj' ? +on : on; const b = $('toggles').querySelector(`[data-t=${k}]`); if (b) b.setAttribute('aria-pressed', !!on); }
  function buildChamber() {
    for (const k in VIEWS) { const b = el('button', '', VIEWS[k].label); b.type = 'button'; b.dataset.v = k; b.onclick = () => { if (k === 'volume' && E.scanning && E.beamPx) { ui.prevScan = E.params.scan; park(...(E.park || E.beamPx)); } setView(k); }; $('views').append(b); }
    const tg = [['cut', '剖切'], ['ghost', '轮廓'], ['proj', '图像贴合'], ['labels', '标注']];
    for (const [k, t] of tg) { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', !!R.view[k]); b.dataset.t = k; b.onclick = () => setToggle(k, !R.view[k]); $('toggles').append(b); }
    const c = $('chamber'), g = R.cam.goal, ptr = new Map(); let moved = 0, pinch = 0;
    const isUI = (e) => e.target.closest('button,#card,#viewbar,#tools');
    c.addEventListener('pointerdown', (e) => { if (isUI(e)) return; c.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; c.classList.add('drag'); });
    c.addEventListener('pointermove', (e) => {
      const q = ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) g.dist = clamp((g.dist * pinch) / d, 3, 95); pinch = d; moved = 99; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 5) return; R.cam.rate = 14;
      if (e.shiftKey || e.buttons === 4) { const s = (g.dist * 0.6) / rect.h; g.tx -= dx * s * Math.cos(g.az); g.tz += dx * s * Math.sin(g.az); g.ty += dy * s; R.cam.follow = 0; } else { g.az -= dx * 0.006; g.el = clamp(g.el + dy * 0.005, -0.12, 1.45); }
    });
    const up = (e) => { if (ptr.delete(e.pointerId) && e.type === 'pointerup' && moved < 5 && !ptr.size) pick(e); pinch = 0; if (!ptr.size) c.classList.remove('drag'); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (e.target.closest('#card')) return; e.preventDefault(); R.cam.rate = 9; g.dist = clamp(g.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0013), 3, 95); }, { passive: false });
  }
  function pick(e) { // 选择屏幕上离单击处最近、且光束可到达的表面点
    const T = E.truth, b = $('chamber').getBoundingClientRect(); if (!T) return;
    const x = e.clientX - b.left, y = e.clientY - b.top; let best = -1, bs = 1e9;
    for (let i = 0, n = E.W * E.H; i < n; i += 2) { const q = R.project(E.toWorld([T[i * 4], T[i * 4 + 1], T[i * 4 + 2]]), rect), d = Math.hypot(q.x - x, q.y - y); if (d > 14) continue; const s = d * 0.35 + q.w * 6; if (s < bs) { bs = s; best = i; } }
    if (best >= 0) park(best % E.W, E.H - 1 - Math.floor(best / E.W));
  }

  /* ---------- 引导实验 ---------- */
  function buildLessons() {
    SEM.lessons.forEach((L, i) => { const b = el('button', '', `<i></i>${L.name}`); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.onclick = () => (lesson && lesson.i === i ? endLesson() : go(i, 0)); $('lessons').append(b); });
    $('card').addEventListener('click', (e) => { const a = e.target.dataset.a; if (a === 'next') { const n = SEM.lessons[lesson.i].steps.length; lesson.s + 1 < n ? go(lesson.i, lesson.s + 1) : endLesson(); } else if (a === 'prev') go(lesson.i, lesson.s - 1); else if (a === 'end') endLesson(); });
  }
  function go(i, s) {
    const L = SEM.lessons[i], st = L.steps[s]; lesson = { i, s, spot: st.spot, row: st.row };
    [...$('lessons').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    const c = $('card'), last = s === L.steps.length - 1; c.hidden = false;
    c.innerHTML = `<h3>${st.title}</h3><p>${st.text}</p><footer><span class="dots" aria-label="第 ${s + 1} 步，共 ${L.steps.length} 步">${L.steps.map((_, k) => `<i class="${k <= s ? 'on' : ''}"></i>`).join('')}</span>${s ? '<button type="button" data-a="prev">上一步</button>' : ''}${last ? '' : '<button type="button" data-a="end">退出</button>'}<button type="button" class="go" data-a="next">${last ? '完成' : '下一步'}</button></footer>`;
    if (st.split) ui.setSplit(st.split);
    apply(Object.assign({ region: 0 }, st.set, { heldCurrent: st.set.heldCurrent }), { animate: 1.0 }); if (st.set.heldCurrent) E.set({ heldCurrent: st.set.heldCurrent });
    setView(st.view); lesson.pending = true;
  }
  function endLesson() { lesson = null; $('card').hidden = true; [...$('lessons').children].forEach((b) => b.setAttribute('aria-pressed', 'false')); }
  function lessonTick() { // 视场动画结束、真值图更新后再放置光束
    if (!lesson || !lesson.pending || E.viewDirty || E.rbTru.busy) return;
    if (lesson.spot) parkAtSample(lesson.spot);
    else if (lesson.row && !tween) { const t = E.park; parkAtSample(lesson.row); E.head.row = Math.max(0, Math.floor(E.park[1] / 8) * 8 - 8); E.head.x = 0; E.park = t; }
    if (!tween) lesson.pending = false;
  }

  /* ---------- 界面同步 ---------- */
  const setT = (n, t) => { if (n.textContent !== t) n.textContent = t; };
  const nm = (v) => (v >= 995 ? (v / 1000).toFixed(v >= 9950 ? 0 : 1) + ' µm' : v >= 10 ? Math.round(v) + ' nm' : v.toFixed(1) + ' nm');
  function syncUI() {
    const p = E.params, K = ui.knobs; if (!K) return;
    K.kv.set(p.kv); K.spot.set(p.spot); K.dwell.set(p.dwell); K.tilt.set(p.tilt); K.z.set(SEM.nearestElementIndex(p.Z[p.region]));
    ui.couple.setAttribute('aria-checked', p.couple); setT($('cpT'), p.couple ? '束流随束斑变化' : '束流固定'); const I = E.current; setT($('cpI'), `${I < 10 ? I.toFixed(1) : I < 1000 ? Math.round(I) : (I / 1000).toFixed(1) + ' n'}${I < 1000 ? ' p' : ''}A`);
    ui.syncPhase(); ui.syncMode(); ui.syncScan();
    const css = (e) => `rgb(${e.color.map((c) => Math.round(255 * Math.pow(c, 0.7)))})`;
    ui.swatch.forEach((s, i) => (s.style.background = css(E.element(i))));
    const e = E.element(p.region), h = `<span>${e.Z}</span><b>${e.sym}</b><em>${e.name}</em><small>${e.rho.toFixed(2)} g/cm³</small>`; if (ui._t !== h) { ui.tile.innerHTML = ui._t = h; ui.tile.style.setProperty('--tone', css(e)); }
    setT($('dbA'), `${p.kv.toFixed(1)} kV   ${sig2(p.spot)} nm   ${Math.round(p.tilt)}°`); setT($('dbF'), `视场 ${p.fov.toFixed(1)} µm`);
    const nice = [0.2, 0.5, 1, 2].filter((v) => v <= p.fov * 0.24).pop() || 0.2; $('dbB').style.width = (nice / p.fov) * mon.w + 'px'; setT($('dbS'), nice < 1 ? nice * 1000 + ' nm' : nice + ' µm');
    setT($('tagL'), p.mode === 'BSE' ? 'BSE' : 'SE'); $('tagL').style.color = p.mode === 'BSE' ? 'var(--bse)' : 'var(--se)'; setT($('tagR'), p.mode === 'SPLIT' ? 'BSE' : ''); $('tagR').style.color = 'var(--bse)'; $('splitter').hidden = p.mode !== 'SPLIT';
  }
  function syncMeters() {
    const s = E.stats, p = E.params; if (!s) return;
    const bse = p.mode === 'BSE', d = bse ? s.resBSE : s.resSE, r = bse ? s.snrBSE : s.snrSE, probe = 0.573 * p.spot, sym = E.element(p.region).sym, ch = bse ? 'BSE' : 'SE';
    const why = E.pixelNm * 0.5 > d ? '受限于像素尺寸' : d < probe * 1.3 ? '受限于束斑' : '受限于作用体积';
    ui.res.set(d, `${ch}  ${nm(d)}`, why);
    ui.snr.set(r, `${ch}  ${r < 10 ? r.toFixed(1) : Math.round(r)}`, E.doseCapped ? `按上限 ${E.dose} e⁻/像素` : `${E.dose} e⁻/像素`);
    ui.res.svg.setAttribute('aria-label', `${sym} 上 ${ch} 的等效刀口宽度 ${nm(d)}`);
  }
  function autoLevels() { // 以 8×8 像素块平均后的分位数定黑白电平，避免噪声影响
    const I = E.image, W = E.W, H = E.H, v = [[], []]; if (!I) return;
    for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) { let a = 0, b = 0, d = 0; for (let j = 1; j < 8; j += 2) for (let i = 1; i < 8; i += 2) { const k = ((y + j) * W + x + i) * 4; a += I[k]; b += I[k + 1]; d += I[k + 2]; } if (d > 0) { v[0].push(a / d); v[1].push(b / d); } }
    if (v[0].length < 40) return;
    v.forEach((q, c) => { q.sort((m, n) => m - n); const lo = q[Math.floor(q.length * 0.01)], hi = q[Math.floor(q.length * 0.985)], s = Math.max(hi - lo, 0.012), L = R.levels, A = lo - 0.10 * s, B = hi + 0.10 * s, k = ui.lv ? 0.22 : 1; L[c * 2] += (A - L[c * 2]) * k; L[c * 2 + 1] += (B - L[c * 2 + 1]) * k; });
    ui.lv = true;
  }

  /* 三维标注：锚点投影 + 引线 */
  const LAB = [
    { id: 'pole', cls: '', a: () => [-7.6, 21.8, 3], off: [-7.2, -1.2], html: () => '<b>物镜极靴</b><span>前方剖开，铜色为励磁线圈</span>' },
    { id: 'bse', cls: 'bse', a: () => [SEM.DET_R[1] * 0.86, SEM.DET_H + 0.2, 6.2], off: [2.4, -3.4], html: () => `<b>环形 BSE 探测器</b><span>${R.sig.bse.toFixed(3)} e⁻/入射电子</span>` },
    { id: 'se', cls: 'se', a: () => V.add(SEM.ETD_POS, [0.6, -2.0, 1.2]), off: [-1.5, 3.2], html: () => `<b>E–T 二次电子探测器</b><span>${R.sig.se.toFixed(3)} e⁻/入射电子</span>` },
    { id: 'vol', cls: 'vol', a: () => { const l = R.landW, r = SEM.rangeKO(E.element(E.landMat), E.params.kv); return [l[0], l[1] - Math.min(r * 0.45, 3.4), l[2]]; }, off: [-9.5, 4.2], html: () => { const e = E.element(E.landMat), r = SEM.rangeKO(e, E.params.kv); return `<b>作用体积</b><span>${e.name}，射程约 ${nm(r * 1000)}</span>`; } },
  ];
  function labels() {
    const host = $('labels'), svg = $('leaders'), show = R.view.labels && !document.body.classList.contains('stack'), rem = parseFloat(root.style.fontSize);
    if (!ui.lab) ui.lab = LAB.map((l) => { const d = el('div', l.cls), ln = document.createElementNS(SEM.NS, 'line'), c = document.createElementNS(SEM.NS, 'circle'); c.setAttribute('r', 2.5); host.append(d); svg.append(ln, c); return { d, ln, c, l, h: '' }; });
    const cardTop = $('card').hidden ? rect.h : $('card').offsetTop - 10, cardR = $('card').hidden ? 0 : $('card').offsetLeft + $('card').offsetWidth + 10;
    for (const u of ui.lab) {
      const q = R.project(u.l.a(), rect), far = R.cam.cur.dist > 60 && u.l.id === 'vol';
      const h = u.l.html(); if (h !== u.h) { u.d.innerHTML = u.h = h; u.w = u.d.offsetWidth; u.hh = u.d.offsetHeight; }
      let x = q.x + u.l.off[0] * rem, y = q.y + u.l.off[1] * rem;
      if (u.l.id === 'vol' && ui.view === 'volume') { x = q.x + rect.w * 0.17; y = q.y + rect.h * 0.16; }
      const inside = q.w > 0 && q.x > 0 && q.x < rect.w && q.y > 0 && q.y < rect.h;
      x = clamp(x, 14.5 * rem * (y < 17 * rem ? 1 : 0) + 1.6 * rem, rect.w - (u.w || 120) - 1.4 * rem); y = clamp(y, 6.2 * rem, rect.h - (u.hh || 40) - 1.2 * rem);
      const hit = x < cardR && y + (u.hh || 40) > cardTop, on = show && inside && !far && !hit;
      u.d.style.display = u.ln.style.display = u.c.style.display = on ? '' : 'none'; if (!on) continue;
      u.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const right = x > q.x, ex = right ? x - 6 : x + u.w + 6, ey = y + rem * 0.6;
      u.ln.setAttribute('x1', q.x); u.ln.setAttribute('y1', q.y); u.ln.setAttribute('x2', ex); u.ln.setAttribute('y2', ey); u.c.setAttribute('cx', q.x); u.c.setAttribute('cy', q.y);
    }
    if (!ui.rng) ui.rng = [['se', 'SE 来源宽度'], ['bse', 'BSE 来源宽度'], ['dep', 'BSE 来源深度']].map(([k, t]) => { const d = el('div', k === 'se' ? 'se' : 'bse'); host.append(d); return { k, t, d }; });
    for (const g of ui.rng) {
      const L = show && R.rangeLab, rg = E.range; g.d.style.display = L && rg ? '' : 'none'; if (!L || !rg) continue;
      const v = g.k === 'dep' ? rg.dep : rg[g.k][1] - rg[g.k][0], h = `<b>${g.t} ${nm(v * 1000)}</b>`; if (g.h !== h) { g.d.innerHTML = g.h = h; g.w = g.d.offsetWidth; }
      const q = R.project(L[g.k], rect); g.d.style.transform = `translate(${(g.k === 'dep' ? q.x - g.w - 10 : q.x + 10).toFixed(1)}px,${(q.y - rem * (g.k === 'dep' ? 0.3 : 0.55)).toFixed(1)}px)`;
    }
    if (!ui.ang) { ui.ang = el('div', '', ''); host.append(ui.ang); }
    const a = show && R.arcLabel; ui.ang.style.display = a ? '' : 'none'; if (a) { const q = R.project(a, rect); setT(ui.ang, `θ = ${Math.round(E.params.tilt)}°`); ui.ang.style.transform = `translate(${q.x + 4}px,${q.y - 20}px)`; }
  }

  /* ---------- 图像导出（刻入“模拟”标识） ---------- */
  function saveImage() {
    const I = E.image; if (!I) return; const W = E.W, H = E.H, k = 2, c = el('canvas'), bar = 64; c.width = W * k; c.height = H * k + bar;
    const t = el('canvas'); t.width = W; t.height = H; const x = t.getContext('2d'), im = x.createImageData(W, H), L = R.levels, p = E.params;
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const s = ((H - 1 - y) * W + i) * 4, ch = p.mode === 'BSE' || (p.mode === 'SPLIT' && i / W >= R.split) ? 1 : 0, v = I[s + ch] / Math.max(I[s + 2], 1), g = 255 * clamp((v - L[ch * 2]) / (L[ch * 2 + 1] - L[ch * 2]), 0, 1) ** 0.82; im.data.set([g, g, g, 255], (y * W + i) * 4); }
    x.putImageData(im, 0, 0); const o = c.getContext('2d'); o.imageSmoothingEnabled = true; o.drawImage(t, 0, 0, c.width, H * k); o.fillStyle = '#000'; o.fillRect(0, H * k, c.width, bar); o.fillStyle = '#fff'; o.font = '20px Bahnschrift, "Microsoft YaHei UI", sans-serif'; o.textBaseline = 'middle';
    const Y = H * k + bar / 2; o.fillText(`${p.mode === 'SPLIT' ? 'SE | BSE' : p.mode}  ${p.kv.toFixed(1)} kV  ${sig2(p.spot)} nm  ${Math.round(p.tilt)}°  ${E.dose} e⁻/px`, 18, Y);
    const nice = [0.2, 0.5, 1, 2].filter((v) => v <= p.fov * 0.24).pop() || 0.2, bw = (nice / p.fov) * c.width; o.fillRect(430, Y - 3, bw, 6); o.fillText(nice < 1 ? nice * 1000 + ' nm' : nice + ' µm', 440 + bw, Y);
    o.fillStyle = '#ffd98a'; o.textAlign = 'right'; o.fillText('模拟图像  SIMULATED', c.width - 18, Y);
    const a = el('a'); a.download = `SEM-模拟-${p.mode}-${p.kv}kV.png`; a.href = c.toDataURL('image/png'); a.click();
  }

  async function openAbout() {
    const d = $('about'); if (!d.innerHTML) { d.innerHTML = SEM.aboutHTML; d.querySelector('.close').onclick = () => d.close(); d.addEventListener('click', (e) => e.target === d && d.close()); }
    d.showModal(); const kv = E.params.kv, pts = await E.validate([4, 6, 13, 14, 22, 26, 29, 32, 42, 47, 50, 74, 79, 83]);
    const X = (z) => 44 + (z / 86) * 700, Y = (e) => 190 - (e / 0.65) * 170; let g = ''; for (const e of [0, 0.2, 0.4, 0.6]) g += `<line x1="44" x2="744" y1="${Y(e)}" y2="${Y(e)}" stroke="#d3d6d2"/><text x="36" y="${Y(e) + 4}" text-anchor="end">${e}</text>`;
    let c = ''; for (let z = 4; z <= 84; z += 2) c += `${c ? 'L' : 'M'}${X(z)} ${Y(SEM.etaReuter(z))}`;
    $('etaChart').innerHTML = `<svg viewBox="0 0 760 224" role="img" aria-label="背散射系数：模拟与 Reuter 经验式">${g}<path d="${c}" fill="none" stroke="#464e51" stroke-width="1.6"/>${pts.map(([z, e]) => `<circle cx="${X(z)}" cy="${Y(e)}" r="4.5" fill="#c46a00" stroke="#f8f8f4" stroke-width="1.5"><title>${SEM.elementByZ(z).sym}: 模拟 ${e.toFixed(3)}，经验式 ${SEM.etaReuter(z).toFixed(3)}</title></circle><text x="${X(z)}" y="${Y(e) - 10}" text-anchor="middle">${SEM.elementByZ(z).sym}</text>`).join('')}<text x="744" y="214" text-anchor="end">原子序数 Z</text><text x="52" y="18">背散射系数 η</text><circle cx="180" cy="14" r="4.5" fill="#c46a00"/><text x="190" y="18">本模拟，${kv.toFixed(1)} kV，垂直入射</text><line x1="370" x2="396" y1="14" y2="14" stroke="#464e51" stroke-width="1.6"/><text x="402" y="18">Reuter 经验式（适用于 10 kV 以上）</text></svg>`;
  }

  /* ---------- 主循环 ---------- */
  let last = 0, tScope = 0, seenImg = 0, seenStats = 0, t0 = 0, slow = 0, rt = null;
  function frame(now) { requestAnimationFrame(frame); if (!document.hidden && !window.semHold) advance(now); }
  function advance(now) {
    const dt = clamp((now - last) / 1000 || 0.016, 0.001, 0.1); last = now; const time = (now - t0) / 1000;
    stepTween(dt); lessonTick(); E.step(dt);
    if (R.cam.follow && E.truth) { const l = E.toWorld(E.land), g = R.cam.goal, h = E.heatScale, moving = E.scanning; const d = clamp(h * 4.3 + 1.6, 3.4, 46); g.tx = moving ? 0 : l[0] + h * 0.10; g.ty = l[1] + h * 0.22; g.tz = l[2]; if (!ui.userZoom) g.dist = moving ? Math.max(d, 1.9 * E.params.fov) : d; }
    if (!reduced && !$('chamber').classList.contains('drag') && ui.view === 'chamber') R.cam.cur.az += Math.sin(time * 0.16) * 0.00022;
    // 三维画面分辨率自适应：按实测 GPU 渲染时间升降
    rt.poll((ms) => { slow += ms > 13 ? 1 : ms < 6 ? -0.4 : -0.1 * Math.sign(slow); if (slow > 24) { R.scale = Math.max(0.55, R.scale * 0.88); slow = 0; } else if (slow < -60 && R.scale < 1) { R.scale = Math.min(1, R.scale * 1.08); slow = 0; } slow = Math.max(-61, slow); });
    rt.begin(); R.render(dt, time, rect, dpr); rt.end(); R.present(rect, mon, dpr, time, canvas.height);
    if (E.imageVersion !== seenImg) { seenImg = E.imageVersion; autoLevels(); }
    if (E.statsVersion !== seenStats || ui._m !== E.params.mode) { seenStats = E.statsVersion; ui._m = E.params.mode; syncMeters(); }
    if (now - tScope > 60) { const q = E.params.scan === 'trace' ? 0 : E.refresh; setT($('tagQ'), E.previewing ? `低剂量预扫 ${Math.min(E.dose, 24)} e⁻/像素` : q > 0 ? `按设定剂量重扫 ${Math.floor(100 * (1 - q / (E.W * E.H)))}%` : ''); tScope = now; ui.scope.draw(E, 0.5 * parseFloat(root.style.fontSize), E.params.mode); }
    labels();
  }

  async function boot() {
    const arc = $('bootArc'), msg = $('bootMsg'), prog = (k, t) => { arc.style.strokeDashoffset = 100 - k * 100; if (t) msg.textContent = t; };
    try {
      G = new SEM.GL(canvas); E = new SEM.Engine(G); R = new SEM.Scene(G, E); rt = new SEM.GpuTimer(G);
      await G.ready((k) => prog(k * 0.5, '正在抽真空'));
      await E.init((k) => prog(0.5 + k * 0.45, '正在装入样品'));
      E.F = E.frameVectors(); buildConsole(); buildMonitor(); buildChamber(); buildLessons(); layout(); syncUI(); setView('chamber');
      addEventListener('resize', () => { layout(); syncUI(); }); $('screen').addEventListener('transitionend', layout);
      $('chamber').addEventListener('wheel', () => (ui.userZoom = ui.view === 'volume'), { passive: true }); $('views').addEventListener('click', () => (ui.userZoom = false));
      addEventListener('keydown', (e) => { if ($('about').open || e.ctrlKey || e.metaKey || e.altKey || (e.key === ' ' && e.target.closest('button'))) return; if (e.key === ' ') { e.preventDefault(); if (E.params.scan === 'spot') user({ scan: ui.prevScan || 'slow' }); else { ui.prevScan = E.params.scan; E.park = [...E.beamPx]; user({ scan: 'spot' }); } } else if ('123'.includes(e.key)) user({ mode: ['SE', 'BSE', 'SPLIT'][+e.key - 1] }); });
      addEventListener('click', (e) => { if (e.detail) e.target.closest('#instrument button')?.blur(); }); // 鼠标点过的按钮不占用空格键
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('boot').classList.remove('done'); msg.textContent = '显卡连接中断，请刷新页面'; });
      prog(1, '电子束就绪'); t0 = last = performance.now(); requestAnimationFrame(frame); setTimeout(() => $('boot').classList.add('done'), 350);
      const jump = () => { const i = +location.hash.slice(1) - 1; if (SEM.lessons[i]) go(i, 0); }; jump(); addEventListener('hashchange', jump); // 直达链接：#1 至 #5 打开对应的引导实验
      window.sem = { G, E, R, ui, apply, setView, go, endLesson, park, parkAtSample, layout,
        // 测试用：不依赖显示刷新，按 60 Hz 的虚拟时钟推进 n 帧
        async run(n) { window.semHold = true; for (let i = 0; i < n; i++) { advance(last + 16.7); if (i % 3 === 2) await new Promise((r) => setTimeout(r)); } window.semHold = false; }, };
    } catch (err) { console.error(err); msg.textContent = `无法启动：${err.message}\n请使用支持 WebGL2 的桌面版 Chrome 或 Edge，并开启硬件加速。`; }
  }
  boot();
})();
