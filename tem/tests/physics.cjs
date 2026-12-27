/* 物理核心自检：在 tem 文件夹中运行 node tests/physics.cjs。只用解析结果、守恒律与晶体学关系核对，不依赖浏览器。 */
const T = require('../js/physics.js'); require('../js/specimens.js');
const C = T.crystals, S = T.specimens; let pass = 0; const fail = [];
const title = (t) => console.log('\n' + t), ok = (t, c, d = '') => { c ? pass++ : fail.push(t); console.log(`${c ? '通过' : '不符'}  ${t}${d ? '  ' + d : ''}`); };
const near = (t, v, e, tol, n = 4) => ok(t, Math.abs(v - e) <= tol, `计算 ${(+v).toFixed(n)}，应为 ${(+e).toFixed(n)}`), PI = Math.PI;

title('电子波');
{ // 由基本常数独立计算波长与相互作用常数
  const h = 6.62607015e-34, m = 9.1093837015e-31, e = 1.602176634e-19, c = 299792458;
  for (const kv of [80, 200, 300]) { const E = kv * 1e3 * e, p = Math.sqrt(2 * m * E * (1 + E / (2 * m * c * c))), L = h / p, s = (2 * PI * m * (1 + E / (m * c * c)) * e * L) / (h * h); near(`${kv} kV 波长 pm`, T.lambda(kv) * 1e3, L * 1e12, 1e-3); near(`${kv} kV 相互作用常数 mrad/(V·nm)`, T.sigma(kv) * 1e3, s * 1e-9 * 1e3, 2e-3 * s * 1e-6); }
}

title('晶体与结构因子');
near('Cu(111) 面间距 nm', T.dhkl(C.Cu, [1, 1, 1]), 0.3615 / Math.sqrt(3), 1e-9);
ok('面心立方：h、k、l 奇偶混杂时消光', [[1, 0, 0], [1, 1, 0], [2, 1, 1]].every((g) => T.Vg(C.Cu, ...g) === 0) && T.Vg(C.Cu, 1, 1, 1) > 0);
ok('体心立方：h+k+l 为奇数时消光', [[1, 0, 0], [1, 1, 1], [2, 1, 0]].every((g) => T.Vg(C.Fe, ...g) === 0) && T.Vg(C.Fe, 1, 1, 0) > 0);
ok('金刚石型：另有 200、222 消光', [[2, 0, 0], [2, 2, 2], [4, 2, 0]].every((g) => Math.abs(T.Vg(C.Si, ...g)) < 1e-9) && Math.abs(T.Vg(C.Si, 1, 1, 1)) > 0);
ok('平均内势在 10–30 V 之间', ['Cu', 'Al', 'Au', 'Fe', 'Si'].every((k) => { const v = T.Vg(C[k], 0, 0, 0); return v > 10 && v < 30; }), ['Cu', 'Al', 'Au', 'Fe', 'Si'].map((k) => `${k} ${T.Vg(C[k], 0, 0, 0).toFixed(1)}`).join('，') + ' V');

title('消光距离（100 kV，nm），对照 https://www.globalsino.com/EM/page4148.html');
{
  const tab = [['Al', [1, 1, 1], 56.3], ['Al', [2, 0, 0], 68.5], ['Al', [2, 2, 0], 114.4], ['Cu', [1, 1, 1], 28.6], ['Cu', [2, 0, 0], 32.6], ['Cu', [2, 2, 0], 47.3], ['Au', [1, 1, 1], 18.3], ['Au', [2, 0, 0], 20.2], ['Au', [2, 2, 0], 27.8], ['Si', [1, 1, 1], 60.2], ['Si', [2, 2, 0], 75.7], ['Si', [4, 0, 0], 126.8], ['Fe', [1, 1, 0], 28.6], ['Fe', [2, 0, 0], 41.2]];
  let w = 0; const o = tab.map(([e, g, v]) => { const x = T.xi(C[e], g, 100); w = Math.max(w, Math.abs(x / v - 1)); return `${e}${g.join('')} ${x.toFixed(1)}/${v}`; }); ok('14 个反射的偏差都小于 5%', w < 0.05, `最大 ${(w * 100).toFixed(1)}%  计算/表值：${o.join('，')}`);
}

