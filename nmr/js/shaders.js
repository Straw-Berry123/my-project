/* 三维场景的着色器：磁体、探头等零件，原子球，半透明表面。影棚环境、相机、线段与后期沿用 shared/js/shaders-render.js。 */
(function () {
  const SEM = window.SEM, N = window.NMR, NOISE = SEM.sample.glsl.split('float sdBox')[0], S = (N.shaders = {});
  const SH = `uniform sampler2D uShadow;uniform mat4 uSM;
float shade(vec3 p,vec3 n){
  vec4 q=uSM*vec4(p+n*.10,1.);vec3 c=q.xyz*.5+.5;if(c.x<0.||c.y<0.||c.x>1.||c.y>1.)return 1.;
  float s=0.;vec2 px=1./vec2(textureSize(uShadow,0));float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.),t=float(i)*2.39996;vec2 o=R*vec2(cos(t),sin(t))*r*3.4;s+=step(c.z-.0014,textureLod(uShadow,c.xy+o*px,0.).r);}
  return s/12.;
}`;
  S.VS_DEPTH = `layout(location=0)in vec3 aP;uniform mat4 uVP;uniform mat4 uModel;void main(){gl_Position=uVP*uModel*vec4(aP,1.);}`;
  S.FS_DEPTH = `out vec4 o;void main(){o=vec4(gl_FragCoord.z);}`;

  S.FS_BG = SEM.CAM + NOISE + `layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){vec3 d=rayDir(gl_FragCoord.xy);vec2 u=gl_FragCoord.xy/uRes-.5;
  vec3 c=mix(vec3(.012,.014,.017),vec3(.036,.040,.047),smoothstep(-.35,.5,d.y+u.y*.35));
  c+=vec3(.036,.036,.040)*exp(-dot(u*vec2(1.5,1.1),u*vec2(1.5,1.1))*3.5);c*=.93+.07*vn(gl_FragCoord.xy*.35);
  o0=vec4(c,1.);o1=vec4(600.);gl_FragDepth=.99999;}`;

  /* 0 铣削铝 1 黑色阳极氧化 2 线圈绕组 3 浅灰烤漆 4 铜 5 抛光钢 6 深灰墙面 7 液氦 8 橡胶 9 地面 10 液氮 11 白瓷 12 警示黄 13 剖面 15 塑料 16 白色烤漆 17 指示灯 */
  S.FS_MESH = SEM.CAM + NOISE + SEM.ENV + SH + `
in vec3 vP;in vec3 vN;in vec3 vM;in vec3 vL;uniform float uOn;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  int m=int(vM.x+.5);vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;
  vec3 f0=vec3(.5),alb=vec3(0.),em=vec3(0.);float r=.35;
  if(m==0){float g=vn(vL.xy*vec2(3.,40.)+vL.z*17.);f0=vec3(.56,.565,.575)*(.92+.12*g);r=.30+.10*g;}
  else if(m==1){f0=vec3(.052,.055,.061);alb=vec3(.020,.021,.023);r=.44+.06*vn(vL.xy*30.+vL.z*20.);}
  else if(m==2){float q=abs(fract(vL.y*5.)-.5);f0=vec3(.86,.55,.34)*mix(.35,1.,smoothstep(.06,.2,q))*(.9+.2*vn(vec2(vL.y*5.,vL.x*3.)));r=.34;}
  else if(m==3){f0=vec3(.045);alb=vec3(.40,.42,.41);r=.42+.05*vn(vL.xy*14.);}
  else if(m==4){f0=vec3(.93,.60,.42);r=.24;}
  else if(m==5){float g=vn(vec2(atan(vL.z,vL.x)*30.,vL.y*50.));f0=vec3(.62,.62,.61);r=.14+.05*g;}
  else if(m==6){f0=vec3(.04);alb=vec3(.115,.125,.135)*(.92+.16*vn(vL.xy*3.));r=.48;}
  else if(m==7){f0=vec3(.05);alb=vec3(.20,.17,.42);em=vec3(.10,.07,.30);r=.18;}
  else if(m==8){f0=vec3(.03);alb=vec3(.018);r=.7;}
  else if(m==9){vec2 h=abs(fract(vP.xz/7.)-.5)*7.;float k=smoothstep(.09,.04,3.5-max(h.x,h.y));f0=vec3(.045);r=.34+.1*vn(vP.xz*2.);alb=vec3(.115,.122,.13)*(.9+.16*vn(vP.xz*5.))*(1.-.6*k);}
  else if(m==10){f0=vec3(.05);alb=vec3(.07,.24,.42);em=vec3(.01,.09,.20);r=.18;}
  else if(m==11){f0=vec3(.05);alb=vec3(.62,.61,.58);r=.4;}
  else if(m==12){float k=step(.5,fract((vL.x+vL.y)*1.1));f0=vec3(.045);alb=mix(vec3(.62,.44,.03),vec3(.02),k*step(.5,vM.y));r=.4;}
  else if(m==13){f0=vec3(.50,.51,.53);alb=vec3(.10);r=.5;}
  else if(m==15){f0=vec3(.045);alb=vec3(.10,.11,.12);r=.3;}
  else if(m==16){f0=vec3(.05);alb=vec3(.60,.62,.63);r=.26;}
  else if(m==17){f0=vec3(.04);alb=vec3(.02);r=.3;em=vec3(.10,.95,1.0)*uOn;}
  float nv=max(dot(n,v),.03),sh=shade(vP,n);vec3 R=reflect(-v,n);
  float occ=mix(.5,1.,smoothstep(-16.,4.,vP.y+n.y*4.))*mix(.55,1.,smoothstep(-19.,-4.,vP.z));
  vec3 c=env(R,r)*fres(f0,nv,r)*mix(occ,1.,.35)*mix(.45,1.,sh);
  c+=env(n,1.)*(f0*.35+alb*1.05)*occ;c+=(alb*.75+f0*.34)*(.14+.20*max(dot(n,v),0.))*mix(.5,1.,occ);
  vec3 h=normalize(v+KEY);float nl=max(dot(n,KEY),0.)*sh;
  c+=(fres(f0,max(dot(h,v),0.),r)*min(ggx(max(dot(n,h),0.),max(r,.12)),6.)*.42+alb*1.35)*nl;
  o0=vec4(c+em,1.);o1=vec4(dot(vP-uCam,uCF));
}`;

  const OCC = `uniform sampler2D uDepth;uniform float uXray;float occl(float w){float d=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;return mix(uXray,1.,smoothstep(.10,-.05,w-d));}\n`;
  /* 带颜色的三角形：玻璃管、液柱与示意面 */
  S.VS_TRI = `layout(location=0)in vec3 aP;layout(location=1)in vec4 aC;uniform mat4 uVP;out vec4 vC;out float vW;void main(){vC=aC;gl_Position=uVP*vec4(aP,1.);vW=gl_Position.w;}`;
  S.FS_TRI = OCC + `in vec4 vC;in float vW;uniform float uOver;out vec4 o;void main(){float k=occl(vW)*vC.a;o=vec4(vC.rgb*k,uOver*k);}`;

  /* 球面替身：原子、化学键与矢量端点。iC.a 为自发光强度；uFog 为 [起点, 终点] 深度 */
  S.VS_BALL = `layout(location=0)in vec4 iP;layout(location=1)in vec4 iC;uniform mat4 uVP;uniform vec3 uCam,uCR,uCU,uCF;out vec2 vQ;flat out vec4 vC;flat out vec3 vO;flat out float vR;
void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.);vQ=c;vC=iC;vO=iP.xyz;vR=iP.w;gl_Position=uVP*vec4(iP.xyz+(uCR*c.x+uCU*c.y)*iP.w,1.);}`;
  S.FS_BALL = SEM.CAM + SEM.ENV + `in vec2 vQ;flat in vec4 vC;flat in vec3 vO;flat in float vR;uniform vec2 uFog;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){float r2=dot(vQ,vQ);if(r2>1.)discard;float z=sqrt(1.-r2);vec3 n=uCR*vQ.x+uCU*vQ.y-uCF*z,p=vO+n*vR,v=-uCF;
  vec3 f0=vC.rgb;float r=.36,nv=max(z,.03);vec3 c=env(reflect(-v,n),r)*fres(f0*.6,nv,r)*.75+env(n,1.)*f0*.95;vec3 h=normalize(v+KEY);c+=fres(f0*.5,max(dot(h,v),0.),r)*ggx(max(dot(n,h),0.),r)*max(dot(n,KEY),0.)*.45+f0*max(dot(n,KEY)*.7+.3,0.)*.38;
  float w=dot(p-uCam,uCF);c*=mix(1.,.26,smoothstep(uFog.x,uFog.y,w));c+=vC.rgb*vC.a;o0=vec4(c,1.);o1=vec4(w);gl_FragDepth=clamp(zDepth(w),0.,1.);}`;

  S.FS_AO = SEM.CAM + `uniform sampler2D uDepth;uniform vec2 uPxl;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy*uPxl;float d=textureLod(uDepth,u,0.).r;if(d>400.){o=vec4(1.);return;}
  float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283,R=1.6/(d*uTan.y*2.),s=0.;
  for(int i=0;i<14;i++){float r=(float(i)+.6)/14.,t=a+float(i)*2.39996;vec2 q=vec2(cos(t)*uTan.y/uTan.x,sin(t))*r*R;float e=d-textureLod(uDepth,u+q,0.).r,f=d-textureLod(uDepth,u-q,0.).r;s+=smoothstep(.05,.9,e+f)*smoothstep(4.5,1.5,max(e,f));}
  o=vec4(1.-s/14.*.95);}`;
  S.FS_TONE = SEM.FS_TONE.replace('uniform sampler2D uSrc,uBloom;', 'uniform sampler2D uSrc,uBloom,uAO;').replace('vec3 c=texelFetch(uSrc,ivec2(gl_FragCoord.xy),0).rgb+', 'vec2 ap=1./vec2(textureSize(uAO,0));float ao=0.;for(int i=0;i<9;i++)ao+=textureLod(uAO,u+vec2(i%3-1,i/3-1)*ap*1.2,0.).r;ao/=9.;vec3 hd=texelFetch(uSrc,ivec2(gl_FragCoord.xy),0).rgb;vec3 c=hd*mix(ao,1.,smoothstep(.5,2.,max(hd.r,hd.g)))+');
})();
