/* 全部材料 × 可用附件逐一计算，检查数值是否合理。node tests/smoke.cjs 1/4 只算四分之一，可并行 */
const F = require('./load.cjs'), { ok, done } = require('./check.cjs'), [k, n] = (process.argv[2] || '1/1').split('/').map(Number);
const D = { trans: { d: 5, sub: 'none', theta: 0, pol: 'u', ref: 'air', window: 'kbr' }, atr: { theta: 45, crystal: 'diamond', bounce: 1, press: 80, pol: 'u', size: 3 }, kbr: { size: 2, mg: 1, dry: true }, drifts: { size: 5, wt: 3, dry: true }, ras: { d: 0.1, theta: 80, pol: 'p', metal: 'au' }, gas: { pp: 5, ptot: 1, L: 10 } };
F.materials.forEach((m, i) => {
  if (i % n !== k - 1) return; const modes = m.gas ? ['gas'] : m.phase === 'liquid' ? ['trans', 'atr'] : F.isPowder(m) ? ['atr', 'kbr', 'drifts', 'trans', 'ras'] : ['trans', 'atr', 'ras'], bad = [];
  for (const mode of modes) { try { const r = F.simulate({ ...D[mode], form: F.isPowder(m) ? 'powder' : 'bulk', mode, mat: m }), A = F.idealAbs(r); let lo = Infinity, hi = -Infinity, nan = 0; for (let j = 0; j < A.length; j++) { if (r.nu && (r.nu[j] < 400 || r.nu[j] > 4000)) continue; const v = A[j]; if (!isFinite(v)) nan++; lo = Math.min(lo, v); hi = Math.max(hi, v); } if (nan) bad.push(`${mode}: ${nan} 个非数`); if (lo < (mode === 'ras' ? -1.5 : -0.6)) bad.push(`${mode}: 最小吸光度 ${lo.toFixed(2)}`); if (!(hi > 1e-5)) bad.push(`${mode}: 没有吸收`); } catch (e) { bad.push(`${mode}: ${e.message}`); } }
  ok(m.name + '（' + modes.join('、') + '）', !bad.length, bad.join('；'));
});
done();
