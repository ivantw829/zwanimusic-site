/* 投稿分頁最底下的「我要刪除投稿」。
   刪自己的：告訴投稿人怎麼聯絡大染缸、要附什麼。
   刪別人的：再問一次，「是」要等五秒；真的按下去就進入結局，直到重新整理網頁。
   結局的閃動刻意做成局部、每秒不超過三次，避免誘發光敏性癲癇；關掉動畫的人只會看到靜止畫面，關掉音效的人不會聽到聲音。 */
(function () {
  'use strict';
  var root = document.documentElement, opener = document.getElementById('erase'), SITE = window.SITE || {}, SND = window.Sound || {};
  if (!opener) return;
  var MAIL = SITE.email || 'zw@asdtw.org', WAIT = 5, box = null, clock = 0, ended = false, leaving = false;
  function R(a, b) { return a + Math.random() * (b - a); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function play(name) { if (SND.play) SND.play(name); }

  /* ───── 視窗 ───── */
  function icon(name) { var i = el('img', 'w-icon'); i.src = 'assets/win-' + name + '.webp'; i.alt = ''; i.width = i.height = 240; return i; }
  function button(text, act, cls) { var b = el('button', 'w-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.addEventListener('click', act); return b; }
  function calm() { return root.classList.contains('calm') || !box.animate; }
  function shut() { if (box.close) box.close(); else box.remove(); }
  /* 關閉：像老螢幕關機，壓成一條亮線再收成一點 */
  function close() {
    clearInterval(clock); if (!box || leaving) return;
    if (calm()) return shut();
    leaving = true; play('close');
    try { box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards', pseudoElement: '::backdrop' }); } catch (e) {}
    box.animate([{ transform: 'none', filter: 'none' }, { transform: 'scale(1.01,.008)', filter: 'brightness(3)', offset: .6, easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: 'scale(0,.004)', filter: 'brightness(5)' }], { duration: 280, easing: 'cubic-bezier(.6,0,.9,.3)', fill: 'forwards' }).onfinish = function () { leaving = false; shut(); box.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); }); };
  }
  /* 打開：一條亮線往兩邊拉開，再彈成視窗；裡面的東西由 CSS 一樣一樣進場 */
  function unfold() {
    if (calm()) return;
    try { box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, pseudoElement: '::backdrop' }); } catch (e) {}
    box.animate([
      { transform: 'scale(0,.014)', filter: 'brightness(6)', easing: 'cubic-bezier(.2,.8,.2,1)' }, { transform: 'scale(1.03,.014)', filter: 'brightness(6)', offset: .3, easing: 'cubic-bezier(.3,0,.2,1)' },
      { transform: 'scale(.985,1.045)', filter: 'brightness(1.25)', offset: .62, easing: 'ease-in-out' }, { transform: 'scale(1.005,.988)', filter: 'none', offset: .82, easing: 'ease-in-out' }, { transform: 'none', filter: 'none' }], { duration: 560 });
  }
  /* 換內容：高度順順地變過去，外框左右錯位一下，像膠片跳格 */
  function morph(from) {
    if (calm() || !from) return; var to = box.getBoundingClientRect().height;
    box.animate([{ height: from + 'px', overflow: 'hidden' }, { height: to + 'px', overflow: 'hidden' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.25,1)' });
    box.animate([{ transform: 'translateX(-14px) skewX(-1.6deg)' }, { transform: 'translateX(9px) skewX(.9deg)' }, { transform: 'translateX(-4px)' }, { transform: 'none' }], { duration: 240, easing: 'steps(2)' });
  }

  /* 換成另一個視窗：圖示、標題、內文、按鈕 */
  function pane(sign, title, body, buttons, cls) {
    clearInterval(clock); var tall = box.open && box.firstChild ? box.getBoundingClientRect().height : 0;
    var bar = el('div', 'w-bar'), name = el('span', '', '大染缸.exe'), x = el('button', 'w-x'), row = el('div', 'w-row'), text = el('div', 'w-text'), h = el('h2'), foot = el('div', 'w-foot');
    x.type = 'button'; x.setAttribute('aria-label', '關閉視窗'); x.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 2 8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.6"/></svg>'; x.addEventListener('click', close);
    bar.append(name, x); h.id = 'erase-title'; h.tabIndex = -1; /* ｜ 是標題放不下時可以換行的地方 */ title.split('｜').forEach(function (t, i) { if (i) h.append(el('wbr')); h.append(t); }); text.append(h); body.forEach(function (n) { text.append(n); });
    row.append(icon(sign), text); buttons.forEach(function (b) { foot.append(b); });
    box.className = 'win ' + (cls || '') + (tall ? ' w-swap' : ''); box.replaceChildren(bar, row, foot); box.scrollTop = 0;
    [].forEach.call(foot.children, function (b, i) { b.style.setProperty('--i', i); }); morph(tall);
  }

  function ask() {
    pane('error', '遇到了｜什麼困難嗎？', [], [button('我想刪除我的投稿', mine), button('我想刪除別人的投稿', others)], 'w-ask');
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
      button('寫信', function () { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('刪除我的投稿') + '&body=' + encodeURIComponent(draft); }), copy, button('關閉', close)], 'w-mail');
    play('open'); box.querySelector('h2').focus();
  }

  function others() {
    var left = WAIT, no = button('否', close), yes = button('', function () { if (!yes.disabled) end(); }, 'w-yes');
    function label() { yes.textContent = left ? '是（' + left + '）' : '是'; yes.disabled = left > 0; yes.classList.toggle('w-ready', !left); }
    prepare(); label(); pane('warn', '確定要刪除｜別人的投稿嗎？', [], [yes, no], 'w-warn');
    play('wrong'); no.focus();
    clock = setInterval(function () { left--; label(); play('tick'); if (!left) clearInterval(clock); }, 1000);
  }

  opener.addEventListener('click', function () {
    if (ended || leaving) return;
    if (!box) {
      box = el('dialog', 'win'); box.setAttribute('aria-labelledby', 'erase-title'); document.body.append(box);
      box.addEventListener('cancel', function (e) { e.preventDefault(); if (!ended) close(); });
      box.addEventListener('close', function () { clearInterval(clock); if (!ended) opener.focus(); });
    }
    if (box.showModal) box.showModal(); else { document.body.append(box); box.setAttribute('open', ''); }
    box.replaceChildren(); ask(); unfold(); play('wrong');
  });

  /* 倒數的五秒內先把結局的圖、字型和音效載好 */
  var LINE = '你無法對真相視而不見。', scare = null, gore = null;
  function prepare() {
    if (scare) return;
    ['eye', 'glitch', 'end-blood', 'end-run', 'end-dark', 'end-ember'].forEach(function (n) { new Image().src = 'assets/' + n + '.webp'; });
    /* 噴血的著色器也趁倒數編好 */
    var g = document.createElement('script'), eye = new Image(); g.src = 'js/gore.js?v=1'; eye.src = 'assets/eye.webp';
    Promise.all([new Promise(function (ok) { g.onload = g.onerror = ok; }), eye.decode()]).then(function () { gore = window.Gore ? Gore.make(eye) : null; }).catch(function () {}); document.head.append(g);
    if (document.fonts && document.fonts.load) document.fonts.load('200 1em "Noto Serif TC Variable"', LINE).catch(function () {});
    scare = new Promise(function (ok) { var s = document.createElement('script'); s.src = 'js/erase-data.js?v=2'; s.onload = s.onerror = ok; document.head.append(s); });
  }

  /* ───── 聲音 ───── */
  /* 音效檔：開頭 0.7 秒是空間被倒吸進去，接著撞擊、弦樂尖嘯和玻璃，膠片卡住，最後放映機斷電。T 是撞擊的時間 */
  var LEAD = .7, STOP = 1.55, SLAM = 860;
  function decode(ctx) {
    return scare.then(function () {
      if (!window.SCARE) return null;
      var t = atob(window.SCARE), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
      return new Promise(function (ok) { ctx.decodeAudioData(a.buffer, ok, function () { ok(null); }); });
    });
  }
  function scream(ctx, out, buffer, T, lead) {
    if (buffer) { var s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = buffer; v.gain.value = 1.15; s.connect(v); v.connect(out); s.start(T - lead, LEAD - lead); }
    /* 耳鳴：其他聲音全部消失之後才浮出來，再慢慢退到很小聲，不會停。兩個很接近的音高會緩緩起伏 */
    var ear = ctx.createGain(), E = T + STOP + .15; ear.connect(out);
    ear.gain.setValueAtTime(0, E); ear.gain.linearRampToValueAtTime(.035, E + 2.2); ear.gain.setValueAtTime(.035, E + 6); ear.gain.linearRampToValueAtTime(.012, E + 22);
    [[5920, .6], [5920.35, .5], [8110, .12]].forEach(function (k) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = k[0]; g.gain.value = k[1]; o.connect(g); g.connect(ear); o.start(E); });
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
    var cover = el('div', 'blind'), scene = el('div', 'b-scene'), stage = el('div', 'b-stage'), cracks = el('div', 'b-cracks'), line = el('p', 'b-line'), layers = {};
    ['iris', 'slip', 'red', 'blood', 'run', 'gore', 'grain', 'dark', 'ember'].forEach(function (n) { layers[n] = el('div', 'b-' + n); });
    var px = W * .67, py = H * .46; /* 撞擊點就是瞳孔的位置 */
    box.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    shatter(stage, W, H, px, py);
    /* 第一層是液晶壞掉的彩色線，這裡只要玻璃裂痕 */
    if (window.Crack && Crack.build) Crack.build(px, py).slice(1).forEach(function (c) { cracks.append(c); });
    var wide = Math.max(W * 1.9, H * (W > H ? 3.9 : 2.4));
    layers.iris.style.cssText = 'left:' + px + 'px;top:' + py + 'px;width:' + wide.toFixed() + 'px';
    for (var i = 0; i < 5; i++) { var b = el('i'); b.style.cssText = 'top:' + (i * 20 + R(0, 14)).toFixed(1) + '%;height:' + R(1.2, 6).toFixed(1) + '%;background-position:' + R(0, 100).toFixed() + '% ' + R(10, 90).toFixed() + '%'; layers.slip.append(b); }
    scene.append(stage, layers.iris, layers.slip, layers.red, layers.blood, layers.run, layers.gore, cracks, layers.grain);
    [scene, layers.dark, layers.ember].forEach(function (n) { n.setAttribute('aria-hidden', 'true'); });
    line.setAttribute('role', 'alert'); line.style.setProperty('--y', '46%'); cover.tabIndex = -1; cover.append(scene, layers.dark, layers.ember, line);

    /* 先安靜一下，什麼都沒發生，然後才撞上來。音效還沒載好就再等一下，最多一秒 */
    if (!calm) { /* 視窗和背景跟著聲音一起被吸進去 */
      box.animate([{ transform: 'none', filter: 'none' }, { transform: 'scale(.93)', filter: 'brightness(.45)' }], { duration: LEAD * 1000, easing: 'cubic-bezier(.5,0,1,.6)', fill: 'forwards' });
    }
    var hush = calm ? .2 : LEAD, late = new Promise(function (ok) { setTimeout(ok, 1000, null); });
    (snd ? Promise.race([decode(snd.ctx), late]) : Promise.resolve(null)).then(function (buffer) {
      if (snd) scream(snd.ctx, snd.out, buffer, snd.ctx.currentTime + hush + .02, hush);
      setTimeout(strike, hush * 1000 + 20);
    });

    function strike() {
      if (box.close) box.close(); box.remove();
      [].forEach.call(document.body.children, function (n) { n.inert = true; n.setAttribute('aria-hidden', 'true'); });
      root.classList.add('blinded'); document.body.append(cover); cover.focus({ preventScroll: true });
      function at(ms, name) { if (calm) cover.classList.add(name); else setTimeout(function () { cover.classList.add(name); }, ms); }
      [].forEach.call(stage.children, function (s) {
        s.style.transform = s.dataset.to;
        if (!calm) s.animate([{ transform: 'none' }, { transform: s.dataset.to + ' scale(1.12)', offset: .3 }, { transform: s.dataset.to }], { duration: 240, easing: 'steps(6)' });
      });
      if (calm) cover.classList.add('b-calm');
      else scene.animate([0, 1, .7, -.6, .4, -.2, 0, 0, 1.2, -.9, .6, -.3, 0].map(function (k) { return { transform: 'translate(' + (k * R(12, 26)).toFixed(1) + 'px,' + (k * R(-34, 34)).toFixed(1) + 'px) scale(' + (1 + Math.abs(k) * .035).toFixed(3) + ')' }; }), { duration: 1300, easing: 'steps(2)' });
      at(0, 'b-hit'); at(130, 'b-see');
      /* 血從瞳孔噴出來（慢動作），砸到玻璃的那一刻聲音斷電、左眼燒黑 */
      function spray() {
        if (gore) { layers.gore.append(gore.canvas); cover.classList.add('b-gl'); gore.start({ W: W, H: H, x: px, y: py, ew: wide * 1.16, still: calm ? 5 : 0, lost: function () { cover.classList.remove('b-gl'); } }); }
        cover.classList.add('b-eye');
      }
      if (calm) spray(); else setTimeout(spray, 680);
      at(680 + SLAM, 'b-burn'); at(680 + SLAM + 500, 'b-after');
      setTimeout(say, calm ? 600 : 4100);
    }
    /* 一個字一個字顯影；報讀軟體讀的是完整的一句 */
    function say() {
      var full = el('span', 'b-read', LINE), show = el('span', 'b-type'); show.setAttribute('aria-hidden', 'true');
      LINE.split('').forEach(function (c, i) { var s = el('span', '', c); s.style.setProperty('--i', i); show.append(s); });
      line.append(full, show); requestAnimationFrame(function () { cover.classList.add('b-say'); });
    }
  }
})();
