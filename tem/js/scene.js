/* 三维场景：剖开的镜筒与光路、放大的试样、倒易空间。
 * 实验室坐标 (x, y, z) 画到场景时取 (x, -z, -y)：电子自上而下，图像的上方朝向远处。 */
(function () {
  const SEM = window.SEM, TEM = window.TEM, T = TEM, X = TEM.X, { V, M, FULL_VS } = SEM, RAD = Math.PI / 180;
  const A3 = (p) => [p[0], -p[2], -p[1]], ICE = [0.42, 0.62, 1.25], AMB = [1.25, 0.60, 0.15], BCOL = [[0.18, 1.0, 0.62], [1.2, 0.36, 0.46], [0.62, 0.55, 1.3]];
  /* 光路中各平面的高度；像距由薄透镜公式算出：物镜 u = 3、f = 2.5，像平面在其下 15 */
  const Y = (TEM.Y = { gun: 40, c1: 33, c2: 26, sam: 12, obj: 9, bfp: 6.5, sa: -6, inter: -12, im2: -17, proj: -19.5, scr: -33 });
  const F = { o: 2.5, p: 1 / (1 / (Y.im2 - Y.proj) + 1 / (Y.proj - Y.scr)), iImg: 1 / (1 / (Y.sa - Y.inter) + 1 / (Y.inter - Y.im2)), iDp: 1 / (1 / (Y.bfp - Y.inter) + 1 / (Y.inter - Y.im2)) }, OB = 0.35, KS = 0.1; // 物方视场半宽；每 nm⁻¹ 对应的光线斜率（夸大）
  F.sc = F.o * KS; // 背焦面上每 nm⁻¹ 对应的距离

  const sgn = (v, n) => { const s = v.toFixed(n); return +s === 0 ? s.replace('-', '') : s.replace('-', '−'); };

  /* ---------- 几何 ---------- */
  function triangulate(poly) { const idx = poly.map((_, i) => i), out = [], area = (a, b, c) => (poly[b][0] - poly[a][0]) * (poly[c][1] - poly[a][1]) - (poly[c][0] - poly[a][0]) * (poly[b][1] - poly[a][1]); let s = 0; for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; s += poly[i][0] * poly[j][1] - poly[j][0] * poly[i][1]; } if (s < 0) idx.reverse(); let g = 0; while (idx.length > 3 && g++ < 300) for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (area(a, b, c) <= 0 || idx.some((p) => p !== a && p !== b && p !== c && area(a, b, p) >= 0 && area(b, c, p) >= 0 && area(c, a, p) >= 0)) continue; out.push([a, b, c]); idx.splice(i, 1); break; } out.push(idx.slice(0, 3)); return out; }
  class Builder {
    constructor() { this.v = []; }
    quad(P, N, mt) { const n = Array.isArray(N[0]) ? N : [N, N, N, N]; for (const i of [0, 1, 2, 0, 2, 3]) this.v.push(...P[i], ...n[i], ...mt[i]); }
    /* 闭合截面 [r, y] 绕轴旋转，剖开处补截面；axis = 'x' 时绕水平轴 */
    lathe(poly, mat, { a0 = 0, a1 = 360, seg = 88, cap = 5, axis = 'y', o = [0, 0, 0] } = {}) {
      const tr = axis === 'x' ? (p) => [p[1], p[0], p[2]] : (p) => p, P = (p) => V.add(o, tr(p)); let s = 0;
      poly.forEach(([r0, y0], i) => {
        const [r1, y1] = poly[(i + 1) % poly.length], L = Math.hypot(r1 - r0, y1 - y0); if (L < 1e-6 || (r0 < 1e-4 && r1 < 1e-4)) return; const nr = (y1 - y0) / L, ny = -(r1 - r0) / L, R = Math.max(r0, r1);
        for (let k = 0; k < seg; k++) { const u = (a0 + ((a1 - a0) * k) / seg) * RAD, w = (a0 + ((a1 - a0) * (k + 1)) / seg) * RAD, cu = Math.cos(u), su = Math.sin(u), cw = Math.cos(w), sw = Math.sin(w), n0 = tr([nr * cu, ny, nr * su]), n1 = tr([nr * cw, ny, nr * sw]); this.quad([P([r0 * cu, y0, r0 * su]), P([r0 * cw, y0, r0 * sw]), P([r1 * cw, y1, r1 * sw]), P([r1 * cu, y1, r1 * su])], [n0, n1, n1, n0], [[mat, u * R, s], [mat, w * R, s], [mat, w * R, s + L], [mat, u * R, s + L]]); } s += L;
      });
      if (a1 - a0 < 359.9) for (const a of [a0, a1]) { const c = Math.cos(a * RAD), z = Math.sin(a * RAD), n = tr([-z, 0, c]); for (const t of triangulate(poly)) for (const i of t) this.v.push(...P([poly[i][0] * c, poly[i][1], poly[i][0] * z]), ...n, cap, 0, 0); }
      return this;
    }
    box(c, h, mat) { for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const n = [0, 0, 0]; n[ax] = s; const u = (ax + 1) % 3, w = (ax + 2) % 3, P = (a, b) => { const p = [...c]; p[ax] += s * h[ax]; p[u] += a * h[u]; p[w] += b * h[w]; return p; }, m = [mat, 0, 0]; this.quad([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n, [m, m, m, m]); } return this; }
    build(G) { return G.mesh(new Float32Array(this.v), [3, 3, 3]); }
  }

  class Camera {
    constructor() { this.goal = { az: -0.3, el: 0.12, dist: 140, tx: 0, ty: 3, tz: 0 }; this.cur = Object.assign({}, this.goal, { dist: 190, az: -0.8, ty: 8 }); this.fov = 32 * RAD; this.pan = this.panGoal = 0; }
    update(dt, rate = 3.2) { const k = 1 - Math.exp(-dt * rate); for (const i in this.goal) this.cur[i] += (this.goal[i] - this.cur[i]) * k; this.pan += (this.panGoal - this.pan) * k; }
    matrices(aspect) {
      const c = this.cur, ce = Math.cos(c.el), th = Math.tan(this.fov / 2), near = 0.5, far = 700, s = -this.pan * c.dist * th * aspect, at = [c.tx + s * Math.cos(c.az), c.ty, c.tz - s * Math.sin(c.az)], eye = [at[0] + c.dist * ce * Math.sin(c.az), at[1] + c.dist * Math.sin(c.el), at[2] + c.dist * ce * Math.cos(c.az)];
      const f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f); return { eye, f, r, u, tan: [th * aspect, th], vp: M.mul(M.perspective(this.fov, aspect, near, far), M.lookAt(eye, at, [0, 1, 0])), near, far };
    }
  }

  class Scene {
    constructor(G, engine) {
      this.G = G; this.E = engine; this.cam = new Camera(); this.view = { cut: true, rays: true, labels: true }; this.stage = 'column'; this.fade = 1; this.scale = 1; this.dp = 0; this.apX = 0; this.saX = 0;
      const P = (n, v, f) => G.program(n, v, f);
      this.P = { bg: P('bg', FULL_VS, X.FS_BG), mesh: P('mesh', SEM.VS_MESH, X.FS_MESH), quad: P('quad', X.VS_QUAD, X.FS_QUAD), film: P('film', X.VS_FILM, X.FS_FILM), ball: P('balls', X.VS_BALL, X.FS_BALL), seg: P('segments', SEM.VS_SEG, SEM.FS_SEG), down: P('down', FULL_VS, SEM.FS_DOWN), up: P('up', FULL_VS, SEM.FS_UP), tone: P('tone', FULL_VS, SEM.FS_TONE), fxaa: P('fxaa', FULL_VS, SEM.FS_FXAA), mon: P('monitor', FULL_VS, TEM.W.FS_MONITOR) };
      this.buildMeshes(); this.buildBuffers();
    }

    buildMeshes() {
      const G = this.G, W = { a0: 137, a1: 403, seg: 96 }, st = new Builder();
      const lens = (b, y, h, r) => { // 磁透镜：带极靴缝隙的铁壳与励磁线圈
        b.lathe([[r, y + 0.45], [r + 1, y + 0.75], [r + 1, y + h - 0.9], [11, y + h - 0.9], [11, y], [12, y], [12, y + h], [r, y + h]], 0, W).lathe([[r, y - 0.45], [r, y - h], [12, y - h], [12, y], [11, y], [11, y - h + 0.9], [r + 1, y - h + 0.9], [r + 1, y - 0.75]], 0, W);
        b.lathe([[r + 1.5, y - h + 1.4], [10.5, y - h + 1.4], [10.5, y + h - 1.4], [r + 1.5, y + h - 1.4]], 2, W);
      };
      lens(st, Y.c1, 2.6, 2.6); lens(st, Y.c2, 2.6, 2.6); lens(st, Y.inter, 2.7, 4.6); lens(st, Y.proj, 2.7, 4.6);
      // 物镜：试样浸在上下极靴之间
      st.lathe([[1.5, 14.4], [2.3, 14.4], [6.6, 18.4], [11, 18.4], [11, 14.6], [12, 14.6], [12, 20.2], [1.5, 20.2]], 0, W).lathe([[2.7, 9.7], [3.4, 9.7], [6.8, 7.9], [12, 7.9], [12, 9.4], [12.001, 7.0], [2.7, 7.4]], 0, W);
      st.lathe([[3.4, 5.4], [12, 5.4], [12, -2.6], [3.4, -2.6], [3.4, -1.7], [11, -1.7], [11, 4.5], [3.4, 4.5]], 0, W).lathe([[4.6, -1], [10.4, -1], [10.4, 3.8], [4.6, 3.8]], 2, W);
      // 外筒与法兰
      for (const [a, b] of [[20.2, 23.4], [28.6, 30.4], [-9.3, -2.6], [-16.8, -14.7]]) st.lathe([[12, a], [12.35, a], [12.35, b], [12, b]], 1, W); for (const y of [35.9, 23.1, 20.2, -2.9, -22.5]) st.lathe([[12, y], [13, y], [13, y + 0.7], [12, y + 0.7]], 0, W);
      // 电子枪：阴极、栅帽、阳极、绝缘瓷件
      st.lathe([[0, 40.3], [0.12, 40.6], [0.3, 41.6], [0.3, 43], [0, 43]], 4, { seg: 24 }).lathe([[0.55, 40.2], [3.2, 40.2], [3.2, 44], [2.8, 44], [2.8, 40.6], [0.55, 40.5]], 0, W).lathe([[2.4, 44], [3.6, 44], [3.6, 49], [2.4, 49]], 3, W).lathe([[0.6, 37.6], [6, 37.6], [6, 38.1], [1.2, 38.1], [0.9, 38.9], [0.6, 38.9]], 0, W).lathe([[9, 35.9], [10.4, 35.9], [10.4, 48], [7, 51], [6, 51], [9, 47.4]], 1, W);
      // 聚光镜光阑、观察室与荧光屏
      st.lathe([[0.75, 22.4], [8, 22.4], [8, 22.65], [0.75, 22.65]], 4, W).lathe([[12, -22.2], [14.4, -24.2], [14.4, -35.4], [0, -35.4], [0, -36.2], [15.2, -36.2], [15.2, -23.8], [12.6, -21.6]], 1, W).lathe([[0, -34], [9.6, -34], [9.6, -33.1], [0, -33.1]], 6, { seg: 96 }).lathe([[9.6, -34.1], [10.2, -34.1], [10.2, -32.8], [9.6, -32.8]], 0, { seg: 96 });
      this.mCol = st.build(G);
      // 试样杆：绕自身轴（x）倾转 α
      const h = new Builder(); h.lathe([[0, 3], [0.32, 3], [0.55, 5], [0.55, 14], [1.1, 14], [1.1, 30], [0, 30]], 1, { seg: 40, axis: 'x', o: [0, Y.sam, 0] }).lathe([[1.3, 13.2], [3.1, 13.2], [3.1, 18], [2.2, 18.8], [2.2, 23], [1.3, 23]], 0, { seg: 56, axis: 'x', o: [0, Y.sam, 0] }).box([2.55, Y.sam, 0], [0.75, 0.07, 0.5], 1);
      h.lathe([[1.5, Y.sam - 0.13], [2.0, Y.sam - 0.13], [2.0, Y.sam + 0.13], [1.5, Y.sam + 0.13]], 1, { seg: 64 }).lathe([[0, Y.sam - 0.02], [1.52, Y.sam - 0.02], [1.52, Y.sam + 0.02], [0, Y.sam + 0.02]], 8, { seg: 64 }); this.mHold = h.build(G);
      const pl = (y, o = {}) => { const b = new Builder(); b.box([3.2, y, 0], [5.6, 0.05, 1.5], 7).box([17, y, 0], [8.2, 0.22, 0.5], 1); return b.build(G); }; this.mAp = pl(Y.bfp); this.mSA = pl(Y.sa);
    }

    buildBuffers() {
      const G = this.G, gl = G.gl, mk = (max, lay) => { const st = lay.reduce((a, b) => a + b, 0), o = { vao: gl.createVertexArray(), buf: gl.createBuffer(), d: new Float32Array(max * st), n: 0, max, st }; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); gl.bufferData(gl.ARRAY_BUFFER, o.d.byteLength, gl.DYNAMIC_DRAW); let q = 0; lay.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, q * 4); gl.vertexAttribDivisor(i, 1); q += n; }); gl.bindVertexArray(G.vao); return o; };
      this.sg = mk(1600, [3, 3, 2, 4, 1]); this.bl = mk(12000, [4, 4]);
      this.white = G.texture(1, 1, 'RGBA8', { filter: 'linear' }); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.white.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      this.film = { vao: gl.createVertexArray(), buf: gl.createBuffer(), n: 0 }; gl.bindVertexArray(this.film.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.film.buf); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); } gl.bindVertexArray(G.vao);
    }
    seg(a, b, w0, w1, c, al, style = 0) { const s = this.sg; if (s.n < s.max) s.d.set([...a, ...b, w0, w1, ...c, al, style], s.n++ * 13); }
    dot3(p, w, c, al) { this.seg(p, V.add(p, [0.001, 0, 0]), w, w, c, al); }

    resize(w, h) {
      w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); if (this.w === w && this.h === h) return; const G = this.G; this.w = w; this.h = h;
      if (this.main) { G.disposeFbo(this.main); G.gl.deleteFramebuffer(this.fx.fb); G.disposeFbo(this.ldr); this.mips.forEach((m) => G.disposeFbo(m)); }
      const hdr = G.texture(w, h, 'RGBA16F', { filter: 'linear' }); this.main = G.fbo([hdr, G.texture(w, h, 'R32F')], { depth: true }); this.fx = G.fbo([hdr]); this.ldr = G.fbo(G.texture(w, h, 'RGBA8', { filter: 'linear' })); this.mips = []; let mw = w, mh = h; for (let i = 0; i < 6; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(G.fbo(G.texture(mw, mh, 'RGBA16F', { filter: 'linear' }))); }
    }

    /* 切换场景时先变暗再换内容 */
    setStage(s) { if (s !== this.stage) { this.next = s; } }

    render(dt, time, rect, dpr) {
      const G = this.G, gl = G.gl, E = this.E, P = this.P, p = E.params; this.resize(rect.w * dpr * this.scale, rect.h * dpr * this.scale);
      if (this.next) { this.fade -= dt * 5; if (this.fade <= 0) { this.fade = 0; this.stage = this.next; this.next = null; this.cam.cur = Object.assign({}, this.cam.goal, { dist: this.cam.goal.dist * 1.18, az: this.cam.goal.az - 0.14 }); } } else this.fade = Math.min(1, this.fade + dt * 3.4);
      this.cam.update(dt, this.cam.rate || 3.2); const C = (this.C = this.cam.matrices(rect.w / rect.h)), k = 1 - Math.exp(-dt * 5), dpm = p.mode === 'dp'; this.dp += ((dpm ? 1 : 0) - this.dp) * k; this.apX += ((dpm || !p.ap ? 1 : 0) - this.apX) * k; this.saX += ((dpm ? 0 : 1) - this.saX) * k;
      const cu = (this.cu = { uCam: C.eye, uCR: C.r, uCU: C.u, uCF: C.f, uTan: C.tan, uRes: [this.w, this.h], uZ: [C.near, C.far], uVP: C.vp, uTime: time }); this.sg.n = 0; this.quads = []; this.films = false; this.nBall = 0; this.lab = [];
      G.blend(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); G.target(this.main); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (this.stage === 'column') this.column(time); else if (this.stage === 'sample') this.specimen(time); else this.recip(time);
      G.use(P.bg, Object.assign({ uRoom: this.stage === 'column' ? 1 : 0 }, cu)); G.tri(); gl.disable(gl.DEPTH_TEST);

      G.target(this.fx); G.blend('add'); const fx = { uDepth: this.main.tex[1], uXray: 0.05 };
      if (this.films) { G.use(P.film, Object.assign({ uTint: this.films.tint, uGrid: this.films.grid }, cu, fx, { uXray: 0.2 })); gl.bindVertexArray(this.film.vao); gl.drawArrays(gl.TRIANGLES, 0, this.film.n); gl.bindVertexArray(G.vao); }
      for (const q of this.quads) { G.blend(q.over ? 'over' : 'add'); G.use(P.quad, Object.assign({ uImg: this.white, uDisc: 0, uEdge: 0.04, uAlpha: q.over ? 1 : 0, uGain: 1, uFlip: [1, 1], uScale: [1, 1], uTint: [1, 1, 1] }, q, cu, fx)); gl.drawArrays(gl.TRIANGLES, 0, 6); }
      G.blend('add'); const s = this.sg; gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.d, 0, s.n * 13);
      G.use(P.seg, Object.assign({ uPx: Math.max(1, this.h / 700), uDash: 52 / this.cam.cur.dist }, cu, fx)); gl.bindVertexArray(s.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, s.n); gl.bindVertexArray(G.vao); G.blend(null);

      let src = this.main.tex[0]; this.mips.forEach((m, i) => { G.target(m); G.use(P.down, { uSrc: src, uPxl: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); G.tri(); src = m.tex[0]; });
      G.blend('add'); for (let i = this.mips.length - 1; i > 0; i--) { G.target(this.mips[i - 1]); const t = this.mips[i].tex[0]; G.use(P.up, { uSrc: t, uPxl: [1 / t.w, 1 / t.h], uK: 0.72 }); G.tri(); } G.blend(null);
      G.target(this.ldr); G.use(P.tone, { uSrc: this.main.tex[0], uBloom: this.mips[0].tex[0], uRes: [this.w, this.h], uTime: time, uExp: 1.2 * this.fade }); G.tri();
    }
    mesh(m, model, extra) { this.G.use(this.P.mesh, Object.assign({ uModel: model || new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), uBeam: 1, uGlow: [0, Y.scr + 0.4, 0], uScreen: 0.55, uHole: [0, 0, 0, 0] }, extra || {}, this.cu)); this.G.drawMesh(m); }
    /* 实验室坐标的转动 → 场景坐标的 4×4 矩阵（列主序），绕点 o */
    model(R, o) { const c = [0, 1, 2].map((i) => A3(T.app3(R, A3([+(i === 0), +(i === 1), +(i === 2)])))), t = [0, 1, 2].map((j) => o[j] - (c[0][j] * o[0] + c[1][j] * o[1] + c[2][j] * o[2])); return new Float32Array([...c[0], 0, ...c[1], 0, ...c[2], 0, ...t, 1]); }

    /* 参与成像的几束：透射束与最强的几个衍射斑 */
    beams(n = 5) { const E = this.E; if (this.bv !== E.dpVersion) { this.bv = E.dpVersion; const L = E.spots.filter((s) => { const m = Math.hypot(s.x, s.y); return m > 0.8 && m < 9; }).sort((a, b) => b.I - a.I), o = []; for (const s of L) { if (o.length >= 6) break; if (o.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 0.8)) continue; o.push(s); } this.bm = o; } const top = this.bm.length ? this.bm[0].I : 1; return this.bm.slice(0, n).filter((s) => s.I > 0.004 * top).map((s) => ({ k: [s.x, s.y], a: Math.min(1, 0.32 + 0.68 * Math.sqrt(s.I / top)) })); }

    /* ---------- 镜筒 ---------- */
    column(time) {
      const E = this.E, p = E.params, a = E.aperture(), sc = F.sc, S = (q) => [q[0], 0, -q[1]], ks = E.kScale(), fov = p.fov;
      this.mesh(this.mCol); this.mesh(this.mHold, this.model(E.R, [0, Y.sam, 0]));
      const kc = a.r ? a.c : [0, 0], ar = p.ap ? T.apK(p.ap, p.kv) * sc : 0.8, apo = [kc[0] * sc + this.apX * 5.4, -kc[1] * sc], sr = SEM.clamp((5 * OB * p.sa) / fov, 0.28, 1.5), so = [SEM.clamp((p.sax - p.cx) / fov, -0.32, 0.32), SEM.clamp((p.say - p.cy) / fov, -0.24, 0.24)], sob = [so[0] * 2 * OB, so[1] * 2 * OB], sac = [-5 * sob[0] + this.saX * 5.4, 5 * sob[1]];
      const tr = (x, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1]);
      this.mesh(this.mAp, tr(apo[0], apo[1]), { uHole: [apo[0], apo[1], ar, 1 - this.apX] }); this.mesh(this.mSA, tr(sac[0], sac[1]), { uHole: [sac[0], sac[1], sr, 1 - this.saX] });
      if (this.view.rays) {
        const L = this.seg.bind(this), w = [0.75, 0.32], pts = [[Y.gun, 0], [Y.c1, 1.25], [Y.c1 - 3.9, 0], [Y.c2, 0.95], [Y.sam, 0.42]];
        for (const u of [-1, -0.5, 0, 0.5, 1]) for (let i = 0; i < 4; i++) { const [y0, r0] = pts[i], [y1, r1] = pts[i + 1], sg = i > 1 ? -1 : 1; L([r0 * u * (i > 1 ? sg : 1), y0, 0], [r1 * u * (i + 1 > 2 ? -1 : 1), y1, 0], 0.8, 0.8, ICE, u ? 0.34 : 0.6, 2); L([0, y0, r0 * u * (i > 1 ? sg : 1)], [0, y1, r1 * u * (i + 1 > 2 ? -1 : 1)], 0.8, 0.8, ICE, u ? 0.26 : 0, 2); }
        L([0, Y.gun, 0], [0, Y.sam, 0], 5, 5, ICE, 0.10, 2);
        const fi = 1 / (1 / F.iImg + (1 / F.iDp - 1 / F.iImg) * this.dp), src = this.dp > 0.5 ? [[sob[0], sob[1]], [sob[0] + sr / 5 + 0.07, sob[1]], [sob[0] - sr / 5 - 0.07, sob[1]]] : [[0, 0], [OB * 0.8, 0], [-OB * 0.8, 0]];
        const B = [{ k: [0, 0], a: 1, d: true }, ...this.beams(5)]; let blocked = 0;
        for (const b of B) for (let i = 0; i < 3; i++) {
          let q = [src[i][0], -src[i][1]], s = [b.k[0] * KS, -b.k[1] * KS], y = Y.sam; const col = b.d ? ICE : AMB, al = b.a * (b.d ? 0.62 : 0.55) * (i ? 0.8 : 1);
          const go = (y1) => { const n = [q[0] + s[0] * (y - y1), q[1] + s[1] * (y - y1)]; L([q[0], y, q[1]], [n[0], y1, n[1]], w[0] + 0.25, w[0] + 0.25, col, al, 2); q = n; y = y1; }, len = (f) => { s = [s[0] - q[0] / f, s[1] - q[1] / f]; };
          go(Y.obj); len(F.o); go(Y.bfp); if (this.apX < 0.5 && a.r && Math.hypot(q[0] - kc[0] * sc, q[1] + kc[1] * sc) > ar) { this.dot3([q[0], y + 0.06, q[1]], 3.4, col, 0.8 * b.a); blocked++; continue; }
          go(Y.sa); if (this.saX < 0.5 && Math.hypot(q[0] + 5 * sob[0], q[1] - 5 * sob[1]) > sr) { this.dot3([q[0], y + 0.06, q[1]], 3, col, 0.5 * b.a); continue; }
          go(Y.inter); len(fi); go(Y.im2); go(Y.proj); len(F.p); go(Y.scr + 0.12);
        }
        this.blocked = blocked;
      }
      // 实时花样与图像：背焦面、第一像平面（倒像）、荧光屏
      const hx = (ks[0] / 2) * sc, hw = 5 * OB;
      const Q = (o) => this.quads.push(o);
      Q({ uO: [0, Y.bfp + 0.08, 0], uU: [Math.min(hx, 3.4), 0, 0], uV: [0, 0, -Math.min(hx, 3.4)], uImg: E.thD.tex[0], uFlip: [Math.min(1, 3.4 / hx), Math.min(1, 3.4 / hx) / 0.75], uDisc: 1, uEdge: 0.25, uTint: [1.0, 0.82, 0.55], uGain: 1.5 });
      Q({ uO: [0, Y.sa + 0.08, 0], uU: [-hw, 0, 0], uV: [0, 0, hw * 0.75], uImg: E.thI.tex[0], uTint: [0.62, 0.78, 1.1], uGain: 0.75, uEdge: 0.08 });
      const im = p.mode === 'dp'; Q({ uO: [0, Y.scr + 0.03, 0], uU: [8.6, 0, 0], uV: [0, 0, -6.45], uImg: im ? E.thD.tex[0] : E.thI.tex[0], uTint: [0.42, 1.25, 0.46], uGain: im ? 2.0 : 1.05, uEdge: 0.05 });
      const nm = (v) => (v * 1e3).toFixed(2);
      this.lab = [
        { id: 'gun', p: [2.6, 42, 1.4], off: [5.5, -1.6], h: `<b>电子枪</b><span>${p.kv} kV，波长 ${nm(T.lambda(p.kv))} pm</span>` },
        { id: 'cond', p: [10.6, Y.c2 + 1.4, 5.4], off: [5.5, -1.2], h: '<b>聚光镜</b><span>两级，把电子束会聚到试样上</span>' },
        { id: 'sam', p: [2, Y.sam, 0.4], off: [9.5, -2.4], h: `<b>试样</b><span>${E.spec.sym === '?' ? '未知晶体' : E.spec.name}，倾转 ${sgn(p.alpha, 1)}°、${sgn(p.beta, 1)}°</span>` },
        { id: 'obj', p: [-10.4, 1.4, 5.6], off: [-13.5, 0.6], alt: [20, -2.2], h: '<b>物镜</b><span>第一次放大，决定分辨率</span>' },
        { id: 'bfp', cls: 'df', p: [-1.6, Y.bfp, 1.2], off: [-16.5, -2.6], h: `<b>背焦面：衍射花样</b><span>${im ? '物镜光阑已退出' : !p.ap ? '未插入物镜光阑' : p.dark ? `光阑套住一束衍射束（${p.ap} µm）` : `光阑套住透射束（${p.ap} µm）`}</span>` },
        { id: 'sa', cls: 'bf', p: [1.6, Y.sa, 0.8], off: [10.5, -1.4], h: `<b>第一像平面</b><span>${im ? `选区光阑，对应试样上 ${Math.round(p.sa)} nm` : '倒立的一次像'}</span>` },
        { id: 'int', p: [-11, Y.inter - 0.5, 5], off: [-13.5, -0.6], alt: [20, 1.6], h: `<b>中间镜</b><span>${im ? '减弱励磁，对准背焦面' : '对准第一像平面'}</span>` },
        { id: 'scr', cls: 'ph', p: [6.6, Y.scr + 0.1, 4], off: [10.5, -4.4], h: `<b>荧光屏</b><span>${im ? `衍射花样，相机长度 ${Math.round(p.L)} mm` : '透射电子像'}</span>` },
      ];
    }

    /* ---------- 试样 ---------- */
    specimen() {
      const E = this.E, p = E.params, s = E.spec, G = this.G, R = E.R, S = 8 / p.fov, L2W = (q) => { const w = A3([q[0] - p.cx, q[1] - p.cy, q[2]]); return [w[0] * S, w[1] * S + 1.6, w[2] * S]; }, R0 = T.tr3(R), at = (x, y, z) => L2W(T.app3(R, [x, y, z])), foil = s.kind === 'foil', ctr = T.app3(R0, [p.cx, p.cy, 0]);
      const key = [p.spec, p.t, p.alpha, p.beta, p.fov, p.cx, p.cy, E.atomsVersion].join(); if (this.fk !== key) { this.fk = key; this.buildFilm(at, ctr); this.buildBalls(L2W, R); }
      this.films = { tint: foil ? [1.0, 0.62, 0.40] : [0.55, 0.62, 0.72], grid: Math.pow(10, Math.round(Math.log10(p.fov / 7))) }; if (s.id === 'x') this.films.tint = [0.62, 0.72, 0.85];
      if (this.nb) { const b = this.bl, gl = G.gl; G.use(this.P.ball, Object.assign({ uFog: 0 }, this.cu)); gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.nb); gl.bindVertexArray(G.vao); }
      const g = E.activeG, vis = []; this.lab = [];
      if (foil) {
        const hx = p.fov * 0.53, hy = p.fov * 0.4, ins = (q) => Math.abs(q[0] - ctr[0]) < hx && Math.abs(q[1] - ctr[1]) < hy; let anchor = null;
        for (const l of s.lines) { // 位错线在箔内的一段
          let a = null; const t0 = T.foil.thick(s, l.p[0], l.p[1], p.t), N = 40, H = (t0 * 0.75) / Math.abs(l.u[2]); const gb = g ? g[0] * s.burgers[l.k][0] + g[1] * s.burgers[l.k][1] + g[2] * s.burgers[l.k][2] : 1, off = Math.abs(gb) < 0.01;
          for (let i = 0; i <= N; i++) { const z = -H + (2 * H * i) / N, q = l.p.map((v, j) => v + l.u[j] * z), ok = ins(q) && Math.abs(q[2]) < T.foil.thick(s, q[0], q[1], p.t) / 2; if (ok) { const w = at(...q); if (a) this.seg(a, w, off ? 0.8 : 1.7, off ? 0.8 : 1.7, BCOL[l.k], off ? 0.42 : 1, off ? 1 : 0); a = w; if (i === 26 && !off && !anchor) anchor = { w, l }; } else a = null; }
          if (!vis[l.k]) vis[l.k] = { off, gb };
        }
        for (const f of s.faults) { const t0 = T.foil.thick(s, f.x, (f.y0 + f.y1) / 2, p.t), y = SEM.clamp((f.y0 + f.y1) / 2, ctr[1] - hy, ctr[1] + hy), h = (f.y1 - f.y0) / 2; if (Math.abs(f.x - ctr[0]) > hx || Math.abs((f.y0 + f.y1) / 2 - ctr[1]) > hy + h) continue; const y0 = Math.max(f.y0, ctr[1] - hy), y1 = Math.min(f.y1, ctr[1] + hy), ym = (y0 + y1) / 2, pz = [-f.n[2], 0, f.n[0]], k = t0 / 2 / Math.abs(pz[2]), o = at(f.x, ym, 0), u = V.sub(at(f.x + pz[0] * k, ym, pz[2] * k), o), v = V.sub(at(f.x, y1, 0), o); this.quads.push({ uO: o, uU: u, uV: v, uTint: [1.0, 0.85, 0.35], uGain: 0.16 }); for (const c of [-1, 1]) { this.seg(V.add(V.add(o, V.mul(u, c)), v), V.sub(V.add(o, V.mul(u, c)), v), 0.8, 0.8, [1, 0.85, 0.4], 0.6); this.seg(V.add(V.add(o, V.mul(v, c)), u), V.sub(V.add(o, V.mul(v, c)), u), 0.8, 0.8, [1, 0.85, 0.4], 0.6); } if (y === (f.y0 + f.y1) / 2) this.lab.push({ id: 'sf' + f.x, p: V.add(o, u), off: [3, 1.4], h: '<b>层错</b><span>滑移面上的一片，R = a/3⟨111⟩</span>' }); }
        if (s.twin) for (const c of [-1, 1]) { const d = s.twin.c + c * s.twin.w, n = s.twin.n, m = [-n[1], n[0]], q = ctr[0] * n[0] + ctr[1] * n[1] - d; let lo = -1e9, hi = 1e9; const b = [ctr[0] - q * n[0], ctr[1] - q * n[1]]; for (const [i, h] of [[0, hx], [1, hy]]) { const A = (ctr[i] - h - b[i]) / m[i], B = (ctr[i] + h - b[i]) / m[i]; lo = Math.max(lo, Math.min(A, B)); hi = Math.min(hi, Math.max(A, B)); } if (hi <= lo) continue; const c0 = [b[0] + (m[0] * (lo + hi)) / 2, b[1] + (m[1] * (lo + hi)) / 2], t = T.foil.thick(s, c0[0], c0[1], p.t) / 2, o = at(c0[0], c0[1], 0); this.quads.push({ uO: o, uU: V.sub(at(b[0] + m[0] * hi, b[1] + m[1] * hi, 0), o), uV: V.sub(at(c0[0], c0[1], t), o), uTint: [0.5, 0.75, 1.2], uGain: 0.13 }); if (c > 0) this.lab.push({ id: 'tw', p: o, off: [2.6, -3.2], h: '<b>孪晶界</b><span>(11-1) 面，与箔面垂直</span>' }); }
        if (anchor) this.lab.push({ id: 'dis', p: anchor.w, off: [-13, -4], h: `<b>位错</b><span>${s.bname[anchor.l.k]}，g·b = ${sgn(vis[anchor.l.k].gb, 0)}</span>` });
      }
      // 入射束、出射各束与下方的像
      const yI = -4.6, B = this.beams(4), top = 1.6 + (p.t * S) / 2;
      if (this.view.rays) { for (const x of [-3, -1.5, 0, 1.5, 3]) for (const z of [-1.7, 1.7]) this.seg([x, 7.6, z], [x, top + 0.1, z], 0.9, 0.9, ICE, 0.34, 2); this.seg([0, 7.6, 0], [0, top, 0], 6, 6, ICE, 0.14, 2); for (const x of [-3, 0, 3]) this.seg([x, 1.6 - (p.t * S) / 2, 0], [x, yI, 0], 0.9, 0.9, ICE, 0.30, 2); for (const b of B) { const d = [b.k[0] * 0.085, -b.k[1] * 0.085], y0 = 1.6 - (p.t * S) / 2, h = y0 - yI; this.seg([0, y0, 0], [d[0] * h, yI, d[1] * h], 1.2, 1.2, AMB, 0.55 * b.a, 2); } }
      this.quads.push({ uO: [0, yI, 0], uU: [4, 0, 0], uV: [0, 0, -3], uImg: E.thI.tex[0], uTint: [0.5, 1.15, 0.52], uGain: 0.95, uEdge: 0.02 });
      this.lab.push({ id: 'im', cls: 'ph', p: [3.4, yI, 2.2], off: [2.4, 0.4], h: `<b>投影像</b><span>${p.mode === 'dp' ? '荧光屏上现为衍射花样' : p.dark ? '暗场' : p.ap ? '明场' : '未加光阑'}</span>` });
      const nm = p.fov >= 995 ? (p.fov / 1000).toFixed(1) + ' µm' : Math.round(p.fov) + ' nm'; this.lab.push({ id: 'th', p: at(ctr[0] + p.fov * 0.44, ctr[1] - p.fov * 0.33, 0), off: [2.6, 1.0], h: foil ? `<b>箔厚 ${Math.round(p.t)} nm</b><span>厚度与宽度同比例，宽 ${nm}</span>` : E.route === 'atoms' ? `<b>${s.id === 'si' ? `硅原子，厚 ${p.t} nm` : s.id === 'c' ? '碳膜' : '金原子'}</b><span>视场宽 ${nm}</span>` : `<b>${s.id === 'au' ? '碳膜上的金颗粒' : '微孔碳膜'}</b><span>膜厚 ${Math.round(p.t)} nm</span>` });
    }
    buildFilm(at, ctr) { // 上下两个表面，附带法线、试样坐标与是否有膜
      const E = this.E, p = E.params, s = E.spec, gl = this.G.gl, NX = 56, NY = 42, hx = p.fov * 0.53, hy = p.fov * 0.4, foil = s.kind === 'foil', D = [], th = (x, y) => (foil ? T.foil.thick(s, x, y, p.t) : s.id === 'c' ? (T.hole(x, y) > 0 ? p.t : 0) : s.id === 'si' ? 0 : p.t);
      if (s.id !== 'si') for (const f of [-1, 1]) { const g = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const x = ctr[0] - hx + (2 * hx * i) / NX, y = ctr[1] - hy + (2 * hy * j) / NY, t = th(x, y); g.push({ x, y, t, w: at(x, y, (f * t) / 2) }); } const n = (i, j) => { const q = (a, b) => g[SEM.clamp(b, 0, NY) * (NX + 1) + SEM.clamp(a, 0, NX)].w; return V.norm(V.cross(V.sub(q(i + 1, j), q(i - 1, j)), V.sub(q(i, j + 1), q(i, j - 1)))); }, nn = g.map((_, k) => n(k % (NX + 1), Math.floor(k / (NX + 1)))); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const k = (j + b) * (NX + 1) + i + a, q = g[k]; D.push(...q.w, ...nn[k], q.x, q.y, q.t > 0 ? 1 : 0); } }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.film.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(D), gl.DYNAMIC_DRAW); this.film.n = D.length / 9;
    }
    buildBalls(L2W, R) {
      const E = this.E, p = E.params, s = E.spec, S = 8 / p.fov, gl = this.G.gl, b = this.bl; let L = []; const add = (q, r, c) => { const w = L2W(q); L.push([...w, r * S, ...c, 0]); }, hx = p.fov / 2, hy = p.fov * 0.375;
      if (s.id === 'au' && E.route === 'film') for (const q of s.particles) { const c = T.app3(R, [q.x, q.y, p.t / 2 + q.h]); if (Math.abs(c[0] - p.cx) < hx && Math.abs(c[1] - p.cy) < hy) add(c, q.h * 1.12, [0.95, 0.62, 0.2]); }
      else if (E.route === 'atoms' && s.id === 'au') { const A = E.atoms || []; for (const q of A) if (Math.abs(q[0] - p.cx) < hx && Math.abs(q[1] - p.cy) < hy) add(q, 0.135, [0.98, 0.64, 0.2]); }
      else if (s.id === 'si') { const pz = s.X.a * Math.SQRT1_2, n = Math.max(1, Math.round(p.t / pz)), col = s.columns({ x: p.cx, y: p.cy, w: p.fov - 2, h: p.fov * 0.75 - 2 }); const per = Math.min(n, Math.floor(b.max / Math.max(1, col.length))); for (let k = 0; k < per; k++) for (const c of col) { const q = T.app3(R, [c[0], c[1], c[2] + (k - n / 2) * pz]); if (Math.abs(q[0] - p.cx) < hx && Math.abs(q[1] - p.cy) < hy) add(q, 0.095, [0.36, 0.55, 0.95]); } for (let i = 0; i < 900 && L.length < b.max; i++) { const h = (m) => { const v = Math.sin(i * 12.9898 + m * 78.233) * 43758.5453; return v - Math.floor(v); }, x = p.cx + (h(1) - 0.5) * p.fov, y = s.surf(x) + 0.15 + h(2) * 3; if (y > p.cy + hy) continue; add([x, y, (h(3) - 0.5) * p.t], h(4) < 0.33 ? 0.08 : 0.065, h(4) < 0.33 ? [0.36, 0.55, 0.95] : [0.9, 0.25, 0.2]); } }
      if (L.length > b.max) L = L.sort((u, v) => v[1] - u[1]).slice(0, b.max); const d = new Float32Array(L.length * 8); L.forEach((q, i) => d.set(q, i * 8)); gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); if (L.length) gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); this.nb = L.length;
    }

    /* ---------- 倒易空间 ---------- */
    recip() {
      const E = this.E, p = E.params, s = E.spec, U = 0.62, VE = 6, y0 = 2.6, yD = -6.2, K = 1 / T.lambda(p.kv), W = (g) => [g[0] * U, y0 - g[2] * U * VE, -g[1] * U], ks = E.kScale(), RM = 10.5, sph = (x, y) => W([x, y, -(x * x + y * y) / (2 * K)]), blue = [0.35, 0.52, 1.15];
      for (let r = 1.5; r <= RM; r += 1.5) for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.28319, b = ((i + 1) / 60) * 6.28319; this.seg(sph(r * Math.cos(a), r * Math.sin(a)), sph(r * Math.cos(b), r * Math.sin(b)), 0.55, 0.55, blue, 0.30); }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.28319, c = Math.cos(a), q = Math.sin(a); for (let r = 0; r < RM - 0.1; r += 1.5) this.seg(sph(r * c, r * q), sph((r + 1.5) * c, (r + 1.5) * q), 0.55, 0.55, blue, 0.22); }
      this.seg([0, y0 + 9, 0], [0, y0, 0], 1.6, 1.6, ICE, 0.9, 2); this.seg([0, y0 + 9, 0], [0, y0, 0], 6, 6, ICE, 0.12, 2); this.seg([0, y0, 0], [0, yD, 0], 1, 1, ICE, 0.4, 2);
      this.lab = [{ id: 'ew', cls: 'bf', p: sph(-6.2, -6.4), off: [-6, 3.4], h: `<b>埃瓦尔德球</b><span>半径 1/λ = ${K.toFixed(0)} nm⁻¹，竖直方向放大 ${VE} 倍</span>` }];
      const R = E.R, spots = E.spots, top = spots.reduce((m, q) => (Math.hypot(q.x, q.y) > 0.8 ? Math.max(m, q.I) : m), 1e-6);
      if (s.kind === 'foil' || s.id === 'si') {
        const I = new Map(); for (const q of spots) if (!q.dom) I.set(q.h.join(), q.I); const n = R.map((r) => r[2]), hl = Math.max(0.03, 1 / p.t), zone = []; let best = null;
        for (const r of E.reflections(s, 0)) { if (!r.V && r.m) continue; const g = T.app3(R, r.g0); if (Math.hypot(g[0], g[1]) > RM || Math.abs(g[2]) > 1.15) continue; const a = W(g.map((v, i) => v - n[i] * hl)), b = W(g.map((v, i) => v + n[i] * hl)), i0 = r.m ? (I.get([r.h, r.k, r.l].join()) || 0) / top : 1, br = Math.sqrt(Math.min(1, i0)); this.seg(a, b, 1.5, 1.5, [0.75, 0.80, 0.86], 0.5); this.dot3(W(g), 3.4, [0.8, 0.85, 0.92], 0.9); if (r.m && br > 0.05) { const e = sph(g[0], g[1]); this.dot3(e, 3 + 4 * br, AMB, 0.35 + br); this.seg(e, [g[0] * U, yD, -g[1] * U], 0.7, 0.7, AMB, 0.10 + 0.45 * br, 1); if (br > 0.4 && (!best || i0 > best.i0)) best = { r, e, i0, g }; } zone.push(g); }
        if (best) this.lab.push({ id: 'rod', cls: 'df', p: best.e, off: [4.5, -4.2], h: `<b>${s.id === 'x' ? '激发的倒易杆' : `g = ${TEM.hkl([best.r.h, best.r.k, best.r.l])}`}</b><span>偏离参量 s = ${sgn(T.excitation(best.g, p.kv), 3)} nm⁻¹</span>` });
      } else if (s.id === 'au') {
        for (const m of [3, 4, 8, 11]) { const g = Math.sqrt(m) / s.X.a; for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.28319, b = ((i + 1) / 72) * 6.28319; this.seg(sph(g * Math.cos(a), g * Math.sin(a)), sph(g * Math.cos(b), g * Math.sin(b)), 1.4, 1.4, AMB, m < 5 ? 0.6 : 0.3); if (i % 12 === 0) this.seg(sph(g * Math.cos(a), g * Math.sin(a)), [g * Math.cos(a) * U, yD, -g * Math.sin(a) * U], 0.6, 0.6, AMB, 0.25, 1); } }
        let n = 0; for (const q of spots) if (q.I > 1e-4 && q.d && n++ < 260) this.dot3(sph(q.x, q.y), 2.6, [1.1, 0.8, 0.4], 0.7); this.lab.push({ id: 'ring', cls: 'df', p: sph(Math.sqrt(3) / s.X.a, 0.4), off: [4.5, -4.2], h: '<b>倒易球面与埃瓦尔德球的交线</b><span>取向各异的颗粒合成圆环</span>' });
      }
      this.quads.push({ uO: [0, yD, 0], uU: [(ks[0] / 2) * U, 0, 0], uV: [0, 0, -(ks[1] / 2) * U], uImg: E.thD.tex[0], uTint: [0.5, 1.2, 0.52], uGain: 1.9, uEdge: 0.03 });
      this.lab.push({ id: 'dpl', cls: 'ph', p: [(ks[0] / 2) * U * 0.8, yD, (ks[1] / 2) * U * 0.7], off: [2.4, 0.6], h: '<b>衍射花样</b><span>落在球面上的倒易点投影到荧光屏</span>' });
    }

    /* 输出到屏幕：三维窗口、监视器、小图 */
    present(rect, mon, mini, dpr, canvasH) {
      const G = this.G, gl = G.gl, p = this.E.params; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
      const put = (r) => { const x = Math.round(r.x * dpr), y = Math.round(canvasH - (r.y + r.h) * dpr), w = Math.round(r.w * dpr), h = Math.round(r.h * dpr); gl.viewport(x, y, w, h); gl.scissor(x, y, w, h); return { uOrg: [x, y], uSize: [w, h] }; };
      // 缩略图保持 4 : 3，不随窗口拉伸，空出部分填黑
      G.use(this.P.fxaa, Object.assign({ uSrc: this.ldr.tex[0], uPxl: [1 / this.w, 1 / this.h] }, put(rect))); G.tri(); this.monitor(p.mode, put(mon), 1); if (mini && mini.w > 8) { const k = Math.min(mini.w, (mini.h * 4) / 3), m = { x: mini.x + (mini.w - k) / 2, y: mini.y + (mini.h - k * 0.75) / 2, w: k, h: k * 0.75 }; put(mini); gl.clearColor(0.02, 0.024, 0.028, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.monitor(p.mode === 'dp' ? 'img' : 'dp', put(m), 0); } gl.disable(gl.SCISSOR_TEST);
    }
    monitor(what, area, big) {
      const E = this.E, p = E.params, G = this.G, [w, h] = area.uSize, a = E.aperture(), ks = E.kScale(), z = [0, 0, 0, 0], u = { uRing: z, uRing2: z, uMark: z, uMap: [0, 0, 1, 1], uTint: [0.955, 0.965, 0.95], uGam: 0.9 };
      if (what === 'img') Object.assign(u, { uImg: E.det.tex[0], uLv: E.lv, uMode: 0 }, E.spec.kind === 'foil' || E.route === 'film' ? { uRing: [((p.sax - p.cx) / p.fov) * w, ((p.say - p.cy) / (p.fov * 0.75)) * h, (p.sa / 2 / p.fov) * w, big ? this.saShow || 0 : 0.9] } : {});
      else if (what === 'dp') Object.assign(u, { uImg: E.dpDet.tex[0], uLv: E.dpLv, uMode: 1, uGam: 1.35, uRing: a.r && !(big && !this.apShow) ? [(a.c[0] / ks[0]) * w, (a.c[1] / ks[1]) * h, (a.r / ks[0]) * w, big ? 0.55 : 0.95] : z });
      else { const f = E.fftView, r = a.r / f.k; Object.assign(u, { uImg: E.pow.tex[0], uLv: f.lv, uMode: 2, uMap: f.map, uGam: 1, uRing2: a.r && !p.dark && r < 0.6 ? [0, 0, r * w, 0.5] : z }); }
      if (big && this.mark) u.uMark = [...this.mark, 0.9, 0]; G.use(this.P.mon, Object.assign(u, area)); G.tri();
    }
    project(q, rect) { const v = M.apply(this.C.vp, q); return { x: (v[0] * 0.5 + 0.5) * rect.w, y: (0.5 - v[1] * 0.5) * rect.h, w: v[3] }; }
  }

  TEM.hkl = (h) => '(' + h.map((v) => (v < 0 ? `<span class="ov">${-v}</span>` : v)).join('') + ')';
  Object.assign(TEM, { Scene });
})();
