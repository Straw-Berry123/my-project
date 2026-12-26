/* 谱图终点检验：NIST SRM 1921b 聚苯乙烯膜，文献峰位，结构估算，文件往返 */
globalThis.window = globalThis; const F = require('./load.cjs'), { near, ok, title, done } = require('./check.cjs'); require('../js/about.js');
title('NIST SRM 1921b 认定峰位（38 µm 聚苯乙烯膜，cm⁻¹）'); const T = [539.41, 841.79, 906.63, 1028.27, 1069.22, 1154.5, 1582.98, 1601.29, 1942.97, 2849.48, 3001.2, 3025.99, 3060.16, 3082.26];
{ const got = F.checkPS(); T.forEach((v, i) => near(String(v), (got[i] && (got[i].got ?? got[i][1])) ?? NaN, v, 2.1)); }

const D = { trans: { sub: 'none', theta: 0, pol: 'u', ref: 'air', window: 'kbr' }, atr: { theta: 45, crystal: 'diamond', bounce: 1, press: 80, form: 'bulk', pol: 'u', size: 3 }, kbr: { size: 1, mg: 1, dry: true }, ras: { theta: 82, pol: 'p', metal: 'au' } };
const pks = (id, mode, o) => { const p = { ...D[mode], ...o, mode, mat: typeof id === 'string' ? F.byId(id) : id }, r = F.simulate(p), nu = Float64Array.from({ length: 7100 }, (_, i) => 420 + i * 0.5), A = F.resample(r.nu, F.idealAbs(r), nu); return F.peaks(nu, A, { min: 0.004, max: 80 }).map((q) => q.nu); };
const near1 = (P, v) => P.reduce((b, q) => (Math.abs(q - v) < Math.abs(b - v) ? q : b), 1e9);
title('文献峰位（A：实测光学常数，独立检验；C：峰表重建，检验整条计算链不移峰）');
for (const [g, id, mode, o, L, tol] of [
  ['A', 'pmma', 'trans', { d: 2 }, [2951, 1730, 1435, 1149], 8], ['A', 'pet', 'trans', { d: 1 }, [1724, 1263, 1102, 727], 8], ['A', 'pdms', 'trans', { d: 1 }, [2963, 1260, 800], 6], ['A', 'benzene', 'trans', { d: 2 }, [3036, 1479, 1036, 674], 5], ['A', 'mecn', 'trans', { d: 10 }, [2254, 1444, 1376, 1039, 918], 5], 
  ['A', 'h2o', 'trans', { d: 2 }, [3400, 1645], 25], ['A', 'h2o', 'atr', {}, [1636], 5], ['A', 'ethanol', 'atr', {}, [2973, 1087, 1045, 880], 5], ['A', 'kaolinite', 'kbr', {}, [3620, 1035, 914], 15],
  ['B', 'calcite', 'kbr', {}, [876, 712], 5], ['B', 'quartz', 'kbr', {}, [1085, 798, 779, 694], 12],
  ['C', 'ptfe', 'trans', { d: 1 }, [1211, 1154, 640, 554, 505], 6], ['C', 'kapton', 'trans', { d: 1 }, [1776, 1720, 1500, 1376, 1240, 724], 6], ['C', 'pp', 'trans', { d: 10 }, [2951, 2838, 1376, 1167, 998, 973, 841], 6], ['C', 'pvdf_b', 'trans', { d: 2 }, [1275, 840], 6], ['C', 'pa6', 'trans', { d: 2 }, [3300, 1640, 1545], 8], ['C', 'aspirin', 'kbr', { mg: 0.5 }, [1754, 1692, 1606, 1306, 1188, 917], 5], ['C', 'caffeine', 'kbr', { mg: 0.5 }, [1700, 1659, 1550, 746], 5], ['C', 'odt', 'ras', { d: 0.0024 }, [2964, 2919, 2850], 4]]) {
  const m = F.byId(id) || F.materials.find((q) => q.id.replace(/\W/g, '') === id.replace(/\W/g, '')); if (!m) { ok(id, false, '材料不存在'); continue; } const P = pks(m, mode, o), G = L.map((v) => near1(P, v)), w = Math.max(...G.map((v, i) => Math.abs(v - L[i])));
  ok(`${g} ${m.name}（${{ trans: '透射', atr: 'ATR', kbr: 'KBr', ras: '掠角' }[mode]}）`, w <= tol, `${G.map((v, i) => `${v.toFixed(0)}/${L[i]}`).join('  ')}，允许 ±${tol}`); }

title('ATR 与透射的差别');
{ const a = near1(pks('pmma', 'atr', {}), 1730), t = near1(pks('pmma', 'trans', { d: 2 }), 1730); ok('强峰在金刚石 ATR 中红移', t - a > 3 && t - a < 15, `${t.toFixed(0)} → ${a.toFixed(0)} cm⁻¹`); const g = near1(pks('pmma', 'atr', { crystal: 'ge' }), 1730); ok('Ge 晶体的红移更小', t - g < t - a && t >= g, `${g.toFixed(0)} cm⁻¹`); }

title('由结构估算：与库中同一物质的主峰比较');
for (const [s, name, v] of [['CC(=O)C', '丙酮 C=O', 1715], ['CCOC(C)=O', '乙酸乙酯 C=O', 1742], ['CC#N', '乙腈 C≡N', 2253], ['OC(=O)c1ccccc1', '苯甲酸 C=O', 1688], ['CCO', '乙醇 C–O', 1050], ['CN(C)C=O', 'DMF C=O', 1675]]) { const m = F.fromSmiles(s), M = m.mat || m; near(name, near1(pks(M, 'trans', { d: 3 }), v), v, 25); }

title('文件往返');
{ const nu = Float64Array.from({ length: 1801 }, (_, i) => 400 + 2 * i), y = nu.map((v) => 0.9 * Math.exp(-(((v - 1700) / 25) ** 2)) + 0.01); let e = 0; const q = F.parseSpectrum(F.toJCAMP(nu, y, 'ABSORBANCE', 't', {})); q.x.forEach((v, i) => (e = Math.max(e, Math.abs(q.y[i] - F.at(nu, y, v))))); ok('JCAMP-DX 导出再导入', q.kind === 'A' && q.x.length === 1801 && e < 1e-5, `最大误差 ${e.toExponential(1)}`);
  const m = F.byId('pmma'), r = F.simulate({ ...D.trans, mode: 'trans', mat: m, d: 3 }), X = Float64Array.from({ length: 3600 }, (_, i) => 401 + i), v = F.invert(X, F.resample(r.nu, F.idealAbs(r), X), 3, 1.48), k = F.nk(m, X)[0]; near('由透射谱反演 k（PMMA 1730）', F.at(v.x, v.k, 1730), F.at(X, k.k, 1730), 0.01); near('由透射谱反演 n（PMMA 1730）', F.at(v.x, v.n, 1730), F.at(X, k.n, 1730), 0.03); }
done();
