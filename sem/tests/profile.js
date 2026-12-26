/* 浏览器控制台工具：await semProfile() 返回各着色器每帧 GPU 毫秒数（需 EXT_disjoint_timer_query_webgl2） */
window.semProfile = async (frames = 40) => {
  const G = sem.G, gl = G.gl, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return '不支持计时查询';
  const acc = {}, cnt = {}, q = []; let cur = '';
  // 计时查询不能嵌套：测量期间停用应用自带的计时器
  const T = SEM.GpuTimer.prototype, { begin, end } = T; T.begin = T.end = () => {};
  const use = G.use.bind(G); G.use = (p, u) => { cur = p.name; return use(p, u); };
  const wrap = (f) => (...a) => { const k = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, k); f(...a); gl.endQuery(ext.TIME_ELAPSED_EXT); q.push([cur, k]); };
  const da = gl.drawArrays.bind(gl), di = gl.drawArraysInstanced.bind(gl);
  gl.drawArrays = wrap(da); gl.drawArraysInstanced = wrap(di);
  for (let i = 0; i < frames; i++) await new Promise(requestAnimationFrame);
  delete gl.drawArrays; delete gl.drawArraysInstanced; delete G.use;
  T.begin = begin; T.end = end;
  await new Promise((r) => setTimeout(r, 400));
  for (const [n, k] of q) { if (gl.getQueryParameter(k, gl.QUERY_RESULT_AVAILABLE)) { acc[n] = (acc[n] || 0) + gl.getQueryParameter(k, gl.QUERY_RESULT) / 1e6; cnt[n] = (cnt[n] || 0) + 1; } gl.deleteQuery(k); }
  const o = Object.entries(acc).map(([n, v]) => [n, +(v / frames).toFixed(2), +(cnt[n] / frames).toFixed(1)]).sort((a, b) => b[1] - a[1]);
  return { totalMs: +o.reduce((a, b) => a + b[1], 0).toFixed(1), size: [sem.R.w, sem.R.h], perFrame: o };
};
