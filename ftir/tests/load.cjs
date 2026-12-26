/* 在 Node 中装入与网页相同的引擎源码 */
const path = require('path');
for (const f of ['core', 'data-nk', 'optics', 'mie', 'gas', 'bench', 'sim', 'materials', 'process', 'smiles', 'worker']) require(path.join(__dirname, '..', 'js', f + '.js'));
module.exports = globalThis.FTIR;
