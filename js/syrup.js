// 糖漿爆炸：社群頁連點星冉十下時，她會脹成一顆藍色果凍、爆開、濺滿整頁，再順著頁面往下滴，最後滴回一滴重新長出來。
// 糖漿是即時算的：一張「厚度圖」記錄牆上每一點有多厚，越厚流得越快，薄的黏著不動，遇到平台圓鈕會繞過去。
// 連續爆到第三次，糖漿會變成強酸，接著由 js/acid.js 演完，角色要重新整理網頁才會回來。
// 由 js/cry.js 呼叫。純裝飾，不擋滑鼠，按 Esc 可以立刻收掉。
(function () {
  'use strict';
  var CHARGE = 1.12, DRAIN = 4.7, REBORN = 6.1, END = 8.3; // 秒：脹大多久；爆炸後第幾秒開始流光、角色滴回來、結束

  /* ---------- 著色器 ---------- */
  var HEAD = '#version 300 es\nprecision highp float;precision highp sampler2D;\n';
  var FULL = HEAD + 'void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}';
  var NOISE = 'float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}' +
    'float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}';

  // 一滴糖漿：水滴形，可以拉長、可以長出不規則的指狀邊
  var DROP_V = HEAD + 'layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec2 c;uniform vec2 uRes;out vec2 q;flat out vec4 k;flat out vec2 e;' +
    'void main(){vec2 s=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;float m=a.w*(1.+c.x*1.6)+1.;q=vec2(s.x*(m+a.z*.5)-a.z*.5,s.y*m);vec2 d=b.xy,p=a.xy+d*q.x+vec2(-d.y,d.x)*q.y;k=vec4(a.z,a.w,b.zw);e=c;gl_Position=vec4(p/uRes*2.-1.,0,1);}';
  var DROP_F = HEAD + NOISE + 'in vec2 q;flat in vec4 k;flat in vec2 e;out vec4 o;' +
    'void main(){float t=clamp(-q.x/max(k.x,.001),0.,1.),r=k.y*mix(1.,e.y<.5?.62:.16,pow(t,e.y<.5?1.:.55-.3*k.w*step(1.5,e.y)*step(e.y,2.5))*step(.5,k.x));vec2 d=q+vec2(t*k.x,0.);float l=length(d);' +
    'if(e.x>0.){float w=atan(d.y,d.x);vec2 z=vec2(cos(w),sin(w));float n=vn(z*2.1+k.w*17.),f=vn(z*5.3+k.w*31.);r*=1.+e.x*(.7*(n-.5)+1.25*pow(f,3.));}' +
    'float u=l/r;if(u>1.)discard;float h=k.z*pow(1.-u*u,.7);o=e.y>.5&&e.y<1.5?vec4(0,0,h,0):e.y>1.5&&e.y<2.5?vec4(0,h,0,0):vec4(h,0,0,0);}';

  // 牆面：r 圓鈕凸起、g 流動快慢、b 前緣要積多厚才會往下衝
  var LAND_F = HEAD + NOISE + 'uniform float uS;uniform vec3 uDisc[12];uniform int uN;out vec4 o;' +
    'void main(){vec2 p=gl_FragCoord.xy*uS;float r=0.;for(int i=0;i<uN;i++)r=max(r,1.-smoothstep(uDisc[i].z-7.,uDisc[i].z+3.,distance(p,uDisc[i].xy)));' +
    'o=vec4(r,.35+1.3*vn(vec2(p.x/19.,p.y/420.+3.))*(.7+.6*vn(p/vec2(47.,150.)+9.)),.45+1.1*vn(vec2(p.x/13.+40.,p.y/70.)),1);}';

  // 爆炸波：r 是每一點第幾秒被淹到（邊緣有長短不一的指狀噴流），g 是淹多厚（從中心往外甩的紋路）
  var WAVE_F = HEAD + NOISE + 'uniform float uS,uUnit;uniform vec2 uC;out vec4 o;void main(){vec2 p=gl_FragCoord.xy*uS,d=p-uC;float r=length(d),a=atan(d.y,d.x);vec2 z=d/max(r,1.);' +
    'float f=vn(z*4.5+11.)*.5+vn(z*12.+31.)*.3+vn(z*27.+5.)*.2;float t=.03+r/(2500.*uUnit)+.20*(1.-f)*smoothstep(0.,240.,r)+.05*vn(p/46.);' +
    'float k=vn(vec2(f*9.+a*7.,r/(330.*uUnit)));k=pow(k,2.6)*1.5+pow(vn(p/(120.*uUnit)+7.),4.)*2.1;o=vec4(t,.27+k*mix(1.,.62,smoothstep(200.,1500.,r)),0,1);}';

  // 流動：越厚流越快，太薄的黏住，前緣沒積夠就停著，所以會自己長出一條一條的滴痕。b 記上一步的彎曲程度，當作表面張力，把邊緣收圓
  var FLOW_F = HEAD + NOISE + 'uniform sampler2D uH,uL,uW;uniform float uSub,uG,uHold,uPin,uDry,uSrc,uT,uS,uWet;out vec4 o;ivec2 M;' +
    'vec4 H(ivec2 p){return texelFetch(uH,clamp(p,ivec2(0),M),0);}vec4 L(ivec2 p){return texelFetch(uL,clamp(p,ivec2(0),M),0);}' +
    'float down(vec4 a,vec4 b,vec4 A,vec4 B){float f=max(a.r-uHold,0.),v=uG*A.g*f*f*max(0.,1.+2.6*(A.r-B.r));float w=max(smoothstep(.02,.14,b.r),smoothstep(uPin*B.b*.7,uPin*B.b*1.2,a.r));' +
    ' float m=min(a.r,b.r)+.12*max(a.r,b.r);return f*min(v,.27)*w+clamp(min(.05*m,.05)*(a.r-b.r)+min(.08*m,.014)*(a.b-b.b),-.08*b.r,.08*a.r)*w;}' +
    'float side(vec4 a,vec4 b,vec4 A,vec4 B){float d=(a.r+A.r)-(b.r+B.r),s=d>0.?a.r:b.r,t=d>0.?b.r:a.r,w=max(smoothstep(.02,.14,t),smoothstep(uPin,uPin*2.4,s)),m=min(a.r,b.r)+.12*max(a.r,b.r);' +
    ' return clamp(min(.07*m,.07)*d+min(.08*m,.014)*(a.b-b.b),-.1*max(b.r-uHold*.85,0.),.1*max(a.r-uHold*.85,0.))*w;}' +
    'void main(){ivec2 p=ivec2(gl_FragCoord.xy);M=textureSize(uH,0)-1;ivec2 X=ivec2(1,0),Y=ivec2(0,1);vec4 c=H(p),l=L(p),u=H(p-Y),d=H(p+Y),a=H(p-X),b=H(p+X);' +
    'float n=c.r-down(c,d,l,L(p+Y));if(p.y>0)n+=down(u,c,L(p-Y),l);if(p.x>0)n+=side(a,c,L(p-X),l);if(p.x<M.x)n-=side(c,b,l,L(p+X));' +
    'if(uSrc>0.&&p.y<14){float x=gl_FragCoord.x*uS;float z=vn(vec2(x/83.,2.))*.6+vn(vec2(x/29.,8.))*.4;n+=uSrc*.36*(1.-float(p.y)/14.)*smoothstep(.56,.74,z);}' +
    'if(uT<4.){vec2 w=texelFetch(uW,p,0).rg;n+=w.g*uSub/.11*step(w.r,uT)*step(uT,w.r+.11);}' +
    'n=clamp(n-uDry,0.,3.);o=vec4(n,max(c.g*uWet-.0002,smoothstep(.03,.2,n)),4.*c.r-u.r-d.r-a.r-b.r,1);}';

  // 整理：抹順厚度、算出坡度，打光時就不用重算。空中的水滴疊在一起時先壓一下，才不會厚到離譜
  var PREP_F = HEAD + 'uniform sampler2D uH,uX;uniform float uS,uAiry;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),M=textureSize(uH,0)-1;vec4 t=vec4(0);vec2 g=vec2(0);float W=0.;' +
    'int R=int(24./uS);float in2=min(texelFetch(uH,clamp(p-ivec2(R,0),ivec2(0),M),0).r,texelFetch(uH,clamp(p+ivec2(R,0),ivec2(0),M),0).r),lone=1.-.3*smoothstep(.04,.2,in2);' + // 左右都是糖漿時，滴頭融進去不凸出來
    'for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec4 v=texelFetch(uH,clamp(p+ivec2(x,y),ivec2(0),M),0);if(uAiry>.5)v.r=2.*v.r/(v.r+.9);else{float X=texelFetch(uX,clamp(p+ivec2(x,y),ivec2(0),M),0).g;v.r+=X*lone*exp(-1.1*max(0.,v.r-.3));}float w=exp(-float(x*x+y*y)*.52);t+=v*w;g+=vec2(x,y)*v.r*w;W+=w;}t/=W;g/=W;' +
    'o=vec4(t.r,g/(.94*uS),uAiry>.5?t.b:t.g);}';

  // 打光
  var LOOK_F = HEAD + NOISE + 'uniform sampler2D uWall,uAir,uChar,uPuff;uniform vec2 uRes;uniform float uBase,uPx,uLod,uT,uLevel,uShow,uSwell,uShake,uFade,uAcid;uniform vec4 uBox;uniform vec2 uSq;out vec4 o;' +
    'const vec3 DEEP=vec3(.015,.17,.78),MID=vec3(.04,.45,1.),LITE=vec3(.27,.76,1.),INK=vec3(.01,.06,.30);' +
    'vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}' +
    'float pane(vec2 p,vec2 b,float r,float s){vec2 q=abs(p)-b+r;return 1.-smoothstep(-s,s,length(max(q,0.))+min(max(q.x,q.y),0.)-r);}' +
    'vec3 lit(float th,vec2 m){vec3 LITE=mix(LITE,vec3(.80,1.,.16),uAcid),MID=mix(MID,vec3(.30,.84,.06),uAcid),DEEP=mix(DEEP,vec3(.01,.40,.10),uAcid),INK=mix(INK,vec3(.0,.15,.05),uAcid);float k=1.-exp(-th*1.5);vec3 c=mix(LITE,MID,smoothstep(0.,.42,k));c=mix(c,DEEP,smoothstep(.4,1.,k)*.85);' +
    ' float g=dot(m,vec2(.56,.83));c+=mix(vec3(.06,.44,.42),vec3(.46,.38,.02),uAcid)*smoothstep(.12,.85,g)*.85;c*=1.-.4*smoothstep(.15,.85,-g);' +
    ' c=mix(c,INK,smoothstep(.74,.98,length(m))*.62*(1.-smoothstep(.1,.8,g)*.7));' +
    ' float s=pane(m-vec2(-.40,-.34),vec2(.105,.33),.1,.035);s+=.32*pane(m-vec2(.60,-.12),vec2(.028,.42),.028,.03);s+=.55*pane(m-vec2(-.12,-.72),vec2(.05,.05),.05,.03);' +
    ' return mix(c,vec3(.95,.985,1.),clamp(s,0.,1.));}' +
    'vec4 goo(float h,vec2 g){float e=h-.12,a=clamp(e/(length(g)*uPx+1e-4)+.5,0.,1.);if(a<=0.)return vec4(0);float t=max(e,0.);vec2 m=g*9./sqrt(t+.012);m=-m/sqrt(1.+dot(m,m));' +
    ' float k=1.-exp(-t*2.2);a*=mix(.80,.975,k);return vec4(lit(t,m)*a,a);}' +
    'void main(){vec2 p=vec2(gl_FragCoord.x*uPx,uBase-gl_FragCoord.y*uPx),uv=p/uRes;' +
    'vec4 w=texture(uWall,uv),big=textureLod(uWall,uv,3.);w.gb+=big.gb*1.15;' +
    'vec2 so=vec2(5.,8.)/uRes;float sh=(textureLod(uWall,uv-so,1.).r+textureLod(uWall,uv-so*1.7,2.).r)*.5;sh=smoothstep(.05,.5,sh)*.30;vec3 dk=mix(vec3(.01,.12,.42),vec3(.05,.16,.02),uAcid);vec4 c=vec4(dk*sh,sh);' +
    'float f=smoothstep(.15,1.,w.a)*.2;c=over(vec4(mix(vec3(.25,.62,1.),vec3(.70,.90,.20),uAcid)*f,f),c);' + // 流過的地方留下一層薄薄的濕痕
    'c=over(goo(w.r,w.gb),c);' +
    // 角色：吹氣球一樣脹大，藍色從腳底漲上來
    'if(uShow>0.){vec2 b=uBox.xy+uBox.zw*vec2(.5,1.),r=(p-b)/uSq;vec2 ctr=vec2(0.,-.5)*uBox.zw;vec2 d=r-ctr;float R=length(d)/uBox.w;float an=atan(d.y,d.x);' +
    ' float S=1.+(uSwell-1.)*mix(1.18,.72,smoothstep(.1,.75,R))+uShake*(.022*sin(an*7.+uT*41.)+.016*sin(an*4.-uT*33.));d/=S;' +
    ' vec2 u=(d+ctr)/uBox.zw+vec2(.5,1.);if(all(greaterThan(u,vec2(.002)))&&all(lessThan(u,vec2(.998)))){float cut=clamp((1.-u.y)/mix(.2,.09,uLevel),0.,1.);' +
    '  vec4 t=textureLod(uChar,u,uLod);t*=cut;' +
    '  vec4 z=texture(uPuff,u);float line=1.04-uLevel*1.16+.016*sin(u.x*21.+uT*9.)+.012*sin(u.x*37.-uT*13.),on=smoothstep(line-.004,line+.004,u.y);' +
    '  vec2 g=z.gb/uBox.zw*(1.+.0*uSwell);vec2 m=g*uBox.z*.115;m+=.05*vec2(sin(u.y*38.+uT*17.),cos(u.x*33.+uT*15.))*uLevel;m=-m/sqrt(1.+dot(m,m));' +
    '  float lum=dot(t.rgb,vec3(.3,.59,.11))/max(t.a,.01);vec3 j=lit(.07+z.r*.30+(1.-lum)*.22,m);j=mix(j,INK,smoothstep(.30,.05,lum)*.62);j+=vec3(.10,.20,.14)*smoothstep(.55,.95,lum);' +
    '  for(int i=0;i<2;i++){float G=i==0?11.:19.;vec2 b=vec2(u.x,u.y*.79+uT*(i==0?.34:.21))*G,B=floor(b);float R=hs(B+float(i)*7.);vec2 e=fract(b)-.5-vec2(R-.5,hs(B+3.)-.5)*.5;float E=length(e),K=.07+.16*R;j+=step(.45,R)*(.42*smoothstep(K,K-.03,E)*smoothstep(K-.13,K,E)+.7*smoothstep(.05,.02,length(e+K*.38)));}' +
    '  float edge=exp(-abs(u.y-line)*70.)*step(line,u.y);j+=edge*vec3(.3,.5,.4);' +
    '  vec4 y=vec4(mix(t.rgb/max(t.a,.01),j,mix(.86,.95,uLevel))*t.a,t.a);t=mix(t,y,on);c=over(t*uShow,c);}}' +
    'vec4 q=texture(uAir,uv);float as=smoothstep(.04,.6,q.a)*.24;c=over(vec4(dk*as,as),c);c=over(goo(q.r,q.gb),c);o=c*uFade;}';

  /* ---------- 小工具 ---------- */
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function keys(t, list) { // 照關鍵格補間：[秒, 值, 秒, 值…]
    for (var i = 2; i < list.length; i += 2) if (t < list[i]) return list[i - 1] + (list[i + 1] - list[i - 1]) * ease((t - list[i - 2]) / (list[i] - list[i - 2]));
    return list[list.length - 1];
  }

  /* ---------- 顯示卡 ---------- */
  function Engine() {
    var canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;left:0;z-index:55;pointer-events:none;max-width:none';
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    function program(v, f) {
      var p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, v)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
      var at = {}; return { p: p, u: function (n) { return n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n)); } };
    }
    var P = { drop: program(DROP_V, DROP_F), land: program(FULL, LAND_F), wave: program(FULL, WAVE_F), flow: program(FULL, FLOW_F), prep: program(FULL, PREP_F), look: program(FULL, LOOK_F) };
    var vao = gl.createVertexArray(), none = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(1400 * 10);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    [[0, 4, 0], [1, 4, 16], [2, 2, 32]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 40, a[2]); gl.vertexAttribDivisor(a[0], 1); });
    function target(w, h, mips) {
      var t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips || 1, gl.RGBA16F, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      return { t: t, f: f, w: w, h: h };
    }
    function bind(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
    function draw(p, to, inputs) { // 整張畫一次
      gl.useProgram(p.p); gl.bindVertexArray(none); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h);
      inputs.forEach(function (i, n) { bind(n, i[1]); gl.uniform1i(p.u(i[0]), n); });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return { make: function (f) { return program(FULL, HEAD + NOISE + f); }, canvas: canvas, gl: gl, P: P, target: target, bind: bind, draw: draw, vao: vao, none: none, buf: buf, data: data };
  }

  /* 角色圖和「吹氣」後的厚度：在輪廓裡解一次薄膜方程式，中間鼓、邊緣薄，像真的氣球 */
  function portrait(E, img) {
    var gl = E.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function inflate(E, img) {
    var W = 176, H = 138, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    var a = g.getImageData(0, 0, W, H).data, u = new Float32Array(W * H), i, x, y, k, inside = [];
    for (y = 1; y < H - 1; y++) for (x = 1; x < W - 1; x++) if (a[(y * W + x) * 4 + 3] > 128) inside.push(y * W + x);
    for (k = 0; k < 90; k++) for (i = 0; i < inside.length; i++) { var n = inside[k & 1 ? inside.length - 1 - i : i]; u[n] += 1.8 * ((u[n - 1] + u[n + 1] + u[n - W] + (n + W < W * (H - 1) ? u[n + W] : u[n]) + 1) / 4 - u[n]); }
    var top = 0; for (i = 0; i < u.length; i++) { u[i] = Math.sqrt(Math.max(0, u[i])); top = Math.max(top, u[i]); }
    var out = new Float32Array(W * H * 4), at = function (X, Y) { return u[clamp(Y, 0, H - 1) * W + clamp(X, 0, W - 1)] / top; };
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { // 存厚度和坡度
      i = (y * W + x) * 4; out[i] = (at(x, y) * 4 + 2 * (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) + at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1)) / 16;
      out[i + 1] = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8 * W;
      out[i + 2] = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8 * H; out[i + 3] = 1;
    }
    var gl = E.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.FLOAT, out);
    ['MIN_FILTER', 'MAG_FILTER'].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + f], gl.LINEAR); });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t: t, pick: function () { var n = inside[Math.floor(Math.random() * inside.length)]; return [(n % W + .5) / W, (Math.floor(n / W) + .5) / H, u[n] / top]; } };
  }

  /* ---------- 演出 ---------- */
  var E = null, art = null, live = null, tried = false, booms = 0, gone = false; // booms：這次停留在頁面上爆了幾次；gone：被酸溶掉了
  function warm(sad, calm) { // 先把顯示卡準備好，第十下才不會卡
    if (E && booms === 2 && window.Acid) Acid.load(E); // 下一次是第三次
    if (tried) return; tried = true;
    try { E = Engine(); } catch (e) { E = null; }
    if (!E) return;
    E.canvas.addEventListener('webglcontextlost', function () { stop(); E = null; });
    Promise.all([sad, calm].map(function (s) { var i = new Image(); i.src = s; return i.decode().then(function () { return i; }); })).then(function (im) {
      if (E) art = { w: im[0].naturalWidth, puff: inflate(E, im[0]), sad: portrait(E, im[0]), calm: portrait(E, im[1]) };
    }).catch(function () { art = null; }); // 直接雙擊檔案開啟時，瀏覽器不准讀圖，就不演
  }

  function pop(el, done) {
    if (!E || !art || live) return false;
    var gl = E.gl, P = E.P, page = document.documentElement, W = page.clientWidth, view = innerHeight, y0 = scrollY;
    var H = Math.max(view, page.scrollHeight), S = Math.max(2, Math.sqrt(W * H / (matchMedia('(pointer: coarse)').matches ? 450000 : 900000))), w = Math.ceil(W / S), h = Math.ceil(H / S); S = W / w; // 整份網頁都算，不是只有看得到的地方
    var tall = Math.min(H, Math.round(view * 1.5)), base = 0; // 畫布比視窗高半個畫面，捲動超出時再整塊移過去
    var dpr = Math.min(devicePixelRatio || 1, 2), sharp = Math.min(dpr, Math.sqrt(4.2e6 / (W * view))), slow = 0, rate = 7;
    var c = E.canvas; c.style.width = W + 'px'; c.style.height = tall + 'px';
    function size() { c.width = Math.round(W * sharp); c.height = Math.round(tall * sharp); }
    function follow() { var gap = scrollY - base; if (gap < 0 && base > 0 || gap + view > tall && base + tall < H) base = clamp(Math.round(scrollY - (tall - view) / 2), 0, H - tall); c.style.top = base + 'px'; }
    follow();
    size(); document.body.appendChild(c);
    var A = E.target(w, h), B = E.target(w, h), wall = E.target(w, h, 4), air = E.target(w, h), airy = E.target(w, h), land = E.target(w, h), wave = E.target(w, h);
    var puffed = parseFloat(el.style.scale) || 1; el.getAnimations().forEach(function (a) { if (a.id === 'cry') a.cancel(); }); el.style.scale = ''; // 接著哭到脹起來的大小繼續
    var r = el.getBoundingClientRect(), box = [r.left, r.top + y0, r.width, r.height], cx = box[0] + box[2] * .5, cy = box[1] + box[3] * .47;
    var unit = clamp(Math.sqrt(W * view) / 1000, .5, 1.45), t0 = 0, last = 0, clock = 0, boomed = false, born = false, drops = [], heads = [], owed = 0, chirp = 2.6, raf = 0;
    var acid = booms === 2 && window.Acid ? Acid.begin(E, { W: W, H: H, S: S, w: w, h: h, unit: unit }) : null, seen;

    // 圓鈕會擋住糖漿
    var discs = []; document.querySelectorAll('.platforms a').forEach(function (a) { var b = a.getBoundingClientRect(); if (discs.length < 36) discs.push(b.left + b.width / 2, b.top + y0 + b.height / 2, b.width / 2); });
    gl.useProgram(P.land.p); gl.uniform1f(P.land.u('uS'), S); gl.uniform1i(P.land.u('uN'), discs.length / 3); if (discs.length) gl.uniform3fv(P.land.u('uDisc'), discs); E.draw(P.land, land, []);
    gl.useProgram(P.wave.p); gl.uniform1f(P.wave.u('uS'), S); gl.uniform1f(P.wave.u('uUnit'), unit); gl.uniform2f(P.wave.u('uC'), cx, cy); E.draw(P.wave, wave, []);

    function launch(x, y, tx, ty, rad, fly, lift, lobe, wait) { // 從角色身上飛到牆上的一點
      var dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1;
      drops.push({ x: x, y: y, tx: tx, ty: ty, r: rad, fly: fly, z: lift, lobe: lobe, t: -(wait || 0), ux: dx / d, uy: dy / d, d: d, seed: Math.random(), hit: 0 });
    }
    function explode() {
      var i, j, p, a, far = Math.hypot(Math.max(cx, W - cx), Math.max(cy - y0, y0 + view - cy));
      for (i = 0; i < 68; i++) { // 身體：整個輪廓散成一塊一塊，一半留在原地成為中間那一大灘
        p = art.puff.pick(); var x = box[0] + box[2] * (.5 + (p[0] - .5) * 1.34), y = box[1] + box[3] * (.5 + (p[1] - .5) * 1.34), k = i % 2 ? rand(-.55, .05) : rand(.1, 1.1);
        launch(x, y, x + (x - cx) * k + rand(-24, 24), y + (y - cy) * k + rand(-20, 30), unit * rand(24, 50) * (.5 + p[2] * .6), rand(.11, .3), rand(30, 130), i % 3 ? rand(.25, .7) : 0);
      }
      for (i = 0; i < 17; i++) { // 放射狀的噴痕：一串由大到小的滴，微微彎
        a = (i + rand(-.42, .42)) / 17 * Math.PI * 2; var reach = far * rand(.3, 1), n = Math.round(rand(5, 10)), big = rand(12, 27) * unit, bend = rand(-.16, .16);
        for (j = 1; j <= n; j++) { var q = Math.pow(j / n, .8), b = a + bend * q * q + rand(-.03, .03), dd = box[2] * .26 + reach * q; launch(cx + Math.cos(b) * box[2] * .2, cy + Math.sin(b) * box[3] * .2, cx + Math.cos(b) * dd, cy + Math.sin(b) * dd, big * (1.08 - q * .75) * rand(.45, 1.2), .13 + dd / 2300 + rand(0, .06), 50 + dd * .18, 0, rand(0, .04)); }
      }
      var cols = Math.max(4, Math.round(W / (118 * unit))), rows = Math.max(5, Math.round(view / (118 * unit)));
      for (i = 0; i < cols; i++) for (j = 0; j < rows; j++) { // 平均灑滿整頁，大小差很多
        var X = (i + Math.random()) * W / cols, Y = y0 + (j + Math.random()) * view / rows, D = Math.hypot(X - cx, Y - cy), m = Math.pow(Math.random(), 2.6);
        launch(cx + (X - cx) * .12, cy + (Y - cy) * .12, X, Y, unit * (4 + 28 * m), .14 + D / 2000 + rand(0, .1), 60 + D * .22, m > .3 ? rand(.2, .6) : 0, rand(0, .06));
      }
      for (i = 0; i < 10; i++) { // 幾團特別大的，落在遠處
        a = (i + Math.random()) / 10 * Math.PI * 2; var e = far * rand(.4, .95), gx = clamp(cx + Math.cos(a) * e, 20, W - 20), gy = clamp(cy + Math.sin(a) * e, y0 + 10, y0 + view * .8);
        launch(cx, cy, gx, gy, unit * rand(36, 60), .22 + Math.hypot(gx - cx, gy - cy) / 1900, 240, rand(.6, 1), rand(0, .06));
      }
      for (i = 0; i < Math.round(W / (60 * unit)); i++) drool(rand(0, W), y0 - 30, unit * (8 + 24 * Math.pow(Math.random(), 1.7)), unit * rand(120, 620) * (Math.random() < .3 ? 1.5 : 1), rand(.4, 2.4)); // 噴上天花板的，從頁面最上緣滴下來
      for (i = 0; i < Math.round(W * H / (62000 * unit * unit)) && i < 220; i++) { x = rand(0, W); y = rand(0, H); drool(x, y, unit * (7 + 21 * Math.pow(Math.random(), 1.9)), unit * rand(160, 640), Math.hypot(x - cx, y - cy) / (2500 * unit) + rand(.3, 1.6)); } // 整頁都有
      booms++; if (acid) gone = true; Dye.sfx('nuke'); jolt();
    }
    function jolt() { // 整頁被震一下（只往左和上下，往右會把頁面撐寬），圓鈕和標題被推開再彈回來
      var main = document.getElementById('main'), m = [{ translate: '0 0' }];
      for (var i = 0; i < 16; i++) { var amp = Math.pow(1 - i / 16, 1.6); m.push({ translate: (i % 2 ? 0 : -26) * amp + 'px ' + (i % 3 - 1) * 13 * amp + 'px' }); }
      m.push({ translate: '0 0' }); main.animate(m, { duration: 1150, easing: 'linear', id: 'syrup' });
      document.querySelectorAll('.platforms li, .community h1').forEach(function (n) {
        var b = n.getBoundingClientRect(), dx = b.left + b.width / 2 - cx, dy = b.top + b.height / 2 - (cy - scrollY), d = Math.hypot(dx, dy) || 1, f = 130 * unit * Math.exp(-d / 620);
        n.animate([{ translate: '0 0', rotate: '0deg' }, { translate: dx / d * f + 'px ' + dy / d * f + 'px', rotate: dx / d * f * .16 + 'deg', offset: .13, easing: 'ease-in-out' }, { translate: -dx / d * f * .22 + 'px ' + -dy / d * f * .22 + 'px', rotate: -dx / d * f * .05 + 'deg', offset: .5, easing: 'ease-in-out' }, { translate: dx / d * f * .06 + 'px ' + dy / d * f * .06 + 'px', rotate: '0deg', offset: .76, easing: 'ease-in-out' }, { translate: '0 0', rotate: '0deg' }], { duration: 1100, delay: d / 4, id: 'syrup' });
      });
    }

    var n = 0;
    function put(x, y, len, rad, ux, uy, amp, seed, lobe, shade) { if (n >= 1400) return; E.data.set([x, y, len, rad, ux, uy, amp, seed, lobe, shade], n++ * 10); }
    function flush(to, clear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, w, h); if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      if (!n) return;
      gl.useProgram(P.drop.p); gl.uniform2f(P.drop.u('uRes'), w * S, h * S); gl.bindVertexArray(E.vao); gl.bindBuffer(gl.ARRAY_BUFFER, E.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, E.data, 0, n * 10);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); n = 0;
    }
    function ooze(d) { // 一灘糖漿下緣擠出幾顆往下滑的圓滴
      var many = d.r > 40 * unit ? 2 : d.r > 20 * unit ? 1 : 0;
      if (Math.hypot(d.tx - cx, d.ty - cy) < box[2] * .33 && Math.random() < .68) many = 0; // 中間那一大灘自己會流
      for (var i = 0; i < many; i++) drool(d.tx + d.r * rand(-.75, .75), d.ty + d.r * rand(0, .5), clamp(d.r * rand(.28, .5), 7 * unit, 24 * unit), d.r * rand(5, 12) + 60 * unit, rand(.1, 1));
    }
    function drool(x, y, rad, len, wait) { heads.push({ x: x, y0: y, y: y, r: rad, len: len, v: unit * rand(150, 330) + rad * 9, t: -wait, turn: rand(0, 7), out: 0 }); }
    function slide(a, dt, t) { // 一開始快，越滑越慢，偶爾頓一下；最後整條流光
      a.on = false; a.t += dt; if (a.t < 0 || a.y > H + 60) return;
      var q = Math.max(0, a.t + .16 * Math.sin(a.t * 3.1 + a.turn) - .16 * Math.sin(a.turn)); if (t > DRAIN - .3) a.out += (260 + 1500 * (t - DRAIN + .3)) * dt * unit;
      if (acid && a.t > .9) a.out += (110 + 760 * (a.t - .9)) * dt * unit; // 酸滴不會停在牆上，一路往下掉
      var y = Math.max(a.y, a.y0 + a.len * (1 - Math.exp(-q * a.v / a.len)) + a.out), go = y - a.y, x = a.x + Math.sin(y / 37 + a.turn) * a.r * .16, grow = ease(a.t / .35); a.on = true; a.x1 = x; a.g = grow; a.k = a.r * (1.12 - .2 * ease((t - DRAIN) / .8)) * (.5 + .5 * grow);
      if (go > 0 && t < DRAIN) put(x, y - go * .5, go, a.r * .86, 0, 1, Math.min(.55, .55 * go / (a.r * .9)), 0, 0, 0);
      a.y = y; a.fast = acid ? clamp(go / dt / (170 * unit), 0, 5) : 0;
    }
    function step(dt, t) { // 飛行中的先算，落地的印到牆上
      var i, d, u, k;
      drops.forEach(function (d) { d.t += dt; });
      for (i = 0; i < drops.length; i++) { d = drops[i]; if (d.t >= d.fly && d.hit < 5) { d.hit++; k = d.hit / 5; put(d.tx, d.ty, Math.min(d.d * .16, d.r * 1.3) * k * (d.lobe > .6 ? .4 : 1), d.r * (.7 + .62 * k), d.ux, d.uy, .2 * clamp(Math.sqrt(d.r / 24), .6, 1.45), d.seed, d.lobe, 0); if (d.hit === 1 && t < 2) ooze(d); } }
      if (acid && t > 1.7 && Math.random() < dt * 12) drool(rand(0, W), scrollY + rand(-.1, .55) * view, unit * rand(7, 24), unit * rand(300, 900), 0); // 酸一直往下滴
      heads.forEach(function (a) { slide(a, dt, t); });
      flush(A); drops = drops.filter(function (d) { return d.hit < 5; });
      heads.forEach(function (a) { if (a.on) put(a.x1, a.y, a.r * (2.4 + a.fast) * a.g, a.k, 0, 1, 1.05 * a.g, acid ? 1 : 0, 0, 2); });
      for (i = 0; i < drops.length; i++) {
        d = drops[i]; if (d.t < 0 || d.t >= d.fly) continue; u = d.t / d.fly; k = 1 - Math.pow(1 - u, 1.7); var arc = 4 * u * (1 - u), z = d.z * arc, x = d.x + (d.tx - d.x) * k, y = d.y + (d.ty - d.y) * k - z * .22, big = 1 + z / 420, len = Math.min(d.d * .3, d.r * 6) * (1 - u) * Math.min(1, u * 6) + d.r * .8;
        put(x, y, len, d.r * big, d.ux, d.uy, 1.1, d.seed, 0, 3); put(x + z * .3 + 4, y + z * .5 + 7, len, d.r * big * 1.2, d.ux, d.uy, .8, d.seed, 0, 1);
      }
      if (t > REBORN && t < REBORN + .42) { u = (t - REBORN) / .42; put(cx, y0 - 60 + (box[1] + box[3] * .9 - y0 + 60) * u * u, 90 * unit * (.4 + u), 27 * unit, 0, 1, 1.2, .3, 0, 3); } // 滴回來的那一滴
      flush(air, true);
    }
    function flow(t, times, dt) {
      var out = ease((t - DRAIN) / 1.6), k = 330 / S / 60 / rate * (1 + 4 * out);
      gl.useProgram(P.flow.p); var u = P.flow.u; gl.uniform1f(u('uG'), k); gl.uniform1f(u('uHold'), .3 * (1 - ease((t - 3.9) / 1.7))); gl.uniform1f(u('uPin'), .8 * (1 - out)); gl.uniform1f(u('uDry'), t < 3.9 ? 0 : .0013 * out); gl.uniform1f(u('uSrc'), t > .3 && t < 3.4 ? .05 * ease((t - .3) / .4) * ease((3.4 - t) / .9) : 0); gl.uniform1f(u('uS'), S); gl.uniform1f(u('uSub'), dt / Math.max(1, times)); gl.uniform1f(u('uWet'), t > DRAIN ? .9975 : .9997);
      for (var i = 0; i < times; i++) { gl.useProgram(P.flow.p); gl.uniform1f(u('uT'), t - dt + dt * (i + .5) / times); E.draw(P.flow, B, [['uH', A.t], ['uL', land.t], ['uW', wave.t]]); var x = A; A = B; B = x; }
    }
    function frameBox() { follow(); var top = clamp((scrollY - base) / tall, 0, 1), end = clamp((scrollY + innerHeight - base) / tall, 0, 1); return seen = { base: base + tall, px: W / c.width, y: Math.floor(c.height * (1 - end)), h: Math.ceil(c.height * (end - top)) + 1 }; }
    function look(v) {
      follow(); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.max(0, Math.floor((scrollY - 60) / S)), w, Math.ceil((view + 120) / S) + 1);
      gl.useProgram(P.prep.p); gl.uniform1f(P.prep.u('uS'), S); gl.uniform1f(P.prep.u('uAiry'), 0); E.draw(P.prep, wall, [['uH', A.t], ['uX', air.t]]); gl.uniform1f(P.prep.u('uAiry'), 1); E.draw(P.prep, airy, [['uH', air.t], ['uX', land.t]]); gl.disable(gl.SCISSOR_TEST);
      E.bind(0, wall.t); gl.generateMipmap(gl.TEXTURE_2D);
      var u = P.look.u, px = W / c.width; frameBox();
      gl.useProgram(P.look.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, c.width, c.height); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, seen.y, c.width, seen.h); // 只畫看得到的部分
      gl.uniform2f(u('uRes'), W, H); gl.uniform1f(u('uBase'), base + tall); gl.uniform1f(u('uPx'), px); gl.uniform1f(u('uLod'), Math.max(0, Math.log2(art.w / box[2] * px))); gl.uniform1f(u('uT'), v.t); gl.uniform1f(u('uLevel'), v.level); gl.uniform1f(u('uShow'), v.show); gl.uniform1f(u('uSwell'), v.swell); gl.uniform1f(u('uShake'), v.shake); gl.uniform1f(u('uFade'), v.fade); gl.uniform1f(u('uAcid'), v.acid); gl.uniform4fv(u('uBox'), box); gl.uniform2f(u('uSq'), v.sx, v.sy);
      [['uWall', wall.t], ['uAir', airy.t], ['uChar', v.art], ['uPuff', art.puff.t]].forEach(function (i, k) { E.bind(k, i[1]); gl.uniform1i(u(i[0]), k); });
      gl.bindVertexArray(E.none); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (!t0) { t0 = last = now; el.style.opacity = 0; }
      var gap = (now - last) / 1000, dt = Math.min(.034, gap); last = now; clock += dt;
      if (gap > .026 && gap < .2) { if (++slow > 12 && sharp > (dpr > 1 ? 1 : .65)) { sharp *= .78; rate = Math.max(4, rate - 1); slow = 0; size(); } } else if (slow) slow--; // 跑不動就先降解析度，不要掉格
      var t = clock - CHARGE, v = { t: clock, level: 0, show: 0, swell: 1, shake: 0, fade: 1, sx: 1, sy: 1, art: art.sad, acid: acid ? .42 * ease((clock - .45) / .55) + .58 * ease((t - .5) / 2) : 0 };
      if (t < 0) { // 憋氣、脹大、停一拍
        v.show = 1; v.swell = keys(clock, [0, puffed, .1, .93, .28, 1.09, .4, 1.04, .6, 1.2, .7, 1.14, .9, 1.35, CHARGE, 1.37]); v.level = ease((clock - .08) / .82);
        v.shake = clock > .98 ? 0 : keys(clock, [0, 0, .3, .35, .9, 1.5]); v.sx = 1 + .04 * Math.sin(clock * 16) * v.level * (clock > .98 ? 0 : 1); v.sy = 2 - v.sx;
      } else {
        if (!boomed) { boomed = true; explode(); }
        if (acid && t > Acid.END) return stop();
        if (acid && t > Acid.GONE) return acid.after(t, frameBox());
        var real = t; if (acid) t = Math.min(t, 3 + (t - 3) * .22); // 酸比較黏，不會流光
        owed += dt * 60 * rate; var times = Math.floor(owed); owed -= times;
        step(dt, t); flow(t, times, dt);
        if (acid) { if (acid.eat(real, dt, A, B)) { var x = A; A = B; B = x; } look(v); return acid.rot(real, wall, seen); }
        if (t > chirp && t < DRAIN + .6) { Dye.sfx('cry', Math.ceil(rand(0, 4))); chirp = t + rand(.35, .95); }
        var g = t - REBORN - .42;
        if (g > 0) { // 從一灘糖漿裡長回來，藍色退掉，若無其事
          if (!born) { born = true; done(); Dye.sfx('knock'); for (var i = 0; i < 26; i++) { var a = rand(-Math.PI, 0); launch(cx, box[1] + box[3] * .93, cx + Math.cos(a) * rand(60, 260) * unit, box[1] + box[3] * .95 + Math.sin(a) * rand(10, 120) * unit, unit * rand(3, 11), rand(.16, .34), 60, 0, 0); } }
          v.show = 1; v.art = art.calm; v.sy = keys(g, [0, .02, .2, 1.16, .34, .9, .48, 1.05, .62, .985, .76, 1]); v.sx = keys(g, [0, 1.35, .2, .88, .34, 1.08, .48, .97, .62, 1.01, .76, 1]);
          v.level = 1 - ease((g - .4) / .85); v.shake = .5 * (1 - ease(g / .8));
        }
        if (t > END - .45) { el.style.opacity = ''; v.fade = 1 - ease((t - END + .45) / .4); } // 換回真正的圖，畫布淡掉
        if (t > END) return stop();
      }
      look(v);
    }
    function clean() {
      cancelAnimationFrame(raf); c.remove(); el.style.opacity = ''; removeEventListener('keydown', esc); document.removeEventListener('dye-motion', stop); removeEventListener('resize', turned);
      [A, B, wall, air, airy, land, wave].forEach(function (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); });
      if (acid) acid.clean(); if (gone) el.style.visibility = 'hidden';
      document.getAnimations().forEach(function (a) { if (a.id === 'syrup') a.cancel(); }); done();
    }
    function esc(e) { if (e.key === 'Escape') { Dye.hush(); stop(); } }
    function turned() { if (page.clientWidth !== W) stop(); }
    addEventListener('keydown', esc); addEventListener('resize', turned); document.addEventListener('dye-motion', stop);
    live = clean; Dye.sfx('charge');
    raf = requestAnimationFrame(frame);
    return true;
  }
  function stop() { var c = live; live = null; if (c) c(); }

  function leave() { if (live) Dye.hush(); stop(); booms = 0; } // 離開頁面，重新算三次
  window.Syrup = { warm: warm, pop: pop, stop: stop, leave: leave, busy: function () { return !!live; }, gone: function () { return gone; } };
})();
