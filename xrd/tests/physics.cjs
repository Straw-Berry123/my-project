/* 计算核心自检：在 xrd 文件夹中运行 node tests/physics.cjs。
 * 对照 NIST 标准物质证书、NIST 吸收系数、手册密度与解析关系，不依赖浏览器。 */
const X = require('../js/crystal.js'); for (const f of ['phases', 'engine', 'film', 'lab']) require(`../js/${f}.js`);
let pass = 0; const fail = [], RAD = Math.PI / 180;
const title = (t) => console.log('\n' + t), ok = (t, c, d = '') => { c ? pass++ : fail.push(t); console.log(`${c ? '通过' : '不符'}  ${t}${d ? '  ' + d : ''}`); };
const near = (t, v, e, tol, n = 4, u = '') => ok(t, Math.abs(v - e) <= tol, `计算 ${(+v).toFixed(n)}，应为 ${(+e).toFixed(n)}${u}`), pc = (v, e) => (100 * (v / e - 1)).toFixed(1) + '%';
const lab = (id, o = {}, v) => { const l = new X.Lab(id); l.set(o); if (v) l.view(v); l.settle(); return l; };
const K1 = 1.5405929, h = (s) => s.split('').map(Number);

title('晶体结构');
{ // 单位晶胞内容 → 密度，对照手册
  const D = { al: 2.70, cu: 8.94, ni: 8.91, ag: 10.49, au: 19.3, pt: 21.45, pb: 11.34, fe: 7.87, w: 19.25, mo: 10.22, cr: 7.19, ti: 4.51, mg: 1.74, zn: 7.14, co: 8.86, sn: 7.29, si: 2.329, ge: 5.323, dia: 3.515, gaas: 5.317, gan: 6.15, sic: 3.21, grap: 2.26, cor: 3.99, hem: 5.27, mag: 5.20, rut: 4.25, ana: 3.89, zno: 5.67, mgo: 3.58, nio: 6.81, ceo2: 7.21, mzr: 5.82, tzr: 6.09, qz: 2.65, cri: 2.33, bto: 6.02, sto: 5.12, lab6: 4.71, wc: 15.6, tin: 5.39, nacl: 2.165, kcl: 1.988, cscl: 3.99, lif: 2.64, caf2: 3.18, cal: 2.711, ara: 2.93, bar: 4.48, hap: 3.16, lco: 5.05, lfp: 3.60, cem: 7.69 };
  let w = 0, m = ''; for (const id in D) { const e = Math.abs(X.phase(id).rho / D[id] - 1); if (e > w) { w = e; m = id; } } ok(`${Object.keys(D).length} 种物相的计算密度与手册值相差都在 2% 以内`, w < 0.02, `最大 ${(100 * w).toFixed(1)}%（${m}）`);
  const F = (id, g) => X.phase(id).F2(h(g), 3, 0) ** 0.5, zero = (id, L) => L.every((g) => F(id, g) < 1e-6), on = (id, L) => L.every((g) => F(id, g) > 1);
  ok('面心立方：h、k、l 奇偶混杂时消光', zero('cu', ['100', '110', '210', '211']) && on('cu', ['111', '200', '220', '311']));
  ok('体心立方：h + k + l 为奇数时消光', zero('fe', ['100', '111', '210', '300']) && on('fe', ['110', '200', '211', '220']));
  ok('金刚石型：全偶且 h + k + l = 4n + 2 时另行消光', zero('si', ['200', '222', '420', '100']) && on('si', ['111', '220', '311', '400']));
  ok('密排六方：h + 2k = 3n 且 l 为奇数时消光', zero('mg', ['001', '003', '111', '113']) && on('mg', ['100', '002', '101', '110', '112']));
  ok('NaCl 型：全奇反射是两种原子散射之差，弱于全偶反射', F('nacl', '111') < 0.3 * F('nacl', '200'), `|F(111)| ${F('nacl', '111').toFixed(1)}，|F(200)| ${F('nacl', '200').toFixed(1)}`);
  const M = { '100': 6, '110': 12, '111': 8, '210': 24, '211': 24, '321': 48 }; ok('立方晶系的多重性因子', Object.keys(M).every((g) => X.phase('nacl').family(h(g)).length === M[g]), Object.entries(M).map((e) => e.join(' → ')).join('，'));
  const c = X.phase('cor'), a = c.cell[0], cc = c.cell[2]; let e = 0; for (const g of ['012', '104', '110', '113', '116']) { const [p, q, l] = h(g), d = 1 / Math.sqrt((4 * (p * p + p * q + q * q)) / (3 * a * a) + (l * l) / (cc * cc)); e = Math.max(e, Math.abs(c.d(h(g)) / d - 1)); } ok('六方晶胞的面间距与解析式一致', e < 1e-12);
}

