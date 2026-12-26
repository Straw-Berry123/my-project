/* 平坦样品的 CPU 参考蒙特卡洛。
 * 1) single   —— 屏蔽卢瑟福单次散射 + Joy–Luo 修正 Bethe 连续能损（Joy 1995 教科书模型）
 * 2) condensed —— 与 GLSL 相同的“浓缩步长 + Henyey–Greenstein”算法
 * 用法: node tests/mc-reference.cjs [电子数]                                      */
const SEM = require('../js/elements.js');
const N = +process.argv[2] || 20000;

const rel = (E) => ((E + 511) / (E + 1022)) ** 2;
const stop = (m, E) => (m.kb / E) * Math.log((1.166 * (E + 0.85 * m.J)) / m.J);

function rotate(d, cosT, phi) {
  const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
  const [x, y, z] = d;
  const s = z >= 0 ? 1 : -1, a = -1 / (s + z), b = x * y * a;
  const t = [1 + s * x * x * a, s * b, -s * x], u = [b, s + y * y * a, -y];
  const c = Math.cos(phi) * sinT, e = Math.sin(phi) * sinT;
  return [0, 1, 2].map((i) => t[i] * c + u[i] * e + d[i] * cosT);
}

function run(el, E0, tilt, mode, opt) {
  const m = SEM.materialConstants(el);
  let bse = 0, steps = 0, se = 0, se1 = 0;
  const Emin = Math.max(0.05, 0.05 * E0);
  for (let n = 0; n < N; n++) {
    let y = 0, E = E0, d = [Math.sin(tilt), -Math.cos(tilt), 0];
    for (let k = 0; k < 6000; k++) {
      const a = m.ac / E, invEl = (m.sc / (E * E * a * (1 + a))) * rel(E);
      const g1 = 2 * a * ((1 + a) * Math.log((1 + a) / a) - 1);
      const invTr = invEl * g1, S = stop(m, E);
      let mean, g;
      if (mode === 'single') { mean = 1 / invEl; g = g1; }
      else {
        mean = Math.max(1 / invEl, Math.min((opt.f * E) / S, opt.g / invTr));
        g = Math.min(mean * invTr, 0.95);
      }
      let s = Math.min(-Math.log(1 - Math.random()), 4) * mean;
      const y0 = y, y1 = y + d[1] * s;
      const out = y1 > 0;
      if (out) s *= y0 / (y0 - y1);
      const d0 = -y0, d1 = out ? 0 : -y1;
      const w = Math.abs(d1 - d0) > 1e-7
        ? (0.5 * S / m.eps) * s * m.lam * (Math.exp(-d0 / m.lam) - Math.exp(-d1 / m.lam)) / (d1 - d0)
        : (0.5 * S / m.eps) * s * Math.exp(-d0 / m.lam);
      se += w; if (k === 0) se1 += w;
      steps++;
      if (out) { bse++; break; }
      y = y1;
      const L = S * E; // kb·ln(...)
      const E2 = E * E - 2 * L * s;
      if (E2 <= Emin * Emin) break;
      E = Math.sqrt(E2);
      if (-y > (0.6 * E * E) / L) break; // 剩余射程内已无法返回表面
      let c;
      const R = Math.random();
      if (mode === 'single') c = 1 - (2 * a * R) / (1 + a - R);
      else { const h = 1 - g, q = (1 - h * h) / (1 - h + 2 * h * R); c = (1 + h * h - q * q) / (2 * h); }
      d = rotate(d, c, 2 * Math.PI * Math.random());
    }
  }
  return { eta: bse / N, delta: se / N, se1: se1 / N, steps: steps / N };
}

const f = (x, n = 3) => x.toFixed(n).padStart(7);
const opt = { f: 0.06, g: 0.45 };
console.log(`N=${N}  condensed f=${opt.f} g=${opt.g}`);
for (const E0 of [2, 10, 20, 30]) {
  console.log(`\nE0=${E0} keV      η_single η_cond  η_Reuter | δ_single δ_cond  SE1    | steps_s steps_c | R_KO µm`);
  for (const Z of [6, 14, 29, 47, 79]) {
    const el = SEM.elementByZ(Z);
    const a = run(el, E0, 0, 'single', opt), b = run(el, E0, 0, 'condensed', opt);
    console.log(`${el.sym.padEnd(3)} Z=${String(Z).padEnd(3)}     ${f(a.eta)} ${f(b.eta)} ${f(SEM.etaReuter(Z))}  |${f(a.delta)} ${f(b.delta)} ${f(b.se1)} | ${f(a.steps, 0)} ${f(b.steps, 0)} | ${f(SEM.rangeKO(el, E0))}`);
  }
}
console.log('\n倾角 (Si, 10 keV, condensed)');
for (const t of [0, 30, 45, 60]) { const r = run(SEM.elementByZ(14), 10, (t * Math.PI) / 180, 'condensed', opt); console.log(`${t}°  η=${f(r.eta)} δ=${f(r.delta)}  δ/δ0·cosθ 见 secθ 规律`); }
