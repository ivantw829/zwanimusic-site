/* 「我要刪除投稿」結局的噴血。全部即時算，不是圖片也不是影片，所以每次都不一樣：
   1. 血從瞳孔噴向鏡頭，飛到一半變慢動作，再一口氣砸在螢幕玻璃上；之後隨心跳補噴三次，一次比一次弱。
   2. 玻璃上的血是一張「厚度圖」：越厚流得越快，薄的黏住不動，所以會自己長出一條條往下流的血痕（做法同官網社群頁的糖漿爆炸）。
   3. 打光：血會折射後面的眼睛、越厚越黑、表面反射燈光。
   顯示卡不支援時 make() 回傳 null，js/erase.js 會改用靜態圖片。 */
(function () {
  'use strict';
  var HEAD = '#version 300 es\nprecision highp float;precision highp sampler2D;\n';
  var FULL = HEAD + 'void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}';
  var NOISE = 'float hs(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}' +
    'float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}';

  /* 一滴血：頭圓尾細，尾巴朝來的方向；c.x 是濺開時邊緣長出指狀的程度，c.y 選寫到哪個欄位 */
  var DROP_V = HEAD + 'layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec2 c;uniform vec2 uRes;out vec2 q;flat out vec4 k;flat out vec2 e;' +
    'void main(){vec2 s=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;float m=a.w*(1.+c.x*1.9)+1.5;q=vec2(s.x*(m+a.z*.5)-a.z*.5,s.y*m);vec2 d=b.xy,p=a.xy+d*q.x+vec2(-d.y,d.x)*q.y;k=vec4(a.z,a.w,b.zw);e=c;gl_Position=vec4(p/uRes*2.-1.,0,1);}';
  var DROP_F = HEAD + NOISE + 'in vec2 q;flat in vec4 k;flat in vec2 e;out vec4 o;' +
    'void main(){float t=clamp(-q.x/max(k.x,.001),0.,1.),r=k.y*mix(1.,.13,pow(t,.62)*step(.5,k.x));r*=1.+.16*(vn(vec2(q.x/(k.y*1.7)+k.w*50.,k.w*9.))-.5);vec2 d=q+vec2(t*k.x,0.);float l=length(d);' +
    'if(e.x>0.){float w=atan(d.y,d.x);vec2 z=vec2(cos(w),sin(w));float n=vn(z*2.3+k.w*17.),f=vn(z*7.1+k.w*31.);r*=1.+e.x*(.7*(n-.5)+1.2*pow(f,4.));}' +
    'float u=l/r;if(u>1.)discard;float h=k.z*sqrt(1.-u*u);o=e.y>.5?vec4(0,h,0,0):vec4(h,0,0,0);}';

  var LAND_F = HEAD + NOISE + 'uniform float uS;out vec4 o;void main(){vec2 p=gl_FragCoord.xy*uS;o=vec4(0.,.3+1.4*vn(vec2(p.x/17.,p.y/380.+3.))*(.7+.6*vn(p/vec2(43.,150.)+9.)),.45+1.1*vn(vec2(p.x/11.+40.,p.y/64.)),1);}';

  /* 流動：越厚流越快，前緣沒積夠就停著；b 記上一步的彎曲程度，當作表面張力 */
  var FLOW_F = HEAD + 'uniform sampler2D uH,uL;uniform float uG,uHold,uPin;out vec4 o;ivec2 M;' +
    'vec4 H(ivec2 p){return texelFetch(uH,clamp(p,ivec2(0),M),0);}vec4 L(ivec2 p){return texelFetch(uL,clamp(p,ivec2(0),M),0);}' +
    'float down(vec4 a,vec4 b,vec4 A,vec4 B){float f=max(a.r-uHold,0.),v=uG*A.g*f*f;float w=max(smoothstep(.02,.14,b.r),smoothstep(uPin*B.b*.7,uPin*B.b*1.2,a.r));' +
    ' float m=min(a.r,b.r)+.12*max(a.r,b.r);return f*min(v,.27)*w+clamp(min(.05*m,.05)*(a.r-b.r)+min(.08*m,.014)*(a.b-b.b),-.08*b.r,.08*a.r)*w;}' +
    'float side(vec4 a,vec4 b){float d=a.r-b.r,s=max(a.r,b.r),t=min(a.r,b.r),w=max(smoothstep(.02,.14,t),smoothstep(uPin,uPin*2.4,s)),m=t+.12*s;' +
    ' return clamp(min(.07*m,.07)*d+min(.08*m,.014)*(a.b-b.b),-.1*max(b.r-uHold*.85,0.),.1*max(a.r-uHold*.85,0.))*w;}' +
    'void main(){ivec2 p=ivec2(gl_FragCoord.xy);M=textureSize(uH,0)-1;ivec2 X=ivec2(1,0),Y=ivec2(0,1);vec4 c=H(p),l=L(p),u=H(p-Y),d=H(p+Y),a=H(p-X),b=H(p+X);' +
    'float n=c.r-down(c,d,l,L(p+Y));if(p.y>0)n+=down(u,c,L(p-Y),l);if(p.x>0)n+=side(a,c);if(p.x<M.x)n-=side(c,b);n=clamp(n,0.,2.6);' +
    'o=vec4(n,max(c.g*.9998,smoothstep(.03,.2,n)),4.*c.r-u.r-d.r-a.r-b.r,1);}';

  /* 抹順厚度、算出坡度 */
  var PREP_F = HEAD + 'uniform sampler2D uH,uX;uniform float uS,uAiry;out vec4 o;void main(){ivec2 p=ivec2(gl_FragCoord.xy),M=textureSize(uH,0)-1;vec4 t=vec4(0);vec2 g=vec2(0);float W=0.;' +
    'for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ivec2 z=clamp(p+ivec2(x,y),ivec2(0),M);vec4 v=texelFetch(uH,z,0);if(uAiry>.5)v.r=2.1*v.r/(v.r+1.);else{float X=texelFetch(uX,z,0).g;v.r+=X*exp(-1.1*max(0.,v.r-.3));}' +
    'float w=exp(-float(x*x+y*y)*.5);t+=v*w;g+=vec2(x,y)*v.r*w;W+=w;}t/=W;g/=W;o=vec4(t.r,g/(.94*uS),t.g);}';

  var LOOK_F = HEAD + NOISE + 'uniform sampler2D uWall,uAir,uEye;uniform vec2 uRes,uC,uEyeS;uniform float uPx,uT,uRed,uSoft,uWarm,uRise;out vec4 o;' +
    /* 後面那隻眼睛：網點印刷，被震波推開，慢慢失焦 */
    'float eye1(vec2 p,float l){vec2 u=(p-uC)/uEyeS+.5;float in1=step(0.,u.x)*step(u.x,1.)*smoothstep(0.,.16,u.y)*smoothstep(1.,.84,u.y);return dot(textureLod(uEye,clamp(u,0.,1.),l).rgb,vec3(.33))*in1;}' +
    'vec3 back(vec2 p,float ex){vec2 d=p-uC;float r=length(d)/uRes.y,R=uT*2.6,w=exp(-pow((r-R)/.07,2.))*exp(-uT*2.2);p-=d/max(length(d),1.)*w*uRes.y*.055;' +
    ' float l=uSoft+ex,c=3.*(.3+uT*.25)*(1.+2.*w);vec2 k=normalize(d+.01)*c;float e=eye1(p,l);vec3 v=vec3(eye1(p+k,l),e,eye1(p-k,l));v=mix(v,vec3(e),.55);' +
    ' vec3 ink=vec3(.012,.006,.005),pale=v*vec3(.86,.82,.74),red=vec3(1.,.045,.022)*(e*.46+.012)*(.08+1.05*exp(-pow(r/.62,2.)));return ink+mix(pale,red,uRed);}' +
    /* 環境光：左上一盞長燈、右邊一條細燈、左邊燒片時的橘光 */
    'float box(vec2 p,vec2 c,vec2 b,float s){vec2 q=abs(p-c)-b;return 1.-smoothstep(0.,s,length(max(q,0.)));}' +
    'vec3 env(vec3 R){vec2 p=R.xy/(1.+max(R.z,0.));vec3 c=vec3(1.,.93,.86)*(1.5*box(p,vec2(-.34,-.38),vec2(.045,.15),.10)+.5*box(p,vec2(-.16,-.42),vec2(.006,.12),.03));' +
    ' c+=vec3(1.,.42,.28)*.55*box(p,vec2(.52,.05),vec2(.008,.30),.06);c+=vec3(1.,.36,.08)*uWarm*.55*smoothstep(-.1,-.75,p.x);c+=vec3(.30,.05,.04)*smoothstep(.2,.8,p.y)*.8;return c;}' +
    /* 血：w.r 厚度、w.gb 坡度 */
    'vec4 blood(vec2 p,float h,vec2 g,float bulge){float e=h-.10,a=clamp(e/(length(g)*uPx+1e-4)+.5,0.,1.);if(a<=0.)return vec4(0);float t=max(e,0.);' +
    ' vec2 rp=p/vec2(38.,64.)+vec2(0.,-uT*.05);vec2 rip=vec2(vn(rp+vec2(.7,0.))-vn(rp-vec2(.7,0.)),vn(rp+vec2(0.,.7))-vn(rp-vec2(0.,.7)));vec2 m=g*bulge/sqrt(t+.02)+rip*.42*smoothstep(.12,.6,t);float q=dot(m,m);vec3 N=normalize(vec3(-m,1.));vec2 off=-m/sqrt(1.+q);' +
    ' vec3 T=1.15*back(p+off*(14.+46.*t),1.2);vec3 ab=exp(-(t+.10)*vec3(3.4,8.,9.5));vec3 c=T*ab*1.25;' +
    ' float wrap=clamp(dot(N,normalize(vec3(-.42,-.55,.72)))*.62+.38,0.,1.),th=1.-exp(-t*2.4);vec3 deep=mix(vec3(.30,.007,.006),vec3(.026,.0006,.0015),smoothstep(.0,.42,t));c+=deep*wrap*th*1.05;' +
    ' float back1=clamp(dot(off,normalize(uC-p)),0.,1.);c+=vec3(.75,.028,.014)*pow(back1,2.)*exp(-t*1.6)*.42;' +
    ' c*=1.-.62*smoothstep(.55,.98,length(off));vec3 V=vec3(0,0,1),R=reflect(-V,N);float F=.035+.965*pow(1.-clamp(N.z,0.,1.),5.);c+=env(R)*(F+.42*smoothstep(.02,.3,t));return vec4(c*a,a);}' +
    'void main(){vec2 p=vec2(gl_FragCoord.x*uPx,uRes.y-gl_FragCoord.y*uPx),uv=p/uRes;vec3 c=back(p,0.);' +
    'vec4 w=texture(uWall,uv);vec2 so=vec2(6.,9.)/uRes;float sh=smoothstep(.04,.6,textureLod(uWall,uv-so,2.).r),as=smoothstep(.04,.6,textureLod(uAir,uv-so*2.6,3.).r);c*=1.-.45*sh;c*=1.-.35*as;' +
    'c*=mix(vec3(1),vec3(.72,.12,.10),smoothstep(.1,1.,w.a)*.55);' + /* 流過的地方留一層薄血膜 */
    'vec4 b=blood(p,w.r,w.gb,9.);c=c*(1.-b.a)+b.rgb;vec4 q=texture(uAir,uv);b=blood(p,q.r,q.gb,7.);c=c*(1.-b.a)+b.rgb;' +
    'float vg=length((uv-uC/uRes)*vec2(.95,.85));c*=1.-.72*smoothstep(.22,.82,vg);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./1.4));c+=(hs(gl_FragCoord.xy+floor(uT*24.)*17.)-.5)*.035;o=vec4(c*uRise,1.);}';

  function R(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

  function engine(canvas) {
    var gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }); /* 沒有顯示卡、只能用處理器硬算的電腦會太慢，直接用靜態圖 */
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
    gl.getExtension('OES_texture_float_linear');
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var bad = false;
    function program(v, f) {
      var p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, v)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) bad = true;
      var at = {}; return { p: p, u: function (n) { return n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n)); } };
    }
    var P = { drop: program(DROP_V, DROP_F), land: program(FULL, LAND_F), flow: program(FULL, FLOW_F), prep: program(FULL, PREP_F), look: program(FULL, LOOK_F) };
    if (bad) return null;
    var MAX = 4200, data = new Float32Array(MAX * 10), vao = gl.createVertexArray(), none = gl.createVertexArray(), buf = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    [[0, 4, 0], [1, 4, 16], [2, 2, 32]].forEach(function (a) { gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, 40, a[2]); gl.vertexAttribDivisor(a[0], 1); });
    function filters(mips) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    return {
      gl: gl, P: P, vao: vao, none: none, buf: buf, data: data, max: MAX,
      target: function (w, h, mips) {
        var t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips || 1, gl.RGBA16F, w, h); filters(mips);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t: t, f: f, w: w, h: h };
      },
      image: function (img) { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); filters(true); return t; },
      bind: function (n, t) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); },
      draw: function (p, to, inputs) {
        var me = this; gl.useProgram(p.p); gl.bindVertexArray(none); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
        inputs.forEach(function (i, n) { me.bind(n, i[1]); gl.uniform1i(p.u(i[0]), n); }); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  /* 慢動作：真實時間換成血的時間。噴出來 → 凝在半空 → 一口氣砸上來 */
  var SLAM = .86; /* 噴出後第幾秒全部砸到玻璃上，js/erase.js 用這個時間切掉聲音、燒黑左眼 */
  function warp(t) { return t < .15 ? t * 4.05 : t < .70 ? .6075 + (t - .15) * .17 : t < SLAM ? .701 + (t - .70) / (SLAM - .70) * .299 : 1 + (t - SLAM); }

  function make(img) {
    var canvas = document.createElement('canvas'), E = null; try { E = engine(canvas); } catch (e) {}
    if (!E) return null;
    var eye; try { eye = E.image(img); } catch (e) { return null; } /* 直接雙擊檔案開啟時，瀏覽器不准讀圖 */
    return { canvas: canvas, slam: SLAM, start: function (o) { return play(E, canvas, eye, o); } };
  }

  /* o：W、H 視窗大小；x、y 瞳孔位置；ew 眼睛圖的寬 */
  function play(E, canvas, eye, o) {
    var gl = E.gl, P = E.P, W = o.W, H = o.H, coarse = matchMedia('(pointer: coarse)').matches, S = Math.max(1, Math.sqrt(W * H / (coarse ? 260000 : 620000))), w = Math.ceil(W / S), h = Math.ceil(H / S), dpr = Math.min(devicePixelRatio || 1, 2), sharp = Math.min(dpr, Math.sqrt((coarse ? 1.4e6 : 2.6e6) / (W * H)));
    S = W / w;
    function size() { canvas.width = Math.round(W * sharp); canvas.height = Math.round(H * sharp); }
    size();
    var A = E.target(w, h), B = E.target(w, h), wall = E.target(w, h, 4), air = E.target(w, h), airy = E.target(w, h, 5), land = E.target(w, h);
    var cx = o.x, cy = o.y, unit = clamp(Math.sqrt(W * H) / 1000, .5, 1.5), far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)), drops = [], heads = [], n = 0, clock = 0, last = 0, raf = 0, slow = 0, frames = 0, pulse = 0, over = false;
    gl.useProgram(P.land.p); gl.uniform1f(P.land.u('uS'), S); E.draw(P.land, land, []);

    /* 一滴：從瞳孔深處飛到玻璃上的 (tx,ty)。at 是砸到玻璃的時間（血的時間），fly 是飛多久 */
    function shoot(tx, ty, r, at, fly, lobe, smear) { var dx = tx - cx, dy = ty - cy, d = Math.hypot(dx, dy) || 1; drops.push({ tx: tx, ty: ty, r: r, at: at, fly: fly, lobe: lobe, ux: dx / d, uy: dy / d, d: d, seed: Math.random(), hit: 0, bend: R(-.05, .05), smear: smear || 1 }); }
    /* 一道血柱：前後相連的一串，會甩動，越後面越細 */
    function jet(angle, reach, big, at, long, curl) {
      var m = Math.round(R(46, 70)), ph = R(0, 7), wob = R(.03, .09), gap = R(.35, .85), wide = R(.012, .03);
      for (var j = 0; j < m; j++) { /* 前段是連著的血柱，過了 gap 之後斷成大小不一的血滴 */
        var q = Math.pow(Math.random(), .85), torn = clamp((q - gap) * 3, 0, 1), dd = far * reach * (.12 + .88 * q), b = angle + curl * q * q + wob * Math.sin(q * 7 + ph) * q + R(-1, 1) * wide * (1 + torn * 1.6);
        shoot(cx + Math.cos(b) * dd, cy + Math.sin(b) * dd, big * (1.12 - .7 * q) * mix(R(.55, 1), .1 + 1.15 * Math.pow(Math.random(), 2.2), torn), at + (1 - q) * long + R(0, .012), .8 + R(-.03, .03), Math.random() < .2 ? R(.1, .3) : 0, 1.7);
      }
      for (j = 0; j < m * 1.3; j++) { q = Math.random(); dd = far * reach * (.2 + 1.05 * q); b = angle + curl * q * q + R(-.2, .2) * Math.random(); shoot(cx + Math.cos(b) * dd, cy + Math.sin(b) * dd, unit * (.9 + 7 * Math.pow(Math.random(), 4)), at + R(-.04, long + .05), R(.66, .92), 0, 1); }
    }
    var i, a, k = 9;
    for (i = 0; i < k; i++) { a = (i + R(-.4, .4)) / k * 6.2832; jet(a, R(.45, 1.1), unit * R(4.5, 11), .97, R(.02, .10), R(-.35, .35)); }
    for (i = 0; i < 980; i++) { a = R(0, 6.2832); var dd = far * Math.pow(Math.random(), .62) * 1.05; shoot(cx + Math.cos(a) * dd, cy + Math.sin(a) * dd, unit * (.8 + 13 * Math.pow(Math.random(), 6)), 1 + R(-.06, .09), R(.62, .95), 0); }
    for (i = 0; i < 15; i++) { a = R(0, 6.2832); dd = far * R(.22, .8); shoot(cx + Math.cos(a) * dd, cy + Math.sin(a) * dd, unit * R(11, 17 + 26 * Math.pow(Math.random(), 2)), 1 + R(-.02, .06), .84, R(0, .35)); }

    function beat(force) { /* 心跳補噴：偏向還看得見的右邊 */
      var g = R(-1.15, .35); jet(g, .8 * force + .25, unit * 8 * force, clock2 + .30, .16, R(.2, .7)); jet(g + R(-.5, .5), .6 * force + .2, unit * 5 * force, clock2 + .32, .12, R(-.3, .5));
    }
    var clock2 = 0, BEATS = [[1.75, 1], [2.75, .72], [4.0, .45]];

    function put(x, y, len, rad, ux, uy, amp, seed, lobe, slot) { if (n < E.max) E.data.set([x, y, len, rad, ux, uy, amp, seed, lobe, slot], n++ * 10); }
    function flush(to, clear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, w, h); if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } if (!n) return;
      gl.useProgram(P.drop.p); gl.uniform2f(P.drop.u('uRes'), w * S, h * S); gl.bindVertexArray(E.vao); gl.bindBuffer(gl.ARRAY_BUFFER, E.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, E.data, 0, n * 10);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); n = 0;
    }
    function drool(x, y, rad, len, wait) { if (heads.length < 90) heads.push({ x: x, y0: y, y: y, r: rad, len: len, v: unit * R(60, 190) + rad * 5, t: -wait, turn: R(0, 7) }); }
    function step(dt, bt) {
      var d, u, q;
      for (var i = 0; i < drops.length; i++) {
        d = drops[i]; if (bt < d.at || d.hit >= 4) continue; d.hit++; q = d.hit / 4;
        put(d.tx, d.ty, Math.min(d.d * .16, d.r * 2.2 * d.smear) * q * (d.lobe > .5 ? .3 : 1), d.r * (.62 + .5 * q), d.ux, d.uy, .235 * clamp(Math.sqrt(d.r / 20), .75, 1.5), d.seed, d.lobe, 0);
        if (d.hit === 1 && d.r > 8 * unit) { /* 濺開的小滴，和被擠出來往下滑的血 */
          for (var j = 0, m = Math.round(R(1, 9)); j < m; j++) { var a = Math.atan2(d.uy, d.ux) + R(-1, 1) * R(.2, 1.8), z = d.r * R(1.2, 1.6 + 3.4 * Math.random()); put(d.tx + Math.cos(a) * z, d.ty + Math.sin(a) * z, z * .22, d.r * (.03 + .17 * Math.pow(Math.random(), 2)), Math.cos(a), Math.sin(a), .6, Math.random(), 0, 0); }
          if (Math.random() < clamp(d.r / (52 * unit), .06, .8)) drool(d.tx + d.r * R(-.5, .5), d.ty + d.r * .3, clamp(d.r * R(.22, .42), 3.4 * unit, 13 * unit), d.r * R(5, 14) + 50 * unit, R(.15, 1.6));
        }
      }
      heads.forEach(function (e) {
        e.t += dt; if (e.t < 0 || e.y > H + 40) return; var q = Math.max(0, e.t + .16 * Math.sin(e.t * 3.1 + e.turn) - .16 * Math.sin(e.turn)), y = Math.max(e.y, e.y0 + e.len * (1 - Math.exp(-q * e.v / e.len))), go = y - e.y; e.x1 = e.x + Math.sin(y / 37 + e.turn) * e.r * .3; e.g = ease(e.t / .4);
        if (go > 0) put(e.x1, y - go * .5, go, e.r * .84, 0, 1, Math.min(.5, .5 * go / (e.r * .9)), 0, 0, 0); e.y = y;
      });
      flush(A); drops = drops.filter(function (d) { return d.hit < 4; });
      heads.forEach(function (e) { if (e.t > 0 && e.y < H + 40) put(e.x1, e.y, e.r * 2 * e.g, e.r, 0, 1, .95 * e.g, 0, 0, 1); });
      for (i = 0; i < drops.length; i++) { /* 飛行中：透視投影，越靠近鏡頭越大、越快 */
        d = drops[i]; u = 1 - (d.at - bt) / d.fly; if (u <= 0 || u >= 1) continue; var deep = 3.4 - 2.4 * u, k = u / deep, k0 = Math.max(0, u - .05), kk = k0 / (3.4 - 2.4 * k0), b = d.bend * Math.sin(u * 3.14), fx = d.ux - d.uy * b, fy = d.uy + d.ux * b, len = d.d * (k - kk) * .9 + d.r * .5 / deep;
        var rr = d.r * 1.12 / deep, fat = Math.max(S * 1.1, rr); /* 比一格還細的血絲：畫粗一點、淡一點，才不會變成虛線 */
        put(cx + fx * d.d * k, cy + fy * d.d * k + 26 * unit * u * (1 - u), len, fat, fx, fy, .98 * Math.sqrt(rr / fat), d.seed, 0, 0);
      }
      flush(air, true);
    }
    function flow(times, t) {
      gl.useProgram(P.flow.p); gl.uniform1f(P.flow.u('uG'), 200 / S / 60 / 6); gl.uniform1f(P.flow.u('uHold'), .30 + .12 * ease((t - 6) / 8)); gl.uniform1f(P.flow.u('uPin'), .8);
      for (var i = 0; i < times; i++) { E.draw(P.flow, B, [['uH', A.t], ['uL', land.t]]); var x = A; A = B; B = x; }
    }
    function look(t) {
      gl.useProgram(P.prep.p); gl.uniform1f(P.prep.u('uS'), S); gl.uniform1f(P.prep.u('uAiry'), 0); E.draw(P.prep, wall, [['uH', A.t], ['uX', air.t]]); gl.uniform1f(P.prep.u('uAiry'), 1);
      /* air 的 g 欄是牆上的滴頭，已經算進 wall */
      E.draw(P.prep, airy, [['uH', air.t], ['uX', land.t]]); [wall, airy].forEach(function (x) { E.bind(0, x.t); gl.generateMipmap(gl.TEXTURE_2D); });
      var u = P.look.u; gl.useProgram(P.look.p); gl.uniform2f(u('uRes'), W, H); gl.uniform2f(u('uC'), cx, cy); gl.uniform2f(u('uEyeS'), o.ew * (1 + .05 * ease(t / SLAM)), o.ew * 433 / 1500 * (1 + .05 * ease(t / SLAM))); gl.uniform1f(u('uPx'), W / canvas.width); gl.uniform1f(u('uT'), t);
      gl.uniform1f(u('uRed'), .25 * ease(t / .3) + .75 * ease((t - SLAM + .05) / .35)); gl.uniform1f(u('uSoft'), 1.2 * ease((t - .1) / .4) + 1.9 * ease((t - 1.4) / 4)); gl.uniform1f(u('uWarm'), ease((t - SLAM) / .2) * (1 - ease((t - 3) / 3.5))); gl.uniform1f(u('uRise'), 1);
      E.draw(P.look, null, [['uWall', wall.t], ['uAir', airy.t], ['uEye', eye]]);
    }
    function tick(now) {
      if (over) return; raf = requestAnimationFrame(tick); var gap = last ? (now - last) / 1000 : 1 / 60; last = now; frames++;
      /* 跑不動就降解析度，不要變慢：畫面要跟音效對在一起 */
      if (frames > 3 && gap > .03 && gap < .4) { if (++slow > 4 && sharp > .4) { sharp *= .75; slow = 0; size(); } } else slow = Math.max(0, slow - .25);
      for (var left = Math.min(gap, .5); left > .05; left -= .05) { clock += .05; advance(.05, true); }
      clock += left; advance(left);
      if (clock > 24) { over = true; cancelAnimationFrame(raf); }
    }
    function advance(dt, blind) {
      clock2 = warp(clock); while (pulse < BEATS.length && clock >= BEATS[pulse][0]) beat(BEATS[pulse++][1]);
      step(dt, clock2); if (clock > SLAM - .1) flow(Math.max(1, Math.round(dt * 60 * 6)), clock); if (!blind) look(clock);
    }
    if (o.still) { while (clock < o.still) { clock += 1 / 30; advance(1 / 30, clock < o.still); } return { stop: function () {} }; } /* 關掉動畫的人：直接算到最後，只畫一張 */
    if (o.manual) return { frame: function (dt) { clock += dt; advance(dt); } };
    advance(1 / 60); raf = requestAnimationFrame(tick);
    canvas.addEventListener('webglcontextlost', function () { over = true; cancelAnimationFrame(raf); if (o.lost) o.lost(); });
    return { stop: function () { over = true; cancelAnimationFrame(raf); } };
  }
  window.Gore = { make: make, slam: SLAM };
})();
