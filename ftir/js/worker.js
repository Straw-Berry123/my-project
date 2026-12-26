/* 采集引擎：模拟样品 → 单光束谱 → 干涉图 → 逐次扫描累加 → 傅里叶变换。运行在后台线程，可随时被新的参数打断。 */
FTIR.define(function (F) {
  const key = (o) => JSON.stringify(o, (k, v) => (v && v.optics && v.id ? v.id + '|' + v.rho + '|' + v.phase : v));
  F.Session = class {
    constructor(post) { this.post = post; this.c = new Map(); this.bg = null; this.sm = null; this.job = 0; this.air = { bg: [1, 1], sm: [1, 1] }; }
    memo(k, f, max = 24) { if (this.c.has(k)) { const v = this.c.get(k); this.c.delete(k); this.c.set(k, v); return v; } const v = f(); this.c.set(k, v); if (this.c.size > max) this.c.delete(this.c.keys().next().value); return v; }
    sim(p) { return this.memo('s' + key(p), () => F.simulate(p)); }
    /* 单光束谱（精细网格）：系统函数 × 光路因子 × 大气 */
    beam(f, nu, fine, det, w, c) {
      const { NF, fine: X } = F.bench, S = F.system(det), T = F.atmosphere(w, c), y = fine ? f : F.resample(nu, f, X), o = new Float64Array(NF); for (let i = 0; i < NF; i++) o[i] = S[i] * y[i] * T[i]; return o;
    }
    /* which: both 同时更新背景与样品；bg、sample 只更新一项 */
    async acquire({ p, inst, which = 'both', seed = 1, id = 0 }) {
      const job = ++this.job, t0 = Date.now(), wait = () => new Promise((r) => setTimeout(r, 0)), stale = () => job !== this.job; await wait(); if (stale()) return;
      const rnd = F.rng(seed * 7919 + 13), sim = this.sim(p), I = { res: inst.res, aperture: inst.aperture, detector: inst.detector }; await wait(); if (stale()) return;
      const pr = inst.purge, air = (k) => { if (which === 'both' || (which === 'bg') === (k === 'bg')) this.air[k] = [pr * (1 + 0.04 * (2 * rnd() - 1)), pr * (1 + 0.03 * (2 * rnd() - 1))]; return this.air[k]; }, doB = which !== 'sample', doS = which !== 'bg';
      const [wb, cb] = air('bg'), [ws, cs] = air('sm'), g = this.memo(['g', key(p), key(I), wb, cb, ws, cs, which].join('~'), () => { const b = this.beam(sim.r, sim.nu, sim.fine, inst.detector, wb, cb), s = doS ? this.beam(sim.s, sim.nu, sim.fine, inst.detector, ws, cs) : b; return F.interferogram(s, b, I); }, 24);
      await wait(); if (stale()) return;
      const n = g.n, L = g.A.length, sg = F.scanNoise(inst.detector), NA = new Float64Array(L), NB = new Float64Array(L), A = new Float64Array(L), B = new Float64Array(L), N = inst.scans, steps = []; for (let k = 1; k < N; k = Math.ceil(k * 2.4)) steps.push(k); steps.push(N); let done = 0;
      // 不随扫描次数平均掉的部分：光源与准直的缓慢变化，以及约 2e-6 的本底起伏
      const drift = 1 + 0.0012 * rnd.normal(), fl = 0.035 * F.scanNoise('dtgs'), FA = new Float64Array(L), FB = new Float64Array(L); for (let i = 0; i < L; i++) { FA[i] = fl * rnd.normal(); FB[i] = fl * rnd.normal(); }
      for (const k of steps) {
        const add = Math.sqrt(k - done) * sg; for (let i = 0; i < L; i++) { NA[i] += add * rnd.normal(); NB[i] += add * rnd.normal(); A[i] = g.A[i] * drift + NA[i] / k + FA[i]; B[i] = g.B[i] + NB[i] / k + FB[i]; } done = k;
        const T = F.transform(A, B, n, inst.apod), fin = k === N, meta = { key: key({ res: inst.res, apod: inst.apod, det: inst.detector, ap: inst.aperture, mode: p.mode, cr: p.crystal, w: p.window, sb: p.sub, ref: p.ref, th: p.theta, bn: p.bounce, me: p.metal }), scans: k, at: Date.now() };
        if (doB && (fin || which !== 'sample')) this.bg = { nu: T.nu, y: T.b, meta }; if (doS) this.sm = { nu: T.nu, y: T.a, meta, sigma: Math.hypot(this.sigma(sg, k, inst.apod, n), this.sigma(fl, 1, inst.apod, n)) };
        this.emit({ id, p, inst, k, N, fin, A, sim, n, ms: Date.now() - t0 }); await wait(); if (stale()) return;
        if (!fin) { await new Promise((r) => setTimeout(r, inst.pace || 0)); if (stale()) return; }
      }
    }
    sigma(sg, k, apod, n) { return this.memo('w' + apod + n, () => { const f = F.apod[apod].f, NS = F.bench.NS; let s = 0; for (let j = -NS; j <= n; j++) { const r = j <= -NS ? 0 : j >= NS ? 1 : (j + NS) / (2 * NS), w = 4 * F.bench.DX * r * f(Math.min(1, Math.abs(j) / n)); s += w * w; } return Math.sqrt(s / 2); }) * (sg / Math.sqrt(k)); }
    emit({ id, p, inst, k, N, fin, A, sim, n, ms }) {
      const S = this.sm, B = this.bg; if (!S && !B) return; const nu = (S || B).nu, m = nu.length, b = B ? (B.nu.length === m ? B.y : F.resample(B.nu, B.y, nu)) : new Float64Array(m).fill(1), s = S ? S.y : b, t = new Float32Array(m), sig = S ? S.sigma : 0, na = new Float32Array(m);
      for (let i = 0; i < m; i++) { const d = Math.abs(b[i]) < 1e-5 ? 1e-5 : b[i]; t[i] = s[i] / d; na[i] = 0.4343 * sig * Math.hypot(1 / Math.max(Math.abs(s[i]), 1e-5), 1 / Math.max(Math.abs(d), 1e-5)); }
      const out = { type: 'spec', id, k, N, fin, ms, nu: Float32Array.from(nu), t, s: Float32Array.from(s), b: Float32Array.from(b), noise: na, sigma: sig, bgKey: B && B.meta.key, smKey: S && S.meta.key, bgAt: B && B.meta.at, dAir: [0, 1].map((i) => Math.abs(this.air.sm[i] - this.air.bg[i])) };
      if (fin || k === 1) { out.ifg = Float32Array.from(A); out.n = n; }
      if (fin) { if (sim.fine) { const X = F.bench.fine, i0 = Math.floor(380 / F.bench.DV), i1 = Math.ceil(4050 / F.bench.DV); out.ideal = { nu: Float32Array.from(X.subarray(i0, i1)), a: F.idealAbs({ s: sim.s.subarray(i0, i1), r: sim.r.subarray(i0, i1) }) }; out.ideal.a = Float32Array.from(out.ideal.a); } else out.ideal = { nu: Float32Array.from(sim.nu), a: Float32Array.from(F.idealAbs(sim)) }; }
      if (fin && sim.mc) out.mc = { nu: Float32Array.from(sim.nu), ma: Float32Array.from(sim.mc.ma), ms: Float32Array.from(sim.mc.ms), g: Float32Array.from(sim.mc.g), L: sim.mc.L };
      const tr = [out.nu.buffer, out.t.buffer, out.s.buffer, out.b.buffer, out.noise.buffer]; if (out.ifg) tr.push(out.ifg.buffer); if (out.ideal) tr.push(out.ideal.nu.buffer, out.ideal.a.buffer); this.post(out, tr);
    }
    /* 对照谱：直接给出无噪声的计算结果 */
    async quick({ p, id, label, mode, tag }) { const o = this.sim(p), r = { type: 'ref', id, label, mode, tag, nu: Float32Array.from(o.nu), a: Float32Array.from(F.idealAbs(o)) }; this.post(r, [r.nu.buffer, r.a.buffer]); }
    /* 谱库检索：以导数谱相关系数排序，对基线与倍率不敏感 */
    async search({ x, a, mode, id }) {
      // 先统一平滑到约 14 cm⁻¹，抹去分辨率、切趾与采样网格的差别
      const G = [], U = [], K = []; for (let v = 480; v <= 3700; v += v < 2000 ? 4 : 8) G.push(v); for (let v = 440; v <= 3740; v += 2) U.push(v); for (let i = -9; i <= 9; i++) K.push(Math.exp(-(i * i) / 18)); const kn = K.reduce((a, c) => a + c, 0), blur = (X, Y) => { const u = F.resample(X, Y, U); return G.map((v) => { const c = (v - 440) / 2; let s = 0; for (let i = -9; i <= 9; i++) s += K[i + 9] * u[c + i]; return s / kn; }); };
      const lo = Math.max(x[0], 480), hi = Math.min(x[x.length - 1], 3700), feat = (X, Y) => { const y = blur(X, Y), d = new Float64Array(G.length); let s = 0; for (let i = 1; i < G.length - 1; i++) { if (G[i] < lo || G[i] > hi || (G[i] > 2280 && G[i] < 2400)) continue; d[i] = (y[i + 1] - y[i - 1]) / (G[i + 1] - G[i - 1]); s += d[i] * d[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < d.length; i++) d[i] /= s; return d; };
      const q = feat(x, a), R = [], base = { pol: 'u', theta: 45, crystal: 'diamond', bounce: 1, press: 70, size: 2, dry: true, mg: 0.6, ref: 'air', sub: 'none', window: 'kbr', d: 4 }, L = F.materials.filter((m) => m.phase !== 'gas' && !m.only); let t = Date.now();
      for (let i = 0; i < L.length; i++) { const m = L[i], P = mode === 'atr' ? { ...base, mode: 'atr', mat: m, form: F.isPowder(m) ? 'powder' : 'bulk' } : m.phase === 'liquid' ? { ...base, mode: 'trans', mat: m, d: 6 } : m.cat === '聚合物' ? { ...base, mode: 'trans', mat: m, d: 5 } : { ...base, mode: 'kbr', mat: m }; const f = this.memo(`q${mode}${m.id}${Math.round(lo)}${Math.round(hi)}`, () => { const o = F.simulate(P); return feat(o.nu, F.idealAbs(o)); }, 400); let s = 0; for (let j = 0; j < f.length; j++) s += f[j] * q[j]; R.push([s, m.id]); if (Date.now() - t > 120) { this.post({ type: 'progress', id, k: i / L.length }); await new Promise((r) => setTimeout(r, 0)); t = Date.now(); } }
      R.sort((a, b) => b[0] - a[0]); this.post({ type: 'hits', id, mode, hits: R.slice(0, 6) });
    }
  };
  /* 主线程一侧：把已登记的全部模块源码装入 Blob 后台线程（file:// 下同样可用） */
  F.spawn = function (onmessage, onerror) {
    const code = `self.FTIR={mods:[]};const F=self.FTIR;F.define=(fn)=>fn(F);let S=null,q=[];const run=(m)=>S[m.cmd](m).catch((e)=>postMessage({type:'error',id:m.id,msg:e.message+'\\n'+e.stack}));
onmessage=(e)=>{const m=e.data;if(m.cmd==='init'){F.nkEncoding=m.enc;F.nkTables=m.tab;(${F.mods.map(String).join(')(F);(')})(F);S=new F.Session((o,t)=>postMessage(o,t));postMessage({type:'ready'});q.forEach(run);q=null;}else if(q)q.push(m);else run(m);};`;
    const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); w.onmessage = (e) => onmessage(e.data); w.onerror = onerror; w.postMessage({ cmd: 'init', enc: F.nkEncoding, tab: F.nkTables }); return w;
  };
});