title('峰位，对照 NIST 标准物质证书（Cu Kα1）');
{
  const T = { si: ['640g，硅', [28.441, 47.301, 56.120, 69.127, 76.373, 88.026, 94.948, 106.703, 114.086, 127.537, 136.883]], lab6: ['660c，六硼化镧', [21.358, 30.385, 37.442, 43.507, 48.958, 53.990, 63.220, 67.549, 71.747, 75.846, 79.872, 83.847, 87.794, 95.673, 99.645, 103.663, 107.752, 111.936, 116.248, 120.726, 130.413, 135.805, 141.780, 148.685]], cor: ['676a，刚玉', [25.574, 35.149, 37.773, 43.351, 52.548, 57.497, 66.513, 68.203, 76.873, 77.233, 84.348, 88.994, 91.179, 95.240, 101.070, 116.085, 116.602, 117.835, 122.019, 127.671, 129.870, 131.098, 136.056, 142.314, 145.153, 149.185, 150.102, 150.413, 152.380]] };
  for (const id in T) { const L = X.phase(id).list(0.78, 3).map((r) => X.tth(r.d, K1)), e = T[id][1].map((v) => Math.min(...L.map((q) => Math.abs(q - v)))); ok(`SRM ${T[id][0]}：${e.length} 条线都在 0.002° 以内`, Math.max(...e) < 0.002, `最大 ${Math.max(...e).toFixed(4)}°`); }
}

title('相对强度，对照 NIST 标准物质证书');
{
  const I = (id, mono) => { const L = X.phase(id).list(1.2, 3), v = L.map((r) => [r, r.m * r.F2 * X.lp(X.tth(r.d, K1), mono)]); return (g) => { const f = X.phase(id).family(h(g)).map(String); return v.find((z) => f.includes(String(z[0].h)))[1]; }; };
  const cmp = (t, id, tab, tol, mono) => { const f = I(id, mono), m = f(Object.keys(tab).find((g) => tab[g] === 100)) / 100; let w = 0; const s = Object.entries(tab).map(([g, v]) => { const c = f(g) / m; w = Math.max(w, Math.abs(c - v)); return `${g} ${c.toFixed(1)}/${v}`; }); ok(`${t}，相差不超过 ${tol}（最强线为 100）`, w <= tol, `最大差 ${w.toFixed(1)}（${s.join('，')}）`); };
  // 刚玉的偏差最大：计算用自由原子的散射因子，没有计入成键后的电荷分布
  cmp('SRM 676a，刚玉 8 条线', 'cor', { '012': 57.06, 104: 88.41, 110: 37.75, 113: 100, '024': 47.33, 116: 95.78, 214: 37.74, 300: 57.49 }, 12);
  const mc = Math.cos(26.6 * RAD) ** 2; // SRM 674a 用石墨单色器测定，偏振因子随之改变
  cmp('SRM 674a，刚玉 8 条线', 'cor', { '012': 58.7, 104: 87.2, 110: 38.3, 113: 100, '024': 46.1, 116: 94.1, 214: 35.7, 300: 52.4 }, 14, mc);
  cmp('SRM 674a，氧化锌 8 条线', 'zno', { 100: 57.9, '002': 42.1, 101: 100, 102: 23.5, 110: 35.4, 103: 31.6, 200: 4.8, 112: 25.6 }, 4, mc);
  cmp('SRM 674a，金红石 6 条线', 'rut', { 110: 100, 101: 42.7, 111: 20.4, 211: 56.6, 220: 16.6, '002': 8.0 }, 4, mc);
  cmp('SRM 674a，氧化铈 4 条线', 'ceo2', { 111: 100, 200: 27.8, 220: 55.2, 311: 43.8 }, 4, mc);
  for (const [id, n, v] of [['zno', '氧化锌', 5.33], ['rut', '金红石', 3.32], ['ceo2', '氧化铈', 13.15]]) { const r = X.rir(id); ok(`SRM 674a，${n}的参比强度，偏差小于 15%`, Math.abs(r / v - 1) < 0.15, `计算 ${r.toFixed(2)}，实测 ${v}，${pc(r, v)}`); }
}

