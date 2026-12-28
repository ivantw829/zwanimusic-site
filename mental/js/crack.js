/* 彩蛋：開啟網站時有一定機率（data/site.js 的 crack.chance）抽中，同一個瀏覽器碎過一次之後七天內不再抽（和官網的碎裂彩蛋一起算）。抽中後訪客第一次點擊會「把螢幕點碎」。
   幾秒後自動恢復，也可以再點一下提早恢復。裂痕只是蓋在最上面的一層畫，不會擋住任何按鈕和連結。
   想直接看效果：網址最後加上 #crack，再點一下畫面。 */
(function () {
  'use strict';
  var CFG = (window.SITE && SITE.crack) || {}, HOLD = CFG.holdMs || 10000, box = null, t0 = 0, timers = [];
  var forced = function () { return location.hash === '#crack'; };
  var REST = 7 * 864e5;
  function rested() { try { return Date.now() - (+localStorage.getItem('dye-crack') || 0) > REST; } catch (e) { return true; } }
  var armed = Math.random() < (CFG.chance || 0) && rested() || forced();
  addEventListener('hashchange', function () { if (forced()) armed = true; });
  window.Crack = { armed: function () { return armed; }, off: function () { armed = false; heal(); }, build: build };

  function R(a, b) { return a + Math.random() * (b - a); }

  /* ── 裂痕的幾何：從撞擊點往外裂，邊走邊微微轉向，沿路分岔 ── */
  function walk(x, y, a, len, w, depth, out, W, H) {
    var pts = [[x, y]], d = 0, bend = R(-.0004, .0004), kids = [];
    while (d < len) {
      var s = R(9, 34); d += s; bend = bend * .9 + R(-.00022, .00022); a += bend * s + R(-.03, .03);
      if (Math.random() < .05) a += R(-.24, .24);
      x += Math.cos(a) * s; y += Math.sin(a) * s; pts.push([x, y]);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) break;
      if (depth < 3 && Math.random() < .052 && d > 40) kids.push([x, y, a + (Math.random() < .5 ? -1 : 1) * R(.22, .75), (len - d) * R(.2, .75) + 30, w * R(.45, .75), depth + 1, d]);
    }
    out.push({ p: pts, w: w, len: d, depth: depth });
    kids.forEach(function (k) { if (out.length < 90) walk(k[0], k[1], k[2], k[3], k[4], k[5], out, W, H); });
  }
  function atR(c, r, o) { /* 裂痕在半徑 r 處的位置 */
    for (var i = 1; i < c.p.length; i++) { var a = c.p[i - 1], b = c.p[i], ra = Math.hypot(a[0] - o.x, a[1] - o.y), rb = Math.hypot(b[0] - o.x, b[1] - o.y); if (rb >= r && ra < r) { var k = (r - ra) / (rb - ra || 1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; } }
    return null;
  }

  /* 一道裂痕：玻璃斷面有厚度，所以是一條暗邊、一條隨角度忽明忽暗的亮邊，加上斷面折射出的細微色散 */
  function stroke(g, pts, w, light, power) {
    var i, n = pts.length, off = R(.8, 2.2) * (Math.random() < .5 ? -1 : 1), glint = R(0, 6), a, b;
    g.lineCap = 'round'; g.lineJoin = 'round';
    function line(dx, dy, lw, col) { g.beginPath(); pts.forEach(function (p, k) { if (k) g.lineTo(p[0] + dx, p[1] + dy); else g.moveTo(p[0] + dx, p[1] + dy); }); g.lineWidth = lw; g.strokeStyle = col; g.stroke(); }
    line(1.1, 1.5, w * 2.1, 'rgba(0,0,0,' + .5 * power + ')');
    line(-.7, 0, w * .7, 'rgba(255,70,60,' + .16 * power + ')'); line(.8, .3, w * .7, 'rgba(70,170,255,' + .2 * power + ')');
    for (i = 1; i < n; i++) {
      a = pts[i - 1]; b = pts[i];
      var th = Math.atan2(b[1] - a[1], b[0] - a[0]), f = 1 - .62 * i / n, br = Math.pow(Math.abs(Math.sin(th - light)), 1.6) * .75 + .12;
      br *= .62 + .38 * Math.sin(i * .9 + glint) + (Math.random() < .07 ? .5 : 0);
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineWidth = Math.max(.45, w * f); g.strokeStyle = 'rgba(236,242,246,' + Math.min(1, Math.max(.07, br) * power).toFixed(3) + ')'; g.stroke();
      if (Math.random() < .55) { g.beginPath(); g.moveTo(a[0] + off * f, a[1] + off * .6 * f); g.lineTo(b[0] + off * f, b[1] + off * .6 * f); g.lineWidth = .5; g.strokeStyle = 'rgba(225,235,240,' + (.34 * br * power).toFixed(3) + ')'; g.stroke(); }
      /* 斷面上的貝殼狀小崩角 */
      if (Math.random() < .10 * power) { var q = R(2, 7) * w, m = R(.2, .8), cx = a[0] + (b[0] - a[0]) * m, cy = a[1] + (b[1] - a[1]) * m, side = Math.random() < .5 ? 1 : -1;
        g.beginPath(); g.moveTo(cx - Math.cos(th) * q, cy - Math.sin(th) * q); g.quadraticCurveTo(cx - Math.sin(th) * q * .7 * side, cy + Math.cos(th) * q * .7 * side, cx + Math.cos(th) * q * 1.2, cy + Math.sin(th) * q * 1.2); g.closePath(); g.fillStyle = 'rgba(240,246,250,' + R(.08, .42).toFixed(2) + ')'; g.fill(); }
    }
  }

  function layer(W, H, dpr) { var c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; var g = c.getContext('2d'); g.scale(dpr, dpr); return { c: c, g: g }; }

  /* ── 液晶損壞：撞擊點漏液的黑斑，和貫穿整個畫面的壞線 ── */
  function lcd(L, o, W, H, cracks) {
    var g = L.g, S = Math.min(W, H), i, x, k;
    var n = Math.round(R(5, 9)), cols = ['0,255,120', '255,0,170', '0,225,255', '255,255,255', '255,40,40', '70,90,255', '255,235,0'];
    for (i = 0; i < n; i++) {
      x = Math.round(o.x + (Math.random() - .5) * (Math.random() < .6 ? S * .16 : S * .75)); k = Math.random() < .75 ? 1 : 2;
      var from = Math.random() < .55 ? 0 : o.y, to = from ? H : Math.random() < .5 ? H : o.y;
      g.fillStyle = 'rgba(' + cols[Math.floor(R(0, cols.length))] + ',' + R(.5, .95).toFixed(2) + ')'; g.fillRect(x, from, k, to - from);
    }
    /* 一整束驅動失效的直條 */
    var bw = Math.round(R(10, 26)), bx = Math.round(o.x + R(-S * .1, S * .08));
    for (i = 0; i < bw; i++) if (Math.random() < .72) { g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.92)' : 'rgba(' + [R(0, 90), R(70, 190), R(90, 220)].map(Math.round).join() + ',' + R(.1, .5).toFixed(2) + ')'; g.fillRect(bx + i, 0, 1, H); }
    /* 漏液：不規則的黑斑，邊緣泛紫，沿著裂痕滲出去 */
    function blob(r, col, seed) { g.beginPath(); for (var a = 0; a <= 72; a++) { var t = a / 72 * 6.2832, q = r * (1 + .17 * Math.sin(t * 2 + seed) + .10 * Math.sin(t * 3 + seed * 2.1) + .05 * Math.sin(t * 5 + seed * 3.7) + .012 * Math.sin(t * 13 + seed)); g.lineTo(o.x + Math.cos(t) * q * 1.15, o.y + Math.sin(t) * q); } g.fillStyle = col; g.fill(); }
    var r = S * R(.075, .105), sd = R(0, 6);
    g.save(); g.filter = 'blur(5px)'; blob(r * 1.13, 'rgba(62,24,120,.5)', sd); blob(r * 1.06, 'rgba(16,5,36,.85)', sd); g.filter = 'blur(1.2px)'; blob(r, '#010103', sd); g.filter = 'none';
    cracks.slice(0, 9).forEach(function (c) { if (Math.random() < .3) return; var m = r * R(1.3, 2.5), w = R(3, 9); for (var j = 1; j < c.p.length; j++) { var d = Math.hypot(c.p[j][0] - o.x, c.p[j][1] - o.y); if (d > m) break; g.beginPath(); g.moveTo(c.p[j - 1][0], c.p[j - 1][1]); g.lineTo(c.p[j][0], c.p[j][1]); g.lineCap = 'round'; g.lineWidth = w * (1 - d / m) + 1; g.strokeStyle = 'rgba(3,1,8,.93)'; g.stroke(); } });
    g.restore();
  }

  function build(px, py) {
    var W = innerWidth, H = innerHeight, S = Math.min(W, H), D = Math.hypot(W, H), dpr = Math.min(2, devicePixelRatio || 1), o = { x: px, y: py }, light = R(-1, -.5);
    var n = Math.round(R(12, 17)), a0 = R(0, 6.28), i, j, main = [], late = [], all = [];
    for (i = 0; i < n; i++) {
      var out = [], long = Math.random() < .5 || i % 3 === 0; walk(o.x + R(-3, 3), o.y + R(-3, 3), a0 + (i + R(-.33, .33)) / n * 6.2832, long ? D * R(.5, 1.1) : S * R(.14, .5), R(1.1, 2.1), 0, out, W, H);
      main.push(out[0]); all = all.concat(out);
    }
    var ends = main.filter(function (c) { var e = c.p[c.p.length - 1]; return e[0] > 0 && e[1] > 0 && e[0] < W && e[1] < H; });
    ends.slice(0, 5).forEach(function (c, k) { var e = c.p[c.p.length - 1], b = c.p[c.p.length - 2] || c.p[0], q = []; walk(e[0], e[1], Math.atan2(e[1] - b[1], e[0] - b[0]), S * R(.3, .9), c.w * .7, 1, q, W, H); late.push({ s: k % 2, l: q }); });

    var A = layer(W, H, dpr), B = layer(W, H, dpr), C = layer(W, H, dpr), E = layer(W, H, dpr), g = B.g;
    lcd(A, o, W, H, main);

    /* 玻璃裂開後每一片的角度差一點點，反光就不一樣 */
    for (i = 0; i < n; i++) {
      var c1 = main[i], c2 = main[(i + 1) % n], v = R(-1, 1), lim = Math.min(c1.len, c2.len, S * R(.35, 1.1));
      g.beginPath(); g.moveTo(o.x, o.y); c1.p.forEach(function (p) { if (Math.hypot(p[0] - o.x, p[1] - o.y) < lim) g.lineTo(p[0], p[1]); }); c2.p.slice().reverse().forEach(function (p) { if (Math.hypot(p[0] - o.x, p[1] - o.y) < lim) g.lineTo(p[0], p[1]); }); g.closePath();
      var gr = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, lim); gr.addColorStop(0, v > 0 ? 'rgba(225,235,245,' + (.17 * v).toFixed(3) + ')' : 'rgba(0,0,0,' + (-.42 * v).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fill();
    }
    /* 蛛網狀的同心裂痕，越外圈越稀 */
    var rad = S * .018;
    while (rad < S * .62) {
      var keep = Math.min(.95, .13 + 1.0 * Math.exp(-rad / (S * .10)));
      for (i = 0; i < n; i++) if (Math.random() < keep) {
        var p = atR(main[i], rad * R(.86, 1.14), o), q = atR(main[(i + 1) % n], rad * R(.86, 1.14), o); if (!p || !q) continue;
        var pts = [p], m = 4, sag = R(-.02, .10); for (j = 1; j < m; j++) { var k = j / m, h = Math.sin(k * 3.1416) * sag; pts.push([p[0] + (q[0] - p[0]) * k + (p[0] - o.x) * h + R(-1.2, 1.2), p[1] + (q[1] - p[1]) * k + (p[1] - o.y) * h + R(-1.2, 1.2)]); } pts.push(q);
        if (Math.random() < .25 && rad > S * .08) pts = pts.slice(0, 3);
        stroke(g, pts, R(.55, 1.15), light, R(.55, 1));
        if (Math.random() < .32) { g.beginPath(); g.moveTo(p[0], p[1]); pts.forEach(function (z) { g.lineTo(z[0], z[1]); }); var f = atR(main[i], rad * .72, o); if (f) { g.lineTo(f[0], f[1]); g.closePath(); g.fillStyle = Math.random() < .5 ? 'rgba(235,242,248,' + R(.03, .16).toFixed(3) + ')' : 'rgba(0,0,0,' + R(.1, .4).toFixed(3) + ')'; g.fill(); } }
      }
      rad *= R(1.24, 1.5);
    }
    all.sort(function (a, b) { return b.depth - a.depth; }).forEach(function (c) { stroke(g, c.p, c.w, light, c.depth ? .8 : 1); });
    /* 撞擊點：壓碎成粉的玻璃 */
    var cr = S * R(.016, .024);
    for (i = 0; i < 340; i++) { var t = R(0, 6.2832), d = cr * Math.pow(Math.random(), .75) * (Math.random() < .12 ? R(1.4, 3.4) : 1), x = o.x + Math.cos(t) * d, y = o.y + Math.sin(t) * d, z = R(.5, 3.4), u = R(0, 6.28), al = Math.random();
      g.beginPath(); g.moveTo(x + Math.cos(u) * z, y + Math.sin(u) * z); g.lineTo(x + Math.cos(u + 2) * z * R(.4, 1), y + Math.sin(u + 2) * z); g.lineTo(x + Math.cos(u + 4) * z, y + Math.sin(u + 4) * z * R(.4, 1)); g.closePath(); g.fillStyle = al < .55 ? 'rgba(244,248,250,' + R(.25, .95).toFixed(2) + ')' : al < .8 ? 'rgba(150,165,178,' + R(.3, .8).toFixed(2) + ')' : 'rgba(0,0,0,' + R(.4, .9).toFixed(2) + ')'; g.fill(); }
    late.forEach(function (e) { e.l.forEach(function (c) { stroke(e.s ? E.g : C.g, c.p, c.w, light, .85); }); });
    return [A.c, B.c, C.c, E.c];
  }

  function heal() {
    if (!box) return; var b = box; box = null; timers.forEach(clearTimeout); timers = [];
    removeEventListener('pointerdown', early, true); removeEventListener('keydown', early, true);
    b.firstChild.remove();
    var n = document.createElement('p'); n.className = 'crack-note'; n.setAttribute('role', 'status'); n.textContent = CFG.note || '騙你的，螢幕沒壞。'; b.append(n);
    setTimeout(function () { b.remove(); }, 3200);
  }
  function early() { if (performance.now() - t0 > 1200) heal(); }

  function smash(x, y) {
    if (box || !document.body) return;
    var ls = build(x, y), g = document.createElement('div'); box = document.createElement('div'); box.className = 'crack';
    g.setAttribute('aria-hidden', 'true'); ls[2].style.visibility = ls[3].style.visibility = 'hidden'; ls.forEach(function (c) { g.append(c); }); box.append(g);
    function go() {
      if (!box) return; document.body.append(box); t0 = performance.now(); if (window.Sound) Sound.play('crack');
      timers.push(setTimeout(function () { ls[2].style.visibility = ''; }, 340), setTimeout(function () { ls[3].style.visibility = ''; }, 950), setTimeout(heal, HOLD));
      addEventListener('pointerdown', early, true); addEventListener('keydown', early, true);
    }
    /* 等音效準備好再一起出現，最多等半秒 */
    var wait = window.Sound && Sound.ready ? Sound.ready() : null;
    if (wait) Promise.race([wait, new Promise(function (r) { setTimeout(r, 500); })]).then(go); else go();
  }
  addEventListener('click', function (e) {
    if (!armed || document.documentElement.classList.contains('loading') || !e.isTrusted || (!e.clientX && !e.clientY)) return;
    var t = e.target.closest ? e.target : document.body;
    /* 正在讀投稿、看頁尾求助資訊、要離開網站或調音效時，不要嚇人 */
    if (t.closest('.pool,.foot,.fx-controls,a[target=_blank],#erase,dialog')) return;
    armed = false; if (!forced()) try { localStorage.setItem('dye-crack', Date.now()); } catch (x) {} smash(e.clientX, e.clientY);
  }, true);
})();
