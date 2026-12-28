/* 实验台状态：参数、采集进度，以及由参数到谱图各步结果的缓存。不涉及界面，可在 Node 中直接调用。 */
(function (g) {
  const N = g.NMR, { round, max, min, abs } = Math, { clamp } = N;
  const HP = { prog: 'zg30', fa: 30, d1: 1, ns: 16, aq: 4, sw: 20, o1p: 6 }, CP = { prog: 'zgpg', fa: 30, d1: 2, ns: 256, aq: 1.36, sw: 240, o1p: 100 }, VH = { win: 'em', lb: 0.3 }, VC = { win: 'em', lb: 1 };
  N.progs = {
    H: { zg30: { name: '单脉冲', bk: 'zg30', d: '一个短脉冲后直接采集' }, zgpr: { name: '预饱和', bk: 'zgpr', d: '用弱射频持续照射一个位置，压掉那里的强峰' }, zghd: { name: '同核去耦', bk: 'zghd', d: '采集时照射某组氢，与它有关的裂分随之消失' }, t1ir: { name: '反转恢复', bk: 't1ir', d: '180° 脉冲后等待一段时间再观察，用来测 T₁' } },
    C: { zgpg: { name: '宽带去耦', bk: 'zgpg30', d: '全程照射氢，谱线合并成单峰，并得到 NOE 增强' }, zgig: { name: '反门控', bk: 'zgig', d: '只在采集时去耦，没有 NOE，可用于定量' }, zggd: { name: '保留耦合', bk: 'zggd', d: '等待时照射、采集时停止，保留 C–H 裂分与 NOE' }, zgor: { name: '偏共振', bk: 'zgor', d: '去耦频率偏在一边，C–H 裂分缩小但仍在' }, dept45: { name: 'DEPT-45', bk: 'dept45', d: '连有氢的碳都出正峰' }, dept90: { name: 'DEPT-90', bk: 'dept90', d: '只留下 CH' }, dept135: { name: 'DEPT-135', bk: 'dept135', d: 'CH 与 CH₃ 为正，CH₂ 为负' } },
  };
  N.QUAD = ['zgpg', 'dept45', 'dept90', 'dept135'];
  const SIG = ['sample', 'sol', 'T', 'conc', 'B', 'd2o', 'nuc', 'prog', 'irr', 'vd', 'fa', 'd1', 'aq', 'sw', 'o1p', 'df'], SHIM = ['z1', 'z2', 'xy', 'spin', 'lock', 'ns'];
  const key = (P, L) => L.map((k) => P[k]).join('|');

  class Lab {
    constructor(sample = 'etoh') {
      this.own = { H: { ...HP }, C: { ...CP } }; this.P = { nuc: 'H', B: 400, probe: 'rt', T: 25, d2o: false, spin: true, lock: true, df: true, rg: 0, irr: 4.7, vd: 1, ...HP, ...this.preset(sample) };
      this.vo = { H: { ...VH }, C: { ...VC } }; this.V = { ...VH, gb: 0.3, zf: 1, auto: true, ph0: 0, ph1: 0, blc: true, ref: true, k: 5, integ: true, stick: false, sel: -1 };
      this.pins = []; this.seed = 1; this.v = { set: 0, spec: 0, ana: 0 }; this.sw = 1; this.quad = false; this.mem = {}; this.compute(); this.finish();
    }
    static defaults(nuc) { return { ...(nuc === 'C' ? CP : HP) }; }
    preset(id) { const s = N.samples[id], b = N.best(id); return { sample: id, sol: s.sol, conc: s.conc, T: 25, d2o: false, ...b }; }
    get S() { return N.samples[this.P.sample]; }
    /* 未知样在推断出结构之前不显示归属 */
    get hid() { return !!this.S.hide && !this.known; }
    get st() { return N.sites(this.P); }
    get sites() { const s = this.st; return this.P.nuc === 'H' ? s.H : s.C; }

    /* 改参数。换样品时沿用仪器条件，并自动匀好场；nuc 切换时换用该核自己的一套采集参数 */
    set(p, { go = false } = {}) {
      const P = this.P, old = { ...P }; if (p.nuc && p.nuc !== P.nuc) { for (const k in HP) this.own[P.nuc][k] = P[k]; for (const k in VH) this.vo[P.nuc][k] = this.V[k]; Object.assign(P, this.own[p.nuc], { nuc: p.nuc }); Object.assign(this.V, this.vo[p.nuc], { sel: -1 }); } if (p.sample && p.sample !== old.sample) { Object.assign(P, this.preset(p.sample)); this.V.sel = -1; this.known = false; } Object.assign(P, p);
      if (!N.progs[P.nuc][P.prog]) P.prog = P.nuc === 'H' ? 'zg30' : 'zgpg'; const ok = N.solventsOf(P.sample); if (!ok.includes(P.sol)) P.sol = N.samples[P.sample].sol; const [a, b] = N.Trange(P); P.T = clamp(P.T, a, b); P.fa = clamp(P.fa, 1, 360); P.ns = max(1, round(P.ns));
      if (P.sol === 'd2o' || P.sol === 'cd3od') P.d2o = false; if (P.sample !== old.sample || P.sol !== old.sol) this.V.sel = -1; this.v.set++; this.dirty = true; if (go || P.sample !== old.sample) this.go(); return this;
    }
    /* 恢复默认条件后按 set 布置（教程每页都从这里开始）。off 为相对最佳匀场值的偏移。返回试样或观测核是否变了 */
    load(set = {}, V = {}) {
      const { off = {}, ...q } = set, id = q.sample || 'etoh', nuc = q.nuc || 'H', was = this.P.sample + this.P.nuc; this.own = { H: { ...HP }, C: { ...CP } }; this.vo = { H: { ...VH }, C: { ...VC } }; this.known = false; this.pins = []; const b = this.preset(id); for (const k in off) b[k] += off[k];
      this.P = { nuc, B: 400, probe: 'rt', T: 25, d2o: false, spin: true, lock: true, df: true, rg: 0, irr: 4.7, vd: 1, ...Lab.defaults(nuc), ...b, ...q }; this.V = { ...(nuc === 'C' ? VC : VH), gb: 0.3, zf: 1, auto: true, ph0: 0, ph1: 0, blc: true, ref: true, k: 5, integ: true, stick: false, sel: -1, ...V }; this.sw = 1; this.set({}); return was !== id + nuc;
    }
    view(p) { const q = { ...this.V }; Object.assign(this.V, p); if (['win', 'lb', 'gb', 'zf', 'auto', 'ph0', 'ph1', 'blc', 'ref'].some((k) => q[k] !== this.V[k])) this.dirty = true; if (p.auto === false && q.auto && !('ph0' in p)) { this.V.ph0 = round(this.R.ph0 * 10) / 10; this.V.ph1 = round(this.R.ph1 * 10) / 10; } if (q.k !== this.V.k) { this.stale = true; this.wait = 0; } this.v.set++; return this; }
    setQuad(on) { if (on !== this.quad) { this.quad = on; this.dirty = true; this.v.set++; } }
    /* 自动匀场：把各线圈电流设到最佳值 */
    shim() { return this.set({ ...N.best(this.P.sample) }); }
    go(d) { this.seed++; this.dirty = true; this.sw = 0; this.kk = 0; this.dur = d || (this.P.ns > 1 ? 2.6 : 1.1); this.v.set++; }
    get busy() { return this.sw < 1 || this.dirty || this.stale; }
    get scans() { return this.sw < 1 ? max(1, round(this.P.ns ** (this.sw * 1.02))) : this.P.ns; }
    get time() { return N.time(this.P, this.quad); }
    get left() { return this.sw < 1 ? this.time * (1 - this.scans / this.P.ns) : 0; }

    /* 一条谱：信号、匀场、累加、处理逐级缓存，只重算受影响的部分 */
    line(P, k, slot, ph) {
      const m = (this.mem[slot] = this.mem[slot] || {}), k1 = key(P, SIG); if (m.k1 !== k1) { m.k1 = k1; m.sig = N.signal(P); m.k2 = ''; } const k2 = k1 + key(P, SHIM); if (m.k2 !== k2) { m.k2 = k2; m.shim = N.shimmed(m.sig, P); m.k3 = ''; } const rg = P.rg || N.autoRG(m.shim.pk, P.nuc), k3 = [k2, P.probe, rg, k, this.seed].join('|');
      if (m.k3 !== k3) { m.k3 = k3; if (!m.noise || m.noise.n !== m.shim.n || m.seed !== this.seed || m.noise.k > k) { m.noise = new N.Noise(m.shim.n, this.seed + slot.length * 13); m.seed = this.seed; } m.F = N.acquire(m.shim, P, m.noise, rg, k); m.k4 = ''; } const V = ph ? { ...this.V, auto: false, ...ph } : this.V, k4 = ['win', 'lb', 'gb', 'zf', 'auto', 'ph0', 'ph1', 'blc', 'ref'].map((q) => V[q]).join('|'); if (m.k4 !== k4) { m.k4 = k4; m.R = N.process(m.F, V); } return m;
    }
    compute(k = this.P.ns) {
      const run = this.sw < 1, slot = this.P.nuc, m = this.line(this.P, k, slot, run && this.ph && this.ph[slot] && this.V.auto ? this.ph[slot] : null); this.F = m.F; this.R = m.R; this.ph = this.ph || {}; if (!run) this.ph[slot] = { ph0: m.R.ph0, ph1: m.R.ph1 };
      this.Q = this.quad ? N.QUAD.map((prog) => { const s = slot + prog, q = this.line({ ...this.P, prog }, k, s, run && this.ph[s] && this.V.auto ? this.ph[s] : null); if (!run) this.ph[s] = { ph0: q.R.ph0, ph1: q.R.ph1 }; return { prog, R: q.R, F: q.F }; }) : null;
      this.dirty = false; this.stale = true; this.wait = 0.22; this.v.spec++; return this;
    }
    analyze() { this.A = N.analyze(this.R, this.P, { k: this.V.k }); if (this.Q) for (const q of this.Q) q.A = N.analyze(q.R, { ...this.P, prog: q.prog }, { k: this.V.k }); this.lock = N.lockLevel(this.P); this.stale = false; this.v.ana++; return this; }
    /* 推进采集；参数停稳后再做寻峰与积分 */
    step(dt) {
      if (this.sw < 1) { this.sw = min(1, this.sw + dt / this.dur); if (this.sw >= 1) { this.compute(); this.analyze(); return; } const k = this.scans; if (k >= this.kk * 1.18 + 0.5 || this.dirty) { this.kk = k; this.compute(k); this.stale = false; } return; }
      if (this.dirty) this.compute(); else if (this.stale && (this.wait -= dt) <= 0) this.analyze();
    }
    finish() { this.sw = 1; this.compute(); return this.analyze(); }
    settle() { if (this.busy) this.finish(); return this; }
    /* 叠加一条对照谱；o 为相对当前参数的改动，省略时留存当前谱 */
    pin(label, o) { const cols = ['#8fd3ff', '#c8a6ff', '#86e3b4', '#ff9aa6'], col = cols.find((c) => !this.pins.some((p) => p.col === c)) || cols[0]; let R = this.R; if (o) { const P = { ...this.P, ...(o.sample ? this.preset(o.sample) : {}), ...o }, S = N.shimmed(N.signal(P), P); R = N.process(N.acquire(S, P, new N.Noise(S.n, 77), P.rg || N.autoRG(S.pk, P.nuc)), { ...this.V, auto: true }); } this.pins.push({ nuc: this.P.nuc, x0: R.x0, dx: R.dx, M: R.M, y: Float32Array.from(R.y), label, col }); if (this.pins.length > 4) this.pins.shift(); this.v.set++; }

    /* 与所选基团相连的另一种核 */
    get picked() { const G = this.V.sel >= 0 ? this.sites[this.V.sel] : null; return G && G.c && !G.gone ? G : null; }
    /* 所选基团，未选时取第一组 */
    get site() { return this.picked || this.sites.find((G) => G.c && !G.gone && !G.ex && !G.x) || this.sites[0]; }
    /* 某个峰区里有哪些基团（未知样只给编号） */
    names(g) { const S = this.sites; return g.map((k) => S[k]).filter((G) => G && !G.x); }
    /* 反转恢复实验：一系列等待时间下的峰高，与拟合出的 T₁ */
    t1curve(G) { const tau = [0.05, 0.1, 0.2, 0.4, 0.7, 1, 1.5, 2.2, 3.2, 4.6, 6.6, 9.5, 14], r = N.rng(this.seed + G.k * 7), L = tau.map((t) => [t, 1 - 2 * Math.exp(-t / G.T1) + (r() - 0.5) * 0.03]); let best = [1, 1e9]; for (let T = 0.2; T < 80; T *= 1.012) { let e = 0; for (const [t, y] of L) e += (y - 1 + 2 * Math.exp(-t / T)) ** 2; if (e < best[1]) best = [T, e]; } return { L, T1: best[0] }; }
  }
  /* 按论文格式写出氢谱、碳谱数据 */
  const f1 = (v, n) => v.toFixed(n).replace('-', '−');
  N.report = function (lab) {
    const { P, A, R } = lab, sol = N.solvents[P.sol].f; if (P.nuc === 'H') { const L = A.R.filter((r) => !r.kind && r.I > 0); return `¹H NMR (${P.B} MHz, ${sol}) δ ` + L.map((r) => { const n = max(1, round(r.I * A.s)), m = r.m; return `${m.ab === 'm' ? f1(r.hi, 2) + '–' + f1(r.lo, 2) : f1(r.pk.reduce((a, p) => a + p.x * p.h, 0) / r.pk.reduce((a, p) => a + p.h, 0), 2)} (${m.ab}${m.J.length ? ', J = ' + m.J.map((j) => j.toFixed(1)).join(', ') + ' Hz' : ''}, ${n}H)`; }).join(', ') + '.'; }
    const S = lab.st.C, L = A.pk.filter((p) => !p.minor && p.g.every((k) => !/sol|tms/.test(S[k].kind))); return `¹³C NMR (${round(R.sf)} MHz, ${sol}) δ ` + L.map((p) => f1(p.x, 1)).join(', ') + '.';
  };
  N.Lab = Lab; if (typeof module !== 'undefined' && module.exports) module.exports = N;
})(typeof window !== 'undefined' ? window : globalThis);
