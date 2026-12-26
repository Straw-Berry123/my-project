/* 极简断言：逐条打印“实际值 / 参考值”，有失败则以退出码 1 结束 */
let bad = 0, n = 0; const f = (v) => (typeof v !== 'number' ? String(v) : Math.abs(v) >= 1e4 || (v && Math.abs(v) < 1e-3) ? v.toExponential(3) : +v.toPrecision(6) + '');
const put = (pass, name, text) => { n++; if (!pass) bad++; console.log(`${pass ? '  通过' : '✗ 失败'}  ${name}${text ? '：' + text : ''}`); };
exports.near = (name, got, want, tol, unit = '') => put(Math.abs(got - want) <= tol, name, `${f(got)}${unit}，参考 ${f(want)}（允许 ±${f(tol)}）`);
exports.ok = (name, pass, text = '') => put(!!pass, name, text);
exports.title = (t) => console.log('\n' + t);
exports.done = () => { console.log(`\n${n - bad}/${n} 项通过，用时 ${process.uptime().toFixed(1)} s`); if (bad) process.exitCode = 1; };
