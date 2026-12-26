/* GPU 蒙特卡洛：图像、三维轨迹、信号来源统计全部调用同一段 GLSL。
 * 弹性散射  屏蔽卢瑟福截面，步长浓缩后按输运平均自由程匹配 Henyey–Greenstein 分布
 * 能量损失  Joy–Luo 修正的 Bethe 连续慢化
 * SE        沿径迹 dE/ε 产生，按 ½·exp(−d/λ) 逃逸（d 为到最近表面的距离）
 * 限制见 README「模型与局限」。 */
(function () {
  const SEM = window.SEM, S = SEM.sample;
  const v3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(',')})`;

  SEM.VOL = `
uniform sampler3D uVol;uniform sampler3D uAO;uniform int uFlat;
const vec3 VMIN=${v3(S.vmin)},VSIZE=${v3(S.vsize)};
vec4 S(vec3 p){
  if(uFlat>=0)return vec4(p.y,uFlat==1?-9.:9.,uFlat==2?-9.:9.,1.);
  vec3 q=clamp(p,VMIN+.026,VMIN+VSIZE-.026);
  vec4 v=textureLod(uVol,((q-VMIN)/VSIZE).xzy,0.);
  v.x+=p.y-q.y;
  return v;
}
float aoAt(vec3 p){return uFlat>=0?1.:textureLod(uAO,((p-VMIN)/VSIZE).xzy,0.).r;}
vec3 nrm(vec3 p){
  if(uFlat>=0)return vec3(0.,1.,0.);
  const vec2 h=vec2(1.,-1.)*.045;
  return normalize(h.xyy*S(p+h.xyy).x+h.yyx*S(p+h.yyx).x+h.yxy*S(p+h.yxy).x+h.xxx*S(p+h.xxx).x);
}
int matAt(vec4 v){return v.z<.008?2:(v.y<.008?1:0);}
`;

  SEM.MC = SEM.VOL + `
uniform vec4 uMa[3];uniform vec4 uMb[3];
uniform float uE0,uSigma;uniform vec3 uUp,uX,uEtd,uCen;
const float TOP=2.75;
uint rs;
float rnd(){rs=rs*747796405u+2891336453u;uint w=((rs>>((rs>>28u)+4u))^rs)*277803737u;return float((w>>22u)^w)*2.3283064e-10;}
uint hashu(uint a){a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;a^=a>>16;return a;}
vec2 gauss2(){float r=sqrt(-2.*log(max(rnd(),1e-9))),a=6.2831853*rnd();return r*vec2(cos(a),sin(a));}

struct El{vec3 p;vec3 d;vec4 v;float E;float dep;float air;int st;float w;float c;}; // st 0真空 1固体 2逃逸 3吸收

