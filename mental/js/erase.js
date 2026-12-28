/* 投稿分頁最底下的「我要刪除投稿」。
   刪自己的：告訴投稿人怎麼聯絡大染缸、要附什麼。
   刪別人的：再問一次，「是」要等五秒；真的按下去就進入結局，直到重新整理網頁。
   結局的閃動刻意做成局部、每秒不超過三次，避免誘發光敏性癲癇；關掉動畫的人只會看到靜止畫面，關掉音效的人不會聽到聲音。 */
(function () {
  'use strict';
  var root = document.documentElement, opener = document.getElementById('erase'), SITE = window.SITE || {}, SND = window.Sound || {};
  if (!opener) return;
  var MAIL = SITE.email || 'zw@asdtw.org', WAIT = 5, box = null, clock = 0, ended = false;
  function R(a, b) { return a + Math.random() * (b - a); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function play(name) { if (SND.play) SND.play(name); }

  /* ───── 視窗 ───── */
  var ICON = {
    error: '<svg class="w-icon" viewBox="0 0 48 48" aria-hidden="true"><circle cx="25.500" cy="26" r="20" fill="#140803"/><circle cx="23" cy="23" r="20" fill="#d63a12" stroke="#140803" stroke-width="2.500"/><path d="m15.500 15.500 15 15M30.500 15.500l-15 15" stroke="#fff" stroke-width="5.500"/></svg>',
    warn: '<svg class="w-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M27 7 48 45H6z" fill="#140803"/><path d="M24 4 45 42H3z" fill="#ffb347" stroke="#140803" stroke-width="2.500" stroke-linejoin="round"/><path d="M24 16v13M24 33.500v4.500" stroke="#140803" stroke-width="4.500"/></svg>',
    mail: '<svg class="w-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M6 13h40v29H6z" fill="#140803"/><path d="M3 10h40v29H3z" fill="#fff8ea" stroke="#140803" stroke-width="2.500"/><path d="m3 10 20 17 20-17" fill="none" stroke="#d63a12" stroke-width="3"/></svg>'
  };
  function button(text, act, cls) { var b = el('button', 'w-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.addEventListener('click', act); return b; }
  function close() { clearInterval(clock); if (box) { if (box.close) box.close(); else box.remove(); } }

  /* 換成另一個視窗：圖示、標題、內文、按鈕 */
  function pane(icon, title, body, buttons, cls) {
    clearInterval(clock);
    var bar = el('div', 'w-bar'), name = el('span', '', '大染缸.exe'), x = el('button', 'w-x'), row = el('div', 'w-row'), text = el('div', 'w-text'), h = el('h2', '', title), foot = el('div', 'w-foot');
    x.type = 'button'; x.setAttribute('aria-label', '關閉視窗'); x.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 2 8 8M10 2l-8 8" stroke="currentColor" stroke-width="2.200"/></svg>'; x.addEventListener('click', close);
    bar.append(name, x); h.id = 'erase-title'; h.tabIndex = -1; text.append(h); body.forEach(function (n) { text.append(n); });
    row.innerHTML = ICON[icon]; row.append(text); buttons.forEach(function (b) { foot.append(b); });
    box.className = 'win ' + (cls || ''); box.replaceChildren(bar, row, foot); box.scrollTop = 0;
  }

  function ask() {
    pane('error', '遇到了什麼困難嗎？', [], [button('我想刪除我的投稿', mine), button('我想刪除別人的投稿', others)], 'w-ask');
    box.querySelector('h2').focus();
  }

  function mine() {
    var list = el('ol'), copy;
    ['投稿的標題，或內文的前幾句', '投稿管道，例如 Google 表單、Discord 或私訊', '投稿時使用的帳號名稱和 ID', '投稿時的相關證明，例如表單回條、貼文或對話的截圖'].forEach(function (t) { list.append(el('li', '', t)); });
    var how = el('p', '', '請寄信到 '), a = el('a', '', MAIL), said = el('p', 'w-said');
    a.href = 'mailto:' + MAIL; how.append(a, '，並附上：'); said.setAttribute('role', 'status');
    var draft = '我想刪除我的投稿。\n\n投稿標題或內文前幾句：\n投稿管道（Google 表單、Discord 或私訊）：\n投稿時的帳號名稱和 ID：\n\n相關證明請附在這封信裡。\n';
    copy = button('複製信箱', function () {
      var ok = function () { said.textContent = '已複製 ' + MAIL; }, no = function () { said.textContent = '沒辦法自動複製，請手動選取信箱。'; };
      if (navigator.clipboard) navigator.clipboard.writeText(MAIL).then(ok, no); else no();
    });
    pane('mail', '聯絡大染缸團隊', [how, list, el('p', 'w-key', '全程保密。'), said], [
      button('寫信', function () { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('刪除我的投稿') + '&body=' + encodeURIComponent(draft); }), copy, button('關閉', close)]);
    play('open'); box.querySelector('h2').focus();
  }

  function others() {
    var left = WAIT, no = button('否', close), yes = button('', function () { if (!yes.disabled) end(); });
    function label() { yes.textContent = left ? '是（' + left + '）' : '是'; yes.disabled = left > 0; }
    label(); pane('warn', '確定要刪除別人的投稿嗎？', [], [yes, no], 'w-warn');
    play('wrong'); no.focus();
    clock = setInterval(function () { left--; label(); if (!left) clearInterval(clock); }, 1000);
  }

  opener.addEventListener('click', function () {
    if (ended) return;
    if (!box) {
      box = el('dialog', 'win'); box.setAttribute('aria-labelledby', 'erase-title'); document.body.append(box);
      box.addEventListener('close', function () { clearInterval(clock); if (!ended) opener.focus(); });
    }
    if (box.showModal) box.showModal(); else { document.body.append(box); box.setAttribute('open', ''); }
    ask(); play('wrong');
  });

  /* ───── 聲音：全部當場合成 ───── */
  function crush(amount) { var c = new Float32Array(1025); for (var i = 0; i < 1025; i++) { var x = i / 512 - 1; c[i] = Math.tanh(x * amount); } return c; }
  function scream(ctx, out, bank, T) {
    var LEN = 1.55, rate = ctx.sampleRate, mix = ctx.createGain(), cut = ctx.createGain(), lim = ctx.createDynamicsCompressor(), i;
    lim.threshold.value = -14; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08;
    mix.connect(lim); lim.connect(cut); cut.connect(out);
    /* 最後像被剪斷一樣瞬間沒聲音，只留耳鳴 */
    cut.gain.setValueAtTime(1.35, T); cut.gain.setValueAtTime(1.35, T + LEN); cut.gain.linearRampToValueAtTime(0, T + LEN + .012);

    /* 低頻重擊，兩下 */
    [[0, 1.5], [.68, 1.2]].forEach(function (h) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t = T + h[0];
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(26, t + .7);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(h[1], t + .004); g.gain.exponentialRampToValueAtTime(.001, t + .85);
      o.connect(g); g.connect(mix); o.start(t); o.stop(t + .9);
    });

    /* 尖叫：幾個互相打架的音高，用 70 Hz 上下的速度抖動。人聽到這種粗糙感會本能地警覺 */
    var throat = ctx.createWaveShaper(), g1 = ctx.createGain(); throat.curve = crush(5);
    [[1150, 5, 1], [2850, 7, 1.1], [4300, 8, .5]].forEach(function (f) {
      var b = ctx.createBiquadFilter(), g = ctx.createGain(); b.type = 'bandpass'; b.Q.value = f[1] / 2; g.gain.value = f[2];
      b.frequency.setValueAtTime(f[0] * .7, T); b.frequency.linearRampToValueAtTime(f[0] * 1.15, T + .22); b.frequency.linearRampToValueAtTime(f[0] * .8, T + LEN);
      throat.connect(b); b.connect(g); g.connect(g1);
    });
    g1.gain.setValueAtTime(0, T); g1.gain.linearRampToValueAtTime(1.5, T + .006); g1.gain.setValueAtTime(1.5, T + LEN); g1.connect(mix);
    [523, 739, 1108, 1174, 1661, 2349].forEach(function (f, k) {
      var o = ctx.createOscillator(), m = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain();
      o.type = 'sawtooth'; m.type = k % 2 ? 'square' : 'sine';
      o.frequency.setValueAtTime(f * .55, T); o.frequency.exponentialRampToValueAtTime(f * 1.12, T + .09); o.frequency.linearRampToValueAtTime(f * 1.02, T + .62);
      o.frequency.setValueAtTime(f * 1.5, T + .68); o.frequency.exponentialRampToValueAtTime(f * .72, T + LEN);
      m.frequency.setValueAtTime(R(48, 95), T); m.frequency.linearRampToValueAtTime(R(90, 150), T + LEN); d.gain.value = f * .32; g.gain.value = .22;
      m.connect(d); d.connect(o.frequency); o.connect(g); g.connect(throat); [o, m].forEach(function (x) { x.start(T); x.stop(T + LEN + .05); });
    });

    /* 數位故障：一段段卡住重複的雜訊和方波 */
    var n = Math.ceil(LEN * rate), buf = ctx.createBuffer(2, n, rate), src = ctx.createBufferSource(), gg = ctx.createGain();
    for (var c = 0; c < 2; c++) {
      var a = buf.getChannelData(c), at = 0;
      while (at < n) {
        var seg = Math.floor(R(.022, .085) * rate), kind = Math.random(), hold = Math.floor(R(4, 34)), f = R(90, 3200), loop = Math.floor(R(.004, .018) * rate), v = 0;
        if (at < .16 * rate) kind = .1;
        for (i = 0; i < seg && at + i < n; i++) {
          if (kind < .42) { if (i % hold === 0) v = R(-1, 1); a[at + i] = v; }
          else if (kind < .66) a[at + i] = i < loop ? R(-1, 1) : a[at + i - loop];
          else if (kind < .86) { if (i % hold === 0) v = Math.sin(i / rate * 6.2832 * f * (1 + i / seg)) > 0 ? .8 : -.8; a[at + i] = v; }
          else a[at + i] = 0;
        }
        at += seg;
      }
    }
    src.buffer = buf; gg.gain.setValueAtTime(1.1, T); gg.gain.linearRampToValueAtTime(.5, T + .3); gg.gain.setValueAtTime(.9, T + .68); src.connect(gg); gg.connect(mix); src.start(T);

    /* 玻璃碎裂：原本的碎裂聲疊兩層，加上散落的碎片 */
    if (bank && bank.crack) [[0, 1.1, 1.6], [.03, .62, 1.3], [.68, .8, 1.2]].forEach(function (k) { var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bank.crack; s.playbackRate.value = k[1]; g.gain.value = k[2]; s.connect(g); g.connect(mix); s.start(T + k[0]); });
    for (i = 0; i < 46; i++) {
      var t = T + Math.pow(Math.random(), 1.5) * 1.3, o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = R(2400, 9800); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(R(.05, .22), t + .001); g.gain.exponentialRampToValueAtTime(.0005, t + R(.04, .22)); o.connect(g); g.connect(mix); o.start(t); o.stop(t + .25);
    }

    /* 耳鳴：其他聲音全部消失之後才浮出來，再慢慢退到很小聲，不會停 */
    var ear = ctx.createGain(), E = T + LEN + .05; ear.connect(out);
    ear.gain.setValueAtTime(0, E); ear.gain.linearRampToValueAtTime(.16, E + .5); ear.gain.setValueAtTime(.16, E + 5); ear.gain.linearRampToValueAtTime(.05, E + 26);
    [[5920, .6], [5933, .5], [8110, .16]].forEach(function (k) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = k[0]; g.gain.value = k[1]; o.connect(g); g.connect(ear); o.start(E); });
    return LEN;
  }

  /* ───── 畫面 ───── */
  /* 把目前畫面拆成一片片玻璃：每一片都是同一個畫面，只露出自己的形狀，再各自歪掉 */
  function shatter(stage, W, H, px, py) {
    var snap = el('div', 'b-snap'), small = Math.min(W, H) < 600, rays = small ? 8 : 11, rings = small ? 2 : 3, D = Math.hypot(W, H), a = [], r = [0], i, j;
    [].concat([].slice.call(document.querySelectorAll('#view-stories .s-head,#view-stories .bub,.erase-line,.foot,.bar')), box).forEach(function (n) {
      var q = n.getBoundingClientRect(); if (q.bottom < 0 || q.top > H || !q.width) return;
      var c = n === box ? el('div', box.className) : n.cloneNode(true), w = el('div', n.closest('.open') ? 'open' : '');
      if (n === box) [].forEach.call(box.childNodes, function (k) { c.append(k.cloneNode(true)); });
      w.style.cssText = 'position:absolute;left:' + q.left + 'px;top:' + q.top + 'px;width:' + q.width + 'px;height:' + q.height + 'px';
      if (n.classList.contains('bar')) w.style.cssText = ''; else c.style.cssText = 'position:relative;inset:auto;width:100%;margin:0;transform:none';
      [].forEach.call(c.querySelectorAll('[id]'), function (k) { k.removeAttribute('id'); }); w.append(c); snap.append(w);
    });
    for (i = 0; i < rays; i++) a.push((i + R(-.3, .3)) / rays * 6.2832);
    for (j = 1; j < rings; j++) r.push(D * (small ? .3 : [0, .16, .4][j])); r.push(D * 1.3);
    function pt(i, j) { var k = i % rays, wob = j && j < rings ? 1 + .22 * Math.sin(k * 2.7 + j) : 1; return [px + Math.cos(a[k]) * r[j] * wob, py + Math.sin(a[k]) * r[j] * wob]; }
    for (j = 0; j < rings; j++) for (i = 0; i < rays; i++) {
      var p = j ? [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)] : [pt(i, 0), pt(i, 1), pt(i + 1, 1)], mid = a[i] + .3, far = (j + 1) * (small ? 5 : 9), s = el('div', 'b-shard');
      s.style.clipPath = 'polygon(' + p.map(function (q) { return q[0].toFixed(1) + 'px ' + q[1].toFixed(1) + 'px'; }).join() + ')';
      s.style.transformOrigin = p[1][0].toFixed() + 'px ' + p[1][1].toFixed() + 'px';
      s.dataset.to = 'translate(' + (Math.cos(mid) * far + R(-14, 14)).toFixed(1) + 'px,' + (Math.sin(mid) * far + R(-10, 22)).toFixed(1) + 'px) rotate(' + R(-3.2, 3.2).toFixed(2) + 'deg)';
      s.style.filter = 'brightness(' + R(.65, 1.25).toFixed(2) + ')';
      s.append(snap.cloneNode(true)); stage.append(s);
    }
  }

  /* 噴在眼前的血：一次噴上去，之後只剩幾道慢慢往下流 */
  function blood(cv, W, H, still) {
    cv.width = W; cv.height = H; var g = cv.getContext('2d'), S = Math.min(W, H), drips = [], i, k;
    function blob(x, y, r) {
      var n = 90, sd = R(0, 6), e = R(.7, 1), tilt = R(0, 3); g.beginPath();
      for (var q = 0; q <= n; q++) { var t = q / n * 6.2832, z = r * (1 + .13 * Math.sin(t * 2 + sd) + .07 * Math.sin(t * 5 + sd * 2) + .045 * Math.sin(t * 11 + sd * 3) + .03 * Math.sin(t * 23 + sd) + .025 * Math.sin(t * 37 + sd * 5)), u = Math.cos(t) * z, v = Math.sin(t) * z * e; g.lineTo(x + u * Math.cos(tilt) - v * Math.sin(tilt), y + u * Math.sin(tilt) + v * Math.cos(tilt)); }
      g.fill();
    }
    function splat(x, y, r, aim) {
      var c = g.createRadialGradient(x, y, 0, x, y, r * 1.2); c.addColorStop(0, 'rgba(58,0,2,.97)'); c.addColorStop(.7, 'rgba(112,2,5,.95)'); c.addColorStop(1, 'rgba(150,8,8,.92)'); g.fillStyle = c; blob(x, y, r);
      g.fillStyle = 'rgba(126,3,6,.93)';
      for (k = 0; k < 58; k++) { /* 往外甩出去的細長血滴 */
        var t = aim == null ? R(0, 6.2832) : aim + R(-.9, .9), d = r * (1 + Math.pow(Math.random(), 1.7) * 2.6), w = r * Math.pow(Math.random(), 2) * .085 + .8, x1 = x + Math.cos(t) * r * .7, y1 = y + Math.sin(t) * r * .7, x2 = x + Math.cos(t) * d, y2 = y + Math.sin(t) * d;
        if (Math.random() < .35) { g.beginPath(); g.moveTo(x1 - Math.sin(t) * w, y1 + Math.cos(t) * w); g.lineTo(x2, y2); g.lineTo(x1 + Math.sin(t) * w, y1 - Math.cos(t) * w); g.fill(); }
        g.beginPath(); g.ellipse(x2, y2, w * R(1, 2.6), w, t, 0, 6.2832); g.fill();
      }
      if (r > S * .05) for (k = 0; k < 3; k++) drips.push({ x: x + R(-.7, .7) * r, y: y + r * .5, w: r * R(.05, .13), left: H * R(.12, .5), v: R(18, 70) });
    }
    splat(W * .8, H * .3, S * .2, 2.6); splat(W * .97, H * .62, S * .17, 3.4); splat(W * .62, H * .12, S * .1); splat(W * .66, H * .8, S * .09);
    for (i = 0; i < 16; i++) splat(R(.5, 1) * W, R(0, .95) * H, S * R(.012, .05));
    for (i = 0; i < 380; i++) { g.fillStyle = 'rgba(' + Math.round(R(90, 150)) + ',3,6,' + R(.6, .95).toFixed(2) + ')'; g.beginPath(); g.arc(R(.45, 1) * W, R(0, 1) * H, S * (.001 + Math.pow(Math.random(), 3) * .011), 0, 6.2832); g.fill(); }
    function flow(dt) {
      var alive = false; g.fillStyle = 'rgb(108,2,5)';
      drips.forEach(function (d) { if (d.left <= 0) return; alive = true; var go = Math.min(d.left, d.v * dt); d.left -= go; d.v *= Math.pow(.9, dt); for (var q = 0; q <= go; q += 1.5) { g.beginPath(); g.arc(d.x + Math.sin((d.y + q) / 37) * d.w * .5, d.y + q, d.w * (d.left < 40 ? 1.25 : 1), 0, 6.2832); g.fill(); } d.y += go; });
      return alive;
    }
    if (still) { flow(9); return; }
    var last = 0; requestAnimationFrame(function tick(t) { if (last && t - last < 30) return requestAnimationFrame(tick); var dt = last ? Math.min(.06, (t - last) / 1000) : 0; last = t; if (flow(dt)) requestAnimationFrame(tick); });
  }

  function lock() {
    /* 重新整理和瀏覽器自己的快捷鍵照常可用，其他操作全部沒反應 */
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchmove', 'wheel', 'contextmenu', 'keydown', 'keyup', 'hashchange'].forEach(function (n) {
      addEventListener(n, function (e) {
        e.stopImmediatePropagation();
        if (n.indexOf('key') === 0 && (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key))) return;
        if (e.cancelable) e.preventDefault();
      }, { capture: true, passive: false });
    });
    addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });
  }

  function end() {
    if (ended) return; ended = true; clearInterval(clock); lock();
    if (window.Crack && Crack.off) Crack.off();
    var calm = root.classList.contains('calm'), snd = SND.hush && SND.hush(), W = root.clientWidth, H = innerHeight;
    var cover = el('div', 'blind'), stage = el('div', 'b-stage'), cracks = el('div', 'b-cracks'), bars = el('div', 'b-bars'), red = el('div', 'b-red'), cv = el('canvas', 'b-blood'), dark = el('div', 'b-dark'), line = el('p', 'b-line'), scene = el('div', 'b-scene');
    var px = W * .56, py = H * .46;
    [scene].forEach(function (n) { n.setAttribute('aria-hidden', 'true'); });
    box.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    shatter(stage, W, H, px, py);
    if (window.Crack && Crack.build) [[px, py], [W * .82, H * .22]].forEach(function (p) { Crack.build(p[0], p[1]).forEach(function (c) { cracks.append(c); }); });
    for (var i = 0; i < 9; i++) { var b = el('i'); b.style.cssText = 'top:' + R(0, 96).toFixed(1) + '%;height:' + R(.6, 6).toFixed(1) + '%'; bars.append(b); }
    scene.append(stage, cracks, bars, red, cv); line.setAttribute('role', 'alert'); cover.tabIndex = -1; cover.append(scene, dark, line);

    /* 先安靜一下，什麼都沒發生，然後才撞上來 */
    var hush = calm ? 200 : 700, T = 0;
    if (snd) { T = snd.ctx.currentTime + hush / 1000; scream(snd.ctx, snd.out, snd.bank, T); }
    setTimeout(function () {
      box.close && box.close(); box.remove();
      [].forEach.call(document.body.children, function (n) { n.inert = true; n.setAttribute('aria-hidden', 'true'); });
      root.classList.add('blinded'); document.body.append(cover); cover.focus({ preventScroll: true });
      var shards = [].slice.call(stage.children);
      function settle() { shards.forEach(function (s) { s.style.transform = s.dataset.to; }); }
      function at(ms, f) { if (calm) f(); else setTimeout(f, ms); }
      if (calm) cover.classList.add('b-calm');
      settle();
      if (!calm) shards.forEach(function (s) { /* 兩次撞擊，每次都被震開再卡住 */
        s.animate([{ transform: 'none' }, { transform: s.dataset.to + ' scale(1.12)', offset: .05 }, { transform: s.dataset.to, offset: .16 }, { transform: s.dataset.to, offset: .44 }, { transform: s.dataset.to + ' translate(' + R(-60, 60).toFixed() + 'px,' + R(-40, 40).toFixed() + 'px) scale(1.2)', offset: .47 }, { transform: s.dataset.to, offset: .6 }, { transform: s.dataset.to }], { duration: 1500, easing: 'steps(18)' });
      });
      cover.classList.add('b-hit');
      at(680, function () { cover.classList.add('b-eye'); blood(cv, W, H, calm); });
      at(1550, function () { cover.classList.add('b-after'); });
      setTimeout(function () { line.textContent = '你無法對真相視而不見。'; cover.classList.add('b-say'); }, calm ? 600 : 3900);
    }, hush);
  }
  window.Erase = { scream: scream };
})();
