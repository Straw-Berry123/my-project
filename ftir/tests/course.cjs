/* 微课：结构完整性，以及讲解里引用的主要数值是否与引擎算出的一致 */
const F = require('./load.cjs'); require('../js/course.js');
const { near, ok, title, done } = require('./check.cjs');
const DEF = { mode: 'atr', mat: 'ps', mix: null, trans: { d: 38, sub: 'none', theta: 0, pol: 'u' }, liq: { d: 6, window: 'kbr' }, kbr: { mg: 1, size: 2, dry: true }, drifts: { wt: 3, size: 5, dry: true }, atr: { crystal: 'diamond', theta: 45, bounce: 1, press: 80, form: 'bulk', size: 3, d: 1, sub: 'none', pol: 'u' }, ras: { d: 0.05, theta: 80, metal: 'au', pol: 'p' }, gas: { pp: 10, ptot: 1, L: 10 }, inst: { res: 4, scans: 32, aperture: 5, detector: 'dtgs', apod: 'hg', purge: 0.03 } };
const merge = (o) => { const q = { ...DEF }; for (const k in o) q[k] = o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && DEF[k] ? { ...DEF[k], ...o[k] } : o[k]; return q; };
// 与 main.js 的参数换算相同
const params = (S) => { const m = F.byId(S.mat), b = { mode: S.mode, mat: m, pol: 'u', theta: 0, ref: 'blank' }; if (S.mix) b.mix = { mat: F.byId(S.mix.id), wt: S.mix.wt }; if (S.mode === 'trans') return m.phase === 'liquid' ? { ...b, d: S.liq.d, window: S.liq.window } : { ...b, ...S.trans, ref: S.trans.sub === 'none' ? 'air' : 'blank' }; if (S.mode === 'atr') return { ...b, ...S.atr, form: m.phase === 'liquid' ? 'bulk' : S.atr.form }; return { ...b, ...S[S.mode] }; };
// 走完整采集流程，得到的就是使用者在屏幕上看到的读数
const acquire = async (set, seed = 1) => { const S = merge(set); let sp; const s = new F.Session((m) => { if (m.type === 'spec' && m.fin) sp = m; }); await s.acquire({ p: params(S), inst: { ...S.inst, pace: 0 }, which: 'both', seed, id: 1 }); const A = F.absorb(sp.t); return { nu: sp.nu, A: S.mode === 'drifts' ? F.km(Float64Array.from(A)) : A }; };
const each = async (a, f) => { const o = []; for (const v of a) o.push(await f(v)); return o; };
const at = (r, v) => F.at(r.nu, r.A, v), top = (r, a, b) => { let m = -9, n = 0; for (let i = 0; i < r.nu.length; i++) if (r.nu[i] >= a && r.nu[i] <= b && r.A[i] > m) { m = r.A[i]; n = r.nu[i]; } return { nu: n, A: m }; };
const L = Object.fromEntries(F.lessons.map((l) => [l.id, l])), step = (id, k) => L[id].steps[k - 1].set;

title('结构');
{
  ok('五个单元、二十二讲', F.course.units.length === 5 && F.lessons.length === 22, `${F.course.units.length} 个单元，${F.lessons.length} 讲`);
  const bad = [], need = (l, c, t) => { if (!c) bad.push(`${l.id} ${t}`); }, views = ['bench', 'inter', 'sample', 'top'];
  for (const l of F.lessons) {
    need(l, l.name && l.sec && l.ask, '缺少标题、节次或提问'); need(l, l.steps.length >= 3 && l.steps.length <= 4, '演示页数'); need(l, l.sum.length >= 2, '小结');
    need(l, l.quiz.a.length >= 3 && Number.isInteger(l.quiz.k) && l.quiz.k < l.quiz.a.length && l.quiz.why, '自测'); need(l, typeof l.task.test === 'function' && l.task.sol && l.task.done, '动手');
    for (const s of [...l.steps, l.task]) { need(l, s.title && s.text && views.includes(s.view), `“${s.title}”缺少内容或视角`); for (const q of [s.set, ...(s.refs || []).map((r) => r[0])]) { const S = merge(q), m = F.byId(S.mat); need(l, m, `没有样品 ${S.mat}`); if (S.mix) need(l, F.byId(S.mix.id), `没有样品 ${S.mix.id}`); if (m && S.mode === 'gas') need(l, m.gas, `${S.mat} 不是气体`); } }
  }
  ok('每讲都有提问、演示、动手、自测和小结，引用的样品都存在', !bad.length, bad.join('；'));
}

