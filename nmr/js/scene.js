/* 三维场景：超导磁体、探头与试样管、旋转坐标系中的磁化矢量、分子。
 * 竖直方向为 y，也就是主磁场的方向。磁体按示意尺寸剖开；探头以 mm 计；分子坐标由 mol.js 给出。 */
(function () {
  const SEM = window.SEM, N = window.NMR, S = N.shaders, { V, M, FULL_VS, clamp } = SEM, RAD = Math.PI / 180, { cos, sin } = Math;
  const SIG = [0.35, 1.15, 1.2], RFC = [1.35, 0.45, 0.5], B0C = [0.6, 0.7, 1.4];
  const mix = (a, b, t) => a + (b - a) * t, hue = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

  /* ---------- 几何 ---------- */
  function frame(o, axis) { const y = V.norm(axis), t = Math.abs(y[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0], x = V.norm(V.cross(t, y)), z = V.cross(x, y), Q = (p) => [0, 1, 2].map((i) => x[i] * p[0] + y[i] * p[1] + z[i] * p[2]), f = (p) => V.add(o, Q(p)); f.n = Q; return f; }
  const bezier = (p, n = 24) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([0, 1, 2].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k])); } return o; };
  class Builder {
    constructor() { this.v = []; }
    vert(p, n, m) { this.v.push(...p, ...n, m, this.k || 0, 0); }
    quad(a, b, c, d, n, m) { const N = Array.isArray(n[0]) ? n : [n, n, n, n]; [a, b, c, a, c, d].forEach((p, i) => this.vert(p, N[[0, 1, 2, 0, 2, 3][i]], m)); }
    /* 截面 [r, y] 绕局部 y 轴旋转 */
    lathe(poly, mat, { seg = 48, xf = null, open = false, a0 = 0, a1 = 360 } = {}) {
      const T = xf || ((p) => p), Q = xf ? xf.n : (n) => n, n = poly.length - (open ? 1 : 0);
      for (let i = 0; i < n; i++) { const [r0, y0] = poly[i], [r1, y1] = poly[(i + 1) % poly.length], L = Math.hypot(r1 - r0, y1 - y0); if (L < 1e-6 || (r0 < 1e-4 && r1 < 1e-4)) continue; const nr = (y1 - y0) / L, ny = -(r1 - r0) / L;
        for (let k = 0; k < seg; k++) { const u = (a0 + ((a1 - a0) * k) / seg) * RAD, w = (a0 + ((a1 - a0) * (k + 1)) / seg) * RAD, cu = cos(u), su = sin(u), cw = cos(w), sw = sin(w), A = Q([nr * cu, ny, nr * su]), B = Q([nr * cw, ny, nr * sw]); this.quad(T([r0 * cu, y0, r0 * su]), T([r0 * cw, y0, r0 * sw]), T([r1 * cw, y1, r1 * sw]), T([r1 * cu, y1, r1 * su]), [A, B, B, A], mat); } }
      return this;
    }
    box(c, h, mat, { b = 0.1, xf = null } = {}) {
      const T = xf || ((p) => V.add(p, c)), Q = xf ? xf.n : (n) => n; b = Math.min(b, ...h.map((x) => x * 0.45)); const P = (s, ax) => T([0, 1, 2].map((i) => s[i] * (i === ax ? h[i] : h[i] - b)));
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const u = (ax + 1) % 3, w = (ax + 2) % 3, n = [0, 0, 0], at = (a, e) => { const q = [0, 0, 0]; q[ax] = s; q[u] = a; q[w] = e; return P(q, ax); }; n[ax] = s; this.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), Q(n), mat); for (const t of [-1, 1]) { const q = (e, f) => { const k = [0, 0, 0]; k[ax] = e; k[u] = s; k[w] = t; return P(k, f); }, m = [0, 0, 0]; m[u] = s * 0.707; m[w] = t * 0.707; this.quad(q(-1, u), q(1, u), q(1, w), q(-1, w), Q(m), mat); } }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (const i of [0, 1, 2]) this.vert(P([x, y, z], i), Q([x * 0.577, y * 0.577, z * 0.577]), mat); return this;
    }
    cyl(a, b, r, mat, seg = 32) { const d = V.sub(b, a), L = V.len(d), e = Math.min(0.08, r * 0.25, L * 0.2); return this.lathe([[0, 0], [r - e, 0], [r, e], [r, L - e], [r - e, L], [0, L]], mat, { seg, xf: frame(a, d), open: true }); }
    tube(pts, r, mat, seg = 14) { for (let i = 0; i < pts.length - 1; i++) { const d = V.sub(pts[i + 1], pts[i]); this.lathe([[r, 0], [r, V.len(d)]], mat, { seg, xf: frame(pts[i], d), open: true }); } return this; }
    build(G) { return G.mesh(new Float32Array(this.v), [3, 3, 3]); }
  }
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), rotY = (d, t = [0, 0, 0]) => { const c = cos(d), s = sin(d); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, ...t, 1]); }, move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

  class Camera {
    constructor() { this.goal = { az: -0.3, el: 0.12, dist: 80, tx: 0, ty: 0, tz: 0 }; this.cur = { ...this.goal, dist: 120, az: -0.8 }; this.fov = 32 * RAD; this.pan = this.panGoal = this.rise = this.riseGoal = 0; this.back = this.backGoal = 1; this.rate = 3.2; }
    update(dt) { const k = 1 - Math.exp(-dt * this.rate); for (const i in this.goal) this.cur[i] += (this.goal[i] - this.cur[i]) * k; this.pan += (this.panGoal - this.pan) * k; this.rise += (this.riseGoal - this.rise) * k; this.back += (this.backGoal - this.back) * k; }
    matrices(aspect) {
      const c = { ...this.cur, dist: this.cur.dist * this.back }, ce = cos(c.el), wide = aspect < 1.2 ? 1.2 / aspect : 1, th = Math.tan(this.fov / 2) * wide, near = 0.8, far = 420, s = -this.pan * c.dist * th * aspect, at = [c.tx + s * cos(c.az), c.ty - this.rise * c.dist * th, c.tz - s * sin(c.az)], eye = [at[0] + c.dist * ce * sin(c.az), at[1] + c.dist * sin(c.el), at[2] + c.dist * ce * cos(c.az)];
      const f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f); return { eye, f, r, u, tan: [th * aspect, th], vp: M.mul(M.perspective(2 * Math.atan(th), aspect, near, far), M.lookAt(eye, at, [0, 1, 0])), near, far };
    }
  }

  /* 原子的颜色与示意半径（Å） */
  const TINT = { H: '#e9edf0', C: '#6f787e', N: '#6d8df0', O: '#e8584a', F: '#9be070', P: '#f09a3e', S: '#ecd548', Cl: '#66d86c', Br: '#b5603a' }, RAD_OF = { H: 0.24, C: 0.36, N: 0.36, O: 0.36, F: 0.34, P: 0.46, S: 0.46, Cl: 0.46, Br: 0.5 };

  class Scene {
    constructor(G, lab) {
      this.G = G; this.E = lab; this.cam = new Camera(); this.view = { labels: true, field: true, gauss: false, map: true, rf: true, slow: false, comp: 0 }; this.stage = 'magnet'; this.fade = 1; this.scale = 1; const P = (n, v, f) => G.program(n, v, f);
      this.P = { bg: P('bg', FULL_VS, S.FS_BG), mesh: P('mesh', SEM.VS_MESH, S.FS_MESH), ball: P('ball', S.VS_BALL, S.FS_BALL), tri: P('tri', S.VS_TRI, S.FS_TRI), seg: P('segments', SEM.VS_SEG, SEM.FS_SEG), depth: P('depth', S.VS_DEPTH, S.FS_DEPTH), ao: P('ao', FULL_VS, S.FS_AO), down: P('down', FULL_VS, SEM.FS_DOWN), up: P('up', FULL_VS, SEM.FS_UP), tone: P('tone', FULL_VS, S.FS_TONE), fxaa: P('fxaa', FULL_VS, SEM.FS_FXAA) };
      const L = V.norm([-0.56, 0.7, 0.44]), h = 36; this.SM = M.mul(new Float32Array([1 / h, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / 90, 0, 0, 0, -90 / 90, 1]), M.lookAt(V.add(V.mul(L, 90), [0, 0, -4]), [0, 0, -4], [0, 1, 0])); this.shTex = G.texture(2048, 2048, 'R32F'); this.shFbo = G.fbo([this.shTex], { depth: true });
      this.buildMeshes(); this.buildBuffers(); this.lab = [];
    }

    buildBuffers() {
      const G = this.G, gl = G.gl, mk = (max, lay, inst) => { const st = lay.reduce((a, b) => a + b, 0), o = { vao: gl.createVertexArray(), buf: gl.createBuffer(), d: new Float32Array(max * st), n: 0, max, st }; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); gl.bufferData(gl.ARRAY_BUFFER, o.d.byteLength, gl.DYNAMIC_DRAW); let q = 0; lay.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, q * 4); if (inst) gl.vertexAttribDivisor(i, 1); q += n; }); gl.bindVertexArray(G.vao); return o; };
      this.sg = mk(5200, [3, 3, 2, 4, 1], true); this.bl = mk(12000, [4, 4], true); this.tr = mk(9000, [3, 4], false);
    }
    seg(a, b, w0, w1, c, al, style = 0) { const s = this.sg; if (s.n < s.max) s.d.set([...a, ...b, w0, w1, ...c, al, style], s.n++ * 13); }
    dot(p, w, c, al) { this.seg(p, V.add(p, [0.001, 0, 0]), w, w, c, al); }
    tri(a, b, c, col, a0, a1 = a0, a2 = a0) { const t = this.tr; if (t.n + 3 > t.max) return; [[a, a0], [b, a1], [c, a2]].forEach(([p, al]) => t.d.set([...p, ...col, al], t.n++ * 7)); }
    poly(P, col, al) { for (let i = 1; i < P.length - 1; i++) this.tri(P[0], P[i], P[i + 1], col, al); }
    ball(p, r, c, glow = 0) { const b = this.bl; if (b.n < b.max) b.d.set([...p, r, ...c, glow], b.n++ * 8); }
    ringSeg(f, n, w, c, al, style = 0) { let a = f(0); for (let i = 1; i <= n; i++) { const b = f((i / n) * 2 * Math.PI); this.seg(a, b, w, w, c, al, style); a = b; } }

    resize(w, h) {
      w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); if (this.w === w && this.h === h) return; const G = this.G; this.w = w; this.h = h;
      if (this.main) { G.disposeFbo(this.main); G.gl.deleteFramebuffer(this.fx.fb); G.disposeFbo(this.ldr); G.disposeFbo(this.aoF); this.mips.forEach((m) => G.disposeFbo(m)); }
      const hdr = G.texture(w, h, 'RGBA16F', { filter: 'linear' }); this.main = G.fbo([hdr, G.texture(w, h, 'R32F')], { depth: true }); this.fx = G.fbo([hdr]); this.ldr = G.fbo(G.texture(w, h, 'RGBA8', { filter: 'linear' })); this.aoF = G.fbo(G.texture(w >> 1, h >> 1, 'R8', { filter: 'linear' })); this.mips = []; let mw = w, mh = h; for (let i = 0; i < 6; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(G.fbo(G.texture(mw, mh, 'RGBA16F', { filter: 'linear' }))); }
    }
    setStage(s) { if (s !== this.stage) this.next = s; else this.next = null; }

    render(dt, time, rect, dpr) {
      const G = this.G, gl = G.gl, P = this.P; this.resize(rect.w * dpr * this.scale, rect.h * dpr * this.scale); this.time = time; this.dt = dt;
      if (this.next) { this.fade -= dt * 5; if (this.fade <= 0) { this.fade = 0; this.stage = this.next; this.next = null; this.cam.cur = { ...this.cam.goal, dist: this.cam.goal.dist * 1.16, az: this.cam.goal.az - 0.14 }; } } else this.fade = Math.min(1, this.fade + dt * 3.4);
      this.cam.update(dt); const C = (this.C = this.cam.matrices(rect.w / rect.h)), cu = { uCam: C.eye, uCR: C.r, uCU: C.u, uCF: C.f, uTan: C.tan, uRes: [this.w, this.h], uZ: [C.near, C.far], uVP: C.vp, uTime: time };
      this.sg.n = this.tr.n = this.bl.n = 0; this.list = []; this.lab = []; this.fog = [C.near + this.cam.cur.dist, C.near + this.cam.cur.dist * 1.6]; this.over = 0; this.xray = 0.05; this[this.stage](time, dt);
      G.blend(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      G.target(this.shFbo); gl.clearColor(1, 1, 1, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (this.list.length) { G.use(P.depth, { uVP: this.SM }); for (const [m, x, no] of this.list) if (!no) { G.set(P.depth, 'uModel', x || ID); G.drawMesh(m); } }
      G.target(this.main); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (this.list.length) { G.use(P.mesh, { uShadow: this.shTex, uSM: this.SM, uOn: this.on ?? 1, ...cu }); for (const [m, x] of this.list) { G.set(P.mesh, 'uModel', x || ID); G.drawMesh(m); } }
      const up = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.d, 0, b.n * b.st); };
      if (this.bl.n) { up(this.bl); G.use(P.ball, { ...cu, uFog: this.fog }); gl.bindVertexArray(this.bl.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.bl.n); gl.bindVertexArray(G.vao); }
      G.use(P.bg, cu); G.tri(); gl.disable(gl.DEPTH_TEST); G.target(this.aoF); G.use(P.ao, { uDepth: this.main.tex[1], uPxl: [1 / this.aoF.w, 1 / this.aoF.h], ...cu }); G.tri();
      G.target(this.fx); const fx = { uDepth: this.main.tex[1], uXray: 0.05, ...cu };
      if (this.tr.n) { up(this.tr); G.blend('over'); G.use(P.tri, { ...fx, uXray: this.over ? 0.18 : 0.04, uOver: this.over }); gl.bindVertexArray(this.tr.vao); gl.drawArrays(gl.TRIANGLES, 0, this.tr.n); gl.bindVertexArray(G.vao); }
      if (this.sg.n) { G.blend('add'); up(this.sg); G.use(P.seg, { ...fx, uXray: this.xray ?? 0.05, uPx: Math.max(1, this.h / 700), uDash: 52 / this.cam.cur.dist }); gl.bindVertexArray(this.sg.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.sg.n); gl.bindVertexArray(G.vao); } G.blend(null);
      let src = this.main.tex[0]; this.mips.forEach((m, i) => { G.target(m); G.use(P.down, { uSrc: src, uPxl: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); G.tri(); src = m.tex[0]; });
      G.blend('add'); for (let i = this.mips.length - 1; i > 0; i--) { G.target(this.mips[i - 1]); const t = this.mips[i].tex[0]; G.use(P.up, { uSrc: t, uPxl: [1 / t.w, 1 / t.h], uK: 0.72 }); G.tri(); } G.blend(null);
      G.target(this.ldr); G.use(P.tone, { uSrc: this.main.tex[0], uBloom: this.mips[0].tex[0], uAO: this.aoF.tex[0], uRes: [this.w, this.h], uTime: time, uExp: 1.26 * this.fade }); G.tri();
    }
    present(rect, dpr, canvasH) {
      const G = this.G, gl = G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); const x = Math.round(rect.x * dpr), y = Math.round(canvasH - (rect.y + rect.h) * dpr), w = Math.round(rect.w * dpr), h = Math.round(rect.h * dpr);
      gl.viewport(x, y, w, h); gl.scissor(x, y, w, h); G.use(this.P.fxaa, { uSrc: this.ldr.tex[0], uPxl: [1 / this.w, 1 / this.h], uOrg: [x, y], uSize: [w, h] }); G.tri(); gl.disable(gl.SCISSOR_TEST);
    }
    project(q, rect) { const v = M.apply(this.C.vp, q); return { x: (v[0] * 0.5 + 0.5) * rect.w, y: (0.5 - v[1] * 0.5) * rect.h, w: v[3] }; }

    /* ---------- 磁体 ---------- */
    buildMeshes() {
      const G = this.G, mk = (f) => { const b = new Builder(); f(b); return b.build(G); };
      /* 带剖口的环形件：[r0, r1] × [y0, y1]，正面留出 open 度的缺口，断面另用一种材质 */
      const ann = (b, r0, r1, y0, y1, m, open = 0, cap = 13) => { const o = open / 2; b.lathe([[r0, y0], [r1, y0], [r1, y1], [r0, y1]], m, { seg: 96, a0: 90 + o, a1: 450 - o }); if (open) for (const a of [90 - o, 90 + o]) { const c = cos(a * RAD), s = sin(a * RAD), q = (r, y) => [r * c, y, r * s]; b.quad(q(r0, y0), q(r1, y0), q(r1, y1), q(r0, y1), [-s, 0, c], cap); } };
      const tank = (b, r0, r1, y0, y1, m, open, liq, top) => { ann(b, r1 - 0.13, r1, y0, y1, m, open); ann(b, r0, r0 + 0.13, y0, y1, m, open); ann(b, r0, r1, y0 - 0.14, y0, m, open); ann(b, r0, r1, y1, y1 + 0.14, m, open); ann(b, r0 + 0.13, r1 - 0.13, y0, top, liq, open, liq); };
      this.mRoom = mk((b) => { b.box([0, -16.6, 0], [38, 0.6, 24], 9, { b: 0.1 }); b.box([0, 6, -22.4], [38, 23, 0.5], 6); for (const x of [-38.2, 38.2]) b.box([x, 6, 0], [0.5, 23, 24], 6); });
      this.mMagnet = mk((b) => {
        const O = 118; ann(b, 8.0, 8.3, -6.6, 11.4, 16, O); ann(b, 1.2, 8.3, 11.4, 11.8, 0, 0); ann(b, 1.2, 8.3, -7.0, -6.6, 0, 0); for (const y of [-7.0, 10.9]) ann(b, 8.3, 8.48, y, y + 0.9, 0, O);
        tank(b, 6.15, 7.4, -4.8, 9.6, 0, 108, 10, 6.4); ann(b, 5.72, 5.82, -5.2, 10.1, 0, 101); ann(b, 1.55, 5.82, -5.3, -5.2, 0, 101); ann(b, 1.55, 5.82, 10.1, 10.2, 0, 101); tank(b, 1.72, 5.35, -4.3, 9.2, 5, 94, 7, 7.6);
        ann(b, 2.25, 3.85, -2.7, 5.7, 2, 66, 2); for (const y of [-3.4, 3.9]) ann(b, 4.4, 4.85, y, y + 2.5, 2, 78, 2); ann(b, 1.02, 1.16, -7.0, 12.6, 5, 60); ann(b, 0.8, 0.95, -2.3, 5.3, 4, 52, 4);
        for (const s of [-1, 1]) { b.cyl([s * 4.3, 11.8, -0.6], [s * 4.3, 15.2, -0.6], 0.72, 16, 40); b.cyl([s * 4.3, 15.2, -0.6], [s * 4.3, 15.7, -0.6], 0.92, 0, 40); b.cyl([s * 4.3, 15.7, -0.6], [s * 4.3, 16.5, -0.6], 0.3, 4, 24); b.cyl([s * 6.1, 11.8, -3.6], [s * 6.1, 13.7, -3.6], 0.46, 5, 32); b.cyl([s * 6.1, 13.7, -3.6], [s * 6.1, 14.0, -3.6], 0.6, 0, 32); } b.cyl([0, 11.8, -6.2], [0, 13.7, -6.2], 0.46, 5, 32); b.tube(bezier([[4.3, 16.4, -0.6], [4.3, 18.6, -0.6], [8, 18.6, -8], [12, 14, -21.5]]), 0.17, 5, 12);
        ann(b, 1.16, 1.75, 11.8, 12.7, 0, 0); for (const x of [-5.7, 5.7]) for (const z of [-5.7, 5.7]) { b.cyl([x, -16, z], [x, -8.6, z], 0.95, 16, 40); b.cyl([x, -16, z], [x, -15.5, z], 1.35, 0, 40); b.cyl([x, -8.6, z], [x, -7.0, z], 0.62, 5, 32); }
        b.cyl([0, -9.6, 0], [0, 0.35, 0], 0.68, 0, 48); b.cyl([0, -11, 0], [0, -9.6, 0], 1.3, 1, 48); for (const [x, y] of [[-0.6, 1.2], [0.6, 1.2], [-0.6, 1.9], [0.6, 1.9]]) b.cyl([x * 0.55, y - 0.25, 0], [x * 0.55, y + 0.05, 0], 0.045, 4, 10); for (const y of [0.98, 1.98]) b.lathe([[0.3, y], [0.36, y], [0.36, y + 0.06], [0.3, y + 0.06]], 4, { seg: 40 });
        /* 谱仪机柜与线缆 */
        b.box([25, -6.8, -13], [4.6, 9.2, 5], 1); for (let i = 0; i < 6; i++) b.box([25, -13.6 + i * 2.7, -7.96], [3.9, 1.12, 0.12], i % 3 === 1 ? 0 : 15, { b: 0.05 }); for (let i = 0; i < 5; i++) b.box([22.2 + (i % 3) * 0.7, -13.6 + i * 2.7, -7.8], [0.16, 0.1, 0.05], 17, { b: 0.02 });
        b.tube(bezier([[0.6, -10.6, 0.4], [3, -15.4, 3], [14, -16, -2], [21, -14.5, -8]]), 0.2, 8); b.tube(bezier([[-0.6, -10.6, 0.3], [2, -16.2, 5], [15, -16, 1], [22.5, -14.8, -8]]), 0.16, 8);
      });
      this.mSample = mk((b) => { b.cyl([0, 0.75, 0], [0, 2.3, 0], 0.15, 17, 24); b.cyl([0, 2.3, 0], [0, 6.6, 0], 0.15, 11, 24); b.lathe([[0, 4.0], [0.36, 4.0], [0.62, 4.5], [0.62, 5.1], [0.3, 5.4], [0, 5.4]], 15, { open: true, seg: 40 }); b.cyl([0, 6.6, 0], [0, 7.0, 0], 0.19, 12, 24); });
      /* 探头：两组鞍形线圈，内外相互垂直 */
      const saddle = (R, H, ph, w) => { const P = [], n = 14; for (let i = 0; i <= n; i++) P.push([ph - w + (2 * w * i) / n, H]); for (let i = 0; i <= n; i++) P.push([ph + w - (2 * w * i) / n, -H]); P.push(P[0]); return P.map(([a, y]) => [R * cos(a), y, R * sin(a)]); }; this.coil = { in: [0, Math.PI].map((a) => saddle(3.7, 7.6, a, 1.02)), out: [Math.PI / 2, -Math.PI / 2].map((a) => saddle(5.4, 8.6, a, 1.0)) };
      this.mProbe = mk((b) => {
        for (const [k, r] of [['in', 0.24], ['out', 0.28]]) for (const L of this.coil[k]) { b.tube(L, r, 4, 12); const m = L[Math.floor(L.length * 0.72)]; b.tube([m, [m[0] * 1.02, -12, m[2] * 1.02], [m[0] * 0.9, -17, m[2] * 0.9]], r * 0.8, 4, 10); }
        b.lathe([[3.0, -17.6], [9.6, -17.6], [9.6, -16.6], [3.0, -16.6]], 11, { seg: 80 }); b.lathe([[3.0, 13.2], [7.6, 13.2], [7.6, 14], [3.0, 14]], 11, { seg: 80 }); for (const a of [45, 135, 225, 315]) b.cyl([6.7 * cos(a * RAD), -16.6, 6.7 * sin(a * RAD)], [6.7 * cos(a * RAD), 13.2, 6.7 * sin(a * RAD)], 0.3, 11, 20);
        b.lathe([[9.0, -24], [9.6, -24], [9.6, -17.6], [9.0, -17.6]], 0, { seg: 80 }); for (let i = 0; i < 5; i++) { const a = (i * 72 + 20) * RAD; b.cyl([5.5 * cos(a), -20.4, 5.5 * sin(a)], [5.5 * cos(a), -17.6, 5.5 * sin(a)], 1.0, i % 2 ? 4 : 0, 28); }
      });
      this.lines = fieldLines(); this.drop = 1; this.sid = this.E.P.sample;
    }
    magnet(time, dt) {
      const E = this.E, p = E.P, w = p.B / 42.577; if (this.sid !== p.sample) { this.sid = p.sample; this.drop = 0; } this.drop = Math.min(1, this.drop + dt / 2.2); const u = this.drop < 0.35 ? this.drop / 0.35 : 1 - (this.drop - 0.35) / 0.65, y = this.drop >= 1 ? 0 : 11.5 * u * u * (3 - 2 * u); this.turn = (this.turn || 0) + (p.spin && this.drop >= 1 ? dt * 14 : 0); this.on = 0.75;
      this.list.push([this.mRoom, null, 1], [this.mMagnet], [this.mSample, rotY(this.turn, [0, y, 0])]);
      if (this.view.field) for (const f of [0.18, 0.82, 0.02, 0.98]) for (const L of this.lines) { const a = Math.PI * f + Math.PI * 0, c = cos(a), s = sin(a), al = f > 0.1 && f < 0.9 ? 0.5 : 0.16; for (let i = 1; i < L.length; i++) this.seg([L[i - 1][0] * c, L[i - 1][1], L[i - 1][0] * s], [L[i][0] * c, L[i][1], L[i][0] * s], 1.1, 1.1, B0C, al); }
      if (this.view.gauss) this.ringSeg((a) => [15.5 * cos(a), -15.9, 15.5 * sin(a) * 0.98], 90, 1.8, [1.3, 0.85, 0.25], 0.8, 1); if (this.view.field) arrow3(this, [0, 7.6, 1.2], [0, 10.4, 1.2], 2.6, B0C, 1.1);
      this.lab.push({ id: 'coil', cls: 'b0', p: [2.4, 4.6, 2.2], off: [8.8, -3.4], h: `<b>超导线圈</b><span>${w.toFixed(2)} T，氢的共振频率 ${p.B} MHz</span>` }, { id: 'he', p: [3.4, 7.2, 3.0], off: [9.4, -6.6], h: '<b>液氦</b><span>4.2 K，保持超导</span>' }, { id: 'n2', p: [4.4, -2.5, 5.2], off: [6.4, 1.2], h: '<b>液氮</b><span>77 K，减少液氦蒸发</span>' },
        { id: 'shim', p: [-0.7, 4.8, 0.7], off: [-13, -5.4], h: '<b>匀场线圈</b><span>补偿磁场的微小不均匀</span>' }, { id: 'smp', cls: 'sg', p: [0, 1.5 + y, 0.2], off: [-13.4, 1.6], h: `<b>试样</b><span>${E.S.name}，${p.T} °C</span>` }, { id: 'prb', cls: 'rf', p: [-0.4, -8.4, 0.6], off: [-10, 4.2], h: `<b>探头</b><span>${p.probe === 'cryo' ? '低温探头，线圈约 20 K' : '室温探头'}</span>` });
      if (this.view.gauss) this.lab.push({ id: 'g5', p: [-12, -15.9, 9.8], off: [-2, 1.2], h: '<b>5 高斯线</b><span>心脏起搏器与铁器不得越过</span>' });
    }

    /* ---------- 探头与试样管 ---------- */
    probe(time) {
      const E = this.E, p = E.P, g = N.grad(p), L = this.list, R = 2.1, H = 13.5, e = this.C.eye, ea = Math.atan2(e[2], e[0]), nS = 30, nA = 16; L.push([this.mProbe, null, 1]); this.over = 1; this.on = 1;
      /* 液柱按当地磁场偏差着色：线圈范围 z = ±1；旋转时横向偏差被平均 */
      const dB = (y, x) => { const z = (y / H) * 1.25; return g.a * z + g.b * (z * z - 1 / 3) * 1.2 + (p.spin ? 0 : g.c * x); }, col = (d) => { const t = Math.tanh(d / 9), a = Math.abs(t), base = [0.16, 0.62, 0.66], to = t > 0 ? [1.35, 0.34, 0.36] : [0.34, 0.36, 1.45]; return base.map((v, i) => mix(v, to[i], a)); }; if (this.view.map) for (let i = 0; i < nS; i++) for (let k = 0; k < nA; k++) { const a = ea - Math.PI / 2 + (k / nA) * Math.PI, b = ea - Math.PI / 2 + ((k + 1) / nA) * Math.PI, y0 = -H + (2 * H * i) / nS, y1 = y0 + (2 * H) / nS, m = (a + b) / 2, c = col(dB((y0 + y1) / 2, cos(m))), f = 0.42 + 0.38 * Math.max(0, cos(m - ea)), A = [R * cos(a), y0, R * sin(a)], B = [R * cos(b), y0, R * sin(b)], C = [R * cos(b), y1, R * sin(b)], D = [R * cos(a), y1, R * sin(a)]; this.tri(A, B, C, c, f); this.tri(A, C, D, c, f); }
      const rt = this.C.r, q = V.norm([rt[0], 0, rt[2]]), gl = [0.75, 0.85, 0.9]; for (const s of [-1, 1]) for (const [r, al] of [[2.5, 0.8], [2.15, 0.3]]) this.seg([q[0] * r * s, -15.5, q[2] * r * s], [q[0] * r * s, 24, q[2] * r * s], 1.2, 1.2, gl, al); this.ringSeg((a) => [2.5 * cos(a), -15.5, 2.5 * sin(a)], 40, 1.2, gl, 0.7); this.ringSeg((a) => [R * cos(a), H, R * sin(a)], 40, 1.4, [0.7, 1.1, 1.15], 0.8); this.turn = (this.turn || 0) + (p.spin ? this.dt * 5 : 0); for (const s of [0, Math.PI]) { const a = this.turn + s; this.seg([2.5 * cos(a), 15, 2.5 * sin(a)], [2.5 * cos(a), 22, 2.5 * sin(a)], 2.2, 2.2, [1, 1, 1], cos(a - ea) > 0 ? 0.9 : 0.15); }
      /* 射频：内线圈为碳，外线圈为氢 */
      const act = p.nuc === 'C' ? 'in' : 'out', on = E.sw < 1 ? 1 : 0.35 + 0.35 * Math.max(0, sin(time * 1.6)), hc = p.nuc === 'C' && p.prog !== 'zggd'; for (const [k, c, al] of [[act, RFC, on], ...(hc ? [['out', [0.5, 0.6, 1.4], 0.45]] : [])]) for (const P of this.coil[k]) for (let i = 1; i < P.length; i++) this.seg(P[i - 1], P[i], 5, 5, c, al * 0.6, 2);
      if (this.view.rf) { const A = 5.6 * cos(time * 3.4), ax = act === 'in' ? [1, 0, 0] : [0, 0, 1]; for (const y of [-4.5, 0, 4.5]) arrow3(this, V.add(V.mul(ax, -A), [0, y, 0]), V.add(V.mul(ax, A), [0, y, 0]), 2.4, RFC, 0.9); arrow3(this, [-11, -7, 0], [-11, 7, 0], 3, B0C, 1); this.lab.push({ id: 'b0', cls: 'b0', p: [-11, 7, 0], off: [-6.4, -2.2], h: `<b>主磁场 B₀</b><span>${(p.B / 42.577).toFixed(2)} T，沿管轴方向</span>` }); }
      /* 沿管轴的磁场偏差曲线 */
      if (this.view.map) { const X0 = 12.5, k = 0.3; this.seg([X0, -H, 0], [X0, H, 0], 1, 1, [0.6, 0.65, 0.7], 0.7); for (const y of [-7.6, 7.6]) this.seg([X0 - 4, y, 0], [X0 + 4, y, 0], 0.8, 0.8, [0.6, 0.65, 0.7], 0.5, 1); let a = null; for (let i = 0; i <= 40; i++) { const y = -H + (2 * H * i) / 40, d = dB(y, 0), b = [X0 + clamp(d * k, -5.5, 5.5), y, 0]; if (a) this.seg(a, b, 2.2, 2.2, V.mul(col(d), 1.2), 1); a = b; } const D = Array.from({ length: 31 }, (_, i) => dB(-7.6 + (15.2 * i) / 30, 0)), sp = Math.max(...D) - Math.min(...D) + (p.spin ? 0 : 2 * Math.abs(g.c)); this.lab.push({ id: 'map', p: [X0 + clamp(dB(9, 0) * k, -5.5, 5.5), 9, 0], off: [2.6, -2.6], h: `<b>磁场偏差</b><span>线圈范围内相差 ${sp.toFixed(1)} Hz${p.spin && Math.abs(g.c) > 0.5 ? '，横向偏差由旋转平均' : ''}</span>` }); }
      this.lab.push({ id: 'tube', p: [2.5 * q[0], 18, 2.5 * q[2]], off: [4.6, -1], h: `<b>5 mm 试样管</b><span>${p.spin ? '每秒旋转 20 圈' : '不旋转'}</span>` }, { id: 'in', cls: act === 'in' ? 'rf' : '', p: [-3.7 * 0.6, -4.4, 3], off: [-13, 3.4], h: `<b>内线圈，¹³C</b><span>${N.sfo(p, 'C').toFixed(1)} MHz${act === 'in' ? '，发射脉冲并接收信号' : '，此时不用'}</span>` }, { id: 'out', cls: act === 'out' ? 'rf' : '', p: [4.6, -6, 2.8], off: [5.6, 4.6], h: `<b>外线圈，¹H</b><span>${p.B} MHz，${act === 'out' ? '发射脉冲并接收信号' : hc ? '照射氢，使碳谱去耦' : '采集时关闭'}</span>` });
    }

    /* ---------- 磁化矢量 ---------- */
    /* 各组核在旋转坐标系中的一轮实验。x′ 朝向观察者，y′ 向右，z′ 向上 */
    /* DEPT 四谱对照时，以 135° 一张作示意 */ get prog() { return this.E.quad ? 'dept135' : this.E.P.prog; }
    plan() {
      const p = this.E.P, D = N.isDept(this.prog); if (D) return [['evo', 2.2], ['theta', 1.2], ['refo', 2.2], ['acq', 4.5], ['rest', 1.6]]; if (p.prog === 't1ir') return [['inv', 2], ['wait', 3], ['pulse', 1.4], ['acq', 4.5], ['rest', 2.2]]; return [...(p.prog === 'zgpr' ? [['sat', 2.2]] : []), ['pulse', 1.6], ['acq', 5.5], ['rest', 2.4]];
    }
    bloch(time, dt) {
      const E = this.E, p = E.P, nuc = p.nuc, S = E.sites.filter((G) => G.c && !G.gone && !G.x), sel = E.site, PL = this.plan(), T = PL.reduce((a, q) => a + q[1], 0), key = [this.prog, p.fa, p.nuc, p.sample].join(); if (this.bk !== key) { this.bk = key; this.bt = 0; } this.bt = (this.bt + dt * (this.view.slow ? 0.35 : 1)) % T; let i = 0, u = this.bt; while (u > PL[i][1]) u -= PL[i++][1]; const st = PL[i][0]; u /= PL[i][1]; this.over = 1;
      const up = nuc === 'C' ? Math.max(1, ...S.map((G) => (p.prog === 'zgig' ? 1 : 1 + G.eta))) : 1, R = 8.2, k = R / up, W = (m) => [m[1] * k, m[2] * k, m[0] * k], hw = N.HW[nuc].p90, sf = N.sfo(p), sw2 = (p.sw * sf) / 2, wh = [0.55, 0.62, 0.68];
      for (const f of [(a) => [R * cos(a), 0, R * sin(a)], (a) => [R * cos(a), R * sin(a), 0], (a) => [0, R * cos(a), R * sin(a)]]) this.ringSeg(f, 72, 0.9, wh, 0.42); for (const y of [-0.5, 0.5]) this.ringSeg((a) => [R * 0.866 * cos(a), R * y, R * 0.866 * sin(a)], 60, 0.6, wh, 0.16); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832, b = ((i + 1) / 36) * 6.2832; this.tri([0, 0, 0], [R * cos(a), 0, R * sin(a)], [R * cos(b), 0, R * sin(b)], [0.25, 0.4, 0.5], 0.09); }
      for (const [q, n, o] of [[[0, 1, 0], 'z′', [0.3, -1.2]], [[1, 0, 0], 'y′', [0.3, 0]], [[0, 0, 1], 'x′', [0.2, 0.3]]]) { this.seg(V.mul(q, -R * 1.02), V.mul(q, R * 1.24), 1.1, 1.1, wh, 0.7); this.lab.push({ id: 'ax' + n, cls: 'at', p: V.mul(q, R * 1.3), off: o, bare: 1, h: `<b>${n}</b>` }); }
      const at = (G, st, u) => { // 返回 [Mx, My, Mz] 与真实时间
        const off = G.d * sf - p.o1p * sf, eq = nuc === 'C' && p.prog !== 'zgig' ? 1 + G.eta : 1, turn = clamp(off / sw2, -1, 1) * 5, R2 = 1 / G.T2 + Math.PI * ((G.w || 0) + 0.3), rel = (z, t, e = eq) => e + (z - e) * Math.exp(-t / G.T1);
        let M0 = N.steady(p, nuc, G, N.pulse(off, p.fa, hw)[2]); if (p.prog === 't1ir') { const full = 1 - Math.exp(-(p.d1 + p.aq) / G.T1); if (st === 'inv') { const m = N.pulse(0, 180 * u, hw); return [0, m[1] * full, m[2] * full]; } if (st === 'wait') return [0, 0, rel(-full, u * p.vd, 1)]; M0 = rel(-full, p.vd, 1); } if (st === 'sat') return [0, 0, 1 + (M0 - 1) * Math.min(1, u * 1.4)];
        if (st === 'pulse') { const m = N.pulse(off, p.fa * u, hw); return m.map((v) => v * M0); } const m = N.pulse(off, p.fa, hw).map((v) => v * M0), a0 = Math.atan2(m[1], m[0]), t0 = Math.hypot(m[0], m[1]); if (st === 'acq') { const t = u * p.aq, a = a0 - 2 * Math.PI * turn * u, r = t0 * Math.exp(-R2 * t); return [r * cos(a), r * sin(a), rel(m[2], t)]; } const z = rel(m[2], p.aq), t = u * p.d1, a = a0 - 2 * Math.PI * turn, r = t0 * Math.exp(-R2 * p.aq) * Math.exp(-u * 6); return [r * cos(a), r * sin(a), rel(z, t)];
      };
      const draw = (m, c, w, al) => { const e = W(m); arrow3(this, [0, 0, 0], e, w, c, al); return e; }, ms = (v) => (v < 1 ? (v * 1000).toFixed(v < 0.1 ? 1 : 0) + ' 毫秒' : v.toFixed(2) + ' 秒');
      if (N.isDept(this.prog)) {
        /* 示意：CHₙ 的碳按 n + 1 个分量散开，经 θ 脉冲后重新聚拢，符号由 n 与 θ 决定 */
        const th = +this.prog.slice(4), n = sel ? sel.nH : 0, a = n ? N.dept(n, th, sel.j || 145) / 4 : 0, f = st === 'evo' ? u : st === 'theta' ? 1 : st === 'refo' ? 1 - u : 0, L = st === 'evo' || st === 'theta' ? 0.8 : st === 'refo' ? mix(0.8, Math.abs(a), u) : Math.abs(a) * (st === 'acq' ? Math.exp(-2.2 * u) : Math.exp(-2.2)), sg = st === 'evo' || (st === 'theta' && u < 0.5) ? 1 : Math.sign(a) || 1, off = sel ? sel.d * sf - p.o1p * sf : 0, tn = st === 'acq' || st === 'rest' ? clamp(off / sw2, -1, 1) * 5 * (st === 'acq' ? u : 1) : 0; if (n) for (let m = 0; m <= n; m++) { const w = N.binom(n, m) / 2 ** n, ang = (m - n / 2) * Math.PI * f - Math.PI / 2 + (sg < 0 ? Math.PI : 0) - 2 * Math.PI * tn; draw([L * up * cos(ang), L * up * sin(ang), 0], sg < 0 ? RFC : SIG, 2 + 3 * w, 1); }
        this.lab.push({ id: 'st', cls: sg < 0 ? 'rf' : 'sg', p: [0, -R * 0.9, 0], off: [6.4, 1.6], h: `<b>${{ evo: '按 C–H 耦合散开', theta: `氢的 ${th}° 脉冲`, refo: '重新聚拢', acq: '采集', rest: '等待' }[st]}</b><span>${sel ? `${sel.kind}：${n ? `信号 ${Math.abs(a) < 0.03 ? '为零' : a > 0 ? '为正' : '为负'}` : '没有连氢，得不到转移来的磁化'}` : ''}</span>` }); return;
      }
      const lim = S.length > 9 ? S.filter((_, i) => i % Math.ceil(S.length / 9) === 0) : S; for (const G of lim) if (G !== sel) { const e = draw(at(G, st, u), [0.36, 0.46, 0.62], 1.6, 0.7); if (V.len(e) > 1.5) this.lab.push({ id: 'v' + G.k, cls: 'at', p: V.mul(e, 1.06), off: [0.2, -0.7], bare: 1, h: `<span>${G.lab}</span>` }); }
      if (!sel || !sel.c) return; const m = at(sel, st, u), e = draw(m, SIG, 4.2, 1.15), g = N.grad(p), spr = Math.hypot(g.a, g.b * 0.6, p.spin ? 0 : g.c) * (nuc === 'C' ? 0.25 : 1); if (st === 'acq' && spr > 0.15) { const t = Math.min(u * p.aq, 0.5 / spr); for (let j = -5; j <= 5; j++) if (j) { const d = (j / 5) * 2 * Math.PI * spr * t, c = cos(d), s = sin(d), q = [m[0] * c - m[1] * s, m[0] * s + m[1] * c, m[2]]; this.seg([0, 0, 0], W(q), 0.8, 1.6, SIG, 0.4); } }
      let a = null; const n = st === 'acq' ? Math.max(2, Math.ceil(u * 180)) : 20; for (let j = 0; j <= n; j++) { const b = W(at(sel, st, (u * j) / n)); if (a) this.seg(a, b, 1.4, 1.4, SIG, 0.55); a = b; } if (st === 'acq') { this.seg(e, [e[0], 0, 0], 0.9, 0.9, [1, 1, 1], 0.3, 1); this.seg([0, 0, 0], [e[0], 0, 0], 5, 5, [1.3, 0.8, 0.25], 0.7); } if (st === 'pulse' || st === 'inv') arrow3(this, [0, 0, 0], [0, 0, R * 0.62], 3, RFC, 1);
      if (up > 1.05) { this.ringSeg((a) => [k * cos(a), k * sin(a), 0], 48, 1.2, B0C, 0.55, 1); this.lab.push({ id: 'eq', cls: 'b0', p: [-k * 0.7, k * 0.7, 0], off: [-7, -3], h: '<b>平衡值</b><span>照射氢之后，碳的磁化强度超过它</span>' }); }
      const Mxy = Math.hypot(m[0], m[1]), off = sel.d * sf - p.o1p * sf, txt = { sat: ['预饱和', `照射 ${p.irr.toFixed(2)} ppm，${ms(p.d1)}`], inv: ['180° 脉冲', '磁化矢量翻到 −z′'], wait: ['等待恢复', `${ms(u * p.vd)}，Mz = ${m[2].toFixed(2)}`], pulse: [`${p.fa}° 脉冲`, `${((hw * 1e6 * p.fa) / 90).toFixed(1)} 微秒，绕 x′ 转动`], acq: ['采集', `${ms(u * p.aq)}，横向分量 ${Mxy.toFixed(2)}`], rest: ['恢复', `${ms(p.aq + u * p.d1)}，Mz = ${m[2].toFixed(2)}`] }[st]; this.lab.push({ id: 'st', cls: st === 'pulse' || st === 'inv' || st === 'sat' ? 'rf' : 'sg', p: [0, -R * 0.96, 0], off: [6.4, 1.4], h: `<b>${txt[0]}</b><span>${txt[1].replace('-', '−')}</span>` }, { id: 'vs', cls: 'sg', p: V.mul(e, 1.03), off: [2.2, -2.4], h: `<b>${sel.lab} ${E.hid ? '' : sel.kind}</b><span>偏离载频 ${Math.round(off).toLocaleString('en-US').replace('-', '−')} Hz，T₁ ${sel.T1.toFixed(1)} 秒</span>` });
    }

    /* ---------- 分子 ---------- */
    molecule(time) {
      const E = this.E, p = E.P, S = E.S, nuc = p.nuc, st = E.st, sel = E.picked; this.atoms = []; this.over = 1; if (E.hid) { const c = {}; S.f.replace(/([A-Z][a-z]?)([₀-₉]*)/g, (_, e, n) => { c[e] = n ? +[...n].map((d) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(d)).join('') : 1; }); let y = 5; for (const el in c) { for (let i = 0; i < c[el]; i++) this.ball([-8 + i * 1.5, y, 0], RAD_OF[el] * 1.5, hue(TINT[el])); this.lab.push({ id: 'c' + el, cls: 'at', p: [-9.8, y, 0], off: [-1.2, -0.6], bare: 1, h: `<b>${el}</b>` }); y -= 2.6; } this.lab.push({ id: 'unk', p: [2, y + 1, 0], off: [2, 1.4], h: `<b>${S.f}</b><span>结构未知，由谱图推断</span>` }); return; }
      const ci = sel ? sel.ci : (this.view.comp || 0) % S.c.length, c = N.compound(S.c[ci][0]), m = c.mol, P = m.P, ex = [0, 1].map((i) => Math.max(...P.map((q) => Math.abs(q[i])))), sc = Math.min(10.6 / Math.max(ex[0], 1), 7.4 / Math.max(ex[1], 1), 3.3), sy = st.sys[ci]; this.mc = c;
      let Q = P; if (sy && sy.k && c.id === 'dmf') Q = this.swing(c, P, sy.k, time); const W = (i) => V.mul(Q[i], sc), wet = p.d2o || p.sol === 'd2o' || p.sol === 'cd3od', G = E.sites.filter((g) => g.c === c && g.ci === ci && !g.x), on = new Set(sel ? (nuc === 'H' ? sel.hs : sel.at) : []);
      m.A.forEach((a, i) => { const swp = wet && a.ex; this.ball(W(i), (RAD_OF[a.el] || 0.42) * sc, swp ? [0.35, 0.45, 0.95] : hue(TINT[a.el] || '#b8bec4'), on.has(i) ? 0.55 : 0); if (on.has(i)) { const r = (RAD_OF[a.el] || 0.42) * sc * 1.5; this.dot(W(i), (r * 700) / (this.cam.cur.dist * 0.573), SIG, 0.16); } if (swp) this.lab.push({ id: 'D' + i, cls: 'at', p: W(i), off: [0.3, -0.9], bare: 1, h: '<span>D</span>' }); });
      const stick = (a, b, r, ca, cb) => { const d = V.sub(b, a), n = Math.ceil(V.len(d) / (r * 0.5)); for (let i = 0; i <= n; i++) this.ball(V.add(a, V.mul(d, i / n)), r, i * 2 < n ? ca : cb); }; for (const b of m.B) { const A = W(b.a), B = W(b.b), ca = hue(TINT[m.A[b.a].el] || '#b8bec4'), cb = hue(TINT[m.A[b.b].el] || '#b8bec4'), r = 0.1 * sc, two = b.o >= 1.5; if (!two) stick(A, B, r, ca, cb); else { const nb = m.nbr(b.a).concat(m.nbr(b.b)).find((x) => x !== b.a && x !== b.b), d = V.norm(V.sub(B, A)), z = nb !== undefined ? V.norm(V.cross(d, V.sub(W(nb), A))) : [0, 0, 1], o = V.mul(V.norm(V.cross(z, d)), 0.12 * sc); stick(V.add(A, o), V.add(B, o), r * 0.62, ca, cb); stick(V.sub(A, o), V.sub(B, o), r * 0.62, ca, cb); } }
      const cen = (L) => V.mul(L.reduce((a, i) => V.add(a, W(i)), [0, 0, 0]), 1 / L.length), near = (g) => { const L = nuc === 'H' ? g.hs : g.at; return g.m > 1 && L.length > g.n ? L.slice(0, Math.max(1, Math.round(g.n))) : L; };
      for (const g of G) { if (g.gone) continue; const L = nuc === 'H' ? g.hs : g.at; for (const i of L) this.atoms.push({ p: W(i), k: g.k }); const hot = sel && g.lab === sel.lab; for (const i of nuc === 'H' ? [L[0]] : L) this.lab.push({ id: 'g' + g.k + '.' + i, cls: 'at' + (hot ? ' hot sg' : ''), p: W(i), off: [0.45, -1.1], bare: 1, h: `<b>${g.lab}</b>` }); }
      if (sel && nuc === 'H' && sy) { const J = sy.J, i = sel.i, a = cen(near(sel)), M = []; c.HG.forEach((h, j) => { if (j !== i && Math.abs(J[i][j]) > 0.8) { const o = h.x ? null : st.H.find((q) => q.c === c && q.ci === ci && q.i === j); if (o && o.gone) return; M.push([j, J[i][j], h.x ? h.at : near(o), o ? o.lab : h.x]); } }); M.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5).forEach(([j, v, L, lb]) => { const b = cen(L), mid = V.mul(V.add(a, b), 0.5), up = V.len(mid) > 0.5 ? V.norm(mid) : [0, 1, 0], h = V.add(mid, V.mul([up[0] * 0.4, up[1] + 0.2, up[2] + 0.6], 1.5)), K = bezier([a, h, h, b], 20); for (let q = 1; q < K.length; q++) this.seg(K[q - 1], K[q], 2, 2, [1.3, 0.8, 0.25], 0.9); this.lab.push({ id: 'J' + j, cls: 'jj', p: K[10], off: [0.6, -1.8], h: `<b>J(${sel.lab},${lb}) = ${Math.abs(v).toFixed(1)} Hz</b>` }); }); }
      if (sel && nuc === 'C' && sel.nH) { const a = cen([sel.at[0]]); for (const h of m.hs[sel.at[0]]) this.seg(a, W(h), 5, 5, [0.5, 0.6, 1.4], 0.7, 2); this.lab.push({ id: 'JC', cls: 'jj', p: W(m.hs[sel.at[0]][0]), off: [1.4, -2.2], h: `<b>¹J(C,H) = ${sel.j} Hz</b>` }); }
      const nm = S.c.length > 1 ? `${ci + 1}/${S.c.length} ` : ''; this.lab.push({ id: 'nm', bare: 1, p: [0, -Math.max(2.4, ex[1] * sc) - 2.4, 0], off: [-3, 0], h: `<b>${nm}${c.name}</b><span>${sy && sy.k ? `${c.id === 'dmf' ? '酰胺键' : '椅式翻转'}每秒 ${sy.k < 10 ? sy.k.toPrecision(2) : Math.round(sy.k).toLocaleString('en-US')} 次` : c.f}${sel ? `，${sel.lab}：${sel.kind}，δ ${sel.d.toFixed(nuc === 'H' ? 2 : 1).replace('-', '−')}` : '，单击原子选中'}</span>` });
    }
    /* N,N-二甲基甲酰胺：绕 C–N 键转 180°，画面里的快慢随速率常数变化 */
    swing(c, P, k, time) {
      const m = c.mol, n = m.A.findIndex((a) => a.el === 'N'), co = m.nbr(n).find((i) => m.nbr(i).some((j) => m.A[j].el === 'O')), T = clamp(6 / (1 + Math.log10(1 + k)), 0.7, 8); this.sp = (this.sp || 0) + (k > 0.02 ? this.dt / T : 0); const f = Math.floor(this.sp), u = clamp((this.sp - f - 0.35) / 0.3, 0, 1), a = (f + u * u * (3 - 2 * u)) * Math.PI, ax = V.norm(V.sub(P[n], P[co])), cs = cos(a), sn = sin(a), mv = new Set(m.nbr(n).filter((i) => i !== co).flatMap((i) => [i, ...m.hs[i]]));
      return P.map((q, i) => { if (!mv.has(i)) return q; const v = V.sub(q, P[n]); return V.add(P[n], V.add(V.add(V.mul(v, cs), V.mul(V.cross(ax, v), sn)), V.mul(ax, V.dot(ax, v) * (1 - cs)))); });
    }
    /* 屏幕坐标下最近的原子所属的基团 */
    pick(mx, my, rect) { if (this.stage !== 'molecule' || !this.atoms) return -1; let b = -1, m = 26; for (const a of this.atoms) { const q = this.project(a.p, rect), d = Math.hypot(q.x - mx, q.y - my); if (d < m) { m = d; b = a.k; } } return b; }
  }
  /* 带箭头的矢量 */
  function arrow3(S, a, b, w, c, al) { const d = V.sub(b, a), L = V.len(d); if (L < 0.05) return; const u = V.mul(d, 1 / L), h = Math.min(1.1, L * 0.45) * (w > 3 ? 1.25 : 0.9), e = V.sub(b, V.mul(u, h * 0.8)), v = V.norm(V.cross(u, S.C.f)), s = V.mul(v, h * 0.36); S.seg(a, e, w, w, c, al); S.tri(b, V.add(V.sub(b, V.mul(u, h)), s), V.sub(V.sub(b, V.mul(u, h)), s), c, Math.min(1, al)); }
  /* 螺线管的磁力线：主线圈与反向屏蔽线圈各由一叠圆环代替，圆环的场用椭圆积分（算术几何平均法）求出 */
  function fieldLines() {
    const Y = 1.5, loops = []; for (let i = 0; i < 26; i++) for (const r of [2.6, 3.4]) loops.push([r, Y - 4.1 + (8.2 * i) / 25, 1]); for (const y of [-3.4, 3.9]) for (let i = 0; i < 8; i++) loops.push([4.6, y + (2.5 * i) / 7, -1.35]);
    const B = (r, y) => { let br = 0, by = 0; r = Math.max(r, 1e-3); for (const [a, y0, I] of loops) { const z = y - y0, A = (a + r) ** 2 + z * z, C = (a - r) ** 2 + z * z, k2 = (4 * a * r) / A; let g = 1, h = Math.sqrt(Math.max(1e-9, 1 - k2)), s = k2 / 2, p = 1, c; for (let i = 0; i < 7; i++) { c = (g - h) / 2; const t = (g + h) / 2; h = Math.sqrt(g * h); g = t; s += p * c * c; p *= 2; } const K = Math.PI / 2 / g, E = K * (1 - s), q = I / Math.sqrt(A); by += q * (K + ((a * a - r * r - z * z) / Math.max(C, 0.05)) * E); br += ((q * z) / r) * (-K + ((a * a + r * r + z * z) / Math.max(C, 0.05)) * E); } return [br, by]; };
    return [0.35, 0.9, 1.45, 2.0].map((r0) => { const half = (s) => { const L = [[r0, Y]]; let r = r0, y = Y; for (let i = 0; i < 110; i++) { const h = 0.32 * s, [a, b] = B(r, y), m = Math.hypot(a, b), r1 = r + (h / 2) * (a / m), y1 = y + (h / 2) * (b / m), [c, d] = B(Math.abs(r1), y1), n = Math.hypot(c, d); r = Math.abs(r + (h * c) / n); y += (h * d) / n; if (r > 19 || y > 21 || y < -15.6) break; L.push([r, y]); } return L; }; return [...half(-1).reverse(), ...half(1).slice(1)]; });
  }
  N.Scene = Scene; N.tint = (e) => TINT[e] || '#b8bec4';
})();