title('X 射线管与吸收');
{
  for (const kv of [20, 40, 60]) near(`${kv} kV 的短波限 nm`, X.tubeSpec({ ...X.Lab.defaults(), kv }).swl / 10, 1.239842 / kv, 1e-5, 5);
  const T = [['Ni', 1.5419, 45.7], ['Fe', 1.5419, 306], ['Si', 1.5419, 64.7], ['Al', 1.5419, 50.3], ['O', 1.5419, 11.5], ['Ni', 1.3922, 282]], r = T.map(([e, l, v]) => [X.muAt(e, l) / v - 1, `${e} ${l / 10} nm ${X.muAt(e, l).toFixed(0)}/${v}`]); ok('质量吸收系数与 NIST 数据相差都在 12% 以内', r.every((q) => Math.abs(q[0]) < 0.12), r.map((q) => q[1]).join('，'));
  const a = X.tube({ ...X.Lab.defaults(), filter: 'none' }), b = X.tube({ ...X.Lab.defaults(), filter: 'beta' }); ok('镍滤片把 Kβ/Kα 降到原来的百分之几', b.b / b.a < 0.08 * (a.b / a.a), `${(100 * a.b / a.a).toFixed(1)}% → ${(100 * b.b / b.a).toFixed(2)}%`);
}

title('计数与线形');
{
  const n = 40000, y = X.count(new Float64Array(n).fill(200), 0.5, 11); let m = 0, v = 0; for (const q of y) m += q / n; for (const q of y) v += (q - m) ** 2 / n; near('计数的方差等于平均值（泊松分布）', v / m, 1, 0.04, 3);
  const A = (D) => { const l = lab('cu', { D, e: 0, time: 0.5 }), p = l.A.peaks.find((q) => q.ref && String(q.ref.h) === '1,1,1'); return [p.area, p.w]; }, a = A(2000), b = A(20); ok('晶粒从 2 µm 细化到 20 nm：峰变宽，面积不变', b[1] > 4 * a[1] && Math.abs(b[0] / a[0] - 1) < 0.03, `半高宽 ${a[1].toFixed(3)}° → ${b[1].toFixed(3)}°，面积 ${pc(b[0], a[0])}`);
}

