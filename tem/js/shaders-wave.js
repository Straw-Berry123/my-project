/* 成像计算的着色器：多束动力学（薄箔）、原子投影势与多层法（高分辨）、傅里叶变换、物镜传递函数、合成、计数噪声与监视器。
 * 波函数存于 RG 通道（实部、虚部）；倒易空间以 0 频在下标 0 的次序存放。 */
(function () {
  const TEM = window.TEM, W = (TEM.W = {});
  const N = (TEM.N = 512);                       // 波函数网格，8³
  const CM = 'vec2 cm(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}\n';
  const KV = `uniform vec4 uBox;vec2 kvec(){ivec2 q=ivec2(gl_FragCoord.xy);q-=ivec2(greaterThanEqual(q,ivec2(${N / 2})))*${N};return vec2(q)/uBox.zw;}\n`;
  const HASH = `uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 rnd3(uvec3 v){return vec3(pcg(v)>>8u)/16777216.;}\n`;
  W.CM = CM; W.HASH = HASH;

  /* ---------- 傅里叶变换：Stockham 基 8，每维三遍 ---------- */
  W.FS_FFT = CM + `uniform sampler2D uSrc;uniform int uAx,uNs;uniform float uSgn,uMul;out vec4 o;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);int i=uAx==0?q.x:q.y,m=uNs*8,j=(i/m)*uNs+i%uNs;
  float a=uSgn*6.28318530718*float(i%m)/float(m);vec2 w=vec2(cos(a),sin(a)),s=vec2(0.);
  for(int r=7;r>=0;r--){int x=j+r*${N / 8};s=cm(s,w)+texelFetch(uSrc,uAx==0?ivec2(x,q.y):ivec2(q.x,x),0).rg;}
  o=vec4(s*uMul,0.,1.);
}`;

  /* ---------- 薄箔：Howie–Whelan 方程，16 束，柱体近似 ----------
   * χ 为随位移场转动后的振幅。每层先乘相位 exp 2πi[g·ΔR + (c·∇w)Δz]，再乘完整晶体的传递矩阵 */
  W.FS_HW = TEM.foil.glsl + `
uniform vec4 uBox;uniform vec2 uSize;uniform mat3 uRt;uniform vec3 uBeam;uniform int uGrain;uniform float uDz;
uniform mat4 uTr[16];uniform mat4 uTi[16];uniform vec4 uGx[4],uGy[4],uGz[4],uCx[4],uCy[4];
uniform int uNL;uniform vec4 uLp[12];uniform vec3 uLu[12],uLe[12],uLb[12],uLbe[12],uLbu[12];uniform vec3 uLn;
uniform int uNF;uniform vec4 uFp[2];uniform vec3 uFn[2],uFr[2];
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;layout(location=3)out vec4 o3;layout(location=4)out vec4 oA;
bool act[2];float dw[12];
vec3 disp(vec3 p){ // 位错取各向同性弹性解，层错为滑移面一侧的刚性平移
  vec3 R=vec3(0.);const float nu=.34;
  for(int i=0;i<uNL;i++){
    if(dw[i]<.02)continue;vec3 d=p-uLp[i].xyz;float x=dot(d,uLe[i]),y=dot(d,uLn),r2=x*x+y*y+.09,s2=2.*x*y/r2,c2=(x*x-y*y)/r2;
    R+=dw[i]*(uLb[i]*atan(y,x)+uLbe[i]*s2/(4.*(1.-nu))+uLbu[i]*((1.-2.*nu)/(4.*(1.-nu))*log(r2)+c2/(4.*(1.-nu))));
  }
  R/=6.28318531;for(int i=0;i<uNF;i++)if(act[i]&&dot(p-vec3(uFp[i].x,0.,0.),uFn[i])>0.)R+=uFr[i];
  return R;
}
void main(){
  vec2 q=(gl_FragCoord.xy/uSize-.5)*uBox.zw+uBox.xy;
  vec3 p=uRt*vec3(q,0.);p-=uBeam*(p.z/uBeam.z);
  if(grain(p.xy)!=uGrain)discard;
  float t=thick(p.xy);o1=o2=o3=vec4(0.);o0=vec4(1.,0.,0.,0.);oA=vec4(1.,0.,float(uGrain),0.);if(t<.4)return;
  float path=t/uBeam.z,n=path/uDz;int K=int(n);float fr=n-float(K);vec2 w=bend(p.xy);
  for(int i=0;i<uNF;i++){float y=p.y+uBeam.y*dot(vec3(uFp[i].x,0.,0.)-p,uFn[i])/dot(uBeam,uFn[i]);act[i]=y>uFp[i].y&&y<uFp[i].z;}
  // 自由表面使位错应力场在约半个箔厚之外衰减，按板中螺位错像力解的包络 sech(πd/t) 近似
  for(int i=0;i<uNL;i++)dw[i]=1./cosh(min(3.14159265*abs(dot(p-uLp[i].xyz,normalize(cross(uBeam,uLu[i]))))/t,20.));
  bool def=uGrain==0&&uNL+uNF>0;
  vec4 a[4],b[4],A[4],B[4],p0[4],p1[4],q0[4],q1[4];for(int i=0;i<4;i++)a[i]=b[i]=q0[i]=q1[i]=vec4(0.);a[0].x=1.;
  vec3 e=p-uBeam*path*.5,r0=def?disp(e+uBeam*uDz*.5):vec3(0.);
  for(int k=0;k<=K;k++){ // 弯曲与缺陷的相位和传递矩阵交替作用，位移在每步中点取值
    for(int i=0;i<4;i++){p0[i]=q0[i];p1[i]=q1[i];q0[i]=a[i];q1[i]=b[i];}
    vec3 dR=vec3(0.);if(def){vec3 r=disp(e+uBeam*(float(k)+.5)*uDz);dR=r-r0;r0=r;}
    for(int i=0;i<4;i++){vec4 g=6.28318531*(uGx[i]*dR.x+uGy[i]*dR.y+uGz[i]*dR.z+uDz*(uCx[i]*w.x+uCy[i]*w.y)),c=cos(g),s=sin(g),x=a[i]*c-b[i]*s;b[i]=a[i]*s+b[i]*c;a[i]=x;A[i]=a[i];B[i]=b[i];}
    for(int i=0;i<4;i++){vec4 x=vec4(0.),y=vec4(0.);for(int j=0;j<4;j++){mat4 R=uTr[i*4+j],I=uTi[i*4+j];x+=R*A[j]-I*B[j];y+=R*B[j]+I*A[j];}a[i]=x;b[i]=y;}
  }
  // 出射面落在第 K 步之内：用前后三个深度的复振幅作二次插值
  if(K==0)for(int i=0;i<4;i++){p0[i]=2.*q0[i]-a[i];p1[i]=2.*q1[i]-b[i];}
  float f0=.5*fr*(fr-1.),f1=1.-fr*fr,f2=.5*fr*(fr+1.);for(int i=0;i<4;i++){A[i]=p0[i]*f0+q0[i]*f1+a[i]*f2;B[i]=p1[i]*f0+q1[i]*f1+b[i]*f2;}
  o0=A[0]*A[0]+B[0]*B[0];o1=A[1]*A[1]+B[1]*B[1];o2=A[2]*A[2]+B[2]*B[2];o3=A[3]*A[3]+B[3]*B[3];
  oA=vec4(A[0].x,B[0].x,float(uGrain),path);
}`;

  /* ---------- 低倍下的金颗粒：截角八面体，逐颗粒双束解析解 ----------
   * 输出 r：000 束的光学厚度，g：相位，b：进入物镜光阑的衍射束强度 */
  W.VS_AUP = `
layout(location=0)in vec4 iP;layout(location=1)in vec3 iA;layout(location=2)in vec3 iB;layout(location=3)in vec3 iC;layout(location=4)in vec4 iN;layout(location=5)in vec3 iG0;layout(location=6)in vec3 iG1;layout(location=7)in vec3 iG2;
uniform vec4 uBox;out vec2 vP;flat out mat3 vM;flat out vec4 vN;flat out vec3 vG0,vG1,vG2;flat out float vH;
void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.)*iP.z*1.3;vP=c;vH=iP.z;vM=mat3(iA,iB,iC);vN=iN;vG0=iG0;vG1=iG1;vG2=iG2;gl_Position=vec4((iP.xy+c-uBox.xy)/uBox.zw*2.,0.,1.);}`;
  W.FS_AUP = `in vec2 vP;flat in mat3 vM;flat in vec4 vN;flat in vec3 vG0,vG1,vG2;flat in float vH;uniform float uSig,uMu,uDf;out vec4 o;
float lo=-1e9,hi=1e9;
void cut(vec3 n,float h){vec3 m=vec3(dot(vM[0],n),dot(vM[1],n),dot(vM[2],n));float r=h-dot(m.xy,vP);if(abs(m.z)<1e-4){if(r<0.)hi=-1e9;}else if(m.z>0.)hi=min(hi,r/m.z);else lo=max(lo,r/m.z);}
void main(){
  for(int s=-1;s<2;s+=2){float f=float(s);cut(vec3(f,0.,0.),vH);cut(vec3(0.,f,0.),vH);cut(vec3(0.,0.,f),vH);for(int j=-1;j<2;j+=2)for(int k=-1;k<2;k+=2)cut(vec3(f,float(j),float(k))*.57735,.8660254*vH);}
  if(vN.w>.5)cut(vN.xyz,0.);
  float t=hi-lo;if(t<=0.)discard;
  float S=0.,I=0.;vec3 G[3];G[0]=vG0;G[1]=vG1;G[2]=vG2;
  for(int i=0;i<3;i++){if(G[i].x<=0.)continue;float e=sqrt(G[i].x*G[i].x+G[i].y*G[i].y),s=G[i].x/e*sin(3.14159265*t*e);s*=s;S+=s;I+=s*G[i].z;}
  float k=S>.95?.95/S:1.,ab=exp(-uMu*t);o=vec4(-log((1.-S*k)*ab),uSig*t,I*k*ab+(1.-ab)*uDf,t);
}`;

  /* ---------- 物面波函数：薄箔取透射束，颗粒与碳膜为纯相位加吸收 ---------- */
  W.FS_PSI = `uniform sampler2D uAux,uNoise;uniform vec4 uBox;uniform int uKind;uniform float uSig,uNs,uAmp,uFilm,uMuC;uniform vec3 uHoles[9];uniform int uNH;out vec4 o;
float hole(vec2 p){float m=1e9;for(int i=0;i<uNH;i++){vec2 d=p-uHoles[i].xy;float a=atan(d.y,d.x);m=min(m,length(d)-uHoles[i].z*(1.+.05*sin(2.*a+uHoles[i].x)+.03*sin(5.*a+uHoles[i].y)));}return m;}
float ns(vec2 p){vec2 u=p/uNs/512.;return texture(uNoise,u).r+.7*texture(uNoise,u*.5+.37).g;}
void main(){
  vec2 u=gl_FragCoord.xy/${N}.,p=(u-.5)*uBox.zw+uBox.xy;
  if(uKind==0){vec4 a=textureLod(uAux,u,0.);float f=uSig*a.w;o=vec4(a.x*cos(f)-a.y*sin(f),a.x*sin(f)+a.y*cos(f),0.,1.);return;}
  float film=uKind==1?1.:smoothstep(-.6*uBox.z/512.,.6*uBox.z/512.,hole(p)),f=film*(uSig*uFilm+uAmp*ns(p)),D=film*uMuC;
  if(uKind==1){vec4 a=textureLod(uAux,u,0.);f+=a.y;D+=a.x;}
  o=vec4(cos(f),sin(f),0.,1.)*exp(-.5*D);
}`;

  /* ---------- 原子投影势 ---------- */
  const SPR = `uniform vec4 uBox;uniform float uRad;uniform vec4 uAm[7],uCo[7];out vec2 vR;flat out vec4 vA,vC;
void put(vec2 p,int e,float w){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.)*uRad;vR=c*10.;vA=uAm[e]*w;vC=uCo[e];gl_Position=vec4((p+c-uBox.xy)/uBox.zw*2.,0.,1.);}\n`;
  W.VS_ATOM = SPR + 'layout(location=0)in vec4 iA;uniform vec2 uSh;void main(){put(iA.xy+uSh,int(iA.z),iA.w);}';
  W.VS_AMO = HASH + SPR + `uniform vec3 uCell,uNum;uniform float uCs;uniform int uMask;uniform vec4 uSurf;uniform vec3 uHoles[9];uniform int uNH;
void main(){ // 抖动格点：编号由世界坐标决定，平移视场时结构不变
  int n=gl_InstanceID,nx=int(uNum.x),ny=int(uNum.y);ivec3 c=ivec3(uCell)+ivec3(n%nx,(n/nx)%ny,n/(nx*ny));uvec3 h=uvec3(c+ivec3(100000));vec3 r=rnd3(h);vec2 p=(vec2(c.xy)+r.xy)*uCs;
  if(uMask==1){float s=uSurf.x+(p.x>1.7?uSurf.y:0.)-(p.x<-4.6?uSurf.z:0.)+.1;if(p.y<s){gl_Position=vec4(9.);return;}put(p,r.z<.3333?3:1,1.);return;}
  if(uMask==2)for(int i=0;i<uNH;i++){vec2 d=p-uHoles[i].xy;float a=atan(d.y,d.x);if(length(d)<uHoles[i].z*(1.+.05*sin(2.*a+uHoles[i].x)+.03*sin(5.*a+uHoles[i].y))){gl_Position=vec4(9.);return;}}
  put(p,0,1.);
}`;
  W.FS_ATOM = 'in vec2 vR;flat in vec4 vA,vC;out vec4 o;void main(){o=vec4(dot(vA,exp(-vC*dot(vR,vR))),0.,0.,0.);}';
  W.FS_TRANS = CM + 'uniform sampler2D uPsi,uV;uniform float uKap;uniform int uFirst;out vec4 o;void main(){ivec2 q=ivec2(gl_FragCoord.xy);float v=texelFetch(uV,q,0).r;vec2 t=vec2(cos(v),sin(v))*exp(-uKap*v);o=vec4(uFirst==1?t:cm(texelFetch(uPsi,q,0).rg,t),0.,1.);}';
  W.FS_PROP = CM + KV + `uniform sampler2D uPsi;uniform float uPl,uKm;out vec4 o;void main(){vec2 k=kvec();float k2=dot(k,k),a=-3.14159265*uPl*k2;o=vec4(k2>uKm*uKm?vec2(0.):cm(texelFetch(uPsi,ivec2(gl_FragCoord.xy),0).rg,vec2(cos(a),sin(a))),0.,1.);}`;

  /* ---------- 物镜：光阑、像差与部分相干 ---------- */
  W.FS_CTF = CM + KV + `uniform sampler2D uPsi;uniform vec4 uAp;uniform vec4 uO;uniform vec4 uP;out vec4 o; // uAp: 光阑中心、半径、软边；uO: λ, Δf, Cs(nm), A1；uP: φ, 焦距散布, α, 开关
void main(){
  vec2 k=kvec()-uAp.xy;float r=length(k),k2=r*r,L=uO.x,A=uAp.z>0.?smoothstep(uAp.z+uAp.w,uAp.z-uAp.w,r):1.;
  float f=uO.y+uO.w*cos(2.*(atan(k.y,k.x+1e-9)-uP.x)),x=3.14159265*L*k2*(f+.5*uO.z*L*L*k2);
  float t=3.14159265*L*uP.y*k2,g=3.14159265*uP.z/L*(uO.z*L*L*L*k2*r+uO.y*L*r),E=exp(-.5*t*t-g*g);
  o=vec4(cm(texelFetch(uPsi,ivec2(gl_FragCoord.xy),0).rg,vec2(cos(x),-sin(x)))*A*E,0.,1.);
}`;
  W.FS_ABS = 'uniform sampler2D uPsi;uniform float uMul;out vec4 o;void main(){vec2 p=texelFetch(uPsi,ivec2(gl_FragCoord.xy),0).rg*uMul;o=vec4(dot(p,p),0.,0.,1.);}';

  /* ---------- 合成到探测器像素：相干像 + 移位的衍射束 + 漫散射本底 ---------- */
  W.FS_COMP = `uniform sampler2D uCoh,uI0,uI1,uI2,uI3,uAux;uniform vec4 uBox,uView;uniform vec2 uDim;uniform int uKind,uNB;uniform vec4 uBm[48];uniform vec2 uDif;out vec4 o;
void main(){
  vec2 p=(gl_FragCoord.xy/uDim-.5)*uView.zw+uView.xy,u=(p-uBox.xy)/uBox.zw+.5;float I=textureLod(uCoh,u,0.).r,t=0.;
  if(uKind==0){
    vec4 a=textureLod(uAux,u,0.);t=a.w;
    float s=dot(textureLod(uI0,u,0.)+textureLod(uI1,u,0.)+textureLod(uI2,u,0.)+textureLod(uI3,u,0.),vec4(1.));
    vec2 sz=vec2(textureSize(uAux,0));
    for(int i=0;i<uNB;i++){vec2 v=u-uBm[i].xy/uBox.zw;int e=int(uBm[i].w),k=e&15,c=k&3;if(int(texelFetch(uAux,clamp(ivec2(v*sz),ivec2(0),ivec2(sz)-1),0).z+.5)!=e>>4)continue;vec4 q=k<4?textureLod(uI0,v,0.):k<8?textureLod(uI1,v,0.):k<12?textureLod(uI2,v,0.):textureLod(uI3,v,0.);I+=uBm[i].z*q[c];}
    I+=max(1.-s,0.)*uDif.x*step(.4,t);
  }else if(uKind==1){vec4 a=textureLod(uAux,u,0.);t=a.w;I+=a.z+uDif.y;}
  o=vec4(I,t,0.,1.);
}`;

  /* ---------- 电子计数噪声（泊松） ---------- */
  W.FS_NOISE = HASH + `uniform sampler2D uImg;uniform vec2 uDim;uniform float uDose;uniform uint uSeed;uniform vec4 uMap;uniform int uMode;out vec4 o;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy);vec2 u=(gl_FragCoord.xy/uDim-.5)*uMap.zw+uMap.xy+.5;
  vec4 z=textureLod(uImg,u,0.);float I=max(any(greaterThan(abs(u-.5),vec2(.5)))?1.:z.r,0.),m=I*uDose,n;vec3 r=rnd3(uvec3(q,uSeed));
  if(uDose<=0.)n=m;
  else if(m<14.){float L=exp(-m),p=L,c=p;n=0.;for(int i=1;i<44;i++){if(r.x<c)break;p*=m/float(i);c+=p;n+=1.;}}
  else n=max(0.,floor(m+sqrt(m)*sqrt(-2.*log(r.x+1e-7))*cos(6.2831853*r.y)+.5));
  o=vec4(uDose>0.?n/uDose:I,I,z.g,1.);
}`;

  /* ---------- 衍射花样 ---------- */
  W.VS_SPOT = `layout(location=0)in vec4 iS;uniform vec2 uKs;out vec2 vP;flat out float vI;
void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.)*3.6;vP=c;vI=iS.z/(iS.w*iS.w);gl_Position=vec4((iS.xy+c*iS.w)/uKs*2.,0.,1.);}`;
  W.FS_SPOT = 'in vec2 vP;flat in float vI;out vec4 o;void main(){float r=dot(vP,vP);o=vec4(vI*(exp(-.5*r)+.0045/(1.+r*r*.25)*smoothstep(12.9,6.,r)),0.,0.,0.);}';
  W.FS_DPBG = `uniform vec2 uKs,uDim;uniform vec4 uHalo[4];uniform vec2 uDf;uniform int uNK;uniform vec4 uKk[40];uniform float uKs2[40];out vec4 o;
void main(){
  vec2 k=(gl_FragCoord.xy/uDim-.5)*uKs;float r=length(k),I=uDf.x*(.86/(1.+pow(r/uDf.y,2.4))+.14*exp(-r*r/130.));
  float kk=1.;
  for(int i=0;i<uNK;i++){ // 菊池带：两条线相距 |g|，靠近透射束的一条为暗线
    float x=dot(k,uKk[i].xy),a=uKk[i].z,b=a+uKk[i].w,s=uKs2[i],w=.055,da=(x-a)/w,db=(x-b)/w,na=abs(a),nb=abs(b),q=clamp((nb-na)/(na+nb+.4),-1.,1.);
    kk+=s*(-q*exp(-da*da)+q*exp(-db*db))+s*.35*(1.-abs(q))*smoothstep(-.06,.06,x-a)*smoothstep(.06,-.06,x-b);
  }
  I*=max(kk,.05);
  for(int i=0;i<4;i++){float d=(r-uHalo[i].y)/uHalo[i].z;I+=uHalo[i].x*exp(-.5*d*d)/max(uHalo[i].y,.5);}
  o=vec4(I,0.,0.,1.);
}`;
  /* 图像的功率谱：加窗后变换 */
  W.FS_WIN = `uniform sampler2D uImg;uniform float uMean;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/${N}.,w=.5-.5*cos(6.2831853*u);o=vec4((textureLod(uImg,u,0.).r-uMean)*w.x*w.y,0.,0.,1.);}`;

  /* ---------- 监视器：图像、衍射花样、功率谱共用 ---------- */
  W.FS_MONITOR = `uniform sampler2D uImg;uniform vec2 uOrg,uSize,uLv;uniform int uMode;uniform vec4 uMap,uRing,uRing2;uniform vec4 uMark;uniform vec3 uTint;uniform float uGam;out vec4 o;
float ring(vec2 q,float r,float w){return smoothstep(w+.8,w-.4,abs(length(q)-r));}
void main(){
  vec2 u=(gl_FragCoord.xy-uOrg)/uSize,px=(gl_FragCoord.xy-uOrg)-.5*uSize;float g;
  if(uMode==2){vec2 f=fract((u-.5)*uMap.zw);g=textureLod(uImg,f,0.).r;}
  else{vec2 v=(u-.5)*uMap.zw+uMap.xy+.5;g=any(greaterThan(abs(v-.5),vec2(.5)))?uLv.x:textureLod(uImg,v,0.).r;}
  if(uMode>0)g=log(max(g,1e-9));
  g=pow(clamp((g-uLv.x)/(uLv.y-uLv.x),0.,1.),uGam);
  vec3 c=vec3(.016,.018,.02)+g*uTint;
  float s=max(1.,uSize.x/480.);
  if(uRing.z>0.){float d=ring(px-uRing.xy,uRing.z,.75*s);c=mix(c,vec3(1.,.72,.30),d*uRing.w);}
  if(uRing2.z>0.){float d=ring(px-uRing2.xy,uRing2.z,.75*s);c=mix(c,vec3(.55,.76,1.),d*uRing2.w);}
  if(uMark.z>0.){vec2 q=abs(px-uMark.xy);float a=max(q.x,q.y),b=min(q.x,q.y);c=mix(c,vec3(1.,.72,.30),step(5.*s,a)*step(a,11.*s)*smoothstep(1.2*s,.4*s,b)*uMark.z);}
  o=vec4(c,1.);
}`;
  /* 三维场景取用的小图：已换算为显示灰度 */
  W.FS_THUMB = `uniform sampler2D uImg;uniform vec2 uLv,uDim;uniform int uMode;uniform float uGam;out vec4 o;void main(){float g=textureLod(uImg,gl_FragCoord.xy/uDim,0.).r;if(uMode>0)g=log(max(g,1e-9));o=vec4(pow(clamp((g-uLv.x)/(uLv.y-uLv.x),0.,1.),uGam),0.,0.,1.);}`;
})();