title('动力学衍射');
{
  const kv = 200, X = { ...C.Cu, kappa: 0, V: {} }, O = T.orient([0, 1, 1], [1, 0, 0]), g = [1, 1, -1], xi = T.xi(X, g, kv);
  for (const s of [0, 0.012, -0.03]) { // 只留两束，与解析解比较
    const t = 90, B = [{ h: 0, k: 0, l: 0, m: 0, V: T.Vg(X, 0, 0, 0), s: 0, g: [0, 0, 0], g0: [0, 0, 0] }, { h: 1, k: 1, l: -1, m: Math.sqrt(3) / X.a, V: T.Vg(X, 1, 1, -1), s, g: [0, 0, 0], g0: [0, 0, 0] }], I = T.exitBeams(X, B, kv, t), w = Math.hypot(1 / xi, s);
    near(`双束解析解，s = ${s} nm⁻¹`, I[1], (Math.sin(PI * t * w) / (xi * w)) ** 2, 1e-6, 6);
  }
  const a = T.twoBeamTilt(S.cu, g, kv, 0), R = T.tiltMatrix(...a), B = T.beams(X, T.reflections(X, O), R, kv, 16, 0), I = T.exitBeams(X, B, kv, 120); near('无吸收时 16 束强度之和', I.reduce((p, q) => p + q, 0), 1, 1e-9, 9);
  const Y = C.Cu, J = T.exitBeams(Y, T.beams(Y, T.reflections(Y, O), R, kv, 16, 0), kv, 120); ok('有吸收时强度之和小于 1', J.reduce((p, q) => p + q, 0) < 1, J.reduce((p, q) => p + q, 0).toFixed(3));
  ok('电压越高，消光距离越长', T.xi(Y, g, 300) > T.xi(Y, g, 200) && T.xi(Y, g, 200) > T.xi(Y, g, 100), [100, 200, 300].map((k) => T.xi(Y, g, k).toFixed(1)).join(' < ') + ' nm');
}
for (const [g, n] of [[[1, 1, -1], '11-1'], [[1, -1, 1], '1-11'], [[2, 0, 0], '200'], [[0, 2, -2], '02-2']]) {
  const a = T.twoBeamTilt(S.cu, g, 200, 0), R = T.tiltMatrix(...a), G = T.app3(R, T.app3(S.cu.grains[0], g.map((v) => v / C.Cu.a))), I = T.exitBeams(C.Cu, T.beams(C.Cu, T.reflections(C.Cu, S.cu.grains[0]), R, 200, 16, 0), 200, 30), B = T.beams(C.Cu, T.reflections(C.Cu, S.cu.grains[0]), R, 200, 16, 0), k = B.findIndex((b) => b.h === g[0] && b.k === g[1] && b.l === g[2]);
  ok(`双束取向 g = ${n}：s = 0，且为最强衍射束`, Math.abs(T.excitation(G, 200)) < 1e-5 && I.every((v, i) => i === k || !B[i].m || v < I[k]), `α = ${a[0].toFixed(2)}°，β = ${a[1].toFixed(2)}°`);
}

title('物镜');
{
  const o = { kv: 200, df: 0, cs: 1.2, a1: 0 }, L = T.lambda(200), sz = T.scherzer(o); near('谢尔策离焦 −1.2√(Csλ) nm', sz, -1.2 * Math.sqrt(1.2e6 * L), 0.05, 1);
  o.df = sz; const k = Math.sqrt((-2 * sz) / (1.2e6 * L * L)); near('首个零点 nm，χ = 0 的解析解', T.imageRes(o), 1 / k, 2e-4); ok('谢尔策离焦下通带内 sin χ < 0', [0.5, 0.65, 0.8, 0.95].every((q) => Math.sin(T.chi(q * k, o)) < 0));
  ok('球差校正后信息极限更小', T.infoLimit({ ...o, cs: 0, df: 0 }) < T.infoLimit(o), `${T.infoLimit(o).toFixed(3)} → ${T.infoLimit({ ...o, cs: 0, df: 0 }).toFixed(3)} nm`);
  near('20 µm 光阑半径 nm⁻¹', T.apK(20, 200), 0.01 / 2.5 / L, 1e-6);
}

title('试样几何');
{
  const c = S.cu, O = c.grains[0], tb = c.burgers.map((b) => [[2, 0, 0], [1, 1, -1], [1, -1, 1], [0, 2, -2]].map((g) => Math.round(g[0] * b[0] + g[1] * b[1] + g[2] * b[2])));
  ok('g·b 表：200 使 b1、11-1 使 b3、1-11 使 b2 不可见', tb[0][0] === 0 && tb[2][1] === 0 && tb[1][2] === 0 && tb.flat().filter((v) => !v).length === 3, JSON.stringify(tb));
  const n = T.nrm(T.app3(O, [1, 1, -1])); ok('孪晶面 (11-1) 与箔面垂直，迹线方向正确', Math.abs(n[2]) < 1e-9 && Math.abs(Math.abs(n[0] * c.twin.n[0] + n[1] * c.twin.n[1]) - 1) < 1e-4);
  const tw = c.grains[1], h = T.app3(T.tr3(O), T.app3(tw, [1, 1, -1])); ok('孪晶与基体共有 (11-1) 面', Math.abs(Math.abs(T.dot(T.nrm(h), T.nrm([1, 1, -1]))) - 1) < 1e-9);
  ok('位错线躺在 (111) 面内', c.lines.every((l) => Math.abs(T.dot(l.u, T.nrm(T.app3(O, [1, 1, 1])))) < 1e-9)); ok('柏氏矢量长 a/√2', c.lines.every((l) => Math.abs(Math.hypot(...l.b) - C.Cu.a / Math.SQRT2) < 1e-9));
  const D = Math.min(...S.au.particles.map((p, i) => Math.min(...S.au.particles.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y) - (p.D + q.D) / 2)))); ok('金颗粒互不重叠', D > 0, `${S.au.particles.length} 颗，最小间隙 ${D.toFixed(2)} nm`);
}
{ // 硅：在三维中数每个原子的近邻。离开自由表面与视场边缘的原子应有四个键
  const s = S.si, pz = C.Si.a * Math.SQRT1_2, P = s.columns({ x: 0, y: -1, w: 20, h: 13 }), d0 = (C.Si.a * Math.sqrt(3)) / 4; let n4 = 0, n = 0, worst = 9;
  for (const p of P) { if (Math.abs(p[0]) > 9 || p[1] < -6.5 || p[1] > 1.4) continue; let c = 0; for (const q of P) for (const k of [-1, 0, 1]) { const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2] + k * pz); if (d > 1e-6 && d < d0 * 1.22) { c++; worst = Math.min(worst, d); } } n++; if (c === 4) n4++; }
  ok('硅原子为四配位（位错芯除外）', n4 / n > 0.98, `${n4}/${n}，最短键 ${worst.toFixed(3)} nm，完整晶体 ${d0.toFixed(3)} nm`);
}
console.log(`\n${pass} 项通过，${fail.length} 项不符${fail.length ? '：' + fail.join('；') : ''}`); process.exit(fail.length ? 1 : 0);