vec3 rotateDir(vec3 d,float ct,float ph){
  float st=sqrt(max(0.,1.-ct*ct));
  float s=d.z>=0.?1.:-1.,a=-1./(s+d.z),b=d.x*d.y*a;
  vec3 t=vec3(1.+s*d.x*d.x*a,s*b,-s*d.x),u=vec3(b,s+d.y*d.y*a,-d.y);
  return normalize(t*(cos(ph)*st)+u*(sin(ph)*st)+d*ct);
}
/* SE 收集效率（示意）：局部开阔度 × 朝向 E–T 探测器的程度 */
float collect(vec3 p){
  vec3 n=nrm(p);
  return mix(.22,1.,aoAt(p+n*.05))*(.70+.30*dot(n,uEtd));
}
void vacStep(inout El e){
  float d=e.v.x;
  if(e.p.y>TOP&&e.d.y>=0.){e.st=2;return;}
  if(abs(e.p.x)>14.||abs(e.p.z)>11.){e.st=2;return;}
  if(d<.0025&&e.air>.028){
    e.p+=e.d*clamp(d,-.03,0.);
    e.st=1;e.dep=0.;return;
  }
  float s=e.air<.028?max(.02,d*.96):max(d*.96,.004);
  e.p+=e.d*s;e.air+=s;e.v=S(e.p);
}
void solidStep(inout El e){
  int m=matAt(e.v);vec4 A=uMa[m];float lam=uMb[m].x,E=e.E;
  float L=A.x*log(1.166*(E+.85*A.y)/A.y);
  float al=A.z/E,rel=(E+511.)/(E+1022.);
  float iEl=A.w/(E*E*al*(1.+al))*rel*rel;
  float iTr=iEl*2.*al*((1.+al)*log((1.+al)/al)-1.);
  float mean=min(max(1./iEl,min(.045*E*E/L,.4/iTr)),.35);
  float g=min(mean*iTr,.95);
  float s=min(-log(max(1.-rnd(),1e-6)),3.5)*mean;
  bool scat=true;
  float b=max(min(abs(e.v.y),abs(e.v.z)),.03);
  if(s>b){s=b;scat=false;}
  float d0=e.dep;
  vec3 q=e.p+e.d*s;vec4 vq=S(q);
  if(d0<.002)for(int i=0;i<3&&vq.x>0.;i++){s*=.35;q=e.p+e.d*s;vq=S(q);} // 掠射薄边：缩短首步
  float d1=-vq.x;bool ex=d1<0.;
  if(ex){s*=d0/max(d0-d1,1e-6);q=e.p+e.d*s;d1=0.;}
  e.w=0.;
  if(min(d0,d1)<.03){
    float k=.5*(L/E)*uMb[m].y*s,dd=d1-d0;
    e.w=abs(dd)>2e-5?k*lam*(exp(-d0/lam)-exp(-d1/lam))/dd:k*exp(-d0/lam);
    if(e.w>1e-4){if(ex||d0<.002)e.c=collect(ex?q:e.p);e.w*=e.c;}else e.w=0.;
  }
  float E2=E*E-2.*L*s,Em=max(.05,.05*uE0);
  e.p=q;
  if(E2<=Em*Em){e.E=0.;e.st=3;return;}
  e.E=sqrt(E2);
  if(ex){e.st=0;e.air=0.;e.v=vec4(0.,vq.yzw);return;}
  e.v=vq;e.dep=d1;
  if(d1>.62*E2/L){e.st=3;return;}
  if(scat){
    float h=1.-g,R=rnd(),k=(1.-h*h)/(1.-h+2.*h*R);
    e.d=rotateDir(e.d,clamp((1.+h*h-k*k)/(2.*h),-1.,1.),6.2831853*rnd());
  }
}
/* 环形背散射探测器：接收角约 9°–43°（自光轴），响应随能量线性 */
float bseHit(El e){
  float c=dot(e.d,uUp);
  return (e.st==2&&c>.7345&&c<.9886)?e.E/uE0:0.;
}
vec3 beamStart(vec2 uv){ // uv: 相对视场中心的实验室平面坐标
  vec3 P=uCen+uX*uv.x+vec3(0.,0.,-uv.y);
  return P+uUp*((TOP-P.y)/uUp.y);
}
El launch(vec3 P){El e;e.p=P;e.d=-uUp;e.E=uE0;e.dep=0.;e.air=1.;e.st=0;e.w=0.;e.c=1.;e.v=S(P);return e;}
`;

  /* 体素化：每个 y 层一张切片 */
  SEM.FS_BAKE = S.glsl + `uniform float uY;out vec4 o;
void main(){vec3 p=vec3(${v3(S.vmin)}.x+gl_FragCoord.x*${(S.vsize[0] / S.dim[0]).toFixed(6)},uY,${v3(S.vmin)}.z+gl_FragCoord.y*${(S.vsize[2] / S.dim[2]).toFixed(6)});o=vec4(sampleMap(p),1.);}`;

  /* 表面开阔度（半球可见性近似） */
  SEM.FS_AO = SEM.VOL + `uniform float uY;uniform vec2 uCell;out vec4 o;
void main(){
  vec3 p=vec3(VMIN.x+gl_FragCoord.x*uCell.x,uY,VMIN.z+gl_FragCoord.y*uCell.y);
  float d=S(p).x;
  if(d<-.35||d>1.2){o=vec4(d<0.?0.:1.);return;}
  if(d<0.)p+=nrm(p)*(-d+.03);
  vec3 n=nrm(p);float a=0.,wsum=0.;
  for(int i=0;i<14;i++){
    float fi=(float(i)+.5)/14.,ph=float(i)*2.399963;
    vec3 dir=vec3(cos(ph)*sqrt(1.-fi*fi),fi,sin(ph)*sqrt(1.-fi*fi));
    float w=max(dot(dir,n),0.)+.05,occ=1.,t=.07;
    for(int j=0;j<9;j++){float h=S(p+dir*t).x;occ=min(occ,clamp(h/(t*.22),0.,1.));t+=max(h,.09);if(t>3.||occ<.02)break;}
    a+=occ*w;wsum+=w;
  }
  o=vec4(a/wsum);
}`;

  /* 图像：每像素每次叠加 uK 个电子，输出期望 SE 收集数与 BSE 加权计数 */
  SEM.FS_IMAGE = SEM.MC + `
