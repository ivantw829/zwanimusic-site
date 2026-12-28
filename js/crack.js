// 螢幕碎裂彩蛋：每次進入一個頁面有 0.5% 的機率，同一個瀏覽器出現過一次之後七天內不會再出現（和 mental/ 的碎裂彩蛋一起算）；五秒後螢幕從邊框裂開，裂紋和漏液晶一路蔓延，約 90 秒後整個螢幕漏滿，接著一門光砲用十秒把螢幕修好。
// 沒有任何現成圖片或錄音：裂紋是模擬玻璃裂開的過程長出來的，光影由顯示卡即時計算，聲音是逐個樣本合成的，所以每次都不一樣。
// 純裝飾，不擋滑鼠和鍵盤，按 Esc 可以立刻收掉；訪客關掉動畫時不會出現。
// 想看效果：網址後面加 ?crack 一定會出現；加 ?crack=數字，同樣大小的視窗每次都裂成同一個樣子；再加 &fix 直接跳到修復前三秒。
(function () {
  'use strict';
  var CHANCE = .005, REST = 7 * 864e5, WAIT = 5, LAST = 90, FIX = 10; // 機率；出現過之後休息多久（毫秒）；進入頁面後幾秒裂開；裂開後幾秒開始修；修復共幾秒
  var FULL = LAST * .97, SPREAD = LAST * .8, READY = 2, RATE = 44100; // 第幾秒整個螢幕漏滿；第幾秒裂紋佈滿；提早幾秒開始準備；聲音取樣率
  var PI = Math.PI, live = null;
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }

  function pour(t) { var s = clamp(t / FULL, 0, 1); return .92 * Math.pow(s, 1.08) + .08 * (1 - Math.exp(-s * 40)); } // 漏液晶的進度：剛裂開湧得快，之後慢慢淹

  /* ---------- 骰子：同一個種子永遠擲出同一串數字 ---------- */
  function dice(seed) {
    var a = seed >>> 0;
    function R() { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    R.to = function (x, y) { return x + R() * (y - x); };
    R.int = function (x, y) { return Math.floor(R.to(x, y + 1)); };
    R.odds = function (p) { return R() < p; };
    R.sign = function () { return R() < .5 ? -1 : 1; };
    R.bell = function () { return Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * PI * R()); };
    R.pick = function (o) { var sum = 0, k; for (k in o) sum += o[k]; var x = R() * sum; for (k in o) { x -= o[k]; if (x <= 0) return k; } return k; };
    return R;
  }

  /* ---------- 裂紋：每條裂縫有一個尖端，一步一步往前走，會慢慢轉彎、分岔，碰到別的裂縫就停在那裡 ----------
     kind：corner 摔到角、edge 撞到邊、stress 受力裂開一長條、pinch 邊框被夾到好幾處 */
  function shatter(W, H, u, R, room, day) {
    var paths = [], cells = new Map(), events = [], hits = [], CELL = 18 * u, steps = 0, latest = 0;
    var dense = R.to(.65, 1.5), side = R.pick(room), kind = R.pick({ corner: .3, edge: .34, stress: .16, pinch: .2 });

    function spot(s, q, deep) { return s === 'left' ? [deep, q * H, 0] : s === 'right' ? [W - deep, q * H, PI] : s === 'top' ? [q * W, deep, PI / 2] : [q * W, H - deep, -PI / 2]; }
    function cellsOf(ax, ay, bx, by, each) {
      for (var i = Math.floor(Math.min(ax, bx) / CELL), I = Math.floor(Math.max(ax, bx) / CELL); i <= I; i++)
        for (var j = Math.floor(Math.min(ay, by) / CELL), J = Math.floor(Math.max(ay, by) / CELL); j <= J; j++) each((i + 99) * 9999 + j);
    }
    function wall(ax, ay, bx, by, id, n) { var s = [ax, ay, bx, by, id, n]; cellsOf(ax, ay, bx, by, function (k) { var c = cells.get(k); if (c) c.push(s); else cells.set(k, [s]); }); }
    function meet(ax, ay, bx, by, p) { // 這一步會不會撞上別的裂縫
      var best = null, dx = bx - ax, dy = by - ay;
      cellsOf(ax, ay, bx, by, function (k) {
        (cells.get(k) || []).forEach(function (s) {
          if (s[4] === p.id ? s[5] > p.pts.length - 9 : s[4] === p.from && p.gone < p.step * 4) return;
          var ex = s[2] - s[0], ey = s[3] - s[1], det = dx * ey - dy * ex; if (Math.abs(det) < 1e-6) return;
          var t = ((s[0] - ax) * ey - (s[1] - ay) * ex) / det, v = ((s[0] - ax) * dy - (s[1] - ay) * dx) / det;
          if (t >= 0 && t <= 1 && v >= 0 && v <= 1 && (!best || t < best.t)) best = { t: t, a: Math.atan2(ey, ex) };
        });
      });
      return best;
    }
    function tip(x, y, a, left, t, o) { // 新的裂縫
      var p = { id: paths.length, x: x, y: y, a: a, left: left, t: t, gone: 0, k: 0, k0: 0, step: 5 * u, speed: 16000 * u, wob: .00125 / u, fork: 0, w: .6, rib: R.to(.6, 4.4) * u, from: -1, lit: R.to(.6, 1.15), fine: 0, seed: R.to(0, 90), main: 0 };
      for (var k in o || {}) p[k] = o[k];
      p.k = p.k0; p.pts = [[x, y, t, 0]]; paths.push(p); return p;
    }
    function walk(list) { // 所有尖端同時前進
      while (list.length && steps < 60000) {
        for (var i = list.length - 1; i >= 0; i--) {
          var p = list[i]; steps++;
          p.k += (p.k0 - p.k) * .1 + R.bell() * p.wob; p.a += p.k * p.step;
          if (p.goal) { var to = Math.atan2(p.goal.y - p.y, p.goal.x - p.x) - p.a; to -= Math.round(to / (2 * PI)) * 2 * PI; p.a += clamp(to, -1, 1) * .012; if (Math.hypot(p.goal.x - p.x, p.goal.y - p.y) < 30 * u) p.goal = null; } // 應力往還完整的地方帶
          if (R.odds(.004)) p.k += R.sign() * R.to(.002, .011) / u; // 偶爾碰到玻璃裡的瑕疵，急轉一下
          var look = meet(p.x, p.y, p.x + Math.cos(p.a) * 24 * u, p.y + Math.sin(p.a) * 24 * u, p);
          if (look && !p.fine) { var turn = look.a + PI / 2 - p.a; turn -= Math.round(turn / PI) * PI; p.a += turn * .1; } // 快碰到別的裂縫時，會轉成垂直接上去
          var x = p.x + Math.cos(p.a) * p.step, y = p.y + Math.sin(p.a) * p.step, h = meet(p.x, p.y, x, y, p), part = h ? h.t : 1;
          x = p.x + (x - p.x) * part; y = p.y + (y - p.y) * part;
          p.gone += p.step * part; p.t += p.step * part / p.speed; wall(p.x, p.y, x, y, p.id, p.pts.length); p.pts.push([x, y, p.t, p.gone]); latest = Math.max(latest, p.t); p.x = x; p.y = y; p.left -= p.step;
          var out = x < -24 || y < -24 || x > W + 24 || y > H + 24; p.stuck = !!h || out;
          if (!p.stuck && p.left > 70 * u && R() < p.fork * p.step) { // 分岔：能量分成兩份，兩邊各偏一點
            var sg = R.sign(), way = R.to(.28, .95), kid = tip(p.x, p.y, p.a + sg * way, p.left * R.to(.16, .62), p.t, { from: p.id, w: p.w * .78, speed: p.speed, fork: p.fork * .8, wob: p.wob, main: p.main * .5, hit: p.hit });
            p.a -= sg * way * .16; list.push(kid);
          }
          if (p.stuck || p.left <= 0) list.splice(i, 1);
        }
      }
    }
    function at(p, far) { for (var i = 1; i < p.pts.length; i++) { var q = p.pts[i]; if (Math.hypot(q[0] - p.hit.x, q[1] - p.hit.y) >= far) return i; } return 0; }

    function strike(h, rays, spread, power, giants) {
      hits.push(h); rays = Math.max(3, Math.round(rays * (.6 + dense * .45))); var i, j, list = [], big = Math.max(W, H);
      for (i = 0; i < rays; i++) {
        var a = h.a + spread * ((i + .5 + R.to(-.4, .4)) / rays * 2 - 1), r0 = R.to(0, .35) * h.r;
        list.push(tip(h.x + Math.cos(a) * r0, h.y + Math.sin(a) * r0, a + R.to(-.12, .12), power * u * (70 + 760 * Math.pow(R(), 2.3)), h.t, { fork: 1 / (R.to(190, 420) * u), w: R.to(.55, .95), main: 1, hit: h, speed: R.to(12000, 22000) * u }));
      }
      for (i = 0; i < giants; i++) { var g = R.int(0, rays - 1); list[g].left = big * R.to(.55, 1.35); list[g].w = R.to(.85, 1.15); }
      var rayset = list.slice(); walk(list);
      // 同心裂縫：從一條放射裂縫接到隔壁那條，越外圈越少
      var ring = h.r * R.to(.9, 1.5), way = R.sign(), rings = Math.round(R.int(3, 7) * (.5 + dense * .5)), cross = [];
      for (j = 0; j < rings; j++, ring *= R.to(1.28, 1.75)) rayset.forEach(function (p) {
        if (!R.odds(.95 * Math.exp(-j * .21))) return; var far = ring * R.to(.84, 1.18), n = at(p, far); if (!n) return;
        var q = p.pts[n], out = Math.atan2(q[1] - h.y, q[0] - h.x);
        cross.push(tip(q[0], q[1], out + way * (PI / 2 + R.to(-.2, .2)), far * R.to(.6, 1.7), q[2] + R.to(.004, .05), { from: p.id, k0: way / far * R.to(.1, .95), w: R.to(.35, .7), speed: 9000 * u, hit: h, lit: R.to(.5, 1.1) }));
      });
      walk(cross);
      // 撞擊點：碎成一小片一小片
      var bits = []; for (i = 0; i < 20 + 46 * dense * Math.min(1.3, h.r / (46 * u)); i++) {
        var d = h.r * 1.25 * Math.pow(R(), .75), b = R.to(-PI, PI);
        bits.push(tip(h.x + Math.cos(b) * d, h.y + Math.sin(b) * d, R.to(-PI, PI), h.r * R.to(.12, .75), h.t + d / (9000 * u), { fine: 1, step: 2.4 * u, wob: .006 / u, w: R.to(.25, .6), rib: R.to(.4, 3) * u, speed: 7000 * u, hit: h, lit: R.to(.45, 1.2) }));
      }
      walk(bits);
    }
    function chip(s, q, half, t) { // 邊緣崩掉的貝殼狀小片：一道平滑的弧，裡面有一兩圈淡淡的波紋
      var deep = half * R.to(.1, .42), lean = R.to(-.8, .8), sharp = R.to(.7, 1.5), size = s === 'left' || s === 'right' ? H : W, bump = R.to(0, 6), dent = R.to(.05, .22);
      for (var ring = 0, n = half > 14 * u ? R.int(1, 2) : 1, f = 1; ring < n; ring++, f *= R.to(.62, .84)) {
        var pts = [], len = 0, off = ring * R.to(-.1, .1);
        for (var i = 0; i <= 26; i++) {
          var th = PI * i / 26, up = Math.pow(Math.max(0, Math.sin(th)), sharp) * (1 + dent * Math.sin(th * 3 + bump));
          var p = spot(s, q + half * (f * (-Math.cos(th) + lean * up) + off) / size, deep * f * up - .6);
          if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); pts.push([p[0], p[1], t + i * .0005, len]);
        }
        paths.push({ id: paths.length, pts: pts, w: ring ? .14 : R.to(.26, .5), rib: (ring ? .2 : R.to(.2, 1.2)) * u * R.sign(), lit: (ring ? .3 : .95) * R.to(.7, 1.2), seed: R.to(0, 50), stuck: true, fine: 1, solid: 1, faint: ring, main: 0 });
      }
    }

    /* 第一下 */
    var q0 = R.to(.1, .9), p0, i, giants, chips;
    if (kind === 'corner') {
      var tall = side === 'left' || side === 'right', up = R.odds(room.top > room.bottom ? .7 : .35), right = side === 'right' || !tall && R.odds(.5), low = side === 'bottom' || tall && !up;
      p0 = [right ? W - R.to(-4, 26) * u : R.to(-4, 26) * u, low ? H - R.to(-4, 26) * u : R.to(-4, 26) * u, Math.atan2(low ? -1 : 1, right ? -1 : 1)];
      q0 = tall ? (low ? .97 : .03) : (right ? .97 : .03);
      strike({ x: p0[0], y: p0[1], a: p0[2], r: R.to(30, 72) * u, t: 0 }, R.int(7, 13), R.to(.72, .92), R.to(.8, 1.35), R.int(1, 3));
      chips = R.int(3, 7);
    } else if (kind === 'edge') {
      p0 = spot(side, q0, R.to(-6, 20) * u);
      strike({ x: p0[0], y: p0[1], a: p0[2], r: R.to(22, 64) * u, t: 0 }, R.int(8, 16), R.to(1.25, 1.52), R.to(.75, 1.3), R.int(1, 3));
      chips = R.int(2, 7);
    } else if (kind === 'stress') {
      p0 = spot(side, q0, -2); var h = { x: p0[0], y: p0[1], a: p0[2] + R.to(-.5, .5), r: R.to(8, 18) * u, t: 0 }; hits.push(h); giants = [];
      for (i = 0; i < R.int(1, 3); i++) giants.push(tip(h.x, h.y, h.a + (i ? R.sign() * R.to(.2, .7) : 0), Math.max(W, H) * R.to(.22, .6), i * .03, { w: R.to(.8, 1.15), wob: .0007 / u, fork: 1 / (R.to(420, 900) * u), main: 1, hit: h, speed: R.to(7000, 14000) * u, rib: R.to(2.5, 6) * u }));
      walk(giants); chips = R.int(1, 3);
    } else {
      var n = R.int(3, 5), span = R.to(.3, .62), from = R.to(.08, .92 - span);
      for (i = 0; i < n; i++) { q0 = from + span * (i + R.to(.15, .85)) / n; p0 = spot(side, q0, R.to(-5, 10) * u); strike({ x: p0[0], y: p0[1], a: p0[2], r: R.to(10, 34) * u, t: i ? R.to(.004, .09) : 0 }, R.int(4, 8), 1.4, R.to(.35, .95), i === 1 ? 1 : R.int(0, 1)); }
      q0 = from + span / 2; chips = R.int(7, 14);
    }
    for (i = 0; i < chips; i++) chip(side, clamp(q0 + (kind === 'pinch' ? R.to(-.36, .36) : R.bell() * .07), .01, .99), R.to(5, i ? 24 : 40) * u, R.to(0, .05));
    events.push({ t: 0, power: 1, x: hits[0].x, end: latest });

    /* 之後玻璃一直在受力：從撞擊點往外，朝還完整的地方一段一段裂過去，直到整個螢幕都是裂紋 */
    var GAP = 46 * u, gw = Math.ceil(W / GAP), gh = Math.ceil(H / GAP), bare = new Float32Array(gw * gh).fill(9999), seeps = [], far = Math.max(Math.hypot(hits[0].x, hits[0].y), Math.hypot(W - hits[0].x, hits[0].y), Math.hypot(hits[0].x, H - hits[0].y), Math.hypot(W - hits[0].x, H - hits[0].y));
    function survey() { // 每一格離最近的裂縫多遠
      paths.forEach(function (p) {
        for (var i = p.seen || 0; i < p.pts.length; i += 3) { var q = p.pts[i], cx = Math.floor(q[0] / GAP), cy = Math.floor(q[1] / GAP); for (var y = Math.max(0, cy - 7); y <= Math.min(gh - 1, cy + 7); y++) for (var x = Math.max(0, cx - 7); x <= Math.min(gw - 1, cx + 7); x++) { var d = Math.hypot((x + .5) * GAP - q[0], (y + .5) * GAP - q[1]); if (d < bare[y * gw + x]) bare[y * gw + x] = d; } }
        p.seen = p.pts.length;
      });
    }
    function whole(t) { // 裂紋蔓延到的範圍裡，最完整的一塊
      var front = far * (.14 + .95 * Math.pow(t / SPREAD, .8)), best = null, top = -1;
      for (var i = 0; i < gw * gh; i++) { var x = (i % gw + .5) * GAP, y = (Math.floor(i / gw) + .5) * GAP; if (Math.hypot(x - hits[0].x, y - hits[0].y) > front) continue; var v = Math.min(bare[i], 380 * u) * R.to(.5, 1); if (v > top) { top = v; best = { x: x + R.to(-.4, .4) * GAP, y: y + R.to(-.4, .4) * GAP, gap: bare[i] }; } }
      return best;
    }
    function reachOut(goal, t, speed) { // 從離目標最近的裂縫長過去：能接著尖端就接，不然就從半路岔出來
      var best = null, low = 1e9;
      paths.forEach(function (p) { if (p.solid || p.fine) return; for (var i = 0; i < p.pts.length; i += 2) { var q = p.pts[i]; if (q[2] > t || q[0] < 0 || q[1] < 0 || q[0] > W || q[1] > H) continue; var d = Math.hypot(q[0] - goal.x, q[1] - goal.y) * R.to(.8, 1.25); if (d < low) { low = d; best = [p, i]; } } });
      if (!best) return null;
      paths.forEach(function (p) { if (p.stuck || p.fine || p.t > t) return; var d = Math.hypot(p.x - goal.x, p.y - goal.y), off = Math.atan2(goal.y - p.y, goal.x - p.x) - p.a; off -= Math.round(off / (2 * PI)) * 2 * PI; if (Math.abs(off) < 1 && d * .6 < low) { low = d * .6; best = [p, -1]; } });
      var p = best[0], q = best[1] < 0 ? [p.x, p.y] : p.pts[best[1]], d = Math.hypot(q[0] - goal.x, q[1] - goal.y), left = d * R.to(1.1, 2.7) + 60 * u;
      if (best[1] < 0) { p.t = t; p.left = left; p.speed = speed; p.goal = goal; p.fork = 1 / (R.to(110, 330) * u); p.pts.push([p.x, p.y, t, p.gone]); return p; }
      return tip(q[0], q[1], Math.atan2(goal.y - q[1], goal.x - q[0]) + R.to(-.4, .4), left, t, { from: p.id, wob: .0008 / u, w: R.to(.45, .95), speed: speed, hit: p.hit, main: .5, goal: goal, fork: 1 / (R.to(110, 330) * u) });
    }
    for (var t = R.to(.3, .8), more = 0; t < FULL - 2;) {
      survey(); latest = t; var before = steps, grown = [], creep = t > 1 && R.odds(.2), wave = t > SPREAD ? 1 : R.odds(.2) ? R.int(4, 7) : R.int(1, 4);
      for (i = 0; i < wave; i++) {
        var goal = whole(Math.min(t, SPREAD)); if (!goal || t > SPREAD && goal.gap < 40 * u) break;
        var one = reachOut(goal, t + (i ? R.to(0, .12) : 0), (creep ? R.to(90, 320) : R.to(2200, 9000)) * u); if (!one) break; grown.push(one); walk([one]); survey(); // creep：不是啪一聲，是慢慢爬過去
      }
      if (grown.length) {
        events.push({ t: t, power: clamp((steps - before) * 5 / 620, .12, 1), x: grown[0].x, end: latest, creep: creep ? Math.min(5, latest - t) : 0 });
        if (R.odds(.5)) { var g0 = grown[R.int(0, grown.length - 1)], g1 = g0.pts[R.int(Math.floor(g0.pts.length * .4), g0.pts.length - 1)]; seeps.push({ x: g1[0], y: g1[1], t: Math.max(g1[2], t) + R.to(.4, 4) }); } // 有的地方會從新裂縫漏出來
      } else if (t > SPREAD) break;
      t += R.odds(.27) ? R.to(.12, .6) : R.to(.9, 4.2);
    }

    /* 整理成顯示卡要的資料：每一點的位置、法線、裂開的時間、寬度、斷面寬度 */
    var total = 0; paths.forEach(function (p) { total += p.pts.length; });
    var data = new Float32Array(total * 12), o = 0;
    paths.forEach(function (p) {
      var P = p.pts, len = Math.max(1, P[P.length - 1][3]), wave = [], i; for (i = 0; i < len / (34 * u) + 3; i++) wave.push(R.to(-1, 1)); if (p.solid) wave = wave.map(function () { return 1; });
      for (i = 0; i < P.length; i++) {
        var a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], c = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, s = c[3];
        var g = s / (34 * u), n = Math.floor(g), v = wave[n] + (wave[n + 1] - wave[n]) * ease(g - n), near = p.hit ? Math.exp(-Math.hypot(c[0] - p.hit.x, c[1] - p.hit.y) / (p.hit.r * 2.4)) : 0;
        var thin = p.solid ? Math.sqrt(Math.sin(PI * clamp(i / (P.length - 1), .04, .96))) : p.stuck ? .55 + .45 * Math.pow(1 - s / len, .7) : .22 + .78 * Math.pow(1 - s / len, .55);
        data.set([c[0], c[1], -dy / l, dx / l, c[2], p.w * thin * (1 + .7 * near), p.rib * v * thin * (1 + 1.1 * near), s, p.seed, p.lit, near, p.id], o); o += 12;
      }
    });

    /* 面板損傷：漏液晶的黑漬會淹滿整個螢幕，途中線路一束一束壞掉 */
    var ink = { tint: R.pick({ violet: 1, blue: 1, rust: .5 }) }, lines = [], j;
    for (i = R.int(day ? 2 : 3, 7); i > 0; i--) {
      var when = i === 1 && R.odds(.6) ? R.to(.02, .3) : R.to(1, FULL * .82), near2 = paths.filter(function (p) { return !p.fine && p.pts[0][2] <= when; }), from3 = near2[R.int(0, near2.length - 1)], pt = from3.pts[R.int(0, from3.pts.length - 1)];
      var mid = clamp(pt[0] + R.bell() * 30 * u, 2, W - 3), many = R.int(1, 6), half = R.odds(.25) ? R.pick({ up: 1, down: 1 }) : '', cutAt = clamp(pt[1] / H, 0, 1);
      for (j = 0; j < many; j++) lines.push({ x: clamp(mid + R.bell() * 9 * u, 0, W - 1), t: when + j * R.to(.03, .2), wide: R.odds(.82) ? 1 : R.int(2, 5), rgb: R.pick({ '60,255,110': 3, '255,70,220': 2.4, '235,240,255': 2, '70,130,255': 1.6, '255,60,60': 1, '70,240,255': 1, '0,0,0': 1.4, '255,225,90': .5 }).split(',').map(Number), k: R.to(.5, .95), y0: half === 'down' ? cutAt : 0, y1: half === 'up' ? cutAt : 1 });
    }
    /* 噴出來的玻璃屑 */
    var bits = [], from2 = hits; for (i = R.int(kind === 'stress' ? 2 : 9, kind === 'stress' ? 6 : 26); i > 0; i--) {
      var hh = from2[R.int(0, from2.length - 1)], dir = hh.a + R.bell() * .7, v2 = R.to(200, 2100) * u;
      bits.push({ x: hh.x + R.bell() * hh.r * .5, y: hh.y + R.bell() * hh.r * .5, vx: Math.cos(dir) * v2, vy: Math.sin(dir) * v2 - R.to(0, 700) * u, size: R.to(1, 5.5) * u * (R.odds(.15) ? 1.8 : 1), turn: R.to(0, 7), spin: R.to(-60, 60), t: hh.t + R.to(0, .03), lit: R.to(.4, 1) });
    }
    var sky = -PI / 2 + R.to(-1.25, 1.25);
    return { W: W, H: H, u: u, kind: kind, paths: paths, data: data, count: total, events: events, hits: hits.slice(0, 5), ink: ink, seeps: seeps, lines: lines, bits: bits, sun: sky, sun2: sky + R.sign() * R.to(1.2, 2.6), room: [R.to(.1, 1.3), R.to(-.1, .7), R.to(.12, .34), R.to(.16, .5), R.to(-.5, .5), R.to(.2, 1.5), R.to(.1, .9)] };
  }

  /* ---------- 碎片：找出被裂縫圍起來的每一塊，讓它各歪一點點，反光和折射就會各自不同 ---------- */
  function facets(S, R) {
    var cell = Math.max(1.8 * Math.max(.75, S.u), Math.sqrt(S.W * S.H / 330000)), w = Math.ceil(S.W / cell), h = Math.ceil(S.H / cell), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), made = 0, old = null, tilt = [[0, 0]], frames = [], stack = new Int32Array(w * h);
    c.width = w; c.height = h; g.scale(1 / cell, 1 / cell); g.lineWidth = cell * 1.7; g.strokeStyle = '#000'; g.lineJoin = 'round';
    function step() { // 每裂一次算一次，演到哪算到哪，才不會一開始就卡住
      var k = made++, e = S.events[k], end = k + 1 < S.events.length ? S.events[k + 1].t : 9999; g.beginPath();
      S.paths.forEach(function (p) { if (p.faint) return; var on = false; for (var i = 1; i < p.pts.length; i++) { var a = p.pts[i - 1], b = p.pts[i]; if (b[2] >= end) break; if (b[2] < e.t && k) { on = false; continue; } if (!on) g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); on = true; } }); g.stroke();
      var px = g.getImageData(0, 0, w, h).data, id = new Int32Array(w * h), i, n = tilt.length, sizes = [], x, y, v;
      for (i = 0; i < w * h; i++) if (px[i * 4 + 3] > 90) id[i] = -1;
      for (i = 0; i < w * h; i++) { // 灌水：同一塊的格子編同一個號碼
        if (id[i]) continue; var top = 0, size = 0, was = old ? old[i] : 0; stack[top++] = i; id[i] = n;
        while (top) { v = stack[--top]; size++; x = v % w; if (x && !id[v - 1]) { id[v - 1] = n; stack[top++] = v - 1; } if (x < w - 1 && !id[v + 1]) { id[v + 1] = n; stack[top++] = v + 1; } if (v >= w && !id[v - w]) { id[v - w] = n; stack[top++] = v - w; } if (v < w * (h - 1) && !id[v + w]) { id[v + w] = n; stack[top++] = v + w; } }
        sizes.push([size, was]); n++;
      }
      var most = 0; sizes.forEach(function (s) { most = Math.max(most, s[0]); });
      sizes.forEach(function (s) { // 還完整的那一大塊不歪；沒再裂的碎片維持原樣
        var amount = s[0] === most ? 0 : clamp(Math.sqrt(2600 * S.u * S.u / (s[0] * cell * cell)), .1, 1), base = s[1] > 0 ? tilt[s[1]] : [0, 0], same = s[1] > 0 && Math.abs((tilt[s[1]].size || 0) - s[0]) < 12 + s[0] * .02, a = R.to(-PI, PI), m = amount * R.to(.25, 1);
        var one = same ? [base[0], base[1]] : s[0] === most ? [0, 0] : [clamp(base[0] * .5 + Math.cos(a) * m, -1, 1), clamp(base[1] * .5 + Math.sin(a) * m, -1, 1)]; one.size = s[0]; tilt.push(one);
      });
      for (var pass = 0; pass < 3; pass++) for (i = w; i < w * (h - 1); i++) if (id[i] < 0) { v = [id[i - 1], id[i + w], id[i + 1], id[i - w]][(pass + i) % 4]; if (v > 0) id[i] = v; } // 裂縫本身歸給旁邊的碎片
      var out = new Uint8Array(w * h * 2); for (i = 0; i < w * h; i++) { v = id[i] > 0 ? tilt[id[i]] : tilt[0]; out[i * 2] = 128 + Math.round(v[0] * 127); out[i * 2 + 1] = 128 + Math.round(v[1] * 127); }
      frames[k] = out; old = id;
    }
    return { w: w, h: h, cell: cell, ahead: function (k) { while (made <= k) step(); }, get: function (k) { while (made <= k) step(); if (k) frames[k - 1] = null; return frames[k]; } };
  }

  /* ---------- 漏液晶：從撞擊點和後來裂開的地方滲出來，沿著裂縫跑得快，再往旁邊暈開，最後淹滿整個螢幕。
     算出每一點要多久才會被淹到，顯示卡照著畫 ---------- */
  function bleed(S, R) {
    var cell = Math.max(4 * Math.max(.7, S.u), Math.sqrt(S.W * S.H / 32000)), w = Math.ceil(S.W / cell) + 1, h = Math.ceil(S.H / cell) + 1, all = w * h, speed = new Float32Array(all), born = new Float32Array(all).fill(1e9), cost, i, x, y;
    var coarse = [], cw = Math.ceil(w / 5) + 3, big = 60 / cell * S.u, small = 24 / cell * S.u; for (i = 0; i < cw * (Math.ceil(h / 5) + 3); i++) coarse.push([R(), R()]);
    function soft(x, y, k, m) { x /= m; y /= m; var a = Math.floor(x), b = Math.floor(y), f = ease(x - a), g = ease(y - b); function v(i, j) { return coarse[(j * cw + i) % coarse.length][k]; } return (v(a, b) * (1 - f) + v(a + 1, b) * f) * (1 - g) + (v(a, b + 1) * (1 - f) + v(a + 1, b + 1) * f) * g; }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) speed[y * w + x] = .34 + 1.3 * Math.pow(soft(x, y, 0, Math.max(2, big)), 2) + .3 * soft(x, y, 1, Math.max(2, small));
    S.paths.forEach(function (p) { if (p.fine) return; p.pts.forEach(function (q) { x = Math.round(q[0] / cell); y = Math.round(q[1] / cell); if (x >= 0 && y >= 0 && x < w && y < h) born[y * w + x] = Math.min(born[y * w + x], q[2]); }); });
    var key = new Float32Array(all * 5), val = new Int32Array(all * 5), n = 0;
    function push(c, v) { var i = n++; while (i) { var p = i - 1 >> 1; if (key[p] <= c) break; key[i] = key[p]; val[i] = val[p]; i = p; } key[i] = c; val[i] = v; }
    function pop() { var c = key[--n], v = val[n], i = 0; while (true) { var a = 2 * i + 1; if (a >= n) break; if (a + 1 < n && key[a + 1] < key[a]) a++; if (key[a] >= c) break; key[i] = key[a]; val[i] = val[a]; i = a; } key[i] = c; val[i] = v; }
    function get(x, y) { return x < 0 || y < 0 || x >= w || y >= h ? 1e9 : cost[y * w + x]; }
    function flood(springs, open, pace) { // springs：從哪裡、什麼時候開始漏；open：每條裂縫裂開時的進度；pace：改用另一組速度
      cost = new Float32Array(all).fill(1e9); var fixed = new Uint8Array(all), top = 0; n = 0;
      springs.forEach(function (s) { var v = clamp(Math.round(s.y / cell), 0, h - 1) * w + clamp(Math.round(s.x / cell), 0, w - 1); if (s.c < cost[v]) { cost[v] = s.c; push(s.c, v); } });
      while (n) {
        var c0 = key[0], v = val[0]; pop(); if (fixed[v]) continue; fixed[v] = 1; top = c0; var vx = v % w, vy = (v - vx) / w;
        for (var d = 0; d < 4; d++) {
          var X = vx + (d === 0) - (d === 1), Y = vy + (d === 2) - (d === 3), k = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || fixed[k] || n >= key.length - 1) continue;
          var a = Math.min(get(X - 1, Y), get(X + 1, Y)), b = Math.min(get(X, Y - 1), get(X, Y + 1)), f = cell / (pace ? pace[k] : open && c0 >= open(born[k]) ? Math.max(2.2, speed[k]) : speed[k]), c = Math.abs(a - b) >= f ? Math.min(a, b) + f : (a + b + Math.sqrt(2 * f * f - (a - b) * (a - b))) / 2;
          if (c < cost[k]) { cost[k] = c; push(c, k); }
        }
      }
      return top;
    }
    var first = S.hits.map(function (q, n) { return { x: q.x, y: q.y, c: n * 14 }; }), whole = flood(first, function (t) { return t > .3 ? 1e9 : 0; }) * .8;
    function open(t) { return t > FULL ? 1e9 : whole * pour(t); }
    flood(first.concat(S.seeps.map(function (s) { return { x: s.x, y: s.y, c: open(s.t) }; })), open);
    var out = new Float32Array(all), sorted = cost.slice().sort(), late = sorted[Math.floor(all * .95)], most = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var s = 0, m = 0; for (var j = -1; j < 2; j++) for (i = -1; i < 2; i++) if (x + i >= 0 && y + j >= 0 && x + i < w && y + j < h) { s += cost[(y + j) * w + x + i]; m++; } s /= m; if (s > late) s = late + (s - late) * .4; out[y * w + x] = s; most = Math.max(most, s); } // 最後幾個小角落不要拖太久
    function melt(springs, quick) { // 修復時的熱：沿著裂縫竄得快，再往玻璃裡傳。算出每一點幾秒後會被修好
      var pace = new Float32Array(all); for (var i = 0; i < all; i++) pace[i] = (born[i] < 1e8 ? 760 : 70 + 150 * speed[i]) * S.u * quick;
      flood(springs, null, pace); return cost;
    }
    return { w: w, h: h, cell: cell, data: out, most: most, melt: melt };
  }

  /* ---------- 修復光砲：先蓄能，再開火把裂縫熔合、把黑漬燒掉，最後一道衝擊波收尾。
     打法、砲口位置、路徑、顏色每次都重新決定 ---------- */
  function mend(S, I, R) {
    var u = S.u, W = S.W, H = S.H, kind = R.pick({ sweep: 1.2, cross: 1, volley: 1 }), fire = R.to(1.55, 1.85), done = R.to(7, 7.3), boom = done + R.to(.5, .62), beams = [], guns = [], sparks = [], springs = [], i, j, lit = new Float32Array(I.w * I.h).fill(1e9);
    function stamp(x, y, t) { // 光束落點直接照到的一圈
      var r = 34 * u, c = I.cell; for (var b = Math.max(0, Math.ceil((y - r) / c)); b <= Math.min(I.h - 1, (y + r) / c); b++) for (var a = Math.max(0, Math.ceil((x - r) / c)); a <= Math.min(I.w - 1, (x + r) / c); a++) { var d = Math.hypot(a * c - x, b * c - y) / r, k = b * I.w + a; if (d < 1) lit[k] = Math.min(lit[k], t + .16 * d * d); }
    }
    var tone = R.pick({ blue: 1.3, gold: .8, violet: .8, jade: .8 }), colour = { blue: [.22, .62, 1], gold: [1, .56, .16], violet: [.66, .36, 1], jade: [.12, .95, .72] }[tone];
    var side = R.int(0, 3), two = kind === 'cross' || kind === 'volley' && R.odds(.5);
    [side, (side + R.pick({ 1: 1, 2: 2, 3: 1 }) * 1) % 4].slice(0, two ? 2 : 1).forEach(function (s) { var a = R.to(.2, .8), gap = 78 * u; guns.push({ x: s === 0 ? gap : s === 2 ? W - gap : clamp(W * a, gap, W - gap), y: s === 1 ? gap : s === 3 ? H - gap : clamp(H * a, gap, H - gap), aim: [], spin: R.sign() * R.to(.8, 1.7), seed: R.to(0, 90) }); });

    function route(x0, y0, w, h) { // 光束掃過去的路線：來回、螺旋、繞八字
      var cx = x0 + w / 2, cy = y0 + h / 2, style = R.pick({ zigzag: 1.2, spiral: 1, eight: 1 }), flip = R.sign(), flop = R.sign(), n = R.int(3, 4) + (w > h * 1.9 || h > w * 1.9 ? 1 : 0), tall = h > w ? R.odds(.85) : R.odds(.15), a0 = R.to(-PI, PI), turns = R.to(2.1, 2.8), f1 = R.to(0, PI), slant = R.to(-.12, .12), wa = R.to(0, 9);
      return function (v) {
        var s = .1 * ease(v) + .9 * v, x, y;
        if (style === 'zigzag') { var across = -Math.cos(PI * s * n) * flip, along = (s * 2 - 1) * flop; x = tall ? across : along + across * slant; y = tall ? along + across * slant : across; }
        else if (style === 'spiral') { var q = Math.sqrt(1 - s * .97), a = a0 + flip * turns * 2 * PI * (1 - Math.pow(1 - s, .8)); x = Math.cos(a) * q * 1.08; y = Math.sin(a) * q * 1.08; }
        else { x = Math.sin(3 * PI * s * flip + f1) * 1.04; y = Math.sin(4 * PI * s * flop + f1 * .7 + 1); }
        return [cx + x * w * .43 + Math.sin(s * 23 + wa) * 9 * u, cy + y * h * .43 + Math.sin(s * 19 + wa * 2) * 9 * u];
      };
    }
    function shoot(g, t0, t1, path, fast) { beams.push({ gun: g, t0: t0, t1: t1, path: path, fast: fast }); }
    if (kind === 'sweep') shoot(0, fire, done, route(0, 0, W, H));
    else if (kind === 'cross') { var cutWide = W > H, late = R.to(.15, .45), swap = (cutWide ? guns[0].x > guns[1].x : guns[0].y > guns[1].y) !== R.odds(.5); [0, 1].forEach(function (k) { var part = swap ? 1 - k : k; shoot(k, fire + k * late, done - (1 - k) * .2, cutWide ? route(part * W / 2, 0, W / 2, H) : route(0, part * H / 2, W, H / 2)); }); }
    else { // 連發：每一砲都打向離前面幾砲最遠的地方
      var spots = [], many = R.int(9, 11), step = (done - fire) / many;
      for (i = 0; i < many; i++) { var best = null, top = -1; for (j = 0; j < 90; j++) { var c = [W * R.to(.05, .95), H * R.to(.06, .94)], d = 1e9; spots.concat(guns.map(function (g) { return [g.x, g.y]; })).forEach(function (q) { d = Math.min(d, Math.hypot(q[0] - c[0], q[1] - c[1])); }); d *= R.to(.8, 1.1); if (d > top) { top = d; best = c; } } spots.push(best); }
      spots.forEach(function (q, n) { var dx = R.bell() * 16 * u, dy = R.bell() * 16 * u, at = fire + n * step + (n ? R.to(-.05, .05) : 0); shoot(n % guns.length, at, at + R.to(.36, .44), function (v) { return [q[0] + dx * v, q[1] + dy * v]; }, true); });
    }
    beams.forEach(function (b) {
      for (var t = b.t0 + .05; t < b.t1; t += .02) { var q = b.path((t - b.t0) / (b.t1 - b.t0)); stamp(q[0], q[1], t); }
      guns[b.gun].aim.push(b);
      var n = b.fast ? 62 : Math.round((b.t1 - b.t0) * 105); // 熔掉的玻璃噴出火花
      for (var i = 0; i < n; i++) { var v = b.fast ? .15 * R() : (i + R()) / n, at2 = b.t0 + .07 + v * (b.t1 - b.t0 - .07), q2 = b.path(v), g = guns[b.gun], back = Math.atan2(g.y - q2[1], g.x - q2[0]), a = R.odds(.6) ? back + R.bell() * .75 : R.to(-PI, PI), sp = (90 + 900 * Math.pow(R(), 1.8)) * u; sparks.push({ kind: 1, x: q2[0], y: q2[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - R.to(0, 260) * u, t: at2, life: R.to(.25, 1.15), size: R.to(.7, 1.9) * u, lit: R.to(.6, 1) }); }
    });
    var end = beams[beams.length - 1].path(1), core = { x: clamp(end[0], W * .12, W * .88), y: clamp(end[1], H * .12, H * .88) }, far = Math.max(Math.hypot(core.x, core.y), Math.hypot(W - core.x, core.y), Math.hypot(core.x, H - core.y), Math.hypot(W - core.x, H - core.y)), rush = far / .95;

    // 蓄能時，裂縫裡的玻璃屑被吸進砲口
    var loose = S.paths.filter(function (p) { return !p.fine && p.pts.length > 3; });
    for (i = 0; i < 230; i++) { var from = loose[R.int(0, loose.length - 1)], pt = from.pts[R.int(0, from.pts.length - 1)], life = R.to(.45, 1.05); sparks.push({ kind: 2, x: clamp(pt[0], 0, W), y: clamp(pt[1], 0, H), gun: guns[R.int(0, guns.length - 1)], t: Math.max(0, fire - .06 - life - 1.2 * Math.pow(R(), 1.3)), life: life, bend: R.to(-.5, .5), size: R.to(.6, 1.7) * u, lit: R.to(.35, 1) }); }
    for (i = 0; i < 150; i++) { var a3 = R.to(-PI, PI), v3 = (300 + 1500 * R()) * u; sparks.push({ kind: 3, x: core.x, y: core.y, vx: Math.cos(a3) * v3, vy: Math.sin(a3) * v3, t: boom + R.to(0, .05), life: R.to(.35, 1.3), size: R.to(.6, 1.8) * u, lit: R.to(.5, 1) }); }
    var shine = { a: R.to(.25, .6) * R.sign(), t0: boom + .85, t1: FIX - .3 };
    for (i = R.int(7, 11); i > 0; i--) { var sx = W * R.to(.06, .94), sy = H * R.to(.08, .92); sparks.push({ kind: 4, x: sx, y: sy, t: shine.t0 + .1 + (shine.t1 - shine.t0 - .55) * clamp(((sx - W / 2) * Math.cos(shine.a) + (sy - H / 2) * Math.sin(shine.a)) / (W * Math.abs(Math.cos(shine.a)) + H * Math.abs(Math.sin(shine.a))) + .5, 0, 1), life: R.to(.35, .6), size: R.to(9, 24) * u, lit: R.to(.6, 1) }); }

    for (i = 0; i < lit.length; i++) if (lit[i] < 1e8) springs.push({ x: i % I.w * I.cell, y: Math.floor(i / I.w) * I.cell, c: lit[i] });
    var goal = R.to(.78, .88), slow = .08, quick = 1.6, heal, left, data; // 調整熱傳的快慢，讓開火結束時大約修好八成多，剩下的交給衝擊波
    for (j = 0; j < 5; j++) { var mid = Math.sqrt(slow * quick); heal = I.melt(springs, mid); left = 0; for (i = 0; i < heal.length; i++) if (heal[i] > done) left++; if (1 - left / heal.length > goal) quick = mid; else slow = mid; }
    data = new Float32Array(heal.length);
    for (i = 0; i < heal.length; i++) { var wave = boom + Math.hypot(i % I.w * I.cell - core.x, Math.floor(i / I.w) * I.cell - core.y) / rush; data[i] = Math.min(heal[i], wave) - boom; } // 以衝擊波的時間當零點，收尾那段的精度才夠

    function spark(p, t) { // 某一刻的位置、速度、亮度；熱度大於 1 代表用光砲的顏色
      var a = t - p.t, k = a / p.life; if (a < 0 || k > 1) return null;
      if (p.kind === 2) { var e = Math.pow(k, 2.4), e2 = Math.pow(Math.min(1, k + .02), 2.4), dx = p.gun.x - p.x, dy = p.gun.y - p.y, f = function (q) { var w = Math.sin(PI * q) * p.bend; return [p.x + dx * q - dy * w * .5, p.y + dy * q + dx * w * .5]; }, A = f(e), B = f(e2), sp = .02 * p.life; return [A[0], A[1], (B[0] - A[0]) / sp, (B[1] - A[1]) / sp, 2, p.lit * ease(k * 6)]; }
      if (p.kind === 4) return [p.x, p.y, 0, 0, 3, p.lit * Math.pow(Math.sin(PI * k), 2)];
      var drag = p.kind === 3 ? 2.6 : 1.7, d = (1 - Math.exp(-drag * a)) / drag, fall = (p.kind === 3 ? 160 : 1150) * u, vy = p.vy * Math.exp(-drag * a) + fall * a; return [p.x + p.vx * d, p.y + p.vy * d + fall * a * a / 2, p.vx * Math.exp(-drag * a), vy, p.kind === 3 ? 2 : Math.max(.12, 1 - k * .95), p.lit * Math.min(1, (1 - k) * 2.2)];
    }
    function at(t) { // 某一刻的光束、砲口、衝擊波
      var live = beams.filter(function (b) { return t > b.t0 && t < b.t1; }).slice(0, 2).map(function (b) { var q = b.path((t - b.t0) / (b.t1 - b.t0)), g = guns[b.gun]; return { x0: g.x, y0: g.y, x: q[0], y: q[1], reach: clamp((t - b.t0) / .08, 0, 1), power: ease((t - b.t0) / (b.fast ? .06 : .12)) * ease((b.t1 - t) / (b.fast ? .22 : .16)) * (b.fast ? .9 : 1) }; });
      var mouths = guns.map(function (g) { // 砲口跟著目標轉；連發時每打一砲就重新蓄能
        var A = g.aim, n = 0; while (n < A.length - 1 && t > A[n].t1) n++; var b = A[n], v = clamp((t - b.t0) / (b.t1 - b.t0), 0, 1), q = b.path(v), aim = Math.atan2(q[1] - g.y, q[0] - g.x), prev = n ? A[n - 1] : null, wait = prev ? clamp((t - prev.t1) / Math.max(.05, (b.t0 - prev.t1) * .7), 0, 1) : 1;
        if (prev && wait < 1) { var o = prev.path(1), was = Math.atan2(o[1] - g.y, o[0] - g.x), turn = aim - was; turn -= Math.round(turn / (2 * PI)) * 2 * PI; aim = was + turn * ease(wait); }
        var last = A[A.length - 1].t1, load = t < A[0].t0 ? Math.pow(clamp(t / A[0].t0, 0, 1), 1.7) : t > last ? Math.exp(-(t - last) * 7) : prev && t < b.t0 ? .35 + .65 * ease((t - prev.t1) / Math.max(.05, b.t0 - prev.t1)) : 1 - .25 * v;
        var kick = 0; A.forEach(function (s) { var a = t - s.t0; if (a > 0 && a < .8) kick = Math.max(kick, Math.exp(-a * 7)); });
        return { x: g.x - Math.cos(aim) * kick * 15 * u, y: g.y - Math.sin(aim) * kick * 15 * u, aim: aim, load: load, open: ease(t / .7) * ease((last + .75 - t) / .55), spin: g.spin * (t + 2.2 * Math.pow(Math.min(t, fire), 2)), seed: g.seed };
      });
      return { beams: live, guns: mouths, ring: Math.max(0, t - boom) * rush, swell: t < boom ? ease((t - boom + .45) / .42) : Math.exp(-(t - boom) * 9), shine: clamp((t - shine.t0) / (shine.t1 - shine.t0), 0, 1) };
    }
    return { kind: kind, tone: tone, colour: colour, fire: fire, done: done, boom: boom, beams: beams, guns: guns, core: core, far: far, rush: rush, shine: shine, sparks: sparks, spark: spark, at: at, heal: data, across: I.w, left: left / heal.length };
  }

  /* ---------- 聲音：玻璃斷開是一連串極短的爆裂，每一下激起幾個不成比例的高頻，再加上機身的悶響、掉落的碎屑和房間回音 ---------- */
  function record(e, first, S, R, body) {
    var strong = e.power, secs = first ? 2.3 : .5 + strong * .7 + (e.creep || 0), n = Math.ceil(secs * RATE), L = new Float32Array(n), Q = new Float32Array(n), home = clamp(e.x / S.W * 2 - 1, -1, 1) * .6, i, t, a;
    function ring(at, f, decay, vol, pan) { // 一個會衰減的振動
      var s = Math.floor(at * RATE), len = Math.min(n - s, Math.ceil(decay * 7 * RATE)), r = Math.exp(-1 / (decay * RATE)), w = 2 * PI * Math.min(f, 17000) / RATE, c = 2 * r * Math.cos(w), y1 = Math.sin(w) * vol, y2 = 0, gl = Math.cos((pan + 1) * PI / 4), gr = Math.sin((pan + 1) * PI / 4);
      for (var i = 0; i < len; i++) { var y = c * y1 - r * r * y2; y2 = y1; y1 = y; L[s + i] += y * gl; Q[s + i] += y * gr; }
    }
    function snap(at, vol, dull) { // 一小段玻璃斷開
      if (at >= secs - .01) return; var s = Math.floor(at * RATE), pan = clamp(home + R.bell() * .22, -1, 1), tau = R.to(.00018, .0011) * (1 + dull), len = Math.min(n - s, Math.ceil(tau * 7 * RATE)), gl = Math.cos((pan + 1) * PI / 4), gr = Math.sin((pan + 1) * PI / 4), last = 0;
      for (var i = 0; i < len; i++) { var x = R() * 2 - 1, y = x - last * (.75 - dull * .5); last = x; y *= vol * .8 * Math.exp(-i / (tau * RATE)); L[s + i] += y * gl; Q[s + i] += y * gr; }
      for (var m = R.int(2, 5); m > 0; m--) { var low = R.odds(.3 + dull * .3); ring(at, (low ? R.to(520, 2100) : R.to(1900, 9600)) * body.glass, low ? R.to(.0012, .005) : R.to(.0012, .011) * (R.odds(.12) ? 2.4 : 1), vol * R.to(.12, .5), pan); }
    }
    function crackle(from, len, rate, vol) { for (t = from; t < from + len;) { t += -Math.log(1 - R()) / Math.max(5, rate(t - from)); snap(t, Math.max(.015, Math.pow(R(), 2.6)) * vol(t - from), R.to(0, .5)); } }
    if (first) {
      body.modes.forEach(function (m) { ring(0, m[0] * R.to(.97, 1.03), m[1], m[2], home * .4); }); // 機身
      snap(0, 1.5, .5); snap(.0004, 1.2, 0); for (i = R.int(3, 6), a = 0; i > 0; i--) { a += R.to(.0015, .009); snap(a, R.to(.5, 1.1), R.to(0, .7)); }
      crackle(.002, 1.5, function (t) { return 1500 * Math.exp(-t / .03) + 210 * Math.exp(-t / .16) + 17 * Math.exp(-t / .6); }, function (t) { return .8 * Math.exp(-t / .055) + .42 * Math.exp(-t / .3) + .05; });
      for (i = R.int(1, 3); i > 0; i--) { var st = R.to(.012, .3), long = R.to(.03, .1), pace = R.to(260, 900); crackle(st, long, function () { return pace; }, function (t) { return .42 * Math.sin(PI * clamp(t / long, 0, 1)); }); } // 裂縫一路撕開
      S.hits.slice(1).forEach(function (h) { snap(h.t, .9, .5); body.modes.forEach(function (m) { ring(h.t, m[0] * 1.15, m[1] * .7, m[2] * .5, home * .4); }); });
      for (i = S.kind === 'stress' ? R.int(0, 2) : R.int(3, 8); i > 0; i--) { // 碎屑掉到桌上，越彈越快
        var f = R.to(2900, 8600), parts = [1, R.to(1.32, 1.7), R.to(1.9, 2.5), R.to(.4, .62), R.to(2.6, 3.4)], hop = R.to(.05, .12), v = R.to(.03, .12), pan = clamp(home + R.bell() * .4, -1, 1);
        for (a = R.to(.18, .75); hop > .008 && a < secs - .1; a += hop, hop *= R.to(.5, .72), v *= R.to(.5, .75)) { // 每次落地的角度不同，音色也不同
          var bend = R.to(.985, 1.015); parts.forEach(function (m, k) { ring(a, f * m * bend, R.to(.003, .02) / (1 + k * .4), v * R.to(.1, 1) / (1 + k * .5), pan); }); snap(a, v * .5, R.to(.2, .9));
        }
      }
    } else {
      snap(0, .9 * strong + .25, R.to(.1, .8)); if (R.odds(.6)) snap(R.to(.004, .03), .6 * strong + .1, R.to(0, .6));
      body.modes.forEach(function (m) { ring(0, m[0] * R.to(1.05, 1.5), m[1] * .5, m[2] * .22 * strong, home * .4); });
      if (e.creep) crackle(.05, e.creep, function () { return 9 + 9 * strong; }, function () { return .16; });
      crackle(.003, .3 + strong * .4, function (t) { return (520 * Math.exp(-t / .022) + 60 * Math.exp(-t / .12)) * (.4 + strong); }, function (t) { return (.55 * Math.exp(-t / .05) + .1) * (.3 + strong * .7); });
      if (R.odds(.4)) for (a = R.to(.03, .1), i = R.to(.018, .034), t = a + R.to(.1, .3); a < Math.min(t, secs - .05); a += i * R.to(.6, 1.3), i *= .97) { ring(a, body.creak * R.to(.96, 1.05), .0055, .16 * strong + .03, home); ring(a, body.creak * 2.31, .003, .08 * strong, home); snap(a, .05, .9); } // 玻璃和邊框磨擦的吱嘎
    }
    // 房間：近處幾道反射
    var dryL = L.slice(), dryR = Q.slice(), lpL = 0, lpR = 0; for (i = 0; i < n; i++) { dryL[i] = lpL += (dryL[i] - lpL) * .42; dryR[i] = lpR += (dryR[i] - lpR) * .42; }
    body.walls.forEach(function (b) { for (var i = b[0], j = 0; i < n; i++, j++) { L[i] += dryR[j] * b[1]; Q[i] += dryL[j] * b[2]; } });
    var peak = 0, hpL = 0, hpR = 0; for (i = 0; i < n; i++) { hpL += (L[i] - hpL) * .006; hpR += (Q[i] - hpR) * .006; L[i] = Math.tanh((L[i] - hpL) * 1.25); Q[i] = Math.tanh((Q[i] - hpR) * 1.25); peak = Math.max(peak, Math.abs(L[i]), Math.abs(Q[i])); }
    var gain = (first ? .98 : .16 + .5 * strong) / (peak || 1); for (i = 0; i < n; i++) { var out = Math.min(1, (n - i) / 2000) * gain; L[i] *= out; Q[i] *= out; }
    return { l: L, r: Q, rate: RATE };
  }
  /* ---------- 修復的聲音：蓄能的電流聲一路往上爬，靜一瞬間，開火；光束掃過時嗡嗡作響，玻璃一片片熔回去（碎裂聲倒著放），
     最後吸一口氣、一記重低音，留下清亮的玻璃餘音。切成小段慢慢算，不會卡住畫面 ---------- */
  function forge(M, S, R) {
    var n = Math.ceil((FIX + .9) * RATE), L = new Float32Array(n), Q = new Float32Array(n), wetL = new Float32Array(n), wetR = new Float32Array(n), tape = { rate: RATE, steps: [] }, steps = tape.steps, TAU = 2 * PI, i;
    var root = R.pick({ 220: 1, 246.94: 1, 196: 1, 261.63: 1 }) * 1, bed = R.to(46, 58), growl = R.to(1.9, 2.4), whine = R.to(.85, 1.2);
    function pan(x) { return clamp(x / S.W * 2 - 1, -1, 1) * .75; }
    function put(i, v, p, wet) { var a = (p + 1) * PI / 4, l = v * Math.cos(a), r = v * Math.sin(a); L[i] += l; Q[i] += r; wetL[i] += l * wet; wetR[i] += r * wet; }
    function layer(from, to, make) { // 連續的聲音，每半秒一段
      var a = Math.max(0, Math.floor(from * RATE)), b = Math.min(n, Math.ceil(to * RATE)), f = make(); for (var s = a; s < b; s += RATE / 2) (function (s) { steps.push(function () { for (var i = s, e = Math.min(b, s + RATE / 2); i < e; i++) f(i, i / RATE); }); })(s);
    }
    function ring(at, f, decay, vol, p, wet, back) { // back：倒著響，越來越大聲，然後突然停住
      var s = Math.floor(at * RATE), len = Math.ceil(decay * 6.5 * RATE), w = TAU * Math.min(f, 16000) / RATE, a = (p + 1) * PI / 4, gl = Math.cos(a), gr = Math.sin(a); if (back) s -= len;
      for (var i = Math.max(0, -s); i < len && s + i < n; i++) { var k = back ? len - i : i, v = Math.sin(w * i) * vol * Math.exp(-k / (decay * RATE)) * Math.min(1, i / 40, (len - i) / 60); L[s + i] += v * gl; Q[s + i] += v * gr; wetL[s + i] += v * gl * wet; wetR[s + i] += v * gr * wet; }
    }
    function filter() { var lo = 0, band = 0; return function (x, f, q) { f = 2 * Math.sin(PI * Math.min(f, 7000) / RATE); lo += f * band; var hi = x - lo - q * band; band += f * hi; return band; }; }

    M.guns.forEach(function (g, k) { // 蓄能
      var first = g.aim[0].t0, p = pan(g.x);
      layer(0, first, function () { var a = 0, b = 0, c = 0, hum = 0, bp = filter(); return function (i, t) {
        var v = t / first, f = 62 * whine * Math.pow(2, 4.3 * Math.pow(v, 1.6)) * (1 + k * .012), cut = clamp((first - .07 - t) / .012, 0, 1); a += TAU * f / RATE; b += TAU * f * 1.503 / RATE; c += TAU * f * 2.01 / RATE; hum += TAU * (5 + 38 * v * v) / RATE;
        var beat = .62 + .38 * Math.sin(hum), x = Math.sin(a + 1.6 * v * Math.sin(b)) * .5 + Math.sin(c + .8 * Math.sin(a * .5)) * .22 * v; put(i, (x * beat * (.09 + .3 * Math.pow(v, 1.3)) + bp(R() * 2 - 1, 500 + 5600 * v * v, .35) * .07 * v * v) * cut * Math.min(1, t * 9) / Math.sqrt(M.guns.length), p * (1 - v * .4), .25);
      }; });
    });
    M.beams.forEach(function (b) {
      var g = pan(M.guns[b.gun].x), end = b.path(0), strong = b.fast ? .74 : 1;
      layer(b.t0, b.t0 + (b.fast ? .5 : 1.1), function () { var a = 0, z = 0, lp = 0; return function (i, t) { // 開火：重低音往下墜，加上一聲撕裂
        t -= b.t0; a += TAU * (34 + 150 * Math.exp(-t * 17)) / RATE; z += TAU * (150 + (b.fast ? 2300 : 3100) * Math.exp(-t * (b.fast ? 15 : 9))) / RATE; lp += ((R() * 2 - 1) - lp) * (.06 + .8 * Math.exp(-t * 20));
        put(i, Math.tanh(Math.sin(a) * 2.2) * .5 * strong * Math.exp(-t * (b.fast ? 8 : 4)) * Math.min(1, t * 700) + Math.sin(z + 2 * Math.sin(z * .497)) * .2 * strong * Math.exp(-t * (b.fast ? 10 : 7)) + lp * .85 * strong * Math.exp(-t * 14), g * .5, .3);
      }; });
      layer(b.t0, b.t1 + .12, function () { var a = 0, c = 0, bp = filter(), bp2 = filter(), wob = 0, seed = R.to(0, 9); return function (i, t) { // 光束：低沉的嗡鳴，加上熔玻璃的嘶嘶聲，左右跟著落點走
        if (i % 64 === 0) end = b.path(clamp((t - b.t0) / (b.t1 - b.t0), 0, 1)); var env = Math.min(1, (t - b.t0) * 14) * clamp((b.t1 + .1 - t) / .1, 0, 1), p = pan(end[0]); wob += TAU * (7 + 3 * Math.sin(t * 1.7 + seed)) / RATE; var f = bed * (1 + .035 * Math.sin(wob) + .12 * (1 - end[1] / S.H)); a += TAU * f / RATE; c += TAU * f * growl / RATE;
        var saw = Math.tanh(3 * Math.sin(a + 1.7 * Math.sin(c) + .6 * Math.sin(a * 7.03))), x = R() * 2 - 1; put(i, env * strong * (saw * .13 + bp(x, 900 + 700 * Math.sin(t * 3.1 + seed) + 500 * (1 - end[1] / S.H), .28) * .1 + bp2(x, 4300 + 1500 * Math.sin(t * 5.3), .5) * .055 * (.6 + .4 * Math.sin(wob * 3.3))) / Math.sqrt(b.fast ? 1 : M.guns.length), p * .8, .22);
      }; });
    });
    // 玻璃熔回去：倒放的碎裂聲，修得越快越密
    var grid = M.heal, grains = []; for (i = 0; i < 250; i++) { var v = R.int(0, grid.length - 1), at = grid[v] + M.boom; if (at > M.fire && at < M.boom + 1) grains.push([at, (v % M.across) / M.across * S.W]); }
    for (i = 0; i < grains.length; i += 12) (function (part) { steps.push(function () { part.forEach(function (g) { var f = R.to(1700, 7800), vol = .012 + .06 * Math.pow(R(), 2.2), d = R.to(.012, .05); ring(g[0], f, d, vol, pan(g[1]), .5, true); ring(g[0], f * R.to(1.4, 1.9), d * .7, vol * .6, pan(g[1]), .5, true); if (R.odds(.35)) ring(g[0], root * R.pick({ 8: 1, 12: 1, 16: 1, 18: .6 }), .05, vol * .8, pan(g[1]), .8); }); }); })(grains.slice(i, i + 12));
    // 衝擊波：先吸進去，再炸開
    var cp = pan(M.core.x);
    layer(M.boom - .62, M.boom, function () { var bp = filter(), a = 0; return function (i, t) { var v = (t - M.boom + .62) / .62; a += TAU * (90 + 900 * v * v * v) / RATE; put(i, (bp(R() * 2 - 1, 350 + 4200 * v * v, .5) * .34 + Math.sin(a) * .1) * v * v * v * clamp((1 - v) * 40, 0, 1), cp * (1 - v), .3); }; });
    layer(M.boom, M.boom + 1.9, function () { var a = 0, lp = 0, bp = filter(), side = filter(); return function (i, t) { t -= M.boom; a += TAU * (31 + 95 * Math.exp(-t * 11)) / RATE; lp += ((R() * 2 - 1) - lp) * (.02 + .5 * Math.exp(-t * 13)); var x = bp(R() * 2 - 1, 5200 * Math.exp(-t * 1.9) + 260, .7) * .24 * Math.exp(-t * 2.6), y = side(R() * 2 - 1, 5200 * Math.exp(-t * 1.9) + 260, .7) * .24 * Math.exp(-t * 2.6); put(i, Math.tanh(Math.sin(a) * 2.6) * .66 * Math.exp(-t * 2.7) * Math.min(1, t * 900) + lp * 1.1 * Math.exp(-t * 9), cp * .3, .35); put(i, x, -clamp(t * 1.6, 0, 1), .5); put(i, y, clamp(t * 1.6, 0, 1), .5); }; });
    // 收尾：玻璃鐘聲往上走
    var tune = R.pick({ '1,1.5,2,2.5,3': 1, '1,1.25,1.5,2,3': 1, '1,1.125,1.5,2.25,3': 1, '1,1.333,2,2.667,4': 1 }).split(',').map(Number), bell = [[1, 1, 1], [2.01, .5, .7], [2.76, .34, .5], [5.4, .2, .28], [8.93, .09, .16]];
    tune.forEach(function (m, k) { steps.push(function () { var at = M.boom + .34 + k * .115, p = R.to(-.6, .6); bell.forEach(function (o) { ring(at, root * 2 * m * o[0], .3 * o[2] * (1 + k * .06), .085 * o[1], p, .7); }); }); });
    steps.push(function () { [1, 2, 2.996, 4.21].forEach(function (m, k) { ring(M.shine.t1 - .28, root * 8 * m, .16 / (1 + k * .5), .05 / (1 + k), .2, .9); }); }); // 叮

    // 空間：四個梳狀濾波器加兩個全通，左右長度不同
    [[wetL, 0], [wetR, 23]].forEach(function (w) {
      var out = new Float32Array(n), combs = [1557, 1617, 1491, 1422].map(function (d) { return { b: new Float32Array(d + w[1]), i: 0, l: 0 }; }), pass = [225, 556].map(function (d) { return { b: new Float32Array(d + w[1]), i: 0 }; });
      for (var s = 0; s < n; s += RATE) (function (s) { steps.push(function () { for (var i = s, e = Math.min(n, s + RATE); i < e; i++) { var x = w[0][i] * .22, y = 0, k, c, v; for (k = 0; k < 4; k++) { c = combs[k]; v = c.b[c.i]; c.l += (v - c.l) * .62; c.b[c.i] = x + c.l * .82; if (++c.i === c.b.length) c.i = 0; y += v; } for (k = 0; k < 2; k++) { c = pass[k]; v = c.b[c.i]; c.b[c.i] = y + v * .5; if (++c.i === c.b.length) c.i = 0; y = v - y * .5; } out[i] = y; } }); })(s);

      w[0].rest = out;
    });
    var peak = 0, a1 = 0, b1 = 0;
    for (i = 0; i < n; i += RATE) (function (s) { steps.push(function () { for (var i = s, e = Math.min(n, s + RATE); i < e; i++) { var l = L[i] + wetL.rest[i], r = Q[i] + wetR.rest[i]; a1 += (l - a1) * .0022; b1 += (r - b1) * .0022; L[i] = Math.tanh((l - a1) * 1.35); Q[i] = Math.tanh((r - b1) * 1.35); peak = Math.max(peak, Math.abs(L[i]), Math.abs(Q[i])); } }); })(i);
    steps.push(function () { var g = .86 / (peak || 1); for (var i = 0; i < n; i++) { var o = g * Math.min(1, (n - i) / 14000); L[i] *= o; Q[i] *= o; } tape.l = L; tape.r = Q; wetL = wetR = null; });
    return tape;
  }

  function studio(R) { // 這一次的機身和房間：決定悶響、玻璃音高和回音
    var walls = [], f = R.to(.8, 1.3); for (var i = 0; i < 20; i++) { var d = R.to(.0028, .011) + Math.pow(R(), 1.5) * .11, g = .2 * Math.exp(-d / .04); walls.push([Math.floor(d * RATE), g * R.to(-1, 1), g * R.to(-1, 1)]); }
    return { glass: R.to(.78, 1.22), creak: R.to(700, 2100), walls: walls, modes: [[84 * f, R.to(.03, .055), .5], [R.to(170, 250) * f, R.to(.02, .04), .5], [R.to(400, 640) * f, R.to(.01, .02), .42], [R.to(950, 1600) * f, .007, .35]] };
  }

  /* ---------- 著色器 ---------- */
  var HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
  var NOISE = 'float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}vec2 h2(vec2 p){return vec2(hs(p),hs(p+57.3));}' +
    'float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}';
  var HOT = 'vec3 hot(float t){return vec3(smoothstep(0.,.4,t),pow(smoothstep(.12,.95,t),1.5)*.86,pow(smoothstep(.5,1.2,t),2.)*.85);}'; // 燒紅的玻璃：暗紅、橘、黃、白
  var SCREEN = HEAD + 'void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}';

  // 一段裂縫：正面的裂口是一條細亮線，玻璃有厚度，斜著斷開就露出一條斷面，背面還有一條比較淡的邊，最底下是投在面板上的影子
  var CUT_V = HEAD + 'layout(location=0)in vec4 a0;layout(location=1)in vec4 a1;layout(location=2)in vec4 a2;layout(location=3)in vec4 b0;layout(location=4)in vec4 b1;layout(location=5)in vec4 b2;uniform vec2 uSize;uniform float uT,uU;out vec2 n;out vec4 k;out float d;flat out vec2 m;out float near;' +
    'void main(){float e=float(gl_VertexID/2),s=float(gl_VertexID%2);vec4 p=mix(a0,b0,e);k=mix(a1,b1,e);n=p.zw;m=a2.xy;near=mix(a2.z,b2.z,e);d=mix(min(0.,k.z)-8.*uU,max(0.,k.z)+8.*uU,s);vec2 q=p.xy+normalize(p.zw)*d;' +
    'gl_Position=a2.w!=b2.w||a1.x>uT?vec4(2,2,2,1):vec4(q.x/uSize.x*2.-1.,1.-q.y/uSize.y*2.,0,1);}';
  var CUT_F = HEAD + NOISE + 'in vec2 n;in vec4 k;in float d;flat in vec2 m;in float near;uniform float uT,uPx,uU;uniform vec2 uSun,uSun2;out vec4 o;' +
    'float ln(float x,float h){return clamp((h+uPx*.5-abs(x))/uPx,0.,min(1.,2.*h/uPx));}' +
    'void main(){float age=uT-k.x;if(age<0.)discard;vec2 N=normalize(n);float s=k.w/uU,w=k.y*uU*mix(.55,1.,smoothstep(0.,.09,age)),r=k.z*smoothstep(0.,.06,age),sg=r<0.?-1.:1.,R=abs(r),q=clamp(d*sg/max(R,.01),0.,1.);' +
    'float slow=vn(vec2(s/64.,m.x)),mid=vn(vec2(s/11.,m.x+7.)),fast=vn(vec2(s/2.3,m.x+19.)),face=abs(dot(N,uSun));' +
    'float lit=(.21+1.05*face*face*smoothstep(.08,.7,slow)+.3*pow(abs(dot(N,uSun2)),3.))*(.45+.9*mid)*(.72+.5*fast)+.75*smoothstep(.86,.97,vn(vec2(s/5.,m.x+31.)))*face;lit*=m.y*(1.+.5*near);' + // 有的地方剛好反光，有的幾乎看不見
    'float line=ln(d,w),back=ln(d-r,w*.42)*smoothstep(.7,2.2,R)*(.18+.5*face*mid);' +
    'float in_=clamp(d*sg/uPx+.5,0.,1.)*clamp((R-d*sg)/uPx+.5,0.,1.)*smoothstep(.3,1.4,R);float f1=max(0.,dot(N*sg,uSun)),f2=max(0.,dot(N*sg,uSun2));' +
    'float hack=.35+.9*vn(vec2(s/1.7+q*2.6,q*2.2+m.x))*(.5+vn(vec2(s/7.,q*1.3+m.x+3.)));float body=in_*(f1*f1*.85+pow(f2,3.)*.4+.06)*hack*mix(1.05,.4,q)*(.4+.9*slow)*m.y;' +
    'float so=-dot(N,uSun)*2.3*uU,sh=exp(-pow((d-so-r*.4)/(2.1*uU+w*1.6+R*.45),2.))*clamp(k.y*1.15,0.,1.)*smoothstep(0.,.05,age);' +
    'o=vec4(max(line*lit,back*m.y),body,sh,max(line*clamp(1.-lit*1.3,0.,1.),in_*(1.-f1)*(.35+.4*hack)));}';

  // 合成：面板（黑漬、壞線）在最下面，上面是影子、碎片反光、裂縫、撞擊點的玻璃粉
  var MIX_F = HEAD + NOISE + HOT + 'uniform sampler2D uCut,uTilt,uInk,uRow,uHeal;uniform float uFix,uWhen;uniform vec3 uTone;uniform vec4 uSpot[3];uniform vec2 uSize,uSun,uLean;uniform float uK,uT,uU,uFade,uDay,uReach,uFringe;uniform vec4 uHit[5],uRoom,uBleed;uniform vec3 uRoom2;out vec4 o;' +
    'vec3 vor(vec2 p){vec2 i=floor(p),f=p-i;float a=9.,b=9.;vec2 id=i;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y),c=g+h2(i+g)-f;float d=dot(c,c);if(d<a){b=a;a=d;id=i+g;}else b=min(b,d);}return vec3(sqrt(a),sqrt(b)-sqrt(a),hs(id+3.7));}' +
    'float win(vec2 p,vec4 b,float r,float s){p-=b.xy;p=mat2(cos(r),-sin(r),sin(r),cos(r))*p;vec2 q=abs(p)-b.zw*.5;return (1.-smoothstep(-s,s,q.x))*(1.-smoothstep(-s,s,q.y));}' +
    'vec3 sky(vec2 p){float a=win(p,uRoom,uRoom2.x,.05),c=win(p,vec4(uRoom.xy,uRoom.z*.05,9.),uRoom2.x,.012);a*=1.-.75*c;float l=exp(-dot(p-uRoom2.yz,p-uRoom2.yz)*7.);return vec3(.80,.91,1.)*a+vec3(1.,.86,.66)*l*.7+.10*(1.-p.y);}' + // 房間裡的窗戶和燈
    'void main(){vec2 px=vec2(gl_FragCoord.x,uSize.y*uK-gl_FragCoord.y),p=px/uK;vec4 g=texelFetch(uCut,ivec2(gl_FragCoord.xy),0),g0=g;vec3 E=vec3(0);float T=1.,keep=1.,flat_=1.,wet=0.,A=-9.;' +
    'if(uFix>0.){float w=texture(uHeal,p/uBleed.xy).r;A=uFix-uWhen-w+((vn(p/(26.*uU))-.5)*.13+(vn(p/(6.*uU))-.5)*.05)*(1.-.88*smoothstep(-.12,.02,w));keep=1.-smoothstep(-.01,.07,A);flat_=1.-smoothstep(-.35,.03,A);wet=1.-smoothstep(-.03,.14,A);g*=keep;}' + // 熱到了：碎片先歸位，裂口熔合，黑漬燒退
    '{vec4 r=texelFetch(uRow,ivec2(int(gl_FragCoord.x),0),0),e=texelFetch(uRow,ivec2(int(gl_FragCoord.x),1),0);float y=p.y/uSize.y,on=e.r*step(e.g*' + (LAST + .5).toFixed(1) + ',uT)*step(e.b,y+.002)*step(y,e.a+.002);on*=step(.001,e.r)*keep;T*=1.-on;E=mix(E,r.rgb*(.86+.14*hs(floor(px.yy))),on);}' +
    'if(uBleed.w>0.){float a=texture(uInk,p/uBleed.xy).r+(vn(p/(24.*uU))-.5)*9.*uU+(vn(p/(6.*uU))-.5)*1.2*uU,c=smoothstep(uReach,uReach-10.*uU,a)*wet,f=smoothstep(uReach+uFringe,uReach-2.,a)*(1.-c)*wet;vec3 t=uBleed.z<.5?vec3(.20,.06,.42):uBleed.z<1.5?vec3(.03,.13,.44):vec3(.24,.09,.05);' +
    'T*=1.-c*.99;E*=1.-c*.985;T*=1.-f*f*.72;E*=1.-f*f*.5;E+=t*f*f*.55*(.75+.5*vn(p/(7.*uU)));E+=t*c*(.03+.05*vn(p/(90.*uU))*vn(p/(31.*uU)));}' +
    'vec2 tl=(texture(uTilt,p/uSize).rg*255.-128.)/127.*flat_;float m=length(tl);float live=smoothstep(.02,.07,m);' +
    'float sh=g.b*mix(.32,.36,uDay);T*=1.-sh;E*=1.-sh;' +
    'vec3 rf=sky(vec2(p.x,p.y)/uSize.y+tl*vec2(1.05,.9)+uLean)*live;E+=rf*mix(.072,.05,uDay)*(.55+.45*m);T*=1.-live*(.02+.07*m*mix(.4,1.,uDay))*(1.-rf.b*.5);' +
    'float dust=0.,mesh=0.,dim=0.;for(int i=0;i<5;i++){vec4 h=uHit[i];if(h.z<=0.||uT<h.w||keep<=0.)continue;vec2 v=p-h.xy;float l=length(v)/h.z;if(l>2.6)continue;float edge=l*(.8+.5*vn(v/(h.z*.34)+h.xy));float a=exp(-edge*edge*2.6);' +
    'vec3 c=vor(v/(3.4*uU)+h.xy),b=vor(v/(8.5*uU)+h.yx);float glow=pow(c.z,5.)*.75+pow(b.z,7.)*.5,seam=(1.-smoothstep(.02,.16,c.y))*.34+(1.-smoothstep(.02,.1,b.y))*.45;' +
    'mesh=max(mesh,(glow+seam*(.3+.7*hs(floor(v/uU))))*smoothstep(.12,.75,a));float sp=hs(floor(px*.75)+h.xy);dust=max(dust,smoothstep(1.-.16*a,1.,sp)*a+.16*a*a*vn(v/(2.2*uU)));dim=max(dim,a);}' +
    'dim*=keep;mesh*=keep;dust*=keep;T*=1.-dim*mix(.30,.46,uDay);' +
    'T*=1.-g.a*mix(.50,.68,uDay);E*=1.-g.a*.5;' +
    'vec3 bow=.5+.5*cos(6.2832*(vn(p/(26.*uU))*1.6+g.g*.8+vec3(0.,.33,.67)));vec3 cool=vec3(.84,.94,1.);' +
    'float body=g.g*mix(.62,.72,uDay);vec3 sub=vec3(hs(px),hs(px+9.1),hs(px+23.7))-.5;E+=body*(mix(cool,bow,.26)+sub*.22);T*=1.-body*.55;' +
    'float line=g.r;E+=line*mix(vec3(1.),cool,.45)*.92;T*=1.-clamp(line,0.,1.)*.8;' +
    'E+=(mesh*.62+dust*.72)*mix(vec3(1.),cool,.6);T*=1.-clamp(mesh*.5+dust*.6,0.,.9);' +
    'if(uFix>0.){vec3 e=vec3(0);' +
    'for(int i=0;i<3;i++){vec4 b=uSpot[i];if(b.z<=0.)continue;vec2 v=b.xy-p;float d=length(v)/(190.*uU),L=b.z/(1.+d*d*5.);vec2 to=v/(length(v)+1.);float f=max(0.,dot(tl,to))*live;e+=uTone*L*((g.r*1.5+g.g*1.1+g0.a*keep*.5)+f*f*.75+(mesh+dust)*1.2+.035*wet*(.4+1.2*vn(p/(40.*uU))));}' + // 光砲照亮附近的裂口和碎片
    'if(A>-.75&&A<2.6){float se=clamp(g0.r+g0.g*.8+g0.a,0.,1.),halo=0.;for(int i=0;i<8;i++){float a=float(i)*.785+.3;vec4 q=texelFetch(uCut,ivec2(clamp(gl_FragCoord.xy+vec2(cos(a),sin(a))*(i%2==0?3.2:7.)*uU*uK,vec2(0),uSize*uK-1.)),0);halo+=clamp(q.r+q.g*.7+q.a,0.,1.)*(i%2==0?.16:.09);}' +
    'float wob=.75+.5*vn(p/(8.*uU)-vec2(0,uFix*1.7)),t=smoothstep(-.75,-.02,A)*(A>0.?exp(-A*1.55):1.)*wob;e+=hot(t*1.25)*(pow(se,1.+max(A,0.)*.8)*1.9+halo*1.25+g0.b*.34)*smoothstep(0.,.25,t);' + // 裂口燒亮、熔合，再慢慢冷卻
    'float rim=exp(-pow((A-.03)/.035,2.)),far=exp(-pow((A-.02)/.11,2.));e+=mix(uTone,vec3(1),.35+.4*rim)*(rim*.75+far*.2)*(.35+1.1*vn(p/(11.*uU)+uFix));' + // 黑漬燒退的邊
    'float film=smoothstep(.02,.09,A)*exp(-max(A-.05,0.)*4.2);vec3 oil=.5+.5*cos(6.2832*(A*3.1+vn(p/(46.*uU))*1.5+vec3(0.,.33,.67)));e+=film*(oil*.3+uTone*.1)*(.5+.9*vn(p/(19.*uU)+3.));}' + // 液晶歸位時的彩色干涉
    'e=1.-exp(-e*1.2);float cover=max(e.r,max(e.g,e.b));E=E*(1.-cover*.5)+e;T*=1.-cover*mix(.5,.93,uDay);}' +
    'o=vec4(min(E,1.3),1.-T)*uFade;}';

  // 修復光砲：砲口的光環和電漿、光束、落點、衝擊波、最後掃過玻璃的反光。全部是算出來的光，沒有圖檔
  var RAY_F = HEAD + NOISE + 'uniform vec2 uSize;uniform float uK,uU,uFix,uDay,uFade;uniform vec3 uTone,uShine;uniform vec4 uGun[2],uGun2[2],uBeam[2],uBeam2[2],uBoom,uCore;out vec4 o;' +
    'float gs(float x,float w){x/=w;return exp(-x*x);}' +
    'vec3 gun(vec2 p,vec4 g,vec4 h){float load=g.w,open=h.x;if(open<=0.)return vec3(0);vec2 v=(p-g.xy)/uU,d=vec2(cos(g.z),sin(g.z)),q=vec2(dot(v,d),dot(v,vec2(-d.y,d.x)));float r=length(v);if(r>420.)return vec3(0);vec3 e=vec3(0);' +
    'float sw=vn(v/(r+.01)*2.4+vec2(r*.07-uFix*5.,uFix*3.)+h.z),R=(4.+19.*load)*(1.+.22*(sw-.5));' + // 電漿核心
    'e+=mix(uTone,vec3(1),.86)*gs(r,R)*2.6*load+uTone*(load*load*.62/(1.+r*r/(R*R*5.)))*(1.+.5*(sw-.5)*exp(-r/26.))+uTone*.05*open*exp(-r/90.);' +
    'if(r<130.)for(int j=0;j<5;j++){float f=float(j),on=clamp(open*2.2-f*.3,0.,1.);if(on<=0.)continue;float x0=(-16.+f*23.)*on*(1.+.1*load),rad=(72.-f*12.)*(.5+.5*on),sq=.34;vec2 k=vec2((q.x-x0)/sq,q.y);float l=length(k)+.001;float D=abs(l-rad)/length(vec2(k.x/sq,k.y)/l);' +
    'float th=atan(k.y,k.x)+h.y*(f==1.||f==3.?-1.3:1.)*(1.+f*.18)+f*1.7,n=f==0.?3.:f==1.?28.:f==2.?6.:f==3.?16.:4.,c=fract(th*n/6.2832),id=floor(th*n/6.2832);float dash=f==1.||f==3.?smoothstep(.0,.08,c)*(1.-smoothstep(.42,.5,c)):smoothstep(0.,.015,c)*(1.-smoothstep(.8+.12*hs(vec2(mod(id,n),f+h.z)),.82+.12*hs(vec2(mod(id,n),f+h.z)),c));' +
    'float front=mix(.38,1.,smoothstep(-.5,.5,k.x/rad)),w=f==1.||f==3.?2.2:1.;e+=mix(uTone,vec3(1),(.25+.35*load)*(1.-.85*uDay))*(1.+.6*uDay)*on*front*(dash*gs(D,w)*(.55+.8*load)+(f==1.||f==3.?.05:.13*dash)*exp(-D/6.)*(.4+load));e+=uTone*on*front*gs(D,.6)*.3;}' + // 一圈圈對準目標的光環
    'if(r<150.&&load>.12)for(int j=0;j<3;j++){float f=float(j),b=uFix*7.+f*.37,s0=floor(b),k=fract(b);float a=hs(vec2(s0,f+h.z))*6.2832,L=(40.+70.*hs(vec2(f,s0)))*load;vec2 dd=vec2(cos(a),sin(a)),z=vec2(dot(v,dd),dot(v,vec2(-dd.y,dd.x)));float bend=(vn(vec2(z.x*.11,s0*3.+f))-.5)*22.*smoothstep(0.,18.,z.x)+(vn(vec2(z.x*.5,s0+f*9.+uFix*4.))-.5)*5.;float on=step(0.,z.x)*(1.-smoothstep(L*.6,L,z.x))*sin(3.1416*k);e+=mix(uTone,vec3(1),.6)*on*load*(gs(z.y-bend,.8)*1.1+.13*exp(-abs(z.y-bend)/5.));}' + // 電弧
    'e+=mix(uTone,vec3(1),.3)*h.w*exp(-abs(v.y)/1.7)*.5/(1.+abs(v.x)/120.);return e;}' +
    'vec3 beam(vec2 p,vec4 b,vec4 h){float pw=h.x;if(pw<=0.)return vec3(0);vec2 v=(p-b.xy)/uU,B=(b.zw-b.xy)/uU;float L=length(B);vec2 d=B/L,q=vec2(dot(v,d),dot(v,vec2(-d.y,d.x)));vec3 e=vec3(0);float end=L*h.y,y=abs(q.y);' +
    'if(y<150.&&q.x>-20.&&q.x<end+40.){float mask=smoothstep(4.,30.,q.x)*(1.-smoothstep(end-3.,end+5.,q.x)),n1=vn(vec2(q.x/26.-uFix*34.,2.)),n2=vn(vec2(q.x/70.-uFix*21.,q.y/11.)),w=(4.2+3.6*n1)*pw*mix(.6,1.,smoothstep(0.,120.,q.x));' +
    'e+=mask*pw*(mix(uTone,vec3(1),.93)*gs(q.y,w)*2.4+uTone*(w*w*2.2/(q.y*q.y+w*w*2.2))*(.42+.75*n2)*exp(-y/70.)+uTone*.07*exp(-y/46.));' +
    'for(int j=0;j<3;j++){float f=float(j),ph=q.x/34.+f*2.094-uFix*31.,yy=sin(ph)*w*2.35*(.75+.5*vn(vec2(q.x/50.-uFix*9.,f*7.)))+(vn(vec2(q.x/7.-uFix*40.,f))-.5)*3.;e+=mask*pw*mix(uTone,vec3(1),.45)*gs(q.y-yy,1.05)*(.45+.55*cos(ph));}' + // 繞著光束轉的電漿絲
    'e+=mask*pw*uTone*pow(n2,4.)*gs(q.y,w*3.6)*1.3;}' +
    'vec2 z=(p-b.zw)/uU;float r=length(z),on=pw*step(.99,h.y);if(r<520.&&on>0.){vec2 a=z/(r+.01);e+=on*(mix(uTone,vec3(1),.9)*gs(r,10.+3.*vn(vec2(uFix*23.,1.)))*2.6+mix(uTone,vec3(1.,.8,.5),.35)*(.85/(1.+r*r/900.))+uTone*.10*exp(-r/120.));' +
    'float ray=pow(vn(a*3.6+vec2(uFix*3.,9.)),4.)+pow(vn(a*9.+vec2(4.,uFix*5.)),6.)*1.2;e+=on*mix(uTone,vec3(1),.5)*ray*exp(-r/52.)*1.5;for(int j=0;j<2;j++){float k=fract(uFix*1.9+float(j)*.5),rr=12.+k*120.;e+=on*uTone*gs(r-rr-6.*(vn(a*2.8+k*3.)-.5),1.4+k*2.)*(1.-k)*(1.-k)*.5;}}return e;}' + // 落點：火光、放射、在玻璃上擴散的漣漪
    'void main(){vec2 px=vec2(gl_FragCoord.x,uSize.y*uK-gl_FragCoord.y),p=px/uK;vec3 e=gun(p,uGun[0],uGun2[0])+gun(p,uGun[1],uGun2[1])+beam(p,uBeam[0],uBeam2[0])+beam(p,uBeam[1],uBeam2[1]);' +
    'vec2 c=(p-uCore.xy)/uU;float r=length(c);if(uCore.z>0.){float s=uCore.z;e+=uCore.w>0.?mix(uTone,vec3(1),.7)*(gs(r,16.*s)*1.6*s+.5*s/(1.+r*r/2600.)):vec3(0);if(uCore.w<=0.){float R0=230.*(1.-s);e+=mix(uTone,vec3(1),.4)*(gs(r-R0,2.+5.*(1.-s))*.8*s+gs(r,14.*s)*2.*s*s+.3*s*s/(1.+r*r/900.));}}' + // 收縮、爆開
    'if(uBoom.z>0.){float R=uBoom.x/uU,k=uBoom.y,j=(vn(c/(r+.01)*4.5+R/160.)-.5)*7.,s=r-R-j;if(s<60.&&s>-420.){float w=min(1.,R/70.);vec3 q=vec3(gs(s+2.6*w,2.6+w),gs(s,2.4+w),gs(s-2.6*w,2.6+w));e+=k*(q*1.15*mix(vec3(1),uTone,.3)+mix(uTone,vec3(1),.2)*(gs(s+9.,3.)*.22+gs(s,22.)*.34+(s<0.?exp(s/85.)*.16*(.4+1.2*vn(c/(r+.01)*14.+r/60.)):0.)));}}' + // 衝擊波：三種顏色折射的角度不同，邊緣會散出彩光
    'if(uShine.x>0.&&uShine.x<1.){vec2 d=vec2(cos(uShine.y),sin(uShine.y)),z=p-uSize*.5;float span=(abs(d.x)*uSize.x+abs(d.y)*uSize.y)*.5+190.*uU,x=(dot(z,d)-mix(-span,span,uShine.x))/uU;float g=gs(x,58.)*.17+gs(x-96.,9.)*.15+gs(x+84.,20.)*.09;e+=mix(vec3(1),uTone,.28)*g*sin(3.1416*uShine.x);}' + // 全新玻璃的反光
    'e=1.-exp(-e*1.15);e+=(hs(px+uFix)-.5)/255.*step(.003,max(e.r,max(e.g,e.b)));float m=clamp(max(e.r,max(e.g,e.b)),0.,1.);o=vec4(max(e,0.),m*mix(.55,.94,uDay))*uFade;}';

  // 噴出來的玻璃屑：很小、很快，只看得到一閃而過的反光
  var BIT_V = HEAD + 'layout(location=0)in vec4 a;layout(location=1)in vec4 b;uniform vec2 uSize;out vec2 q;out vec2 l;void main(){vec2 s=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;q=s;l=b.zw;vec2 v=a.zw,t=normalize(v+vec2(.001,0));vec2 p=a.xy+t*s.x*b.x+vec2(-t.y,t.x)*s.y*b.y;gl_Position=vec4(p.x/uSize.x*2.-1.,1.-p.y/uSize.y*2.,0,1);}';
  var BIT_F = HEAD + HOT + 'in vec2 q;in vec2 l;uniform vec3 uTone;uniform float uDay;out vec4 o;void main(){if(l.x<=0.){float a=(1.-smoothstep(.55,1.,abs(q.x)))*(1.-smoothstep(.35,1.,abs(q.y)+abs(q.x)*.4))*l.y;o=vec4(vec3(.93,.98,1.)*a,a*.6);return;}' + // 玻璃屑
    'float k;vec3 c;if(l.x>2.5){vec2 a=abs(q);k=(max(0.,1.-a.x)*max(0.,1.-a.x)*exp(-a.y*26.)+max(0.,1.-a.y)*max(0.,1.-a.y)*exp(-a.x*26.))*1.1+exp(-dot(q,q)*40.);c=mix(vec3(1),uTone,.25);}' + // 星芒
    'else{float x=q.x*.5+.5;k=exp(-q.y*q.y*9.)*smoothstep(0.,.8,x)*(1.-smoothstep(.86,1.,x))+exp(-q.y*q.y*60.)*smoothstep(.3,.95,x)*(1.-smoothstep(.95,1.,x))*.8;c=l.x>1.5?mix(uTone,vec3(1),.45):hot(l.x*1.2)*1.25;}' + // 火花：前端亮、拖著尾巴
    'k*=l.y;vec3 e=1.-exp(-c*k*1.6);o=vec4(e,max(e.r,max(e.g,e.b))*mix(.5,.9,uDay));}';

  /* ---------- 準備畫布 ---------- */
  function stage(S, F, I, day, lean) {
    var box = document.createElement('div'), c = document.createElement('canvas'), W = S.W, H = S.H;
    box.setAttribute('aria-hidden', 'true'); if (box.showPopover) box.setAttribute('popover', 'manual'); // 放在最上層，連試聽視窗都蓋得到
    box.style.cssText = 'position:fixed;left:0;top:0;right:auto;bottom:auto;width:' + W + 'px;height:' + H + 'px;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none;z-index:95';
    c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;max-width:none;pointer-events:none'; box.appendChild(c);
    var gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null;
    var K = Math.min(window.devicePixelRatio || 1, Math.sqrt(7e6 / (W * H))); c.width = Math.round(W * K); c.height = Math.round(H * K); K = c.width / W;
    function program(v, f) {
      var p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); gl.attachShader(p, x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); });
      gl.linkProgram(p); var at = {}; return { p: p, u: function (n) { return n in at ? at[n] : at[n] = gl.getUniformLocation(p, n); } };
    }
    function texture(unit, inside, w, h, format, type, data, smooth) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, type, data); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, smooth ? gl.LINEAR : gl.NEAREST); }); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); }); return t; }
    var cut = program(CUT_V, CUT_F), mix = program(SCREEN, MIX_F), bit = program(BIT_V, BIT_F), ray = program(SCREEN, RAY_F), M = null;
    var layer = texture(0, gl.RGBA8, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, null), frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer, 0);
    var flat = new Uint8Array(F.w * F.h * 2).fill(128); texture(1, gl.RG8, F.w, F.h, gl.RG, gl.UNSIGNED_BYTE, flat, true);
    texture(2, gl.R16F, I ? I.w : 1, I ? I.h : 1, gl.RED, gl.FLOAT, I ? I.data : new Float32Array(1), true);
    var rows = new Uint8Array(c.width * 8); S.lines.forEach(function (l) { var x = Math.floor(l.x * K); for (var i = 0; i < l.wide && x + i < c.width; i++) { rows.set([l.rgb[0], l.rgb[1], l.rgb[2], 255], (x + i) * 4); rows.set([l.k * 255, clamp(l.t / (LAST + .5), 0, 1) * 255, l.y0 * 255, l.y1 * 255], (c.width + x + i) * 4); } }); texture(3, gl.RGBA8, c.width, 2, gl.RGBA, gl.UNSIGNED_BYTE, rows);
    var veins = gl.createVertexArray(), none = gl.createVertexArray(), dots = gl.createVertexArray(), buf = gl.createBuffer(), dust = gl.createBuffer(), i;
    gl.bindVertexArray(veins); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, S.data, gl.STATIC_DRAW);
    for (i = 0; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
    var grit = new Float32Array(Math.max(420, S.bits.length) * 8); gl.bindVertexArray(dots); gl.bindBuffer(gl.ARRAY_BUFFER, dust); gl.bufferData(gl.ARRAY_BUFFER, grit.byteLength, gl.DYNAMIC_DRAW);
    for (i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
    var hits = new Float32Array(20); S.hits.forEach(function (h, i) { hits.set([h.x, h.y, h.r, h.t], i * 4); });
    var lens = refract(S, F, box);
    return {
      box: box, gl: gl, lens: lens,
      facets: function (k) { gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, F.w, F.h, gl.RG, gl.UNSIGNED_BYTE, F.get(k)); },
      arm: function (m) { M = m; texture(4, gl.R16F, I.w, I.h, gl.RED, gl.FLOAT, m.heal, true); }, // 光砲就位
      draw: function (t, fade) {
        if (gl.isContextLost()) return; var fix = M && t > LAST ? t - LAST : 0, now = fix ? M.at(fix) : null; var a = S.sun + lean.x * .9, b = S.sun2 + lean.x * .9, sx = Math.cos(a), sy = Math.sin(a), n = 0;
        gl.viewport(0, 0, c.width, c.height); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(cut.p); gl.bindVertexArray(veins); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); // 取最亮的，線段交接處才不會疊出亮點
        gl.uniform2f(cut.u('uSize'), W, H); gl.uniform1f(cut.u('uT'), t); gl.uniform1f(cut.u('uU'), S.u); gl.uniform1f(cut.u('uPx'), 1 / K); gl.uniform2f(cut.u('uSun'), sx, sy); gl.uniform2f(cut.u('uSun2'), Math.cos(b), Math.sin(b));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, S.count - 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.useProgram(mix.p); gl.bindVertexArray(none); var u = mix.u;
        ['uCut', 'uTilt', 'uInk', 'uRow', 'uHeal'].forEach(function (n, i) { gl.uniform1i(u(n), i); }); gl.uniform1f(u('uFix'), fix); gl.uniform1f(u('uWhen'), fix ? M.boom : 0); gl.uniform2f(u('uSize'), W, H); gl.uniform2f(u('uSun'), sx, sy); gl.uniform2f(u('uLean'), lean.x * .5, lean.y * .5); gl.uniform1f(u('uK'), K); gl.uniform1f(u('uT'), t); gl.uniform1f(u('uU'), S.u); gl.uniform1f(u('uFade'), fade); gl.uniform1f(u('uDay'), day ? 1 : 0);
        gl.uniform4fv(u('uHit'), hits); gl.uniform4f(u('uRoom'), S.room[0], S.room[1], S.room[2], S.room[3]); gl.uniform3f(u('uRoom2'), S.room[4], S.room[5], S.room[6]);
        if (I) { gl.uniform1f(u('uReach'), (I.most + 40 * S.u) * pour(t - .1)); gl.uniform1f(u('uFringe'), 26 * S.u); } gl.uniform4f(u('uBleed'), I ? I.w * I.cell : 1, I ? I.h * I.cell : 1, I ? { violet: 0, blue: 1, rust: 2 }[S.ink.tint] : 0, I && t > .12 ? 1 : 0);
        if (fix) { var spots = new Float32Array(12); now.beams.forEach(function (b, i) { spots.set([b.x, b.y, b.reach === 1 ? b.power : 0, 0], i * 4); }); spots.set([now.guns[0].x, now.guns[0].y, now.guns[0].load * .3 * now.guns[0].open, 0], 8); if (now.beams.length < 2 && now.guns[1]) spots.set([now.guns[1].x, now.guns[1].y, now.guns[1].load * .3 * now.guns[1].open, 0], 4); gl.uniform4fv(u('uSpot'), spots); gl.uniform3fv(u('uTone'), M.colour); }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (fix) {
          var y = ray.u, guns = new Float32Array(8), guns2 = new Float32Array(8), rays = new Float32Array(8), rays2 = new Float32Array(8), flare = 0;
          now.beams.forEach(function (b, i) { rays.set([b.x0, b.y0, b.x, b.y], i * 4); rays2.set([b.power, b.reach, 0, 0], i * 4); flare = Math.max(flare, b.power); });
          now.guns.forEach(function (g, i) { guns.set([g.x, g.y, g.aim, g.load], i * 4); guns2.set([g.open, g.spin, g.seed, flare * .8], i * 4); });
          gl.useProgram(ray.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(y('uSize'), W, H); gl.uniform1f(y('uK'), K); gl.uniform1f(y('uU'), S.u); gl.uniform1f(y('uFix'), fix); gl.uniform1f(y('uDay'), day ? 1 : 0); gl.uniform1f(y('uFade'), fade); gl.uniform3fv(y('uTone'), M.colour);
          gl.uniform4fv(y('uGun'), guns); gl.uniform4fv(y('uGun2'), guns2); gl.uniform4fv(y('uBeam'), rays); gl.uniform4fv(y('uBeam2'), rays2);
          gl.uniform4f(y('uCore'), M.core.x, M.core.y, fix > M.boom - .45 && now.swell > .01 ? now.swell : 0, now.ring > 0 ? 1 : 0); gl.uniform4f(y('uBoom'), now.ring, Math.pow(clamp(1 - now.ring / (M.far * 1.25), 0, 1), .7), now.ring > 0 && now.ring < M.far * 1.25 ? 1 : 0, 0); gl.uniform3f(y('uShine'), now.shine, M.shine.a, 0);
          gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
          for (i = 0; i < M.sparks.length && n < 420; i++) { var q = M.sparks[i], z = M.spark(q, fix); if (!z) continue; var fast = Math.hypot(z[2], z[3]); if (z[4] === 3) grit.set([z[0], z[1], 1, 0, q.size * (.5 + .5 * z[5]), q.size * (.5 + .5 * z[5]), 3, z[5] * fade], n++ * 8); else grit.set([z[0], z[1], z[2], z[3], q.size * 1.6 + fast * .011, q.size * 1.7, z[4], z[5] * fade], n++ * 8); }
        }
        S.bits.forEach(function (b) { // 真的重力換算成螢幕像素，掉得非常快
          var a = t - b.t, g = 21000 * S.u; if (a < 0 || a > .6) return; var drag = Math.exp(-a * 3), x = b.x + b.vx * a * drag, vy = b.vy + g * a, y = b.y + b.vy * a + g * a * a / 2; if (y > H + 80) return;
          var v = Math.hypot(b.vx, vy), len = b.size * .5 + v * .0045, flat = Math.abs(Math.cos(b.turn + b.spin * a)); grit.set([x, y, b.vx, vy, len, b.size * (.18 + .5 * flat), 0, fade * b.lit * (.25 + .75 * Math.pow(flat, 6)) * Math.min(1, b.size * 2.2 / len)], n++ * 8);
        });
        if (n) { gl.useProgram(bit.p); gl.bindVertexArray(dots); gl.bindBuffer(gl.ARRAY_BUFFER, dust); gl.bufferSubData(gl.ARRAY_BUFFER, 0, grit, 0, n * 8); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(bit.u('uSize'), W, H); gl.uniform1f(bit.u('uDay'), day ? 1 : 0); gl.uniform3fv(bit.u('uTone'), M ? M.colour : [1, 1, 1]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); }
        return n;
      },
      close: function () { if (lens) lens.close(); if (box.parentNode) box.remove(); var lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
    };
  }
  /* 折射：碎片歪了，底下的字和圖就會錯開一點。只有 Chromium 系的瀏覽器做得到，其他的就沒有這一層 */
  function refract(S, F, box) {
    if (!(navigator.userAgentData && navigator.userAgentData.brands.some(function (b) { return b.brand === 'Chromium'; }))) return null;
    var c = document.createElement('canvas'), g = c.getContext('2d'), hold = document.createElement('div'), pane = document.createElement('div'), im, count = 0, now = null, amount = 0, waiting = false, closed = false; c.width = F.w; c.height = F.h; im = g.createImageData(F.w, F.h);
    pane.style.cssText = 'position:absolute;inset:0;pointer-events:none'; box.prepend(hold, pane);
    function make(a, url) { // 畫成一張位移圖，交給瀏覽器的濾鏡
      var d = document.createElement('div'), id = 'crack-lens-' + (++count);
      d.innerHTML = '<svg width="0" height="0" style="position:absolute"><filter id="' + id + '" filterUnits="userSpaceOnUse" x="0" y="0" width="' + S.W + '" height="' + S.H + '" color-interpolation-filters="sRGB"><feImage href="' + url + '" x="0" y="0" width="' + S.W + '" height="' + S.H + '" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
      hold.appendChild(d); return { box: d, map: d.querySelector('feDisplacementMap'), id: id, url: url };
    }
    function paint(a) { for (var i = 0; i < F.w * F.h; i++) { im.data[i * 4] = a[i * 2]; im.data[i * 4 + 1] = a[i * 2 + 1]; im.data[i * 4 + 2] = 128; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }
    function use(m) { var old = now; now = m; now.map.setAttribute('scale', amount); pane.style.backdropFilter = 'url(#' + m.id + ')'; if (old) setTimeout(function () { old.box.remove(); URL.revokeObjectURL(old.url); }, 300); }
    paint(F.get(0)); use(make(0, c.toDataURL()));
    var wave = null, hot = false;
    function tile(size, f) { // 一張小位移圖：f 回傳往哪裡推、推多少、透明度
      var c = document.createElement('canvas'), g = c.getContext('2d'), m = g.createImageData(size, size); c.width = c.height = size;
      for (var y = 0, i = 0; y < size; y++) for (var x = 0; x < size; x++, i += 4) { var v = f((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1); m.data[i] = 128 + 127 * clamp(v[0], -1, 1); m.data[i + 1] = 128 + 127 * clamp(v[1], -1, 1); m.data[i + 2] = 128; m.data[i + 3] = 255 * clamp(v[2], 0, 1); }
      g.putImageData(m, 0, 0); return c.toDataURL();
    }
    return {
      arm: function () {
        var grid = []; for (var i = 0; i < 400; i++) grid.push([Math.random() * 2 - 1, Math.random() * 2 - 1]);
        function soft(x, y, k) { var a = Math.floor(x), b = Math.floor(y), f = ease(x - a), g = ease(y - b); function v(i, j) { return grid[(j * 20 + i) % 400][k]; } return (v(a, b) * (1 - f) + v(a + 1, b) * f) * (1 - g) + (v(a, b + 1) * (1 - f) + v(a + 1, b + 1) * f) * g; }
        var ring = tile(320, function (x, y) { var l = Math.hypot(x, y) || 1, k = (l - .84) / .15, a = Math.abs(k) < 1 ? Math.pow(1 - k * k, 2) : 0; return [-x / l * a, -y / l * a, a > 0 ? 1 : 0]; }), haze = tile(150, function (x, y) { var a = Math.pow(Math.max(0, 1 - Math.hypot(x, y)), 1.2); return [soft(x * 8 + 9, y * 8 + 9, 0) * a * .42, soft(x * 8 + 9, y * 8 + 9, 1) * a * .42, 1]; });
        var d = document.createElement('div'); d.innerHTML = '<svg width="0" height="0" style="position:absolute"><filter id="crack-lens-wave" filterUnits="userSpaceOnUse" x="0" y="0" width="' + S.W + '" height="' + S.H + '" color-interpolation-filters="sRGB"><feFlood flood-color="rgb(128,128,128)" result="n"/><feImage href="' + haze + '" x="-9" y="-9" width="1" height="1" preserveAspectRatio="none" result="a"/><feImage href="' + haze + '" x="-9" y="-9" width="1" height="1" preserveAspectRatio="none" result="b"/><feImage href="' + ring + '" x="-9" y="-9" width="1" height="1" preserveAspectRatio="none" result="r"/><feMerge result="m"><feMergeNode in="n"/><feMergeNode in="a"/><feMergeNode in="b"/><feMergeNode in="r"/></feMerge><feDisplacementMap in="SourceGraphic" in2="m" scale="' + (62 * S.u).toFixed(1) + '" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
        hold.appendChild(d); wave = d.querySelectorAll('feImage');
      },
      heat: function (state, core, t) { // 光束落點的熱浪，還有最後那道衝擊波
        if (!wave) return; if (!hot) { hot = true; pane.style.backdropFilter = 'url(#crack-lens-wave)'; }
        function put(e, x, y, r) { if (r <= 0) { if (e.idle) return; e.idle = true; x = y = -9; r = .5; } else e.idle = false; e.setAttribute('x', (x - r).toFixed(1)); e.setAttribute('y', (y - r).toFixed(1)); e.setAttribute('width', (r * 2).toFixed(1)); e.setAttribute('height', (r * 2).toFixed(1)); }
        for (var i = 0; i < 2; i++) { var b = state.beams[i]; put(wave[i], b ? b.x + Math.sin(t * 37 + i) * 5 * S.u : 0, b ? b.y + Math.cos(t * 29) * 5 * S.u : 0, b && b.reach === 1 ? (150 + 14 * Math.sin(t * 43)) * S.u * b.power : 0); }
        put(wave[2], core.x, core.y, state.ring > 0 && state.ring < S.W + S.H ? state.ring / .84 : 0);
      },
      power: function (v) { v = (v * 15 * S.u).toFixed(2); if (v !== amount) { amount = v; now.map.setAttribute('scale', v); } },
      update: function (a) { // 新的圖先載入好，才換上去，畫面不會跳
        if (waiting || closed) return; waiting = true; paint(a);
        c.toBlob(function (b) { if (closed || !b) return; var m = make(0, URL.createObjectURL(b)); setTimeout(function () { waiting = false; if (closed) return URL.revokeObjectURL(m.url); use(m); }, 900); });
      },
      close: function () { closed = true; if (now) URL.revokeObjectURL(now.url); }
    };
  }

  /* ---------- 上場 ---------- */
  function room() { // 挑離真正螢幕邊緣最近的那幾邊裂，上面有網址列，很少選
    var phone = matchMedia('(pointer: coarse)').matches, bar = innerWidth - document.documentElement.clientWidth, sx = window.screenX || 0, sy = window.screenY || 0;
    function near(gap) { return 1 / (1 + Math.max(0, gap) / 45); }
    return { left: near(sx - (screen.availLeft || 0)), right: near(screen.width - sx - outerWidth) * (bar > 0 ? .4 : 1), bottom: near(screen.height - sy - outerHeight) * (phone ? .35 : 1), top: .3 * near(sy + outerHeight - innerHeight) };
  }
  function show(seed) {
    var R = dice(seed), S, F, I, G, tapes = [], started = false, over = false, raf = 0, day = document.documentElement.dataset.theme === 'day', lean = { x: 0, y: 0 }, base = null, wide = document.documentElement.clientWidth, moved = false;
    function size() { var d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100lvh;visibility:hidden'; document.body.appendChild(d); var h = d.offsetHeight || innerHeight; d.remove(); return h; }
    // 分成幾小步做，準備時頁面才不會卡
    var mendDice, M, blast, skip = /[?&]fix\b/.test(location.search), work = [
      function () { var H = size(); S = shatter(wide, H, clamp(Math.sqrt(wide * H) / 1100, .62, 1.7), dice(R() * 4294967296), room(), day); S.events.forEach(function (e, i) { work.push(function () { tapes[i] = record(e, !i, S, ears, body); }); }); work.push(arm); if (skip) S.events.forEach(function (e, i) { work.push(function () { F.ahead(i); }); }); },
      function () { F = facets(S, dice(R() * 4294967296)); F.get(0); },
      function () { I = bleed(S, dice(R() * 4294967296)); },
      function () { G = stage(S, F, I, day, lean); if (!G) stop(); }
    ], ears = dice(R() * 4294967296), body = studio(ears);
    function arm() { // 裂開那幾秒最忙，等安靜下來再準備光砲
      if (!skip && !(t0 && performance.now() - t0 > 4000)) return work.push(arm);
      mendDice = dice(R() * 4294967296); var plan = mend(S, I, mendDice);
      work.push(function () { G.arm(plan); }, function () { if (G.lens) G.lens.arm(); M = plan; blast = forge(M, S, mendDice); work = work.concat(blast.steps); });
    }
    function next() { if (over || !work.length) return; try { work.shift()(); } catch (e) { console.error(e); return stop(); } setTimeout(next, skip ? 0 : 30); }
    function start() { // 還沒準備好、分頁在背景時，先等一下
      if (over) return; if (!G || !tapes[0] || skip && work.length || document.hidden) return setTimeout(start, 120);
      if (!Dye.moving() || window.Syrup && Syrup.busy()) return stop();
      started = true; G.box.dataset.seed = seed; document.body.appendChild(G.box); if (G.box.showPopover) G.box.showPopover();
      addEventListener('keydown', esc); addEventListener('resize', turned); addEventListener('deviceorientation', tipped);
      turned(); G.draw(-1, 0); raf = requestAnimationFrame(frame);
    }
    var t0 = 0, heard = 0, shards = 0, rest = 0, fired = false, until = .8, bent = 0, turn = false, angle = (screen.orientation || {}).angle || 0;
    function frame(now) {
      raf = requestAnimationFrame(frame); if (!t0) t0 = now - (skip ? LAST - 3 : 0) * 1000; var t = (now - t0) / 1000, fix = t - LAST, fresh = false;
      if (fix >= FIX || fix > 0 && !M) return stop();
      if (fix >= 0 && !fired) { fired = true; if (blast.l && fix < .25) Dye.sfx('crack', blast); }
      while (heard < S.events.length && S.events[heard].t <= t) { if (tapes[heard] && t - S.events[heard].t < .25) Dye.sfx('crack', tapes[heard]); tapes[heard] = null; until = Math.max(until, S.events[heard].end + .3); heard++; fresh = true; }
      while (shards < heard && t > S.events[shards].end + .03) { // 裂縫走到了，碎片才會歪
        G.facets(shards); if (G.lens && t - bent > 5 && t < FULL) { bent = t; G.lens.update(F.get(shards)); } shards++; fresh = true;
        if (shards < S.events.length) setTimeout(function (k) { if (!over) F.ahead(k); }, 200, shards); // 趁空檔先算好下一次
      }
      var fade = 1 - ease((fix - FIX + .45) / .4), busy = fresh || moved || fix > 0 || t < until;
      if (G.lens) { if (fix <= 0) G.lens.power(turn ? 0 : ease((t - .06) / .05)); else if (!turn) G.lens.heat(M.at(fix), M.core, fix); else G.lens.power(0); }
      if (busy || ++rest % 4 === 0) { G.draw(t, fade); moved = false; } // 沒什麼在動的時候少畫幾格，省電
    }
    function tipped(e) { // 手機傾斜時，反光會跟著移動
      if (e.gamma == null) return; if (!base) base = [e.gamma, e.beta]; var x = clamp((e.gamma - base[0]) / 40, -1, 1), y = clamp((e.beta - base[1]) / 40, -1, 1);
      if (Math.abs(x - lean.x) + Math.abs(y - lean.y) > .004) { lean.x += (x - lean.x) * .3; lean.y += (y - lean.y) * .3; moved = true; }
    }
    function esc(e) { if (e.key === 'Escape') { Dye.hush(); stop(); } }
    function turned() { // 視窗變大變小、手機轉方向時，裂痕像真的一樣留在螢幕上原本的位置
      var vw = document.documentElement.clientWidth, vh = size(), a = (((screen.orientation || {}).angle || 0) - angle + 360) % 360, flip = a % 180 !== 0; turn = vw !== S.W || vh !== S.H || !!a;
      G.box.style.transform = turn ? 'translate(' + (vw - S.W) / 2 + 'px,' + (vh - S.H) / 2 + 'px) rotate(' + -a + 'deg) scale(' + (flip ? vh : vw) / S.W + ',' + (flip ? vw : vh) / S.H + ')' : ''; moved = true;
    }
    function stop() {
      if (over) return; over = true; live = null; cancelAnimationFrame(raf); if (G) G.close(); work = []; tapes = [];
      removeEventListener('keydown', esc); removeEventListener('resize', turned); removeEventListener('deviceorientation', tipped); document.removeEventListener('dye-motion', stop);
    }
    document.addEventListener('dye-motion', stop); next();
    return { start: start, stop: stop, running: function () { return started; } };
  }

  /* 每進入一個頁面擲一次。裂開之後換頁，裂痕會留在螢幕上，修好才消失 */
  function rested() { try { return Date.now() - (+localStorage.getItem('dye-crack') || 0) > REST; } catch (e) { return true; } }
  Dye.page('h1', function () {
    var ask = /[?&]crack(?:=(\d+))?(?:&|$)/.exec(location.search);
    if (live || !Dye.moving() || !ask && (Math.random() >= CHANCE || !rested())) return;
    var seed = ask && ask[1] ? +ask[1] : Math.floor(Math.random() * 4294967296), mine = null;
    var a = setTimeout(function () { if (Dye.moving() && !live) mine = live = show(seed); }, (WAIT - READY) * 1000), b = setTimeout(function () { if (!mine) return; if (!ask) try { localStorage.setItem('dye-crack', Date.now()); } catch (e) {} mine.start(); }, WAIT * 1000);
    return function () { if (mine && mine.running()) return; clearTimeout(a); clearTimeout(b); if (mine) mine.stop(); };
  });
})();
