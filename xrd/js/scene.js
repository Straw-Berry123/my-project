/* 三维场景：测角仪、晶胞、晶面反射、倒易空间、底片。
 * 测角仪以 cm 为单位，转轴为 z，衍射面为 xy；倒易空间与底片中入射束沿 +x，竖直方向为 y。 */
(function () {
  const SEM = window.SEM, X = window.XRD, S = X.shaders, { V, M, FULL_VS, clamp } = SEM, RAD = Math.PI / 180, { cos, sin } = Math;
  const ICE = [0.42, 0.66, 1.3], AMB = [1.3, 0.62, 0.16], VIO = [0.95, 0.55, 1.35], GRY = [0.62, 0.68, 0.76], R = X.R / 10;
  const mix = (a, b, t) => a + (b - a) * t, neg = (s) => String(s).replace('-', '−'), hue = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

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
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), rotZ = (d, t = [0, 0, 0]) => { const c = cos(d * RAD), s = sin(d * RAD); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, ...t, 1]); }, rotX = (d) => { const c = cos(d * RAD), s = sin(d * RAD); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }, move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

  class Camera {
    constructor() { this.goal = { az: -0.3, el: 0.12, dist: 80, tx: 0, ty: 0, tz: 0 }; this.cur = { ...this.goal, dist: 120, az: -0.8 }; this.fov = 32 * RAD; this.pan = this.panGoal = this.rise = this.riseGoal = 0; this.rate = 3.2; }
    update(dt) { const k = 1 - Math.exp(-dt * this.rate); for (const i in this.goal) this.cur[i] += (this.goal[i] - this.cur[i]) * k; this.pan += (this.panGoal - this.pan) * k; this.rise += (this.riseGoal - this.rise) * k; }
    matrices(aspect) {
      const c = this.cur, ce = cos(c.el), wide = aspect < 1.2 ? 1.2 / aspect : 1, th = Math.tan(this.fov / 2) * wide, near = 0.8, far = 420, s = -this.pan * c.dist * th * aspect, at = [c.tx + s * cos(c.az), c.ty - this.rise * c.dist * th, c.tz - s * sin(c.az)], eye = [at[0] + c.dist * ce * sin(c.az), at[1] + c.dist * sin(c.el), at[2] + c.dist * ce * cos(c.az)];
      const f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f); return { eye, f, r, u, tan: [th * aspect, th], vp: M.mul(M.perspective(2 * Math.atan(th), aspect, near, far), M.lookAt(eye, at, [0, 1, 0])), near, far };
    }
  }

  /* 原子的颜色与示意半径（Å） */
  const TINT = { H: '#e9edf0', B: '#e8a88a', C: '#7d868c', N: '#6d8df0', O: '#e8584a', F: '#9be070', Na: '#b28cf2', Mg: '#8fd46a', Al: '#b9bfcc', Si: '#e6c48c', P: '#f09a3e', S: '#ecd548', Cl: '#66d86c', K: '#a678e0', Ca: '#74cf6e', Ti: '#b8c0cc', Cr: '#8a9ce0', Mn: '#a884d0', Fe: '#e07a48', Co: '#ee90a4', Ni: '#5fd08a', Cu: '#e0905a', Zn: '#8a90c4', Ga: '#c69494', Ge: '#74a0a0', As: '#c48ae8', Sr: '#5ee06a', Y: '#94e8e8', Zr: '#94d8dc', Mo: '#60b8b8', Ag: '#cfd4dc', Sn: '#8a9aa0', Cs: '#8c5ac0', Ba: '#4cc860', La: '#74c8f0', Ce: '#f4f0b8', W: '#4aa0d8', Pt: '#c8ccd8', Au: '#f4cc48', Pb: '#7c828e' };
  X.tint = (e) => TINT[e] || '#b8bec4'; const BIG = { O: 0.62, F: 0.6, Cl: 0.78, S: 0.74, C: 0.42, H: 0.26, N: 0.5, B: 0.42, Cs: 0.95, Ba: 0.85, La: 0.85, Sr: 0.8, K: 0.85, Ca: 0.7, Na: 0.55, Li: 0.42, P: 0.46, Si: 0.6 }; X.radius = (e) => BIG[e] || 0.64;

  class Scene {
    constructor(G, lab) {
      this.G = G; this.E = lab; this.cam = new Camera(); this.view = { beam: true, labels: true, circle: false, cones: false, ext: false }; this.stage = 'gonio'; this.fade = 1; this.scale = 1; this.hot = null; this.spin = 0; const P = (n, v, f) => G.program(n, v, f);
      this.P = { bg: P('bg', FULL_VS, S.FS_BG), mesh: P('mesh', SEM.VS_MESH, S.FS_MESH), ball: P('ball', S.VS_BALL, S.FS_BALL), tri: P('tri', S.VS_TRI, S.FS_TRI), sheet: P('sheet', S.VS_SHEET, S.FS_SHEET), seg: P('segments', SEM.VS_SEG, SEM.FS_SEG), depth: P('depth', S.VS_DEPTH, S.FS_DEPTH), ao: P('ao', FULL_VS, S.FS_AO), down: P('down', FULL_VS, SEM.FS_DOWN), up: P('up', FULL_VS, SEM.FS_UP), tone: P('tone', FULL_VS, S.FS_TONE), fxaa: P('fxaa', FULL_VS, SEM.FS_FXAA) };
      const L = V.norm([-0.56, 0.7, 0.44]), h = 36; this.SM = M.mul(new Float32Array([1 / h, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / 90, 0, 0, 0, -90 / 90, 1]), M.lookAt(V.add(V.mul(L, 90), [0, 2, -4]), [0, 2, -4], [0, 1, 0])); this.shTex = G.texture(2048, 2048, 'R32F'); this.shFbo = G.fbo([this.shTex], { depth: true });
      this.buildMeshes(); this.buildBuffers(); this.lab = [];
    }

    buildMeshes() {
      const G = this.G, Z = [0, 0, 1], mk = (f) => { const b = new Builder(); f(b); return b.build(G); }, ring = (b, r0, r1, z0, z1, m, seg = 96) => b.lathe([[r0, 0], [r1, 0], [r1, z1 - z0], [r0, z1 - z0]], m, { xf: frame([0, 0, z0], Z), seg });
      this.mRoom = mk((b) => { b.box([0, -16.6, 0], [35, 0.6, 19], 9, { b: 0.2 }); b.box([0, 6, -19.4], [35, 23, 0.5], 6); for (const x of [-35.2, 35.2]) b.box([x, 6, 0], [0.5, 23, 19], 6); for (const x of [-22, 22]) b.box([x, 6, -18.7], [0.12, 22, 0.12], 1); for (const y of [-6, 18]) b.box([0, y, -18.7], [34, 0.12, 0.12], 1); });
      this.mBase = mk((b) => {
        b.lathe([[0, 0], [13.4, 0], [13.4, 6.6], [13, 7], [0, 7]], 1, { xf: frame([0, 0, -18.8], Z), open: true, seg: 120 }); ring(b, 9.6, 12.3, -11.8, -11.3, 7, 144); b.box([0, -11.5, -14.6], [8.5, 5, 3.6], 1); b.box([0, -15.4, -12], [11, 0.7, 7], 0);
        b.lathe([[0, 0], [4.5, 0], [4.5, 3.6], [4.1, 4], [0, 4]], 0, { xf: frame([0, 0, -11.8], Z), open: true, seg: 72 }); for (let i = 0; i < 6; i++) { const a = i * 60 * RAD; b.cyl([3.3 * cos(a), 3.3 * sin(a), -7.9], [3.3 * cos(a), 3.3 * sin(a), -7.5], 0.32, 5, 20); }
        b.box([0, -4.1, -4.6], [1.7, 0.6, 4.6], 0); b.box([0, -4.1, 0.3], [2.6, 0.45, 2.4], 1); b.cyl([0, -3.7, 0], [0, -1.6, 0], 1.0, 5); b.cyl([0, -4.7, 0.2], [0, -5.6, 0.2], 1.3, 4, 48);
        b.box([27.5, -12.9, -12.5], [4.6, 3.1, 4.6], 15); for (let i = 0; i < 4; i++) b.box([27.5, -14.7 + i * 1.1, -7.8], [3.6, 0.16, 0.1], 0, { b: 0.03 }); b.box([-28.5, -13.4, -12], [4, 2.6, 5], 15); b.box([-28.5, -12.8, -6.9], [2.4, 0.5, 0.1], 12, { b: 0.03 });
      });
      // 光管臂：基准位置朝 −x
      this.mTube = mk((b) => {
        ring(b, 7.1, 9.4, -11.2, -9.6, 0); b.box([-15.6, 0, -9.3], [8.8, 1.5, 0.8], 1); b.box([-20.2, -0.6, -5.4], [1.7, 1.5, 3.2], 0);
        b.cyl([-20.5, -9.6, 0], [-20.5, 2.0, 0], 2.45, 0, 64); for (const y of [-7.8, -3.4]) b.lathe([[2.45, y], [2.8, y], [2.8, y + 0.6], [2.45, y + 0.6]], 4, { xf: frame([-20.5, 0, 0], [0, 1, 0]), seg: 64 }); b.cyl([-20.5, 2.0, 0], [-20.5, 2.9, 0], 1.7, 1, 48); b.cyl([-20.5, -11.4, 0], [-20.5, -9.6, 0], 1.9, 11, 48); b.cyl([-20.5, -12.6, 0], [-20.5, -11.4, 0], 1.3, 8);
        b.lathe([[0, 0], [0.8, 0]], 17, { xf: frame([-18.02, 0, 0], [1, 0, 0]), open: true }); b.lathe([[0.8, -0.1], [1.15, -0.1], [1.15, 0.12], [0.8, 0.12]], 4, { xf: frame([-18.0, 0, 0], [1, 0, 0]) }); b.k = 1; b.box([-20.5, -1.4, 2.42], [0.75, 0.55, 0.06], 12, { b: 0.02 }); b.k = 0;
        b.tube(bezier([[-20.5, -12.4, 0], [-20.5, -15, -2], [-14, -13, -8], [-9.5, -5, -9.2]]), 0.42, 8); for (const [z, m] of [[0.7, 15], [-0.7, 12]]) b.tube(bezier([[-20.5 + z, 2.8, z], [-21, 5.5, z], [-17, 5, -6], [-12, 1.2, -8.6]]), 0.2, m, 10);
        for (const s of [-1, 1]) { b.box([-16.5, s * 1.35, 0], [0.75, 0.8, 1.6], 1); b.box([-16.5, 0, s * 1.35], [0.75, 0.6, 0.25], 1); } b.box([-13.2, -1.75, 0], [4.2, 0.28, 1.3], 0); b.box([-13.2, -1.75, -4.8], [1.1, 0.28, 3.8], 0); soller(b, -13.6); slitFrame(b, -10.2);
      });
      // 探测器臂：基准位置朝 +x
      this.mArm = mk((b) => { ring(b, 4.8, 6.9, -11.2, -9.6, 0); b.box([15.4, 0, -9.3], [8.9, 1.4, 0.8], 1); b.box([15.4, -1.75, 0], [6.2, 0.28, 1.3], 0); b.box([15.4, -1.75, -4.8], [1.1, 0.28, 3.8], 0); slitFrame(b, 10.2); soller(b, 14.6); slitFrame(b, R); for (const s of [-1, 1]) b.box([10.2, s * 0.62, 0], [0.09, 0.5, 0.95], 5, { b: 0.02 }); });
      function soller(b, x) { for (const s of [-1, 1]) { b.box([x, s * 0.72, 0], [1.3, 0.1, 0.92], 1, { b: 0.03 }); b.box([x, 0, s * 0.86], [1.3, 0.72, 0.08], 1, { b: 0.03 }); } for (let i = -6; i <= 6; i++) b.box([x, 0, i * 0.12], [1.22, 0.62, 0.012], 5, { b: 0.001 }); }
      function slitFrame(b, x) { for (const s of [-1, 1]) { b.box([x, s * 1.35, 0], [0.22, 0.28, 1.45], 0, { b: 0.05 }); b.box([x, 0, s * 1.25], [0.22, 1.1, 0.2], 0, { b: 0.05 }); } }
      this.mBlade = [1, -1].map((s) => mk((b) => b.box([0, s * 0.55, 0], [0.08, 0.55, 1.0], 5, { b: 0.02 })));
      this.mFoil = mk((b) => { b.box([0, 0, 0], [0.03, 0.62, 0.92], 16, { b: 0.005 }); for (const s of [-1, 1]) { b.box([0, s * 0.72, 0], [0.12, 0.1, 1.05], 1, { b: 0.03 }); b.box([0, 0, s * 1.0], [0.12, 0.72, 0.08], 1, { b: 0.03 }); } });
      this.mPoint = mk((b) => { b.lathe([[0, 0], [0.9, 0]], 17, { xf: frame([0.02, 0, 0], [-1, 0, 0]), open: true }); b.cyl([0.0, 0, 0], [1.6, 0, 0], 1.25, 0, 48); b.cyl([1.6, 0, 0], [6.4, 0, 0], 1.55, 1, 56); b.cyl([6.4, 0, 0], [7.0, 0, 0], 1.0, 0, 32); for (const z of [-0.4, 0.4]) b.cyl([7.0, 0, z], [7.7, 0, z], 0.22, 4, 18); b.tube(bezier([[7.6, 0, 0.4], [10, 0, 0.6], [9, -5, -3], [3, -3, -8.8]]), 0.16, 8, 10); });
      this.mPsd = mk((b) => { b.box([1.5, 0, 0], [1.4, 2.0, 1.9], 0, { b: 0.18 }); b.box([0.07, 0, 0], [0.03, 1.35, 0.9], 17, { b: 0.005 }); for (const s of [-1, 1]) b.box([0.1, s * 1.5, 0], [0.12, 0.14, 1.2], 1, { b: 0.03 }); for (let i = 0; i < 6; i++) b.box([3.15, -1.5 + i * 0.6, 0], [0.35, 0.09, 1.7], 1, { b: 0.02 }); b.tube(bezier([[3.2, -1.2, 0.8], [6, -1, 1], [6, -5, -3], [1, -3, -8.8]]), 0.2, 8, 10); });
      this.mMono = mk((b) => { b.box([0, -0.62, 0], [1.1, 0.35, 0.95], 1, { b: 0.05 }); const n = 8, r = 14; for (let i = 0; i < n; i++) { const a0 = (i / n - 0.5) * 0.14, a1 = ((i + 1) / n - 0.5) * 0.14, p = (a) => [r * sin(a), r - r * cos(a) - 0.2]; const [x0, y0] = p(a0), [x1, y1] = p(a1); b.quad([x0, y0, -0.8], [x1, y1, -0.8], [x1, y1, 0.8], [x0, y0, 0.8], [0, 1, 0], 2); } });
      this.mHolder = mk((b) => b.lathe([[1.22, -0.22], [1.22, 0], [2.5, 0], [2.5, -0.45], [0, -0.45]], 0, { open: true, seg: 72 }).lathe([[0, -1.6], [1.6, -1.6], [1.6, -0.45]], 1, { open: true, seg: 48 })); this.mPowder = mk((b) => b.lathe([[1.22, -0.02], [0, -0.02]], 14, { open: true, seg: 64 })); this.mSolid = mk((b) => b.box([0, -0.12, 0], [1.02, 0.12, 0.9], 10, { b: 0.03 }));
      // 底片装置
      this.mCam = mk((b) => {
        b.lathe([[0.16, 0], [0.42, 0], [0.42, 6.4], [0.16, 6.4]], 5, { xf: frame([-8.4, 0, 0], [1, 0, 0]), seg: 40 }); b.lathe([[0.42, 0.2], [0.9, 0.2], [0.9, 1.0], [0.42, 1.0]], 1, { xf: frame([-8.4, 0, 0], [1, 0, 0]), seg: 48 }); b.cyl([0, -9.6, 0], [0, -4.0, 0], 0.62, 0); b.cyl([0, -4.0, 0], [0, -3.2, 0], 1.1, 1, 48); for (const [y, w] of [[-2.8, 1.0], [-2.1, 0.78]]) { b.box([0, y, 0], [w, 0.3, 0.42], 0); b.cyl([w, y, 0], [w + 0.35, y, 0], 0.16, 4, 16); } b.cyl([0, -1.8, 0], [0, -0.3, 0], 0.09, 4, 14);
      });
      this.mPlate = mk((b) => { for (const s of [-1, 1]) { b.box([6.05, s * 6.2, 0], [0.18, 0.2, 6.4], 1); b.box([6.05, 0, s * 6.2], [0.18, 6.0, 0.2], 1); } b.cyl([6.05, -9.6, 0], [6.05, -6.4, 0], 0.4, 0); b.cyl([5.4, 0, 0], [5.9, 0, 0], 0.26, 4, 24); });
      this.mDrum = mk((b) => { for (const y of [-6.2, 6.0]) b.lathe([[5.7, y], [5.95, y], [5.95, y + 0.2], [5.7, y + 0.2]], 1, { seg: 96 }); });
    }

    buildBuffers() {
      const G = this.G, gl = G.gl, mk = (max, lay, inst) => { const st = lay.reduce((a, b) => a + b, 0), o = { vao: gl.createVertexArray(), buf: gl.createBuffer(), d: new Float32Array(max * st), n: 0, max, st }; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); gl.bufferData(gl.ARRAY_BUFFER, o.d.byteLength, gl.DYNAMIC_DRAW); let q = 0; lay.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, q * 4); if (inst) gl.vertexAttribDivisor(i, 1); q += n; }); gl.bindVertexArray(G.vao); return o; };
      this.sg = mk(5200, [3, 3, 2, 4, 1], true); this.bl = mk(9000, [4, 4], true); this.tr = mk(9000, [3, 4], false);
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
      this.sg.n = this.tr.n = this.bl.n = 0; this.list = []; this.sheet = null; this.lab = []; this.fog = [C.near + this.cam.cur.dist, C.near + this.cam.cur.dist * 1.6]; this.over = 0; this[this.stage](time);
      G.blend(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      G.target(this.shFbo); gl.clearColor(1, 1, 1, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (this.list.length) { G.use(P.depth, { uVP: this.SM }); for (const [m, x, no] of this.list) if (!no) { G.set(P.depth, 'uModel', x || ID); G.drawMesh(m); } }
      G.target(this.main); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (this.list.length) { const s = this.look(); G.use(P.mesh, { uShadow: this.shTex, uSM: this.SM, uSamp: s, uFoil: FOIL[X.targets[this.E.P.target].filter] || [0.5, 0.5, 0.5], uOn: 1, ...cu }); for (const [m, x] of this.list) { G.set(P.mesh, 'uModel', x || ID); G.drawMesh(m); } }
      const up = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.d, 0, b.n * b.st); };
      if (this.bl.n) { up(this.bl); G.use(P.ball, { ...cu, uFog: this.fog }); gl.bindVertexArray(this.bl.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.bl.n); gl.bindVertexArray(G.vao); }
      G.use(P.bg, cu); G.tri(); gl.disable(gl.DEPTH_TEST); G.target(this.aoF); G.use(P.ao, { uDepth: this.main.tex[1], uPxl: [1 / this.aoF.w, 1 / this.aoF.h], ...cu }); G.tri();
      G.target(this.fx); const fx = { uDepth: this.main.tex[1], uXray: 0.05, ...cu }, sheet = (side) => { const s = this.sheet; G.blend('over'); G.use(P.sheet, { ...fx, uXray: 0, uImg: s.tex, uGeo: s.geo, uCyl: s.cyl, uSide: side }); gl.drawArrays(gl.TRIANGLES, 0, 576); };
      if (this.sheet) sheet(1);
      if (this.tr.n) { up(this.tr); G.blend('over'); G.use(P.tri, { ...fx, uXray: this.over ? 0.18 : 0.04, uOver: this.over }); gl.bindVertexArray(this.tr.vao); gl.drawArrays(gl.TRIANGLES, 0, this.tr.n); gl.bindVertexArray(G.vao); }
      if (this.sg.n) { G.blend('add'); up(this.sg); G.use(P.seg, { ...fx, uXray: this.xray ?? 0.05, uPx: Math.max(1, this.h / 700), uDash: 52 / this.cam.cur.dist }); gl.bindVertexArray(this.sg.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.sg.n); gl.bindVertexArray(G.vao); } if (this.sheet && this.sheet.cyl) sheet(0); G.blend(null);
      let src = this.main.tex[0]; this.mips.forEach((m, i) => { G.target(m); G.use(P.down, { uSrc: src, uPxl: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); G.tri(); src = m.tex[0]; });
      G.blend('add'); for (let i = this.mips.length - 1; i > 0; i--) { G.target(this.mips[i - 1]); const t = this.mips[i].tex[0]; G.use(P.up, { uSrc: t, uPxl: [1 / t.w, 1 / t.h], uK: 0.72 }); G.tri(); } G.blend(null);
      G.target(this.ldr); G.use(P.tone, { uSrc: this.main.tex[0], uBloom: this.mips[0].tex[0], uAO: this.aoF.tex[0], uRes: [this.w, this.h], uTime: time, uExp: 1.26 * this.fade }); G.tri();
    }
    present(rect, dpr, canvasH) {
      const G = this.G, gl = G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); const x = Math.round(rect.x * dpr), y = Math.round(canvasH - (rect.y + rect.h) * dpr), w = Math.round(rect.w * dpr), h = Math.round(rect.h * dpr);
      gl.viewport(x, y, w, h); gl.scissor(x, y, w, h); G.use(this.P.fxaa, { uSrc: this.ldr.tex[0], uPxl: [1 / this.w, 1 / this.h], uOrg: [x, y], uSize: [w, h] }); G.tri(); gl.disable(gl.SCISSOR_TEST);
    }
    project(q, rect) { const v = M.apply(this.C.vp, q); return { x: (v[0] * 0.5 + 0.5) * rect.w, y: (0.5 - v[1] * 0.5) * rect.h, w: v[3] }; }
    /* 试样外观：金属块按本色反光，其余按粉末 */
    look() { const s = this.E.S, id = s.c[0] ? s.c[0][0] : 'glass', solid = SOLID.includes(s.id); return [...(COLOR[s.id] || COLOR[id] || [0.78, 0.78, 0.75]), solid ? 0.3 : 0.9]; }

    /* ---------- 测角仪 ---------- */
    gonio() {
      const E = this.E, p = E.P, T = X.targets[p.target], tt = E.at, th = tt / 2, c = cos(th * RAD), s = sin(th * RAD), psd = p.det === 'psd', mono = p.filter === 'mono', at = (m, q) => M.apply(m, q).slice(0, 3), mt = rotZ(-th), md = rotZ(th), L = this.list, sh = (m, x, y) => M.mul(m, move(x, y, 0));
      L.push([this.mRoom, null, 1], [this.mBase], [this.mTube, mt], [this.mArm, md]); const g = Math.max(0.03, 0.148 * p.ds) * 0.75, gr = clamp((psd ? 0.6 : p.rs) * 0.35, 0.03, 0.5); this.mBlade.forEach((m, i) => { const q = i ? -1 : 1; L.push([m, sh(mt, -10.2, q * g)], [m, sh(md, R, q * gr)]); });
      if (p.filter === 'beta') L.push([this.mFoil, sh(md, 12.3, 0)]); const m2 = 2 * Math.asin(T.am / 6.708) / RAD;
      if (mono) { const at0 = M.mul(sh(md, 22.4, 0), rotZ(m2 / 2)); L.push([this.mMono, at0], [this.mPoint, M.mul(M.mul(sh(md, 22.4, 0), rotZ(m2)), move(3.6, 0, 0))]); } else L.push([psd ? this.mPsd : this.mPoint, sh(md, R + 0.5, 0)]);
      const tilt = M.mul(move(0, clamp(p.h, -0.6, 0.6) * 0.9, 0), rotX(E.psi || 0)); L.push([this.mHolder, tilt], [SOLID.includes(E.S.id) ? this.mSolid : this.mPowder, tilt]);
      // 光路：发散束 → 试样 → 会聚到接收狭缝
      const F = [-R * c, R * s, 0], D = [R * c, R * s, 0], lit = (20 * R * sin((p.ds / 2) * RAD)) / Math.max(0.02, s), half = Math.min(1, lit / 20), pat = E.pat, i = clamp(Math.round((tt - p.start) / p.step), 0, pat.x.length - 1), y = pat.y[i], sig = clamp(Math.log10(1 + y / Math.max(0.3, pat.bg[i] + pat.amo[i])) / 2.2, 0, 1); this.sig = y;
      if (this.view.beam) {
        for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) { const f = [F[0], F[1], z], d = [D[0], D[1], z], a = [-half, 0.02, z], b = [half, 0.02, z]; this.tri(f, a, b, ICE, 0.13); this.tri(d, a, b, AMB, 0.05 + 0.22 * sig); if (Math.abs(z) !== 0.25) for (const q of [a, b]) { this.seg(f, q, 0.8, 0.8, ICE, 0.34, 2); this.seg(q, d, 0.8, 0.8, AMB, 0.10 + 0.5 * sig, 2); } }
        if (mono) { const q = at(md, [22.4, 0, 0]), e = at(M.mul(sh(md, 22.4, 0), rotZ(m2)), [3.6, 0, 0]); this.seg(D, q, 1, 2.6, AMB, 0.16 + 0.5 * sig, 2); this.seg(q, e, 2.6, 1, AMB, 0.16 + 0.5 * sig, 2); } this.dot(F, 5, ICE, 1.2); this.dot(D, 2 + 6 * sig, AMB, 0.4 + 0.9 * sig);
      }
      if (this.view.circle && s > 0.03) { const r = R / (2 * s), a0 = Math.PI + Math.asin(clamp((F[1] - r) / r, -1, 1)) * -1, n = 80; let q = null; const full = r < 40; for (let k = 0; k <= n; k++) { const a = full ? (k / n) * 2 * Math.PI : -Math.PI / 2 + ((k / n) * 2 - 1) * 1.15 * Math.asin(Math.min(1, (R * c) / r)), v = [r * cos(a), r + r * sin(a), 0]; if (q) this.seg(q, v, 1.1, 1.1, [0.55, 1.1, 0.75], 0.75, 1); q = v; } this.lab.push({ id: 'foc', p: [R * 0.5 * c, r - Math.sqrt(Math.max(0, r * r - (R * 0.5 * c) ** 2)), 0], off: [3, 3.6], h: `<b>聚焦圆</b><span>半径 ${(r * 10).toFixed(0)} mm，随 θ 增大而缩小</span>` }); }
      if (this.view.cones) { // 以入射方向为轴的衍射圆锥
        const u = [c, -s, 0], e1 = [s, c, 0], e2 = [0, 0, 1], rf = pat.refl.filter((r) => r.I > 0).sort((a, b) => b.I - a.I).slice(0, 7), L0 = 15; for (const r of rf) { const a = cos(r.x * RAD), b = sin(r.x * RAD), pt = (f) => [0, 1, 2].map((j) => L0 * (a * u[j] + b * (cos(f) * e1[j] + sin(f) * e2[j]))), on = Math.abs(r.x - tt) < 0.4, w = Math.sqrt(r.I / rf[0].I); this.ringSeg(pt, 64, on ? 2.2 : 1.1, AMB, on ? 1.2 : 0.22 + 0.4 * w); for (let k = 0; k < 16; k++) this.seg([0, 0, 0], pt((k / 16) * 6.2832), 0.6, 0.6, AMB, on ? 0.4 : 0.06 + 0.10 * w); } this.seg([0, 0, 0], V.mul(u, 15), 1, 1, ICE, 0.5, 1);
      }
      const nf = (v) => (v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 10 ? v.toFixed(0) : v.toFixed(1));
      this.lab.push({ id: 'tube', cls: 'bf', p: at(mt, [-20.5, -11.4, 1]), off: [-1.4, 1.9], h: `<b>X 射线管</b><span>${T.name}靶，${p.kv} kV × ${p.ma} mA</span>` }, { id: 'ds', p: at(mt, [-10.2, 1.6, 1.2]), off: [1.2, -5.2], h: `<b>发散狭缝</b><span>${p.ds}°，照射长度 ${lit.toFixed(lit < 9.95 ? 1 : 0)} mm${lit > 20.4 ? '，超出试样' : ''}</span>` },
        { id: 'smp', p: [1.4, 0, 2], off: [2.4, 7.0], h: `<b>试样</b><span>${E.S.name}${p.h ? `，偏高 ${neg(p.h.toFixed(2))} mm` : ''}</span>` }, { id: 'sol', p: at(md, [14.6, -1.9, 1]), off: [2.6, 2.6], h: `<b>索拉狭缝</b><span>限制轴向发散</span>` },
        ...(p.filter === 'beta' ? [{ id: 'fil', p: at(md, [12.3, 0.9, 1]), off: [-4.4, -4.6], h: `<b>${T.filter} 滤片</b><span>滤除 Kβ</span>` }] : mono ? [{ id: 'mono', p: at(md, [22.4, -0.6, 0.6]), off: [1.4, 3.4], h: `<b>石墨单色器</b><span>只反射 Kα</span>` }] : []),
        { id: 'det', cls: 'df', p: at(md, mono ? [27, 2.6, 1] : [R + 2, psd ? 2 : 1.4, 1]), off: [0.6, -3.6], h: `<b>${psd ? '阵列探测器' : '闪烁计数器'}</b><span>2θ = ${tt.toFixed(2)}°，${nf(y)} 计数/秒</span>` });
    }

    /* ---------- 晶胞 ---------- */
    noCrystal(r = 5.2) { // 非晶：短程有序、长程无序的原子团
      if (!this.rand) { const u = X.rng(5), L = []; let g = 0; while (L.length < 420 && g++ < 60000) { const q = [u() * 2 - 1, u() * 2 - 1, u() * 2 - 1]; if (V.len(q) > 1) continue; if (L.some((z) => V.len(V.sub(z, q)) < 0.155)) continue; L.push(q); } this.rand = L; } const el = this.E.S.a[0] ? Object.keys(X.amorph[this.E.S.a[0][0]].comp) : ['Si']; this.rand.forEach((q, i) => { const e = el[i % 3 && el.length > 1 ? 1 : 0]; this.ball(V.mul(q, r), 0.3, hue(X.tint(e))); });
      this.lab.push({ id: 'am', p: [2.6, 3.4, 1], off: [4, -2.6], h: '<b>非晶</b><span>近邻距离大致确定，但没有周期，因而没有晶面</span>' });
    }
    cell() {
      const E = this.E, c = E.crystal, h = E.P.hkl; if (!c) return this.noCrystal(); const [ca, cb, cc] = c.cell, ctr = c.cart([0.5, 0.5, 0.5]), far = Math.max(...[[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]].map((f) => V.len(V.sub(c.cart(f), ctr)))), sc = Math.min(8.4 / Math.max(ca, cb, cc) ** 0.75 / Math.min(ca, cb, cc) ** 0.25, 7.4 / far), W = (f) => { const q = V.sub(c.cart(f), ctr); return [q[0] * sc, q[2] * sc, -q[1] * sc]; }; this.over = 1;
      const key = E.P.sample + 'c'; if (this.ck !== key) { // 晶胞内及边界上的全部原子
        this.ck = key; const L = []; for (const s of c.sites) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const f = [s.p[0] + i, s.p[1] + j, s.p[2] + k]; if (f.every((v) => v > -1e-3 && v < 1 + 1e-3)) { const o = L.find((q) => V.len(V.sub(q.f, f)) < 1e-3); if (o) { if (s.occ > o.occ) o.el = s.el; } else L.push({ f, el: s.el, occ: s.occ, w: W(f) }); } } let dm = Infinity; const D = (a, b) => V.len(V.sub(c.cart(a.f), c.cart(b.f))); for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) dm = Math.min(dm, D(L[i], L[j]) || dm);
        const B = []; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) if (D(L[i], L[j]) < 1.16 * dm) B.push([L[i].w, L[j].w]); this.cl = { L, B: B.length <= 3.4 * L.length && L.length < 90 ? B : [] };
      }
      for (const a of this.cl.L) this.ball(a.w, X.radius(a.el) * sc * 0.62, hue(X.tint(a.el))); for (const [a, b] of this.cl.B) this.seg(a, b, 1.3, 1.3, GRY, 0.42);
      const o = [0, 1, 2].map((i) => (h[i] < 0 ? 1 : 0)), ax = ['a', 'b', 'c']; for (let i = 0; i < 3; i++) for (const u of [0, 1]) for (const v of [0, 1]) { const f = [0, 0, 0], q = [0, 0, 0]; f[(i + 1) % 3] = q[(i + 1) % 3] = u; f[(i + 2) % 3] = q[(i + 2) % 3] = v; q[i] = 1; const on = f[(i + 1) % 3] === o[(i + 1) % 3] && f[(i + 2) % 3] === o[(i + 2) % 3]; this.seg(W(f), W(q), on ? 2 : 1, on ? 2 : 1, on ? [0.95, 1, 1.1] : GRY, on ? 0.95 : 0.55); }
      for (let i = 0; i < 3; i++) { const f = o.slice(); f[i] = 1 - f[i]; const e = o.slice(); e[i] = o[i] ? -0.2 : 1.2; this.seg(W(f), W(e), 1.4, 0.4, [0.95, 1, 1.1], 0.7); this.lab.push({ id: ax[i], cls: 'ax', p: W(e), off: [0.35, -0.7], bare: 1, h: `<b>${ax[i]}</b>` }); } this.dot(W(o), 5, [1, 1, 1], 0.9);
      if (!h.some(Boolean)) return; const n0 = h[0] * o[0] + h[1] * o[1] + h[2] * o[2], val = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => h[0] * i + h[1] * j + h[2] * k - n0))), lo = Math.min(...val), hi = Math.max(...val), d = c.d(h); let main = null;
      for (let m = lo; m <= hi; m++) { const Q = slice(h, m + n0); if (Q.length < 3) continue; const P = Q.map(W), on = m === 1; this.poly(P, VIO, on ? 0.30 : m === 0 ? 0.09 : 0.12); P.forEach((q, i) => this.seg(q, P[(i + 1) % P.length], on ? 2.2 : 1, on ? 2.2 : 1, VIO, on ? 1.1 : 0.42)); if (on) main = Q; }
      if (main) { const m = main.reduce((a, q) => V.add(a, q), [0, 0, 0]).map((v) => v / main.length), g = c.g(h), gl = V.len(g), nW = [g[0] / gl, g[2] / gl, -g[1] / gl], a = W(m); this.seg(a, V.add(a, V.mul(nW, 2.6)), 2, 1, VIO, 0.9); this.lab.push({ id: 'pl', cls: 'pl', p: V.add(a, V.mul(nW, 2.6)), off: [3.6, -2.6], h: `<b>(${X.hkl(h)}) 晶面</b><span>面间距 d = ${(d / 10).toFixed(4)} nm</span>` }); for (let i = 0; i < 3; i++) if (h[i]) { const f = o.slice(); f[i] += 1 / h[i]; const w = W(f); this.dot(w, 6, VIO, 1.3); if (Math.abs(h[i]) > 1) this.lab.push({ id: 'i' + i, cls: 'pl', p: w, off: [0.5, 0.5], bare: 1, h: `<b>${ax[i]}/${Math.abs(h[i])}</b>` }); } }
      const el = [...new Set(c.sites.map((s) => s.el))]; this.lab.push({ id: 'ce', p: W([1 - o[0], 0.5, 0]), off: [3.6, 5.2], h: `<b>${E.S.hide ? '晶胞' : c.name + '晶胞'}</b><span>${el.map((e) => `<i style="color:${X.tint(e)}">●</i> ${e}`).join('  ')}</span>` });
    }

    /* ---------- 晶面反射 ---------- */
    bragg(time) {
      const E = this.E, c = E.crystal, p = E.P, h = p.hkl; if (!c || !h.some(Boolean)) return this.noCrystal(6); const q = E.plane, U = 0.95, dS = q.d * U, lam = q.lam * U, th = p.th * RAD, cs = cos(th), sn = sin(th), HX = 8.6, YB = -6.4, ZB = -6.2; this.over = 1; this.xray = 0.3;
      const key = [p.sample, h].join(); if (this.bk !== key) {
        this.bk = key; const g = c.g(h), n = V.norm(g); let best = null; for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) for (let w = -4; w <= 4; w++) { if (!(u || v || w) || h[0] * u + h[1] * v + h[2] * w) continue; const r = c.cart([u, v, w]), l = V.len(r); if (!best || l < best.l - 1e-6) best = { l, r }; } const ex = V.norm(best.r), ez = V.cross(ex, n), N = [n, ex, ez], L = [], lay = new Map(), rng = Math.ceil(16 / Math.min(...c.cell.slice(0, 3))) + 1;
        for (const s of c.sites) { const f = X.f0(s.el, 1 / (4 * q.d * q.d)) * s.occ, m = h[0] * s.p[0] + h[1] * s.p[1] + h[2] * s.p[2], k = ((((m % 1) + 1) % 1) + 1e-4) % 1; const id = [...lay.keys()].find((z) => Math.abs(z - k) < 0.02) ?? k; lay.set(id, (lay.get(id) || 0) + f); }
        for (let i = -rng; i <= rng; i++) for (let j = -rng; j <= rng; j++) for (let k = -rng; k <= rng; k++) for (const s of c.sites) { const r = c.cart([s.p[0] + i, s.p[1] + j, s.p[2] + k]), y = V.dot(r, N[0]) * U, x = V.dot(r, N[1]) * U, z = V.dot(r, N[2]) * U; if (y < 0.05 && y > YB && Math.abs(x) < HX && z < 0.12 && z > ZB) L.push([x, y, z, s.el]); } L.sort((a, b) => b[2] - a[2]); const rows = []; for (let m = 0; m < 40 && rows.length < 4; m++) for (const [f, a] of [...lay].sort((u, v) => (u[0] > 0.98 ? u[0] - 1 : u[0]) - (v[0] > 0.98 ? v[0] - 1 : v[0]))) rows.push({ y: -(m + (f > 0.98 ? 0 : f)) * dS, f: f > 0.98 ? 0 : f, a }); this.br = { L: L.slice(0, 5000), rows: [], lay: [...lay] };
        const mm = Math.max(...[...lay].map((v) => v[1])); for (const r of rows.filter((r) => r.a > 0.08 * mm).sort((a, b) => b.y - a.y)) if (this.br.rows.length < 4 && r.y > YB) this.br.rows.push({ y: r.y, a: r.a / mm });
      }
      const B = this.br; for (const [x, y, z, e] of B.L) this.ball([x, y, z], X.radius(e) * U * 0.6, hue(X.tint(e)));
      for (let m = 0; -m * dS > YB; m++) { const y = -m * dS, z0 = 0.5, a = m ? 0.10 : 0.16; this.poly([[-HX, y, ZB], [HX, y, ZB], [HX, y, z0], [-HX, y, z0]], VIO, a * Math.min(1, dS / 1.2)); this.seg([-HX, y, z0], [HX, y, z0], 1.1, 1.1, VIO, 0.6 * Math.min(1, dS / 1)); if (m > 40) break; }
      const Z = 0.62, d1 = [cs, -sn, 0], d2 = [cs, sn, 0], n1 = [sn, cs, 0], n2 = [-sn, cs, 0], len = 10.4, om = time * 3.2, amp = Math.min(0.26, lam * 0.2); const wave = (P0, dir, nn, s0, s1, ph0, col, al, A) => { const n = Math.ceil(((s1 - s0) / lam) * 14), at = (i) => { const s = s0 + ((s1 - s0) * i) / n, w = A * sin(2 * Math.PI * (ph0 + s / lam) - om); return [P0[0] + dir[0] * s + nn[0] * w, P0[1] + dir[1] * s + nn[1] * w, Z]; }; let a = at(0); for (let i = 1; i <= n; i++) { const b = at(i); this.seg(a, b, 1.5, 1.5, col, al); a = b; } };
      for (const r of B.rows) { const P0 = [0, r.y, Z], k = -r.y * sn, ex = Math.abs(r.y) * sn; if (this.view.beam) { wave(P0, d1, n1, -len - ex * 0, 0, k / lam, ICE, 0.85, amp); wave(P0, d2, n2, 0, len, k / lam, AMB, 0.95 * (0.35 + 0.65 * r.a), amp * (0.3 + 0.7 * r.a)); } else { this.seg(V.add(P0, V.mul(d1, -len)), P0, 1.4, 1.4, ICE, 0.7); this.seg(P0, V.add(P0, V.mul(d2, len)), 1.4, 1.4, AMB, 0.7); } this.dot(P0, 4, [1, 1, 1], 0.8); }
      const y1 = -dS, k = dS * sn, O = [0, 0, Z], P1 = [0, y1, Z], A = V.add(P1, V.mul(d1, -k)), C2 = V.add(P1, V.mul(d2, k)); if (y1 > YB) { this.seg(O, A, 1.3, 1.3, [1, 1, 1], 0.7, 1); this.seg(O, C2, 1.3, 1.3, [1, 1, 1], 0.7, 1); this.seg(A, P1, 4.2, 4.2, VIO, 1.0); this.seg(P1, C2, 4.2, 4.2, VIO, 1.0); }
      for (const [s, col] of [[-1, ICE], [1, AMB]]) { let a = null; for (let i = 0; i <= 16; i++) { const t = (th * i) / 16, b = [s * 3.4 * cos(t), 3.4 * sin(t), Z]; if (a) this.seg(a, b, 1.4, 1.4, col, 0.8); a = b; } }
      const o = q.ord[q.near - 1], S = X.layers(q.d, p.th, q.lam, 14), F2 = c.F2(h.map((v) => v * q.m), X.targets[p.target].i), I = S * Math.min(1, F2 / (0.12 * q.F0)); if (I > 0.02) { const ym = B.rows.reduce((a, r) => a + r.y, 0) / Math.max(1, B.rows.length), q0 = [0, ym, Z]; const e1 = len + 3.4; this.seg(V.add(q0, V.mul(d2, len + 0.3)), V.add(q0, V.mul(d2, e1)), 14, 14, AMB, 0.7 * I, 2); this.tri(V.add(q0, V.mul(d2, e1 + 1.2)), V.add(V.add(q0, V.mul(d2, e1 - 0.1)), V.mul(n2, 0.75)), V.add(V.add(q0, V.mul(d2, e1 - 0.1)), V.mul(n2, -0.75)), AMB, 0.9 * I); } this.braggI = I;
      const st = S > 0.25 ? (o && o.ext ? '光程差为整数倍，但晶胞内各层相消' : I > 0.02 ? `第 ${q.near} 级反射，${(({ F, sum }) => F < 0.6 * sum)(E.argand(h.map((v) => v * q.near))) ? '晶胞内部分抵消' : '各层同相'}` : '强度很弱') : '各层不同相，互相抵消';
      this.lab.push({ id: 'pd', cls: 'pl', p: y1 > YB ? V.lerp(P1, C2, 0.6) : O, off: [5.6, 4.6], h: `<b>光程差 2d sinθ = ${q.m.toFixed(2)} λ</b><span>${st}</span>` }, { id: 'th', cls: 'bf', p: [-3.4 * cos(th / 2), 3.4 * sin(th / 2), Z], off: [-7.6, -3.6], h: `<b>掠射角 θ = ${p.th.toFixed(2)}°</b><span>λ = ${(q.lam / 10).toFixed(5)} nm，${p.target} Kα</span>` }, { id: 'pd2', p: [HX, 0, 0.5], off: [0.9, 2.4], h: `<b>(${X.hkl(h)})</b><span>d = ${(q.d / 10).toFixed(4)} nm</span>` });
    }

    /* ---------- 倒易空间 ---------- */
    recip() {
      const E = this.E, p = E.P, c = E.crystal, K = 1 / E.lamK, U = 10, me = p.method, om = p.om + this.spin; if (!c) return this.noCrystal(5); this.xray = 0.35; const O = [K * U * 0.5, 0, 0], Cc = [O[0] - K * U, 0, 0], W = (g) => [O[0] + g[0] * U, g[1] * U, g[2] * U], gm = Math.min(2 / E.lamK, 1.45), key = [p.sample, p.target].join(); if (this.rk !== key) { this.rk = key; this.rp = X.points(c, X.targets[p.target].i, 1 / gm, 5200); } const Q = X.orient(om, p.chi), mx = this.rp.max; this.fog = [this.cam.cur.dist * 0.92, this.cam.cur.dist * 1.75];
      const sph = (r, a, al) => { for (let i = 1; i < 8; i++) { const t = (i / 8) * Math.PI, rr = r * sin(t), y = r * cos(t); this.ringSeg((f) => [O[0] - r + rr * cos(f), y, rr * sin(f)], 56, 0.7, ICE, al); } for (let i = 0; i < 6; i++) { const f = (i / 6) * Math.PI; this.ringSeg((t) => [O[0] - r + r * sin(t) * cos(f), r * cos(t), r * sin(t) * sin(f)], 56, 0.7, ICE, al); } };
      const hits = [], pow = me === 'powder', laue = me === 'laue'; if (!pow) for (const q of this.rp) {
        const g = Q(q.g), w = W(g), r = Math.sqrt(q.F2 / mx); if (q.ext) { if (this.view.ext) this.ball(w, 0.095, [0.62, 0.16, 0.14]); continue; } let on = 0; if (laue) { const l = (-2 * g[0]) / q.q; on = l > 0.35 && l < 2.4 ? 0.5 : 0; } else { const e = Math.abs(Math.hypot(K + g[0], g[1], g[2]) - K); on = Math.max(0, 1 - e / 0.016); } this.ball(w, 0.10 + 0.20 * r, on ? [1.0, 0.56, 0.18] : [0.62, 0.70, 0.86], on * (laue ? 0.5 : 1.6)); if (on > 0.02 && !laue) hits.push({ q, g, w, on, r });
      }
      this.ball(O, 0.17, [1, 1, 1], 0.6); this.seg([Cc[0] - 7, 0, 0], Cc, 2, 2, ICE, 0.9, 2); this.seg(Cc, O, 2, 2, ICE, 0.7, 2); this.seg(O, [O[0] + 5, 0, 0], 1.2, 1.2, ICE, 0.4, 2);
      if (laue) { const r = 1 / 2.4, big = Math.min(1 / X.tubeSpec(p, 8).swl, 1.5); sph(r * U, 0, 0.30); for (const y of [0]) this.ringSeg((f) => [O[0] - big * U + big * U * cos(f), y, big * U * sin(f)], 120, 1.1, ICE, 0.5); this.ringSeg((f) => [O[0] - big * U + big * U * cos(f), big * U * sin(f), 0], 120, 1.1, ICE, 0.5); for (const s of E.film.spots.slice(0, 60)) this.seg(O, V.add(O, V.mul(s.k, 9)), 0.9, 0.9, AMB, 0.1 + 0.6 * s.I ** 0.4, 2); this.lab.push({ id: 'ew', cls: 'bf', p: [O[0] - big * U + big * U * cos(0.82), big * U * sin(0.82), 0], off: [-9, -1.6], h: '<b>一系列反射球</b><span>每个波长各有一个，落在大小两球之间的点都能反射</span>' }); }
      else {
        this.ball(Cc, 0.2, [0.5, 0.7, 1], 0.5); sph(K * U, 0, pow ? 0.22 : 0.30); this.lab.push({ id: 'ew', cls: 'bf', p: [Cc[0] + K * U * cos(2.2), K * U * sin(2.2), 0], off: [-6.5, -3], h: `<b>反射球（埃瓦尔德球）</b><span>半径 1/λ = ${(K * 10).toFixed(2)} nm⁻¹</span>` });
        if (pow) { const cs = E.film.cones.filter((r) => !r.b).sort((a, b) => b.I - a.I).slice(0, 9); cs.forEach((r, i) => { const a = cos(r.tt * RAD), b = sin(r.tt * RAD), w = r.I ** 0.4, pt = (f) => [Cc[0] + K * U * a, K * U * b * cos(f), K * U * b * sin(f)], G = U / r.d; this.ringSeg((f) => pt(f), 72, 2, AMB, 0.4 + 0.8 * w); for (let k = 0; k < 14; k++) this.seg(Cc, V.lerp(Cc, pt((k / 14) * 6.2832), 1.35), 0.7, 0.7, AMB, 0.08 + 0.16 * w); if (i < 4) for (const f of [0, 1]) this.ringSeg((t) => (f ? [O[0] + G * cos(t), G * sin(t), 0] : [O[0] + G * cos(t), 0, G * sin(t)]), 90, 0.8, GRY, 0.34); }); this.lab.push({ id: 'rs', p: [O[0] + (U / (cs[0] ? cs[0].d : 2)) * 0.7, (U / (cs[0] ? cs[0].d : 2)) * 0.7, 0], off: [4, -3.4], h: '<b>倒易球面</b><span>取向各异的晶粒，把倒易点铺满球面</span>' }); if (cs[0]) this.lab.push({ id: 'co', cls: 'df', p: [Cc[0] + K * U * cos(cs[0].tt * RAD), -K * U * sin(cs[0].tt * RAD), 0], off: [4, 3.4], h: `<b>衍射圆锥 {${X.hkl(cs[0].h)}}</b><span>两球面交于一圆，半顶角 2θ = ${cs[0].tt.toFixed(1)}°</span>` }); }
        else { hits.sort((a, b) => b.r * b.on - a.r * a.on); for (const t of hits.slice(0, 40)) { this.seg(Cc, V.lerp(Cc, t.w, 1.75), 1.4, 1.4, AMB, 0.25 + 0.75 * t.on * (0.4 + t.r), 2); this.seg(O, t.w, 1, 1, VIO, 0.5 * t.on); } const t = hits.find((z) => z.w[1] > -4); if (t) this.lab.push({ id: 'hit', cls: 'df', p: t.w, off: [3.6, -4], h: `<b>${X.hkl(t.q.h)} 落在球面上</b><span>d = ${(1 / Math.sqrt(t.q.q) / 10).toFixed(4)} nm，2θ = ${X.tth(1 / Math.sqrt(t.q.q), E.lamK).toFixed(1)}°</span>` });
          if (me === 'rot') { const cr = c.g([0, 0, 1]), ls = Math.abs(Q(cr)[1]); if (Math.abs(p.chi) < 1) for (let n = -6; n <= 6; n++) { const y = n * ls; if (Math.abs(y) >= K) continue; const rr = Math.sqrt(K * K - y * y); this.ringSeg((f) => [Cc[0] + rr * U * cos(f), y * U, rr * U * sin(f)], 72, 1.5, AMB, 0.42); } } }
      }
      this.lab.push({ id: 'o', p: O, off: [2.8, 2.6], h: '<b>倒易原点 O*</b><span>透射束穿出反射球的位置</span>' }); this.hits3 = hits.length;
    }

    /* ---------- 底片 ---------- */
    film(time) {
      const E = this.E, p = E.P, f = E.film, cyl = f.kind === 'cyl', c = E.crystal, pow = p.method === 'powder', G = this.G, gl = G.gl; this.xray = 0.08;
      if (this.fv !== E.v.film) { this.fv = E.v.film; if (!this.fTex || this.fTex.w !== f.W || this.fTex.h !== f.H) { if (this.fTex) gl.deleteTexture(this.fTex.tex); this.fTex = G.texture(f.W, f.H, 'R8', { filter: 'linear' }); } const d = Uint8Array.from(f.D, (v) => v * 255); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, this.fTex.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, f.W, f.H, gl.RED, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
      this.sheet = { tex: this.fTex, geo: cyl ? [X.geo.R / 10, X.geo.hy / 10, 0, 0] : [X.geo.D / 10, X.geo.half / 10, 0, 0], cyl: cyl ? 1 : 0 }; this.list.push([this.mCam], [cyl ? this.mDrum : this.mPlate]);
      const col = this.look().slice(0, 3); if (pow || !c) for (let i = 0; i < 9; i++) this.ball([0, -0.42 + i * 0.105, 0], 0.13, col); else { // 单晶小颗粒
        const Q = X.orient(p.om + (p.method === 'rot' ? time * 40 : 0), p.chi), A = c.A, n = [0, 1, 2].map((i) => V.norm([A[0][i], A[1][i], A[2][i]])); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) this.ball(Q([0, 1, 2].map((m) => 0.2 * (n[0][m] * i + n[1][m] * j + n[2][m] * k))), 0.125, col); }
      this.seg([-13, 0, 0], [-0.2, 0, 0], 3, 3, ICE, 0.9, 2); this.seg([0.2, 0, 0], [5.4, 0, 0], 2.4, 2.4, ICE, 0.5, 2); const end = (k) => { if (cyl) { const r = Math.hypot(k[0], k[2]) || 1e-6; return V.mul(k, X.geo.R / 10 / r); } return V.mul(k, X.geo.D / 10 / k[0]); };
      if (this.view.beam) {
        if (pow) for (const r of f.cones.filter((q) => !q.b).sort((a, b) => b.I - a.I).slice(0, 10)) { const a = cos(r.tt * RAD), b = sin(r.tt * RAD), w = r.I ** 0.45, hot = this.hot && this.hot.tt === r.tt; for (let k = 0; k < 40; k++) { const t = (k / 40) * 6.2832, q = [a, b * cos(t), b * sin(t)]; if (!cyl && a < 0.05) break; const e = end(q); if (Math.abs(e[1]) > 6.05 || (!cyl && Math.abs(e[2]) > 6.05)) continue; this.seg([0, 0, 0], e, hot ? 1.4 : 0.8, hot ? 1.4 : 0.8, AMB, (hot ? 0.5 : 0.10) + 0.18 * w, 2); } }
        else for (const s of f.spots.slice(0, 56)) { const e = end(s.k), hot = this.hot === s; this.seg([0, 0, 0], e, hot ? 2.4 : 1.1, hot ? 2.4 : 1.1, hot ? [1.2, 1.1, 1] : AMB, hot ? 1 : 0.10 + 0.55 * s.I ** 0.45, 2); }
      }
      const T = X.targets[p.target]; this.lab.push({ id: 'in', cls: 'bf', p: [-7.8, 0.4, 0], off: [-2, -5], h: `<b>${p.method === 'laue' ? '连续 X 射线' : '单色 X 射线'}</b><span>${p.method === 'laue' ? `${T.name}靶，${p.kv} kV，不加滤片` : `${p.target} Kα，λ = ${(T.am / 10).toFixed(5)} nm`}</span>` }, { id: 'xt', p: [0, 0.3, 0.2], off: [-6.4, -6.8], h: `<b>${pow ? '多晶试样' : c ? (E.S.hide ? '单晶体' : c.name + '单晶') : '非晶试样'}</b><span>${pow ? (p.D > 3000 ? `晶粒 ${(p.D / 1000).toFixed(0)} µm` : E.S.ax && p.r < 0.95 ? '晶粒沿竖直方向择优取向' : '大量细小晶粒，取向各异') : p.method === 'rot' ? '绕竖直轴旋转' : `固定不动，ω = ${neg(p.om.toFixed(0))}°`}</span>` }, { id: 'pl', cls: 'df', p: cyl ? [0, 6, -X.geo.R / 10] : [6, 5.6, -5.6], off: [3.4, -2.4], h: `<b>${cyl ? '圆筒底片' : '平板底片'}</b><span>${cyl ? '半径 57.3 mm，赤道上 1 mm 对应 1°' : '距试样 60 mm'}</span>` });
      const s = this.hot; if (s && !pow) this.lab.push({ id: 'hot', cls: 'df', p: end(s.k), off: [2.6, -2.2], h: `<b>${X.hkl(s.h)}</b><span>${p.method === 'laue' ? `λ = ${(s.l / 10).toFixed(4)} nm，` : ''}d = ${(1 / Math.sqrt(s.q) / 10).toFixed(4)} nm</span>` });
    }
  }
  /* 平面 h·x = m 与单位晶胞的截面，返回按次序排列的顶点（分数坐标） */
  function slice(h, m) {
    const P = []; for (let i = 0; i < 3; i++) for (const u of [0, 1]) for (const v of [0, 1]) { const f = [0, 0, 0]; f[(i + 1) % 3] = u; f[(i + 2) % 3] = v; if (!h[i]) continue; const t = (m - h[0] * f[0] - h[1] * f[1] - h[2] * f[2]) / h[i]; if (t < -1e-9 || t > 1 + 1e-9) continue; f[i] = t; if (!P.some((q) => V.len(V.sub(q, f)) < 1e-6)) P.push(f); } if (P.length < 3) return [];
    const c = P.reduce((a, q) => V.add(a, q), [0, 0, 0]).map((v) => v / P.length), n = V.norm(h), e1 = V.norm(V.sub(P[0], c)), e2 = V.cross(n, e1); return P.sort((a, b) => Math.atan2(V.dot(V.sub(a, c), e2), V.dot(V.sub(a, c), e1)) - Math.atan2(V.dot(V.sub(b, c), e2), V.dot(V.sub(b, c), e1)));
  }
  const FOIL = { V: [0.52, 0.54, 0.56], Mn: [0.5, 0.48, 0.48], Fe: [0.56, 0.57, 0.58], Ni: [0.66, 0.61, 0.53], Zr: [0.6, 0.58, 0.55] }, SOLID = ['peen', 'foil', 'film', 'steel', 'mglass', 'glass', 'hdpe', 'ldpe', 'cuni', 'scale'];
  const COLOR = { cu: [0.72, 0.36, 0.24], cuni: [0.80, 0.66, 0.54], au: [0.95, 0.72, 0.32], film: [0.95, 0.72, 0.32], fe: [0.34, 0.34, 0.35], peen: [0.58, 0.58, 0.58], steel: [0.52, 0.53, 0.55], al: [0.72, 0.73, 0.75], foil: [0.9, 0.91, 0.92], si: [0.30, 0.31, 0.34], hem: [0.42, 0.10, 0.06], mag: [0.06, 0.06, 0.065], scale: [0.10, 0.09, 0.10], nio: [0.16, 0.32, 0.14], grap: [0.07, 0.07, 0.075], lab6: [0.36, 0.12, 0.38], ceo2: [0.82, 0.78, 0.60], cu3au: [0.85, 0.55, 0.34], cu3aud: [0.85, 0.55, 0.34], ge: [0.34, 0.34, 0.36], gaas: [0.24, 0.24, 0.27], sic: [0.24, 0.27, 0.24], wc: [0.2, 0.2, 0.21], tin: [0.6, 0.44, 0.14], lco: [0.08, 0.09, 0.14], lfp: [0.24, 0.25, 0.25], glass: [0.7, 0.78, 0.8], mglass: [0.62, 0.63, 0.66], hdpe: [0.86, 0.87, 0.88], ldpe: [0.88, 0.89, 0.9], bto: [0.82, 0.8, 0.74] };
  X.Scene = Scene; X.look = (id) => COLOR[id] || (X.samples[id].c[0] && COLOR[X.samples[id].c[0][0]]) || [0.78, 0.78, 0.75];
})();
