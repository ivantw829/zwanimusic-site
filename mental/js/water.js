/* 藏在簡介頁眼角的一滴水。
   動態：約百顆粒子的流體模擬，黏性、表面張力、重力，以及 Furmidge 條件（水滴要夠重才滑得動）。
   外形：每一格解 ∇²u = −1，水面高度取 2√u，單獨一滴時正好是球冠，兩滴相碰會自然併成一滴。
   光線：依水的折射率 1.333 計算折射，再加上菲涅耳反射、水面高光、影子和聚光。
   需要 WebGL2；不支援的瀏覽器什麼都不會出現，其他內容照常。 */
(function () {
  'use strict';
  var eye = document.querySelector('.eye'), TEX = window.WATER_TEX;
  if (!eye || !TEX || !window.requestAnimationFrame) return;
  var calm = document.documentElement.classList.contains('calm');
  document.addEventListener('dye-motion', function () { calm = document.documentElement.classList.contains('calm'); });
  var pics = eye.querySelectorAll('img');
  var cv = document.createElement('canvas'), hit = document.createElement('div');
  var gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;
  cv.className = 'water'; hit.className = 'water-hit'; eye.append(cv, hit);

  /* ── 流體 ── */
  var H = 13, REST = 3.1, STIFF = 1500, NEAR = 5200, G = 760, FULL = 74, CELL = 2;
  var P = [], W = 0, HT = 0, src = { x: 0, y: 0 }, loose = false, grow = 0, lost = 0, lostAt = 0;
  var ptr = { x: 0, y: 0, vx: 0, vy: 0, t: 0, down: false }, shake = 0;

  function noise(x, y) { var s = Math.sin(Math.floor(x / 9) * 127.1 + Math.floor(y / 9) * 311.7) * 43758.5453; return s - Math.floor(s); }
  function add(x, y, m) { P.push({ x: x, y: y, px: x, py: y, vx: 0, vy: 0, m: m, d: 0, c: 0, stuck: 0, age: 0 }); }

  /* 把相連的粒子分成一滴一滴，算出每一滴的重量和寬度 */
  function drops() {
    var n = P.length, id = [], out = [], i, j;
    for (i = 0; i < n; i++) id[i] = -1;
    for (i = 0; i < n; i++) {
      if (id[i] >= 0) continue;
      var c = { n: 0, m: 0, x: 0, y: 0, vx: 0, vy: 0, l: 1e9, r: -1e9, t: 1e9, b: -1e9 }, st = [i]; id[i] = out.length;
      while (st.length) {
        var a = P[st.pop()]; a.c = out.length;
        c.n++; c.m += a.m; c.x += a.x * a.m; c.y += a.y * a.m; c.vx += a.vx * a.m; c.vy += a.vy * a.m;
        c.l = Math.min(c.l, a.x); c.r = Math.max(c.r, a.x); c.t = Math.min(c.t, a.y); c.b = Math.max(c.b, a.y);
        for (j = 0; j < n; j++) if (id[j] < 0) { var dx = P[j].x - a.x, dy = P[j].y - a.y; if (dx * dx + dy * dy < H * H * .72) { id[j] = out.length; st.push(j); } }
      }
      c.x /= c.m; c.y /= c.m; c.vx /= c.m; c.vy /= c.m; c.w = c.r - c.l + 8;
      /* 重力正比於水量，附著力正比於寬度 */
      c.pull = Math.max(0, 1 - .62 * c.w * (.8 + .4 * noise(c.x, c.y)) / (c.m + .01));
      if (c.b > HT - 5) c.pull = Math.max(c.pull, .7);   /* 到了邊緣就滴下去 */
      out.push(c);
    }
    return out;
  }

  function step(dt, cs) {
    var n = P.length, i, j, a, b, dx, dy, r, q, now = performance.now(), big = cs[0];
    cs.forEach(function (c) { if (c.m > big.m) big = c; });
    for (i = 0; i < n; i++) {
      a = P[i]; var c = cs[a.c] || big;
      if (a.stuck > 0) { a.stuck -= dt; a.vx = a.vy = 0; continue; }
      var held = !loose && c.home, g = held ? 0 : G * c.pull;
      a.vy += (g + shake) * dt;
      if (held && !ptr.down) {
        /* 還沒掉下來之前，靠附著力掛在眼瞼上，底部慢慢垂下 */
        a.vx += (src.x - c.x) * 26 * dt; a.vy += (src.y + Math.sqrt(c.m) * .9 - c.y) * 26 * dt;
        a.vy += (a.y - c.y) * 5 * dt;
      }
      if (ptr.down && c.grab) {
        dx = ptr.x - a.x; dy = ptr.y - a.y; r = Math.hypot(dx, dy) || 1; q = Math.min(r, 60);
        a.vx += (dx / r * q * 95 + ptr.vx * 2) * dt; a.vy += (dy / r * q * 95 + ptr.vy * 2) * dt;
      } else if (now - ptr.t < 90) {
        dx = a.x - ptr.x; dy = a.y - ptr.y; r = dx * dx + dy * dy;
        if (r < 700) { q = (1 - r / 700) * 16 * dt; a.vx += ptr.vx * q; a.vy += ptr.vy * q; }
      }
      var mu = 5.5 + 9 * Math.max(0, 1 - a.d / REST) + (c.pull > 0 || ptr.down || held ? 0 : 22);
      q = Math.exp(-mu * dt); a.vx *= q; a.vy *= q;
      r = Math.hypot(a.vx, a.vy); if (r > 900) { a.vx *= 900 / r; a.vy *= 900 / r; }
    }
    for (i = 0; i < n; i++) { a = P[i]; a.px = a.x; a.py = a.y; a.x += a.vx * dt; a.y += a.vy * dt; a.d = 0; a.dn = 0; }
    var pairs = [];
    for (i = 0; i < n; i++) { a = P[i]; if (a.stuck > 0) continue; for (j = i + 1; j < n; j++) {
      b = P[j]; if (b.stuck > 0) continue; dx = b.x - a.x; if (dx > H || dx < -H) continue; dy = b.y - a.y; r = dx * dx + dy * dy; if (r >= H * H) continue;
      r = Math.sqrt(r); q = 1 - r / H; a.d += q * q; b.d += q * q; a.dn += q * q * q; b.dn += q * q * q;
      if (r < .01) { dx = Math.random() - .5; dy = Math.random() - .5; r = .5; } pairs.push(a, b, dx / r, dy / r, q);
    } }
    var d2 = dt * dt;
    for (i = 0; i < pairs.length; i += 5) {
      a = pairs[i]; b = pairs[i + 1]; dx = pairs[i + 2]; dy = pairs[i + 3]; q = pairs[i + 4];
      var f = d2 * .5 * (STIFF * (a.d + b.d - 2 * REST) * q + NEAR * (a.dn + b.dn) * q * q);
      f = Math.max(-1.2, Math.min(1.2, f));
      /* 內部黏性：靠近的水一起走 */
      var vx = (b.vx - a.vx) * q * .06, vy = (b.vy - a.vy) * q * .06;
      a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f;
      a.x += vx * dt; a.y += vy * dt; b.x -= vx * dt; b.y -= vy * dt;
    }
    for (i = 0; i < n; i++) {
      a = P[i]; if (a.stuck > 0) { a.x = a.px; a.y = a.py; continue; }
      c = cs[a.c] || big;
      /* 表面張力：把整滴收圓 */
      if (c.n > 2) { q = Math.min(1, 9 * dt); r = Math.sqrt(c.n) * 2.7; dx = a.x - c.x; dy = a.y - c.y; var l = Math.hypot(dx, dy * .86); if (l > r) { q *= Math.min(.5, (l - r) / r); a.x -= dx * q; a.y -= dy * q; } }
      if (a.x < 5) a.x = 5; if (a.x > W - 5) a.x = W - 5; if (a.y < 5) a.y = 5;
      a.vx = (a.x - a.px) / dt; a.vy = (a.y - a.py) / dt; a.age += dt;
      /* 滑過的地方會留下小水珠 */
      if (loose && !ptr.down && c.n > 9 && c.vy > 26 && a.y < c.t + 5 && Math.abs(a.x - c.x) < 11 && a.age > .3 && Math.random() < c.vy * dt / 34) { a.stuck = 1.1; a.age = 0; }
    }
  }

  function sim(dt, t) {
    var cs = drops(), big = null, i;
    cs.forEach(function (c) { if (!big || c.m > big.m) big = c; });
    /* 眼角那一滴，和已經滑走的水珠分開算 */
    function mark() { var h = null; cs.forEach(function (c) { if (Math.hypot(c.x - src.x, c.y - src.y) < 46 && (!h || c.m > h.m)) h = c; }); if (ptr.down && !loose && big) h = big; if (h) h.home = true; return h; }
    var home = loose ? null : mark();
    if (!loose) {
      grow += dt * (home && home.m > 34 ? 1.7 : 4);
      while (grow > 1 && P.length < 190) { grow--; add(src.x + Math.random() * 3 - 1.5, src.y - 2 + Math.random() * 2, 1); }
      if (home && home.m >= FULL && !ptr.down && !calm) loose = true;
    } else if (!big || big.m < 9) { if (!lostAt) lostAt = t; if (t - lostAt > 9000) { loose = false; lostAt = 0; grow = 0; } }
    if (P.length) { cs = drops(); if (!loose) mark(); if (ptr.down) cs.forEach(function (c) { c.grab = c.x === ptr.cx || near(c, 26); }); step(dt / 2, cs); step(dt / 2, cs); }
    for (i = P.length - 1; i >= 0; i--) {
      var a = P[i], c = cs[a.c];
      if (a.y > HT + 14) { P.splice(i, 1); lost++; continue; }
      if (loose && c && c.n < 5) { a.m -= dt * .035; if (a.m < .3) P.splice(i, 1); }   /* 小水珠慢慢乾掉 */
    }
    if (lost > 5) { lost = -400; window.Sound && Sound.drip && Sound.drip(1, .36); setTimeout(function () { lost = 0; }, 1200); }
    shake *= Math.exp(-9 * dt);
    return cs;
  }
  function near(c, d) { return ptr.x > c.l - d && ptr.x < c.r + d && ptr.y > c.t - d && ptr.y < c.b + d; }

  /* ── 水面高度 ── */
  var gw = 0, gh = 0, F, M, U, V, WET, R, pack, box = null;
  function grid() {
    gw = Math.ceil(W / CELL) + 2; gh = Math.ceil(HT / CELL) + 2; var n = gw * gh;
    F = new Float32Array(n); M = new Float32Array(n); U = new Float32Array(n); V = new Float32Array(n); R = new Float32Array(n); WET = new Float32Array(n); pack = new Float32Array(n * 4); box = null;
    gl.bindTexture(gl.TEXTURE_2D, th); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, pack);
  }
  function surface(dt) {
    var i, x, y, k, b = { l: gw, r: 0, t: gh, b: 0 }, rad = 9.4;
    P.forEach(function (a) { b.l = Math.min(b.l, a.x / CELL - 8); b.r = Math.max(b.r, a.x / CELL + 8); b.t = Math.min(b.t, a.y / CELL - 8); b.b = Math.max(b.b, a.y / CELL + 8); });
    var o = box || b, l = Math.max(1, Math.floor(Math.min(b.l, o.l))), r = Math.min(gw - 2, Math.ceil(Math.max(b.r, o.r))), t = Math.max(1, Math.floor(Math.min(b.t, o.t))), e = Math.min(gh - 2, Math.ceil(Math.max(b.b, o.b)));
    box = P.length ? b : null;
    for (y = t; y <= e; y++) F.fill(0, y * gw + l, y * gw + r + 1);
    P.forEach(function (a) {
      var x0 = Math.max(1, Math.ceil((a.x - rad) / CELL)), x1 = Math.min(gw - 2, Math.floor((a.x + rad) / CELL)), y0 = Math.max(1, Math.ceil((a.y - rad) / CELL)), y1 = Math.min(gh - 2, Math.floor((a.y + rad) / CELL));
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) { var dx = xx * CELL - a.x, dy = yy * CELL - a.y, q = 1 - (dx * dx + dy * dy) / (rad * rad); if (q > 0) F[yy * gw + xx] += q * q * a.m; }
    });
    var dry = Math.exp(-dt / 3.2);
    for (y = t; y <= e; y++) for (x = l; x <= r; x++) { k = y * gw + x; var s = (F[k] - .34) / .3; s = s < 0 ? 0 : s > 1 ? 1 : s; M[k] = s * s * (3 - 2 * s); }
    for (var it = 0; it < 26; it++) for (y = t; y <= e; y++) { k = y * gw + l; for (x = l; x <= r; x++, k++) if (M[k] > 0 || U[k] > 1e-4) {
      var nx = (U[k - 1] + U[k + 1] + U[k - gw] + U[k + gw] + M[k] * CELL * CELL) / (4 + 2.6 * (1 - M[k])); U[k] += (nx - U[k]) * 1.55; if (U[k] < 0) U[k] = 0;
    } }
    /* 水面漣漪 */
    for (it = 0; it < 2; it++) { for (y = t; y <= e; y++) { k = y * gw + l; for (x = l; x <= r; x++, k++) if (M[k] > .02) V[k] = (V[k] + (R[k - 1] + R[k + 1] + R[k - gw] + R[k + gw] - 4 * R[k]) * .2) * .985; else V[k] = R[k] = 0; }
      for (y = t; y <= e; y++) { k = y * gw + l; for (x = l; x <= r; x++, k++) R[k] = (R[k] + V[k]) * .996 * Math.min(1, M[k] * 1.6); } }
    var any = 0;
    for (k = 0; k < gw * gh; k++) { if (M[k] > WET[k]) WET[k] = M[k]; else if (WET[k] > 0) { WET[k] *= dry; if (WET[k] < .004) WET[k] = 0; } any += WET[k]; pack[k * 4] = U[k]; pack[k * 4 + 1] = R[k]; pack[k * 4 + 2] = WET[k]; }
    gl.bindTexture(gl.TEXTURE_2D, th); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RGBA, gl.FLOAT, pack);
    return any;
  }
  function ripple(x, y, amp) {
    var cx = Math.round(x / CELL), cy = Math.round(y / CELL);
    for (var j = -3; j <= 3; j++) for (var i = -3; i <= 3; i++) { var X = cx + i, Y = cy + j; if (X > 0 && Y > 0 && X < gw - 1 && Y < gh - 1) V[Y * gw + X] += amp * Math.exp(-(i * i + j * j) / 3); }
  }

  /* ── 光線 ── */
  var VS = '#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  var FS = '#version 300 es\nprecision highp float;in vec2 uv;out vec4 o;uniform sampler2D H,E,S;uniform vec2 size,grid;uniform vec4 re,rs;uniform float t;const float C=2.;' +
    'vec4 h3(vec2 px){vec2 q=px/C;vec2 i=floor(q),f=q-i;vec2 a=f*f;vec2 b=a*f;vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*a+3.*b)/6.,w3=b/6.,w2=1.-w0-w1-w3;vec2 g0=w0+w1,g1=w2+w3;vec2 p0=(i-1.+w1/g0+.5)/grid,p1=(i+1.+w3/g1+.5)/grid;' +
    'return g0.y*(g0.x*texture(H,p0)+g1.x*texture(H,vec2(p1.x,p0.y)))+g1.y*(g0.x*texture(H,vec2(p0.x,p1.y))+g1.x*texture(H,p1));}' +
    'float top(vec4 h){return 1.5*sqrt(max(h.x,0.)+.9)+h.y;}' +
    'vec3 behind(vec2 px){vec2 a=(px-re.xy)/re.zw;vec3 c=texture(E,clamp(a,.002,.998)).rgb;vec2 b=(px-rs.xy)/rs.zw;if(b.x>0.&&b.x<1.&&b.y>0.&&b.y<1.){vec4 s=texture(S,b);c=mix(c,s.rgb,s.a*.95);}return c;}' +
    'vec3 room(vec3 r){vec2 k=r.xy+vec2(.6,.66);float w=smoothstep(.24,.12,abs(k.x))*smoothstep(.24,.12,abs(k.y));vec3 c=vec3(1.,.97,.92)*w*2.2;c+=vec3(.9,.36,.1)*smoothstep(.35,.95,r.y)*.55;return c+vec3(.05,.047,.043)*(1.-r.y);}' +
    'void main(){vec2 px=uv*size;vec4 h=h3(px);float u=h.x;float in_=smoothstep(.35,1.15,u);vec4 sh=h3(px-vec2(3.,5.));float d=smoothstep(.1,5.,sh.x);' +
    'vec3 bg=behind(px);float wet=clamp(h.z,0.,1.)*(1.-in_);' +
    /* 影子、聚光和水痕 */
    'float sa=.62*d*(1.-in_);vec3 col=vec3(0.);float al=sa;if(wet>.01){vec2 e=vec2(2.,0.);vec2 gw=vec2(h3(px+e).z-h3(px-e).z,h3(px+e.yx).z-h3(px-e.yx).z);vec3 w=behind(px+gw*5.)*(1.+.28*wet)+vec3(.05)*wet*max(0.,-gw.x-gw.y);float a=wet*.75;col=w*a*(1.-sa);al=a+sa*(1.-a);}' +
    'if(in_>0.){float e=1.;float z=top(h);vec2 g=vec2(top(h3(px+vec2(e,0.)))-top(h3(px-vec2(e,0.))),top(h3(px+vec2(0.,e)))-top(h3(px-vec2(0.,e))))/(2.*e);vec3 n=normalize(vec3(-g,1.));' +
    'float gap=78.+z;vec3 c;vec3 ri=vec3(1.329,1.333,1.341);for(int k=0;k<3;k++){vec3 r=refract(vec3(0.,0.,-1.),n,1./ri[k]);vec2 q=px+r.xy/max(.25,-r.z)*(gap+z);c[k]=behind(q)[k];}' +
    'float cs=n.z;float fr=.02+.98*pow(1.-cs,5.);vec3 rf=reflect(vec3(0.,0.,-1.),n);' +
    /* 光從左上進來，在右下匯聚 */
    'float foc=clamp(dot(n.xy,normalize(vec2(.55,.83))),0.,1.);c*=.92+1.5*foc*foc;c+=vec3(1.,.95,.88)*.10*smoothstep(.45,.8,foc)*smoothstep(.98,.8,foc);c*=mix(.45,1.,smoothstep(.12,.55,cs));' +
    'vec3 L=normalize(vec3(-.5,-.72,.9));float sp=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),420.);c=c*(1.-fr)+room(rf)*(fr*1.+.045)+vec3(1.,.98,.95)*sp*1.5;' +
    'col=mix(col,c,in_);al=mix(al,1.,in_);}o=vec4(min(col,vec3(1.)),al);}';
  function sh(type, s) { var x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.warn('water:', gl.getShaderInfoLog(x)); return x; }
  var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); hit.remove(); return; }
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var at = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  function loc(n) { return gl.getUniformLocation(pr, n); }
  function tex() { var x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR); }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return x; }
  var th = tex(), te = tex(), ts = tex(), loaded = 0, L = { size: loc('size'), grid: loc('grid'), re: loc('re'), rs: loc('rs') };
  gl.uniform1i(loc('H'), 0); gl.uniform1i(loc('E'), 1); gl.uniform1i(loc('S'), 2);
  [[te, TEX.eye], [ts, TEX.strip]].forEach(function (a) { var im = new Image(); im.onload = function () { gl.bindTexture(gl.TEXTURE_2D, a[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); loaded++; wake(); }; im.src = a[1]; });

  var last = 0, raf = 0, vis = false, idle = 0, still = 0;
  function size() {
    var w = eye.clientWidth, h = eye.clientHeight; if (!w || (w === W && h === HT && cv.width)) return;
    var dpr = Math.min(2, devicePixelRatio || 1); W = w; HT = h; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); gl.viewport(0, 0, cv.width, cv.height);
    P = []; loose = false; grow = 0; grid();
    /* 從內眼角開始；手機看不到眼角，就沿著下眼瞼往中間移 */
    var iw = pics[0].offsetWidth || Math.max(w, 900), left = (iw - w) / 2, u = Math.max(.172, (left + 46) / iw), v = u < .333 ? .585 + (u - .172) / .161 * .15 : .735 + Math.min(1, (u - .333) / .17) * .04;
    src.u = u; src.v = v; place();
    for (var i = 0; i < (calm ? 46 : 9); i++) add(src.x + Math.cos(i * 2.4) * Math.sqrt(i) * 2.6, src.y + Math.sin(i * 2.4) * Math.sqrt(i) * 2.6, 1);
  }
  var re, rs;
  function place() {
    var o = eye.getBoundingClientRect(), a = pics[0].getBoundingClientRect(), b = pics[1].getBoundingClientRect();
    re = [a.left - o.left, a.top - o.top, a.width, a.height]; rs = [b.left - o.left, b.top - o.top, b.width, b.height];
    src.x = re[0] + src.u * re[2]; src.y = Math.min(HT - 30, re[1] + src.v * re[3]);
  }
  function frame(t) {
    raf = 0; if (!vis || document.hidden || loaded < 2) { last = 0; return; }
    raf = requestAnimationFrame(frame);
    size(); if (!W) return; place();
    var dt = last ? Math.min(.034, (t - last) / 1000) : .016; last = t;
    var acc = dt, cs = []; if (!calm || ptr.down || still < 90) { still = ptr.down ? 0 : still + 1; while (acc > .0005) { var s = Math.min(.0085, acc); cs = sim(s, t); acc -= s; } surface(dt); }
    [th, te, ts].forEach(function (x, i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(L.size, W, HT); gl.uniform2f(L.grid, gw, gh); gl.uniform4fv(L.re, re); gl.uniform4fv(L.rs, rs);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (cs.length && !ptr.down) { var c = cs.reduce(function (a, b) { return b.m > a.m ? b : a; }), r = Math.max(24, c.w / 2 + 10); hit.style.cssText = 'transform:translate(' + (c.x - r).toFixed(1) + 'px,' + (c.y - r).toFixed(1) + 'px);width:' + r * 2 + 'px;height:' + r * 2 + 'px'; }
    hit.hidden = !P.length;
  }
  function wake() { if (!raf && vis && loaded > 1) raf = requestAnimationFrame(frame); }

  /* ── 手 ── */
  function move(e) {
    var o = eye.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top, n = performance.now(), d = Math.max(8, n - ptr.t) / 1000;
    if (n - ptr.t < 120) { ptr.vx = Math.max(-900, Math.min(900, (x - ptr.x) / d)); ptr.vy = Math.max(-900, Math.min(900, (y - ptr.y) / d)); } else ptr.vx = ptr.vy = 0;
    ptr.x = x; ptr.y = y; ptr.t = n;
    if (vis && gw && y > 0 && y < HT) ripple(x, y, Math.min(.5, Math.hypot(ptr.vx, ptr.vy) / 1500));
  }
  addEventListener('pointermove', function (e) { if (vis) move(e); }, { passive: true });
  hit.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); hit.setPointerCapture(e.pointerId); move(e); ptr.down = true; still = 0; ripple(ptr.x, ptr.y, 1.6); window.Sound && Sound.drip && Sound.drip(.45, 0); });
  function up() { if (!ptr.down) return; ptr.down = false; if (P.length > 25) loose = true; still = calm ? -200 : 0; }
  hit.addEventListener('pointerup', up); hit.addEventListener('pointercancel', up);
  var sy = scrollY; addEventListener('scroll', function () { if (vis) shake = Math.max(-900, Math.min(900, shake + (sy - scrollY) * 5)); sy = scrollY; }, { passive: true });
  addEventListener('resize', wake); document.addEventListener('dye-motion', function () { still = 0; wake(); }); document.addEventListener('visibilitychange', wake);
  cv.addEventListener('webglcontextlost', function () { vis = false; cv.remove(); hit.remove(); });
  new IntersectionObserver(function (es) { vis = es[es.length - 1].isIntersecting; last = 0; if (calm && P.length < 26) W = 0; wake(); }).observe(eye);
  window.Water = { P: function () { return P; }, state: function () { return [P.length, loose, W, HT, src]; } };
})();
