// 零依赖静态服务器：node serve.mjs [端口]。仅监听本机。
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = +(process.argv[2] || process.env.PORT || 5173);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.mjs': 'text/javascript', '.cjs': 'text/plain', '.md': 'text/plain' };

createServer(async (req, res) => {
  try {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '');
    if (!path) { res.writeHead(302, { location: '/sem/' }); return res.end(); }
    let file = join(root, path);
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep) || path.split(/[\\/]/).some((s) => s.startsWith('.'))) throw new Error('forbidden');
    if ((await stat(file)).isDirectory()) {
      if (!/[\\/]$/.test(path)) { res.writeHead(302, { location: '/' + path.split(/[\\/]/).map(encodeURIComponent).join('/') + '/' }); return res.end(); } // 目录补斜杠，相对路径才正确
      file = join(file, 'index.html');
    }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': (types[extname(file)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404'); }
}).listen(port, '127.0.0.1', () => console.log(`虚拟扫描电镜    http://localhost:${port}/sem/\n虚拟透射电镜    http://localhost:${port}/tem/\n虚拟 X 射线衍射 http://localhost:${port}/xrd/\n虚拟傅里叶红外  http://localhost:${port}/ftir/\n虚拟核磁共振    http://localhost:${port}/nmr/`));
