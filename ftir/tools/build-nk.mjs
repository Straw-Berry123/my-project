/* 生成 js/data-nk.js：从 refractiveindex.info 数据库（CC0 公共领域）在内存中读取实测 n、k，
 * 重采样到均匀波数网格后编码写出。原始文件不落盘。用法：node tools/build-nk.mjs */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = 'https://raw.githubusercontent.com/polyanskiy/refractiveindex.info-database/main/database/data/';
/* id: [路径, 网格步长 cm⁻¹, 引用] */
const SETS = {
  h2o: ['main/H2O/nk/Hale.yml', 4, 'Hale & Querry 1973'],
  sio2: ['main/SiO2/nk/Franta.yml', 2, 'Franta et al. 2016'],
  si3n4: ['main/Si3N4/nk/Kischkat.yml', 4, 'Kischkat et al. 2012'],
  aln: ['main/AlN/nk/Beliaev2.yml', 2, 'Beliaev et al. 2021'],
  al2o3a: ['main/Al2O3/nk/Franta.yml', 4, 'Franta et al. 2015'],
  sapphire_o: ['main/Al2O3/nk/Querry-o.yml', 4, 'Querry 1985'],
  sapphire_e: ['main/Al2O3/nk/Querry-e.yml', 4, 'Querry 1985'],
  tio2a: ['main/TiO2/nk/Franta.yml', 4, 'Franta et al. 2015'],
  hfo2: ['main/HfO2/nk/Franta.yml', 4, 'Franta et al. 2015'],
  ta2o5: ['main/Ta2O5/nk/Franta-2015.yml', 4, 'Franta et al. 2015'],
  nb2o5: ['main/Nb2O5/nk/Franta.yml', 4, 'Franta et al. 2024'],
  yag: ['main/Y3Al5O12/nk/Franta.yml', 2, 'Franta & Mureșan 2021'],
  fe2o3_o: ['main/Fe2O3/nk/Querry-o.yml', 4, 'Querry 1985'],
  fe2o3_e: ['main/Fe2O3/nk/Querry-e.yml', 4, 'Querry 1985'],
  fe3o4: ['main/Fe3O4/nk/Querry.yml', 4, 'Querry 1985'],
  cu2o: ['main/Cu2O/nk/Querry.yml', 4, 'Querry 1985'],
  caso4_a: ['main/CaSO4/nk/Querry-alpha.yml', 4, 'Querry 1987'],
  caso4_b: ['main/CaSO4/nk/Querry-beta.yml', 4, 'Querry 1987'],
  caso4_g: ['main/CaSO4/nk/Querry-gamma.yml', 4, 'Querry 1987'],
  dolomite_o: ['main/CaMg(CO3)2/nk/Querry-o.yml', 4, 'Querry 1987'],
  dolomite_e: ['main/CaMg(CO3)2/nk/Querry-e.yml', 4, 'Querry 1987'],
  mmt: ['other/clays/montmorillonite/nk/Querry.yml', 4, 'Querry 1987'],
  kaolinite: ['other/clays/kaolinite/nk/Querry.yml', 4, 'Querry 1987'],
  illite: ['other/clays/illite/nk/Querry.yml', 4, 'Querry 1987'],
  sodalime: ['glass/misc/soda-lime/nk/Rubin-IR.yml', 4, 'Rubin 1985'],
  diamond: ['main/C/nk/Dore.yml', 4, 'Dore et al. 1998'],
  si: ['main/Si/nk/Franta-25C.yml', 2, 'Franta et al. 2017'],
  octane: ['organic/C8H18 - octane/nk/Myers.yml', 1, 'Myers et al. 2018'],
  dcm: ['organic/CH2Cl2 - dichloromethane/nk/Bertie.yml', 1, 'Bertie et al. 1995'],
  benzene: ['organic/C6H6 - benzene/nk/Myers.yml', 1, 'Myers et al. 2018'],
  toluene: ['organic/C7H8 - toluene/nk/Myers.yml', 1, 'Myers et al. 2018'],
  styrene: ['organic/C8H8 - styrene/nk/Myers.yml', 1, 'Myers et al. 2018'],
  nitrobenzene: ['organic/C6H5NO2 - nitrobenzene/nk/Myers.yml', 1, 'Myers et al. 2018'],
  tcb: ['organic/C6H3Cl3 - trichlorobenzene/nk/Myers.yml', 1, 'Myers et al. 2018'],
  methanol: ['organic/CH4O - methanol/nk/Myers.yml', 1, 'Myers et al. 2018'],
  ethanol: ['organic/C2H6O - ethanol/nk/Myers.yml', 1, 'Myers et al. 2018'],
  ipa: ['organic/C3H8O - propanol/nk/Myers.yml', 1, 'Myers et al. 2018'],
  butanol: ['organic/C4H10O - butanol/nk/Wang-20C.yml', 4, 'Wang et al. 2018'],
  eg: ['organic/C2H6O2 - ethylene glycol/nk/Sani.yml', 4, "Sani & Dell'Oro 2014"],
  mecn: ['organic/C2H3N - acetonitrile/nk/Myers.yml', 1, 'Myers et al. 2018'],
  dmmp: ['organic/C3H9O3P - dimethyl methylphosphonate/nk/Myers.yml', 1, 'Myers et al. 2018'],
  oleic: ['organic/C18H34O2 - oleic acid/nk/McGinty.yml', 2, 'McGinty et al. 2009'],
  dep: ['organic/C12H14O4 - diethyl phthalate/nk/Querry-IR.yml', 4, 'Querry 1987'],
  ps: ['organic/(C8H8)n - polystyrene/nk/Myers.yml', 1, 'Myers et al. 2018'],
  pdms: ['organic/(C2H6OSi)n - polydimethylsiloxane/nk/Querry-IR.yml', 2, 'Querry 1987'],
  pmma: ['organic/(C5H8O2)n - poly(methyl methacrylate)/nk/Zhang-Tomson.yml', 4, 'Zhang et al. 2020'],
  pet: ['organic/(C10H8O4)n - polyethylene terephthalate/nk/Zhang.yml', 4, 'Zhang et al. 2020'],
  pc: ['organic/(C16H14O3)n - polycarbonate/nk/Zhang.yml', 4, 'Zhang et al. 2020'],
  pei: ['organic/(C37H24O6N2)n - polyetherimide/nk/Zhang.yml', 4, 'Zhang et al. 2020'],
  pvc: ['organic/(C2H3Cl)n - polyvinyl chloride/nk/Zhang.yml', 4, 'Zhang et al. 2020'],
  pe: ['organic/(C2H4)n - polyethylene/nk/David.yml', 2, 'David et al. 2022'],
  kapton: ['other/commercial polymers/Kapton/nk/Zhang.yml', 2, 'Zhang et al. 1998'],
};
const NMAX = 16, NS = 0.5, K0 = 1e-6, K1 = 20, Q = 91 * 91 - 1;
const CH = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => c !== '\\').join('');
const enc = (t) => { const c = Math.max(0, Math.min(Q, Math.round(t * Q))); return CH[Math.floor(c / 91)] + CH[c % 91]; };
const encN = (n) => enc(Math.asinh(n / NS) / Math.asinh(NMAX / NS)), encK = (k) => enc(Math.log(Math.max(k, K0) / K0) / Math.log(K1 / K0));

