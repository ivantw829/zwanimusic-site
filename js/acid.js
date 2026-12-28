// 第三次爆炸的特別演出：糖漿變成強酸，順著滴痕把整個頁面吃穿 → 全黑五秒 → 一滴染料盪開成萬花筒，把網頁染回來。
// 腐蝕是即時算的：一張「損傷圖」記錄每一點被吃掉多深，糖漿越厚吃得越快。先起泡、變色、龜裂，再破洞露出網頁的骨架（真實元件的線框），最後連骨架也溶掉。
// 由 js/syrup.js 呼叫，按 Esc 可以立刻收掉。角色要重新整理網頁才會回來。
(function () {
  'use strict';
  var EAT = 1.5, GONE = 9.4, DARK = 5, BACK = 8.4; // 爆炸後第幾秒開始腐蝕、第幾秒吃光；全黑幾秒；復原幾秒
  var OPEN = 4.1; // 復原開始後第幾秒，網頁從萬花筒中間長回來

  /* ---------- 著色器 ---------- */
  // 可以無縫拼接的材質：r 雲狀雜訊、g 每格的編號、b 離格子中心多遠（泡泡、小洞）、a 離格線多遠（裂縫）
  var TILE_F = 'out vec4 o;float ph(vec2 i,float m,float s){return hs(mod(i,m)+s);}' +
    'float pn(vec2 p,float m,float s){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(ph(i,m,s),ph(i+vec2(1,0),m,s),f.x),mix(ph(i+vec2(0,1),m,s),ph(i+1.,m,s),f.x),f.y);}' +
    'void main(){vec2 u=gl_FragCoord.xy/512.;float v=0.,a=.5,m=6.;for(int i=0;i<6;i++){v+=a*pn(u*m,m,float(i)*17.3);a*=.5;m*=2.;}v=clamp((v/.984-.5)*1.9+.5,0.,1.);' +
    'float n=18.,A=9.,B=9.,id=0.;vec2 P=u*n,I=floor(P),f=P-I;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(I+g,n);float d=length(g+.15+.7*vec2(hs(c+3.1),hs(c+71.7))-f);if(d<A){B=A;A=d;id=hs(c+11.);}else if(d<B)B=d;}' +
    'o=vec4(v,id,A,B-A);}';

  // 比較柔的雜訊：浮水染用，放很大也不會變成沙沙的
  var SILK_F = TILE_F.split('void main')[0] + 'void main(){vec2 u=gl_FragCoord.xy/512.;vec4 v=vec4(0);for(int k=0;k<2;k++){float s=float(k)*53.+7.;v[k]=clamp((.62*pn(u*6.,6.,s)+.27*pn(u*12.,12.,s+19.)+.11*pn(u*24.,24.,s+37.)-.5)*1.7+.5,0.,1.);}o=v;}';

  // 損傷圖：r 被吃多深（1 破第一層、1.85 連骨架也破）、g 正在反應的地方（發光、冒煙用）
  var EAT_F = 'uniform sampler2D uC,uH,uN;uniform float uT,uDt,uS,uU,uFrom,uEnd;out vec4 o;ivec2 M;vec4 C(ivec2 p){return texelFetch(uC,clamp(p,ivec2(0),M),0);}' +
    'void main(){ivec2 p=ivec2(gl_FragCoord.xy);M=textureSize(uC,0)-1;vec4 c=C(p);float u=C(p-ivec2(0,1)).r,d=C(p+ivec2(0,1)).r,a=C(p-ivec2(1,0)).r,b=C(p+ivec2(1,0)).r;vec2 P=gl_FragCoord.xy*uS/uU;' +
    'float h=texelFetch(uH,p,0).r,n=texture(uN,P/1500.).r,m=texture(uN,P/330.+.4).r;' +
    'float bite=max(.22+1.35*smoothstep(.3,1.15,h),.8*smoothstep(.45,.7,c.r)),t=uT-uFrom;' +
    'float v=c.r+uDt*(.24+.16*smoothstep(2.,5.,t))*(.35+.95*n+.5*m)*bite;' +
    'float k=uS/uU;v=max(v,max(max(a,b),d)-.020*k);v=max(v,u-(.007+.016*m)*k);' + // 從旁邊蔓延，往下最快
    'float t1=uFrom+3.9+2.5*(1.-n);v=max(v,2.9*smoothstep(t1,uEnd-.35,uT));' + // 不管多硬，時間到一定吃光
    'v=min(v,3.);float act=exp(-pow((v-.95)/.26,2.))+.7*exp(-pow((v-1.75)/.2,2.));o=vec4(v,mix(c.g,act,.12),0,1);}';

  // 破洞的地方，糖漿掉下去
  var SINK_F = 'uniform sampler2D uC,uH;uniform float uUse;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec4 v=texelFetch(uH,p,0);v.r=max(0.,v.r-uUse*(.25+.75*smoothstep(.95,.35,v.r)));float d=texelFetch(uC,p,0).r;v.r*=1.-.11*smoothstep(.42,.80,d);v.g*=1.-.2*smoothstep(.6,1.,d);o=v;}';

  // 腐蝕的畫面
  var ROT_F = 'uniform sampler2D uC,uN,uK,uWall,uS;uniform vec2 uRes;uniform float uBase,uPx,uT,uU,uEnd;out vec4 o;' +
    'const vec3 LIME=vec3(.72,1.,.10),HOT=vec3(.95,1.,.66),WIRE=vec3(.20,.72,1.);' +
    'vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}' +
    'float F(vec2 p){float c=texture(uC,p/uRes).r,k=smoothstep(.1,.75,c);vec4 a=texture(uN,p/(760.*uU)),b=texture(uN,p/(250.*uU)+.31);float s=texture(uS,p/(620.*uU)+.2).r;' +
    ' return c+k*((s-.5)*.66+(a.r-.5)*.17+.40*(1.-smoothstep(0.,.46,a.z))*smoothstep(.2,.9,a.y)+.22*(1.-smoothstep(0.,.44,b.z))*smoothstep(.3,.9,b.y));}' +
    'void main(){vec2 p=vec2(gl_FragCoord.x*uPx,uBase-gl_FragCoord.y*uPx),uv=p/uRes;vec4 c=texture(uC,uv);o=vec4(0);' +
    'float e=max(uPx,1.)*1.6,f=F(p);vec2 g=vec2(F(p+vec2(e,0))-f,F(p+vec2(0,e))-f)/e;float s=length(g)+1e-4,hole=smoothstep(-.7,.7,(f-1.)/(s*uPx+.0015));float away=max(0.,(1.-f)/s)/uU,deep=max(0.,(f-1.)/s)/uU;' +
    // 還沒破的地方：發黃、焦黑、龜裂、冒泡
    'if(hole<1.&&f>.08){float k=smoothstep(.1,.62,f);' +
    ' float st=smoothstep(.16,.95,f);vec3 sc=mix(mix(vec3(.80,.86,.16),vec3(.52,.34,.05),smoothstep(.2,.55,f)),vec3(.07,.045,.02),smoothstep(.5,.96,f));float sa=st*.90;o=vec4(sc*sa,sa);' +
    ' vec2 wp=p+(texture(uN,p/(210.*uU)+.5).r-.5)*22.*uU;float cr=texture(uN,wp/(620.*uU)+.2).a,c2=texture(uN,wp/(250.*uU)+.6).a,cw=smoothstep(.3,1.,f);' +
    ' float ln=(1.-smoothstep(.01,.03+.13*cw,cr))*smoothstep(.26,.5,f)+(1.-smoothstep(.01,.03+.10*cw,c2))*smoothstep(.45,.75,f)*.7;ln=min(ln,1.);o=over(vec4(vec3(.03,.035,.0)*ln,ln)*.92,o);' +
    ' float core=(1.-smoothstep(.0,.012+.045*cw,cr))*smoothstep(.55,.85,f);o=over(vec4(LIME*core,core)*.8,o);' +
    ' for(int i=0;i<2;i++){float sz=(i==0?390.:190.)*uU;vec4 t=texture(uN,p/sz+float(i)*.37);float ph=fract(uT*(.55+.8*t.g)+t.g*9.),R=(.10+.32*t.g)*sqrt(ph)*k*step(ph,.94)*step(.22,t.g);' +
    '  float in1=smoothstep(R,R-.05,t.b)*step(.03,R),ring=smoothstep(.055,.015,abs(t.b-R))*step(.03,R),sp=smoothstep(.13,.05,texture(uN,(p+vec2(.30,.38)*R*sz/18.*1.7)/sz+float(i)*.37).b)*in1;' +
    '  o=over(vec4(mix(LIME*.62,LIME,t.b/max(R,.01))*in1*.42,in1*.42),o);o=over(vec4(mix(vec3(.10,.22,.0),HOT,.35)*ring*.65,ring*.65),o);o=over(vec4(vec3(1)*sp,sp)*.9,o);}' +
    ' float ch=exp(-away/8.)*.9*k;o=over(vec4(vec3(.05,.035,.008)*ch,ch),o);float ht=exp(-away/1.9)*k;o=over(vec4(mix(LIME,HOT,ht)*ht,ht),o);}' +
    // 破洞：先看到紙的斷面，再看到骨架，骨架再溶掉就是全黑
    'if(hole>0.){vec4 a=texture(uN,p/(640.*uU)+.57);float me=smoothstep(1.2,2.,c.r);vec2 q=p+vec2((texture(uN,p/(420.*uU)+vec2(uT*.02,0)).r-.5)*26.*me,-(10.+64.*a.r)*me*me)*uU;' +
    ' vec3 z=texture(uK,q/uRes).rgb*step(2.,min(q.x,uRes.x-q.x))*step(2.,min(q.y,uRes.y-q.y));float wi=clamp(max(z.r,z.g),0.,1.);float f2=c.r+(texture(uS,p/(700.*uU)+.57).g-.5)*.80+(a.r-.5)*.20+.2*(1.-smoothstep(0.,.5,a.z))*a.y-.26*wi,w2=clamp(fwidth(f2),.003,.035)+.001,v=smoothstep(-w2,w2,f2-1.85),d2=max(0.,(1.85-f2)/w2)*uPx/uU;' +
    ' vec2 gr=abs(fract(q/(36.*uU))-.5);float gl=smoothstep(.5-.9/36./uU,.5,max(gr.x,gr.y));vec2 gm=abs(fract(q/(180.*uU))-.5);gl=max(gl*.45,smoothstep(.5-1.1/180./uU,.5,max(gm.x,gm.y)));' +
    ' vec3 b=vec3(.010,.040,.125)+vec3(.03,.20,.40)*gl+WIRE*(z.b*.34+z.r*1.05)+vec3(.80,.96,1.)*z.g;' +
    ' float sh=smoothstep(.90,1.05,F(p-vec2(5.,9.)*uU));b*=.30+.70*sh;b+=LIME*exp(-deep/12.)*.26;' +
    ' float fc=dot(g/s,vec2(-.51,-.86)),wd=1.5+6.5*max(fc,0.);float wl=1.-smoothstep(wd-1.2,wd,deep);vec3 pc=mix(vec3(.90,.87,.70),vec3(.33,.30,.06),clamp(deep/wd,0.,1.))*(.72+.5*texture(uN,p/(60.*uU)).r);pc=mix(pc,HOT,exp(-deep/1.1)*.8);b=mix(b,pc,wl*step(f,1.6));' +
    ' b=mix(b,mix(vec3(.02,.05,.02),mix(LIME,HOT,.4),exp(-d2/1.6)),exp(-d2/4.5)*.95);b=mix(b,vec3(0),v);o=mix(o,vec4(b,1),hole);' +
    // 酸液越過破洞往下掉
    ' vec4 w=texture(uWall,uv);float dr=smoothstep(.36,.46,w.r)*hole*(1.-smoothstep(uEnd-1.1,uEnd-.5,uT));if(dr>0.){vec2 n=-w.gb*9./sqrt(w.r+.012);n/=sqrt(1.+dot(n,n));float tk=smoothstep(.40,1.05,w.r);vec3 y=mix(vec3(.62,1.,.12),vec3(.03,.40,.06),tk*.8);y+=vec3(.42,.46,.05)*smoothstep(.25,.9,dot(n,vec2(.45,.88)));y=mix(y,vec3(.01,.17,.03),smoothstep(.55,.95,dot(n,vec2(-.62,-.70)))*.55);y=mix(y,vec3(1),smoothstep(.34,.16,length((n-vec2(-.50,-.14))*vec2(1.,.45))));y+=vec3(1.,1.,.8)*smoothstep(.12,.03,length(n-vec2(.30,.42)))*.5;o=mix(o,vec4(y,1),dr);}}' +
    // 碎屑往下掉
    'for(int i=0;i<3;i++){float fi=float(i),G=(20.+13.*fi)*uU;vec2 y=p;y.y-=uT*(120.+85.*fi)*uU;y.x+=sin(uT*2.+p.y*.012+fi)*4.;y.y+=hs(vec2(floor(y.x/G),fi))*311.;vec2 I=floor(y/G);float h=hs(I+fi*31.);' +
    ' float on=textureLod(uC,(p-vec2(0.,(24.+90.*h)*uU))/uRes,3.).g;vec2 r=fract(y/G)-.5-(vec2(hs(I+5.),hs(I+9.))-.5)*.55;float R=.045+.075*hs(I+2.),ra=h*40.+uT*(2.+5.*h);r=vec2(r.x*cos(ra)-r.y*sin(ra),r.x*sin(ra)+r.y*cos(ra));float al=smoothstep(R,R*.6,max(abs(r.x)*(1.3+1.6*h)+r.y*.5,abs(r.y)*.8+r.x*.45))*smoothstep(h*.9,h*.9+.12,on*.62);' +
    ' vec3 dc=h>.32?vec3(.06,.05,.015):mix(LIME,HOT,h*3.);o=over(vec4(dc*al,al),o);}' +
    // 毒煙往上飄
    'float m=0.;for(int i=1;i<=5;i++){float fi=float(i);vec2 q=vec2((texture(uN,vec2(p.x/900.,p.y/900.+uT*.05+fi*.17)).r-.5)*fi*58.,fi*30.)*uU;m+=textureLod(uC,(p+q)/uRes,2.+fi*.55).g*(1.05-fi*.16);}m*=.42;' +
    'float sm=texture(uN,p/(760.*uU)+vec2(.02*sin(uT*.6),uT*.11)).r*.65+texture(uN,p/(300.*uU)+vec2(.3,uT*.19)).r*.35;sm=smoothstep(.36,.95,sm+m*.2)*min(m,1.)*mix(.50,.26,hole);o=over(vec4(mix(vec3(.55,.72,.20),vec3(.90,.98,.72),sm)*sm,sm),o);' +
    'o=mix(o,vec4(0,0,0,1),smoothstep(uEnd-.45,uEnd-.08,uT));}';

  // 復原：一滴染料落進黑暗，盪開成萬花筒般的浮水染，再從中間把網頁染回來
  var TRIP_F = 'uniform sampler2D uN;uniform vec2 uView;uniform float uTop,uBase,uPx,uT,uU,uOpen;out vec4 o;' +
    'const vec3 K[8]=vec3[8](vec3(.02,.05,.30),vec3(.03,.36,.98),vec3(.24,.86,1.),vec3(1.,.95,.84),vec3(1.,.56,.16),vec3(.90,.16,.52),vec3(.42,.12,.78),vec3(.10,.06,.46));' +
    'vec3 pal(float x){x=fract(x)*8.;int i=int(x)&7;return mix(K[i],K[(i+1)&7],smoothstep(.12,.88,fract(x)));}float N(vec2 p){return texture(uN,p).r;}float ez(float t){t=clamp(t,0.,1.);return t*t*(3.-2.*t);}' +
    'vec2 turn(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}' +
    'float dye(vec2 z,float T){vec2 a=vec2(N(z*.11+T*.012),N(z*.13+.37-T*.010))-.5,b=vec2(N(z*.12+a*.42+.2),N(z*.11-a*.46+.71+T*.007))-.5;return N(z*.075+b*.50)+length(b)*.55;}' + // 浮水染：顏料推顏料
    'void main(){vec2 v=vec2(gl_FragCoord.x*uPx,uBase-gl_FragCoord.y*uPx-uTop),q=v-uView*.5;float hd=length(uView)*.5,px=length(q),len=px/hd,an=atan(q.y,q.x),T=uT;' +
    // 黑暗中的一滴和漣漪
    'vec3 bk=vec3(0);if(T<.62){float y=mix(-uView.y*.5-60.,0.,pow(T/.62,1.9));vec2 d=vec2(q.x,q.y-y);float tl=clamp(-d.y/(90.*uU),0.,1.),r=13.*uU*mix(1.,.08,pow(tl,.6));float l=length(vec2(d.x,d.y+tl*90.*uU))/r;float a=1.-smoothstep(.8,1.,l);' +
    '  bk+=a*(pal(.12+d.y/(260.*uU))*(.55+.6*l)+smoothstep(.45,.2,length(d/r-vec2(-.3,-.25)))*.9);}' +
    'float ta=T-.62;if(ta>0.){float cw=(300.+260.*ta)*uU,x=px-cw*ta,en=exp(-pow(x/((50.+170.*ta)*uU),2.))*exp(-ta*.7);float h=sin(x/(8.5+7.*ta)/uU);bk+=pal(px/(420.*uU)-T*.22)*en*(.10+1.05*pow(max(h,0.),3.));bk+=vec3(1)*en*pow(max(h,0.),22.)*.55*(.6+.4*cos(an-2.2));}' +
    // 萬花筒：角度對摺、再對摺，兩層不同大小的花紋輪流放大，看起來一直往裡面掉
    'float sp=T*.16+.5*sin(T*.31),s=6.2832/8.,aa=abs(mod(an+sp+.10*sin(len*7.-T*1.1),s)-s*.5);vec2 z=len*2.1*vec2(cos(aa),sin(aa));z=abs(z-vec2(.62+.22*sin(T*.45),.16));z=turn(z,T*.13+.4);z=abs(z-vec2(.18,.34+.1*cos(T*.37)));' +
    'float x=0.,g2=0.;for(int i=0;i<2;i++){float ph=fract(T*.17+float(i)*.5),w=1.-abs(2.*ph-1.);x+=w*dye(z*mix(3.1,.75,ph)+float(i)*3.7+1.3,T);}' +
    'float y=x*2.1+len*.55-T*.12;vec3 m=pal(y);vec2 gd=vec2(dFdx(x),dFdy(x))/uPx*uU;' +
    'float fw=fwidth(y*9.),th=abs(fract(y*9.)-.5);m=mix(m,m*m*.35,(1.-smoothstep(.05,.05+fw+.04,th))*(1.-smoothstep(.25,.7,fw))*.75);' + // 細細的墨線
    'vec3 n=normalize(vec3(-gd*62.,1.));m*=.80+.28*dot(n.xy,vec2(-.55,.83));m+=vec3(1)*pow(max(dot(n,normalize(vec3(-.42,.50,.76))),0.),46.)*.50;m*=1.-.30*smoothstep(.45,1.05,len);' +
    'float pe=cos(8.*(an+sp)),R1=1.5*pow(ez((T-.72)/2.25),1.5),fr=len*(1.-.16*pe)+(x-.75)*.10*smoothstep(0.,.3,len),in1=smoothstep(0.,.006,R1-fr)*step(.72,T),li=exp(-abs(R1-fr)*70.)*step(.72,T);' +
    'vec3 col=mix(bk,m,in1)+mix(vec3(.3,.8,1.),vec3(1),li)*li*.75*(1.-smoothstep(2.4,2.9,T));float al=1.;' +
    // 花瓣縫裡長回網頁：邊緣有一圈油膜，走過的地方還留著慢慢乾掉的彩色薄膜
    'float to=T-uOpen;if(to>0.){float R2=1.62*pow(ez(to/3.3),1.25),pf=len*(1.-.13*cos(8.*(an+sp)+1.6*sin(to))-.05*cos(16.*an-T))+(x-.75)*.42*smoothstep(0.,.25,R2),rv=R2-pf;' +
    ' float aw=fwidth(rv)+.0015,cut=smoothstep(-aw,aw,rv),dry=1.-ez((to-1.9)/2.1);' +
    ' vec3 fi=pal(y*1.6+rv*2.6);float ba=.5+.5*cos(rv*46.-T*2.);float fa=cut*dry*(.50*exp(-max(rv,0.)*4.2)+.20*ba*exp(-max(rv,0.)*2.2));fa*=1.-smoothstep(3.7,4.25,to);' +
    ' float lp=exp(-abs(rv)*95.),ik=exp(-abs(rv+.014)*150.);col=mix(col,vec3(.01,.03,.16),ik*.8*(1.-cut));col+=vec3(.75,.95,1.)*lp*.8*(1.-cut);' +
    ' vec4 fl=vec4(fi*fa,fa);float ed=lp*cut*.85;fl=fl*(1.-ed)+vec4(mix(pal(y+.3),vec3(1),.45)*ed,ed);' +
    ' float sw=cut*dry*exp(-max(rv-.05,0.)*3.)*.30*smoothstep(.5,0.,abs(rv-.03)*9.);fl=fl+vec4(vec3(.01,.05,.25)*sw,sw)*(1.-fl.a);' + // 薄膜在頁面上的影子
    ' o=mix(vec4(col,1.),fl,cut);}else o=vec4(col,1.);o.rgb+=(hs(gl_FragCoord.xy+fract(T)*61.)-.5)/255.*o.a*step(.62,T);}';

  /* ---------- 小工具 ---------- */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  /* 先編譯好，第三次才不會卡 */
  function load(E) {
    if (E.acid) return; var gl = E.gl, P = E.acid = { tile: E.make(TILE_F), silk: E.make(SILK_F), eat: E.make(EAT_F), sink: E.make(SINK_F), rot: E.make(ROT_F), trip: E.make(TRIP_F) };
    setTimeout(function () { // 等顯示卡在背景編譯完，各畫一格熱身
      if (gl.isContextLost()) return;
      ready(E); var a = E.target(4, 4), b = E.target(4, 4);
      E.draw(P.eat, b, [['uC', a.t], ['uH', a.t], ['uN', P.noise.t]]); E.draw(P.sink, b, [['uC', a.t], ['uH', a.t]]); E.draw(P.rot, b, [['uC', a.t], ['uN', P.noise.t], ['uK', a.t], ['uWall', a.t], ['uS', P.soft.t]]); E.draw(P.trip, b, [['uN', P.soft.t]]);
      [a, b].forEach(function (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); });
    }, 450);
  }
  function ready(E) {
    var P = E.acid, gl = E.gl; if (P.noise) return; P.noise = E.target(512, 512); E.draw(P.tile, P.noise, []); P.soft = E.target(512, 512); E.draw(P.silk, P.soft, []);
    [P.noise, P.soft].forEach(function (x) { gl.bindTexture(gl.TEXTURE_2D, x.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); });
  }

  /* 網頁的骨架：照每個元件真正的位置，畫出外框、圖示輪廓、每一個字。紅色存線、綠色存字、藍色存底紋 */
  function bones(E, W, H) {
    var gl = E.gl, max = gl.getParameter(gl.MAX_TEXTURE_SIZE), small = matchMedia('(pointer: coarse)').matches, k = Math.min(devicePixelRatio || 1, 2, Math.sqrt((small ? 3.2e6 : 6.5e6) / (W * H)), max / H, max / W);
    var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.max(1, Math.floor(W * k)); c.height = Math.max(1, Math.floor(H * k)); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0); g.globalCompositeOperation = 'lighter';
    var X = scrollX, Y = scrollY, mono = 'ui-monospace, Menlo, Consolas, monospace';
    function line(v) { g.strokeStyle = 'rgb(' + v + ',0,0)'; }
    function tag(s, x, y, v) { g.font = '9px ' + mono; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillStyle = 'rgb(' + (v || 150) + ',0,0)'; g.fillText(s, x, y); }
    document.querySelectorAll('.site-header, .site-header a, .site-header button, main section, main .wrap, main h1, main h2, main h3, main p, main a, main button, main img, main li, .site-footer, .site-footer a, .site-footer p').forEach(function (n) {
      var r = n.getBoundingClientRect(), x = r.left + X, y = r.top + Y, w = r.width, h = r.height, t = n.tagName, big = /^(SECTION|HEADER|FOOTER|IMG|H1)$/.test(t); if (w < 8 || h < 6 || n.closest('.sr')) return;
      if (n.classList.contains('a-splat')) return;
      g.lineWidth = big ? 1.4 : 1; line(big ? 210 : /^(A|BUTTON|LI)$/.test(t) ? 165 : 80); g.beginPath();
      if (parseFloat(getComputedStyle(n).borderRadius) >= 50 || /%/.test(getComputedStyle(n).borderRadius)) g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); else g.rect(x + .5, y + .5, w - 1, h - 1);
      if (n.classList.contains('star')) { g.setLineDash([9, 7]); g.stroke(); g.setLineDash([]); tag('<img class="star"> 404', x + 4, y - 3, 230); return; }
      g.stroke();
      if (t === 'IMG') { // 圖片：打叉加斜紋
        line(120); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke();
        g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = 'rgb(0,0,150)'; g.lineWidth = 2; g.beginPath(); for (var i = -h; i < w; i += 9) { g.moveTo(x + i, y + h); g.lineTo(x + i + h, y); } g.stroke(); g.restore();
      }
      if (big || t === 'H2' || t === 'H3') {
        tag(t.toLowerCase() + (n.id && n.id !== 'main' ? '#' + n.id : n.classList[0] ? '.' + n.classList[0] : '') + '  ' + Math.round(w) + '×' + Math.round(h), x + 4, y > 12 ? y - 2 : y + 12);
        line(255); g.lineWidth = 1.4; g.beginPath(); [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(function (q) { g.moveTo(q[0] - 5, q[1]); g.lineTo(q[0] + 5, q[1]); g.moveTo(q[0], q[1] - 5); g.lineTo(q[0], q[1] + 5); }); g.stroke();
      }
    });
    document.querySelectorAll('main svg.ico, .site-footer svg').forEach(function (n) { // 平台圖示的輪廓
      var r = n.getBoundingClientRect(), b = n.viewBox && n.viewBox.baseVal; if (r.width < 6 || !b || !b.width) return;
      g.save(); g.translate(r.left + X, r.top + Y); g.scale(r.width / b.width, r.height / b.height); g.strokeStyle = 'rgb(0,235,0)'; g.lineWidth = 1.3 * b.width / r.width; n.querySelectorAll('path').forEach(function (p) { g.stroke(new Path2D(p.getAttribute('d') || '')); }); g.restore();
    });
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n, range = document.createRange(), left = 2600; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    while ((n = walk.nextNode()) && left > 0) {
      var up = n.parentElement; if (!n.data.trim() || !up.closest('.site-header, main, .site-footer') || up.closest('.sr, script, style, [hidden]')) continue;
      var cs = getComputedStyle(up), fs = parseFloat(cs.fontSize), line1 = fs > 23; if (cs.visibility === 'hidden') continue;
      g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; var mt = g.measureText('染'), A = mt.fontBoundingBoxAscent || fs * .88, D = mt.fontBoundingBoxDescent || fs * .2;
      g.lineWidth = Math.max(1, fs / 34); g.strokeStyle = 'rgb(0,245,0)'; g.fillStyle = line1 ? 'rgb(0,44,0)' : 'rgb(0,190,0)';
      for (var i = 0, ch; i < n.data.length; i += ch.length) {
        ch = String.fromCodePoint(n.data.codePointAt(i)); if (!ch.trim()) continue; left--;
        range.setStart(n, i); range.setEnd(n, i + ch.length); var q = range.getBoundingClientRect(); if (!q.width) continue;
        var cx = q.left + X + q.width / 2, cy = q.top + Y + (q.height - A - D) / 2 + A; g.fillText(ch, cx, cy); if (line1) g.strokeText(ch, cx, cy);
      }
    }
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    c.width = c.height = 1; return t;
  }

  /* ---------- 演出 ---------- */
  function begin(E, o) { // o：頁面寬高、格子大小、單位
    load(E); ready(E);
    var gl = E.gl, P = E.acid, root = document.documentElement, A = E.target(o.w, o.h, 7), B = E.target(o.w, o.h, 7), skin = bones(E, o.W, o.H), c = E.canvas, hot = false, dark = false, tripped = false, grown = false;
    var veil = document.createElement('div'); veil.setAttribute('aria-hidden', 'true'); veil.style.cssText = 'position:fixed;inset:-20vh 0;z-index:89;background:#000;opacity:0;pointer-events:none'; document.body.appendChild(veil);
    var tint = document.querySelector('meta[name="theme-color"]'), hue = tint && tint.content;
    function night(on) { root.style.background = on ? '#000' : ''; root.style.scrollbarColor = on ? '#000 #000' : ''; if (tint) tint.content = on ? '#000000' : hue; } // 連捲軸和手機瀏覽器的外框都變黑
    function inView(sel) { return Array.prototype.filter.call(document.querySelectorAll(sel), function (n) { var r = n.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && !n.closest('.sr'); }); }
    var PARTS = '.site-header .logo, .site-header nav li, .fx-controls button, .community h1, .platforms li, .discord, .screen, .screening-text > *, .members h3, .tickets li, .site-footer li';

    function melt() { // 真正的元件也跟著軟掉、往下垂
      inView(PARTS).forEach(function (n) {
        var r = n.getBoundingClientRect(); if (r.bottom + scrollY > o.H - 160) return; var tilt = rand(-1, 1), sag = rand(14, 46) * o.unit;
        n.animate([{ translate: '0 0', rotate: '0deg', scale: '1 1', transformOrigin: '50% 0' }, { translate: '0 ' + sag * .25 + 'px', rotate: tilt * 2 + 'deg', scale: '1 1.05', transformOrigin: '50% 0', offset: .45 }, { translate: '0 ' + sag + 'px', rotate: tilt * 7 + 'deg', scale: '.96 1.24', transformOrigin: '50% 0' }], { duration: rand(3600, 5200), delay: rand(500, 1900), easing: 'cubic-bezier(.45,0,.85,.6)', fill: 'forwards', id: 'syrup' });
      });
    }
    function grow() { // 復原的浪掃到哪裡，那裡的元件就轉著彈回來
      var cx = innerWidth / 2, cy = innerHeight / 2, hd = Math.hypot(cx, cy);
      inView(PARTS).forEach(function (n) {
        var r = n.getBoundingClientRect(), dx = cx - r.left - r.width / 2, dy = cy - r.top - r.height / 2, d = Math.hypot(dx, dy) / hd, t = 0, side = dx > 0 ? -1 : 1; while (t < 3.3 && 1.62 * Math.pow(ease(t / 3.3), 1.25) < d * .9) t += .04; // 浪什麼時候到
        n.animate([{ translate: dx * .5 + 'px ' + dy * .5 + 'px', rotate: side * 150 + 'deg', scale: '.05' }, { translate: -dx * .05 + 'px ' + -dy * .05 + 'px', rotate: -side * 12 + 'deg', scale: '1.1', offset: .5, easing: 'ease-in-out' }, { translate: '0 0', rotate: side * 5 + 'deg', scale: '.96', offset: .74, easing: 'ease-in-out' }, { translate: '0 0', rotate: '0deg', scale: '1' }], { duration: 1250, delay: t * 1000, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards', id: 'syrup' });
      });
    }
    function eat(t, dt, H, spare) { // 算一步，回傳被酸吃過的厚度圖
      if (t < EAT) return false;
      if (!hot) { hot = true; Dye.sfx('acid'); melt(); }
      gl.useProgram(P.eat.p); var u = P.eat.u; gl.uniform1f(u('uT'), t); gl.uniform1f(u('uDt'), dt); gl.uniform1f(u('uS'), o.S); gl.uniform1f(u('uU'), o.unit); gl.uniform1f(u('uFrom'), EAT); gl.uniform1f(u('uEnd'), GONE);
      E.draw(P.eat, B, [['uC', A.t], ['uH', H.t], ['uN', P.noise.t]]); var x = A; A = B; B = x;
      gl.useProgram(P.sink.p); gl.uniform1f(P.sink.u('uUse'), dt * .30 * ease((t - EAT) / 1.2)); E.draw(P.sink, spare, [['uC', A.t], ['uH', H.t]]); return true;
    }
    function rot(t, wall, box) { // 蓋在糖漿上面畫
      if (t < EAT) return;
      E.bind(0, A.t); gl.generateMipmap(gl.TEXTURE_2D);
      gl.useProgram(P.rot.p); var u = P.rot.u; gl.uniform2f(u('uRes'), o.W, o.H); gl.uniform1f(u('uBase'), box.base); gl.uniform1f(u('uPx'), box.px); gl.uniform1f(u('uT'), t); gl.uniform1f(u('uU'), o.unit); gl.uniform1f(u('uEnd'), GONE);
      [['uC', A.t], ['uN', P.noise.t], ['uK', skin], ['uWall', wall.t], ['uS', P.soft.t]].forEach(function (i, n) { E.bind(n, i[1]); gl.uniform1i(u(i[0]), n); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); show(box); gl.disable(gl.BLEND);
      veil.style.opacity = ease((t - GONE + .4) / .34); if (t > 6) veil.style.pointerEvents = 'auto'; // 看不到的連結就不要點得到
    }
    function show(box) { gl.bindVertexArray(E.none); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, c.width, c.height); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, box.y, c.width, box.h); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); }
    function after(t, box) { // 全黑，再復原
      if (!dark) { // 什麼都沒有，連滑鼠游標也收起來
        dark = true; night(true); veil.style.opacity = 1; veil.style.pointerEvents = 'auto'; veil.style.cursor = 'none'; c.style.zIndex = 90; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        document.getAnimations().forEach(function (a) { if (a.id === 'syrup') a.cancel(); });
      }
      var T = t - GONE - DARK; if (T < 0) return;
      if (!tripped) { tripped = true; Dye.sfx('trip'); }
      gl.useProgram(P.trip.p); var u = P.trip.u; gl.uniform2f(u('uView'), o.W, innerHeight); gl.uniform1f(u('uTop'), scrollY); gl.uniform1f(u('uBase'), box.base); gl.uniform1f(u('uPx'), box.px); gl.uniform1f(u('uT'), T); gl.uniform1f(u('uU'), o.unit); gl.uniform1f(u('uOpen'), OPEN);
      E.bind(0, P.soft.t); gl.uniform1i(u('uN'), 0); gl.disable(gl.BLEND); show(box);
      if (T > OPEN - .4) { // 畫布已經整片蓋滿，後面可以先把網頁擺好
        if (!grown) { grown = true; night(false); veil.style.background = 'none'; veil.style.cursor = ''; grow(); document.getAnimations().forEach(function (a) { if (a.id === 'syrup') a.effect.updateTiming({ delay: a.effect.getTiming().delay + 400 }); }); }
        var k = 1 - ease((T - OPEN - .6) / 3.2), f = k > .003 ? 'hue-rotate(' + (k * 300).toFixed(1) + 'deg) saturate(' + (1 + k * 1.7).toFixed(2) + ')' : 'none'; veil.style.webkitBackdropFilter = f; veil.style.backdropFilter = f; // 剛長回來的網頁顏色還在轉，慢慢轉正
        if (T > OPEN + 2.6) veil.style.pointerEvents = 'none';
      }
    }
    function clean() { night(false); veil.remove(); c.style.zIndex = 55; gl.deleteTexture(skin); [A, B].forEach(function (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); }); }
    return { eat: eat, rot: rot, after: after, clean: clean };
  }

  window.Acid = { load: load, begin: begin, GONE: GONE, BACK: GONE + DARK, END: GONE + DARK + BACK };
})();
