/* 三维样品室：几何、相机、渲染流程。 */
(function () {
  const SEM = window.SEM, { V, M, FULL_VS } = SEM, S = SEM.sample;
  const RAD = Math.PI / 180;

  /* ---------- 几何 ---------- */
  class Builder {
    constructor() { this.v = []; }
    vert(p, n, m) { this.v.push(...p, ...n, ...m); }
    quad(a, b, c, d, n, ma, mb, mc, md) {
      const N = Array.isArray(n[0]) ? n : [n, n, n, n];
      this.vert(a, N[0], ma); this.vert(b, N[1], mb); this.vert(c, N[2], mc);
      this.vert(a, N[0], ma); this.vert(c, N[2], mc); this.vert(d, N[3], md);
    }
    /* 闭合截面 [r,y] 绕 y 轴旋转；a0..a1 为角度范围（度），缺口处补剖面 */
    lathe(poly, mat, { a0 = 0, a1 = 360, seg = 96, cap = 5, xf = null } = {}) {
      const T = xf || ((p) => p), TN = xf ? xf.n : (n) => n;
      const n = poly.length, full = a1 - a0 >= 359.9;
      let s = 0;
      for (let i = 0; i < n; i++) {
        const [r0, y0] = poly[i], [r1, y1] = poly[(i + 1) % n], L = Math.hypot(r1 - r0, y1 - y0);
        if (L < 1e-6 || (r0 < 1e-4 && r1 < 1e-4)) continue;
        const nr = (y1 - y0) / L, ny = -(r1 - r0) / L;
        for (let k = 0; k < seg; k++) {
          const u = (a0 + ((a1 - a0) * k) / seg) * RAD, w = (a0 + ((a1 - a0) * (k + 1)) / seg) * RAD;
          const cu = Math.cos(u), su = Math.sin(u), cw = Math.cos(w), sw = Math.sin(w), R = Math.max(r0, r1);
          const N0 = TN([nr * cu, ny, nr * su]), N1 = TN([nr * cw, ny, nr * sw]);
          this.quad(T([r0 * cu, y0, r0 * su]), T([r0 * cw, y0, r0 * sw]), T([r1 * cw, y1, r1 * sw]), T([r1 * cu, y1, r1 * su]),
            [N0, N1, N1, N0], [mat, u * R, s], [mat, w * R, s], [mat, w * R, s + L], [mat, u * R, s + L]);
        }
        s += L;
      }
      if (!full) for (const a of [a0, a1]) {
        const c = Math.cos(a * RAD), z = Math.sin(a * RAD), N = TN([-z, 0, c]);
        for (const t of triangulate(poly)) for (const i of t) this.vert(T([poly[i][0] * c, poly[i][1], poly[i][0] * z]), N, [cap, 0, 0]);
      }
      return this;
    }
    /* XY 平面内的扇环板 */
    sector(r0, r1, z0, z1, a0, a1, matFace, matEdge, seg = 80) {
      const P = (r, a, z) => [r * Math.sin(a), -r * Math.cos(a), z];
      for (let k = 0; k < seg; k++) {
        const u = (a0 + ((a1 - a0) * k) / seg) * RAD, w = (a0 + ((a1 - a0) * (k + 1)) / seg) * RAD, f = [matFace, 0, r1], e = [matEdge, 0, 0];
        this.quad(P(r0, u, z1), P(r0, w, z1), P(r1, w, z1), P(r1, u, z1), [0, 0, 1], f, f, f, f);
        this.quad(P(r0, u, z0), P(r0, w, z0), P(r1, w, z0), P(r1, u, z0), [0, 0, -1], e, e, e, e);
        this.quad(P(r1, u, z0), P(r1, w, z0), P(r1, w, z1), P(r1, u, z1), [Math.sin(u), -Math.cos(u), 0], e, e, e, e);
        this.quad(P(r0, u, z0), P(r0, w, z0), P(r0, w, z1), P(r0, u, z1), [-Math.sin(u), Math.cos(u), 0], e, e, e, e);
      }
      for (const a of [a0, a1]) { const u = a * RAD, e = [matEdge, 0, 0]; this.quad(P(r0, u, z0), P(r1, u, z0), P(r1, u, z1), P(r0, u, z1), [Math.cos(u), Math.sin(u), 0], e, e, e, e); }
    }
    box(c, h, mat) {
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
        const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, w = (ax + 2) % 3;
        const P = (a, b) => { const p = [...c]; p[ax] += s * h[ax]; p[u] += a * h[u]; p[w] += b * h[w]; return p; }, m = [mat, 0, 0];
        this.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), n, m, m, m, m);
      }
    }
    build(G) { return G.mesh(new Float32Array(this.v), [3, 3, 3]); }
  }
  function triangulate(poly) { // 耳切法
    const idx = poly.map((_, i) => i), out = [];
    const area = (a, b, c) => (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[c][0] - poly[a][0]) * (poly[b][1] - poly[a][1]);
    let sum = 0; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; sum += poly[i][0] * poly[j][1] - poly[j][0] * poly[i][1]; }
    if (sum < 0) idx.reverse();
    let guard = 0;
    while (idx.length > 3 && guard++ < 500) {
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (area(a, b, c) <= 0) continue;
        if (idx.some((p) => p !== a && p !== b && p !== c && area(a, b, p) >= 0 && area(b, c, p) >= 0 && area(c, a, p) >= 0)) continue;
        out.push([a, b, c]); idx.splice(i, 1); break;
      }
    }
    if (idx.length === 3) out.push(idx.slice());
    return out;
  }
  function frameTo(origin, axis) { // 局部 +y → axis
    const y = V.norm(axis), x = V.norm(V.cross(y, [0, 0, 1])), z = V.cross(x, y);
    const rot = (p) => [x[0] * p[0] + y[0] * p[1] + z[0] * p[2], x[1] * p[0] + y[1] * p[1] + z[1] * p[2], x[2] * p[0] + y[2] * p[1] + z[2] * p[2]];
    const f = (p) => V.add(origin, rot(p)); f.n = rot; return f;
  }

  /* ---------- 相机 ---------- */
  class Camera {
    constructor() {
      this.goal = { az: -0.30, el: 0.235, dist: 45, tx: 1.6, ty: 4.6, tz: 0 };
      this.cur = Object.assign({}, this.goal, { dist: 78, ty: 16, el: 0.12, az: -0.75 });
      this.fov = 32 * RAD; this.follow = 0; this.pan = this.panGoal = 0; // pan：画面整体右移，占半幅宽的比例，为讲解卡让位
    }
    update(dt, rate = 3.2) {
      const k = 1 - Math.exp(-dt * rate);
      for (const i in this.goal) this.cur[i] += (this.goal[i] - this.cur[i]) * k;
      this.pan += (this.panGoal - this.pan) * k;
    }
    matrices(aspect) {
      const c = this.cur, ce = Math.cos(c.el), th = Math.tan(this.fov / 2), near = 0.4, far = 300, s = -this.pan * c.dist * th * aspect;
      const at = [c.tx + s * Math.cos(c.az), c.ty, c.tz - s * Math.sin(c.az)];
      const eye = [at[0] + c.dist * ce * Math.sin(c.az), at[1] + c.dist * Math.sin(c.el), at[2] + c.dist * ce * Math.cos(c.az)];
      const f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f);
      const vp = M.mul(M.perspective(this.fov, aspect, near, far), M.lookAt(eye, at, [0, 1, 0]));
      return { eye, f, r, u, tan: [th * aspect, th], vp, near, far, aspect };
    }
  }

  /* ---------- 渲染器 ---------- */
  class Scene {
    constructor(G, engine) {
      this.G = G; this.E = engine; this.cam = new Camera();
      this.view = { cut: true, ghost: true, proj: 0, labels: true };
      this.scale = 1; this.exposure = 1.15; this.sig = { se: 0, bse: 0 }; this.levels = [0, 0.3, 0, 0.3];
      this.cutZ = 0; this.fanAlpha = 0;
      const P = (n, v, f) => G.program(n, v, f);
      this.P = {
        bg: P('bg', FULL_VS, SEM.FS_BG), mesh: P('mesh', SEM.VS_MESH, SEM.FS_MESH), sample: P('sample', FULL_VS, SEM.FS_SAMPLE),
        ghost: P('ghost', FULL_VS, SEM.FS_GHOST), traj: P('trajlines', SEM.VS_TRAJ, SEM.FS_LINE), arc: P('arcs', SEM.VS_ARC, SEM.FS_LINE),
        pts: P('points', SEM.VS_PTS, SEM.FS_PTS), seg: P('segments', SEM.VS_SEG, SEM.FS_SEG), fan: P('fan', SEM.VS_FAN, SEM.FS_FAN),
        det: P('detector', SEM.VS_MESH, SEM.FS_DET), down: P('down', FULL_VS, SEM.FS_DOWN), up: P('up', FULL_VS, SEM.FS_UP),
        tone: P('tone', FULL_VS, SEM.FS_TONE), fxaa: P('fxaa', FULL_VS, SEM.FS_FXAA), mon: P('monitor', FULL_VS, SEM.FS_MON),
      };
      this.buildMeshes(); this.buildSegments();
    }

    buildMeshes() {
      const G = this.G, st = new Builder(), W = { a0: 137, a1: 403, seg: 110 };
      // 物镜极靴（前方剖开）、励磁线圈、扫描线圈
      st.lathe([[1.2, 17.4], [2.6, 17.4], [3.05, 17.62], [12.5, 26.5], [13.2, 28], [13.2, 62], [11.8, 62], [11.8, 28.7], [2.3, 19.7], [1.2, 19.7]], 0, W);
      st.lathe([[1.2, 21.4], [1.9, 21.4], [1.9, 62], [1.2, 62]], 0, W);
      st.lathe([[3.4, 31], [11.1, 31], [11.1, 46], [3.4, 46]], 2, W);
      st.lathe([[3.1, 30.4], [11.4, 30.4], [11.4, 31], [3.1, 31]], 3, W);
      for (const y of [23.0, 26.2]) { st.lathe([[2.25, y], [3.7, y], [3.7, y + 1.9], [2.25, y + 1.9]], 2, W); st.lathe([[2.1, y - 0.22], [3.95, y - 0.22], [3.95, y], [2.1, y]], 3, W); }
      // 探测器支臂
      st.box([-23, 13.31, -3], [11.2, 0.16, 0.7], 1); st.box([-12.6, 13.31, -3], [0.7, 0.3, 1.1], 0);
      // E–T 探测器
      const ax = V.norm([0.92, 0.27, -0.29]); this.etdAxis = ax; const xf = frameTo(SEM.ETD_POS, ax);
      st.lathe([[2.0, 0.1], [2.03, 0.1], [2.03, 2.7], [2.0, 2.7]], 7, { seg: 64, xf });
      for (let k = 0; k < 48; k++) { const a = (k / 48) * 2 * Math.PI, b = ((k + 1) / 48) * 2 * Math.PI, n = xf.n([0, -1, 0]); for (const [r, t] of [[0, a], [2, a], [2, b]]) st.vert(xf([r * Math.cos(t), 0.12, r * Math.sin(t)]), n, [7, r * Math.cos(t) + 10, r * Math.sin(t) + 10]); }
      st.lathe([[1.98, -0.05], [2.22, -0.05], [2.22, 0.3], [1.98, 0.3]], 0, { seg: 64, xf });
      st.lathe([[0, 2.9], [1.6, 2.9], [1.6, 3.3], [0, 3.3]], 6, { seg: 48, xf });
      st.lathe([[1.7, 2.6], [2.35, 2.6], [2.35, 6], [2.1, 6.3], [2.1, 9], [2.6, 9.2], [2.6, 10.2], [2.1, 10.4], [2.1, 40], [1.7, 40]], 1, { seg: 64, xf });
      st.lathe([[2.36, 3.1], [2.42, 3.1], [2.42, 3.5], [2.36, 3.5]], 4, { seg: 64, xf });
      // 固定支柱与指针
      st.lathe([[0, -40], [5.2, -40], [5.2, -18.9], [4.4, -18.2], [0, -18.2]], 1, { seg: 64 });
      st.box([0, -17.9, 5.2], [0.13, 0.75, 0.5], 4);
      this.mStatic = st.build(G);
      // 随倾角转动的样品座与测角弧
      const tl = new Builder();
      tl.lathe([[0, -6.42], [11.35, -6.42], [11.7, -6.72], [11.7, -7.5], [11.35, -7.62], [11.35, -7.9], [11.7, -8.02], [11.7, -8.7], [11.3, -9.0], [0, -9.0]], 8, { seg: 128 });
      tl.lathe([[0, -9.0], [6, -9.0], [6, -13.6], [0, -13.6]], 1, { seg: 64 });
      tl.sector(14.4, 17.0, 3.2, 5.0, -64, 64, 9, 1);
      tl.box([0, -13.9, 4.1], [3.2, 0.7, 0.8], 1);
      this.mTilt = tl.build(G);
      const d = new Builder(), R = SEM.DET_R, y = SEM.DET_H;
      d.lathe([[R[0], y], [R[1], y], [R[1], y + 0.24], [R[0], y + 0.24]], 5, { seg: 128 });
      this.mDet = d.build(G);
    }

    /* 动态线段缓冲：A(3) B(3) 宽(2) 颜色(4) 样式(1) */
    buildSegments() {
      const G = this.G, gl = G.gl; this.segMax = 512; this.segData = new Float32Array(this.segMax * 13); this.segN = 0;
      this.segVao = gl.createVertexArray(); this.segBuf = gl.createBuffer();
      gl.bindVertexArray(this.segVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.segBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.segData.byteLength, gl.DYNAMIC_DRAW);
      [[3, 0], [3, 3], [2, 6], [4, 8], [1, 12]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, o * 4); gl.vertexAttribDivisor(i, 1); });
      gl.bindVertexArray(G.vao);
    }
    seg(a, b, w0, w1, c, alpha, style = 0) {
      if (this.segN >= this.segMax) return;
      this.segData.set([...a, ...b, w0, w1, ...c, alpha, style], this.segN++ * 13);
    }

    resize(w, h) {
      w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h));
      if (this.w === w && this.h === h) return;
      const G = this.G; this.w = w; this.h = h;
      for (const f of ['main', 'fx', 'ldr']) if (this[f]) { if (f !== 'fx') G.disposeFbo(this[f]); else G.gl.deleteFramebuffer(this.fx.fb); }
      (this.mips || []).forEach((m) => G.disposeFbo(m));
      const hdr = G.texture(w, h, 'RGBA16F', { filter: 'linear' }), lin = G.texture(w, h, 'R32F');
      this.main = G.fbo([hdr, lin], { depth: true }); this.fx = G.fbo([hdr]);
      this.ldr = G.fbo(G.texture(w, h, 'RGBA8', { filter: 'linear' }));
      this.mips = []; let mw = w, mh = h;
      for (let i = 0; i < 6; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(G.fbo(G.texture(mw, mh, 'RGBA16F', { filter: 'linear' }))); }
    }

    render(dt, time, rect, dpr) {
      const G = this.G, gl = G.gl, E = this.E, P = this.P, F = E.F, p = E.params;
      this.resize(rect.w * dpr * this.scale, rect.h * dpr * this.scale);
      this.cam.update(dt, this.cam.rate || 3.2);
      const C = (this.C = this.cam.matrices(rect.w / rect.h)), px = Math.max(1, dpr * this.scale) * (this.h / (rect.h * dpr * this.scale));
      const cu = { uCam: C.eye, uCR: C.r, uCU: C.u, uCF: C.f, uTan: C.tan, uRes: [this.w, this.h], uZ: [C.near, C.far], uVP: C.vp, uTime: time };
      const w2s = [F.c, F.s, 0, -F.s, F.c, 0, 0, 0, 1], s2w = [F.c, -F.s, 0, F.s, F.c, 0, 0, 0, 1], ctr = [p.cx, 0, p.cz];
      const land = E.land, landW = (this.landW = E.toWorld(land));
      const glow = V.add(landW, [0, 0.25, 0]);
      const k = 1 - Math.exp(-dt * 9);
      this.sig.se += (E.local.se - this.sig.se) * k; this.sig.bse += (E.local.bse - this.sig.bse) * k;
      const seS = Math.min(1.4, this.sig.se * 3.2), bseS = Math.min(1.4, this.sig.bse * 4);
      // 剖切面：跟随光束所在的入射面
      const goalZ = this.view.cut ? Math.max(-S.block.z + 0.3, Math.min(S.block.z, land[2])) : S.block.z;
      const jump = Math.abs(goalZ - this.cutZ);
      this.cutZ += (goalZ - this.cutZ) * (1 - Math.exp(-dt * (jump > 1 ? 7 : 30)));
      if (!this.view.cut && this.cutZ > S.block.z - 0.03) this.cutZ = S.block.z;
      const atCut = this.view.cut && Math.abs(this.cutZ - land[2]) < 0.25;

      G.blend(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      G.target(this.main); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const tiltM = new Float32Array([F.c, -F.s, 0, 0, F.s, F.c, 0, 0, 0, 0, 1, 0, -p.cx * F.c, p.cx * F.s, -p.cz, 1]);
      G.use(P.mesh, Object.assign({ uModel: I, uSeSig: seS, uGlow: glow }, cu)); G.drawMesh(this.mStatic);
      G.set(P.mesh, 'uModel', tiltM); G.drawMesh(this.mTilt);
      const els = [0, 1, 2].map((i) => E.element(i));
      this.colS = this.colS || els.map((e) => [...e.color]);
      els.forEach((e, i) => e.color.forEach((c, j) => (this.colS[i][j] += (c - this.colS[i][j]) * k)));
      const R = SEM.rangeKO(E.element(E.landMat), p.kv);
      const smp = Object.assign({
        uVol: E.vol, uAO: E.ao, uFlat: -1, uW2S: w2s, uS2W: s2w, uC: ctr, uCut: this.cutZ, uCol: this.colS.flat(), uRough: els.map((e) => e.rough),
        uLand: land, uX: F.x, uUp: F.up, uFov: [p.fov, (p.fov * E.H) / E.W], uHeat: E.heat.tex[0], uHeatHalf: E.heatScale, uHeatGain: atCut ? 0.016 : 0,
        uImg: E.img.tex[0], uLv: this.levels, uProj: this.view.proj, uChan: p.mode === 'BSE' ? 1 : 0, uBeamUV: E.landUV, uGhost: 0, uSel: this.selFlash > 0 ? p.region : -1, uFrameOn: 0.9, uScanOn: 1,
      }, cu);
      this.selFlash = Math.max(0, (this.selFlash || 0) - dt);
      G.use(P.sample, smp); G.tri();
      G.use(P.bg, cu); G.tri();
      gl.disable(gl.DEPTH_TEST);

      /* 透明与发光元素：手动读取线性深度 */
      G.target(this.fx);
      const lin = this.main.tex[1], fx = { uDepth: lin, uXray: 0.15, uPx: px };
      if (this.view.ghost && this.view.cut && this.cam.cur.dist > 17.2) { G.blend('add'); G.use(P.ghost, Object.assign(smp, { uGhost: 0.42 * Math.min(1, Math.max(0, (this.cam.cur.dist - 17) / 14)) })); G.tri(); }
      G.blend('over');
      G.use(P.det, Object.assign({ uModel: I, uBseSig: bseS }, cu, fx, { uXray: 0 })); G.drawMesh(this.mDet);
      G.blend('add');
      this.buildDynamic(dt, time, landW, R);
      const ts = { uT0: E.traj.tex[0], uT1: E.traj.tex[1], uNS: E.NS, uS2W: s2w, uC: ctr, uScale: E.heatScale };
      G.use(P.traj, Object.assign({ uShow: 1 }, ts, cu, fx, { uXray: 0.10 })); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, (E.NS - 1) * E.NT);
      const ss = { uS0: E.sum.tex[0], uS1: E.sum.tex[1], uS2: E.sum.tex[2], uNT: E.NT, uGain: 3.2 };
      G.use(P.arc, Object.assign({ uSeg: 36, uEtdP: V.add(SEM.ETD_POS, V.mul(this.etdAxis, 0.6)), uEtdA: this.etdAxis }, ss, ts, cu, fx, { uXray: 0.05 }));
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 36 * 2 * E.NT);
      G.use(P.pts, Object.assign({}, ss, ts, cu, fx, { uXray: 0.12 })); gl.drawArrays(gl.POINTS, 0, 3 * E.NT);
      G.blend(null);

      /* 泛光与色调映射 */
      let src = this.main.tex[0];
      this.mips.forEach((m, i) => { G.target(m); G.use(P.down, { uSrc: src, uPxl: [1 / src.w, 1 / src.h], uFirst: i === 0 ? 1 : 0 }); G.tri(); src = m.tex[0]; });
      G.blend('add');
      for (let i = this.mips.length - 1; i > 0; i--) { G.target(this.mips[i - 1]); const t = this.mips[i].tex[0]; G.use(P.up, { uSrc: t, uPxl: [1 / t.w, 1 / t.h], uK: 0.72 }); G.tri(); }
      G.blend(null);
      G.target(this.ldr); G.use(P.tone, { uSrc: this.main.tex[0], uBloom: this.mips[0].tex[0], uRes: [this.w, this.h], uTime: time, uExp: this.exposure }); G.tri();
    }

    /* 光束、扫描扇面、倾角标记 */
    buildDynamic(dt, time, L, R) {
      const G = this.G, gl = G.gl, E = this.E, P = this.P, p = E.params, C = this.C; this.segN = 0;
      const top = [0, 62, 0], pv = SEM.PIVOT, ice = [0.55, 0.64, 1.25];
      const spotW = Math.min(9, (p.spot / 1000) * 0.5 * this.pxPerUnit(L));
      const sc1 = [0, 27.2, 0], sc2 = [-L[0] * 0.16, 23.9, -L[2] * 0.16]; // 双偏转线圈（示意）
      const I = Math.min(1.5, 0.75 + 0.16 * Math.log10(1 + E.current));
      this.seg(top, sc1, 1.6, 1.4, ice, 0.9 * I, 2); this.seg(sc1, sc2, 1.4, 1.3, ice, 0.9 * I, 2); this.seg(sc2, pv, 1.3, 1.5, ice, 0.9 * I, 2);
      this.seg(pv, L, 2.2, Math.max(0.9, spotW), ice, 1.15 * I, 2);
      this.seg(pv, L, 6.5, Math.max(3, spotW * 1.6), ice, 0.10 * I, 2);
      this.seg(V.add(L, [0, 0.001, 0]), V.add(L, [0.001, 0, 0]), Math.max(2.6, spotW), Math.max(2.6, spotW), [1.0, 1.1, 1.7], 0.9);
      // 倾角：样品法线、光轴与弧
      if (Math.abs(p.tilt) > 0.5) {
        const a = p.tilt * RAD, len = Math.max(2.4, Math.min(5, this.cam.cur.dist * 0.11)), nrm = [Math.sin(a), Math.cos(a), 0];
        this.seg(L, V.add(L, V.mul(nrm, len)), 0.7, 0.7, [0.95, 0.96, 0.9], 0.75, 1);
        const n = 20; for (let i = 0; i < n; i++) { const u = (a * i) / n, w = (a * (i + 1)) / n, r = len * 0.72; this.seg(V.add(L, [Math.sin(u) * r, Math.cos(u) * r, 0]), V.add(L, [Math.sin(w) * r, Math.cos(w) * r, 0]), 0.7, 0.7, [0.95, 0.96, 0.9], 0.7); }
        this.arcLabel = V.add(L, [Math.sin(a / 2) * len * 0.9, Math.cos(a / 2) * len * 0.9, 0]);
      } else this.arcLabel = null;
      // 信号来源范围标尺（光束停驻且镜头足够近时）
      const rg = E.range, u = this.cam.cur.dist * 0.012; this.rangeLab = null;
      if (rg && !E.scanning && this.cam.cur.dist < 34 && this.view.labels) {
        const br = (x0, x1, h, c) => { const a = [L[0] + x0, L[1] + h, L[2]], b = [L[0] + x1, L[1] + h, L[2]]; this.seg(a, b, 0.9, 0.9, c, 0.9); for (const q of [a, b]) this.seg([q[0], q[1] - u * 0.8, q[2]], [q[0], q[1] + u * 0.8, q[2]], 0.9, 0.9, c, 0.9); return b; };
        const se = br(rg.se[0], rg.se[1], u * 2.2, [0.12, 1, 0.72]), bs = br(rg.bse[0], rg.bse[1], u * 5.2, [1.2, 0.58, 0.12]);
        const x = Math.min(rg.bse[0], rg.se[0]) - u * 2.5, d0 = [L[0] + x, L[1], L[2]], d1 = [L[0] + x, L[1] - rg.dep, L[2]];
        this.seg(d0, d1, 0.9, 0.9, [1.2, 0.58, 0.12], 0.9); this.seg(V.add(d1, [-u * 0.8, 0, 0]), V.add(d1, [u * 0.8, 0, 0]), 0.9, 0.9, [1.2, 0.58, 0.12], 0.9);
        this.rangeLab = { se, bse: bs, dep: d1 };
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.segBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.segData, 0, this.segN * 13);
      const common = { uVP: C.vp, uRes: [this.w, this.h], uDepth: this.main.tex[1], uTime: time };
      // 扫描扇面
      const h = E.head, on = E.scanning ? 1 : 0; this.fanAlpha += (on - this.fanAlpha) * (1 - Math.exp(-dt * 6));
      if (this.fanAlpha > 0.01 && E.beamPx) {
        const fh = (p.fov * E.H) / E.W, z = (h.row / E.H - 0.5) * fh, fast = E.activeMode === 'fast';
        const x0 = -p.fov / 2, x1 = fast ? p.fov / 2 : ((E.beamPx[0] + 0.5) / E.W - 0.5) * p.fov;
        G.use(P.fan, Object.assign({ uP: pv, uA: [x0, L[1], z], uB: [x1, L[1], z], uCol: V.mul([0.36, 0.44, 0.95], (fast ? 0.16 : 0.22) * this.fanAlpha), uTrail: fast ? 0 : 1, uXray: 0.0 }, common));
        G.tri();
      }
      G.use(P.seg, Object.assign({ uPx: Math.max(1, this.h / 700), uXray: 0.06, uDash: 46 / this.cam.cur.dist }, common));
      gl.bindVertexArray(this.segVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.segN); gl.bindVertexArray(G.vao);
      void R;
    }
    pxPerUnit(q) { const w = M.apply(this.C.vp, q)[3]; return (this.h / 2) / (this.C.tan[1] * Math.max(0.5, w)) / Math.max(1, this.h / 700); }

    /* 输出到屏幕：样品室窗口 + 监视器窗口 */
    present(rect, mon, dpr, time, canvasH) {
      const G = this.G, gl = G.gl, E = this.E, p = E.params, P = this.P;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      const put = (r) => { const x = Math.round(r.x * dpr), y = Math.round(canvasH - (r.y + r.h) * dpr), w = Math.round(r.w * dpr), h = Math.round(r.h * dpr); gl.viewport(x, y, w, h); gl.scissor(x, y, w, h); return { uOrg: [x, y], uSize: [w, h] }; };
      G.use(P.fxaa, Object.assign({ uSrc: this.ldr.tex[0], uPxl: [1 / this.w, 1 / this.h] }, put(rect))); G.tri();
      const h = E.head, spot = p.scan === 'spot', bp = E.beamPx || [0, 0];
      const uHead = spot ? [E.landUV[0], E.landUV[1], 0, 0] : [bp[0] / E.W, h.row, 0, E.activeMode === 'fast' ? 3 : h.bh || 1];
      G.use(P.mon, Object.assign({ uImg: E.img.tex[0], uLv: this.levels, uMode: { SE: 0, BSE: 1, SPLIT: 2 }[p.mode], uSplit: this.split ?? 0.5, uHead, uSpot: spot ? 1 : 0, uTime: time, uDims: [E.W, E.H] }, put(mon))); G.tri();
      gl.disable(gl.SCISSOR_TEST);
    }

    project(q, rect) { const v = M.apply(this.C.vp, q); return { x: (v[0] * 0.5 + 0.5) * rect.w, y: (0.5 - v[1] * 0.5) * rect.h, w: v[3] }; }
  }

  Object.assign(SEM, { Scene, Camera });
})();
