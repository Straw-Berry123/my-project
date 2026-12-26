/* 三维样品室的渲染着色器：样品光线步进、机械部件、电子特效、后期与监视器。 */
(function () {
  const SEM = window.SEM, S = SEM.sample;

  /* 解析式影棚环境：一盏主柔光、一条冷色轮廓光、一条低位补光 */
  const ENV = `
float soft(vec3 d,vec3 c,vec3 u,vec2 s,float r){
  vec3 v=normalize(cross(c,u)),w=cross(v,c);float z=dot(d,c);if(z<=0.)return 0.;
  vec2 q=abs(vec2(dot(d,v),dot(d,w))/z)-s;float b=.03+r*.85;
  return smoothstep(b,-b*.6,max(q.x,q.y));
}
vec3 env(vec3 d,float r){
  vec3 c=mix(vec3(.010,.012,.015),vec3(.060,.066,.076),smoothstep(-.7,1.,d.y));
  float k=1./(1.+3.2*r);
  c+=vec3(1.,.955,.89)*4.6*k*soft(d,normalize(vec3(-.62,.62,.48)),vec3(0.,1.,0.),vec2(.42,.20),r);
  c+=vec3(.62,.80,1.)*3.0*k*soft(d,normalize(vec3(.92,.22,-.42)),vec3(0.,1.,0.),vec2(.09,.62),r);
  c+=vec3(.75,.85,1.)*1.1*k*soft(d,normalize(vec3(-.9,.05,-.35)),vec3(0.,1.,0.),vec2(.10,.75),r);
  c+=vec3(1.,.93,.85)*.55*k*soft(d,normalize(vec3(.15,-.25,1.)),vec3(0.,1.,0.),vec2(.8,.09),r);
  return c;
}
const vec3 KEY=normalize(vec3(-.56,.70,.44));
vec3 fres(vec3 f0,float c,float r){return f0+(max(vec3(1.-r),f0)-f0)*pow(1.-c,5.);}
float ggx(float nh,float r){float a=r*r,d=nh*nh*(a*a-1.)+1.;return a*a/(3.1416*d*d);}
`;
  SEM.ENV = ENV;

  SEM.CAM = `uniform vec3 uCam,uCR,uCU,uCF;uniform vec2 uTan;uniform vec2 uRes;uniform vec2 uZ;
vec3 rayDir(vec2 fc){vec2 n=fc/uRes*2.-1.;return normalize(uCF+uCR*n.x*uTan.x+uCU*n.y*uTan.y);}
float zDepth(float lin){return ((uZ.y+uZ.x)-2.*uZ.y*uZ.x/lin)/(uZ.y-uZ.x)*.5+.5;}
`;

  /* ---------- 腔体背景 ---------- */
  SEM.FS_BG = SEM.CAM + S.glsl.split('float sdBox')[0] + `
uniform float uTime;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  vec3 rd=rayDir(gl_FragCoord.xy),ro=uCam-vec3(0.,0.,0.);
  float R=58.,a=dot(rd.xz,rd.xz),b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-R*R;
  float t=(-b+sqrt(max(b*b-a*c,0.)))/a;
  vec3 p=ro+rd*t;float ang=atan(p.x,-p.z);
  vec3 col;
  float fl=(-19.-ro.y)/rd.y;
  if(fl>0.&&fl<t){
    vec3 q=ro+rd*fl;float r=length(q.xz);
    col=vec3(.020,.022,.025)*(1.-smoothstep(10.,56.,r)*.6);
    col+=vec3(.05,.052,.056)*exp(-pow((r-34.)*1.2,2.))*.5;
    col*=.8+.2*vn(vec2(atan(q.z,q.x)*90.,r*.4));
  }else{
    vec2 u=vec2(ang*R,p.y);
    float br=vn(vec2(u.x*.25,u.y*7.))*.5+vn(vec2(u.x*.8,u.y*23.))*.5;
    float up=exp(-pow((p.y-17.)/26.,2.));
    vec3 steel=vec3(.036,.040,.046)*(.72+.5*br)*(.25+up);
    steel*=1.+.8*exp(-pow((ang+.72)*2.2,2.));
    col=steel;
    // 法兰舷窗
    for(int i=0;i<2;i++){
      vec2 cc=i==0?vec2(-.62*R,17.):vec2(.93*R,12.);float rad=i==0?12.5:8.;
      vec2 q=u-cc;float r=length(q),an=atan(q.y,q.x);
      float ring=smoothstep(rad+3.3,rad+3.,r)*smoothstep(rad-.3,rad,r);
      float bev=exp(-pow((r-rad-.2)*1.6,2.))+.7*exp(-pow((r-rad-3.)*1.8,2.));
      float lit=.5+.5*sin(an-2.2);
      col=mix(col,vec3(.052,.056,.062)*(.6+.8*lit),ring);
      col+=vec3(.16,.17,.18)*bev*(.15+.85*lit*lit)*.55;
      float k=6.2832/16.,aa=mod(an+k*.5,k)-k*.5;vec2 bq=vec2(aa*(rad+1.65),r-rad-1.65);
      float bo=length(bq);
      col=mix(col,vec3(.085,.09,.096)*(.5+.9*smoothstep(-.6,.6,bq.y-bq.x)),smoothstep(.72,.62,bo));
      col=mix(col,vec3(.012),smoothstep(.34,.28,bo));
      float glass=smoothstep(rad-.2,rad-.6,r);
      col=mix(col,vec3(.006,.008,.011)+vec3(.05,.062,.075)*smoothstep(-.2,1.,(q.y-q.x*.6)/rad)*smoothstep(1.,.2,r/rad)*.55,glass);
    }
    // 环向焊缝
    col+=vec3(.03)*exp(-pow((p.y+6.)*2.2,2.))*.6;
    col*=smoothstep(58.,22.,p.y)*.9+.1;
  }
  o0=vec4(col,1.);o1=vec4(400.);gl_FragDepth=.99999;
}`;

  /* ---------- 机械部件 ---------- */
  SEM.VS_MESH = `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aM;
uniform mat4 uVP;uniform mat4 uModel;out vec3 vP;out vec3 vN;out vec3 vM;out vec3 vL;
void main(){vec4 p=uModel*vec4(aP,1.);vP=p.xyz;vL=aP;vN=mat3(uModel)*aN;vM=aM;gl_Position=uVP*p;}`;
  SEM.FS_MESH = SEM.CAM + S.glsl.split('float sdBox')[0] + ENV + `
in vec3 vP;in vec3 vN;in vec3 vM;in vec3 vL;uniform float uSeSig;uniform float uTime;uniform vec3 uGlow;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  int m=int(vM.x+.5);vec3 n=normalize(vN),v=normalize(uCam-vP);
  if(dot(n,v)<0.)n=-n;
  vec3 f0=vec3(.5);float r=.35;vec3 em=vec3(0.);float ao=1.;
  if(m==0){ // 车削不锈钢：沿周向拉丝
    float g=vn(vec2(vM.y*3.,vM.z*42.))*.6+vn(vec2(vM.y*9.,vM.z*160.))*.4;
    f0=vec3(.50,.505,.51);r=.22+.16*g;n=normalize(n+vec3(0.,(g-.5)*.10,0.));
  }else if(m==1){f0=vec3(.050,.053,.058);r=.46;}               // 黑色阳极氧化
  else if(m==2){ // 铜线圈
    float w=vM.z*3.1,k=abs(fract(w)-.5)*2.;f0=vec3(.86,.44,.26)*(.55+.45*smoothstep(.05,.5,1.-k));r=.34;
    n=normalize(n+vec3(0.,(fract(w)-.5)*1.1*(1.-abs(n.y)),0.));
    float w2=abs(fract(vM.y*2.2)-.5);if(abs(n.y)>.7)f0*=.6+.4*smoothstep(.02,.12,w2);
  }else if(m==3){f0=vec3(.075,.074,.070);r=.6;}                 // 陶瓷绝缘
  else if(m==4){f0=vec3(.95,.70,.34);r=.3;}                    // 镀金触点
  else if(m==5){ // 剖切面：细滚花 + 冷灰
    float h=abs(fract((vL.x+vL.y+vL.z)*.9)-.5);f0=vec3(.20,.21,.225)*(.86+.14*smoothstep(.1,.2,h));r=.62;
  }else if(m==6){ // 闪烁体
    f0=vec3(.04);r=.2;em=vec3(.16,1.,.74)*(.05+uSeSig*2.6);
  }else if(m==7){ // 法拉第笼栅网
    vec2 q=abs(fract(vM.yz*2.4)-.5);if(max(q.x,q.y)<.40)discard;f0=vec3(.62,.62,.6);r=.3;
  }else if(m==8){f0=vec3(.62,.63,.645);r=.30+.1*vn(vL.xz*9.);} // 铝样品座
  else if(m==9){ // 测角仪刻度面
    f0=vec3(.11,.115,.12);r=.5;float a=degrees(atan(vL.x,-vL.y)),rr=length(vL.xy);
    float d1=abs(fract(a/5.+.5)-.5)*5.,d2=abs(fract(a/15.+.5)-.5)*15.,aw=max(fwidth(a),.02);
    float len=d2<2.4?1.15:.62;
    if(rr>vM.z-.25-len&&rr<vM.z-.25&&abs(a)<76.){float l=smoothstep(.22+aw,.22,d2<2.4?d2:d1);em=vec3(.62,.64,.62)*l*.55;}
  }
  ao*=mix(.42,1.,smoothstep(-20.,2.,vP.y));
  float nv=max(dot(n,v),.02);vec3 R=reflect(-v,n);
  vec3 c=env(R,r)*fres(f0,nv,r)+env(n,1.)*f0*.35;
  vec3 h=normalize(v+KEY);c+=fres(f0,max(dot(h,v),0.),r)*ggx(max(dot(n,h),0.),r)*max(dot(n,KEY),0.)*.5;
  c*=ao;
  vec3 L=uGlow-vP;float dl=length(L);c+=f0*vec3(.55,.62,1.)*max(dot(n,L/dl),0.)*1.6/(1.+dl*dl*.10);
  o0=vec4(c+em,1.);o1=vec4(dot(vP-uCam,uCF));
}`;

  /* ---------- 样品：体素场步进 + 解析场精修 ---------- */
  SEM.FS_SAMPLE = SEM.CAM + SEM.VOL + S.glsl + ENV + `
uniform mat3 uW2S;uniform mat3 uS2W;uniform vec3 uC;uniform float uCut;uniform vec3 uCol[3];uniform float uRough[3];
uniform vec3 uLand;uniform vec3 uX;uniform vec3 uUp;uniform vec2 uFov;uniform sampler2D uHeat;uniform float uHeatHalf;uniform float uHeatGain;
uniform sampler2D uImg;uniform vec4 uLv;uniform float uProj;uniform float uChan;uniform vec2 uBeamUV;uniform float uTime;uniform float uGhost;uniform float uSel;uniform float uFrameOn;uniform float uScanOn;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
vec2 box(vec3 o,vec3 d,vec3 a,vec3 b){vec3 i=1./d,t0=(a-o)*i,t1=(b-o)*i,mn=min(t0,t1),mx=max(t0,t1);return vec2(max(max(mn.x,mn.y),mn.z),min(min(mx.x,mx.y),mx.z));}
vec3 heatCol(float x){return mix(mix(vec3(.035,.025,.15),vec3(.17,.13,.62),smoothstep(0.,.5,x)),vec3(.58,.56,.98),smoothstep(.5,1.05,x));}
float ln(float x,float w,float f){return 1.-smoothstep(w*f,(w+1.)*f,abs(fract(x+.5)-.5));} // x 为整数处画线；f 为每像素的 x 增量（不用 fwidth，它在轮廓处会失效）
void main(){
  vec3 rw=rayDir(gl_FragCoord.xy),rd=uW2S*rw,ro=uW2S*uCam+uC;
  const vec3 A=vec3(${-S.block.x}.,${S.block.bottom.toFixed(2)},-${S.block.z}),B=vec3(${S.block.x}.,2.6,${S.block.z});
  vec3 B2=vec3(B.xy,uCut);
  float px=length(fwidth(rw))*.7;
  vec3 add=vec3(0.);
  // 被剖去的前半部分：以等高线全息形式保留
  if(uGhost>.001&&uCut<B.z-.05){
    vec2 g=box(ro,rd,vec3(A.xy,uCut),B);
    if(g.x<g.y){
      float t=max(g.x,0.)+.002;vec3 p=ro+rd*t;bool hit=false;float d=S(p).x;
      if(d>0.)for(int i=0;i<34;i++){d=S(p).x;if(d<.02+.0006*t){hit=true;break;}t+=d;if(t>g.y)break;p=ro+rd*t;}
      if(hit){
        vec3 n=nrm(p);float f=1.-abs(dot(n,rd));
        float yy=p.y/.19,ft=px*t/max(1.-f,.18);float l=ln(yy,.35,ft*length(n.xz)/.19+1e-4)*smoothstep(.06,.3,abs(n.x)+abs(n.z));
        float inF=step(max(abs(p.x)-4.8,abs(p.z)-3.6),0.);float gx=max(ln(p.x,.2,ft),ln(p.z,.2,ft))*.10*smoothstep(.9,.99,n.y);
        add+=vec3(.42,.52,.72)*(l*.34+f*f*f*.24+gx)*uGhost*inF;
      }
    }
  }
  vec2 tb=box(ro,rd,A,B2);
  bool solid=false,face=false;float t=0.;vec3 p=ro;vec3 fn=vec3(0.);
  if(tb.x<tb.y&&tb.y>0.){
    t=max(tb.x,0.)+.0015;p=ro+rd*t;float d=S(p).x;
    if(d<0.){face=true;solid=true;
      vec3 e=vec3(abs(p.x)-B.x,abs(p.y-A.y),p.z-uCut);
      fn=abs(p.z-uCut)<.004?vec3(0.,0.,1.):(abs(abs(p.x)-B.x)<.004?vec3(sign(p.x),0.,0.):(abs(p.y-A.y)<.004?vec3(0.,-1.,0.):vec3(0.,0.,-1.)));
    }else{
      // 远处用体素场快速推进，贴近表面后改用解析场求交，轮廓才干净
      for(int i=0;i<96;i++){
        d=S(p).x;
        if(d<.095){d=sampleMap(p).x;if(d<.0006+.00008*t){solid=true;break;}t+=max(d*.85,.0012+.0001*t);}
        else t+=(d-.045)*.94; // 体素插值在凸棱外侧会高估距离，留出余量
        if(t>tb.y)break;p=ro+rd*t;
      }
    }
  }
  if(!solid){if(dot(add,add)<1e-7)discard;o0=vec4(add,1.);o1=vec4(0.,1.,0.,0.);gl_FragDepth=0.;discard;}
  vec3 mp=sampleMap(p);int m=mp.z<.012?2:(mp.y<.012?1:0);
  vec3 base=uCol[m];float r=uRough[m];vec3 col;
  float ter=face||m!=0?0.:terrain(p.xz).y,eps=max(mix(.006,.055,ter),px*t*.9);
  if(!face){
    vec2 h=vec2(1.,-1.)*eps;
    vec3 n=normalize(h.xyy*sampleMap(p+h.xyy).x+h.yyx*sampleMap(p+h.yyx).x+h.yxy*sampleMap(p+h.yxy).x+h.xxx*sampleMap(p+h.xxx).x);
    float ao=aoAt(p+n*.07);ao=mix(.10,1.,ao*ao);
    vec3 nw=uS2W*n,R=reflect(rw,nw),ks=uW2S*KEY;
    float sh=1.,st=.05;for(int i=0;i<18;i++){float d=S(p+n*.02+ks*st).x;sh=min(sh,9.*d/st);st+=clamp(d,.05,.5);if(sh<.02||st>5.)break;}
    sh=clamp(sh,0.,1.);sh=sh*sh*(3.-2.*sh);
    float gr=vn(p.xz*24.)*.6+vn(p.xy*31.+p.z*17.)*.4;r=clamp(r+.10*(gr-.5),.08,.9);
    float nv=-dot(nw,rw);if(nv<.08){nw=normalize(nw-rw*(.08-nv));n=uW2S*nw;R=reflect(rw,nw);nv=.08;}
    r=mix(r,.72,.9*ter);
    vec3 rs=uW2S*R;float ro_=1.,s2=.06;for(int i=0;i<7;i++){float d=S(p+n*.03+rs*s2).x;ro_=min(ro_,d/(s2*.35));s2+=max(d,.10);}
    ro_=mix(.18,1.,clamp(ro_,0.,1.));
    col=env(R,r)*fres(base,nv,r)*ro_*mix(1.,ao,.5);
    col+=env(nw,1.)*base*.55*ao;
    vec3 hv=normalize(KEY-rw);float nl=max(dot(nw,KEY),0.);
    col+=(fres(base,max(dot(hv,KEY),0.),r)*ggx(max(dot(nw,hv),0.),max(r,.2))*.8*(1.-.75*ter)+base*.5)*nl*sh*1.5;
    // 束斑处发出的辉光照亮周围形貌
    vec3 L=uLand+uUp*.22-p;float dl=length(L);
    col+=(base*.8+.05)*vec3(.62,.70,1.)*max(dot(n,L/dl)*.75+.25,0.)*.085/(.06+dl*dl*1.7)*uScanOn;
    if(uSel>=0.&&float(m)==uSel)col+=base*.25+vec3(.03,.035,.05);
    // 视场框与扫描行
    vec2 uv=vec2(dot(p-uC,uX),-(p.z-uC.z))/uFov;
    if(n.y>-.2&&uFrameOn>0.){
      vec2 q=(abs(uv)-.5)*uFov;float e=max(q.x,q.y),fw=px*t/max(abs(dot(n,rd)),.22);
      float corner=step(.40,abs(uv.x))*step(.38,abs(uv.y));
      col+=vec3(.75,.82,1.)*(1.-smoothstep(.6*fw,1.8*fw,abs(e)))*(.10+.9*corner)*uFrameOn;
      if(max(abs(uv.x),abs(uv.y))<.5){
        if(uProj>0.){vec4 im=texture(uImg,uv+.5);vec2 vv=im.rg/max(im.b,1.);float g=uChan<.5?(vv.r-uLv.x)/(uLv.y-uLv.x):(vv.g-uLv.z)/(uLv.w-uLv.z);
          col=mix(col,vec3(.95,.98,1.)*pow(clamp(g,0.,1.),1.25)*.95+.012,uProj*step(.5,im.b));}
        float dy=(uv.y+.5-uBeamUV.y)*uFov.y;
        float lw=max(fw,.012);
        col+=vec3(.55,.62,1.)*exp(-dy*dy/(lw*lw*1.5))*smoothstep(.0,.002,uBeamUV.x-uv.x-.5+1e-3)*.55*uScanOn;
      }
    }
  }else{
    // 剖面：抛光截面 + 物相边界 + 能量沉积图
    vec3 nw=uS2W*fn;float nv=max(-dot(nw,rw),.02);
    vec3 tint=mix(vec3(dot(base,vec3(.33))),base,1.15);
    col=tint*(.13+.17*smoothstep(-5.,.4,p.y))+env(reflect(rw,nw),.7)*base*.16;
    float gr=vn(p.xy*vec2(5.,60.))*.5+vn(p.xy*vec2(11.,140.))*.5;col*=.86+.28*gr;
    if(m!=0)col*=1.9;
    float ib=min(abs(mp.y),abs(mp.z));if(mp.x<-.01)col+=mix(base,vec3(1.),.35)*(1.-smoothstep(px*t*1.,px*t*2.4,ib))*.30;
    col+=vec3(.72,.80,.95)*(1.-smoothstep(px*t*1.2,px*t*3.2,-mp.x))*.42;
    if(fn.z>.5){
      vec2 q=(p.xy-uLand.xy)/uHeatHalf;
      if(max(abs(q.x),abs(q.y))<1.){
        vec2 hh=textureLod(uHeat,q*.5+.5,0.).rg*uHeatGain;
        float e=smoothstep(1.,.75,max(abs(q.x),abs(q.y)));
        float lv=log2(1.+hh.x*30.)/log2(31.);lv=clamp(lv,0.,1.15)*e;
        float lb=log2(1.+hh.y*60.)/log2(61.);lb=clamp(lb,0.,1.)*e;
        col=mix(col,heatCol(lv),smoothstep(.02,.38,lv)*.80);
        float cc=lv*6.;col+=vec3(.55,.52,1.)*(1.-smoothstep(.7,1.9,abs(fract(cc+.5)-.5)/(fwidth(cc)+1e-4)))*smoothstep(.10,.2,lv)*.20;
        col+=vec3(1.,.50,.10)*lb*lb*.42;
      }
      // 深度标尺：每 1 µm 一条
      float dep=-p.y;float tick=ln(dep,.9,px*t/max(nv,.25))*step(.4,dep);
      col+=vec3(.55,.60,.70)*tick*(abs(p.x)>8.45?.5:.022);
    }
  }
  o0=vec4(col+add,1.);
  float lin=t*dot(rw,uCF);o1=vec4(lin);gl_FragDepth=clamp(zDepth(lin),0.,1.);
}`;

  /* 仅绘制全息前半部（样品未命中处）——与主样品分开以保持深度正确 */
  SEM.FS_GHOST = SEM.FS_SAMPLE.replace(/vec2 tb=box\(ro,rd,A,B2\);[\s\S]*$/, `
  vec2 tb=box(ro,rd,A,B2);
  if(dot(add,add)<1e-7)discard;
  o0=vec4(add,0.);o1=vec4(0.);
}`).replace('layout(location=1)out vec4 o1;', 'vec4 o1;');

  /* ---------- 特效：屏幕空间加粗线段 ---------- */
  const RIB = `
uniform mat4 uVP;uniform vec2 uRes;
vec4 ribbon(vec3 a,vec3 b,float wa,float wb,vec2 c,out float side){
  vec4 A=uVP*vec4(a,1.),B=uVP*vec4(b,1.);
  if(A.w<.1||B.w<.1){side=0.;return vec4(9.,9.,9.,1.);}
  vec2 d=(B.xy/B.w-A.xy/A.w)*uRes;float l=length(d);d=l>1e-3?d/l:vec2(1.,0.);
  vec4 P=mix(A,B,c.x);float w=mix(wa,wb,c.x)+1.;
  vec2 off=(vec2(-d.y,d.x)*(c.y*2.-1.)*w+d*(c.x*2.-1.)*.5)/uRes*2.;
  side=(c.y*2.-1.)*w;return vec4(P.xy+off*P.w,P.zw);
}
vec2 corner(int i){return vec2(i==1||i==2||i==4?1.:0.,i==2||i==4||i==5?1.:0.);}
`;
  const OCC = `uniform sampler2D uDepth;uniform float uXray;
float occl(float w){float d=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;return mix(uXray,1.,smoothstep(.10,-.05,w-d));}
`;

  SEM.VS_TRAJ = RIB + `
uniform sampler2D uT0,uT1;uniform int uNS;uniform mat3 uS2W;uniform vec3 uC;uniform float uTime,uPx,uScale,uShow;out vec4 vC;out float vS;out float vW;out float vHw;
void main(){
  int s=gl_InstanceID%(uNS-1),j=gl_InstanceID/(uNS-1);
  vec4 a=texelFetch(uT0,ivec2(s,j),0),b=texelFetch(uT0,ivec2(s+1,j),0),fa=texelFetch(uT1,ivec2(s,j),0),fb=texelFetch(uT1,ivec2(s+1,j),0),z=texelFetch(uT1,ivec2(uNS-1,j),0);
  if(fb.z>0.){gl_Position=vec4(9.);return;}
  bool esc=z.x==2.,vac=fb.x==2.;
  float hj=fract(sin(float(j)*78.233)*43758.5453);
  float span=uScale*3.4+(esc?15.:0.);float head=fract(uTime*.42+hj)*span*1.25;
  float mid=mix(fa.y,fb.y,.5),dh=head-mid,wid=vac?1.6:uScale*.22;
  float pulse=dh>0.?exp(-dh/wid):0.;
  float e=clamp(a.w,0.,1.);
  vec3 absb=mix(vec3(.20,.16,.75),vec3(.72,.74,1.35),e);
  vec3 bse=vec3(1.25,.60,.13);
  vec3 c=esc?bse:absb;float al=esc?(vac?.075:.26):.045+.10*e;
  if(vac&&z.w<=0.)al*=.35;
  if(!vac)al*=mix(.22,1.,smoothstep(0.,uScale*.55,fa.y)); // 入口处径迹密集，压低以免过曝
  float detected=z.w>0.?1.:.55;
  al*=esc?detected:1.;
  c*=al*(1.+pulse*(vac?9.:6.));
  float hw=(vac?.55:(esc?.85:.6))*uPx;vHw=hw;
  vec3 A=uS2W*(a.xyz-uC),B=uS2W*(b.xyz-uC);
  gl_Position=ribbon(A,B,hw,hw,corner(gl_VertexID),vS);vW=gl_Position.w;vC=vec4(c*uShow,vac?1.:0.);
}`;
  SEM.FS_LINE = OCC + `in vec4 vC;in float vS;in float vW;in float vHw;out vec4 o;
void main(){float a=1.-smoothstep(vHw-.5,vHw+.9,abs(vS));o=vec4(vC.rgb*a*occl(vW),0.);}`;

  /* SE 弧线：从出射点弯向 E–T 收集极 */
  SEM.VS_ARC = RIB + `
uniform sampler2D uS0,uS1,uS2;uniform int uNT,uSeg;uniform mat3 uS2W;uniform vec3 uC,uEtdP,uEtdA;uniform float uTime,uPx,uGain;out vec4 vC;out float vS;out float vW;out float vHw;
float h(float n){return fract(sin(n)*43758.5453);}
void main(){
  int id=gl_InstanceID/uSeg,sg=gl_InstanceID%uSeg;int j=id%uNT;bool ex=id>=uNT;
  vec4 a=ex?texelFetch(uS1,ivec2(j,0),0):texelFetch(uS0,ivec2(j,0),0);vec4 dr=texelFetch(uS2,ivec2(j,0),0);
  float cyc=uTime*.5+h(float(id)*1.37);float k=floor(cyc),ph=fract(cyc);
  float s1=float(id)*3.1+k*17.;
  if((ex&&dot(dr.xyz,dr.xyz)<.1)||h(s1)>a.w*uGain){gl_Position=vec4(9.);return;}
  vec3 P0=uS2W*(a.xyz-uC);
  float an=h(s1+1.)*6.2832,cz=sqrt(h(s1+2.));vec3 d0=normalize(vec3(cos(an)*(1.-cz)+.25,cz+.25,sin(an)*(1.-cz)));
  vec3 up=normalize(cross(uEtdA,vec3(0.,1.,0.))),vv=cross(up,uEtdA);float ra=h(s1+3.)*6.2832,rr=sqrt(h(s1+4.))*1.5;
  vec3 P3=uEtdP+up*cos(ra)*rr+vv*sin(ra)*rr;
  vec3 P1=P0+d0*(2.2+3.2*h(s1+5.)),P2=uEtdP-uEtdA*(5.+2.*h(s1+6.))+(up*cos(ra)+vv*sin(ra))*rr*1.3;
  float t0=pow(float(sg)/float(uSeg),1.35),t1=pow(float(sg+1)/float(uSeg),1.35);
  vec3 q[2];for(int i=0;i<2;i++){float t=i==0?t0:t1,u=1.-t;q[i]=u*u*u*P0+3.*u*u*t*P1+3.*u*t*t*P2+t*t*t*P3;}
  float head=ph*1.35,dd=head-t0;float p=dd>0.?exp(-dd*7.):0.;
  float env=smoothstep(1.35,1.,head)*.045+p*.85;
  float hw=(.4+p*.55)*uPx;vHw=hw;
  gl_Position=ribbon(q[0],q[1],hw,hw,corner(gl_VertexID),vS);vW=gl_Position.w;vC=vec4(vec3(.14,1.,.72)*env,1.);
}`;

  /* 出射点与探测器命中点 */
  SEM.VS_PTS = `
uniform sampler2D uS0,uS1,uS2,uT0,uT1;uniform int uNT,uNS;uniform mat3 uS2W;uniform vec3 uC;uniform mat4 uVP;uniform float uTime,uPx,uGain,uScale;out vec3 vC;out float vW;
void main(){
  int kind=gl_VertexID/uNT,j=gl_VertexID%uNT;vec4 a;vec3 c;float sz=3.;
  if(kind==0){a=texelFetch(uS0,ivec2(j,0),0);c=vec3(.10,1.,.70)*min(a.w*uGain*.35,1.2);sz=3.4;}
  else if(kind==1){a=texelFetch(uS1,ivec2(j,0),0);vec4 d=texelFetch(uS2,ivec2(j,0),0);float e=step(.1,dot(d.xyz,d.xyz));c=(vec3(1.2,.55,.10)*.8+vec3(.1,1.,.7)*min(a.w*uGain*.2,.8))*e;sz=3.8;}
  else{
    a=texelFetch(uT0,ivec2(uNS-1,j),0);vec4 z=texelFetch(uT1,ivec2(uNS-1,j),0);
    float hj=fract(sin(float(j)*78.233)*43758.5453),span=uScale*3.4+15.,head=fract(uTime*.42+hj)*span*1.25,dh=head-z.y;
    c=vec3(1.3,.62,.13)*(z.w>0.?.10+3.2*(dh>0.?exp(-dh*.45):0.):0.);sz=5.;
  }
  vec4 p=uVP*vec4(uS2W*(a.xyz-uC),1.);gl_Position=p;gl_PointSize=sz*uPx;vC=c;vW=p.w;
}`;
  SEM.FS_PTS = OCC + `in vec3 vC;in float vW;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.||dot(vC,vC)<1e-5)discard;o=vec4(vC*exp(-r*2.6)*occl(vW-.06),0.);}`;

  /* CPU 提供的线段批次：光束、扫描扇面边、倾角弧、标尺 */
  SEM.VS_SEG = RIB + `
layout(location=0)in vec3 iA;layout(location=1)in vec3 iB;layout(location=2)in vec2 iW;layout(location=3)in vec4 iC;layout(location=4)in float iF;
uniform float uPx;out vec4 vC;out float vS;out float vW;out float vHw;out float vT;out float vF;
void main(){vec2 c=corner(gl_VertexID);gl_Position=ribbon(iA,iB,iW.x*uPx,iW.y*uPx,c,vS);vHw=mix(iW.x,iW.y,c.x)*uPx;vW=gl_Position.w;vC=iC;vT=c.x*distance(iA,iB);vF=iF;}`;
  SEM.FS_SEG = OCC + `in vec4 vC;in float vS;in float vW;in float vHw;in float vT;in float vF;uniform float uTime,uDash;out vec4 o;
void main(){
  float a=vF>1.5?exp(-3.2*vS*vS/(vHw*vHw+1.)):1.-smoothstep(vHw-.5,vHw+.9,abs(vS));
  if(vF>1.5){float s=sin(vT*2.6-uTime*42.)*.5+.5;a*=.86+.28*s*s;}
  if(vF>.5&&vF<1.5)a*=step(.42,fract(vT*uDash));
  o=vec4(vC.rgb*vC.a*a*occl(vW),0.);
}`;

  /* 扫描扇面 */
  SEM.VS_FAN = `uniform mat4 uVP;uniform vec3 uP,uA,uB;out vec2 vU;out float vW;
void main(){vec3 p=gl_VertexID==0?uP:(gl_VertexID==1?uA:uB);vU=vec2(gl_VertexID==2?1.:(gl_VertexID==0?.5:0.),gl_VertexID==0?0.:1.);gl_Position=uVP*vec4(p,1.);vW=gl_Position.w;}`;
  SEM.FS_FAN = OCC + `in vec2 vU;in float vW;uniform vec3 uCol;uniform float uTrail;out vec4 o;
void main(){float x=(vU.x-.5)/max(vU.y,.001)+.5;float a=mix(1.,pow(clamp(x,0.,1.),2.2),uTrail);o=vec4(uCol*a*(.25+.75*vU.y)*occl(vW),0.);}`;

  /* 半透明环形 BSE 探测器 */
  SEM.FS_DET = SEM.CAM + ENV + OCC + `in vec3 vP;in vec3 vN;in vec3 vM;in vec3 vL;uniform float uBseSig;out vec4 o;
void main(){
  float w=dot(vP-uCam,uCF);vec3 v=normalize(uCam-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;
  float r=length(vP.xz),an=atan(vP.z,vP.x);
  float nv=abs(dot(n,v));vec3 R=reflect(-v,n);
  float gap=min(abs(vP.x),abs(vP.z));
  float ring=exp(-pow((r-${SEM.DET_R[0].toFixed(1)}-.18)*7.,2.))+exp(-pow((r-${SEM.DET_R[1].toFixed(1)}+.18)*7.,2.));
  vec3 si=env(R,.12)*mix(vec3(.10,.13,.22),vec3(.5),pow(1.-nv,4.));
  vec3 c=si+vec3(.95,.70,.34)*env(R,.3)*min(ring,1.);
  float a=.34+.4*min(ring,1.)+.3*pow(1.-nv,3.);
  float act=smoothstep(.10,.16,gap);a*=mix(.35,1.,act);
  c+=vec3(1.25,.60,.12)*act*(.012+uBseSig*.55)*(1.+1.2*pow(1.-nv,2.));
  if(abs(n.y)<.5){c+=vec3(1.25,.6,.12)*(.05+uBseSig*1.4);a=.85;}
  float oc=occl(w);a*=oc;c*=oc;o=vec4(c*max(a,.0),a);
}`;

  /* ---------- 后期 ---------- */
  SEM.FS_DOWN = `uniform sampler2D uSrc;uniform vec2 uPxl;uniform float uFirst;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy*2.*uPxl;vec3 c=vec3(0.);
  for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;vec3 s=textureLod(uSrc,u+d*uPxl*1.,0.).rgb;if(uFirst>.5)s=min(s,vec3(14.))*smoothstep(.55,1.6,max(s.r,max(s.g,s.b)));c+=s;}
  o=vec4(c*.25,1.);}`;
  SEM.FS_UP = `uniform sampler2D uSrc;uniform vec2 uPxl;uniform float uK;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy*.5*uPxl;vec3 c=vec3(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=w*textureLod(uSrc,u+vec2(x,y)*uPxl,0.).rgb;}
  o=vec4(c/16.*uK,1.);}`;
  SEM.FS_TONE = `uniform sampler2D uSrc,uBloom;uniform vec2 uRes;uniform float uTime,uExp;out vec4 o;
vec3 aces(vec3 x){x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;vec3 a=x*(x+.0245786)-.000090537,b=x*(.983729*x+.4329510)+.238081;x=a/b;
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 c=texelFetch(uSrc,ivec2(gl_FragCoord.xy),0).rgb+textureLod(uBloom,u,0.).rgb*.55;
  vec2 q=u-.5;c*=1.-dot(q,q)*.75;
  c=pow(aces(c*uExp),vec3(1./2.2));
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(.06711056,.00583715))))-.5;c+=n*.012;
  o=vec4(c,dot(c,vec3(.299,.587,.114)));}`;
  SEM.FS_FXAA = `uniform sampler2D uSrc;uniform vec2 uOrg,uSize,uPxl;out vec4 o;
void main(){vec2 u=(gl_FragCoord.xy-uOrg)/uSize;vec4 m=textureLod(uSrc,u,0.);
  float a=textureLod(uSrc,u+vec2(-1.,-1.)*uPxl,0.).a,b=textureLod(uSrc,u+vec2(1.,-1.)*uPxl,0.).a,c=textureLod(uSrc,u+vec2(-1.,1.)*uPxl,0.).a,d=textureLod(uSrc,u+uPxl,0.).a;
  float mn=min(m.a,min(min(a,b),min(c,d))),mx=max(m.a,max(max(a,b),max(c,d)));
  if(mx-mn<max(.03,mx*.10)){o=vec4(m.rgb,1.);return;}
  vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float rd=max((a+b+c+d)*.03125,.0078);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-8.,8.)*uPxl;
  vec3 A=.5*(textureLod(uSrc,u+dir*(1./3.-.5),0.).rgb+textureLod(uSrc,u+dir*(2./3.-.5),0.).rgb);
  vec3 B=A*.5+.25*(textureLod(uSrc,u-dir*.5,0.).rgb+textureLod(uSrc,u+dir*.5,0.).rgb);
  float l=dot(B,vec3(.299,.587,.114));o=vec4(l<mn||l>mx?A:B,1.);}`;

  /* ---------- 图像监视器 ---------- */
  SEM.FS_MON = `uniform sampler2D uImg;uniform vec2 uOrg,uSize;uniform vec4 uLv;uniform int uMode;uniform float uSplit;uniform vec4 uHead;uniform float uSpot;uniform float uTime;uniform vec2 uDims;out vec4 o;
void main(){
  vec2 u=(gl_FragCoord.xy-uOrg)/uSize;vec4 t=texture(uImg,u);vec2 v=t.rg/max(t.b,.5);
  float se=(v.r-uLv.x)/(uLv.y-uLv.x),bs=(v.g-uLv.z)/(uLv.w-uLv.z);
  bool L=uMode==0||(uMode==2&&u.x<uSplit);
  float g=pow(clamp(L?se:bs,0.,1.),.82);
  vec3 c=vec3(.022,.024,.026)+g*vec3(.955,.965,.95);
  c=mix(vec3(.030,.034,.037),c,smoothstep(.2,1.,t.b));
  vec3 ac=L?vec3(.25,.95,.75):vec3(1.,.66,.24);
  float py=u.y*uDims.y,row=uDims.y-uHead.y;
  if(uSpot<.5){
    float dy=(row-py)/uDims.y;               // 扫描头刚写过的行带余辉
    float hw=uHead.w*.5+.6;
    float on=smoothstep(hw+.8,hw,abs(py-row+uHead.w*.5));
    float past=step(u.x,uHead.x);
    c+=ac*on*past*.18;c+=ac*exp(-abs(u.x-uHead.x)*90.)*on*1.2;
    c+=vec3(1.)*exp(-max(-dy+uHead.w/uDims.y*.5,0.)*60.)*step(dy,uHead.w/uDims.y*.5)*0.;
  }else{
    vec2 q=abs((u-uHead.xy)*uSize);float d=length(q);
    c=mix(c,ac,.9*(smoothstep(1.4,.6,min(q.x,q.y))*step(5.,max(q.x,q.y))*step(max(q.x,q.y),13.)));
    c+=ac*exp(-d*d*.12)*(.6+.4*sin(uTime*7.));
  }
  if(uMode==2)c=mix(c,vec3(.93,.95,.94),smoothstep(1.3,.5,abs(u.x-uSplit)*uSize.x));
  o=vec4(c,1.);
}`;
})();
