/* 光学台的着色器：金属、镀金镜、烤漆、样品、玻璃、红外光束与阴影。影棚环境、相机与后期沿用 SEM 的公共部分。 */
(function () {
  const SEM = window.SEM, F = window.FTIR, NOISE = SEM.sample.glsl.split('float sdBox')[0];
  const SH = `uniform sampler2D uShadow;uniform mat4 uSM;
float shade(vec3 p,vec3 n){
  vec4 q=uSM*vec4(p+n*.10,1.);vec3 c=q.xyz*.5+.5;if(c.x<0.||c.y<0.||c.x>1.||c.y>1.)return 1.;
  float s=0.;vec2 px=1./vec2(textureSize(uShadow,0));float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.),t=float(i)*2.39996;vec2 o=R*vec2(cos(t),sin(t))*r*3.6;s+=step(c.z-.0012,textureLod(uShadow,c.xy+o*px,0.).r);}
  return s/12.;
}`;
  const S = (F.shaders = {});
  S.VS_DEPTH = `layout(location=0)in vec3 aP;uniform mat4 uVP;uniform mat4 uModel;void main(){gl_Position=uVP*uModel*vec4(aP,1.);}`;
  S.FS_DEPTH = `out vec4 o;void main(){o=vec4(gl_FragCoord.z);}`;

  S.FS_BG = SEM.CAM + NOISE + `layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  vec3 rd=rayDir(gl_FragCoord.xy);float f=(-.6-uCam.y)/rd.y;vec3 c=mix(vec3(.013,.015,.018),vec3(.040,.045,.052),smoothstep(-.35,.6,rd.y));
  if(f>0.){vec3 q=uCam+rd*f;float r=length(q.xz*vec2(.8,1.));vec3 t=vec3(.050,.054,.058)*(.86+.14*vn(q.xz*vec2(.7,9.)));t*=smoothstep(34.,24.,abs(q.x))*0.+1.;
    vec2 e=max(abs(q.xz)-vec2(33.,23.),0.);t*=1.-.72*exp(-length(e)*.32);c=mix(t,c,smoothstep(50.,150.,r));}
  o0=vec4(c,1.);o1=vec4(400.);gl_FragDepth=.99999;}`;

  /* 0 铣削铝 1 黑色阳极氧化 2 镀金镜面 3 烤漆 4 黄铜 5 抛光钢 6 电路板 7 灼热体 8 橡胶 9 底板 10 样品 11 白瓷 12 标牌红 13 刻度圈 14 白粉末 15 塑料 */
  S.FS_MESH = SEM.CAM + NOISE + SEM.ENV + SH + `
in vec3 vP;in vec3 vN;in vec3 vM;in vec3 vL;uniform float uTime,uHeat;uniform vec4 uSamp;uniform vec3 uGlow;uniform float uHot;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  int m=int(vM.x+.5);vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;
  vec3 f0=vec3(.5),alb=vec3(0.),em=vec3(0.);float r=.35;
  if(m==0){float g=vn(vP.xz*vec2(3.,40.)+vP.y*17.);f0=vec3(.56,.565,.575)*(.92+.12*g);r=.30+.10*g;}
  else if(m==1){f0=vec3(.052,.055,.061);alb=vec3(.020,.021,.023);r=.44+.06*vn(vP.xy*30.+vP.z*20.);}
  else if(m==2){f0=vec3(1.,.77,.38);r=.045;}
  else if(m==3){f0=vec3(.045);alb=vec3(.42,.44,.43);r=.42+.05*vn(vP.xz*14.);}
  else if(m==4){f0=vec3(.88,.66,.34);r=.28;}
  else if(m==5){float g=vn(vec2(atan(vL.z,vL.x)*30.,vL.y*50.));f0=vec3(.62,.62,.61);r=.13+.05*g;}
  else if(m==6){vec2 q=vP.xz*2.2;float t=step(.46,abs(fract(q.x)-.5))*step(.3,vn(floor(q.yy)*7.));f0=vec3(.04);alb=mix(vec3(.012,.07,.045),vec3(.05,.17,.10),max(t,step(.47,abs(fract(q.y*.7)-.5))*.7));r=.35;}
  else if(m==7){em=vec3(1.9,.62,.14)*uHeat*(.75+.4*vn(vP.xy*9.+uTime*.6));f0=vec3(.05);}
  else if(m==8){f0=vec3(.03);alb=vec3(.018);r=.7;}
  else if(m==9){vec2 h=abs(fract(vP.xz/2.5)-.5)*2.5;float d=length(h-1.25);f0=vec3(.11,.114,.12);r=.46;alb=vec3(.060,.064,.070)*(.88+.2*vn(vP.xz*6.));if(n.y>.9){float k=smoothstep(.22,.19,d);f0=mix(f0,vec3(.01),k);alb*=1.-.9*k;f0+=vec3(.2)*smoothstep(.05,0.,abs(d-.25));}}
  else if(m==10){alb=uSamp.rgb;f0=vec3(.05);r=uSamp.a;}
  else if(m==11){f0=vec3(.05);alb=vec3(.62,.61,.58);r=.4;}
  else if(m==12){f0=vec3(.045);alb=vec3(.5,.05,.035);r=.4;}
  else if(m==13){float a=atan(vL.z,vL.x)*57.2958,k=step(.40,abs(fract(a/12.)-.5));f0=vec3(.05);alb=mix(vec3(.02),vec3(.7),k*step(.3,abs(n.y)*.0+1.));r=.4;}
  else if(m==14){f0=vec3(.02);float g=vn(vL.xz*22.)*.6+vn(vL.xz*51.)*.4;alb=mix(vec3(.80,.80,.78),uSamp.rgb,uSamp.a>1.5?.75:.35)*(.72+.4*g);r=.95;n=normalize(n+vec3(g-.5,0.,vn(vL.zx*24.)-.5)*.6);}
  else if(m==15){f0=vec3(.045);alb=vec3(.10,.11,.12);r=.3;}
  else if(m==16){f0=uSamp.rgb;r=.06;}
  float nv=max(dot(n,v),.03),sh=shade(vP,n);vec3 R=reflect(-v,n);
  float occ=mix(.30,1.,smoothstep(-.5,9.,vP.y+n.y*3.));
  vec3 c=env(R,r)*fres(f0,nv,r)*mix(occ,1.,.35)*mix(.45,1.,sh);
  c+=env(n,1.)*(f0*.35+alb*1.05)*occ;
  c+=(alb*.55+f0*.30)*(.10+.16*max(dot(n,v),0.));
  vec3 h=normalize(v+KEY);float nl=max(dot(n,KEY),0.)*sh;
  c+=(fres(f0,max(dot(h,v),0.),r)*min(ggx(max(dot(n,h),0.),max(r,.12)),6.)*.42+alb*1.35)*nl;
  vec3 L=uGlow-vP;float dl=length(L);c+=(alb+f0*.5)*vec3(1.,.42,.12)*uHot*(max(dot(n,L/dl),0.)*.8+.2)*5./(1.+dl*dl*.35);
  o0=vec4(c+em,1.);o1=vec4(dot(vP-uCam,uCF));
}`;

  const OCC = `uniform sampler2D uDepth;uniform float uXray;float occl(float w){float d=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;return mix(uXray,1.,smoothstep(.12,-.04,w-d));}`;
  /* 透明件：颜色与不透明度由顶点数据给出（vM.x 为种类） */
  S.FS_GLASS = SEM.CAM + NOISE + SEM.ENV + OCC + `in vec3 vP;in vec3 vN;in vec3 vM;in vec3 vL;uniform vec4 uTint;uniform float uTime;out vec4 o;
void main(){
  int m=int(vM.x+.5);vec3 v=normalize(uCam-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;float nv=abs(dot(n,v)),w=dot(vP-uCam,uCF),fr=.04+.96*pow(1.-nv,5.);
  vec3 tint=vec3(.62,.72,.78);float a=.10,r=.04;vec3 em=vec3(0.);
  if(m==1){tint=vec3(.72,.60,.92);a=.26;fr=max(fr,.20);}         // 分束器镀层
  else if(m==2){tint=uTint.rgb;a=uTint.a;r=.10;}                   // 样品
  else if(m==3){tint=vec3(.92,.80,.42);a=.55;fr=max(fr,.16);}      // ZnSe
  else if(m==4){tint=vec3(.33,.35,.38);a=.93;fr=max(fr,.36);r=.05;}// Ge、Si
  else if(m==5){tint=vec3(.86,.90,.94);a=.22;fr=max(fr,.17);}      // 金刚石
  else if(m==6){tint=vec3(.70,.78,.80);a=.06;}                     // 气体池玻璃
  vec3 c=env(reflect(-v,n),r)*fr*1.25+tint*(env(n,1.)*.9+vec3(.05))*a;
  if(m==6||m==0||m==5)c+=tint*pow(1.-nv,2.2)*.09;
  a=clamp(a+fr*.6,0.,1.);float k=occl(w);o=vec4(c*k,a*k);
}`;

  const RIB = `uniform mat4 uVP;uniform vec2 uRes;vec2 corner(int i){return vec2(i==1||i==2||i==4?1.:0.,i==2||i==4||i==5?1.:0.);}`;
  /* 红外光束：以屏幕空间梯形近似锥形光束，剖面为充满介质的圆柱投影 */
  S.VS_BEAM = RIB + `layout(location=0)in vec3 iA;layout(location=1)in vec3 iB;layout(location=2)in vec2 iW;layout(location=3)in vec4 iC;layout(location=4)in float iF;
out vec4 vC;out float vS;out float vW;out float vT;out float vF;out float vHw;
void main(){vec2 c=corner(gl_VertexID);vec4 A=uVP*vec4(iA,1.),B=uVP*vec4(iB,1.);if(A.w<.1||B.w<.1){gl_Position=vec4(9.);return;}
  vec2 d=(B.xy/B.w-A.xy/A.w)*uRes;float l=length(d);d=l>1e-3?d/l:vec2(1.,0.);vec4 P=mix(A,B,c.x);float w=mix(iW.x,iW.y,c.x)+1.;
  vec2 off=vec2(-d.y,d.x)*(c.y*2.-1.)*w/uRes*2.;gl_Position=vec4(P.xy+off*P.w,P.zw);vS=(c.y*2.-1.)*w;vHw=w-1.;vW=P.w;vC=iC;vT=c.x*distance(iA,iB);vF=iF;}`;
  S.FS_BEAM = NOISE + OCC + `in vec4 vC;in float vS;in float vW;in float vT;in float vF;in float vHw;uniform float uTime;out vec4 o;
void main(){float u=abs(vS)/max(vHw,.6),a;
  if(vF<.5){a=sqrt(max(1.-u*u,0.));a=mix(a,exp(-3.*u*u),.55);a*=.84+.16*vn(vec2(vT*1.3-uTime*.7,vS/max(vHw,1.)*1.6+vT*.21));}
  else a=1.-smoothstep(vHw-.5,vHw+.9,abs(vS));
  if(vF>1.5)a*=step(.45,fract(vT*1.4));
  float w=vW-(vF<.5?.35:.05);o=vec4(vC.rgb*vC.a*a*occl(w),0.);}`;

  /* 环境遮蔽：由线性深度估计，使零件“落”在底板上 */
  S.FS_AO = SEM.CAM + `uniform sampler2D uDepth;uniform vec2 uPxl;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy*uPxl;float d=textureLod(uDepth,u,0.).r;if(d>300.){o=vec4(1.);return;}
  float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,R=1.7/(d*uTan.y*2.),s=0.;
  for(int i=0;i<14;i++){float r=(float(i)+.6)/14.,t=a+float(i)*2.39996;vec2 q=vec2(cos(t)*uTan.y/uTan.x,sin(t))*r*R;float e=d-textureLod(uDepth,u+q,0.).r,f=d-textureLod(uDepth,u-q,0.).r;s+=smoothstep(.05,.9,e+f)*smoothstep(4.5,1.5,max(e,f));}
  o=vec4(1.-s/14.*.95);}`;
  S.FS_TONE = SEM.FS_TONE.replace('uniform sampler2D uSrc,uBloom;', 'uniform sampler2D uSrc,uBloom,uAO;').replace('vec3 c=texelFetch(uSrc,ivec2(gl_FragCoord.xy),0).rgb+', 'vec2 ap=1./vec2(textureSize(uAO,0));float ao=0.;for(int i=0;i<9;i++)ao+=textureLod(uAO,u+vec2(i%3-1,i/3-1)*ap*1.2,0.).r;ao/=9.;vec3 hd=texelFetch(uSrc,ivec2(gl_FragCoord.xy),0).rgb;vec3 c=hd*mix(ao,1.,smoothstep(.5,2.,max(hd.r,hd.g)))+');
})();