(async () => {
title('第一单元：原理');
{
  const ps = await acquire(step('1.1', 1)); near('1.1 聚苯乙烯 38 µm，1601 cm⁻¹ 吸光度', top(ps, 1595, 1606).A, 0.86, 0.06); near('1.1 波长 6.70 µm 附近的强峰', top(ps, 1480, 1500).nu, 1493, 2, ' cm⁻¹');
  const co2 = await acquire(step('1.2', 3)); ok('1.2 CO₂ 对称伸缩不出峰，反对称伸缩很强', top(co2, 1330, 1350).A < 1e-3 && top(co2, 2300, 2380).A > 0.1);
  near('1.3 CO 的力常数', (2143 / 1302) ** 2 * (12 * 16) / 28, 18.6, 0.1, ' N/cm');
  const h = top(await acquire(L['1.3'].steps[1].refs[0][0]), 3200, 3600).nu, d = top(await acquire(step('1.3', 2)), 2350, 2700).nu; near('1.3 水与重水伸缩波数之比', h / d, 1.34, 0.01);
}

title('第二单元：解谱与定量');
{
  const ea = await each(L['2.2'].steps, async (s) => [s.set.mat, top(await acquire(s.set), 1640, 1800).nu.toFixed(0)]); ok('2.2 各羰基峰都落在 1640–1800 cm⁻¹ 内部', ea.every((q) => q[1] > 1645 && q[1] < 1795), ea.map((q) => q.join(' ')).join('，'));
  const st = await acquire(step('2.3', 1)); for (const v of [1630, 991, 909, 776, 697]) near(`2.3 未知液体的特征峰 ${v}`, top(st, v - 8, v + 8).nu, v, 2, ' cm⁻¹');
  const w = await each([3, 6, 12], async (x) => at(await acquire({ mode: 'trans', mat: 'h2o', liq: { d: x, window: 'caf2' } }), 1641)); near('2.4 水层 6 µm 与 3 µm 吸光度之比', w[1] / w[0], 2, 0.05); near('2.4 水层 12 µm 与 6 µm 吸光度之比', w[2] / w[1], 2, 0.05); near('2.4 水层 6 µm，1641 cm⁻¹ 吸光度', w[1], 0.70, 0.03);
}

title('第三单元：仪器');
{
  const dip = async (res) => { const r = await acquire({ mode: 'gas', mat: 'g_co', gas: { pp: 20, ptot: 1, L: 10 }, inst: { res, purge: 0.003 } }), a = top(r, 2168, 2171).A, b = Math.min(...[2171, 2171.2, 2171.4, 2171.6].map((v) => at(r, v))); return a / Math.max(b, 1e-6); };
  const [a, b] = [await dip(2), await dip(4)]; ok('3.3 CO 转动线：2 cm⁻¹ 分得开，4 cm⁻¹ 分不开', a > 1.5 && b < 1.2, `峰谷比 ${a.toFixed(2)} 与 ${b.toFixed(2)}`);
}

title('第四单元：制样');
{
  const ch4 = await each([10, 100], async (l) => top(await acquire({ mode: 'gas', mat: 'g_ch4', gas: { pp: 1, ptot: 1, L: l } }), 3000, 3030).A); near('4.1 甲烷 1 mbar，光程 10 cm 的最强峰', ch4[0], 0.06, 0.01); near('4.1 光程加到 100 cm', ch4[1], 0.36, 0.03);
  near('4.1 水 6 µm，O–H 吸光度', top(await acquire(step('4.1', 2)), 3300, 3500).A, 3.4, 0.2);
  const c = await each([1, 2, 3], async (k) => top(await acquire(step('4.2', k)), 1350, 1600).A); near('4.2 方解石磨到 0.5 µm 的主峰', c[0], 1.56, 0.12); ok('4.2 颗粒越粗，主峰越矮：5 µm 不到四分之一', c[1] < c[0] * 0.25 && c[2] < c[1], c.map((v) => v.toFixed(3)).join(' → '));
  const gap = async (x) => { const r = await acquire({ mode: 'trans', mat: 'pe', trans: { d: x } }), p = []; for (let i = 0; i < r.nu.length; i++) if (r.nu[i] > 1550 && r.nu[i] < 2700 && r.A[i] > 0.04 && top(r, r.nu[i] - 45, r.nu[i] + 45).nu === r.nu[i]) p.push(r.nu[i]); return (p[p.length - 1] - p[0]) / (p.length - 1); };
  near('4.3 膜厚 25 µm 的条纹间距', await gap(25), 134, 4, ' cm⁻¹'); near('4.3 膜厚 12 µm 的条纹间距', await gap(12), 280, 8, ' cm⁻¹'); near('4.3 膜厚 17 µm 的条纹间距', await gap(17), 200, 6, ' cm⁻¹');
}

title('第五单元：反射法');
{
  // 与剖面图上标出的穿透深度算法相同：取聚苯乙烯在 1000 cm⁻¹ 处的折射率
  const N = Float64Array.of(1000), ns = Math.sqrt(F.atrSample(params(merge({ mode: 'atr', mat: 'ps' })), N).er[0]), dp = (c) => F.dp(F.windowNK(c, N).n[0], 45, ns, 1000); near('5.1 金刚石穿透深度（1000 cm⁻¹）', dp('diamond'), 2.5, 0.15, ' µm'); near('5.1 锗穿透深度（1000 cm⁻¹）', dp('ge'), 0.67, 0.04, ' µm');
  const T = top(await acquire({ mode: 'trans', mat: 'pmma', trans: { d: 1 } }), 1700, 1760).nu, D = top(await acquire({ mode: 'atr', mat: 'pmma' }), 1700, 1760).nu, G = top(await acquire({ mode: 'atr', mat: 'pmma', atr: { crystal: 'ge' } }), 1700, 1760).nu; near('5.1 PMMA 羰基：透射', T, 1729, 1.5, ' cm⁻¹'); near('5.1 PMMA 羰基：金刚石 ATR', D, 1722, 1.5, ' cm⁻¹'); near('5.1 PMMA 羰基：换成 Ge 后的偏移', T - G, 2, 0.8, ' cm⁻¹');
  const p = await each([0, 20, 80, 120], async (x) => top(await acquire({ mode: 'atr', mat: 'pmma', atr: { press: x } }), 1700, 1745).A); ok('5.2 不加压时峰高不到一半', p[0] < 0.5 * p[2], `${p[0].toFixed(3)} 对 ${p[2].toFixed(3)}`); near('5.2 20 N 时恢复的比例', p[1] / p[2], 0.8, 0.04); near('5.2 80 N 之后不再增长', p[3] / p[2], 1, 0.01);
  const km = await each([1, 2, 3], async (k) => { const r = await acquire(step('5.3', k)); return [top(r, 736, 756).A, top(r, 2945, 2965).A]; }); near('5.3 浓度 3% → 6%，746 cm⁻¹ 之比', km[1][0] / km[0][0], 1.9, 0.12); near('5.3 浓度 3% → 100%，746 cm⁻¹ 之比', km[2][0] / km[0][0], 16, 2.5); near('5.3 浓度 3% → 100%，2955 cm⁻¹ 之比', km[2][1] / km[0][1], 3.1, 0.6);
  const s = await each([1, 2, 3], async (k) => { const r = await acquire(step('5.5', k)), b = (at(r, 3040) + at(r, 2760)) / 2; return top(r, 2905, 2930).A - b; }); near('5.5 单分子层，82° p 偏振', s[0] * 1e3, 5.5, 0.6, '×10⁻³'); ok('5.5 30° 降到约二十分之一，s 偏振没有信号', s[0] / s[2] > 14 && s[0] / s[2] < 30 && Math.abs(s[1]) < 1e-4, `${(s[0] / s[2]).toFixed(0)} 分之一；s 偏振 ${s[1].toExponential(1)}`);
}

done();
})();
