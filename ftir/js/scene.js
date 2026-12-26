/* 三维光学台：零件几何、光路、附件与渲染流程。单位 cm，光轴高度 y = 7。 */
(function () {
  const SEM = window.SEM, F = window.FTIR, { V, M, FULL_VS } = SEM, RAD = Math.PI / 180, S = F.shaders;
  const mix = (a, b, t) => a + (b - a) * t;

  class Builder {
    constructor() { this.v = []; }
    vert(p, n, m) { this.v.push(...p, ...n, ...(m.length ? m : [m, 0, 0])); }
    quad(a, b, c, d, n, m) { const N = Array.isArray(n[0]) ? n : [n, n, n, n], k = m.length ? m : [m, 0, 0]; this.vert(a, N[0], k); this.vert(b, N[1], k); this.vert(c, N[2], k); this.vert(a, N[0], k); this.vert(c, N[2], k); this.vert(d, N[3], k); }
    /* 截面 [r,y] 绕局部 y 轴旋转 */
    lathe(poly, mat, { seg = 48, xf = null, open = false, a0 = 0, a1 = 360 } = {}) {
      const T = xf || ((p) => p), R = xf ? xf.n : (n) => n, n = poly.length - (open ? 1 : 0);
      for (let i = 0; i < n; i++) { const [r0, y0] = poly[i], [r1, y1] = poly[(i + 1) % poly.length], L = Math.hypot(r1 - r0, y1 - y0); if (L < 1e-6 || (r0 < 1e-4 && r1 < 1e-4)) continue; const nr = (y1 - y0) / L, ny = -(r1 - r0) / L;
        for (let k = 0; k < seg; k++) { const u = (a0 + ((a1 - a0) * k) / seg) * RAD, w = (a0 + ((a1 - a0) * (k + 1)) / seg) * RAD, cu = Math.cos(u), su = Math.sin(u), cw = Math.cos(w), sw = Math.sin(w), A = R([nr * cu, ny, nr * su]), B = R([nr * cw, ny, nr * sw]); this.quad(T([r0 * cu, y0, r0 * su]), T([r0 * cw, y0, r0 * sw]), T([r1 * cw, y1, r1 * sw]), T([r1 * cu, y1, r1 * su]), [A, B, B, A], mat); } }
      return this;
    }
    /* 倒角长方体；xf 可旋转 */
    box(c, h, mat, { b = 0.12, xf = null } = {}) {
      const T = xf || ((p) => V.add(p, c)), R = xf ? xf.n : (n) => n; b = Math.min(b, ...h.map((x) => x * 0.45));
      const P = (s, ax) => { const q = [0, 0, 0]; for (let i = 0; i < 3; i++) q[i] = s[i] * (i === ax ? h[i] : h[i] - b); return T(q); };
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const u = (ax + 1) % 3, w = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = s; const at = (a, e) => { const q = [0, 0, 0]; q[ax] = s; q[u] = a; q[w] = e; return P(q, ax); }; this.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), R(n), mat); }
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const t of [-1, 1]) { const u = (ax + 1) % 3, w = (ax + 2) % 3, q = (e, f) => { const k = [0, 0, 0]; k[ax] = e; k[u] = s; k[w] = t; return P(k, f); }, n = [0, 0, 0]; n[u] = s * 0.707; n[w] = t * 0.707; this.quad(q(-1, u), q(1, u), q(1, w), q(-1, w), R(n), mat); }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const n = R([x * 0.577, y * 0.577, z * 0.577]), k = [mat, 0, 0]; for (const i of [0, 1, 2]) this.vert(P([x, y, z], i), n, k); }
      return this;
    }
    cyl(a, b, r, mat, seg = 32) { const d = V.sub(b, a), L = V.len(d), xf = frame(a, d), e = Math.min(0.08, r * 0.25, L * 0.2); return this.lathe([[0, 0], [r - e, 0], [r, e], [r, L - e], [r - e, L], [0, L]], mat, { seg, xf, open: true }); }
    tube(pts, r, mat, seg = 12) { for (let i = 0; i < pts.length - 1; i++) { const d = V.sub(pts[i + 1], pts[i]); this.lathe([[r, 0], [r, V.len(d)]], mat, { seg, xf: frame(pts[i], d), open: true }); } return this; }
    build(G) { return G.mesh(new Float32Array(this.v), [3, 3, 3]); }
  }
  function frame(o, axis) { const y = V.norm(axis), t = Math.abs(y[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0], x = V.norm(V.cross(t, y)), z = V.cross(x, y), R = (p) => [x[0] * p[0] + y[0] * p[1] + z[0] * p[2], x[1] * p[0] + y[1] * p[1] + z[1] * p[2], x[2] * p[0] + y[2] * p[1] + z[2] * p[2]], f = (p) => V.add(o, R(p)); f.n = R; return f; }
  const curve = (p, n = 24) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([0, 1, 2].map((k) => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k])); } return o; };

  /* ---------- 光路节点 ---------- */
  const H = 7, SX = 19, SZ = 9;
  const N = (F.nodes = { src: [-27, H, 2], tor: [-27, H, -13.5], ap: [-17, H, -13.5], col: [-6, H, -13.5], bs: [-6, H, -3], fix: [-17.2, H, -3], mov: [-6, H, 7.2], fold: [8, H, -3], foc: [8, H, SZ], smp: [SX, H, SZ], rec: [30, H, SZ], ell: [30, H, -8], det: [20.5, H, -8], hene: [-10.6, H, -20], hm: [-6, H, -20], diode: [4.6, H, -3] });

  class Camera {
    constructor() { this.goal = { az: -0.42, el: 0.62, dist: 74, tx: 0.5, ty: 4, tz: -1 }; this.cur = { az: -1.0, el: 0.3, dist: 110, tx: 0, ty: 6, tz: 0 }; this.fov = 32 * RAD; this.rate = 3.2; }
    update(dt) { const k = 1 - Math.exp(-dt * this.rate); for (const i in this.goal) this.cur[i] += (this.goal[i] - this.cur[i]) * k; }
    matrices(aspect) {
      const c = this.cur, at = [c.tx, c.ty, c.tz], ce = Math.cos(c.el), eye = [at[0] + c.dist * ce * Math.sin(c.az), at[1] + c.dist * Math.sin(c.el), at[2] + c.dist * ce * Math.cos(c.az)], f = V.norm(V.sub(at, eye)), r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f);
      const fov = aspect < 1.25 ? 2 * Math.atan(Math.tan(this.fov / 2) * (1.25 / aspect)) : this.fov, th = Math.tan(fov / 2), near = 0.8, far = 420, vp = M.mul(M.perspective(fov, aspect, near, far), M.lookAt(eye, at, [0, 1, 0]));
      return { eye, f, r, u, tan: [th * aspect, th], vp, near, far };
    }
  }
  const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), shift = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);

  class Scene {
    constructor(G) {
      this.G = G; this.cam = new Camera(); this.view = { beam: true, labels: true, cover: false }; this.scale = 1; this.exposure = 1.32; this.st = { mode: 'atr', theta: 45, press: 0.6, phase: 'solid', form: 'bulk', crystal: 'diamond', bounce: 1, pol: 'u', det: 'dtgs', T: 1, ap: 5, trav: 0.3, color: [0.7, 0.7, 0.68], alpha: 0.3, L: 10, aniP: 0.6 };
      const P = (n, v, f) => G.program(n, v, f);
      this.P = { bg: P('bg', FULL_VS, S.FS_BG), mesh: P('mesh', SEM.VS_MESH, S.FS_MESH), glass: P('glass', SEM.VS_MESH, S.FS_GLASS), beam: P('beam', S.VS_BEAM, S.FS_BEAM), depth: P('depth', S.VS_DEPTH, S.FS_DEPTH), ao: P('ao', FULL_VS, S.FS_AO), down: P('down', FULL_VS, SEM.FS_DOWN), up: P('up', FULL_VS, SEM.FS_UP), tone: P('tone', FULL_VS, S.FS_TONE), fxaa: P('fxaa', FULL_VS, SEM.FS_FXAA) };
      const L = V.norm([-0.56, 0.7, 0.44]), eye = V.mul(L, 90), h = 40; this.SM = M.mul(new Float32Array([1 / h, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -1 / 80, 0, 0, 0, -90 / 80, 1]), M.lookAt(eye, [0, 0, 0], [0, 1, 0]));
      this.shTex = G.texture(2048, 2048, 'R32F'); this.shFbo = G.fbo([this.shTex], { depth: true }); this.buildStatic(); this.acc = {}; this.buildAccessory(); this.buildSegments(); this.opd = 0; this.phase = 0;
    }

    /* 镜架：黑色底座 + 金镜面，朝向 n；dish 为凹面深度 */
    mirror(b, p, n, r, { dish = 0.25, post = true, mat = 2 } = {}) {
      const xf = frame(p, n), d = (x) => -dish * (1 - (x / r) ** 2); const poly = []; for (let i = 0; i <= 10; i++) poly.push([(r * i) / 10, d((r * i) / 10)]); b.lathe(poly.reverse(), mat, { xf, open: true, seg: 56 });
      b.lathe([[r, 0], [r + 0.12, 0.05], [r + 0.3, -0.05], [r + 0.3, -1.1 - dish], [r - 0.3, -1.4 - dish], [0, -1.4 - dish]], 1, { xf, open: true, seg: 56 });
      for (const a of [40, 160, 280]) { const c = [Math.cos(a * RAD) * r * 0.72, -1.35 - dish, Math.sin(a * RAD) * r * 0.72], e = [c[0], -2.3 - dish, c[2]]; b.cyl(xf(c), xf(e), 0.24, 4, 16); b.cyl(xf(e), xf([c[0], -2.75 - dish, c[2]]), 0.34, 5, 20); }
      if (post) { const q = xf([0, -1.0 - dish, 0]); b.cyl([q[0], 0.7, q[2]], [q[0], p[1] - r * 0.6, q[2]], 0.85, 0); b.box([q[0], 0.45, q[2]], [2.0, 0.45, 2.0], 1); }
    }
    buildStatic() {
      const G = this.G, b = new Builder(), g = new Builder(), nb = (a, c, d) => V.norm(V.add(V.norm(V.sub(a, c)), V.norm(V.sub(d, c))));
      b.box([0, -0.3, 0], [33, 0.3, 23], 9, { b: 0.2 }); for (const x of [-31, 31]) for (const z of [-21, 21]) b.cyl([x, -0.9, z], [x, -0.6, z], 1.4, 8);
      // 外壳残边与样品仓隔板
      b.box([0, 2.2, -22.4], [32.6, 2.2, 0.25], 3); b.box([-32.4, 2.2, 0], [0.25, 2.2, 22.2], 3); b.box([32.4, 2.2, 0], [0.25, 2.2, 22.2], 3);
      const wall = (x, z0, z1) => { const y1 = 12.2, zc = SZ, r = 2.7; for (const [a0, a1, c, d] of [[z0, zc - r, 0, y1], [zc + r, z1, 0, y1], [zc - r, zc + r, 0, H - r], [zc - r, zc + r, H + r, y1]]) b.box([x, (c + d) / 2, (a0 + a1) / 2], [0.28, (d - c) / 2, (a1 - a0) / 2], 3, { b: 0.04 }); const xf = frame([x - 0.5, H, zc], [1, 0, 0]); b.lathe([[2.1, 0], [3.3, 0], [3.3, 1.0], [2.1, 1.0]], 0, { xf, seg: 64 }); for (let k = 0; k < 6; k++) { const a = k * 60 * RAD; b.cyl([x - 0.62, H + Math.sin(a) * 2.75, zc + Math.cos(a) * 2.75], [x - 0.48, H + Math.sin(a) * 2.75, zc + Math.cos(a) * 2.75], 0.22, 5, 14); } g.lathe([[0, 0.4], [2.1, 0.4], [2.1, 0.7], [0, 0.7]], 0, { xf, seg: 48, open: true }); };
      wall(11, 1.6, 17.6); wall(27, 1.6, 17.6); b.box([19, 6.1, 1.6], [7.8, 6.1, 0.28], 3); b.box([19, 0.35, 9.6], [7.7, 0.35, 7.7], 0); for (const z of [5.4, 13.6]) b.box([19, 0.85, z], [7.2, 0.18, 0.35], 5);
      // 光源
      const s = N.src; b.box([s[0], 2.2, s[2] + 1.0], [3.4, 2.2, 3.6], 1); b.lathe([[1.55, -3.2], [3.0, -3.2], [3.0, 3.4], [1.55, 3.4]], 0, { xf: frame([s[0], H, s[2] + 0.4], [0, 1, 0]), a0: -65, a1: 245, seg: 60 }); for (let k = 0; k < 7; k++) b.lathe([[3.0, -2.8 + k * 0.95], [3.75, -2.8 + k * 0.95], [3.75, -2.5 + k * 0.95], [3.0, -2.5 + k * 0.95]], 0, { xf: frame([s[0], H, s[2] + 0.4], [0, 1, 0]), a0: -50, a1: 230, seg: 48 });
      b.cyl([s[0], H - 1.7, s[2]], [s[0], H + 1.7, s[2]], 0.3, 7, 24); for (const y of [-2.2, 1.7]) b.cyl([s[0], H + y, s[2]], [s[0], H + y + 0.5, s[2]], 0.5, 11, 24); b.cyl([s[0], H + 2.1, s[2]], [s[0], H + 5.4, s[2]], 0.18, 4, 12); b.box([s[0], H + 4.0, s[2] + 0.4], [3.1, 0.3, 3.1], 1);
      // 反射镜
      this.mirror(b, N.tor, nb(N.src, N.tor, N.ap), 2.4, { dish: 0.45 }); this.mirror(b, N.col, nb(N.ap, N.col, N.bs), 2.9, { dish: 0.5 }); this.mirror(b, N.fold, nb(N.bs, N.fold, N.foc), 2.9, { dish: 0 }); this.mirror(b, N.foc, nb(N.fold, N.foc, N.smp), 2.9, { dish: 0.5 }); this.mirror(b, N.rec, nb(N.smp, N.rec, N.ell), 2.9, { dish: 0.5 }); this.mirror(b, N.ell, nb(N.rec, N.ell, N.det), 2.9, { dish: 0.7 });
      // 光阑轮
      const a = N.ap, ax = frame([a[0], a[1] - 1.7, a[2]], [1, 0, 0]); b.lathe([[2.75, -0.12], [3.0, -0.12], [3.0, 0.12], [2.75, 0.12]], 0, { xf: ax, seg: 60 }); b.lathe([[0.0, -0.1], [1.15, -0.1], [1.15, 0.1], [0, 0.1]], 1, { xf: ax, open: true }); b.lathe([[2.35, -0.1], [2.8, -0.1], [2.8, 0.1], [2.35, 0.1]], 1, { xf: ax, seg: 60 });
      for (let k = 0; k < 8; k++) { const t = k * 45 * RAD + Math.PI / 2, r = [1.0, 0.85, 0.7, 0.56, 0.44, 0.34, 0.25, 0.18][k] * 0.62, c = [a[0], a[1] - 1.7 + Math.sin(t) * 1.75, a[2] + Math.cos(t) * 1.75]; b.lathe([[r, -0.1], [0.75, -0.1], [0.75, 0.1], [r, 0.1]], 1, { xf: frame(c, [1, 0, 0]), seg: 30 }); }
      b.cyl([a[0] + 0.3, a[1] - 1.7, a[2]], [a[0] + 2.0, a[1] - 1.7, a[2]], 1.0, 15); b.box([a[0] + 1.4, 1.9, a[2]], [0.9, 1.9, 1.3], 1);
      // 分束器与补偿片
      const bn = V.norm([-1, 0, -1]), bf = frame(N.bs, bn); b.lathe([[2.75, -0.55], [3.5, -0.55], [3.5, 0.55], [2.75, 0.55]], 0, { xf: bf, seg: 64 }); g.lathe([[0, 0.05], [2.75, 0.05]], 1, { xf: bf, seg: 48, open: true }); g.lathe([[0, 0.42], [2.75, 0.42]], 0, { xf: bf, seg: 48, open: true }); g.lathe([[0, -0.4], [2.75, -0.4]], 0, { xf: bf, seg: 48, open: true });
      b.box([N.bs[0], 1.75, N.bs[2]], [1.7, 1.75, 1.7], 1, { b: 0.15 }); for (const q of [-1, 1]) b.cyl(V.add(N.bs, [q * 2.2, -3.6, -q * 2.2]), V.add(N.bs, [q * 2.2, -2.2, -q * 2.2]), 0.4, 0);
      // 定镜
      this.mirror(b, N.fix, [1, 0, 0], 2.5, { dish: 0 });
      // 动镜导轨、音圈
      const m = N.mov; b.box([m[0], 0.7, m[2] + 4.2], [2.6, 0.7, 5.6], 0); for (const q of [-1.6, 1.6]) b.cyl([m[0] + q, 2.0, m[2] - 1.0], [m[0] + q, 2.0, m[2] + 9.4], 0.35, 5); for (const z of [-1.2, 9.4]) b.box([m[0], 1.9, m[2] + z], [2.3, 0.7, 0.3], 1); b.lathe([[1.5, 0], [2.3, 0], [2.3, 2.8], [1.5, 2.8]], 1, { xf: frame([m[0], H - 1.6, m[2] + 7.0], [0, 0, 1]) }); b.lathe([[0, 2.8], [2.3, 2.8]], 1, { xf: frame([m[0], H - 1.6, m[2] + 7.0], [0, 0, 1]), open: true }); b.box([m[0], 2.7, m[2] + 8.4], [1.2, 1.2, 1.2], 1);
      // He–Ne 激光器
      b.cyl([-24.5, H, -20], [-11.4, H, -20], 1.5, 0, 48); b.cyl([-11.4, H, -20], [-10.6, H, -20], 1.05, 1); b.lathe([[1.53, 0], [1.53, 1.6]], 12, { xf: frame([-20.5, H, -20], [1, 0, 0]), open: true, seg: 48 }); for (const x of [-22.6, -13.4]) { b.box([x, 2.6, -20], [0.5, 2.6, 1.7], 1); b.lathe([[1.5, -0.5], [1.85, -0.5], [1.85, 0.5], [1.5, 0.5]], 1, { xf: frame([x, H, -20], [1, 0, 0]) }); }
      this.mirror(b, N.hm, V.norm([-1, 0, 1]), 0.7, { dish: 0, mat: 5 }); b.cyl([N.diode[0], H, -3], [N.diode[0] + 0.7, H, -3], 0.38, 1, 20); b.cyl([N.diode[0] + 0.4, H, -3], [N.diode[0] + 0.4, 0.4, -3], 0.13, 5, 12);
      // 电路板与导线
      b.box([-26, 0.75, 14.5], [5.2, 0.09, 6.0], 6, { b: 0.02 }); const rnd = F.rng(4); for (let i = 0; i < 26; i++) { const w = 0.3 + rnd() * 0.9, x = -26 + (rnd() - 0.5) * 8.2, z = 14.5 + (rnd() - 0.5) * 9.6, h = 0.12 + rnd() * 0.35; b.box([x, 0.86 + h, z], [w, h, 0.3 + rnd() * 0.6], rnd() < 0.72 ? 1 : 0, { b: 0.05 }); } for (let i = 0; i < 5; i++) b.cyl([-30.2 + i * 0.9, 0.85, 9.6], [-30.2 + i * 0.9, 2.1, 9.6], 0.36, 5, 20);
      const wire = (p, m = 8, r = 0.16) => b.tube(curve(p), r, m); wire([[-24, 0.9, 9.4], [-21, 1.4, 7], [-13, 0.5, 13], [-8.6, 1.6, 15]]); wire([[-24.6, 0.9, 9], [-23, 2, 7], [-22, 0.3, 4.5], [-24.6, 1.2, 3.6]], 12); wire([[-22, 0.9, 16], [-10, 0.3, 21], [6, 0.3, 21], [8.6, 0.4, 18]]); wire([[-28, 0.9, 9], [-31, 1, -4], [-31, 1, -16], [-24, 5.6, -20]]);
      b.tube(curve([[-31, 0.6, -6], [-20, 0.5, -8], [-12, 0.5, -7], [-10.6, 0.5, -5]]), 0.32, 15); // 吹扫气管
      b.box([4, 0.5, -17.5], [9, 0.5, 3.4], 3); for (let i = 0; i < 9; i++) b.box([-3.4 + i * 1.85, 1.2, -17.5], [0.12, 0.25, 2.9], 0, { b: 0.03 });
      this.mStatic = b.build(G); this.gStatic = g.build(G);
      // 动镜组件（随光程差平移）
      const c = new Builder(); this.mirror(c, m, [0, 0, -1], 2.5, { dish: 0, post: false }); c.box([m[0], 3.0, m[2] + 1.9], [2.1, 0.8, 1.6], 0); c.box([m[0], 4.3, m[2] + 1.7], [1.2, 0.8, 0.6], 1); c.cyl([m[0], H - 1.6, m[2] + 1.2], [m[0], H - 1.6, m[2] + 8.6], 0.55, 0); c.lathe([[1.1, 6.6], [1.4, 6.6], [1.4, 8.2], [1.1, 8.2]], 4, { xf: frame([m[0], H - 1.6, m[2]], [0, 0, 1]) }); this.mMov = c.build(G);
      // 探测器
      const d = N.det; { const q = new Builder(); q.cyl([d[0] - 0.4, H, d[2]], [d[0] - 1.6, H, d[2]], 1.15, 4, 40); q.lathe([[0.55, -0.45], [1.15, -0.45], [1.15, -0.4]], 5, { xf: frame(d, [-1, 0, 0]), open: true }); q.box([d[0] - 2.5, H, d[2]], [1.0, 2.0, 2.0], 0); q.box([d[0] - 2.5, 2.5, d[2]], [0.9, 2.5, 1.2], 1); q.tube(curve([[d[0] - 3.4, H, d[2]], [d[0] - 6, H, d[2]], [d[0] - 6, 1, d[2] - 3], [d[0] - 7, 0.8, d[2] - 7]]), 0.2, 8); this.mDtgs = q.build(G);
        const t = new Builder(), o = [d[0] - 3.4, 0, d[2]]; t.lathe([[0, 3.4], [2.6, 3.4], [2.9, 3.7], [2.9, 14.2], [2.6, 14.6], [1.3, 15.2], [1.3, 16.8], [1.6, 16.8], [1.6, 17.3], [0, 17.3]], 5, { xf: Object.assign((p) => V.add(o, p), { n: (n) => n }), open: true, seg: 64 }); t.cyl([o[0], 0, o[2]], [o[0], 3.5, o[2]], 1.9, 1); t.cyl([o[0] + 2.7, H, o[2]], [d[0] - 0.3, H, o[2]], 1.0, 0, 40); t.lathe([[0.45, 0], [1.1, 0], [1.1, 0.2], [0.45, 0.2]], 4, { xf: frame([d[0] - 0.4, H, d[2]], [1, 0, 0]) }); t.lathe([[1.62, 0], [1.62, 0.3], [0, 0.3]], 8, { xf: frame([o[0], 17.3, o[2]], [0, 1, 0]), open: true }); this.mMct = t.build(G); }
      // 上盖轮廓线
      this.cover = []; const X = 32.6, Y = 15.5, Z = 22.6, E = (a, c) => this.cover.push([a, c]); for (const z of [-Z, Z]) { E([-X, 4.4, z], [-X, Y, z]); E([X, 4.4, z], [X, Y, z]); E([-X, Y, z], [X, Y, z]); } for (const x of [-X, X]) E([x, Y, -Z], [x, Y, Z]); for (const x of [11, 27]) { E([x, Y, 1.6], [x, Y, Z]); } E([11, Y, 1.6], [27, Y, 1.6]);
    }

    /* 附件：几何随参数重建（量小） */
    buildAccessory() {
      const G = this.G, s = this.st, k = JSON.stringify([s.mode, s.phase, Math.round(s.theta), s.form, s.crystal, s.bounce, s.pol !== 'u', Math.round(s.L), s.metal]); if (this.accKey === k) return; this.accKey = k; const gl = G.gl; for (const m of ['m', 'g', 'mv']) if (this.acc[m]) gl.deleteVertexArray(this.acc[m].vao);
      const b = new Builder(), g = new Builder(), mv = new Builder(), C = N.smp, x = C[0], z = C[2]; let path; const plate = (cx, w, h, r) => { for (const [a0, a1, c, d] of [[-w, -r, H - h, H + h], [r, w, H - h, H + h], [-r, r, H - h, H - r], [-r, r, H + r, H + h]]) b.box([cx, (c + d) / 2, z + (a0 + a1) / 2], [0.14, (d - c) / 2, (a1 - a0) / 2], 1, { b: 0.03 }); b.lathe([[r, -0.15], [r * 1.42, -0.15], [r * 1.42, 0.15], [r, 0.15]], 1, { xf: frame([cx, H, z], [1, 0, 0]) }); };
      const base = (y = 1.0) => { b.box([x, y + 0.55, z], [3.6, 0.5, 3.6], 1); };
      if (s.mode === 'trans' || s.mode === 'kbr') {
        path = [[x - 8, 1.7], [x, 0.36], [x + 8, 1.7]]; base(); b.box([x, 2.6, z], [0.7, 1.1, 2.4], 0);
        if (s.phase === 'liquid' && s.mode === 'trans') { for (const q of [-1, 1]) b.lathe([[0.9, q * 0.35], [2.3, q * 0.35], [2.3, q * 0.95], [1.5, q * 0.95]], 5, { xf: frame(C, [1, 0, 0]), seg: 60 }); g.lathe([[0, -0.3], [1.9, -0.3], [1.9, 0.3], [0, 0.3]], 0, { xf: frame(C, [1, 0, 0]), open: true }); g.lathe([[0, 0.03], [1.5, 0.03]], 2, { xf: frame(C, [1, 0, 0]), open: true }); for (const q of [-1, 1]) { b.cyl([x - 0.65, H + 1.6, z + q * 1.0], [x - 0.65, H + 3.0, z + q * 1.0], 0.22, 5, 16); b.cyl([x - 0.65, H + 3.0, z + q * 1.0], [x - 0.65, H + 3.8, z + q * 1.0], 0.38, 11, 20); } b.box([x, 4.4, z], [0.5, 1.0, 1.6], 0); for (const a of [45, 135, 225, 315]) b.cyl([x - 1.15, H + Math.sin(a * RAD) * 1.85, z + Math.cos(a * RAD) * 1.85], [x + 1.15, H + Math.sin(a * RAD) * 1.85, z + Math.cos(a * RAD) * 1.85], 0.18, 4, 14); }
        else if (s.mode === 'kbr') { plate(x, 2.5, 3.6, 0.95); g.lathe([[0, -0.06], [0.93, -0.06], [0.93, 0.06], [0, 0.06]], 2, { xf: frame([x - 0.16, H, z], [1, 0, 0]), open: true }); b.lathe([[0.93, -0.22], [1.25, -0.22], [1.25, 0], [0.93, 0]], 5, { xf: frame([x - 0.1, H, z], [1, 0, 0]) }); }
        else { const a = s.theta * RAD, xf = frame(C, [Math.cos(a), 0, Math.sin(a)]); for (const [c0, c1, d0, d1] of [[-2.6, -1.0, -3.4, 3.6], [1.0, 2.6, -3.4, 3.6], [-1.0, 1.0, -3.4, -1.0], [-1.0, 1.0, 1.0, 3.6]]) { const f = Object.assign((p) => { const q = [p[0], p[1] + (d0 + d1) / 2, p[2] + (c0 + c1) / 2]; return V.add(C, [q[0] * Math.cos(a) - q[2] * Math.sin(a), q[1], q[0] * Math.sin(a) + q[2] * Math.cos(a)]); }, { n: (p) => [p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1], p[0] * Math.sin(a) + p[2] * Math.cos(a)] }); b.box(C, [0.13, (d1 - d0) / 2, (c1 - c0) / 2], 11, { b: 0.03, xf: f }); } g.lathe([[0, -0.03], [1.25, -0.03], [1.25, 0.03], [0, 0.03]], 2, { xf, open: true, seg: 40 }); b.lathe([[0.98, -0.18], [1.32, -0.18], [1.32, 0.16], [0.98, 0.16]], 5, { xf, seg: 48 }); }
      } else if (s.mode === 'gas') {
        const h = Math.max(2.2, Math.min(s.L, 13) / 2); path = [[x - 8, 1.5], [x, 0.9], [x + 8, 1.5]]; base(); const xf = frame(C, [1, 0, 0]); for (const q of [-0.55, 0.55]) { b.box([x + q * h, 3.7, z], [0.4, 1.4, 1.5], 0); b.lathe([[2.1, -0.4], [2.35, -0.4], [2.35, 0.4], [2.1, 0.4]], 0, { xf: frame([x + q * h, H, z], [1, 0, 0]) }); } g.lathe([[2.05, -h], [2.05, h]], 6, { xf, open: true, seg: 56 }); g.lathe([[1.92, -h], [1.92, h]], 6, { xf, open: true, seg: 56 }); for (const q of [-1, 1]) { b.lathe([[1.7, q * h], [2.6, q * h], [2.6, q * (h + 0.55)], [1.7, q * (h + 0.55)]], 1, { xf, seg: 56 }); g.lathe([[0, q * (h + 0.25)], [1.75, q * (h + 0.25)]], 0, { xf, open: true }); const c = [x + q * h * 0.55, H + 2, z]; g.cyl(c, V.add(c, [0, 1.8, 0]), 0.36, 6, 20); b.cyl(V.add(c, [0, 1.0, -0.9]), V.add(c, [0, 1.0, 0.9]), 0.42, 11, 20); b.box(V.add(c, [0, 1.0, 1.15]), [0.7, 0.2, 0.2], 12); b.cyl(V.add(c, [0, 1.8, 0]), V.add(c, [0, 2.5, 0]), 0.5, 5, 20); }
      } else if (s.mode === 'atr') {
        const th = s.theta * RAD, y0 = 10, dy = y0 - H, half = s.bounce > 1 ? 1.9 : 0, dx = Math.min(5.6, dy * Math.tan(th)) + half, mA = [x - dx, H, z], mB = [x + dx, H, z]; b.box([x, 1.4, z], [6.8, 0.5, 3.4], 1); for (const q of [-1, 1]) b.box([x + q * 6.7, 5.6, z], [0.22, 4.0, 3.2], 1);
        // 顶板与晶体
        const r = s.bounce > 1 ? 2.6 : 0.75; for (const [c, w, d, u] of [[x - (6.9 + r) / 2, (6.9 - r) / 2, 3.3, z], [x + (6.9 + r) / 2, (6.9 - r) / 2, 3.3, z], [x, r, (3.3 - 0.6) / 2, z - 1.95], [x, r, (3.3 - 0.6) / 2, z + 1.95]]) b.box([c, y0 - 0.22, u], [w, 0.2, d], 0, { b: 0.04 });
        const cm = { diamond: 5, znse: 3, ge: 4, si: 4 }[s.crystal]; if (s.bounce > 1) { g.box([x, y0 - 0.21, z], [2.5, 0.2, 0.55], cm, { b: 0.08 }); } else { b.lathe([[0.32, y0 - 0.02], [0.78, y0 - 0.02], [0.78, y0 - 0.5], [0.42, y0 - 0.9], [0.32, y0 - 0.5]], 5, { xf: Object.assign((p) => [p[0] + x, p[1], p[2] + z], { n: (n) => n }) }); g.lathe([[0, y0], [0.32, y0], [0.32, y0 - 0.2], [0, y0 - 0.55]], cm, { xf: Object.assign((p) => [p[0] + x, p[1], p[2] + z], { n: (n) => n }), open: true, seg: 32 }); }
        this.flat(b, mA, V.norm([Math.sin(th) - 1, Math.cos(th), 0]), 0.85); this.flat(b, mB, V.norm([1 - Math.sin(th), Math.cos(th), 0]), 0.85);
        // 加压塔
        if (s.phase !== 'liquid') { b.box([x, 13.2, z - 3.9], [1.2, 6.2, 0.7], 0); b.box([x, 18.2, z - 1.7], [1.2, 0.9, 2.9], 0); b.cyl([x, 17.2, z], [x, 16.2, z], 0.75, 1); mv.cyl([x, 10.35, z], [x, 12.2, z], 0.42, 5); mv.lathe([[0, 10.2], [0.24, 10.2], [0.42, 10.6]], 5, { xf: Object.assign((p) => [p[0] + x, p[1], p[2] + z], { n: (n) => n }), open: true }); mv.cyl([x, 12.2, z], [x, 20.4, z], 0.62, 5); mv.cyl([x, 20.0, z], [x, 21.4, z], 1.7, 1, 48); mv.lathe([[1.72, 20.25], [1.72, 21.1]], 13, { xf: Object.assign((p) => [p[0] + x, p[1], p[2] + z], { n: (n) => n }), open: true, seg: 48 }); }
        const Y = (p) => [p[0] + x, p[1] + y0, p[2] + z], xs = Object.assign(Y, { n: (n) => n }); if (s.phase === 'liquid') { const q = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * 1.45; q.push([(s.bounce > 1 ? 1.6 : 0.95) * Math.sin(a), 0.32 * Math.cos(a)]); } g.lathe(q, 2, { xf: xs, open: true }); } else if (s.form === 'powder') { const q = []; for (let i = 0; i <= 10; i++) { const a = i / 10; q.push([1.05 * a, 0.2 * (1 - a * a)]); } b.lathe(q, 14, { xf: xs, open: true, seg: 40 }); } else b.box([x, y0 + 0.09, z], s.bounce > 1 ? [2.5, 0.08, 0.9] : [1.5, 0.08, 1.15], 10, { b: 0.03 });
        path = { v: [mA, mB], y: y0, half, up: 1 };
      } else if (s.mode === 'ras') {
        const th = Math.min(s.theta, 86) * RAD, L = Math.min(5.4, 3.4 * Math.tan(th)), dy = L / Math.tan(th), y0 = H - dy, mA = [x - L, H, z], mB = [x + L, H, z]; b.box([x, 1.35, z], [6.8, 0.45, 3.4], 1); b.box([x, (y0 + 1.6) / 2, z], [1.6, (y0 - 2.0) / 2, 1.6], 1); b.box([x, y0 - 0.22, z], [2.7, 0.18, 1.7], 0, { b: 0.05 }); b.box([x, y0 - 0.04, z], [2.4, 0.04, 1.4], s.metal === 'none' ? 10 : 16, { b: 0.02 });
        this.flat(b, mA, V.norm([Math.sin(th) - 1, -Math.cos(th), 0]), 1.05); this.flat(b, mB, V.norm([1 - Math.sin(th), -Math.cos(th), 0]), 1.05); for (const q of [-1, 1]) { b.box([x + q * 6.6, 5.6, z - 2.6], [0.25, 4.0, 0.35], 0); b.box([x + q * (L + 6.6) / 2, H + 0.0, z - 1.9], [Math.abs(6.6 - L) / 2 + 0.3, 0.22, 0.22], 0); }
        path = { v: [mA, mB], y: y0, half: 0, up: -1 };
      } else { // 漫反射
        const cup = [x, 5.4, z], A = [x - 4.6, H, z], B = [x + 4.6, H, z], eA = [x - 3.9, 12, z], eB = [x + 3.9, 12, z]; b.box([x, 1.35, z], [6.8, 0.45, 3.4], 1); b.cyl([x, 1.8, z], [x, 5.0, z], 1.1, 0, 40); b.lathe([[0.75, 4.7], [1.15, 4.7], [1.15, 5.42], [0.75, 5.42]], 5, { xf: Object.assign((p) => [p[0] + x, p[1], p[2] + z], { n: (n) => n }) }); const q = []; for (let i = 0; i <= 8; i++) q.push([(0.76 * i) / 8, 5.44 - 0.03 * (i / 8) ** 2]); b.lathe(q, 14, { xf: Object.assign((p) => [p[0] + x, p[1], p[2] + z], { n: (n) => n }), open: true });
        const nb = (a, c, d) => V.norm(V.add(V.norm(V.sub(a, c)), V.norm(V.sub(d, c)))); this.flat(b, A, nb([x - 9, H, z], A, eA), 0.95); this.flat(b, B, nb([x + 9, H, z], B, eB), 0.95); this.mirror(b, eA, nb(A, eA, cup), 2.3, { dish: 0.6, post: false }); this.mirror(b, eB, nb(B, eB, cup), 2.3, { dish: 0.6, post: false }); for (const q of [-1, 1]) b.box([x + q * 6.4, 7.6, z - 2.4], [0.3, 6.0, 0.4], 0); b.box([x, 13.5, z - 2.4], [6.6, 0.35, 0.4], 0); path = { d: [A, eA, cup, eB, B] };
      }
      if (s.pol !== 'u') { const P = [x - 6.6, H, z]; b.lathe([[1.5, -0.3], [2.3, -0.3], [2.3, 0.3], [1.5, 0.3]], 13, { xf: frame(P, [1, 0, 0]), seg: 60 }); g.lathe([[0, 0], [1.5, 0]], 1, { xf: frame(P, [1, 0, 0]), open: true }); b.cyl([P[0], 1.5, z], [P[0], H - 2.3, z], 0.35, 0); }
      this.acc = { m: b.build(G), g: g.build(G), mv: mv.v.length ? mv.build(G) : null, path }; this.shDirty = 3;
    }
    flat(b, p, n, r) { const xf = frame(p, n); b.lathe([[r, 0], [0, 0]], 2, { xf, open: true }); b.lathe([[r, 0], [r + 0.14, -0.06], [r + 0.14, -0.6], [0, -0.6]], 1, { xf, open: true }); }

    buildSegments() {
      const G = this.G, gl = G.gl; this.segMax = 320; this.segData = new Float32Array(this.segMax * 13); this.segN = 0; this.segVao = gl.createVertexArray(); this.segBuf = gl.createBuffer(); gl.bindVertexArray(this.segVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.segBuf); gl.bufferData(gl.ARRAY_BUFFER, this.segData.byteLength, gl.DYNAMIC_DRAW);
      [[3, 0], [3, 3], [2, 6], [4, 8], [1, 12]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, o * 4); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(G.vao);
    }
    seg(a, b, w0, w1, c, al, st = 0) { if (this.segN < this.segMax) this.segData.set([...a, ...b, w0, w1, ...c, al, st], this.segN++ * 13); }
    px(q) { const w = M.apply(this.C.vp, q)[3]; return this.h / 2 / (this.C.tan[1] * Math.max(0.5, w)); }
    /* 锥形光束：半径 cm → 屏幕像素 */
    cone(a, b, ra, rb, c, al) { const n = Math.max(1, Math.min(4, Math.round(V.len(V.sub(b, a)) / 6))); for (let i = 0; i < n; i++) { const p = V.lerp(a, b, i / n), q = V.lerp(a, b, (i + 1) / n), r0 = mix(ra, rb, i / n), r1 = mix(ra, rb, (i + 1) / n), k = (r) => al * Math.min(2.6, 0.62 / Math.max(r, 0.22) ** 0.75); this.seg(p, q, Math.max(0.8, r0 * this.px(p)), Math.max(0.8, r1 * this.px(q)), c, (k(r0) + k(r1)) / 2); } }

    resize(w, h) {
      w = Math.max(64, Math.round(w)); h = Math.max(64, Math.round(h)); if (this.w === w && this.h === h) return; const G = this.G; this.w = w; this.h = h;
      for (const f of ['main', 'fx', 'ldr', 'aoF']) if (this[f]) { if (f !== 'fx') G.disposeFbo(this[f]); else G.gl.deleteFramebuffer(this.fx.fb); } (this.mips || []).forEach((m) => G.disposeFbo(m));
      const hdr = G.texture(w, h, 'RGBA16F', { filter: 'linear' }), lin = G.texture(w, h, 'R32F'); this.main = G.fbo([hdr, lin], { depth: true }); this.fx = G.fbo([hdr]); this.ldr = G.fbo(G.texture(w, h, 'RGBA8', { filter: 'linear' })); this.aoF = G.fbo(G.texture(w >> 1, h >> 1, 'R8', { filter: 'linear' })); this.mips = []; let mw = w, mh = h; for (let i = 0; i < 6; i++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); this.mips.push(G.fbo(G.texture(mw, mh, 'RGBA16F', { filter: 'linear' }))); }
    }

    /* 动镜位置与此刻的干涉强度 */
    drive(dt, ifg, n) {
      const s = this.st, T = s.scanT || 1.6; this.phase = (this.phase + dt / T) % 1; const p = this.phase, u = p < 0.8 ? p / 0.8 : 1 - (p - 0.8) / 0.2, e = u * u * (3 - 2 * u) * 0.12 + u * 0.88; this.u = e; let I = 0.5; this.scanning = p < 0.8;
      if (ifg && n) { const NS = F.bench.NS, j = Math.round(e * e * (n + NS)) - 0; let m = this.ifMax; if (this.ifSrc !== ifg) { m = 0; for (const v of ifg) m = Math.max(m, Math.abs(v)); this.ifMax = m; this.ifSrc = ifg; } const w = Math.max(1, Math.round(ifg.length * 0.0012)), a = ifg[F.clamp(j + Math.round((Math.random() - 0.5) * w), 0, ifg.length - 1)] / (m || 1); I = 0.5 + 0.5 * Math.sign(a) * Math.abs(a) ** 0.45; }
      this.I = mix(this.I ?? 0.5, I, 0.6); this.movZ = e * s.trav;
    }

    render(dt, time, rect, dpr) {
      const G = this.G, gl = G.gl, P = this.P, s = this.st; this.resize(rect.w * dpr * this.scale, rect.h * dpr * this.scale); this.cam.update(dt); this.buildAccessory();
      const C = (this.C = this.cam.matrices(rect.w / rect.h)), cu = { uCam: C.eye, uCR: C.r, uCU: C.u, uCF: C.f, uTan: C.tan, uRes: [this.w, this.h], uZ: [C.near, C.far], uVP: C.vp, uTime: time }; s.aniP += (s.press - s.aniP) * (1 - Math.exp(-dt * 5));
      const mv = shift(0, 0, this.movZ || 0), an = shift(0, (1 - s.aniP) * 1.6, 0), det = s.det === 'mct' ? this.mMct : this.mDtgs, list = [[this.mStatic, ID], [this.mMov, mv], [det, ID], [this.acc.m, ID]]; if (this.acc.mv) list.push([this.acc.mv, an]);
      G.blend(null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      G.target(this.shFbo); gl.clearColor(1, 1, 1, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); G.use(P.depth, { uVP: this.SM }); for (const [m, x] of list) { G.set(P.depth, 'uModel', x); G.drawMesh(m); }
      G.target(this.main); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const mc = { au: [1, 0.77, 0.38], al: [0.91, 0.92, 0.92], cu: [0.95, 0.64, 0.54], ag: [0.96, 0.95, 0.92], pt: [0.68, 0.65, 0.6] }[s.metal];
      G.use(P.mesh, Object.assign({ uShadow: this.shTex, uSM: this.SM, uHeat: 1, uHot: 1, uGlow: N.src, uSamp: s.mode === 'ras' && mc ? [...mc.map((v, i) => v * (0.55 + 0.45 * s.color[i])), 0.2] : [...s.color, s.mode === 'drifts' && s.neat ? 1.9 : 0.55] }, cu)); for (const [m, x] of list) { G.set(P.mesh, 'uModel', x); G.drawMesh(m); }
      G.use(P.bg, cu); G.tri(); gl.disable(gl.DEPTH_TEST);
      G.target(this.aoF); G.use(P.ao, Object.assign({ uDepth: this.main.tex[1], uPxl: [1 / this.aoF.w, 1 / this.aoF.h] }, cu)); G.tri();
      G.target(this.fx); G.blend('over'); G.use(P.glass, Object.assign({ uDepth: this.main.tex[1], uXray: 0, uModel: ID, uTint: [...s.color, s.alpha] }, cu)); G.drawMesh(this.gStatic); G.drawMesh(this.acc.g);
      G.blend('add'); this.segN = 0; if (this.view.beam) this.beams(); if (this.view.cover) for (const [a, b] of this.cover) this.seg(a, b, 0.6, 0.6, [0.55, 0.62, 0.7], 0.42, 1);
      if (this.segN) { gl.bindBuffer(gl.ARRAY_BUFFER, this.segBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.segData, 0, this.segN * 13); G.use(P.beam, { uVP: C.vp, uRes: [this.w, this.h], uDepth: this.main.tex[1], uXray: 0.03, uTime: time }); gl.bindVertexArray(this.segVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.segN); gl.bindVertexArray(G.vao); }
      G.blend(null); let src = this.main.tex[0]; this.mips.forEach((m, i) => { G.target(m); G.use(P.down, { uSrc: src, uPxl: [1 / src.w, 1 / src.h], uFirst: i === 0 ? 1 : 0 }); G.tri(); src = m.tex[0]; });
      G.blend('add'); for (let i = this.mips.length - 1; i > 0; i--) { G.target(this.mips[i - 1]); const t = this.mips[i].tex[0]; G.use(P.up, { uSrc: t, uPxl: [1 / t.w, 1 / t.h], uK: 0.72 }); G.tri(); } G.blend(null);
      G.target(this.ldr); G.use(P.tone, { uSrc: this.main.tex[0], uBloom: this.mips[0].tex[0], uAO: this.aoF.tex[0], uRes: [this.w, this.h], uTime: time, uExp: this.exposure }); G.tri();
    }

    beams() {
      const s = this.st, ir = [1.0, 0.40, 0.11], red = [1.0, 0.07, 0.05], R = 1.75, ra = 0.12 + s.ap * 0.055, m = [N.mov[0], H, N.mov[2] + (this.movZ || 0)], fl = 0.35 + 0.65 * Math.min(1, s.ap / 6), a0 = 0.36, a1 = a0 * fl, I = this.I ?? 0.5, out = a1 * (0.35 + 1.1 * I), T = Math.max(0, Math.min(1, s.T)), o2 = out * T;
      this.cone(N.src, N.tor, 0.5, 1.6, ir, a0 * 1.2); this.cone(N.tor, N.ap, 1.6, 0.5, ir, a0 * 1.2); this.cone(N.ap, N.col, ra, R, ir, a1); this.cone(N.col, N.bs, R, R, ir, a1); this.cone(N.bs, N.fix, R, R, ir, a1 * 0.7); this.cone(N.bs, m, R, R, ir, a1 * 0.7); this.cone(N.bs, N.fold, R, R, ir, out); this.cone(N.fold, N.foc, R, R, ir, out);
      const x = N.smp[0], z = N.smp[2], p = this.acc.path;
      if (Array.isArray(p)) { const r = p[1][1]; this.cone(N.foc, N.smp, R, r, ir, out); this.cone(N.smp, N.rec, r, R, ir, o2); }
      else if (p.v) { const [A, B] = p.v, c0 = [x - p.half, p.y, z], c1 = [x + p.half, p.y, z], q = (t) => R * (1 - t) + 0.3 * t, tA = (A[0] - N.foc[0]) / 11.5; this.cone(N.foc, A, R, q(tA), ir, out); this.cone(A, c0, q(tA), 0.2, ir, out); if (p.half) { const k = s.bounce, w = (2 * p.half) / Math.max(1, k - 1), yb = p.y - 0.38; for (let i = 0; i < k - 1; i++) { const u = [c0[0] + i * w, p.y - 0.02, z], v = [u[0] + w / 2, yb, z], e = [u[0] + w, p.y - 0.02, z], al = out * T ** ((i + 1) / k) * 1.2; this.cone(u, v, 0.13, 0.13, ir, al); this.cone(v, e, 0.13, 0.13, ir, al); } } this.cone(c1, B, 0.2, q(tA), ir, o2); this.cone(B, N.rec, q(tA), R, ir, o2); }
      else { const [A, a, c, b, B] = p.d; this.cone(N.foc, A, R, 0.95, ir, out); this.cone(A, a, 0.95, 1.4, ir, out); this.cone(a, c, 1.4, 0.3, ir, out); for (let i = 0; i < 9; i++) { const t = ((i + 0.5) / 9) * Math.PI, e = [c[0] + Math.cos(t) * 2.6, c[1] + Math.sin(t) * 2.6, c[2]]; this.seg(c, e, 1.2, 5, ir, o2 * 0.22); } this.cone(c, b, 0.3, 1.4, ir, o2); this.cone(b, B, 1.4, 0.95, ir, o2); this.cone(B, N.rec, 0.95, R, ir, o2); }
      this.cone(N.rec, N.ell, R, R, ir, o2); this.cone(N.ell, N.det, R, 0.16, ir, o2);
      const L = (a, b, k = 1) => this.seg(a, b, 1.1, 1.1, red, 0.85 * k, 1), f = 0.5 + 0.5 * Math.sin((this.movZ || 0) * 400); L(N.hene, N.hm); L(N.hm, N.bs); L(N.bs, N.fix, 0.7); L(N.bs, m, 0.7); L(N.bs, N.diode, 0.25 + f);
      if (s.pol !== 'u') { const q = [x - 6.6, H, z], d = s.pol === 'p' ? [0, 1.4, 0] : [0, 0, 1.4]; this.seg(V.sub(q, d), V.add(q, d), 1.4, 1.4, [0.7, 0.8, 1.3], 1, 1); }
    }

    present(rect, dpr, canvasH) {
      const G = this.G, gl = G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST);
      const x = Math.round(rect.x * dpr), y = Math.round(canvasH - (rect.y + rect.h) * dpr), w = Math.round(rect.w * dpr), h = Math.round(rect.h * dpr); gl.viewport(x, y, w, h); gl.scissor(x, y, w, h); G.use(this.P.fxaa, { uSrc: this.ldr.tex[0], uPxl: [1 / this.w, 1 / this.h], uOrg: [x, y], uSize: [w, h] }); G.tri(); gl.disable(gl.SCISSOR_TEST);
    }
    project(q, rect) { const v = M.apply(this.C.vp, q); return { x: (v[0] * 0.5 + 0.5) * rect.w, y: (0.5 - v[1] * 0.5) * rect.h, w: v[3] }; }
  }
  F.Scene = Scene;
})();
