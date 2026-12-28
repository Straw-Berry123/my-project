/* 三维场景的着色器：镜筒部件、荧光屏与像平面、薄箔、原子球。辉光线段与后期沿用 shared/js/shaders-render.js。 */
(function () {
  const SEM = window.SEM, TEM = window.TEM, X = (TEM.X = {}), NOISE = SEM.sample.glsl.split('float sdBox')[0];
  const OCC = `uniform sampler2D uDepth;uniform float uXray;float occl(float w){float d=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;return mix(uXray,1.,smoothstep(.10,-.05,w-d));}\n`;

  X.FS_BG = SEM.CAM + NOISE + `uniform float uRoom;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){vec3 d=rayDir(gl_FragCoord.xy);vec2 u=gl_FragCoord.xy/uRes-.5;
  vec3 c=mix(vec3(.013,.015,.018),vec3(.034,.039,.046),smoothstep(-.35,.5,d.y+u.y*.35));
  c+=vec3(.030,.034,.044)*exp(-dot(u*vec2(1.5,1.1),u*vec2(1.5,1.1))*3.5);
  c+=vec3(.020,.022,.026)*uRoom*(smoothstep(.50,.505,fract(atan(d.x,-d.z)*2.2))-.5)*smoothstep(.9,.0,abs(d.y));
  c*=.93+.07*vn(gl_FragCoord.xy*.35);o0=vec4(c,1.);o1=vec4(600.);gl_FragDepth=.99999;}`;

  X.FS_MESH = SEM.CAM + NOISE + SEM.ENV + `
in vec3 vP;in vec3 vN;in vec3 vM;in vec3 vL;uniform float uBeam;uniform vec4 uHole;uniform vec3 uGlow;uniform float uScreen;
layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){
  int m=int(vM.x+.5);vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;
  vec3 f0=vec3(.5),em=vec3(0.);float r=.35;
  if(m==0){float g=vn(vec2(vM.y*3.,vM.z*42.))*.6+vn(vec2(vM.y*9.,vM.z*160.))*.4;f0=vec3(.46,.47,.48);r=.24+.16*g;n=normalize(n+vec3(0.,(g-.5)*.10,0.));}
  else if(m==1){f0=vec3(.052,.056,.062);r=.44;}
  else if(m==2){float w=vM.z*2.6,k=abs(fract(w)-.5)*2.;f0=vec3(.86,.44,.26)*(.55+.45*smoothstep(.05,.5,1.-k));r=.34;n=normalize(n+vec3(0.,(fract(w)-.5)*1.1*(1.-abs(n.y)),0.));}
  else if(m==3){f0=vec3(.085,.083,.078);r=.6;}
  else if(m==4){f0=vec3(.95,.70,.34);r=.3;}
  else if(m==5){float h=abs(fract((vL.x+vL.y+vL.z)*.8)-.5);f0=vec3(.17,.185,.205)*(.86+.14*smoothstep(.1,.2,h));r=.6;}
  else if(m==6){f0=vec3(.10,.115,.075);r=.7;}
  else if(m==7){if(length(vP.xz-uHole.xy)<uHole.z)discard;f0=vec3(.42,.43,.46);r=.33;float e=length(vP.xz-uHole.xy)-uHole.z;em=vec3(1.,.55,.16)*exp(-e*e*160.)*.7*uHole.w;}
  else if(m==8){vec2 q=abs(fract(vL.xz*2.6)-.5);if(max(q.x,q.y)<.36&&length(vL.xz)<1.45)discard;f0=vec3(.80,.42,.25);r=.35;}
  else if(m==9){f0=vec3(.05,.07,.06);r=.08;}
  float nv=max(dot(n,v),.02),ra=length(vP.xz);vec3 R=reflect(-v,n);
  float ao=mix(.34,1.,smoothstep(3.,13.,ra))*mix(.75,1.,smoothstep(-34.,10.,vP.y));if(m==4||m==7||m==8||(m==1&&ra<4.))ao=.8;
  vec3 c=env(R,r)*fres(f0,nv,r)+env(n,1.)*f0*.35;vec3 h=normalize(v+KEY);c+=fres(f0,max(dot(h,v),0.),r)*ggx(max(dot(n,h),0.),r)*max(dot(n,KEY),0.)*.5;c*=ao;
  vec3 L=-vec3(vP.x,0.,vP.z);float dl=length(L)+.001;c+=f0*vec3(.42,.56,1.1)*max(dot(n,L/dl),0.)*uBeam*1.2/(1.+dl*dl*.16);
  vec3 G=uGlow-vP;float dg=length(G);c+=f0*vec3(.45,1.,.55)*max(dot(n,G/dg)*.8+.2,0.)*uScreen/(1.+dg*dg*.035);
  o0=vec4(c+em,1.);o1=vec4(dot(vP-uCam,uCF));
}`;

  /* 任意平面上的贴图：背焦面、像平面、荧光屏、投影像 */
  X.VS_QUAD = `uniform mat4 uVP;uniform vec3 uO,uU,uV;out vec2 vQ;out float vW;void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.);vQ=c;gl_Position=uVP*vec4(uO+uU*c.x+uV*c.y,1.);vW=gl_Position.w;}`;
  X.FS_QUAD = OCC + `in vec2 vQ;in float vW;uniform sampler2D uImg;uniform vec3 uTint;uniform float uDisc,uEdge,uAlpha,uGain;uniform vec2 uFlip,uScale;out vec4 o;
void main(){float r=uDisc>.5?length(vQ*uScale):max(abs(vQ.x),abs(vQ.y));float a=smoothstep(1.,1.-uEdge,r);if(a<=0.)discard;
  float g=texture(uImg,vQ*uFlip*.5+.5).r;float k=occl(vW);o=vec4(uTint*g*uGain*a*k,uAlpha*a*k);}`;

  /* 薄箔：半透明曲面，网格线随试样坐标 */
  X.VS_FILM = `layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aM;uniform mat4 uVP;out vec3 vP,vN,vM;out float vW;void main(){vP=aP;vN=aN;vM=aM;gl_Position=uVP*vec4(aP,1.);vW=gl_Position.w;}`;
  X.FS_FILM = SEM.CAM + SEM.ENV + OCC + `in vec3 vP,vN,vM;in float vW;uniform vec3 uTint;uniform float uGrid;out vec4 o;
void main(){if(vM.z<.5)discard;vec3 v=normalize(uCam-vP),n=normalize(vN);if(dot(n,v)<0.)n=-n;float f=1.-dot(n,v);
  vec2 q=vM.xy/uGrid,w=fwidth(q),l=smoothstep(w*1.3,w*.3,abs(fract(q+.5)-.5));float g=max(l.x,l.y);
  vec3 c=uTint*(.030+.20*f*f*f)+env(reflect(-v,n),.12)*(.02+.10*f*f*f)+vec3(.42,.52,.72)*g*.055;o=vec4(c*occl(vW),0.);}`;

  /* 原子与颗粒：球面替身，逐像素求法线与深度 */
  X.VS_BALL = `layout(location=0)in vec4 iP;layout(location=1)in vec4 iC;uniform mat4 uVP;uniform vec3 uCam,uCR,uCU,uCF;out vec2 vQ;flat out vec4 vC;flat out vec3 vO;flat out float vR;
void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:-1.,i==2||i==4||i==5?1.:-1.);vQ=c;vC=iC;vO=iP.xyz;vR=iP.w;gl_Position=uVP*vec4(iP.xyz+(uCR*c.x+uCU*c.y)*iP.w,1.);}`;
  X.FS_BALL = SEM.CAM + SEM.ENV + `in vec2 vQ;flat in vec4 vC;flat in vec3 vO;flat in float vR;uniform float uFog;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
void main(){float r2=dot(vQ,vQ);if(r2>1.)discard;float z=sqrt(1.-r2);vec3 n=uCR*vQ.x+uCU*vQ.y-uCF*z,p=vO+n*vR,v=-uCF;
  vec3 f0=vC.rgb;float r=.34,nv=max(z,.03);vec3 c=env(reflect(-v,n),r)*fres(f0*.7,nv,r)*.8+env(n,1.)*f0*.9;vec3 h=normalize(v+KEY);c+=fres(f0*.6,max(dot(h,v),0.),r)*ggx(max(dot(n,h),0.),r)*max(dot(n,KEY),0.)*.5+f0*max(dot(n,KEY)*.7+.3,0.)*.35;
  c+=vC.rgb*vC.a;float w=dot(p-uCam,uCF);o0=vec4(c*exp(-max(0.,-p.y-0.)*uFog),1.);o1=vec4(w);gl_FragDepth=clamp(zDepth(w),0.,1.);}`;
})();
