/* 三维样品的解析定义（单位 µm，y 向上，y=0 为基底表面）。
 * 物相 A 基底 / B 晶体与共晶片层 / C 颗粒与埋藏球。
 * 同一份几何同时供给：体素距离场（蒙特卡洛）、三维渲染、界面标注。 */
(function () {
  const SEM = (window.SEM = window.SEM || {});
  const f = (x) => { const s = (+x).toFixed(5); return s.includes('.') ? s : s + '.'; };
  const v3 = (a) => `vec3(${a.map(f).join(',')})`;
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

  const S = {
    vmin: [-9.6, -2.0, -6.4], vsize: [19.2, 4.8, 12.8], dim: [384, 96, 256],
    block: { x: 9.0, z: 6.1, bottom: -6.4 },
    pyramid: { c: [-2.75, -1.55], rot: 0.27, half: [1.42, 1.08, 0.74, 0.4], step: 0.38 },
    // 沟槽：宽度逐级减小，作为分辨率测试线
    trenches: { z: [1.05, 3.15], depth: 0.8, x: [] },
    spheres: [
      [2.1, -2.15, 0.64], [3.14, -1.82, 0.4], [2.92, -2.78, 0.33], [1.32, -1.62, 0.25], [1.22, -2.72, 0.36],
      [3.72, -2.6, 0.2], [2.62, -1.3, 0.17], [3.5, -1.2, 0.13], [1.86, -1.26, 0.11], [4.18, -1.7, 0.21], [2.2, -3.12, 0.15],
    ],
    crystals: [
      { c: [0.02, -0.92], a: [0.05, 1, 0.06], r: 0.34, h: 1.62 },
      { c: [-0.18, -0.8], a: [-0.52, 1, 0.12], r: 0.23, h: 1.3 },
      { c: [0.22, -0.78], a: [0.5, 1, 0.22], r: 0.21, h: 1.12 },
      { c: [0.0, -0.62], a: [-0.06, 1, 0.72], r: 0.18, h: 0.98 },
      { c: [0.1, -1.1], a: [0.34, 1, -0.6], r: 0.17, h: 1.0 },
    ],
    eutectic: { c: [2.25, 2.2], R: 1.32, depth: 0.9 },
    // 埋藏深度阶梯：球顶深度 0.10 / 0.42 / 0.90 µm
    buried: [[1.45, 0.02, 0.32, 0.1], [2.75, 0.02, 0.32, 0.42], [4.05, 0.02, 0.32, 0.9]],
  };
  { let x = -4.25; for (const w of [0.44, 0.32, 0.22, 0.16, 0.12, 0.12]) { S.trenches.x.push([x, x + w]); x += 2 * w; } }

  const pyr = S.pyramid.half.map((h, i) => {
    const top = S.pyramid.step * (i + 1), hy = (top + 0.6) / 2;
    return `d=min(d,sdBox(q-vec3(0.,${f(top - hy)},0.),vec3(${f(h)},${f(hy)},${f(h)})-.012)-.012);`;
  }).join('');
  const tr = S.trenches.x.map(([a, b]) => `t=min(t,sdBox(p-vec3(${f((a + b) / 2)},0.,${f((S.trenches.z[0] + S.trenches.z[1]) / 2)}),vec3(${f((b - a) / 2)},${f(S.trenches.depth)},${f((S.trenches.z[1] - S.trenches.z[0]) / 2)})));`).join('');
  const sph = S.spheres.map(([x, z, r]) => `c=min(c,length(p-vec3(${f(x)},${f(r * 0.93)},${f(z)}))-${f(r)});`).join('');
  const bur = S.buried.map(([x, z, r, top]) => `c=min(c,length(p-vec3(${f(x)},${f(-top - r)},${f(z)}))-${f(r)});`).join('');
  const hex = S.crystals.map((k) => `b=min(b,hexP(p-vec3(${f(k.c[0])},0.,${f(k.c[1])}),${v3(norm(k.a))},${f(k.r)},${f(k.h)}));`).join('');
  const cr = Math.cos(S.pyramid.rot), sr = Math.sin(S.pyramid.rot), eu = S.eutectic;

  S.glsl = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float sdBox(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float hexP(vec3 p,vec3 a,float r,float h){
  float t=dot(p,a);vec3 w=p-a*t,u=normalize(cross(a,vec3(0.,0.,1.))),v=cross(a,u);
  vec2 s=abs(vec2(dot(w,u),dot(w,v)));
  float rad=max(s.x*.8660254+s.y*.5,s.y);
  return max(max(rad-r,max(t-h,(t-h)*.62+(rad-r*.5)*.78)),-t-.3);
}
vec2 terrain(vec2 p){
  float m=max((abs(p.x)-5.05)/2.7,(abs(p.y)-3.9)/1.7);
  float h=(vn(p*2.3)-.5)*.011+(vn(p*6.1+7.)-.5)*.005;
  if(m>0.){
    // 视场外：解理断口，平整台面被陡峭台阶隔开；前缘压低以免遮挡
    m=smoothstep(0.,1.,min(m,1.));
    vec2 q=mat2(.86,.51,-.51,.86)*p;
    float n=vn(q*vec2(.34,.62)+3.1)*.72+vn(q*vec2(.9,1.7)+9.)*.28;
    n+=.045*(abs(fract(q.y*1.35+vn(q*.8)*2.)-.5)*2.);
    float s=n*6.5,fs=fract(s);
    n=(floor(s)+smoothstep(.80,1.,fs)+fs*.10)/6.5;
    h+=m*(n*1.6-.86)*(p.y>0.?.55:1.);
  }
  return vec2(h,max(m,0.));
}
float lamellae(vec3 p){
  vec2 q=p.xz-vec2(${f(eu.c[0])},${f(eu.c[1])});
  float disc=length(q)-${f(eu.R)};
  if(disc>.6)return disc;
  vec2 r=mat2(.89,.456,-.456,.89)*q;
  r.x+=.17*sin(r.y*2.3+.5)+.06*sin(r.y*5.7+r.x*2.)+.16*(vn(q*1.7+4.)-.5);
  float ph=r.x/.36;
  float w=.24+.07*sin(r.y*3.1+floor(ph)*2.4);
  float l=(abs(fract(ph)-.5)-w)*.36*.8;
  return max(max(l,disc),max(-p.y-${f(eu.depth)},p.y-.02));
}
/* 返回 (表面有符号距离, 物相B距离, 物相C距离) */
vec3 sampleMap(vec3 p){
  vec2 tm=terrain(p.xz);
  float d=(p.y-tm.x)*mix(1.,.62,tm.y);
  vec3 q=p-vec3(${f(S.pyramid.c[0])},0.,${f(S.pyramid.c[1])});
  q.xz=mat2(${f(cr)},${f(sr)},${f(-sr)},${f(cr)})*q.xz;
  ${pyr}
  float t=1e3;${tr}
  d=max(d,-t);
  float b=1e3;${hex}
  float c=1e3;${sph}
  d=min(d,min(b,c));
  ${bur}
  b=min(b,lamellae(p));
  return vec3(d,b,c);
}`;

  // 样品上的关键位置（样品坐标 x,z），供引导实验与标注使用
  S.spots = {
    flat: [0.2, 0.55], pyramidEdge: [-1.31, -1.55], pyramidTop: [-2.75, -1.55], sphere: [2.1, -2.15], sphereLimb: [2.7, -2.15],
    crystal: [0.02, -0.92], lamella: [2.25, 2.2], trench: [-3.6, 2.1], buried1: [1.45, 0.02], buried2: [2.75, 0.02], buried3: [4.05, 0.02],
  };
  SEM.sample = S;

  // 样品室布局（场景单位，1 = 样品的 1 µm）
  SEM.DET_H = 13.2; SEM.DET_R = [2.0, 12.2];   // 环形 BSE 探测器高度与内外半径
  SEM.PIVOT = [0, 17.4, 0];                    // 末级光阑处的扫描枢轴
  SEM.ETD_POS = [15.5, 7.4, -5.2];             // E–T 探测器入口
  SEM.ETD_DIR = norm(SEM.ETD_POS);
})();
