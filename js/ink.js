// 浸墨頁：緩慢暈開的墨水背景，和掉進墨裡的光碟盒。
// 關掉動畫時兩者都停在一格。裝置不支援 WebGL 時顯示 images/ink-still.webp、images/inked-still.webp。
(function () {
  'use strict';
  var T = window.THREE;

  /* ---------- 墨水背景：每秒只畫 6 格，流動非常慢 ---------- */
  var FPS = 6, SPEED = .016;
  function bleed(canvas) {
    var g = canvas.getContext('webgl', { alpha: false, antialias: false }); if (!g) return null;
    var p = g.createProgram();
    [[g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'],
     [g.FRAGMENT_SHADER, 'precision highp float;uniform vec2 size;uniform float t;' +
      'float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}' +
      'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}' +
      'float f(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.62,1.18,-1.18,1.62)*p+7.3;a*=.5;}return s;}' +
      'void main(){vec2 u=gl_FragCoord.xy/size.y*1.7;vec2 q=vec2(f(u+t),f(u+vec2(5.2,1.3)-t*.8));vec2 r=vec2(f(u+3.2*q+vec2(1.7,9.2)+t*1.4),f(u+3.2*q+vec2(8.3,2.8)-t));float v=f(u+3.4*r);' +
      // 暈染：濃淡層次加上一圈圈乾掉的墨邊
      'float ink=smoothstep(.28,.74,v);float e=fract(v*7.);float rim=smoothstep(.0,.06,e)*(1.-smoothstep(.06,.42,e));' +
      'vec3 c=mix(vec3(.008,.008,.009),vec3(.13,.125,.125),ink*ink);c+=vec3(.075,.07,.068)*rim*ink;' +
      'float dye=smoothstep(.5,.78,r.x)*smoothstep(.36,.62,v);c=mix(c,vec3(.36,.115,.02),dye*.62);c+=vec3(.2,.07,.01)*rim*dye;' +
      'c*=.62+.38*smoothstep(1.25,.2,length(gl_FragCoord.xy/size-.5)*1.5);c+=(h(gl_FragCoord.xy+floor(t*400.))-.5)*.022;gl_FragColor=vec4(c,1.);}']
    ].forEach(function (s) { var o = g.createShader(s[0]); g.shaderSource(o, s[1]); g.compileShader(o); g.attachShader(p, o); });
    g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
    g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.bindAttribLocation(p, 0, 'a'); g.vertexAttribPointer(g.getAttribLocation(p, 'a'), 2, g.FLOAT, false, 0, 0);
    var us = g.getUniformLocation(p, 'size'), ut = g.getUniformLocation(p, 't'), t = 3.1;
    return {
      size: function () { var k = Math.min(1, 760 / innerWidth); canvas.width = Math.round(innerWidth * k); canvas.height = Math.round(innerHeight * k); g.viewport(0, 0, canvas.width, canvas.height); this.draw(0); },
      draw: function (dt) { t += dt * SPEED; g.uniform2f(us, canvas.width, canvas.height); g.uniform1f(ut, t); g.drawArrays(g.TRIANGLES, 0, 3); }
    };
  }
  Dye.page('.ink-bg', function (canvas) {
    var view = canvas.view = canvas.view || bleed(canvas), timer = 0;
    if (!view) return;
    function go() { clearInterval(timer); if (Dye.moving()) timer = setInterval(function () { if (!document.hidden) view.draw(1 / FPS); }, 1000 / FPS); }
    var wide = 0, tall = 0;
    function size() { // 手機網址列收合只會改變一點高度，不用重畫
      if (innerWidth === wide && Math.abs(innerHeight - tall) < 160) return;
      wide = innerWidth; tall = innerHeight; view.size();
    }
    size(); go(); addEventListener('resize', size); document.addEventListener('dye-motion', go);
    return function () { clearInterval(timer); removeEventListener('resize', size); document.removeEventListener('dye-motion', go); };
  });

  /* ---------- 光碟盒：可以抓著甩，轉得越快越浮出墨面；點一下會敲進墨裡 ---------- */
  var FALL = 1.05; // 幾秒後碰到墨面
  var MAX = 17; // 最快每秒轉幾弧度。不到 3 圈，白色光碟面才不會閃得太快（無障礙規範：每秒閃爍不超過三次）
  function canvasTexture(w, h, paint) { var c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

  function build(box) {
    var gl = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; box.appendChild(gl.domElement);
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60);

    /* 攝影棚反光：兩條白燈、一片橘光 */
    var studio = new T.Scene(); studio.background = new T.Color(0x040303);
    [[-6, 4, 5, 1.2, 9, 14, 0xffffff], [6.5, 3, 3, .5, 9, 11, 0xffffff], [0, 9, 0, 12, 1, 9, 0xfff1df], [3, -2, -8, 14, 4, 5, 0xff7a24], [-7, -3, -3, 5, 2, 5, 0xff5a10], [1.5, 5, 9, 4, .4, 9, 0xffffff]].forEach(function (b) {
      var m = new T.Mesh(new T.BoxGeometry(b[3], b[4], .5), new T.MeshBasicMaterial({ color: new T.Color(b[6]).multiplyScalar(b[5]) })); m.position.set(b[0], b[1], b[2]); m.lookAt(0, 0, 0); studio.add(m);
    });
    var pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(studio, .02).texture; pm.dispose();
    var key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(-3, 5, 6); scene.add(key);
    var warm = new T.PointLight(0xff6a1a, 26, 12); warm.position.set(1.5, .4, 2.6); scene.add(warm);

    /* 盒子：厚壓克力外框、內托、光碟、背卡 */
    var cd = new T.Group(); scene.add(cd);
    function glass(o) { return new T.MeshPhysicalMaterial({ color: 0x1a1816, transparent: true, opacity: o, roughness: .04, metalness: 0, clearcoat: 1, clearcoatRoughness: .02, ior: 1.9, envMapIntensity: 5, side: T.DoubleSide, depthWrite: false }); }
    function part(w, h, d, x, y, z, m, order) { var b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.renderOrder = order || 3; cd.add(b); return b; }
    var W = 2.86, H = 2.62, D = .42, bar = glass(.42), thin = glass(.13), rim = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8 });
    function edges(mesh) { var l = new T.LineSegments(new T.EdgesGeometry(mesh.geometry), rim); l.renderOrder = 5; mesh.add(l); }
    [[W, .13, D, 0, H / 2 - .065], [W, .13, D, 0, -H / 2 + .065], [.13, H - .26, D, -W / 2 + .065, 0], [.13, H - .26, D, W / 2 - .065, 0]].forEach(function (b) { edges(part(b[0], b[1], b[2], b[3], b[4], 0, bar, 3)); });
    edges(part(W, H, .035, 0, 0, D / 2, thin, 4)); edges(part(W, H, .035, 0, 0, -D / 2, thin, 2));
    edges(part(.2, H - .3, .2, -W / 2 + .25, 0, .02, bar, 3)); // 轉軸
    [-.95, .95].forEach(function (y) { edges(part(.3, .16, .26, -W / 2 + .2, y, .04, bar, 3)); });
    for (var i = 0; i < 26; i++) part(.018, .07, .02, -W / 2 + .5 + i * .085, H / 2 - .19, .12, bar, 3); // 內側的齒
    var card = new T.Mesh(new T.PlaneGeometry(W - .3, H - .3), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .7, map: canvasTexture(1024, 930, function (g, w, h) {
      g.fillStyle = '#0b0908'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(233,220,196,.32)'; g.lineWidth = 2;
      for (var x = -h; x < w; x += 26) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); }
      g.fillStyle = '#0b0908'; g.fillRect(0, h - 92, w, 92); g.fillStyle = '#f0702a'; g.fillRect(0, h - 96, w, 5);
    }) })); card.position.z = -.12; cd.add(card);
    /* 光碟面印著專輯封面 */
    var face = new T.MeshPhysicalMaterial({ roughness: .22, metalness: .18, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .55, color: 0xffffff });
    var disc = new T.Group(); disc.position.set(.1, .02, .05); cd.add(disc);
    var plate = new T.Mesh(new T.RingGeometry(.2, 1.13, 96, 1), face); disc.add(plate);
    var silver = new T.MeshStandardMaterial({ color: 0xd9d4cc, metalness: 1, roughness: .16 });
    var lip = new T.Mesh(new T.RingGeometry(1.13, 1.17, 96), silver); disc.add(lip);
    var hub = new T.Mesh(new T.CylinderGeometry(.13, .15, .08, 40), new T.MeshStandardMaterial({ color: 0x15110f, metalness: .4, roughness: .3 })); hub.rotation.x = Math.PI / 2; disc.add(hub);
    var collar = new T.Mesh(new T.RingGeometry(.15, .2, 64), silver); collar.position.z = .004; disc.add(collar);
    var shine = new T.Mesh(new T.RingGeometry(.2, 1.17, 96), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'varying vec2 p;varying vec3 v;void main(){p=position.xy;v=normalize((inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 p;varying vec3 v;void main(){float a=atan(p.y,p.x)-atan(v.y+.9,v.x-.4),r=length(p);float s=pow(abs(cos(a)),26.)+.5*pow(abs(cos(a+1.05)),60.);vec3 c=.5+.5*cos(6.283*(r*1.15+a*.5+vec3(0.,.33,.67)));gl_FragColor=vec4(mix(c,vec3(1.),.25)*s*.62,1.);}' })); shine.position.z = .008; shine.renderOrder = 1; disc.add(shine);
    var loaded = false, wait = null;
    function ready() { loaded = true; if (wait) { wait(); wait = null; } }
    var img = new Image(); img.onerror = ready; img.onload = function () { // 封面放進圓裡，頭像剛好落在光碟中央
      face.map = canvasTexture(1024, 1024, function (g) { g.fillStyle = '#fff5e4'; g.fillRect(0, 0, 1024, 1024); g.drawImage(img, 26, 26, 972, 972); }); face.needsUpdate = true; if (!Dye.moving()) draw(); ready();
    }; img.src = window.DYE_COVER;

    /* 墨面：黑，靠近盒子的地方暈出橘色漣漪 */
    var t = { value: 99 }, stir = { value: 0 }, again = { value: 99 };
    var WAVE = 'uniform float t,stir,again;float wave(vec2 p){float r=length(p),k=max(t-1.05,0.);float w=.018*sin(r*7.-t*1.5)*exp(-r*.42)+.008*sin(p.x*3.1+t*.6)*sin(p.y*2.3-t*.5);if(k>0.){float f=r-k*2.7;w+=.2*exp(-k*.95)*sin(f*5.5)*exp(-f*f*.55);w-=.35*exp(-k*4.)*exp(-r*r*1.4);}w+=stir*.11*sin(r*8.-t*11.+atan(p.y,p.x)*2.)*exp(-r*.75);float j=r-again*2.7;w+=.13*exp(-again*1.3)*sin(j*6.)*exp(-j*j*.7);return w;}';
    var pool = new T.Mesh(new T.PlaneGeometry(26, 26, 180, 180), new T.ShaderMaterial({ transparent: true, uniforms: { t: t, stir: stir, again: again },
      vertexShader: WAVE + 'varying vec2 p;varying vec3 w;void main(){p=position.xy;vec3 q=position;q.z+=wave(p);vec4 m=modelMatrix*vec4(q,1.);w=m.xyz;gl_Position=projectionMatrix*viewMatrix*m;}',
      fragmentShader: WAVE + 'varying vec2 p;varying vec3 w;float h(vec2 q){return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}' +
        'void main(){float e=.03,a=wave(p);vec3 N=normalize(vec3(-(wave(p+vec2(e,0))-a)/e,1.,(wave(p+vec2(0,e))-a)/e));vec3 V=normalize(cameraPosition-w),R=reflect(-V,N);float r=length(p*vec2(1.,1.25));float F=.05+.95*pow(1.-max(dot(N,V),0.),4.);' +
        'float wob=n(p*1.3+t*.05)*1.1+n(p*3.1-t*.04)*.45,rr=r+wob*.8;float glow=exp(-rr*rr*.17);float ring=smoothstep(.62,.98,sin(rr*4.2-t*.5)*.5+.5);float on=smoothstep(.0,.7,t-1.);' +
        'vec3 c=vec3(.0025,.0024,.0026);c+=mix(vec3(.2,.022,.002),vec3(1.,.235,.02),ring)*glow*(.08+.62*ring)*on;' +
        'float key=pow(max(dot(R,normalize(vec3(-.5,.62,-.6))),0.),70.)*1.6+pow(max(dot(R,normalize(vec3(.62,.5,-.6))),0.),160.)*1.5;c+=vec3(1.,.94,.86)*key;c+=vec3(.1,.034,.008)*F*smoothstep(.55,.0,R.y);' +
        'float A=1.-smoothstep(2.3,5.2,length(p*vec2(.86,1.15))+wob*.7);gl_FragColor=vec4(c,A);\n#include <colorspace_fragment>\n}' }));
    pool.rotation.x = -Math.PI / 2; pool.renderOrder = 0; scene.add(pool);

    /* 濺起來的墨滴 */
    var N = 64, drops = new T.InstancedMesh(new T.SphereGeometry(1, 14, 10), new T.MeshPhysicalMaterial({ color: 0x0a0706, roughness: .08, clearcoat: 1, envMapIntensity: 1.6 }), N), seeds = [], o = new T.Object3D();
    for (i = 0; i < N; i++) { var a = Math.random() * 6.283, s = .7 + Math.random() * 1.7; seeds.push([Math.cos(a) * s, 2.2 + Math.random() * 3.4, Math.sin(a) * s, .025 + Math.pow(Math.random(), 3) * .11, .5 + Math.random() * .5]); }
    drops.frustumCulled = false; scene.add(drops);

    function mix(a, b, k) { return a + (b - a) * k; }
    var ex = 0, ey = 0, mx = 0, my = 0;
    var free = new T.Object3D(), flat = new T.Object3D(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), vx = 0, vy = 0, held = false, lift = 0, dip = 0, sink = 0, whirl = 0, splashAt = FALL, force = 1, landed = true;
    function limit(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function roll(x, y) { free.rotateOnWorldAxis(Y, x); free.rotateOnWorldAxis(X, y); }
    function splash(f) { splashAt = t.value; force = f; again.value = 0; }
    function draw() {
      var T0 = t.value, k = T0 - FALL;
      if (k < 0) { // 落下
        var f = T0 / FALL; cd.position.set(mix(.5, 0, f), 6.4 - 6 * f * f, 0); cd.rotation.set(mix(-1.5, .1, f), mix(-1.6, .35, f), mix(1.1, .2, f));
      } else { // 沉下去再浮上來，之後緩慢漂
        var d = Math.exp(-1.35 * k), b = Math.sin(T0 * .8) * .05;
        cd.position.set(Math.sin(T0 * .33) * .05, .74 - d * (.34 * Math.cos(3.6 * k) + 1.75 * Math.sin(3.6 * k)) + b * (1 - d), 0);
        cd.rotation.set(-.3 + d * .4 * Math.cos(3 * k) + Math.sin(T0 * .62) * .03 + my * .16, .38 - d * .03 * Math.cos(2.6 * k) + Math.sin(T0 * .41) * .06 + mx * .4, .15 + d * .05 * Math.cos(3.3 * k) + Math.sin(T0 * .53) * .025);
      }
      cd.quaternion.premultiply(free.quaternion); cd.position.y += lift - dip;
      disc.rotation.z = Math.sin(T0 * .12) * .14 + whirl; k = k < 0 ? k : T0 - splashAt;
      for (var i = 0; i < N; i++) {
        var q = seeds[i], y = k < 0 ? -1 : .05 + q[1] * force * k - 4.9 * k * k;
        o.position.set(q[0] * (.55 + k), y, q[2] * (.45 + k * .8)); o.scale.setScalar(y < -.05 || k < 0 ? .0001 : q[3]); o.scale.y *= 1.5; o.updateMatrix(); drops.setMatrixAt(i, o.matrix);
      }
      drops.instanceMatrix.needsUpdate = true; gl.render(scene, cam);
    }
    var sharp = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
    return {
      soften: function () { if (sharp > .8) { sharp = Math.max(.75, sharp * .75); this.size(); } }, // 跑不動就先降解析度，不要掉格
      size: function () {
        var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
        gl.setPixelRatio(sharp); gl.setSize(w, h, false); cam.aspect = w / h;
        cam.position.set(0, 3.1, w / h > 1 ? 9.2 : 9.2 / Math.max(.62, w / h)); cam.lookAt(0, .62, 0);
        if (matchMedia('(min-width: 62em)').matches) cam.setViewOffset(w, h, -w * .2, 0, w, h); else cam.clearViewOffset(); // 寬螢幕把盒子放在右側，左邊留給文字
        cam.updateProjectionMatrix(); draw();
      },
      /* 封面好了才開始掉。先用落定的姿勢畫一次，材質都備妥，掉到一半才不會頓；接著同一格就換回還沒掉的樣子，不會被看到 */
      whenReady: function (fn) { wait = function () { t.value = 99; draw(); t.value = 0; draw(); fn(); }; if (loaded) ready(); },
      cancel: function () { wait = null; },
      above: function () { t.value = 0; splashAt = FALL; again.value = 99; stir.value = lift = dip = 0; free.quaternion.copy(flat.quaternion); }, // 還在畫面上方，看不到
      drop: function () { t.value = 0; splashAt = FALL; force = 1; again.value = 99; landed = false; vx = vy = dip = sink = 0; free.quaternion.copy(flat.quaternion); Dye.sfx('fall'); },
      still: function () { t.value = 99; splashAt = FALL; again.value = 99; stir.value = lift = dip = 0; landed = true; draw(); },
      hold: function (on) { held = on; if (on) vx = vy = 0; },
      drag: function (x, y) { roll(x, y); if (!Dye.moving()) draw(); },
      fling: function (x, y) { var s = Math.hypot(x, y), m = s > MAX ? MAX / s : 1; vx = x * m; vy = y * m; if (s > 3) Dye.sfx('flick'); },
      push: function (x, y) { var s = Math.hypot(vx + x, vy + y), m = s > MAX ? MAX / s : 1; vx = (vx + x) * m; vy = (vy + y) * m; if (s > 3) Dye.sfx('flick'); },
      knock: function () { if (!landed) return; var x = vx + (vx < 0 ? -1 : 1) * (2.4 + Math.random() * 2), y = vy + 1 + Math.random() * 1.5, s = Math.hypot(x, y), m = s > MAX ? MAX / s : 1; vx = x * m; vy = y * m; sink = 4.2; splash(.6); Dye.sfx('knock'); }, // 連續敲會越轉越快
      point: function (x, y) { ex = x; ey = y; },
      move: function (dt) { t.value += dt; again.value += dt;
        if (!landed && t.value >= FALL) { landed = true; Dye.sfx('slam'); }
        var v = Math.hypot(vx, vy), f = Math.exp(-dt * (v > 6 ? .45 : 1.1));
        if (!held) { roll(vx * dt, vy * dt); vx *= f; vy *= f; if (v < 1.6) free.quaternion.slerp(flat.quaternion, 1 - Math.exp(-dt * 1.7)); } // 慢下來就漂回原本的姿勢
        lift += (Math.min(1, v / 11) * .3 - lift) * (1 - Math.exp(-dt * 3)); sink -= dip * 60 * dt; sink *= Math.exp(-dt * 5); dip += sink * dt;
        stir.value += (Math.min(1, v / 9) - stir.value) * (1 - Math.exp(-dt * 4)); whirl += v * dt * .8; if (!held && v < 1.6) whirl += (Math.round(whirl / 6.28319) * 6.28319 - whirl) * (1 - Math.exp(-dt * 1.5)); // 停下來時封面轉正
        if (v > 7 && t.value - splashAt > .75) splash(.35 + v / 30);
        Dye.hum('wind', landed ? v / MAX : 0); mx += (ex - mx) * .05; my += (ey - my) * .05; draw(); }
    };
  }

  Dye.page('.case', function (box) {
    var view = box.view, raf = 0, last = 0, late = 0, seen = true, ran = false;
    if (!view) {
      try { view = box.view = build(box); } catch (e) { box.querySelectorAll('canvas').forEach(function (c) { c.remove(); }); box.classList.add('no-gl'); return; } // 沒有 WebGL
      box.classList.add('live');
    }
    var grip = null, touched = false, moved = 0, sp = [0, 0], lastMove = 0;
    box.setAttribute('role', 'button'); box.tabIndex = 0; // 鍵盤：Enter、空白鍵敲它，方向鍵轉它
    box.setAttribute('aria-label', '敲《浸墨》的光碟盒。透明盒子半沉在墨面上，光碟印著專輯封面，也可以用方向鍵轉動');
    function down(e) { if (e.button || grip !== null) return; touched = true; grip = e.pointerId; box.setPointerCapture(grip); moved = 0; sp = [0, 0]; box.lx = e.clientX; box.ly = e.clientY; box.classList.add('held'); view.hold(true); }
    function drag(e) {
      if (e.pointerId !== grip) return; var x = (e.clientX - box.lx) * .011, y = (e.clientY - box.ly) * .011, now = performance.now(), dt = Math.max(8, now - lastMove) / 1000;
      box.lx = e.clientX; box.ly = e.clientY; lastMove = now; moved += Math.abs(x) + Math.abs(y); view.drag(x, y);
      var k = Math.min(1, dt * 18); sp[0] += (x / dt * 1.4 - sp[0]) * k; sp[1] += (y / dt * 1.4 - sp[1]) * k;
    }
    function up(e) {
      if (e.pointerId !== grip) return; grip = null; box.classList.remove('held'); view.hold(false);
      if (moved < .06) { if (e.type === 'pointerup') hit(); } else if (!Dye.moving()) return; else if (performance.now() - lastMove < 90) view.fling(sp[0], sp[1]);
    }
    function hit() { if (Dye.moving()) view.knock(); else view.drag(.5, 0); }
    function click(e) { e.preventDefault(); if (!touched) hit(); touched = false; } // 換掉全站共用的點擊聲；報讀軟體只會送出 click
    function key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) hit(); return; }
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
      e.preventDefault(); if (!Dye.moving()) view.drag(d[0] * .3, d[1] * .3); else if (!e.repeat) view.push(d[0] * 5, d[1] * 5);
    }
    box.addEventListener('pointerdown', down); box.addEventListener('pointermove', drag); box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); box.addEventListener('click', click); box.addEventListener('keydown', key);
    function loop(now) { raf = requestAnimationFrame(loop); var gap = now - last, dt = Math.min(.04, gap / 1000); last = now; if (seen && gap > 28 && gap < 250) { if (++late > 15) { late = 0; view.soften(); } } else if (late) late--; if (seen) view.move(dt); else Dye.hum('wind', 0); }
    function go() { Dye.hum('wind', 0); cancelAnimationFrame(raf); if (Dye.moving()) { if (!ran) { view.above(); view.whenReady(function () { ran = true; view.drop(); run(); }); } else run(); } else { view.cancel(); view.still(); } }
    function run() { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }
    function point(e) { view.point(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5); }
    var ro = new ResizeObserver(view.size); ro.observe(box);
    var eye = new IntersectionObserver(function (l) { seen = l[l.length - 1].isIntersecting; }); eye.observe(box);
    if (Dye.moving()) view.above(); // 第一格就不能是落定的樣子，不然看起來像瞬移
    view.size(); go();
    document.addEventListener('dye-motion', go); addEventListener('pointermove', point, { passive: true });
    return function () { view.cancel(); cancelAnimationFrame(raf); Dye.hum('wind', 0); box.removeEventListener('pointerdown', down); box.removeEventListener('pointermove', drag); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); box.removeEventListener('click', click); box.removeEventListener('keydown', key); ro.disconnect(); eye.disconnect(); document.removeEventListener('dye-motion', go); removeEventListener('pointermove', point); };
  });
})();
