/* 五种试样。薄箔由厚度、弯曲、晶粒与缺陷描述，交给多束动力学计算；高倍下的颗粒、界面与碳膜给出原子坐标，交给多层法。
 * 坐标单位 nm：x 向右，y 向上，z 沿电子前进方向，箔的中面在 z = 0。箔的形状函数在 JS 与 GLSL 中各写一份，由 tests 核对。 */
(function (root) {
  const T = (root.TEM = root.TEM || {}), { dot, cross, nrm, app3, mul3 } = T, C = T.crystals, S2 = Math.SQRT1_2;
  const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const inv3 = (m) => T.tr3(m); // 正交阵

  /* ---------- 薄箔 ---------- */
  const cu = {
    id: 'cu', kind: 'foil', X: C.Cu, sym: 'Cu', name: '铜合金薄箔', note: '位错、层错与孪晶', tint: '#c98a5b', rho: 8.96,
    t: [20, 300, 120], fov: [80, 3200], world: [1600, 1200], view: { fov: 1900, cx: -60, cy: -190 }, sa: 500,
    hole: [-1350, -1050, 600], bend: 1, grains: [T.orient([0, 1, 1], [1, 0, 0])],
  };
  cu.grains.push(T.mirror(cu.grains[0], [1, 1, -1]), T.orient([0.42, 0.55, 1], [1, -0.35, -0.2]));
  /* (111) 面上的位错：柏氏矢量 b1 = a/2[01-1]、b2 = a/2[10-1]、b3 = a/2[1-10]；(x, y) 为位错线与中面的交点，th 为线方向与 y 轴的夹角 */
  cu.burgers = [[0, 0.5, -0.5], [0.5, 0, -0.5], [0.5, -0.5, 0]]; cu.bname = ['a/2[01-1]', 'a/2[10-1]', 'a/2[1-10]'];
  const nSlip = nrm(app3(cu.grains[0], [1, 1, 1])), pSlip = cross([0, 1, 0], nSlip); // 滑移面内垂直于 y 的方向
  const line = (x, y, k, th, sg = 1) => {
    const a = (th * Math.PI) / 180, u = nrm([pSlip[0] * Math.sin(a), Math.cos(a), pSlip[2] * Math.sin(a)]), b = app3(cu.grains[0], cu.burgers[k]).map((v) => sg * v * C.Cu.a), bs = dot(b, u);
    return { p: [x, y, 0], k, u, n: nSlip, e: cross(nSlip, u), b, be: b.map((v, i) => v - bs * u[i]), bu: cross(b, u) };
  };
  cu.lines = [line(-560, 80, 0, 13), line(-430, -40, 1, 12, -1), line(-300, 30, 2, 14), line(-150, -120, 0, 11, -1), line(-20, 60, 1, 14), line(105, -60, 2, 12, -1), line(240, 20, 0, 13), line(360, -130, 1, 12, -1), line(480, -30, 2, 13), line(700, -420, 0, -12, -1), line(840, -520, 1, -13), line(990, -460, 2, -12, -1)];
  /* 层错：位移 a/3[111]。side 为 ±1 时分别位于 (111) 与 (-111) 面，迹线平行于 y */
  const rf = app3(cu.grains[0], [1 / 3, 1 / 3, 1 / 3]).map((v) => v * C.Cu.a);
  cu.faults = [{ x: -40, y0: -980, y1: -560, n: nSlip, R: rf }, { x: 420, y0: -1020, y1: -640, n: [-nSlip[0], 0, nSlip[2]], R: [-rf[0], 0, rf[2]] }];
  cu.twin = { n: [C.Cu.a * 0 + 0.57735, 0.81650], c: 640, w: 90 }; cu.gb = { n: [0.8, 0.6], c: 1290 };

  const x = {
    id: 'x', kind: 'foil', X: C.Fe, sym: '?', name: '未知晶体', note: '用衍射花样标定', tint: '#8f9aa3', rho: 7.87,
    t: [20, 200, 60], fov: [80, 3200], world: [1600, 1200], view: { fov: 2200, cx: 60, cy: 0 }, sa: 500,
    hole: [1500, -1150, 700], bend: 0.8, grains: [T.mul3([[Math.cos(0.31), -Math.sin(0.31), 0], [Math.sin(0.31), Math.cos(0.31), 0], [0, 0, 1]], T.orient([0, 0, 1], [1, 0, 0]))], lines: [], faults: [],
  };

  /* 厚度（相对中心处）、弯曲梯度与晶粒编号 */
  const holeR = (s, a) => s.hole[2] * (1 + 0.06 * Math.sin(3 * a + 1) + 0.04 * Math.sin(5 * a + 2) + 0.025 * Math.sin(9 * a));
  T.foil = {
    thick(s, x, y, t) { const dx = x - s.hole[0], dy = y - s.hole[1], e = Math.hypot(dx, dy) - holeR(s, Math.atan2(dy, dx)); return e <= 0 ? 0 : t * 1.22 * (1 - Math.exp(-e / 650)); },
    bend(s, x, y) { const a = 0.0095 * s.bend * Math.sin((x + 0.55 * y) / 1000), b = 0.0075 * s.bend * Math.sin((y - 0.45 * x) / 820), c = 0.0016 * s.bend * (Math.sin((x - y) / 380 + 0.8) - Math.sin(0.8)); return [a - 0.45 * b + c, 0.55 * a + b - c]; },
    grain(s, x, y) { if (s.gb && x * s.gb.n[0] + y * s.gb.n[1] > s.gb.c + 26 * Math.sin((x * 0.6 - y * 0.8) / 170)) return 2; if (s.twin && Math.abs(x * s.twin.n[0] + y * s.twin.n[1] - s.twin.c) < s.twin.w) return 1; return 0; },
  };
  T.foil.glsl = `
uniform vec4 uHole;uniform float uBendK;uniform vec4 uTwin;uniform vec4 uGb;
float thick(vec2 p){vec2 d=p-uHole.xy;float a=atan(d.y,d.x),r=uHole.z*(1.+.06*sin(3.*a+1.)+.04*sin(5.*a+2.)+.025*sin(9.*a)),e=length(d)-r;return e<=0.?0.:uHole.w*1.22*(1.-exp(-e/650.));}
vec2 bend(vec2 p){float a=.0095*uBendK*sin((p.x+.55*p.y)/1000.),b=.0075*uBendK*sin((p.y-.45*p.x)/820.),c=.0016*uBendK*(sin((p.x-p.y)/380.+.8)-sin(.8));return vec2(a-.45*b+c,.55*a+b-c);}
int grain(vec2 p){if(uGb.w>.5&&dot(p,uGb.xy)>uGb.z+26.*sin((p.x*.6-p.y*.8)/170.))return 2;if(uTwin.w>0.&&abs(dot(p,uTwin.xy)-uTwin.z)<uTwin.w)return 1;return 0;}
`;
  /* 弯曲引起的偏离参量变化 δs = c·∇w；d 为电子束方向（试样坐标系） */
  T.bendCoef = (g0, d) => [-(g0[0] * d[2] - g0[2] * d[0]), -(g0[1] * d[2] - g0[2] * d[1])];

  /* ---------- 金颗粒 / 碳膜 ---------- */
  const au = {
    id: 'au', kind: 'atoms', X: C.Au, sym: 'Au', name: '金颗粒 / 碳膜', note: '多晶环与晶格像', tint: '#d9b24c', rho: 19.3, film: { el: 'C', rho: 2.0, t0: 4 },
    t: [2, 20, 4], tname: '碳膜厚度', fov: [6, 400], world: [230, 175], view: { fov: 150, cx: 0, cy: 0 }, sa: 200, atomFov: 26,
  };
  /* 截角八面体：|x|+|y|+|z| ≤ 1.5h，|x|,|y|,|z| ≤ h；含孪晶的颗粒由互为镜像的两半组成 */
  const s3 = 1 / Math.sqrt(3); au.faces = [];
  for (const i of [-1, 1]) { au.faces.push([i, 0, 0, 1], [0, i, 0, 1], [0, 0, i, 1]); for (const j of [-1, 1]) for (const k of [-1, 1]) au.faces.push([i * s3, j * s3, k * s3, 1.5 * s3]); }
  {
    const r = rng(20240417), P = [], rnd = (z, a) => { const O = T.orient(z, [0.3, 1, -0.2]), c = Math.cos(a), s = Math.sin(a); return mul3([[c, -s, 0], [s, c, 0], [0, 0, 1]], O); };
    const put = (x, y, D, O, n) => P.push({ x, y, D, h: D * 0.455, parts: n ? [{ O, cut: n }, { O: T.mirror(O, n), cut: n }] : [{ O, cut: null }] });
    put(0, 0, 7.4, rnd([1, 1, 0], 0.35), [1, -1, 1]); put(9.6, 3.4, 5.6, rnd([1, 1, 0], 1.2), null); put(-8.8, 5.2, 6.2, rnd([1, 0, 0], 0.5), null); put(3.4, -9.4, 5.2, rnd([1.15, 1, 0.1], 2.1), [1, -1, 1]); put(-7.6, -6.6, 5.8, rnd([1, 1, 1], 0.2), null);
    for (let k = 0; k < 9000 && P.length < 520; k++) {
      const x = (r() * 2 - 1) * 235, y = (r() * 2 - 1) * 180, D = 4.6 + 11 * r() ** 2.6, z = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1], l = Math.hypot(...z); if (l > 1 || l < 0.1) continue;
      if (P.some((q) => Math.hypot(q.x - x, q.y - y) < (q.D + D) * 0.56 + 0.5)) continue; put(x, y, D, rnd(z, r() * 6.283), r() < 0.35 ? [1, -1, 1] : null);
    }
    au.particles = P;
  }
  au.domains = au.particles.flatMap((p) => p.parts.map((q, k) => ({ p, O: q.O, cut: q.cut ? nrm(q.cut) : null, frac: q.cut ? 0.5 : 1, k })));

  /* ---------- 硅 / 二氧化硅界面 ---------- */
  const si = {
    id: 'si', kind: 'atoms', X: C.Si, sym: 'Si', name: '硅 / 二氧化硅界面', note: '沿 [110] 观察的高分辨像', tint: '#8fa7c4', rho: 2.33, film: { el: 'O', rho: 2.2, t0: 0 },
    t: [2, 20, 6], fov: [3, 24], world: [14, 10], view: { fov: 11, cx: 0, cy: 0.2 }, sa: 200, atomFov: 99, O: T.orient([1, 1, 0], [1, -1, 0]), oxide: 2.285,
  };
  si.surf = (x) => si.oxide + (x > 1.7 ? 0.1358 : 0) - (x < -4.6 ? 0.2715 : 0);
  /* 沿 [110] 投影的原子柱，每个周期 a/√2 内的坐标 [x, y, z]；含一条孪晶片层与一根洛默位错 */
  si.columns = (box) => {
    const a = C.Si.a, O = si.O, out = [], tw = nrm(app3(O, [1, -1, 1])), d = a * s3, m1 = 4.5, N = 6, cx = 5.2, cy = 0, core = [-2.95, -2.9], bv = a * S2, nu = 0.28, hx = box.x + box.w / 2 + 1, hy = box.y + box.h / 2 + 1, lx = box.x - box.w / 2 - 1, ly = box.y - box.h / 2 - 1;
    const inTw = (x, y) => { const s = (x - cx) * tw[0] + (y - cy) * tw[1]; return s > (m1 - 9) * d && s < (m1 - 9 + N) * d; };
    // 一个投影晶胞内的四个原子
    const cell = []; for (const b of C.Si.basis) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const p = app3(O, [(b[0] + i) * a, (b[1] + j) * a, (b[2] + k) * a]); if (p[0] > -1e-6 && p[0] < bv - 1e-6 && p[1] > -1e-6 && p[1] < a - 1e-6 && p[2] > -1e-6 && p[2] < bv - 1e-6) cell.push(p); }
    // 让片层边界正好落在键的中点面上
    const off = [cx, cy], add = (x, y, z, twin) => {
      if (twin) { const s = (x - cx) * tw[0] + (y - cy) * tw[1] - (m1 - 9) * d; x -= 2 * s * tw[0]; y -= 2 * s * tw[1]; }
      if (inTw(x, y) !== twin) return;
      const X = x - core[0], Y = y - core[1], r2 = X * X + Y * Y + 1e-4; x += (bv / 6.28319) * (Math.atan2(Y, X) + (X * Y) / (2 * (1 - nu) * r2)); y -= (bv / 6.28319) * (((1 - 2 * nu) / (4 * (1 - nu))) * Math.log(r2) + (X * X - Y * Y) / (4 * (1 - nu) * r2));
      if (x < lx || x > hx || y < ly || y > hy || y > si.surf(x)) return; out.push([x, y, z]);
    };
    for (const twin of [false, true]) { const m = twin ? 7 : 1; for (let i = Math.floor((lx - off[0] - m) / bv); i <= (hx - off[0] + m) / bv; i++) for (let j = Math.floor((ly - off[1] - m) / a); j <= (hy - off[1] + m) / a; j++) for (const p of cell) add(off[0] + i * bv + p[0], off[1] + j * a + p[1], p[2], twin); }
    return out;
  };

  /* ---------- 微孔碳膜 ---------- */
  const c = {
    id: 'c', kind: 'atoms', X: null, sym: 'C', name: '微孔碳膜', note: '离焦条纹与像散', tint: '#7d8287', rho: 2.0, film: { el: 'C', rho: 2.0, t0: 10 },
    t: [3, 40, 10], tname: '碳膜厚度', fov: [8, 1600], world: [900, 675], view: { fov: 300, cx: 40, cy: 0 }, sa: 200, atomFov: 22, holes: [[-120, 30, 95], [260, -190, 60], [330, 240, 130], [-420, 300, 80], [-520, -260, 150], [40, -420, 70], [700, -40, 90], [90, 520, 60], [-700, 80, 55]],
  };
  T.hole = (x, y) => { let m = 1e9; for (const h of c.holes) { const dx = x - h[0], dy = y - h[1], a = Math.atan2(dy, dx); m = Math.min(m, Math.hypot(dx, dy) - h[2] * (1 + 0.05 * Math.sin(2 * a + h[0]) + 0.03 * Math.sin(5 * a + h[1]))); } return m; }; // 到孔边的距离，孔内为负

  T.specimens = { cu, au, si, c, x }; T.specOrder = ['cu', 'au', 'si', 'c', 'x'];

  /* 常用取向：晶带轴与双束条件，返回 [α, β]（°）。g 取箔的第一晶粒；s 为目标偏离参量 */
  T.tiltTo = (spec, z) => { const O = spec.grains ? spec.grains[0] : spec.O, v = nrm(app3(O, z)); return tiltFor(v[2] < 0 ? v.map((q) => -q) : v); };
  function tiltFor(v) { const b = Math.asin(Math.max(-1, Math.min(1, -v[0]))); void b; const a = Math.atan2(v[1], v[2]), w = Math.hypot(v[1], v[2]); return [(a * 180) / Math.PI, (-Math.atan2(v[0], w) * 180) / Math.PI]; }
  T.twoBeamTilt = (spec, hkl, kv, s = 0) => { // 从晶带轴出发绕 g 方向偏转，并沿 g 的垂线方向离开晶带轴，使其余强束远离布拉格条件
    const X = spec.X, O = spec.grains ? spec.grains[0] : spec.O, g0 = app3(O, hkl.map((v) => v / X.a)), gt = Math.hypot(g0[0], g0[1]), ph = Math.atan2(g0[1], g0[0]), K = 1 / T.lambda(kv), off = 0.085; let best = null;
    for (const sg of [1, -1]) { // 晶体转动 θ 使 s_g = s
      let lo = -0.05, hi = 0.05; const f = (th) => { const m = [Math.cos(ph) * -th - Math.sin(ph) * off * sg, Math.sin(ph) * -th + Math.cos(ph) * off * sg], l = Math.hypot(m[0], m[1], 1), z = [m[0] / l, m[1] / l, 1 / l], ab = tiltFor(z); const g = app3(T.tiltMatrix(ab[0], ab[1]), g0); return [T.excitation(g, kv) - s, ab]; };
      const sl = Math.sign(f(hi)[0] - f(lo)[0]); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m)[0] * sl > 0) hi = m; else lo = m; } const ab = f((lo + hi) / 2)[1]; if (!best || Math.hypot(...ab) < Math.hypot(...best)) best = ab;
    }
    void gt; void K; return best;
  };

  /* 薄箔有弯曲：点 (x, y) 处的局部偏离参量，以及使该处偏离参量等于 s 的 β */
  T.localS = (spec, R, hkl, kv, x, y) => { const g0 = app3(spec.grains[0], hkl.map((v) => v / spec.X.a)), c = T.bendCoef(g0, R[2]), w = T.foil.bend(spec, x, y); return T.excitation(app3(R, g0), kv) + c[0] * w[0] + c[1] * w[1]; };
  T.localTilt = (spec, hkl, kv, s, x, y, alpha) => { const f = (b) => T.localS(spec, T.tiltMatrix(alpha, b), hkl, kv, x, y) - s; let b = 0; for (let i = 0; i < 20; i++) b -= (f(b) * 0.01) / (f(b + 0.01) - f(b)); return b; }; // α 给定，求 β

  void inv3;
  if (typeof module !== 'undefined') module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
