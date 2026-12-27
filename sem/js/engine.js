/* 仪器引擎：参数状态、体素化、扫描调度、蒙特卡洛图像、信号来源统计。 */
(function () {
  const SEM = window.SEM, { Readback, FULL_VS } = SEM, S = SEM.sample;
  const E_PER_PA_US = 6.2415; // 1 pA · 1 µs 对应的电子数
  const DOSE_CAP = 1500;
  const TOP = 2.75;

  class Engine {
    constructor(G) {
      this.G = G;
      this.W = 480; this.H = 360;
      this.NT = 280; this.NS = 72;       // 三维可视化电子数 / 记录步数
      this.PW = 128; this.PH = 64;       // 平坦样品统计
      this.params = {
        kv: 10, spot: 40, tilt: 0, dwell: 3, couple: true, heldCurrent: 16,
        Z: [14, 29, 79], region: 0, fov: 9.6, cx: 0, cz: 0,
        mode: 'SE', scan: 'slow',
      };
      this.head = { band: 0, x: 0, row: 0 };
      this.budget = 1.2e5;               // 每帧允许追踪的电子数（自适应）
      this.timer = new SEM.GpuTimer(G);
      this.refresh = this.W * this.H;    // 参数变化后的快速重扫剩余像素
      this.preview = this.W * this.H;    // 低剂量预扫剩余像素
      this.frame = 0; this.seed = 1; this.stamp = 0;
      this.land = [0, 0, 0]; this.landMat = 0; this.landUV = [0, 0];
      this.park = null;
      this.image = null; this.truth = null;
      this.imageVersion = 0; this.truthVersion = 0;
      this.stats = null; this.local = { se: 0, bse: 0 };
      this.heatScale = 1.5;
      this.version = 0;                  // 影响图像的参数版本
      this.build();
    }

    build() {
      const G = this.G;
      this.P = {
        bake: G.program('bake', FULL_VS, SEM.FS_BAKE),
        ao: G.program('ao', FULL_VS, SEM.FS_AO),
        image: G.program('image', FULL_VS, SEM.FS_IMAGE),
        truth: G.program('truth', FULL_VS, SEM.FS_TRUTH),
        commit: G.program('commit', FULL_VS, SEM.FS_COMMIT),
        traj: G.program('traj', FULL_VS, SEM.FS_TRAJ),
        summary: G.program('summary', FULL_VS, SEM.FS_SUMMARY),
        splat: G.program('splat', `
uniform sampler2D uT0;uniform sampler2D uT1;uniform vec3 uLand;uniform float uHalf;uniform int uNS;out vec2 vW;
void main(){
  int s=gl_VertexID%(uNS-1),j=gl_VertexID/(uNS-1);
  vec4 a=texelFetch(uT0,ivec2(s,j),0),b=texelFetch(uT0,ivec2(s+1,j),0),f=texelFetch(uT1,ivec2(s+1,j),0),z=texelFetch(uT1,ivec2(uNS-1,j),0);
  float de=max(a.w-b.w,0.);
  float r=fract(sin(float(gl_VertexID)*12.9898)*43758.5453);
  vec2 q=(mix(a.xy,b.xy,f.x==2.?0.:r)-uLand.xy)/uHalf;
  vW=vec2(de,z.x==2.?de:0.);
  gl_Position=vec4(q,0.,1.);gl_PointSize=9.;
  if(de<=0.||f.z>0.)gl_Position=vec4(9.);
}`, `in vec2 vW;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float g=exp(-dot(p,p)*3.2);o=vec4(vW*g,0.,0.);}`),
        fade: G.program('fade', FULL_VS, 'uniform float uK;out vec4 o;void main(){o=vec4(0.,0.,0.,uK);}'),
      };
    }

    /* 分帧体素化，返回 Promise，进度回调用于开机画面 */
    async init(onProgress) {
      const G = this.G, gl = G.gl, [nx, ny, nz] = S.dim;
      this.vol = G.texture3D(nx, nz, ny, 'RGBA16F');
      this.ao = G.texture3D(nx / 2, nz / 2, ny / 2, 'R8');
      const fb = gl.createFramebuffer();
      const slice = (tex, z, w, h) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.tex, 0, z);
        gl.viewport(0, 0, w, h);
      };
      G.blend(null);
      for (let k = 0; k < ny; k++) {
        G.use(this.P.bake, { uY: S.vmin[1] + ((k + 0.5) * S.vsize[1]) / ny });
        slice(this.vol, k, nx, nz); G.tri();
        if (k % 12 === 11) { onProgress(0.5 * (k / ny)); gl.finish(); await new Promise((r) => setTimeout(r)); }
      }
      for (let k = 0; k < ny / 2; k++) {
        G.use(this.P.ao, { uVol: this.vol, uFlat: -1, uY: S.vmin[1] + ((k + 0.5) * S.vsize[1]) / (ny / 2), uCell: [(S.vsize[0] / nx) * 2, (S.vsize[2] / nz) * 2] });
        slice(this.ao, k, nx / 2, nz / 2); G.tri();
        if (k % 4 === 3) { onProgress(0.5 + 0.5 * ((2 * k) / ny)); gl.finish(); await new Promise((r) => setTimeout(r)); }
      }
      gl.deleteFramebuffer(fb);

      const acc = G.floatBlend ? 'RGBA32F' : 'RGBA16F';
      this.acc = G.fbo(G.texture(this.W, this.H, acc));
      this.img = G.fbo(G.texture(this.W, this.H, 'RGBA16F', { filter: 'linear' }));
      this.tru = G.fbo(G.texture(this.W, this.H, 'RGBA32F'));
      this.traj = G.fbo([G.texture(this.NS, this.NT, 'RGBA32F'), G.texture(this.NS, this.NT, 'RGBA32F')]);
      this.sum = G.fbo([0, 1, 2].map(() => G.texture(this.NT, 1, 'RGBA32F')));
      this.probe = G.fbo([0, 1, 2].map(() => G.texture(this.PW, this.PH, 'RGBA32F')));
      this.heat = G.fbo(G.texture(256, 256, 'RG16F', { filter: 'linear' }));
      for (const f of [this.img, this.heat, this.acc]) { G.target(f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      this.rbImg = new Readback(G, this.W, this.H);
      this.rbTru = new Readback(G, this.W, this.H);
      this.sumB = G.fbo([0, 1, 2, 3].map(() => G.texture(64, 16, 'RGBA32F')));
      this.rbSum = new Readback(G, this.NT, 1, 3);
      this.rbLoc = new Readback(G, 64, 16, 4);
      this.rbProbe = new Readback(G, this.PW, this.PH, 2);
      this.viewDirty = true; this.resetProbe();
    }

    /* ---------- 参数 ---------- */
    set(patch) {
      const p = this.params, before = JSON.stringify([p.kv, p.spot, p.tilt, p.dwell, p.couple, p.Z, p.fov, p.cx, p.cz, p.heldCurrent]);
      if (patch.couple === false && p.couple) patch.heldCurrent = this.current;
      const view = ['tilt', 'fov', 'cx', 'cz'].some((k) => patch[k] !== undefined && patch[k] !== p[k]);
      const region = patch.region !== undefined && patch.region !== p.region;
      Object.assign(p, patch);
      const after = JSON.stringify([p.kv, p.spot, p.tilt, p.dwell, p.couple, p.Z, p.fov, p.cx, p.cz, p.heldCurrent]);
      if (view) this.viewDirty = true;
      if (before !== after) { this.refresh = this.preview = this.W * this.H; this.tChange = performance.now(); this.version++; this.resetProbe(); }
      else if (region) this.resetProbe();
    }
    element(i) { return SEM.elementByZ(this.params.Z[i]); }
    get current() { // 探针电流 pA：恒定亮度时 I ∝ d²·E
      const p = this.params;
      return p.couple ? 16 * (p.spot / 40) ** 2 * (p.kv / 10) : p.heldCurrent;
    }
    get doseIdeal() { return this.current * this.params.dwell * E_PER_PA_US; }
    get dose() { return Math.max(1, Math.min(DOSE_CAP, Math.round(this.doseIdeal))); }
    get doseCapped() { return this.doseIdeal > DOSE_CAP; }
    get pixelNm() { return (this.params.fov / this.W) * 1000; }

    frameVectors() {
      const t = (this.params.tilt * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
      const inv = (v) => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];   // 实验室 → 样品
      const e = SEM.ETD_DIR;
      return { c, s, up: inv([0, 1, 0]), x: inv([1, 0, 0]), etd: inv(e), inv, fwd: (v) => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]] };
    }
    /* 样品坐标 ↔ 世界坐标（样品绕光轴下的视场中心共心倾转） */
    toWorld(p) { const F = this.F, q = [p[0] - this.params.cx, p[1], p[2] - this.params.cz]; return F.fwd(q); }

    mcUniforms(extra) {
      const p = this.params, F = this.F, a = [], b = [];
      for (let i = 0; i < 3; i++) { const m = SEM.materialConstants(this.element(i)); a.push(m.kb, m.J, m.ac, m.sc); b.push(m.lam, 1 / m.eps, m.Z, 0); }
      return Object.assign({
        uVol: this.vol, uAO: this.ao, uFlat: -1, uMa: a, uMb: b, uE0: p.kv, uSigma: p.spot / 2355,
        uUp: F.up, uX: F.x, uEtd: F.etd, uCen: [p.cx, 0, p.cz],
      }, extra);
    }

    /* ---------- 每帧 ---------- */
    step(dt) {
      const G = this.G, gl = G.gl;
      this.frame++;
      this.F = this.frameVectors();
      this.rbImg.poll(); this.rbTru.poll(); this.rbSum.poll(); this.rbLoc.poll(); this.rbProbe.poll();
      G.blend(null);
      if (this.viewDirty) this.renderTruth();
      this.adapt(dt);
      if (this.truth) { this.units = 0; this.timer.begin(); this.scanStep(dt); this.timer.end(this.units); }
      this.updateLanding(dt);
      this.traceLocal(dt);
      this.probeStep();
      if (!this.rbImg.busy && performance.now() - (this.tImg || 0) > 160) {
        this.tImg = performance.now();
        this.rbImg.request(this.img, (d) => { this.image = d[0]; this.imageVersion++; });
      }
    }

    renderTruth() {
      const G = this.G, p = this.params, v = this.version;
      G.target(this.tru);
      G.use(this.P.truth, this.mcUniforms({ uRes: [this.W, this.H], uFov: [p.fov, (p.fov * this.H) / this.W] }));
      G.tri();
      if (this.rbTru.request(this.tru, (d) => { this.truth = d[0]; this.truthVersion++; }, v)) this.viewDirty = false;
    }

    /* 蒙特卡洛预算（像素·电子 / 帧）。有 GPU 计时器时按实测单价折算固定毫秒数，
     * 否则以帧间隔反馈调节。 */
    adapt(dt) {
      this.dtAvg = (this.dtAvg || 16) * 0.92 + Math.min(dt, 0.1) * 1000 * 0.08;
      this.timer.poll((ms, units) => { if (units > 2000) { const c = ms / units; this.unitMs = this.unitMs ? this.unitMs * 0.8 + c * 0.2 : c; } });
      if (this.unitMs) {
        const room = this.dtAvg > 24 ? 13 : this.refresh > 0 ? 10 : 7; // 毫秒；重扫时多给，帧率本就较低时也多给
        const goal = room / this.unitMs;
        this.budget += (goal - this.budget) * 0.15;
      } else if (dt < 0.25) this.budget *= this.dtAvg > 27 ? 0.965 : this.dtAvg < 21 ? 1.02 : 1;
      this.budget = Math.min(4e6, Math.max(3e4, this.budget));
    }

    get scanning() { return this.params.scan !== 'spot'; }

    scanStep(dt) {
      this.rects = [];
      const p = this.params, W = this.W, H = this.H, h = this.head;
      /* 参数改变后先以低剂量预扫整幅（约半秒），停手后再按设定剂量重扫 */
      const pre = p.scan !== 'trace' && this.preview > 0;
      if (!pre && this.previewing) { this.previewing = false; this.refresh = this.dose > 32 ? W * H : 0; h.row = 0; }
      if (pre) this.previewing = true;
      if (p.scan === 'spot' && this.refresh <= 0) return; // 定点时仅在参数变化后于后台重扫一帧
      const N = pre ? Math.min(this.dose, 24) : this.dose, budgetPx = Math.max(24, this.budget / N);
      let mode = p.scan;
      if ((mode === 'slow' && (this.refresh > 0 || pre)) || mode === 'spot') mode = 'fast';
      const bh = mode === 'trace' ? 8 : mode === 'slow' ? 4 : 0;
      this.activeMode = mode;
      if (mode === 'fast') {
        // 带状推进：一条带至少 8 行，电子分几帧累积。每次绘制的像素够多，显卡才能满载
        if (h.x > 0) { h.x = 0; h.row = Math.min(H, h.row + (h.bh || 1)); if (h.row >= H) h.row = 0; }
        h.bh = 1;
        let b = this.band;
        if (!b || b.v !== this.version || b.row !== h.row || b.N !== N)
          b = this.band = { v: this.version, row: h.row, rows: Math.min(H - h.row, Math.max(8, Math.min(40, Math.floor(budgetPx / W)))), N, done: 0 };
        const px = W * b.rows, n = Math.min(N - b.done, Math.max(1, Math.round(this.budget / px / 8)) * 8);
        this.scanRect(0, b.row, W, b.rows, n, b.done === 0, b.done + n >= N);
        b.done += n;
        if (b.done >= N) {
          this.band = null; h.row += b.rows; this.refresh -= px; this.preview -= px;
          if (h.row >= H) { h.row = 0; this.frames = (this.frames || 0) + 1; }
        }
      } else {
        this.band = null;
        if (h.bh !== bh) { h.row = Math.floor(h.row / bh) * bh; h.x = 0; h.bh = bh; }
        const lineTime = mode === 'trace' ? 1.7 : 0.2;
        let want = Math.min((W / lineTime) * Math.min(dt, 0.05) + (h.frac || 0), budgetPx / bh);
        let cols = Math.floor(want); h.frac = Math.min(1, want - cols);
        for (let g = 0; g < 3 && cols > 0; g++) {
          const w = Math.min(cols, W - h.x), rowsLeft = Math.min(bh, H - h.row);
          this.scanRect(h.x, h.row, w, rowsLeft, N);
          h.x += w; cols -= w;
          if (h.x >= W) { h.x = 0; h.row += bh; if (h.row >= H) { h.row = 0; this.frames = (this.frames || 0) + 1; } }
        }
      }
    }

    /* 对图像矩形区域逐像素追踪 N 个电子；row 从图像顶端计 */
    scanRect(x, row, w, rows, N, first = true, last = true) {
      if (w <= 0 || rows <= 0) return;
      const G = this.G, gl = G.gl, p = this.params, y = this.H - row - rows;
      this.rects.push([x, row, w, rows]); this.units += w * rows * N;
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, rows);
      G.target(this.acc); if (first) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      G.blend('add');
      const KP = 8;
      G.use(this.P.image, this.mcUniforms({ uRes: [this.W, this.H], uFov: [p.fov, (p.fov * this.H) / this.W], uK: KP }));
      for (let left = N; left > 0; left -= KP) {
        G.set(this.P.image, 'uSeed', (this.seed = (this.seed * 1664525 + 1013904223) >>> 0));
        if (left < KP) G.set(this.P.image, 'uK', left);
        G.tri();
      }
      G.blend(null);
      if (!last) { gl.disable(gl.SCISSOR_TEST); return; }
      G.target(this.img);
      G.use(this.P.commit, { uAcc: this.acc.tex[0], uSeed: this.seed, uStamp: 1 });
      G.tri();
      gl.disable(gl.SCISSOR_TEST);
    }

    truthAt(px, row) {
      if (!this.truth) return null;
      const x = Math.max(0, Math.min(this.W - 1, Math.round(px))), y = Math.max(0, Math.min(this.H - 1, this.H - 1 - Math.round(row)));
      const i = (y * this.W + x) * 4, t = this.truth;
      return { p: [t[i], t[i + 1], t[i + 2]], mat: t[i + 3] };
    }

    updateLanding(dt) {
      const h = this.head, W = this.W;
      let px, row;
      if (this.params.scan === 'spot' && this.park) [px, row] = this.park;
      else if (this.activeMode === 'fast') { // 快扫时用面片表示扫描，仅轨迹取一个平滑移动的代表点
        this.sweep = ((this.sweep || 0) + dt * 0.55) % 1;
        px = (0.5 - 0.5 * Math.cos(this.sweep * 6.2832)) * (W - 1); row = h.row;
      } else { px = h.x; row = h.row + (h.bh || 1) * 0.5; }
      this.beamPx = [px, row];
      const t = this.truthAt(px, row);
      if (t) { this.land = t.p; this.landMat = t.mat; }
      this.landUV = [(px + 0.5) / W, 1 - (row + 0.5) / this.H];
    }

    traceLocal() {
      const G = this.G, gl = G.gl, p = this.params;
      if (!this.truth) return;
      const u = this.mcUniforms({ uLand: this.land, uSeed: 977, uDetH: SEM.DET_H });
      G.target(this.traj); G.use(this.P.traj, u); G.tri();
      G.target(this.sum); G.use(this.P.summary, Object.assign(u, { uStride: this.NT })); G.tri();
      this.rbSum.request(this.sum, (d) => {
        if (!this.scanning && this.loc && this.loc.n) return; // 定点时改用累计样本，涨落更小
        let se = 0, bse = 0; const n = this.NT;
        for (let i = 0; i < n; i++) { se += d[0][i * 4 + 3] + d[1][i * 4 + 3]; bse += d[2][i * 4 + 3]; }
        this.local = { se: se / n, bse: bse / n };
      });
      this.localRange_(u);
      // 剖面能量沉积图（指数滑动平均）。种子逐帧变化以填满分布
      const R = SEM.rangeKO(this.element(this.landMat), p.kv);
      const target = Math.max(0.12, Math.min(9, 1.35 * R + p.spot / 1000));
      if (Math.abs(target - this.heatScale) / this.heatScale > 0.25) this.heatScale += (target - this.heatScale) * 0.2;
      this.heatScale += (target - this.heatScale) * 0.12;
      if (!this.trajB) this.trajB = G.fbo([G.texture(this.NS, this.NT, 'RGBA32F'), G.texture(this.NS, this.NT, 'RGBA32F')]);
      G.target(this.trajB);
      G.use(this.P.traj, Object.assign(u, { uSeed: (this.frame * 7919) >>> 0 })); G.tri();
      G.target(this.heat);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_ALPHA);
      G.use(this.P.fade, { uK: 0.9 }); G.tri();
      G.blend('add');
      G.use(this.P.splat, { uT0: this.trajB.tex[0], uT1: this.trajB.tex[1], uLand: this.land, uHalf: this.heatScale, uNS: this.NS });
      gl.drawArrays(gl.POINTS, 0, (this.NS - 1) * this.NT);
      G.blend(null);
    }

    /* 光束停驻处的信号来源范围：累计真实几何下的产额、出射位置与 BSE 最大深度 */
    localRange_(u) {
      const G = this.G, L = this.land, key = [this.version, ...L.map((v) => v.toFixed(2))].join();
      if (key !== this.locKey) { this.locKey = key; this.loc = { se: [], bse: [], dep: [], n: 0, y: [0, 0] }; this.range = null; }
      if (this.scanning || this.rbLoc.busy || this.loc.n >= 24) return;
      const cx = this.F.x, at = [...L];
      G.target(this.sumB); G.use(this.P.summary, Object.assign({}, u, { uSeed: (this.frame * 15485863) >>> 0, uStride: 64 })); G.tri();
      this.rbLoc.request(this.sumB, (d, tag) => {
        if (tag !== this.locKey) return; const q = this.loc; q.n++;
        for (let i = 0; i < 1024; i++) {
          q.y[0] += d[0][i * 4 + 3] + d[1][i * 4 + 3]; q.y[1] += d[2][i * 4 + 3];
          const j = i * 4, x = (a) => (a[j] - at[0]) * cx[0] + (a[j + 1] - at[1]) * cx[1];
          if (d[0][j + 3] > 0) q.se.push([x(d[0]), d[0][j + 3]]); if (d[1][j + 3] > 0) q.se.push([x(d[1]), d[1][j + 3]]);
          if (d[2][j + 3] > 0) { q.bse.push([x(d[1]), d[2][j + 3]]); q.dep.push([d[3][j], d[2][j + 3]]); }
        }
        this.local = { se: q.y[0] / (q.n * 1024), bse: q.y[1] / (q.n * 1024) };
        if (q.n % 4 !== 0 && q.n !== 1) return;
        const quant = (a, ps) => { a.sort((m, n) => m[0] - n[0]); let t = 0; for (const v of a) t += v[1]; const o = []; let c = 0, k = 0; for (const v of a) { c += v[1]; while (k < ps.length && c >= ps[k] * t) { o.push(v[0]); k++; } } return o; };
        if (q.bse.length > 12) this.range = { se: quant(q.se, [0.05, 0.95]), bse: quant(q.bse, [0.05, 0.95]), dep: quant(q.dep, [0.9])[0] };
      }, key);
    }

    /* ---------- 平坦样品统计：等效分辨率与信噪比 ---------- */
    resetProbe() { this.probeBatches = 0; this.hist = null; this.probeVersion = (this.probeVersion || 0) + 1; }
    probeStep() {
      if (this.rbProbe.busy || this.probeBatches >= 10) return;
      const G = this.G, p = this.params, r = p.region, ver = this.probeVersion;
      const flat = Object.assign(this.mcUniforms(), { uFlat: r === 0 ? 0 : r, uCen: [0, 0, 0] });
      G.target(this.probe);
      G.use(this.P.summary, Object.assign(flat, { uLand: [0, 0, 0], uSeed: (this.frame * 104729) >>> 0, uDetH: SEM.DET_H, uStride: this.PW }));
      G.tri();
      const meta = { ver, R: SEM.rangeKO(this.element(r), p.kv), sigma: p.spot / 2355 };
      this.rbProbe.request(this.probe, (d) => { if (meta.ver === this.probeVersion) this.accumulateProbe(d, meta); });
    }
    /* 背散射系数自检：当前电压下逐元素追踪，供「模型与局限」与经验式对照 */
    async validate(Zs) {
      const G = this.G, rb = new Readback(G, this.PW, this.PH, 2), out = [];
      for (const Z of Zs) {
        const m = SEM.materialConstants(SEM.elementByZ(Z)), u = this.mcUniforms();
        u.uMa = [m.kb, m.J, m.ac, m.sc, ...u.uMa.slice(4)]; u.uMb = [m.lam, 1 / m.eps, m.Z, 0, ...u.uMb.slice(4)];
        G.blend(null); G.target(this.probe);
        G.use(this.P.summary, Object.assign(u, { uFlat: 0, uUp: [0, 1, 0], uX: [1, 0, 0], uCen: [0, 0, 0], uLand: [0, 0, 0], uSeed: 4321 + Z, uDetH: SEM.DET_H, uStride: this.PW }));
        G.tri();
        out.push(await new Promise((res) => { rb.request(this.probe, (d) => { let e = 0; for (let i = 2; i < d[1].length; i += 4) e += d[1][i]; res([Z, e / (this.PW * this.PH)]); }); const t = () => { rb.poll(); if (rb.busy) setTimeout(t, 4); }; t(); }));
      }
      return out;
    }
    accumulateProbe(d, meta) {
      const n = this.PW * this.PH, B = 8000;
      if (!this.hist) this.hist = { half: Math.max(meta.R * 2.6, meta.sigma * 8), se: new Float64Array(B), bse: new Float64Array(B), dep: new Float64Array(400), n: 0, s1: 0, s2: 0, b1: 0, b2: 0, w1: 0, w2: 0, eta: 0, R: meta.R };
      const h = this.hist, k = B / (2 * h.half), [a, b] = d;
      const put = (arr, x, w) => { const i = Math.floor((x + h.half) * k); arr[i < 0 ? 0 : i >= B ? B - 1 : i] += w; };
      for (let i = 0; i < n; i++) {
        const j = i * 4, x = a[j], w1 = a[j + 2], w2 = a[j + 3], bs = b[j], md = b[j + 1], esc = b[j + 2];
        const x0 = meta.sigma * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
        const se = w1 + w2;
        put(h.se, x0, w1); if (esc) put(h.se, x, w2);
        if (bs > 0) { put(h.bse, x, bs); h.dep[Math.min(399, Math.floor((md / (h.R * 1.2)) * 400))] += bs; }
        h.s1 += se; h.s2 += se * se; h.b1 += bs; h.b2 += bs * bs; h.w1 += w1; h.w2 += w2; h.eta += esc;
      }
      h.n += n; this.probeBatches++;
      const quant = (arr, q) => { let t = 0; for (const v of arr) t += v; if (!t) return NaN; let c = 0, g = q * t; for (let i = 0; i < arr.length; i++) { if (c + arr[i] >= g) return i + (arr[i] ? (g - c) / arr[i] : 0); c += arr[i]; } return arr.length; };
      const width = (arr, lo, hi) => ((quant(arr, hi) - quant(arr, lo)) / k) * 1000;
      const m = h.s1 / h.n, m2 = h.s2 / h.n, b1 = h.b1 / h.n, b2 = h.b2 / h.n, N = this.dose;
      this.stats = {
        R: h.R, eta: h.eta / h.n, delta: m, se2ratio: h.w2 / Math.max(1e-9, h.w1),
        resSE: width(h.se, 0.25, 0.75), resBSE: width(h.bse, 0.25, 0.75),
        rangeSE: width(h.se, 0.05, 0.95), rangeBSE: width(h.bse, 0.05, 0.95),
        depBSE: (quant(h.dep, 0.5) / 400) * h.R * 1.2,
        snrSE: (Math.sqrt(N) * m) / Math.sqrt(m2 + m), snrBSE: b1 ? (Math.sqrt(N) * b1) / Math.sqrt(b2) : 0,
        n: h.n, hist: h,
      };
      this.statsVersion = (this.statsVersion || 0) + 1;
    }
  }

  SEM.TOP = TOP;
  SEM.Engine = Engine;
})();
