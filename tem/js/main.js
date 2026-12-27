/* 装配：布局、控制台、监视器交互、教程与主循环。 */
(function () {
  const SEM = window.SEM, TEM = window.TEM, T = TEM, { Knob, Meter, radioKeys, el, clamp } = SEM;
  const $ = (id) => document.getElementById(id), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, canvas = $('gl'), root = document.documentElement;
  let G, E, R, ui = {}, rect = {}, mon = {}, mini = {}, dpr = 1, lesson = null, tween = null, course;
  const AP = [0, 10, 20, 40, 70, 100], DEG = 180 / Math.PI;

  /* ---------- 布局 ---------- */
  function layout() {
    const w = innerWidth, h = innerHeight, stack = w < 900 || h < 520, rem = stack ? 15 : clamp(Math.min(w / 1440, h / 860) * 16, 12, 34); root.style.fontSize = rem + 'px'; document.body.classList.toggle('stack', stack);
    if (!stack) { const free = h - (14.6 + 3.4 + 2.3 + 10.6 + 1.4) * rem; root.style.setProperty('--col', clamp(Math.min((free * 4) / 3 + 2.1 * rem, w * 0.345), 20 * rem, 46 * rem) + 'px'); }
    dpr = Math.min(window.devicePixelRatio || 1, 2); const oy = stack ? scrollY : 0, box = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top + oy, w: b.width, h: b.height }; }; rect = box($('chamber')); mon = box($('screen')); mini = box($('mini'));
    const ch = stack ? mini.y + mini.h + 4 : h, cw = stack ? root.clientWidth : w; canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px'; const W = Math.round(cw * dpr), H = Math.round(ch * dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } ui.plotDirty = true;
  }

  /* ---------- 参数 ---------- */
  const LOG = ['fov', 'dose', 'L', 'sa'], TW = ['kv', 'fov', 'cx', 'cy', 'alpha', 'beta', 't', 'df', 'cs', 'a1', 'L', 'sa', 'sax', 'say', 'dose'];
  function apply(patch, { animate = 0 } = {}) {
    if (patch.spec && patch.spec !== E.params.spec) { patch = Object.assign(E.preset(patch.spec), patch); const { spec, ...rest } = patch; tween = null; E.set({ spec, ...rest }); syncUI(); return; }
    if (!animate || reduced) { tween = null; E.set(patch); syncUI(); return; }
    const from = {}, to = {}, now = {}; for (const k in patch) (TW.includes(k) && patch[k] !== undefined && patch[k] !== E.params[k] ? (from[k] = E.params[k], to[k] = patch[k]) : (now[k] = patch[k])); E.set(now); tween = Object.keys(to).length ? { from, to, t: 0, d: animate } : null; syncUI();
  }
  function stepTween(dt) {
    if (!tween) return; tween.t = Math.min(1, tween.t + dt / tween.d); const k = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - (-2 * tween.t + 2) ** 3 / 2, p = {}, q = tween.from.fov && tween.to.fov ? (tween.from.fov * (tween.to.fov / tween.from.fov) ** k - tween.from.fov) / (tween.to.fov - tween.from.fov) : k; // 放大时视场中心与倍率同步靠近目标
    for (const i in tween.to) { const a = tween.from[i], b = tween.to[i]; p[i] = tween.t === 1 ? b : LOG.includes(i) ? a * (b / a) ** k : a + (b - a) * (i === 'cx' || i === 'cy' ? q : k); } E.set(p); if (tween.t === 1) tween = null; syncUI();
  }
  const user = (patch) => { tween = null; E.set(patch); syncUI(); };

  /* 离焦旋钮：以 0 为中心，两侧为反双曲正弦刻度 */
  class Defocus extends Knob { norm(v) { const m = Math.asinh(this.max / this.soft); return 0.5 + Math.asinh(v / this.soft) / (2 * m); } denorm(t) { return this.soft * Math.sinh((clamp(t, 0, 1) - 0.5) * 2 * Math.asinh(this.max / this.soft)); } }
  class Astig extends Knob { norm(v) { return Math.asinh(v / 8) / Math.asinh(this.max / 8); } denorm(t) { return 8 * Math.sinh(clamp(t, 0, 1) * Math.asinh(this.max / 8)); } }
  const sig3 = (v) => (Math.abs(v) < 100 ? Math.round(v) : +v.toPrecision(3)), um = (v) => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(Math.abs(v) >= 9995 ? 0 : 1) : String(Math.round(v))), umU = (v) => (Math.abs(v) >= 1000 ? 'µm' : 'nm'), neg = (s) => String(s).replace('-', '−');

  function buildConsole() {
    const p = E.params, K = (ui.knobs = {}), row = (id) => $(id).lastElementChild, S = 5.7;
    K.kv = new Knob({ label: '加速电压', unit: 'kV', size: 6.6, min: 80, max: 300, log: true, value: p.kv, marks: [80, [100, 100], [120, ''], [150, ''], 200, [250, ''], 300], step: 0.04, discrete: (v, n) => clamp(v + 10 * Math.sign(n), 80, 300), snap: (v) => Math.round(v / 10) * 10, format: (v) => String(Math.round(v)), onInput: (kv) => user({ kv }) });
    K.dose = new Knob({ label: '曝光', unit: 'e⁻/像素', size: S, min: 3, max: 30000, log: true, value: p.dose, marks: [[3, 3], [10, ''], [30, 30], [100, ''], [300, '300'], [1000, ''], [3000, '3k'], [10000, ''], [30000, '30k']], step: 0.04, snap: (v) => +(+v).toPrecision(2), format: (v) => (v >= 1000 ? (v / 1000).toFixed(v >= 1e4 ? 0 : 1) + 'k' : String(v)), onInput: (dose) => user({ dose }) });
    row('bankBeam').append(K.kv.root, K.dose.root);
    const box = el('div'), list = el('div', 'specs'); list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', '选择试样'); box.append(list);
    ui.syncSpec = radioKeys(list, T.specOrder.map((k) => { const s = T.specimens[k]; return [k, `<i style="--tone:${s.tint}">${s.sym}</i>${s.name}`, 0, s.note]; }), () => E.params.spec, (spec) => { course && course.now ? (lesson.moved = true) : 0; E.set({ spec }); tween = null; syncUI(); });
    const pk = el('label', 'pick', '晶体取向<select></select>'); ui.ori = pk.lastElementChild; ui.ori.onchange = () => { const o = ORI[E.params.spec][+ui.ori.value]; if (o) apply(o[1](), { animate: 0.8 }); }; box.append(pk);
    const tilt = (k, label) => new Knob({ label, unit: '°', size: S, min: -30, max: 30, value: p[k], marks: [[-30, '−30'], [-20, ''], [-10, ''], 0, [10, ''], [20, ''], 30], step: 0.1 / 60, snap: (v) => Math.round(v * 50) / 50, format: (v) => neg(v.toFixed(1)), onInput: (v) => user({ [k]: v }) });
    K.alpha = tilt('alpha', '倾转 α'); K.beta = tilt('beta', '倾转 β'); ui.tHost = el('div', 'swap'); row('bankSample').append(box, K.alpha.root, K.beta.root, ui.tHost);
    const swap = (...k) => { const d = el('div', 'swap'); d.append(...k.map((q) => q.root)); return d; };
    K.dfW = new Defocus({ label: '离焦', size: 6.6, min: -50000, max: 50000, soft: 60, value: p.df, def: 0, marks: [[-50000, '−50'], [-10000, ''], [-1000, '−1'], [-100, ''], [0, 0], [100, ''], [1000, '1'], [10000, ''], [50000, '50']], step: 0.01, snap: sig3, format: (v) => neg(um(v)), unitOf: umU, onInput: (df) => user({ df }) });
    K.dfF = new Defocus({ label: '离焦', size: 6.6, min: -300, max: 300, soft: 150, value: clamp(p.df, -300, 300), def: 0, marks: [[-300, '−300'], [-200, ''], [-100, '−100'], [-50, ''], [0, 0], [50, ''], [100, '100'], [200, ''], [300, '300']], step: 0.004, snap: Math.round, format: (v) => neg(Math.round(v)), unit: 'nm', onInput: (df) => user({ df }) });
    K.L = new Knob({ label: '相机长度', unit: 'mm', size: 6.6, min: 200, max: 4000, log: true, value: p.L, marks: [[200, 200], [400, ''], 800, [1500, ''], [2500, '2.5k'], [4000, '4k']], step: 0.03, snap: (v) => Math.round(v / 10) * 10, format: (v) => String(Math.round(v)), onInput: (L) => user({ L }) });
    K.cs = new Knob({ label: '球差 Cₛ', unit: 'mm', size: S, min: 0, max: 3, value: p.cs, marks: [[0, '校正'], [0.5, ''], 1, [1.5, ''], 2, [2.5, ''], 3], step: 1 / 30, snap: (v) => Math.round(v * 20) / 20, format: (v) => v.toFixed(2), onInput: (cs) => user({ cs }) });
    K.a1 = new Astig({ label: '像散', size: S, min: 0, max: 5000, value: p.a1, marks: [0, [10, 10], [30, ''], [100, 100], [300, ''], [1000, '1k'], [5000, '5k']], step: 0.02, snap: sig3, format: um, unitOf: umU, onInput: (a1) => user({ a1 }) });
    K.ap = new Knob({ label: '物镜光阑', size: S, min: 0, max: AP.length - 1, value: AP.indexOf(p.ap), marks: AP.map((v, i) => [i, v || '无']), discrete: (v, n) => clamp(v + Math.sign(n), 0, AP.length - 1), snap: Math.round, format: (i) => (AP[Math.round(i)] ? String(AP[Math.round(i)]) : '无'), unitOf: (i) => (AP[Math.round(i)] ? 'µm' : ''), onInput: (i) => user({ ap: AP[i], ...(AP[i] ? {} : { dark: false }) }) });
    K.sa = new Knob({ label: '选区光阑', unit: 'nm', size: S, min: 60, max: 1500, log: true, value: p.sa, marks: [[60, 60], [100, ''], [200, 200], [400, ''], [600, '600'], [1000, ''], [1500, '1.5k']], step: 0.03, snap: (v) => Math.round(v / 10) * 10, format: (v) => String(Math.round(v)), onInput: (sa) => user({ sa }) });
    row('bankLens').append(swap(K.dfW, K.dfF, K.L), K.cs.root, K.a1.root, swap(K.ap, K.sa));
    ui.res = new Meter({ title: '可分辨距离', unit: 'nm', left: 60, right: 0.06, ticks: [[50, '50'], [20], [10, '10'], [5], [2], [1, '1'], [0.5], [0.2, '0.2'], [0.1, '0.1']] });
    ui.con = new Meter({ title: '图像衬度', unit: '强度起伏 / 平均强度', left: 0.004, right: 2, zone: 0.03, zoneLabel: '微弱', ticks: [[0.005, '0.5%'], [0.01], [0.03, '3%'], [0.1, '10%'], [0.3, '30%'], [1, '100%'], [2]] }); row('bankResult').append(ui.res.root, ui.con.root);
    $('bAbout').onclick = openAbout; $('bSave').onclick = saveImage; $('bReset').onclick = () => { course.end(); E.params.spec = ''; E.set(HOME()); tween = null; syncUI(); setView('column'); };
  }
  const HOME = () => ({ spec: 'cu', kv: 200, dose: 400, cs: 1.2, L: 800, mode: 'img', ...E.preset('cu') });

  /* 各试样的常用取向；fe 的指数不写出，留给标定练习 */
  const tb = (id, g, s = 0) => () => { const a = T.twoBeamTilt(T.specimens[id], g, E.params.kv, s); return { alpha: +a[0].toFixed(3), beta: +a[1].toFixed(3) }; }, zero = () => ({ alpha: 0, beta: 0 }), ax = (id, z) => () => { const a = T.tiltTo(T.specimens[id], z); return { alpha: +a[0].toFixed(3), beta: +a[1].toFixed(3) }; };
  const ORI = {
    cu: [['晶带轴 [011]', zero], ['双束 g = 11-1', tb('cu', [1, 1, -1])], ['双束 g = 1-11', tb('cu', [1, -1, 1])], ['双束 g = 200', tb('cu', [2, 0, 0])], ['双束 g = 02-2', tb('cu', [0, 2, -2])]],
    au: [['膜面水平', zero]], si: [['晶带轴 [110]', zero], ['偏离 1°', () => ({ alpha: 0.8, beta: 0.6 })]], c: [['膜面水平', zero]], x: [['晶带轴 A', zero], ['晶带轴 B', ax('x', [1, 1, 3])], ['随意偏转', () => ({ alpha: 6, beta: -4 })]],
  };
  function buildT() { // 厚度旋钮的量程随试样而变
    const s = E.spec; if (ui.tFor === s.id) return; ui.tFor = s.id; const [a, b] = s.t, m = b > 100 ? [a, ...[50, 100, 150, 200, 250, 300].filter((v) => v > a && v <= b)] : b > 20 ? [a, 10, 20, 30, 40] : [a, 5, 10, 15, 20];
    ui.knobs.t = new Knob({ label: s.tname || '箔片厚度', unit: 'nm', size: 5.7, min: a, max: b, value: E.params.t, marks: m, step: 1 / Math.min(60, b - a), snap: b > 20 ? Math.round : (v) => Math.round(v * 2) / 2, format: (v) => String(v), onInput: (t) => user({ t }) }); ui.tHost.replaceChildren(ui.knobs.t.root);
    ui.ori.innerHTML = ORI[s.id].map((o, i) => `<option value="${i}">${o[0]}</option>`).join('') + '<option value="-1">自由倾转</option>'; ui.ori.disabled = ORI[s.id].length < 2;
  }

  /* ---------- 监视器 ---------- */
  const apMode = () => (!E.params.ap ? 'none' : E.params.dark ? 'df' : 'bf');
  function setAp(m) {
    const p = E.params; ui.aim = m === 'df' && E.dirty.dp || E.selWait ? E.dpVersion : -1; if (m === 'none') return user({ ap: 0, dark: false }); const ap = p.ap || (E.spec.id === 'au' || E.spec.id === 'c' ? 40 : 20); if (m === 'bf') return user({ ap, dark: false });
    let k = p.kc; if (!E.nearestSpot(k, 0.5) || Math.hypot(...k) < 0.8) { const s = E.strongest(); k = s ? [s.x, s.y] : E.spec.id === 'c' ? [4.9, 0] : [4.8, 0]; } user({ ap: E.spec.id === 'au' && !p.ap ? 20 : ap, dark: true, kc: k });
  }
  function buildMonitor() {
    ui.syncMode = radioKeys($('modeKeys'), [['img', '成像', 0, '成像方式：中间镜对准第一像平面'], ['dp', '衍射', 0, '衍射方式：中间镜对准背焦面'], ['fft', '功率谱', 0, '当前图像的傅里叶变换']], () => E.params.mode, (mode) => user({ mode }));
    ui.syncAp = radioKeys($('apKeys'), [['none', '无光阑', 0, '不插入物镜光阑，各束一起成像'], ['bf', '明场', 0, '光阑套住透射束'], ['df', '暗场', 0, '光阑套住一束衍射束']], apMode, setAp);
    const s = $('screen'), at = (e) => { const b = s.getBoundingClientRect(); return [clamp((e.clientX - b.left) / b.width, 0, 1) - 0.5, 0.5 - clamp((e.clientY - b.top) / b.height, 0, 1)]; }, ptr = new Map(); let moved = 0, pinch = 0;
    s.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('button')) return; s.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; });
    s.addEventListener('pointermove', (e) => {
      ui.hover = at(e); const q = ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1], p = E.params; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d, 0, 0); pinch = d; moved = 99; return; }
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 5 || p.mode === 'dp') return; s.classList.add('pan'); user({ cx: p.cx - (dx / mon.w) * p.fov, cy: p.cy + (dy / mon.h) * p.fov * 0.75 });
    });
    const up = (e) => { if (ptr.delete(e.pointerId) && e.type === 'pointerup' && moved < 5 && !ptr.size) click(at(e)); pinch = 0; s.classList.remove('pan'); }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up); s.addEventListener('pointerleave', () => { ui.hover = null; });
    s.addEventListener('wheel', (e) => { e.preventDefault(); const [u, v] = at(e); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016), u, v); }, { passive: false });
    s.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (d) { e.preventDefault(); const k = e.shiftKey ? 0.25 : 0.06, p = E.params; user({ cx: p.cx + d[0] * k * p.fov, cy: p.cy + d[1] * k * p.fov }); } else if (e.key === '+' || e.key === '=') zoom(1 / 1.25, 0, 0); else if (e.key === '-') zoom(1.25, 0, 0); });
    $('databar').innerHTML = `<span id="dbA"></span><span class="z"><button type="button" id="zo" aria-label="缩小">−</button><span id="dbF"></span><button type="button" id="zi" aria-label="放大">+</button></span><span><i class="bar" id="dbB"></i> <span id="dbS"></span></span><span class="sim">模拟图像，非实验数据</span>`;
    $('bOver').onclick = (e) => { e.stopPropagation(); setOver(!ui.over); }; $('bOver').addEventListener('pointerdown', (e) => e.stopPropagation()); $('zo').onclick = () => zoom(1.35, 0, 0); $('zi').onclick = () => zoom(1 / 1.35, 0, 0); $('mini').onclick = () => user({ mode: E.params.mode === 'dp' ? 'img' : 'dp' }); ui.plot = new T.Plot($('scopeCanvas'));
  }
  const kAt = (u) => { const k = E.kScale(); return [u[0] * k[0], u[1] * k[1]]; };
  function click(u) {
    const p = E.params; if (p.mode === 'fft') return;
    if (p.mode === 'img') { if (E.route === 'atoms') return; ui.saT = 1; user({ sax: p.cx + u[0] * p.fov, say: p.cy + u[1] * p.fov * 0.75 }); return; }
    const k = kAt(u), s = E.nearestSpot(k, 0.7); const c = s ? [s.x, s.y] : k; if (Math.hypot(...c) < 0.6) user({ ap: p.ap || 20, dark: false }); else user({ ap: p.ap && p.ap <= 40 ? p.ap : 20, dark: true, kc: c });
  }
  function zoom(k, u, v) {
    const p = E.params; if (p.mode === 'dp') return user({ L: clamp(Math.round(p.L / k / 10) * 10, 200, 4000) });
    const fov = clamp(p.fov * k, ...E.spec.fov), d = p.fov - fov; if (fov !== p.fov) user({ fov, cx: p.cx + u * d, cy: p.cy + v * d * 0.75 });
  }

  /* 在高分辨像上标出硅原子列的真实位置 */
  function setOver(v) { ui.over = v; $('bOver').setAttribute('aria-pressed', v); ui.overKey = ''; }
  function overlay() {
    const p = E.params, c = $('over'), can = E.spec.id === 'si' && p.mode === 'img', on = can && ui.over; if ($('bOver').hidden === can) $('bOver').hidden = !can; if (c.hidden === on) c.hidden = !on; if (!on) return;
    const key = [p.cx, p.cy, p.fov, p.t, p.alpha, p.beta, mon.w, dpr, E.atomsVersion].join(); if (key === ui.overKey || !E.atoms) return; ui.overKey = key; const w = (c.width = Math.round(mon.w * dpr)), h = (c.height = Math.round(mon.h * dpr)), x = c.getContext('2d'), k = w / p.fov, R = E.R; x.strokeStyle = '#ffb245'; x.lineWidth = Math.max(1, 1.3 * dpr); x.beginPath();
    for (const a of E.atoms) { const u = w / 2 + (R[0][0] * a[0] + R[0][1] * a[1] - p.cx) * k, v = h / 2 - (R[1][0] * a[0] + R[1][1] * a[1] - p.cy) * k, r = Math.max(1.6 * dpr, 0.042 * k); if (u < -r || v < -r || u > w + r || v > h + r) continue; x.moveTo(u + r, v); x.arc(u, v, r, 0, 6.2832); } x.stroke();
  }

  /* ---------- 三维视图 ---------- */
  const VIEWS = {
    column: { label: '镜筒', stage: 'column', az: -0.32, el: 0.10, dist: 146, ty: 5.2, note: '透镜按近轴光学追迹，衍射角已夸大约 40 倍' },
    lens: { label: '物镜', stage: 'column', az: -0.24, el: 0.20, dist: 45, ty: 3.6, note: '透镜按近轴光学追迹，衍射角已夸大约 40 倍' },
    sample: { label: '试样', stage: 'sample', az: -0.36, el: 0.42, dist: 23, ty: 0.7, note: '试样与视场同比例放大，下方为实时投影像' },
    recip: { label: '倒易空间', stage: 'recip', az: -0.42, el: 0.34, dist: 29, ty: 0.4, note: '竖直方向放大 6 倍，倒易杆长度为示意' },
  };
  function setView(name) { const v = VIEWS[name]; ui.view = name; R.setStage(v.stage); R.cam.rate = 2.6; for (const k of ['az', 'el', 'dist', 'ty']) R.cam.goal[k] = v[k]; R.cam.goal.tx = R.cam.goal.tz = 0; [...$('views').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === name)); setT($('stageNote'), v.note); }
  function buildChamber() {
    for (const k in VIEWS) { const b = el('button', '', VIEWS[k].label); b.type = 'button'; b.dataset.v = k; b.onclick = () => setView(k); $('views').append(b); }
    for (const [k, t] of [['rays', '电子束'], ['labels', '标注']]) { const b = el('button', '', t); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', !!R.view[k]); b.onclick = () => { R.view[k] = !R.view[k]; b.setAttribute('aria-pressed', R.view[k]); }; $('toggles').append(b); }
    const c = $('chamber'), g = R.cam.goal, ptr = new Map(); let pinch = 0; const isUI = (e) => e.target.closest('button,#card,#viewbar,#tools'), lim = () => (R.stage === 'column' ? [14, 190] : [7, 60]);
    c.addEventListener('pointerdown', (e) => { if (isUI(e)) return; c.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); c.classList.add('drag'); });
    c.addEventListener('pointermove', (e) => {
      const q = ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) g.dist = clamp((g.dist * pinch) / d, ...lim()); pinch = d; return; }
      R.cam.rate = 14; if (e.shiftKey || e.buttons === 4) { const s = (g.dist * 0.573) / rect.h; g.ty = clamp(g.ty + dy * s, -36, 46); g.tx = clamp(g.tx - dx * s * Math.cos(g.az), -20, 20); g.tz = clamp(g.tz + dx * s * Math.sin(g.az), -20, 20); } else { g.az -= dx * 0.006; g.el = clamp(g.el + dy * 0.005, -0.5, 1.5); }
    });
    const up = (e) => { ptr.delete(e.pointerId); pinch = 0; if (!ptr.size) c.classList.remove('drag'); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (e.target.closest('#card')) return; e.preventDefault(); R.cam.rate = 9; g.dist = clamp(g.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0013), ...lim()); }, { passive: false });
  }

  /* 三维标注：由场景给出锚点与文字，这里负责投影、引线与避让 */
  function labels() {
    const host = $('labels'), svg = $('leaders'), show = R.view.labels && R.fade > 0.6 && !document.body.classList.contains('stack'), rem = parseFloat(root.style.fontSize), M = ui.lab || (ui.lab = new Map()), card = $('card'), top = card.hidden ? rect.h : card.offsetTop - 10, right = card.hidden ? 0 : card.offsetLeft + card.offsetWidth + 10;
    R.cam.panGoal = right && show ? (0.5 * right) / rect.w : 0; const seen = new Set(), put = [];
    for (const l of show ? R.lab : []) {
      let u = M.get(l.id); if (!u) { const d = el('div'), ln = document.createElementNS(SEM.NS, 'line'), c = document.createElementNS(SEM.NS, 'circle'); c.setAttribute('r', 2.5); host.append(d); svg.append(ln, c); M.set(l.id, (u = { d, ln, c })); }
      if (u.cls !== (l.cls || '')) u.d.className = u.cls = l.cls || ''; if (u.h !== l.h) { u.d.style.display = u.on = ''; u.d.innerHTML = u.h = l.h; u.w = u.d.offsetWidth; u.hh = u.d.offsetHeight; }
      const near = ui.view === 'lens' ? 1.15 : 1, q = R.project(l.p, rect); let x = q.x + l.off[0] * rem * near - (l.off[0] < 0 ? u.w * 0.35 : 0), y = q.y + l.off[1] * rem * near; const inside = q.w > 0 && q.x > 4 && q.x < rect.w - 4 && q.y > 4 && q.y < rect.h - 4;
      x = clamp(x, 1.4 * rem, rect.w - u.w - 1.4 * rem); y = clamp(y, 6.4 * rem, rect.h - u.hh - 3.6 * rem); if (x < 15 * rem && y < 8.2 * rem) y = 8.2 * rem; for (const o of put) if (x < o[2] + 8 && x + u.w > o[0] - 8 && y < o[3] + 4 && y + u.hh > o[1] - 4) y = o[3] + 5;
      const hit = x < right && y + u.hh > top && right; let xx = x; if (hit) { if (l.alt) { xx = clamp(q.x + l.alt[0] * rem, right, rect.w - u.w - 1.4 * rem); y = q.y + l.alt[1] * rem; } else if (q.x > right - 2 * rem) xx = right + 0.4 * rem; else continue; } if (!inside || y + u.hh > rect.h - 6) continue; seen.add(l.id); put.push([xx, y, xx + u.w, y + u.hh]);
      u.d.style.transform = `translate(${xx.toFixed(1)}px,${y.toFixed(1)}px)`; const rt = xx + u.w / 2 > q.x, ex = xx > q.x ? xx - 6 : xx + u.w < q.x ? xx + u.w + 6 : rt ? xx - 6 : xx + u.w + 6; u.ln.setAttribute('x1', q.x); u.ln.setAttribute('y1', q.y); u.ln.setAttribute('x2', ex); u.ln.setAttribute('y2', y + rem * 0.6); u.c.setAttribute('cx', q.x); u.c.setAttribute('cy', q.y);
    }
    for (const [id, u] of M) { const on = seen.has(id) ? '' : 'none'; if (u.on !== on) u.d.style.display = u.ln.style.display = u.c.style.display = u.on = on; }
  }

  /* ---------- 教程 ---------- */
  function buildCourse() { course = new SEM.Course({ course: T.course, key: 'tem.course', title: '仪器分析微课：透射电子显微镜', lead: '每讲先提一个问题，再在仪器上演示，然后由你动手，最后做一道题。', onPage: showPage, onEnd: () => { lesson = null; } }); }
  function showPage(n) { lesson = n; if (!n.st) return; const st = n.st.set, s = Object.assign({ mode: 'img' }, E.preset(st.spec), { dose: 400, cs: 1.2, kv: 200, L: 800 }, st); apply(s, { animate: 1.0 }); setView(n.st.view); setOver(!!n.st.over); }
  function checkTask() {
    if (!lesson || lesson.kind !== 'task' || lesson.ok || tween) return; const p = E.params, key = [E.version, ui.view].join(), t = performance.now(); if (key !== lesson.hold) { lesson.hold = key; lesson.since = t; } if (t - lesson.since < 500 || E.busy) return; course.check(readout());
  }
  /* 供教程与测试使用的读数 */
  function readout() { const p = E.params, o = E.optic, s = E.nearestSpot(p.kc, 0.3), g = E.activeG; const S = E.spec, G0 = S.grains || [S.O], n = [0, 0, 0]; let m = 0; if (S.grains) for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) { const x = p.sax + (i * p.sa) / 16, y = p.say + (j * p.sa) / 16; if (Math.hypot(i, j) <= 8 && T.foil.thick(S, x, y, p.t) > 0) { n[T.foil.grain(S, x, y)]++; m++; } }
    return { P: p, stats: E.stats, res: E.resolution(), view: ui.view, kc: Math.hypot(...p.kc), g, dom: p.dark && s ? s.dom : -1, alone: s && !E.spots.some((q) => q.dom !== s.dom && q.I > 1e-4 && Math.hypot(q.x - s.x, q.y - s.y) < 0.8), grains: n.map((v) => v / Math.max(1, m)),
      axis: (z) => { const d = T.nrm(T.app3(T.tr3(G0[0]), E.R[2])).map(Math.abs).sort((a, b) => a - b), v = T.nrm(z).map(Math.abs).sort((a, b) => a - b); return Math.acos(Math.min(1, T.dot(d, v))) * DEG; }, // 电子束与该族晶带轴的夹角
      sg: (h) => T.excitation(T.app3(E.R, T.app3(G0[0], h.map((v) => v / E.spec.X.a))), p.kv), sl: (h) => T.localS(E.spec, E.R, h, p.kv, p.cx, p.cy), scherzer: T.scherzer(o), first: T.imageRes(o), route: E.route, apK: E.aperture().r }; }

  /* ---------- 界面同步 ---------- */
  const setT = (n, t) => { if (n.textContent !== t) n.textContent = t; }, setH = (n, t) => { if (n._h !== t) n.innerHTML = n._h = t; };
  const len = (v) => (v >= 995 ? (v / 1000).toFixed(v >= 9950 ? 0 : 1) + ' µm' : v >= 9.95 ? Math.round(v) + ' nm' : v.toFixed(1) + ' nm'), nice = (m) => { const e = 10 ** Math.floor(Math.log10(m)); return [5, 2, 1].map((v) => v * e).find((v) => v <= m) || e; };
  function syncUI() {
    const p = E.params, K = ui.knobs; if (!K) return; buildT(); const dp = p.mode === 'dp', fine = p.fov <= 60 && Math.abs(p.df) <= 300;
    K.kv.set(p.kv); K.dose.set(p.dose); K.alpha.set(p.alpha); K.beta.set(p.beta); K.t.set(p.t); K.dfW.set(p.df); if (fine) K.dfF.set(p.df); K.L.set(p.L); K.cs.set(p.cs); K.a1.set(p.a1); K.ap.set(Math.max(0, AP.indexOf(p.ap))); K.sa.set(p.sa);
    K.L.root.hidden = !dp; K.dfW.root.hidden = dp || fine; K.dfF.root.hidden = dp || !fine; K.sa.root.hidden = !dp; K.ap.root.hidden = dp; setT($('lensT'), dp ? '物镜与中间镜' : '物镜');
    ui.syncSpec(); ui.syncMode(); ui.syncAp(); const o = ORI[p.spec].findIndex((q) => { const a = q[1](); return Math.abs(a.alpha - p.alpha) < 0.03 && Math.abs(a.beta - p.beta) < 0.03; }); if (+ui.ori.value !== o) ui.ori.value = o;
    const f = E.fftView; setT($('dbA'), dp ? `${p.kv} kV   选区 ${len(p.sa)}   Lλ ${(p.L * T.lambda(p.kv)).toFixed(2)} mm·nm` : `${p.kv} kV   ${p.ap ? (p.dark ? '暗场 ' : '明场 ') + p.ap + ' µm' : '无光阑'}   Δf ${neg(um(p.df))} ${umU(p.df)}`);
    const span = dp ? E.kScale()[0] : p.mode === 'fft' ? f.k : p.fov, b = nice(span * 0.26); setT($('dbF'), dp ? `相机长度 ${Math.round(p.L)} mm` : `视场 ${len(p.fov)}`); $('dbB').style.width = (b / span) * mon.w + 'px'; setT($('dbS'), dp || p.mode === 'fft' ? `${+b.toPrecision(2)} nm⁻¹` : len(b));
    const cls = dp ? 'ph' : p.dark ? 'df' : 'bf', name = dp ? '选区衍射' : p.mode === 'fft' ? '功率谱' : p.ap ? (p.dark ? '暗场' : '明场') : '无光阑'; if ($('tagL')._c !== cls) { $('tagL').className = `tag left ${cls}`; $('tagL')._c = cls; } setT($('tagL'), name); setT($('miniT'), dp ? '像与选区' : '衍射与光阑'); ui.plotDirty = true;
  }
  function syncMeters() {
    const s = E.stats, p = E.params, r = E.resolution(); if (!s) return; ui.res.set(r.d, r.d < 1 ? `${r.d.toFixed(2)} nm` : `${r.d.toFixed(1)} nm`, r.why); const n = Math.round(p.dose * s.mean); ui.con.set(s.contrast, `${(s.contrast * 100).toFixed(s.contrast < 0.1 ? 1 : 0)}%`, `平均 ${n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n} e⁻/像素，噪声 ${(100 / Math.sqrt(Math.max(1, p.dose * s.mean))).toFixed(n > 2500 ? 1 : 0)}%`);
  }
  function hover() { // 指针所指处的读数
    const p = E.params, u = ui.hover; let t = ''; if (u && p.mode !== 'img') { let k; if (p.mode === 'dp') { k = kAt(u); const s = E.nearestSpot(k, 0.35); if (s) k = [s.x, s.y]; } else { const f = E.fftView; k = [u[0] * f.k, u[1] * f.k * 0.75]; } const m = Math.hypot(...k); if (m > 0.25) t = `<b>d = ${(1 / m).toFixed(3)} nm</b><br>1/d = ${m.toFixed(2)} nm⁻¹<br>${p.mode === 'dp' ? `R = ${(m * p.L * T.lambda(p.kv)).toFixed(2)} mm<br>` : ''}方位 ${neg(Math.round(Math.atan2(k[1], k[0]) * DEG))}°`; } setH($('tagR'), t);
    const J = E.job; setT($('tagQ'), J && J.kind === 'atoms' ? `多层法 ${Math.min(J.i, J.slices.length)} / ${J.slices.length} 层` : '');
  }

  /* ---------- 图像导出（刻入“模拟”标识） ---------- */
  function saveImage() {
    const p = E.params, gl = G.gl, W = E.W, H = E.H, k = 2, bar = 64, dp = p.mode === 'dp', ff = p.mode === 'fft', c = el('canvas'); c.width = W * k; c.height = H * k + bar; const f = dp ? E.dpDet : ff ? E.pow : E.det, d = new Float32Array(f.w * f.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.readPixels(0, 0, f.w, f.h, gl.RGBA, gl.FLOAT, d);
    const lv = dp ? E.dpLv : ff ? E.fftView.lv : E.lv, gm = dp ? 1.35 : ff ? 1 : 0.9, t = el('canvas'); t.width = W; t.height = H; const x = t.getContext('2d'), im = x.createImageData(W, H), mp = E.fftView.map;
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { let q; if (ff) { const u = ((i + 0.5) / W - 0.5) * mp[2], v = (0.5 - (y + 0.5) / H) * mp[3], a = Math.floor((u - Math.floor(u)) * f.w), b = Math.floor((v - Math.floor(v)) * f.h); q = d[(b * f.w + a) * 4]; } else q = d[((H - 1 - y) * W + i) * 4]; if (dp || ff) q = Math.log(Math.max(q, 1e-9)); const g = 255 * clamp((q - lv[0]) / (lv[1] - lv[0]), 0, 1) ** gm; im.data.set([g, g, g, 255], (y * W + i) * 4); }
    x.putImageData(im, 0, 0); const o = c.getContext('2d'); o.drawImage(t, 0, 0, c.width, H * k); o.fillStyle = '#000'; o.fillRect(0, H * k, c.width, bar); o.fillStyle = '#fff'; o.font = '20px Bahnschrift, "Microsoft YaHei UI", sans-serif'; o.textBaseline = 'middle'; const Y = H * k + bar / 2; o.fillText($('dbA').textContent.replace(/ {3}/g, '  '), 18, Y);
    const span = dp ? E.kScale()[0] : ff ? E.fftView.k : p.fov, b = nice(span * 0.2), bw = (b / span) * c.width; o.fillRect(500, Y - 3, bw, 6); o.fillText(dp || ff ? `${+b.toPrecision(2)} nm⁻¹` : len(b), 510 + bw, Y); o.fillStyle = '#ffd98a'; o.textAlign = 'right'; o.fillText('模拟图像  SIMULATED', c.width - 18, Y);
    const a = el('a'); a.download = `TEM-模拟-${E.spec.name.replace(/[ /]+/g, '')}-${dp ? '衍射' : ff ? '功率谱' : p.dark ? '暗场' : p.ap ? '明场' : '无光阑'}-${p.kv}kV.png`; a.href = c.toDataURL('image/png'); a.click();
  }
  function openAbout() { const d = $('about'); if (!d.innerHTML) { d.innerHTML = T.aboutHTML; d.querySelector('.close').onclick = () => d.close(); d.addEventListener('click', (e) => e.target === d && d.close()); } d.showModal(); if (T.aboutFill) T.aboutFill(d, E); }

  /* ---------- 主循环 ---------- */
  let last = 0, t0 = 0, tSlow = 0, slow = 0, rt, seen = '';
  function frame(now) { requestAnimationFrame(frame); if (!document.hidden && !window.temHold) advance(now); }
  function advance(now) {
    const dt = clamp((now - last) / 1000 || 0.016, 0.001, 0.1); last = now; const time = (now - t0) / 1000; stepTween(dt); E.still = reduced; E.step(dt); if (ui.saT > 0) ui.saT = Math.max(0, ui.saT - dt * 0.5); R.saShow = 0.42 + 0.5 * (ui.saT || 0); R.apShow = true;
    if (!reduced && !$('chamber').classList.contains('drag') && ui.view !== 'lens') R.cam.cur.az += Math.sin(time * 0.16) * 0.0002;
    rt.poll((ms) => { slow += ms > 13 ? 1 : ms < 6 ? -0.4 : -0.1 * Math.sign(slow); if (slow > 24) { R.scale = Math.max(0.55, R.scale * 0.88); slow = 0; } else if (slow < -60 && R.scale < 1) { R.scale = Math.min(1, R.scale * 1.08); slow = 0; } slow = Math.max(-61, slow); });
    rt.begin(); R.render(dt, time, rect, dpr); rt.end(); R.present(rect, mon, mini, dpr, canvas.height); const k = [E.version, E.statsVersion, E.dpVersion].join(); if (k !== seen) { seen = k; if (ui.aim >= 0 && E.dpVersion !== ui.aim && E.params.dark) setAp('df'); syncMeters(); ui.plotDirty = true; }
    if (now - tSlow > 60) { tSlow = now; hover(); overlay(); if (ui.plotDirty) { ui.plotDirty = false; ui.plot.draw(E); } checkTask(); } labels();
  }

  async function boot() {
    const arc = $('bootArc'), msg = $('bootMsg'), prog = (k, t) => { arc.style.strokeDashoffset = 100 - k * 100; if (t) msg.textContent = t; };
    try {
      G = new SEM.GL(canvas); E = new T.Engine(G); R = new T.Scene(G, E); rt = new SEM.GpuTimer(G); await G.ready((k) => prog(k * 0.9, k < 0.5 ? '正在抽真空' : '正在合轴'));
      E.params.spec = ''; E.set(HOME()); buildConsole(); buildMonitor(); buildChamber(); buildCourse(); layout(); syncUI(); setView('column');
      addEventListener('resize', () => { layout(); syncUI(); }); document.fonts && document.fonts.ready.then(() => layout());
      addEventListener('keydown', (e) => { if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('select')) return; const m = { 1: 'img', 2: 'dp', 3: 'fft' }[e.key]; if (m) user({ mode: m }); if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); user({ mode: E.params.mode === 'dp' ? 'img' : 'dp' }); } });
      addEventListener('click', (e) => { if (e.detail) e.target.closest('#instrument button')?.blur(); }); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('boot').classList.remove('done'); msg.textContent = '显卡连接中断，请刷新页面'; });
      prog(1, '电子束就绪'); t0 = last = performance.now(); requestAnimationFrame(frame); setTimeout(() => $('boot').classList.add('done'), 350); course.jump();
      window.tem = { G, E, R, ui, apply, setView, setAp, course, readout, layout, user,
        async run(n) { window.temHold = true; for (let i = 0; i < n; i++) { advance(last + 16.7); if (i % 3 === 2) await new Promise((r) => setTimeout(r)); } window.temHold = false; }, // 测试用：按 60 Hz 的虚拟时钟推进 n 帧
        async settle(max = 900) { window.temHold = true; let i = 0; for (; i < max; i++) { advance(last + 16.7); await new Promise((r) => setTimeout(r)); if (i > 6 && !E.busy && !tween) break; } window.temHold = false; return i; } };
    } catch (err) { console.error(err); msg.textContent = `无法启动：${err.message}\n请使用支持 WebGL2 的桌面版 Chrome 或 Edge，并开启硬件加速。`; }
  }
  boot();
})();