uniform vec2 uRes;uniform vec2 uFov;uniform int uK;uniform uint uSeed;
out vec4 o;
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy);
  rs=hashu(uint(ip.x)+uint(ip.y)*4096u+hashu(uSeed));
  vec2 pxs=uFov/uRes;
  vec3 P=beamStart((gl_FragCoord.xy/uRes-.5)*uFov);
  float pad=3.*uSigma+pxs.x+.02;
  for(int i=0;i<28;i++){float d=S(P).x;if(d<pad*1.15)break;P-=uUp*(d-pad);if(P.y<-1.2)break;}
  float se=0.,bse=0.;
  for(int k=0;k<uK;k++){
    vec2 g=gauss2()*uSigma+(vec2(rnd(),rnd())-.5)*pxs;
    El e=launch(P+uX*g.x+vec3(0.,0.,-g.y));
    for(int i=0;i<96;i++){
      if(e.st==1){solidStep(e);se+=e.w;}
      else if(e.st==0)vacStep(e);
      else break;
    }
    bse+=bseHit(e);
  }
  // 到达电子数本身服从泊松分布
  float K=float(uK),f=max(0.,1.+gauss2().x/sqrt(K));
  o=vec4(se*f,bse*f,K,0.);
}`;

  /* 真值图：光束在每个像素的落点与物相（用于剖面、拾取） */
  SEM.FS_TRUTH = SEM.MC + `
uniform vec2 uRes;uniform vec2 uFov;out vec4 o;
void main(){
  vec3 P=beamStart((gl_FragCoord.xy/uRes-.5)*uFov);vec4 v=S(P);
  for(int i=0;i<120;i++){if(v.x<.002)break;P-=uUp*max(v.x*.96,.003);v=S(P);if(P.y<-2.5)break;}
  o=vec4(P,float(matAt(v)));
}`;

  /* 写入图像：SE 计数按泊松抽样 */
  SEM.FS_COMMIT = SEM.MC.replace(/^[\s\S]*?uint rs;/, 'uint rs;').replace(/struct El[\s\S]*$/, '') + `
uniform sampler2D uAcc;uniform uint uSeed;uniform float uStamp;out vec4 o;
float pois(float l){
  if(l<=0.)return 0.;
  if(l>14.)return max(0.,floor(l+sqrt(l)*gauss2().x+.5));
  float L=exp(-l),p=1.,k=0.;
  for(int i=0;i<40;i++){p*=rnd();if(p<L)break;k+=1.;}
  return k;
}
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy);vec4 a=texelFetch(uAcc,ip,0);
  rs=hashu(uint(ip.x)*7u+uint(ip.y)*5003u+hashu(uSeed+77u));
  o=vec4(pois(a.r),a.g,a.b,uStamp);
}`;

  const FLIGHT = `
uniform vec3 uLand;uniform uint uSeed;uniform float uDetH;
void flight(inout El e){for(int i=0;i<44&&e.st==0;i++)vacStep(e);}
El startAt(int j){
  rs=hashu(uint(j)*9781u+uSeed);
  vec2 g=gauss2()*uSigma;
  vec3 P=uLand+uUp*(3.*uSigma+.06)+uX*g.x+vec3(0.,0.,-g.y);
  El e=launch(P);flight(e);return e;
}`;

  /* 三维轨迹：纹素 (步, 电子)。固定随机种子使参数变化时轨迹连续形变 */
  SEM.FS_TRAJ = SEM.MC + FLIGHT + `
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  int s=int(gl_FragCoord.x),j=int(gl_FragCoord.y);
  El e=startAt(j);float len=0.;vec3 pp=e.p;int fin=0;
  for(int i=0;i<s;i++){
    if(e.st!=1){fin=1;break;}
    pp=e.p;solidStep(e);if(e.st==0)flight(e);
    if(e.st==2){float c=dot(e.d,uUp);float t=c>.05?(uDetH-dot(e.p-uCen,uUp))/c:13.;e.p+=e.d*clamp(t,0.,15.);}
    len+=distance(pp,e.p);
  }
  o0=vec4(e.p,e.E/uE0);o1=vec4(float(e.st),len,float(fin),bseHit(e));
}`;

  /* 每电子摘要：入射点、出射点、两类 SE 权重、出射方向、最大深度 */
  SEM.FS_SUMMARY = SEM.MC + FLIGHT + `
uniform int uStride;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;layout(location=3)out vec4 o3;
void main(){
  int j=int(gl_FragCoord.x)+int(gl_FragCoord.y)*uStride;
  El e=startAt(j);vec3 p0=e.p,pe=e.p;float w1=0.,w2=0.,md=0.;bool left=false;
  for(int i=0;i<110;i++){
    if(e.st==1){
      solidStep(e);md=max(md,dot(uLand-e.p,uUp));
      if(e.st==0&&!left){pe=e.p;w2+=e.w;left=true;}
      else if(i<2&&!left)w1+=e.w;else w2+=e.w;
    }else if(e.st==0)vacStep(e);else break;
  }
  if(e.st!=2)left=false;
  o0=vec4(p0,w1);o1=vec4(pe,w2);o2=vec4(e.st==2?e.d:vec3(0.),bseHit(e));o3=vec4(md,0.,0.,0.);
  if(uFlat>=0){o0=vec4(dot(pe-uLand,uX),pe.z-uLand.z,w1,w2);o1=vec4(o2.w,md,e.st==2?1.:0.,e.E/uE0);}
}`;
})();