const get = async (u) => {
  for (let i = 0; i < 7; i++) {
    try { const r = await fetch(u, { headers: { 'user-agent': 'node' }, signal: AbortSignal.timeout(25000) }); if (r.ok) return await r.text(); if (r.status === 404) throw new Error('404'); } catch (e) { if (e.message === '404') throw new Error('404 ' + u); }
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
  }
  throw new Error('无法读取 ' + u);
};
/* 保形三次插值：稀疏数据不出现折线，也不会过冲 */
function pchip(x, y) {
  const n = x.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = x[i + 1] - x[i]; d[i] = (y[i + 1] - y[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]); }
  let j = 0;
  return (q) => { if (q <= x[0]) return y[0]; if (q >= x[n - 1]) return y[n - 1]; while (j > 0 && x[j] > q) j--; while (x[j + 1] < q) j++; const t = (q - x[j]) / h[j], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * y[j] + (t3 - 2 * t2 + t) * h[j] * m[j] + (-2 * t3 + 3 * t2) * y[j + 1] + (t3 - t2) * h[j] * m[j + 1]; };
}
async function one(id) {
  const [path, step, cite] = SETS[id], t = await get(BASE + encodeURI(path));
  const rows = [...t.matchAll(/^\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s*$/gm)].map((m) => [1e4 / +m[1], +m[2], +m[3]]).filter((r) => r.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  const u = rows.filter((r, i) => !i || r[0] - rows[i - 1][0] > 1e-3); // 去重
  const lo = Math.max(380, Math.ceil(u[0][0])), hi = Math.min(4000, Math.floor(u.at(-1)[0])), N = Math.floor((hi - lo) / step) + 1;
  const x = u.map((r) => r[0]), fn = pchip(x, u.map((r) => r[1])), fk = pchip(x, u.map((r) => Math.log(Math.max(r[2], K0))));
  let sn = '', sk = ''; for (let i = 0; i < N; i++) { const v = lo + i * step; sn += encN(fn(v)); sk += encK(Math.exp(fk(v))); }
  const mid = u.filter((r) => r[0] > 400 && r[0] < 4000), gaps = mid.slice(1).map((r, i) => r[0] - mid[i][0]).sort((a, b) => a - b);
  return { id, lo, step, N, sp: +gaps[gaps.length >> 1].toFixed(1), cite, sn, sk };
}
const ids = Object.keys(SETS), out = {}, q = [...ids];
await Promise.all(Array.from({ length: 10 }, async () => { while (q.length) { const id = q.shift(); try { out[id] = await one(id); } catch (e) { console.error(id, e.message); } } }));
const miss = ids.filter((i) => !out[i]); if (miss.length) { console.error('缺失，未写出：', miss.join(' ')); process.exit(1); }
const body = ids.map((id) => { const o = out[id]; return `${id}:{lo:${o.lo},step:${o.step},N:${o.N},sp:${o.sp},cite:${JSON.stringify(o.cite)},n:${JSON.stringify(o.sn)},k:${JSON.stringify(o.sk)}}`; }).join(',\n');
const file = fileURLToPath(new URL('../js/data-nk.js', import.meta.url));
writeFileSync(file, `/* 实测光学常数，由 tools/build-nk.mjs 从 refractiveindex.info 数据库（CC0）整理生成，请勿手改。
 * lo 起始波数，step 网格步长，N 点数，sp 原始数据点间距中位数（cm⁻¹）；n、k 为双字符编码。 */
(function(g){const F=g.FTIR=g.FTIR||{};F.nkEncoding={NMAX:${NMAX},NS:${NS},K0:${K0},K1:${K1},CH:${JSON.stringify(CH)}};
F.nkTables={
${body}
};})(typeof window!=='undefined'?window:globalThis);
`);
console.log('写出', ids.length, '组', Math.round(body.length / 1024), 'KB');
