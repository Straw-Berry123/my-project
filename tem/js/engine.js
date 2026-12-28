/* 成像引擎：由试样与透镜参数算出物面波、像、衍射花样与功率谱。
 * 薄箔：每像素解 16 束 Howie–Whelan 方程；高倍的颗粒与界面：由原子坐标做多层法；低倍的颗粒与碳膜：相位加双束解析解。
 * 分帧计算：改动后先给出粗网格结果，再逐条细化，界面不会停顿。 */
(function () {
  const SEM = window.SEM, TEM = window.TEM, T = TEM, W = TEM.W, N = TEM.N, FV = SEM.FULL_VS, PI = Math.PI;
  const IW = 480, IH = 360, NC = 176, NS = 32, KW = 40, KH = 30; // 探测器像素；粗网格；选区采样；衍射时的荧光屏尺寸 mm
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  class Engine {
    constructor(G) {
      this.G = G; this.W = IW; this.H = IH;
      const P = (n, v, f) => G.program(n, v, f);
      this.P = {
        fft: P('fft', FV, W.FS_FFT), hw: P('hw', FV, W.FS_HW), aup: P('particles', W.VS_AUP, W.FS_AUP), psi: P('psi', FV, W.FS_PSI), atom: P('atoms', W.VS_ATOM, W.FS_ATOM), amo: P('amorphous', W.VS_AMO, W.FS_ATOM),
        trans: P('transmit', FV, W.FS_TRANS), prop: P('propagate', FV, W.FS_PROP), ctf: P('ctf', FV, W.FS_CTF), abs: P('intensity', FV, W.FS_ABS), comp: P('compose', FV, W.FS_COMP), noise: P('counting', FV, W.FS_NOISE),
        spot: P('spots', W.VS_SPOT, W.FS_SPOT), dpbg: P('dp-background', FV, W.FS_DPBG), win: P('window', FV, W.FS_WIN), thumb: P('thumb', FV, W.FS_THUMB),
      };
      const t = (w, h, f, o) => G.fbo(G.texture(w, h, f, o)), lin = { filter: 'linear' }, mrt = (n) => G.fbo(Array.from({ length: 5 }, () => G.texture(n, n, 'RGBA16F', lin)));
      this.fine = mrt(N); this.coarse = mrt(NC); this.sel = mrt(NS); this.rbSel = new SEM.Readback(G, NS, NS, 5);
      this.w0 = t(N, N, 'RG32F'); this.w1 = t(N, N, 'RG32F'); this.psi = t(N, N, 'RG32F'); this.psiK = t(N, N, 'RG32F'); this.imgK = t(N, N, 'RG32F');
      this.pot = t(N, N, 'R16F'); this.acc = t(N, N, 'RGBA16F', lin); this.coh = t(N, N, 'R16F', lin);
      this.comp = t(IW, IH, 'RGBA16F', lin); this.det = t(IW, IH, 'RGBA16F', lin); this.dp = t(IW, IH, 'R16F', lin); this.dpDet = t(IW, IH, 'RGBA16F', lin); this.pow = t(N, N, 'R16F', lin);
      this.thI = t(256, 192, 'R8', lin); this.thD = t(256, 192, 'R8', lin);
      this.lo = t(120, 90, 'RGBA32F'); this.rbLo = new SEM.Readback(G, 120, 90, 1);
      this.noiseTex = this.makeNoise();
      this.bufP = this.instBuf([4, 3, 3, 3, 4, 3, 3, 3]); this.bufA = this.instBuf([4]); this.bufS = this.instBuf([4]);
      this.refl = {}; this.kvT = {}; this.seed = 1; this.tNoise = 0; this.lv = [0, 1]; this.dpLv = [-6.4, 2.2]; this.dpZoom = 1; this.fftLv = [0, 1];
      this.stats = { mean: 1, std: 0, contrast: 0 }; this.spots = []; this.version = 0; this.imageVersion = 0; this.dpVersion = 0; this.budget = 3; this.timer = new SEM.GpuTimer(G);
      this.dirty = { wave: true, optic: true, comp: true, dp: true };
      this.params = Object.assign({ spec: 'cu', kv: 200, dose: 200, df: -200, cs: 1.2, a1: 0, ap: 20, dark: false, kc: [0, 0], mode: 'img', L: 800, sa: 600, sax: 0, say: 0, alpha: 0, beta: 0, t: 120, fov: 1500, cx: 0, cy: 0 }, this.preset('cu'));
    }

    /* 每种试样装入时的状态 */
    preset(id) {
      const s = T.specimens[id], b = { spec: id, fov: s.view.fov, cx: s.view.cx, cy: s.view.cy, t: s.t[2], sa: s.sa, sax: 0, say: 0, alpha: 0, beta: 0, dark: false, kc: [0, 0], a1: 0 };
      if (id === 'cu') { const a = T.twoBeamTilt(s, [1, 1, -1], 200, 0); Object.assign(b, { alpha: +a[0].toFixed(2), beta: +a[1].toFixed(2), ap: 20, df: -200, sax: 150, say: -60 }); }
      if (id === 'au') Object.assign(b, { ap: 40, df: -200 });
      if (id === 'si') Object.assign(b, { ap: 0, df: Math.round(T.scherzer({ cs: this.params ? this.params.cs : 1.2, kv: this.params ? this.params.kv : 200 })) });
      if (id === 'c') Object.assign(b, { ap: 0, df: -2000 });
      if (id === 'x') Object.assign(b, { ap: 20, df: 0 });
      return b;
    }

    get spec() { return T.specimens[this.params.spec]; }
    get optic() { const p = this.params; return { kv: p.kv, df: p.df, cs: p.cs, a1: p.a1 }; }
    /* 'foil'：薄箔；'atoms'：由原子坐标计算；'film'：低倍的颗粒与碳膜 */
    get route() { const s = this.spec; return s.kind === 'foil' ? 'foil' : this.params.fov <= s.atomFov ? 'atoms' : 'film'; }
    get R() { return T.tiltMatrix(this.params.alpha, this.params.beta); }
    get busy() { return !!(this.job || this.dirty.wave || this.dirty.optic || this.dirty.comp || this.dirty.dp || this.rbLo.busy || this.rbSel.busy || this.selWait || this.loWait); }

    set(patch) {
      const p = this.params, ch = {}; let any = false;
      if (patch.spec && patch.spec !== p.spec) patch = Object.assign(this.preset(patch.spec), patch);
      for (const k in patch) if (patch[k] !== undefined && (k === 'kc' ? patch.kc[0] !== p.kc[0] || patch.kc[1] !== p.kc[1] : patch[k] !== p[k])) { p[k] = k === 'kc' ? [...patch.kc] : patch[k]; ch[k] = any = true; }
      if (!any) return; this.version++; const has = (...a) => a.some((k) => ch[k]), d = this.dirty, s = this.spec;
      p.t = clamp(p.t, s.t[0], s.t[1]); p.fov = clamp(p.fov, ...s.fov); const wx = s.world[0] - p.fov / 2, wy = s.world[1] - p.fov * 0.375; p.cx = clamp(p.cx, -Math.max(wx, 0), Math.max(wx, 0)); p.cy = clamp(p.cy, -Math.max(wy, 0), Math.max(wy, 0));
      if (has('spec', 'kv', 'alpha', 'beta', 't')) d.wave = d.dp = true; if (has('fov', 'cx', 'cy')) d.wave = true;
      if (has('sa', 'sax', 'say')) d.dp = true; if (has('L')) d.dpDraw = true;
      if (has('df', 'cs', 'a1', 'ap', 'dark', 'kc')) { d.optic = true; if (this.route === 'film') d.wave = true; if (this.route !== 'foil') d.dpDraw = true; }
      if (has('dose', 'mode')) { d.comp = true; d.dpDraw = true; }
      if (ch.spec) this.fresh = true;
    }

    /* 当前起作用的衍射矢量：暗场取光阑所套的斑点，明场取最强的斑点（只计第一晶粒） */
    get activeG() { const p = this.params; let b = null; for (const s of this.spots) { if (s.dom || !s.d) continue; if (p.dark && Math.hypot(s.x - p.kc[0], s.y - p.kc[1]) > 0.6) continue; if (!b || s.I > b.I) b = s; } return b && b.h; }

    /* ---------- 工具 ---------- */
    instBuf(layout) {
      const gl = this.G.gl, vao = gl.createVertexArray(), buf = gl.createBuffer(), stride = layout.reduce((a, b) => a + b, 0); let o = 0;
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); layout.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, o * 4); gl.vertexAttribDivisor(i, 1); o += n; });
      gl.bindVertexArray(this.G.vao); return { vao, buf, stride, layout, n: 0 };
    }
    fill(b, data) { const gl = this.G.gl; gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); b.n = data.length / b.stride; }
    inst(b, first, count) { // 从第 first 个实例开始绘制
      const gl = this.G.gl; gl.bindVertexArray(b.vao);
      if (first !== (b.first || 0)) { gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); let o = first * b.stride; b.layout.forEach((n, i) => { gl.vertexAttribPointer(i, n, gl.FLOAT, false, b.stride * 4, o * 4); o += n; }); b.first = first; }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count); gl.bindVertexArray(this.G.vao);
    }
    makeNoise() {
      const gl = this.G.gl, n = 512, d = new Float32Array(n * n * 2); let s = 7; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * PI * r());
      const x = this.G.texture(n, n, 'RG16F', { filter: 'linear', wrap: 'repeat' }); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, x.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RG, gl.FLOAT, d); return x;
    }
    /* 二维变换：src 的 RG 通道 → dst；sgn = -1 为正变换 */
    fft(src, dst, sgn, mul = 1) {
      const G = this.G; G.blend(null); let a = src;
      [[0, 1], [0, 8], [0, 64], [1, 1], [1, 8], [1, 64]].forEach(([ax, ns], i) => { const o = i === 5 ? dst : i % 2 ? this.w1 : this.w0; G.target(o); G.use(this.P.fft, { uSrc: a.tex[0], uAx: ax, uNs: ns, uSgn: sgn, uMul: i === 5 ? mul : 1 }); G.tri(); a = o; });
    }
    reflections(spec, i) { const k = spec.id + i; return this.refl[k] || (this.refl[k] = T.reflections(spec.X, spec.grains ? spec.grains[i] : spec.O)); }

    /* 光阑：返回对波矢 k 的透过率。uO、uP 见 FS_CTF */
    aperture() { const p = this.params, r = p.ap ? T.apK(p.ap, p.kv) : 0; return { r, c: p.dark && r ? p.kc : [0, 0], pass: (kx, ky) => { if (!r) return 1; const c = p.dark ? p.kc : [0, 0], d = Math.hypot(kx - c[0], ky - c[1]), w = 0.03 * r + 0.02; return clamp((r + w - d) / (2 * w), 0, 1); } }; }
    /* 束 g 的像相对透射束的位移 nm */
    shift(g) { const p = this.params, L = T.lambda(p.kv), a = Math.atan2(g[1], g[0]), m = Math.hypot(g[0], g[1]), f = p.df + p.a1 * Math.cos(2 * (a - T.optics.phi)), d = L * f * m + p.cs * 1e6 * L ** 3 * m ** 3, c = p.dark && p.ap; return c ? [0, 0] : [d * Math.cos(a), d * Math.sin(a)]; }

    /* ---------- 薄箔 ---------- */
    foilSetup() {
      const p = this.params, s = this.spec, R = this.R, d = R[2], X = s.X, path = p.t * 1.25 / d[2], dz = clamp(path / 72, 1, 2.2), I = {};
      I.dz = dz; I.R = R; I.grains = s.grains.map((O, i) => {
        const B = T.beams(X, this.reflections(s, i), R, p.kv, 16, 0.012 * s.bend), M = T.transfer(X, B, p.kv, dz), re = new Float32Array(256), im = new Float32Array(256);
        for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { const o = (a * 4 + b) * 16 + c * 4 + r, q = (a * 4 + r) * 16 + b * 4 + c; re[o] = M.re[q]; im[o] = M.im[q]; }
        const cf = B.map((b) => T.bendCoef(b.g0, d)), f = (k) => new Float32Array(B.map(k));
        return { B, u: { uTr: re, uTi: im, uGx: f((b) => b.g0[0]), uGy: f((b) => b.g0[1]), uGz: f((b) => b.g0[2]), uCx: f((_, j) => cf[j][0]), uCy: f((_, j) => cf[j][1]), uGrain: i } };
      });
      const L = s.lines, F = s.faults, v = (k) => new Float32Array(L.flatMap((l) => l[k])), g = (a, n) => { const o = new Float32Array(n); o.set(a); return o; };
      I.u = Object.assign({ uRt: new Float32Array(R.flat()), uBeam: d, uDz: dz, uNL: L.length, uLp: g(L.flatMap((l) => [...l.p, l.k]), 48), uLu: g(v('u'), 36), uLe: g(v('e'), 36), uLb: g(v('b'), 36), uLbe: g(v('be'), 36), uLbu: g(v('bu'), 36), uLn: L[0] ? L[0].n : [0, 0, 1],
        uNF: F.length, uFp: g(F.flatMap((q) => [q.x, q.y0, q.y1, 0]), 8), uFn: g(F.flatMap((q) => q.n), 6), uFr: g(F.flatMap((q) => q.R), 6) }, this.shape());
      return I;
    }
    shape() { const s = this.spec, p = this.params; return { uHole: [...s.hole, p.t], uBendK: s.bend, uTwin: s.twin ? [...s.twin.n, s.twin.c, s.twin.w] : [0, 0, 0, 0], uGb: s.gb ? [...s.gb.n, s.gb.c, 1] : [0, 0, 0, 0] }; }
    drawFoil(f, box, scissor) {
      const G = this.G, gl = G.gl, I = this.foil; G.blend(null); G.target(f); if (scissor) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, scissor[0], f.w, scissor[1]); }
      G.use(this.P.hw, Object.assign({ uBox: box, uSize: [f.w, f.h] }, I.u)); for (const g of I.grains) { G.use(this.P.hw, g.u); G.tri(); }
      gl.disable(gl.SCISSOR_TEST);
    }

    /* 计算区域：略大于视场，避免边缘的周期性假象 */
    box(m) { const p = this.params; return [p.cx, p.cy, p.fov + 2 * m, p.fov * 0.75 + 2 * m]; }

    /* ---------- 低倍的颗粒与碳膜 ---------- */
    drawFilm(box) {
      const G = this.G, gl = G.gl, p = this.params, s = this.spec, sig = T.sigma(p.kv), px = box[2] / N, al = p.ap ? T.apAngle(p.ap) : 0.03, au = s.id === 'au';
      G.target(this.acc); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (au) { this.fill(this.bufP, this.particleData(box)); G.blend('add'); G.use(this.P.aup, { uBox: box, uSig: sig * T.Vg(s.X, 0, 0, 0), uMu: p.ap ? T.attenuation('Au', 19.3, p.kv, al, true) : 0.004, uDf: this.diffuse() }); this.inst(this.bufP, 0, this.bufP.n); G.blend(null); }
      let ns = 0.11; while (ns < px * 0.8) ns *= 2; const v = (T.elements.C.a.reduce((a, b) => a + b) * 47.878) / 1e3, rho = 100; // 每个碳原子的势积分 V·nm³、原子数密度 nm⁻³
      G.target(this.psi); G.use(this.P.psi, { uAux: this.acc.tex[0], uNoise: this.noiseTex, uBox: box, uKind: au ? 1 : 2, uSig: sig * v * rho, uNs: ns, uFilm: p.t, uAmp: (sig * v * Math.sqrt(rho * p.t)) / ns * (ns > 0.3 ? 0.55 : 0.8), uMuC: this.muC(), uHoles: this.holes(), uNH: au ? 0 : s.holes.length }); G.tri();
      this.fft(this.psi, this.psiK, -1);
    }
    holes() { return new Float32Array(T.specimens.c.holes.flat()); }
    particleData(box) {
      const p = this.params, s = this.spec, R = this.R, refl = this.reflections({ id: 'au', X: s.X, grains: [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]] }, 0), ap = this.aperture(), sg = T.sigma(p.kv) / PI, K2 = T.lambda(p.kv) / 2, out = [];
      const key = [p.alpha, p.beta, p.kv].join(); if (this.auKey !== key) { this.auKey = key; for (const d of s.domains) { d.M = T.mul3(R, d.O); d.hit = []; const M = d.M, t = d.p.D * 0.8; for (const r of refl) { if (!r.V || !r.m) continue; const g = r.g0, z = M[2][0] * g[0] + M[2][1] * g[1] + M[2][2] * g[2], e = -z - r.m * r.m * K2; if (Math.abs(e) > 1.6 / t) continue; const q = sg * Math.abs(r.V); d.hit.push({ q, s: e, x: M[0][0] * g[0] + M[0][1] * g[1] + M[0][2] * g[2], y: M[1][0] * g[0] + M[1][1] * g[1] + M[1][2] * g[2], w: (q * q) / (q * q + e * e), r }); } d.hit.sort((a, b) => b.w - a.w); } }
      for (const d of s.domains) {
        const x = R[0][0] * d.p.x + R[0][1] * d.p.y, y = R[1][0] * d.p.x + R[1][1] * d.p.y, h = d.p.h; if (Math.abs(x - box[0]) > box[2] / 2 + h * 2 || Math.abs(y - box[1]) > box[3] / 2 + h * 2) continue;
        const near = d.hit.slice(0, 2), inA = p.ap ? d.hit.find((q, i) => i > 1 && ap.pass(q.x, q.y) > 0.2) || d.hit[2] : d.hit[2]; if (inA) near.push(inA);
        const b = []; for (let i = 0; i < 3; i++) { const q = near[i]; b.push(...(q ? [q.q, q.s, ap.pass(q.x, q.y)] : [0, 0, 0])); }
        out.push(x, y, h, 0, ...d.M[0], ...d.M[1], ...d.M[2], ...(d.cut || [0, 0, 0]), d.cut ? 1 : 0, ...b);
      }
      return new Float32Array(out);
    }

    /* ---------- 多层法 ---------- */
    atomJob() {
      const p = this.params, s = this.spec, R = this.R, m = clamp(0.1 * p.fov + 0.6, 0.9, 3), box = this.box(m), J = { kind: 'atoms', i: 0, box, view: [p.cx, p.cy, p.fov], slices: [], kap: s.X ? s.X.kappa : 0.02, dzs: [] };
      const cs = 0.215, film = (t, mask) => { const nz = Math.max(1, Math.round(t / cs)), n = Math.max(1, Math.round(t / 2)); for (let i = 0; i < n; i++) { const a = Math.round((i * nz) / n), b = Math.round(((i + 1) * nz) / n); J.slices.push({ amo: [a, b - a, cs, mask], dz: t / n }); } };
      let data = new Float32Array(0);
      if (s.id === 'c') film(p.t, 2);
      else if (s.id === 'au') {
        film(p.t, 0); const L = [], a = s.X.a, bx = box[2] / 2, by = box[3] / 2;
        for (const d of s.domains) {
          const q = d.p, z0 = p.t / 2 + q.h * 0.95, c = T.app3(R, [q.x, q.y, z0]); if (Math.abs(c[0] - box[0]) > bx + q.h * 1.2 || Math.abs(c[1] - box[1]) > by + q.h * 1.2) continue;
          const M = T.mul3(R, d.O), n = Math.ceil(q.h / a) + 1, h = q.h + 1e-3, cut = d.cut, lim = d.k ? -1e-3 : 1e-3;
          for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) for (const b of s.X.basis) {
            const x = (i + b[0]) * a, y = (j + b[1]) * a, z = (k + b[2]) * a, ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z); if (ax > h || ay > h || az > h || ax + ay + az > 1.5 * h) continue; if (cut && x * cut[0] + y * cut[1] + z * cut[2] > lim) continue;
            const X = c[0] + M[0][0] * x + M[0][1] * y + M[0][2] * z, Y = c[1] + M[1][0] * x + M[1][1] * y + M[1][2] * z; if (Math.abs(X - box[0]) > bx + 0.2 || Math.abs(Y - box[1]) > by + 0.2) continue; L.push([X, Y, c[2] + M[2][0] * x + M[2][1] * y + M[2][2] * z]);
          }
        }
        if (L.length) { L.sort((u, v) => u[2] - v[2]); const z0 = L[0][2] - 0.05, dz = 1, n = Math.ceil((L[L.length - 1][2] - z0 + 0.01) / dz); data = new Float32Array(L.length * 4); let j = 0; for (let i = 0; i < n; i++) { const a0 = j; while (j < L.length && L[j][2] < z0 + (i + 1) * dz) { data.set([L[j][0], L[j][1], 6, 1], j * 4); j++; } J.slices.push({ at: [a0, j - a0], sh: [[0, 0]], dz }); } }
        J.atoms = L;
      } else {
        const col = s.columns({ x: box[0], y: box[1], w: box[2] + p.t * 0.3, h: box[3] + p.t * 0.3 }), pz = s.X.a * Math.SQRT1_2, dz = 2 * pz, n = Math.max(1, Math.round(p.t / dz));
        data = new Float32Array(col.length * 4); col.forEach((c, i) => data.set([R[0][0] * c[0] + R[0][1] * c[1] + R[0][2] * c[2], R[1][0] * c[0] + R[1][1] * c[1] + R[1][2] * c[2], 3, 1], i * 4)); J.atoms = col;
        for (let i = 0; i < n; i++) { const z = (2 * i - n) * pz; J.slices.push({ at: [0, col.length], sh: [[R[0][2] * z, R[1][2] * z], [R[0][2] * (z + pz), R[1][2] * (z + pz)]], amo: [i * 3, 3, dz / 3, 1], dz }); }
      }
      this.fill(this.bufA, data.length ? data : new Float32Array(4)); this.atomCount = J.atoms ? J.atoms.length : 0;
      const px = Math.max(box[2], box[3]) / N /* 过窄的高斯峰展宽到半个像素，避免采样混叠 */, bm = 8 * PI * PI * (5 * px) ** 2, sig = T.sigma(p.kv), am = [], co = [], els = ['C', 'O', 'Al', 'Si', 'Fe', 'Cu', 'Au'];
      for (const e of els) { const q = T.elements[e]; for (let i = 0; i < 4; i++) { const b = Math.max(q.b[i] + q.B, bm); am.push(((4.7878 * q.a[i] * 4 * PI) / b) * sig); co.push((4 * PI * PI) / b); } }
      J.u = { uBox: box, uRad: 0.3, uAm: am, uCo: co }; J.km = Math.min(N / 2 / box[2], N / 2 / box[3]) * 0.667; return J;
    }
    runSlice(J) {
      const G = this.G, gl = G.gl, P = this.P, s = this.spec, q = J.slices[J.i], p = this.params, last = J.i === J.slices.length - 1;
      G.target(this.pot); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); G.blend('add');
      if (q.at && q.at[1]) for (const h of q.sh) { G.use(P.atom, Object.assign({ uSh: h }, J.u)); this.inst(this.bufA, q.at[0], q.at[1]); }
      if (q.amo) { const [z, nz, cs, mask] = q.amo, b = J.box, x0 = Math.floor((b[0] - b[2] / 2 - 0.3) / cs), y0 = Math.floor((mask === 1 ? Math.max(b[1] - b[3] / 2, s.oxide - 0.4) : b[1] - b[3] / 2 - 0.3) / cs), nx = Math.ceil((b[2] + 0.6) / cs) + 1, ny = Math.max(0, Math.ceil((b[1] + b[3] / 2 + 0.3) / cs) - y0); if (ny) { G.use(P.amo, Object.assign({ uCell: [x0, y0, z], uNum: [nx, ny, nz], uCs: cs, uMask: mask, uSurf: s.oxide ? [s.oxide, 0.1358, 0.2715, 0] : [0, 0, 0, 0], uHoles: this.holes(), uNH: T.specimens.c.holes.length }, J.u)); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nx * ny * nz); } }
      G.blend(null);
      const src = J.i % 2 ? this.imgK : this.psi, dst = J.i % 2 ? this.psi : this.imgK; // 两块纹理轮流存放实空间波函数
      G.target(this.w1); G.use(P.trans, { uPsi: src.tex[0], uV: this.pot.tex[0], uKap: J.kap, uFirst: J.i ? 0 : 1 }); G.tri();
      this.fftFrom(this.w1, last ? this.psiK : this.tmp(), -1); if (last) { J.i++; return; }
      G.target(this.w1); G.use(P.prop, { uPsi: this.tmp().tex[0], uBox: J.box, uPl: T.lambda(p.kv) * q.dz, uKm: J.km }); G.tri();
      this.fftFrom(this.w1, dst, 1, 1 / (N * N)); J.i++;
    }
    tmp() { return this.wt || (this.wt = this.G.fbo(this.G.texture(N, N, 'RG32F'))); }
    /* 源恰为 w1 时，先写 w0，仍然安全：第一遍读 w1 写 w0，第二遍读 w0 写 w1 */
    fftFrom(src, dst, sgn, mul) { this.fft(src, dst, sgn, mul); }

    /* ---------- 物镜成像与合成 ---------- */
    optics(box) {
      const G = this.G, p = this.params, a = this.aperture(), L = T.lambda(p.kv), P = this.P;
      G.target(this.w1); G.use(P.ctf, { uPsi: this.psiK.tex[0], uBox: box, uAp: [...a.c, a.r, 0.03 * a.r + 0.02], uO: [L, p.df, p.cs * 1e6, p.a1], uP: [T.optics.phi, T.spread(p.kv), T.optics.alpha, 0] }); G.tri();
      const t = this.tmp(); this.fft(this.w1, t, 1, 1 / (N * N)); G.target(this.coh); G.use(P.abs, { uPsi: t.tex[0], uMul: 1 }); G.tri();
    }
    /* 碳膜的衰减系数 nm⁻¹：散射到光阑以外的部分 */
    muC() { const p = this.params; return p.ap ? T.attenuation('C', 2, p.kv, T.apAngle(p.ap)) : 0.0006; }
    /* 漫散射电子中通过光阑的比例 */
    diffuse() { const p = this.params; if (!p.ap) return 0.93; const u = T.apAngle(p.ap) / 0.03, q = (Math.hypot(...p.kc) * T.lambda(p.kv)) / 0.03; return p.dark ? u * u * Math.exp(-q * q) : 1 - Math.exp(-(u ** 1.3)); }
    compose() {
      const G = this.G, S = this.shown, F = S.field, bm = new Float32Array(192), a = this.aperture(); let n = 0;
      if (S.kind === 'foil') S.foil.grains.forEach((g, gi) => g.B.forEach((b, i) => { if (!i || n >= 48) return; const w = a.pass(b.g[0], b.g[1]); if (w < 0.02) return; bm.set([...this.shift(b.g), w, gi * 16 + i], n++ * 4); }));
      const df = this.diffuse(), film = S.kind === 'film' && this.spec.id === 'au' ? 1 - Math.exp(-this.params.t * this.muC()) : 0, u = { uCoh: this.coh.tex[0], uBox: S.box, uView: [S.view[0], S.view[1], S.view[2], S.view[2] * 0.75], uDim: [IW, IH], uKind: S.kind === 'foil' ? 0 : S.kind === 'film' && this.spec.id === 'au' ? 1 : 2, uNB: n, uBm: bm, uDif: [df, film * df] };
      const t = F ? F.tex : null, z = this.acc.tex[0]; Object.assign(u, t ? { uI0: t[0], uI1: t[1], uI2: t[2], uI3: t[3], uAux: t[4] } : { uI0: z, uI1: z, uI2: z, uI3: z, uAux: z });
      G.target(this.comp); G.use(this.P.comp, u); G.tri(); this.tNoise = 9; this.loWait = true;
    }

    /* ---------- 衍射花样：斑点表 ---------- */
    buildDP(sel) {
      const p = this.params, s = this.spec, X = s.X, R = this.R, L = T.lambda(p.kv), out = [], halo = [[0, 1, 1], [0, 1, 1], [0, 1, 1], [0, 1, 1]]; let dif = 0.05, kk = [];
      const add = (x, y, I, w, r, dom) => { if (I > 1e-7) out.push({ x, y, I, w, h: r ? [r.h, r.k, r.l] : [0, 0, 0], d: r && r.m ? 1 / r.m : 0, dom }); };
      if (s.kind === 'foil') {
        const G = this.foil.grains, sum = G.map(() => new Float64Array(16)), cnt = G.map(() => 0), ts = G.map(() => 0); let n = 0;
        for (let j = 0; j < NS; j++) for (let i = 0; i < NS; i++) { if (Math.hypot(i + 0.5 - NS / 2, j + 0.5 - NS / 2) > NS / 2) continue; n++; const o = (j * NS + i) * 4, g = Math.round(sel[4][o + 2]); cnt[g]++; ts[g] += sel[4][o + 3]; for (let k = 0; k < 16; k++) sum[g][k] += sel[k >> 2][o + (k & 3)]; }
        let tot = 0; G.forEach((g, gi) => {
          if (!cnt[gi]) return; const f = cnt[gi] / n, tm = ts[gi] / cnt[gi]; g.B.forEach((b, k) => { const I = sum[gi][k] / n; tot += I; add(b.g[0], b.g[1], I, 0.062, k ? b : null, gi); });
          const on = new Set(g.B.map((b) => `${b.h},${b.k},${b.l}`)); if (tm < 1) return; // 其余弱束按运动学估计
          const bd = []; for (const dx of [-0.3, 0, 0.3]) for (const dy of [-0.3, 0, 0.3]) bd.push(T.foil.bend(s, p.sax + dx * p.sa, p.say + dy * p.sa));
          for (const r of this.reflections(s, gi)) { if (!r.V || on.has(`${r.h},${r.k},${r.l}`)) continue; const q = T.app3(R, r.g0), e0 = T.excitation(q, p.kv); if (Math.abs(e0) > 0.5) continue; const c = T.bendCoef(r.g0, R[2]), xi = T.sigma(p.kv) * Math.abs(r.V) / PI; let I = 0; for (const w of bd) { const e = e0 + c[0] * w[0] + c[1] * w[1], z = PI * tm * e; I += Math.min(0.5, (PI * tm * xi) ** 2 * (Math.abs(z) < 1e-3 ? 1 : (Math.sin(z) / z) ** 2)); } add(q[0], q[1], (I / 9) * f * Math.exp(-tm * 0.012), 0.062, r, gi); }
          if (gi === G.indexOf(G[cnt.indexOf(Math.max(...cnt))])) { const w = T.foil.bend(s, p.sax, p.say), st = clamp((tm - 40) / 160, 0, 1); for (const r of this.reflections(s, gi)) { if (!r.V || r.h < 0 || (r.h === 0 && (r.k < 0 || (r.k === 0 && r.l <= 0)))) continue; const q = T.app3(R, r.g0), m = Math.hypot(q[0], q[1]); if (m < 0.6 * r.m) continue; const c = T.bendCoef(r.g0, R[2]), e = T.excitation(q, p.kv) + c[0] * w[0] + c[1] * w[1], a = e / L / m; if (Math.abs(a + m / 2) > 22) continue; kk.push([q[0] / m, q[1] / m, a, m, st * Math.min(0.9, 1.1 * (r.V / 8) ** 2)]); } kk.sort((a, b) => b[4] - a[4] || a[3] - b[3]); kk = kk.slice(0, 40); }
        });
        dif = clamp(1 - tot, 0, 1) * 0.05 + 0.0004;
      } else if (s.id === 'au') {
        this.particleData([0, 0, 1, 1]); let used = 0; const A = (PI * p.sa * p.sa) / 4;
        for (const d of s.domains) { const x = R[0][0] * d.p.x + R[0][1] * d.p.y, y = R[1][0] * d.p.x + R[1][1] * d.p.y; if (Math.hypot(x - p.sax, y - p.say) > p.sa / 2 + d.p.h * 0.5) continue; const D = d.p.D, t = D * 0.72, f = (0.62 * D * D * d.frac) / A; for (const q of d.hit) { const e = Math.hypot(q.q, q.s), I = f * ((q.q / e) * Math.sin(PI * t * e)) ** 2; used += I; add(q.x, q.y, I, Math.hypot(0.062, 0.36 / D), q.r, d); } }
        const c = 1 - Math.exp(-0.0042 * p.t * (200 / p.kv)); add(0, 0, Math.max(0.05, 1 - used - c), 0.062); halo[0] = [c * 0.05, 4.9, 0.62]; halo[1] = [c * 0.03, 8.5, 0.8]; dif = 0.02 * c + 0.0015;
      } else if (s.id === 'si') {
        let used = 0; for (const r of this.reflections(s, 0)) { if (!r.V) continue; const q = T.app3(R, r.g0), e = T.excitation(q, p.kv), xi = (T.sigma(p.kv) * Math.abs(r.V)) / PI, ef = Math.hypot(xi * (r.m ? 1 : 0), e); if (!r.m) continue; const I = 0.5 * ((xi / ef) * Math.sin(PI * p.t * ef)) ** 2; used += I; add(q[0], q[1], I, 0.062, r); }
        const c = 1 - Math.exp(-0.0045 * p.t); add(0, 0, Math.max(0.05, 1 - used - c), 0.062); halo[0] = [c * 0.03, 2.5, 0.5]; halo[1] = [c * 0.012, 6.9, 0.9]; dif = 0.02 * c + 0.001;
      } else { const c = 1 - Math.exp(-0.0042 * p.t * (200 / p.kv)); add(0, 0, 1 - c, 0.062); halo[0] = [c * 0.05, 4.9, 0.62]; halo[1] = [c * 0.03, 8.5, 0.8]; dif = 0.03 * c + 0.0004; }
      this.spots = out; this.fill(this.bufS, new Float32Array(out.flatMap((q) => [q.x, q.y, q.I, q.w]))); this.bg = { halo, dif, kk }; this.dpLv = s.id === 'c' ? [-9, -3.4] : [-6.4, 2.2]; this.dirty.dpDraw = true; // 非晶膜的晕很弱，相当于延长曝光
    }
    kScale() { const p = this.params, l = p.L * T.lambda(p.kv); return [KW / l, KH / l]; } // 荧光屏宽高对应的倒易长度 nm⁻¹；相机常数 Lλ 的单位为 mm·nm
    drawDP() {
      const G = this.G, gl = G.gl, ks = this.kScale(), b = this.bg; if (!b) return; const q = new Float32Array(160), w = new Float32Array(40); b.kk.forEach((k, i) => { q.set(k.slice(0, 4), i * 4); w[i] = k[4]; });
      G.blend(null); G.target(this.dp); G.use(this.P.dpbg, { uKs: ks, uDim: [IW, IH], uHalo: b.halo.flatMap((h) => [...h, 0]), uDf: [b.dif, 3.2], uNK: b.kk.length, uKk: q, uKs2: w }); G.tri();
      G.blend('add'); G.use(this.P.spot, { uKs: ks }); this.inst(this.bufS, 0, this.bufS.n); G.blend(null); void gl; this.tNoise = 9; this.dpVersion++;
    }
    /* 离 k 最近的可见斑点 */
    nearestSpot(k, r = 0.6) { let best = null, bd = r; for (const s of this.spots) { const d = Math.hypot(s.x - k[0], s.y - k[1]) - Math.min(0.25, Math.sqrt(s.I)); if (s.I > 1e-5 && d < bd) { bd = d; best = s; } } return best; }
    strongest() { let b = null; for (const s of this.spots) if (Math.hypot(s.x, s.y) > 1 && (!b || s.I > b.I)) b = s; return b; }

    /* ---------- 每帧 ---------- */
    step(dt) {
      const G = this.G, d = this.dirty, p = this.params, r = this.route; this.rbSel.poll(); this.rbLo.poll(); this.timer.poll((ms, n) => { if (n > 0) this.budget = clamp(Math.floor((this.budget + (11 * n) / Math.max(ms, 0.3)) / 2), 1, 12); });
      if (d.wave && (r !== 'atoms' || !this.job || this.job.kind !== 'atoms')) {
        d.wave = false; this.job = null;
        if (r === 'foil') {
          this.foil = this.foilSetup(); const box = this.box(p.fov * 0.03); this.drawFoil(this.coarse, box); this.shown = { kind: 'foil', field: this.coarse, box, view: [p.cx, p.cy, p.fov], foil: this.foil };
          this.waveFromFoil(this.coarse, box); this.job = { kind: 'foil', i: 0, box, view: this.shown.view }; d.optic = true;
        } else if (r === 'film') { const box = this.box(p.fov * 0.03); this.drawFilm(box); this.shown = { kind: 'film', field: null, box, view: [p.cx, p.cy, p.fov] }; d.optic = true; }
        else { this.job = this.atomJob(); this.atoms = this.job.atoms; this.atomsVersion = (this.atomsVersion || 0) + 1; this.progress = 0; }
      } else if (this.job) {
        const J = this.job;
        if (J.kind === 'foil') { const n = p.t / this.foil.dz > 80 ? 8 : 4, h = N / n; this.drawFoil(this.fine, J.box, [J.i * h, h]); if (++J.i === n) { this.shown = { kind: 'foil', field: this.fine, box: J.box, view: J.view, foil: this.foil }; this.waveFromFoil(this.fine, J.box); this.job = null; d.optic = true; } }
        else { const n = Math.min(this.budget, J.slices.length - J.i); this.timer.begin(); for (let i = 0; i < n; i++) this.runSlice(J); this.timer.end(n); this.progress = J.i / J.slices.length; if (J.i >= J.slices.length) { this.shown = { kind: 'atoms', field: null, box: J.box, view: J.view }; this.job = null; d.optic = true; } }
      }
      if (d.dp && (s => s.kind !== 'foil' || this.foil)(this.spec) && !(this.spec.kind === 'foil' && d.wave)) {
        if (this.spec.kind !== 'foil') { d.dp = false; this.buildDP(); }
        else if (!this.rbSel.busy) { d.dp = false; this.drawFoil(this.sel, [p.sax, p.say, p.sa, p.sa]); const v = this.version; this.selWait = true; this.rbSel.request(this.sel, (data) => { this.selWait = false; if (this.spec.kind === 'foil') this.buildDP(data); void v; }); }
      }
      const showing = this.shown && (this.shown.kind !== 'atoms' || !(this.job && this.job.kind === 'atoms' && this.fresh));
      if (d.optic && this.shown && !(this.job && this.job.kind === 'atoms' && this.job.i > 0 && this.job.i < this.job.slices.length)) { d.optic = false; this.optics(this.shown.box); d.comp = true; }
      if (d.comp && showing) { d.comp = false; this.fresh = false; this.compose(); }
      if (d.dpDraw) { d.dpDraw = false; this.drawDP(); }
      if (this.loWait && !this.rbLo.busy) { this.loWait = false; G.target(this.lo); G.use(this.P.noise, { uImg: this.comp.tex[0], uDim: [120, 90], uDose: 0, uSeed: 0, uMap: [0, 0, 1, 1], uMode: 0 }); G.tri(); this.rbLo.request(this.lo, (x) => this.level(x[0])); }
      this.tNoise += dt; if (this.tNoise > (this.still ? 9 : 0.09)) { this.tNoise = 0; this.count(); }
    }
    waveFromFoil(f, box) { const G = this.G, p = this.params, s = this.spec; G.target(this.psi); G.use(this.P.psi, { uAux: f.tex[4], uNoise: this.noiseTex, uBox: box, uKind: 0, uSig: T.sigma(p.kv) * T.Vg(s.X, 0, 0, 0), uNs: 1, uAmp: 0, uFilm: 0, uMuC: 0, uNH: 0, uHoles: this.holes() }); G.tri(); this.fft(this.psi, this.psiK, -1); }
    /* 当前视场相对于已算图像的位置：新图算好之前先平移、缩放旧图 */
    viewMap() { const p = this.params, v = this.shown ? this.shown.view : [p.cx, p.cy, p.fov], k = p.fov / v[2]; return [(p.cx - v[0]) / v[2], (p.cy - v[1]) / (v[2] * 0.75), k, k]; }
    count() { // 一次曝光：由期望强度抽取泊松计数
      const G = this.G, P = this.P, p = this.params; if (!this.shown) return; this.seed = (this.seed + 1) % 65536;
      G.blend(null); G.target(this.det); G.use(P.noise, { uImg: this.comp.tex[0], uDim: [IW, IH], uDose: p.dose, uSeed: this.seed, uMap: this.viewMap(), uMode: 0 }); G.tri();
      G.target(this.dpDet); G.use(P.noise, { uImg: this.dp.tex[0], uDim: [IW, IH], uDose: p.dose * 12, uSeed: this.seed + 7, uMap: [0, 0, 1, 1], uMode: 1 }); G.tri();
      G.target(this.thI); G.use(P.thumb, { uImg: this.det.tex[0], uLv: this.lv, uDim: [256, 192], uMode: 0, uGam: 0.9 }); G.tri();
      G.target(this.thD); G.use(P.thumb, { uImg: this.dp.tex[0], uLv: this.dpLv, uDim: [256, 192], uMode: 1, uGam: 1.35 }); G.tri();
      if (p.mode === 'fft' || this.needFFT) this.power(); this.imageVersion++;
    }
    power() { // 功率谱，多次曝光滑动平均
      const G = this.G, gl = G.gl, t = this.tmp(); if (this.job && this.job.kind === 'atoms') return;
      G.target(this.w1); G.use(this.P.win, { uImg: this.det.tex[0], uMean: this.stats.mean }); G.tri(); this.fft(this.w1, t, -1, 1 / N);
      const k = this.powKey === this.version ? 0.14 : 1; this.powKey = this.version; gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); G.target(this.pow); G.use(this.P.abs, { uPsi: t.tex[0], uMul: 1 / Math.max(this.stats.mean, 1e-3) }); G.tri(); G.blend(null);
    }
    /* 功率谱的显示范围：横向取到 ±12 nm⁻¹ 或像素的奈奎斯特频率，黑电平取计数噪声本底 */
    get fftView() { const p = this.params, ny = IW / 2 / p.fov, z = Math.min(1, 12 / ny), k = Math.log(0.10 / p.dose); return { map: [0, 0, (IW / N) * z, (IW * 0.75 * 0.75 / N) * z], k: 2 * ny * z, lv: [k - 0.4, k + 7] }; }
    level(x) { // 黑白电平取分位数，并保证跨度不小于平均强度的三成：弱衬度看上去就应当弱
      let n = x.length / 4, k0 = 0; if (this.spec.kind === 'foil') { for (let i = 0; i < n; i++) k0 += x[i * 4 + 2] > 0.4; if (k0 < 0.12 * n) k0 = 0; } // 视场中有孔时按箔的部分定电平
      const v = new Float32Array(k0 || n); let m = 0, q = 0; for (let i = 0, j = 0; i < n; i++) if (!k0 || x[i * 4 + 2] > 0.4) v[j++] = x[i * 4]; n = v.length; for (const y of v) m += y; m /= n; for (let i = 0; i < n; i++) q += (v[i] - m) ** 2; const sd = Math.sqrt(q / n); v.sort();
      const lo = v[Math.floor(n * 0.004)], hi = v[Math.floor(n * 0.996)], ns = Math.sqrt(Math.max(m, 1e-4) / this.params.dose), sp = Math.max((hi - lo) * 1.06, 0.32 * m, 3.4 * ns, 0.004), c = (hi + lo) / 2; let a = Math.max(0, c - sp / 2); const b = a + sp; if (lo < a) a = lo;
      const t = [a, b], k = this.lvInit && !this.jump ? 0.5 : 1; this.lv = this.lv.map((o, i) => o + (t[i] - o) * k); this.lvInit = true; this.jump = false; if (Math.abs(this.lv[0] - t[0]) + Math.abs(this.lv[1] - t[1]) > 0.01 * sp) this.loWait = true; else this.lv = t;
      this.stats = { mean: m, std: sd, contrast: sd / Math.max(m, 1e-6), lo, hi, snr: sd * Math.sqrt(this.params.dose / Math.max(m, 1e-6)) }; this.statsVersion = (this.statsVersion || 0) + 1;
    }

    /* 可分辨的最小距离及其限制因素 */
    resolution() {
      const p = this.params, a = this.aperture(), px = (2 * p.fov) / IW, ab = T.imageRes(this.optic), d = a.r ? 1 / a.r : 0, k = [[px, '受限于像素'], [ab, '受限于像差'], [d, '受限于物镜光阑']].sort((x, y) => y[0] - x[0]); return { d: k[0][0], why: k[0][1], px, ab, ap: d };
    }
    /* 视场中心处各强束的强度随深度的变化 */
    depthCurve() {
      const s = this.spec, p = this.params; if (s.kind !== 'foil' || !this.foil) return null; const q = [p.cx, p.cy], R = this.R, d = R[2], g = T.foil.grain(s, ...q), G = this.foil.grains[g], t = T.foil.thick(s, ...q, p.t) / d[2], w = T.foil.bend(s, ...q); if (t < 1) return null;
      const ds = G.B.map((b) => { const c = T.bendCoef(b.g0, d); return c[0] * w[0] + c[1] * w[1]; }), I = T.depth(s.X, G.B, p.kv, t, 90, ds); let j = 1; for (let k = 2; k < G.B.length; k++) { const m = (z) => Math.max(...I.map((r) => r[z])); if (m(k) > m(j)) j = k; }
      return { t, I, j, B: G.B, ds, grain: g };
    }
  }
  Object.assign(TEM, { Engine, SCREEN: [KW, KH] });
})();