title('由模拟谱图反推给定值（含计数噪声）');
{
  const lib = Object.keys(X.samples).filter((id) => X.samples[id].c.length === 1 && !/^x|glass|cuni/.test(id)), bad = lib.filter((id) => { const l = lab(id), p = X.samples[id].c[0][0]; return !X.match(l.A.peaks, l.P).slice(0, 2).some((q) => q.id === p); }); ok(`${lib.length} 个单相试样（固溶体除外），检索首位或次位就是所放物相`, !bad.length, bad.join('，'));
  for (const [id, o, D, e] of [['cu', { D: 20, e: 0, time: 2 }, 20, 0], ['cudef', { D: 40, e: 0.15, time: 2 }, 40, 0.15], ['cudef', { D: 60, e: 0.22, time: 2 }, 60, 0.22]]) { const w = lab(id, o).wh; ok(`威廉姆森–霍尔图，D = ${D} nm，ε = ${e}%`, Math.abs(w.D / D - 1) < 0.15 && Math.abs(w.e - e) < 0.02, `得 ${w.D.toFixed(1)} nm，${w.e.toFixed(3)}%`); }
  for (const [id, o] of [['cu', { h: 0.15, end: 140 }], ['si', { h: 0.1, end: 140 }]]) { const l = lab(id, { ...o, time: 2 }), c = X.phase(X.samples[id].c[0][0]).cell[0]; near(`${id === 'cu' ? '铜' : '硅'}偏高 ${o.h} mm，外推的点阵参数 nm`, l.lattice.a / 10, c / 10, 2e-5, 5); }
  for (const s of [-420, 0, 300]) { const q = lab('peen', { s, target: 'Cr', kv: 35, ma: 30, start: 60, end: 162, time: 1 }).stress; ok(`残余应力 ${s} MPa`, Math.abs(q.sigma - s) < 8, `得 ${q.sigma.toFixed(1)} ± ${q.err.toFixed(1)}`); }
  for (const [id, ids] of [['p25', ['ana', 'rut']], ['lime', ['cal', 'qz']], ['x2', ['zno', 'cor', 'mgo']]]) { const l = lab(id, { time: 1 }), q = X.quant(l.A.peaks, l.P, ids), t = X.samples[id].c; ok(`K 值法定量：${ids.map((i) => X.phase(i).name).join(' + ')}`, q.every((r) => Math.abs(100 * r.w - 100 * t.find((z) => z[0] === r.id)[1] / t.reduce((a, z) => a + z[1], 0)) < 2.5), q.map((r) => `${(100 * r.w).toFixed(1)}%`).join('，')); }
}

title('照相法几何');
{
  const c = X.phase('si'), P = { ...X.Lab.defaults(), ...X.preset?.('si'), sample: 'si', target: 'Mo', om: 0, chi: 0 }, L = X.laue(P, c); let e = 0; for (const s of L) { const r = Math.hypot(60, s.u, s.v), tt = Math.acos(60 / r), d = c.d(s.h); e = Math.max(e, Math.abs((2 * d * Math.sin(tt / 2)) / s.l - 1)); } ok(`劳厄斑点 ${L.length} 个，各自的波长都满足布拉格方程`, L.length > 20 && e < 1e-6, `最大偏差 ${e.toExponential(1)}`);
  const k = X.phase('nacl'), R = X.rotation({ ...P, sample: 'nacl', target: 'Cu' }, k), lam = X.targets.Cu.am; let w = 0; const lay = new Set(); for (const s of R) { const n = (k.cell[2] * Math.sin(Math.atan(s.v / 57.3))) / lam; w = Math.max(w, Math.abs(n - Math.round(n))); lay.add(Math.round(n)); } ok('转晶法：斑点落在水平的层线上，层线间距给出转轴方向的周期', w < 1e-6 && lay.size >= 5, `层线 ${[...lay].sort((a, b) => a - b).join('，')}`);
  const f = lab('cu', { method: 'powder', plate: 'flat', target: 'Mo', kv: 50, ma: 30 }), r = f.film.cones.filter((q) => !q.b); ok('粉末环的张角为 2θ，与面间距一致', r.length > 5 && r.every((q) => Math.abs(q.tt - X.tth(q.d, X.targets.Mo.am)) < 1e-6));
}

console.log(`\n${pass} 项通过，${fail.length} 项不符${fail.length ? '：' + fail.join('；') : ''}`); process.exitCode = fail.length ? 1 : 0;
