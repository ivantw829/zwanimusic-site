// 自轉的星球，旁邊有月球和太陽。關掉動畫時停在一格，裝置不支援 WebGL 時顯示 images/planet-still.webp。
(function () {
  'use strict';
  var T = window.THREE;
  // 螢幕網點：亮度越低，點越小
  var DOTS = 'float dots(vec2 f,float size){vec2 g=mat2(.7071,-.7071,.7071,.7071)*f/size;return length(fract(g)-.5);}';

  function build(box) {
    var gl = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    gl.setClearColor(0x01030a, 1); box.appendChild(gl.domElement);
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 100), px = { value: 1 }, time = { value: 0 };
    var sun = new T.Vector3(-5.6, 2.5, -3.2), lamp = new T.Vector3(-.78, .42, .46).normalize();
    var world = new T.Group(); world.rotation.z = -.36; scene.add(world);

    /* 星球 */
    var map = new T.Texture(); map.colorSpace = T.NoColorSpace; map.wrapS = T.RepeatWrapping; map.anisotropy = 8;
    var skin = new T.ShaderMaterial({
      uniforms: { map: { value: map }, lamp: { value: lamp }, px: px, time: time },
      vertexShader: 'varying vec3 n,v;varying vec2 u;void main(){u=uv;vec4 w=modelMatrix*vec4(position,1.);n=normalize(mat3(modelMatrix)*normal);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: 'uniform sampler2D map;uniform vec3 lamp;uniform float px,time;varying vec3 n,v;varying vec2 u;' + DOTS +
        'void main(){vec3 N=normalize(n);float m=texture2D(map,u).r,d=dot(N,lamp),day=smoothstep(-.35,.75,d),dot_=dots(gl_FragCoord.xy,5.*px);' +
        'float lit=1.-smoothstep(day*.8-.06,day*.8+.02,dot_);' +
        'vec3 sea=mix(vec3(.006,.016,.05),vec3(.02,.075,.21),day);vec3 c=sea+vec3(.02,.07,.2)*lit*.5;' +
        'vec3 town=mix(vec3(.06,.24,.72),vec3(.93,.97,1.),lit*smoothstep(.0,.5,day)+.12);c=mix(c,town,m);' +
        'vec2 g=abs(fract(u*vec2(24.,12.))-.5);vec2 w=fwidth(u*vec2(24.,12.));float line=max(smoothstep(.5-w.x*1.1,.5,g.x),smoothstep(.5-w.y*1.1,.5,g.y));c+=vec3(.12,.42,1.)*line*.38;' +
        'float s=fract(time*.045),b=u.y-(1.1-s*1.2);float band=exp(-abs(b)*140.)+(b>0.?exp(-b*16.)*.3:0.);c+=vec3(.25,.62,1.)*band*(.4+m*.8);' +
        'float rim=pow(1.-max(dot(N,normalize(v)),0.),3.);c+=vec3(.12,.45,1.)*rim*(.45+day*1.1);gl_FragColor=vec4(c,1.);}'
    });
    var ball = new T.Mesh(new T.SphereGeometry(2, 96, 64), skin); world.add(ball);
    var img = new Image(); img.onload = function () { map.image = img; map.needsUpdate = true; towers(img); if (!Dye.moving()) draw(); }; img.src = window.DYE_MAP;

    /* 從陸地長出來的高塔 */
    function towers(img) {
      var c = document.createElement('canvas'); c.width = 360; c.height = 180;
      var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 360, 180);
      var d = g.getImageData(0, 0, 360, 180).data, spots = [], seed = 5;
      function r() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
      for (var i = 0; i < 9000 && spots.length < 460; i++) { var x = r() * 360 | 0, y = 24 + r() * 126 | 0; if (d[(y * 360 + x) * 4] > 95) spots.push([(x + .5) / 360, 1 - (y + .5) / 180]); }
      var mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x9fd0ff }), spots.length), o = new T.Object3D(), up = new T.Vector3(0, 1, 0);
      spots.forEach(function (s, i) {
        var a = s[0] * Math.PI * 2, b = (1 - s[1]) * Math.PI, dir = new T.Vector3(-Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)), h = .02 + Math.pow(r(), 5) * .24;
        o.position.copy(dir).multiplyScalar(2 + h / 2); o.quaternion.setFromUnitVectors(up, dir); o.scale.set(.008 + r() * .008, h, .008 + r() * .008); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      });
      ball.add(mesh);
    }

    /* 大氣光暈 */
    world.add(new T.Mesh(new T.SphereGeometry(2.22, 64, 48), new T.ShaderMaterial({
      transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false, uniforms: { lamp: { value: lamp } },
      vertexShader: 'varying vec3 n,v;void main(){vec4 w=modelMatrix*vec4(position,1.);n=normalize(mat3(modelMatrix)*normal);v=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
      fragmentShader: 'uniform vec3 lamp;varying vec3 n,v;void main(){float a=pow(max(-dot(normalize(n),normalize(v)),0.)*2.1,2.6);gl_FragColor=vec4(vec3(.12,.46,1.)*a*(.35+.9*smoothstep(-.6,.8,dot(normalize(n),lamp))),1.);}'
    })));

    /* 軌道環：細線、刻度、繞行的光點 */
    function lines(pts, color, opacity) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); return new T.LineSegments(g, new T.LineBasicMaterial({ color: color, transparent: true, opacity: opacity })); }
    var rings = [[2.62, 1.32, .1, 180, .8], [3.02, 1.7, -.42, 120, .5], [3.5, 1.45, .3, 72, .35]].map(function (r, k) {
      var p = [], g = new T.Group();
      for (var i = 0; i < 360; i++) { var a = i * Math.PI / 180, b = (i + 1) * Math.PI / 180; if (k === 1 && i % 12 > 7) continue; p.push(Math.cos(a) * r[0], Math.sin(a) * r[0], 0, Math.cos(b) * r[0], Math.sin(b) * r[0], 0); }
      for (i = 0; i < r[3]; i++) { a = i / r[3] * Math.PI * 2; b = r[0] + (i % 10 ? .035 : .11); p.push(Math.cos(a) * r[0], Math.sin(a) * r[0], 0, Math.cos(a) * b, Math.sin(a) * b, 0); }
      g.add(lines(p, 0x8cc4ff, r[4])); g.rotation.set(r[1], r[2], 0);
      var sat = new T.Mesh(new T.BoxGeometry(.07, .07, .07), new T.MeshBasicMaterial({ color: 0xffffff })); sat.position.x = r[0]; g.add(sat); scene.add(g); return g;
    });

    /* 背後的菱形圖騰：一層層轉四十五度的方框 */
    var totem = new T.Group(), P = [];
    [2.9, 3.05, 3.7, 4.3, 4.38].forEach(function (s, k) {
      var c = [[0, s], [s, 0], [0, -s], [-s, 0]];
      for (var i = 0; i < 4; i++) {
        var a = c[i], b = c[(i + 1) % 4]; P.push(a[0], a[1], 0, b[0], b[1], 0);
        if (k === 1 || k === 3) for (var j = 1; j < 44; j++) { if (k === 3 && j % 11 < 4) continue; var t = j / 44, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, l = k === 1 ? .03 : .02; P.push(x, y, 0, x * (1 + l), y * (1 + l), 0); }
      }
    });
    [[0, 4.7], [4.7, 0], [0, -4.7], [-4.7, 0]].forEach(function (c) { [.14, .24].forEach(function (s) { P.push(c[0], c[1] + s, 0, c[0] + s, c[1], 0, c[0] + s, c[1], 0, c[0], c[1] - s, 0, c[0], c[1] - s, 0, c[0] - s, c[1], 0, c[0] - s, c[1], 0, c[0], c[1] + s, 0); }); });
    totem.add(lines(P, 0x5fa8ff, .42)); totem.position.z = -2.4; scene.add(totem);

    /* 月球 */
    var moon = new T.Mesh(new T.SphereGeometry(.42, 48, 32), new T.ShaderMaterial({
      uniforms: { lamp: { value: lamp }, px: px },
      vertexShader: 'varying vec3 n,p;void main(){p=position;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 lamp;uniform float px;varying vec3 n,p;' + DOTS +
        'vec3 h(vec3 q){return fract(sin(vec3(dot(q,vec3(127.1,311.7,74.7)),dot(q,vec3(269.5,183.3,246.1)),dot(q,vec3(113.5,271.9,124.6))))*43758.5);}' +
        'float pit(vec3 q){vec3 i=floor(q),f=fract(q);float a=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 o=vec3(x,y,z),r=h(i+o);float R=.18+r.x*.3,d=length(o+r-f)/R;a+=d<1.?-.5*(1.-d*d):.32*exp(-(d-1.)*9.);}return a;}' +
        'void main(){float l=max(dot(normalize(n),lamp),0.)*1.05+pit(p*5.)*.38+pit(p*11.)*.2;float on=1.-smoothstep(clamp(l,0.,1.)*.78-.05,clamp(l,0.,1.)*.78+.03,dots(gl_FragCoord.xy,4.*px));gl_FragColor=vec4(mix(vec3(.012,.03,.085),vec3(.9,.95,1.),on),1.);}'
    }));
    scene.add(moon);

    /* 太陽：藍白光、網點日冕 */
    var star = new T.Mesh(new T.PlaneGeometry(9, 9), new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { px: px, time: time },
      vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform float px,time;varying vec2 u;' + DOTS +
        'void main(){float r=length(u),a=atan(u.y,u.x);float core=1.-smoothstep(.115,.122,r);float ray=.5+.5*sin(a*14.+time*.12)*sin(a*5.-time*.07);float co=clamp((.62+ray*.3-r)*1.35,0.,1.)*step(.122,r);float d=1.-smoothstep(co*.7-.05,co*.7+.02,dots(gl_FragCoord.xy,7.*px));' +
        'float ring=smoothstep(.006,.0,abs(r-.17))+smoothstep(.004,.0,abs(r-.24))*step(.2,fract(a*3.2));vec3 c=vec3(1.)*core+vec3(.32,.66,1.)*d*co*.95+vec3(.7,.86,1.)*ring*.7+vec3(.16,.45,1.)*exp(-r*5.)*.75;gl_FragColor=vec4(c*smoothstep(1.,.75,r),1.);}'
    }));
    scene.add(star);

    /* 星點 */
    var s = 9, q = [], i; function rnd() { s = s * 16807 % 2147483647; return s / 2147483647; }
    for (i = 0; i < 700; i++) q.push((rnd() - .5) * 46, (rnd() - .5) * 28, -9 - rnd() * 14);
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(q, 3));
    var sky = new T.Points(g, new T.PointsMaterial({ color: 0xbcdcff, size: .045 })); scene.add(sky);

    var mx = 0, my = 0, ex = 0, ey = 0;
    addEventListener('pointermove', function (e) { ex = e.clientX / innerWidth - .5; ey = e.clientY / innerHeight - .5; }, { passive: true });
    function size() {
      var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      var r = Math.min(devicePixelRatio || 1, 2); gl.setPixelRatio(r); gl.setSize(w, h, false); px.value = r;
      cam.aspect = w / h; cam.position.z = w / h > 1.25 ? 10.6 : 10.6 * Math.min(1.75, 1.25 / (w / h)); cam.updateProjectionMatrix();
      var tall = w / h < 1; star.position.set(tall ? -2.1 : sun.x, tall ? 5.2 : sun.y, sun.z); draw();
    }
    function draw() {
      var t = time.value, wide = box.clientWidth > box.clientHeight;
      ball.rotation.y = 2.75 + t * .075; totem.rotation.z = t * .012;
      rings.forEach(function (r, i) { r.children[1].parent.rotation.z = t * [.09, -.06, .04][i]; });
      var a = .55 + t * .05; moon.position.set(Math.cos(a) * (wide ? 4.3 : 2.5), wide ? 1.15 + Math.sin(a * .7) * .5 : -3.1, Math.sin(a) * 1.8 + .4); moon.rotation.y = t * .08;
      cam.position.x = mx * 1.1; cam.position.y = -my * .8; cam.lookAt(0, 0, 0);
      gl.render(scene, cam);
    }
    return { size: size, draw: draw, move: function (dt) { time.value += dt; mx += (ex - mx) * .04; my += (ey - my) * .04; draw(); } };
  }

  Dye.page('.orbit', function (box) {
    var view = box.view, raf = 0, last = 0;
    if (!view) {
      try { view = box.view = build(box); } catch (e) { box.querySelectorAll('canvas').forEach(function (c) { c.remove(); }); return; } // 沒有 WebGL
      box.classList.add('live');
    }
    function loop(now) { raf = requestAnimationFrame(loop); view.move(Math.min(.05, (now - last) / 1000)); last = now; }
    function go() { cancelAnimationFrame(raf); if (Dye.moving()) { last = performance.now(); raf = requestAnimationFrame(loop); } else view.draw(); }
    var ro = new ResizeObserver(view.size); ro.observe(box); view.size(); go();
    document.addEventListener('dye-motion', go);
    return function () { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('dye-motion', go); };
  });
})();
