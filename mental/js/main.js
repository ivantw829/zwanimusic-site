(function () {
  'use strict';
  var root = document.documentElement, $ = function (s, p) { return (p || document).querySelector(s); };
  var SITE = window.SITE, LIB = window.STORIES || [];
  var SND = window.Sound || { play: function () {}, intro: function () {} };
  var calm = document.documentElement.classList.contains('calm');
  document.addEventListener('dye-motion', function () { calm = document.documentElement.classList.contains('calm'); });

  /* ── 動畫開關：外觀和設定都跟官網一致，關掉後裝飾動態全部停下 ── */
  (function () {
    var b = $('#motion');
    function paint() { $('span', b).textContent = '動畫：' + (calm ? '關' : '開'); b.dataset.on = !calm; }
    function set(off) { root.classList.toggle('calm', off); document.dispatchEvent(new Event('dye-motion')); paint(); }
    b.addEventListener('click', function () {
      set(!calm);
      try { localStorage.setItem('dye-motion', calm ? 'off' : 'on'); } catch (e) {}
      if (!calm) SND.play('intro');
    });
    /* 在官網或另一個分頁改了開關，回到這一頁時跟著變 */
    function sync() { var v = null; try { v = localStorage.getItem('dye-motion'); } catch (e) {} if (v && (v === 'off') !== calm) set(v === 'off'); }
    addEventListener('storage', sync); addEventListener('pageshow', function (e) { if (e.persisted) sync(); });
    paint();
  })();

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function oneLine(s) { return s.body.replace(/\s+/g, ' ').slice(0, 90); }

  /* ── 加載畫面：字卡出現後停留 holdMs，再淡出 ── */
  (function () {
    var box = $('#loader'), p = $('#loader-text');
    var cards = SITE.loader.cards, last = -1, n;
    try { last = +(localStorage.getItem('card') || -1); } catch (e) {}
    do { n = Math.floor(Math.random() * cards.length); } while (cards.length > 1 && n === last);
    try { localStorage.setItem('card', n); } catch (e) {}
    (cards[n].text.match(/[^，]+，?/g) || []).forEach(function (part) { p.append(el('span', '', part)); }); $('#loader-source').textContent = cards[n].source || '';
    var done = false;
    function leave() {
      if (done) return; done = true;
      root.classList.remove('loading'); box.classList.add('out');
      settle();
      setTimeout(function () { box.remove(); }, 900);
      startSlots(); SND.intro();
    }
    var font = document.fonts ? document.fonts.load('900 40px "Display Ming"', cards[n].text) : Promise.resolve();
    Promise.race([font.catch(function () {}), new Promise(function (r) { setTimeout(r, 900); })]).then(function () {
      box.classList.add('on');
      setTimeout(leave, SITE.loader.holdMs);
    });
  })();

  /* 加載畫面離開、圖片也載完後，背景裝飾才開始動；有圖一直載不完，最多等 4 秒 */
  function settle() {
    var go = function () { root.classList.add('settled'); };
    if (document.readyState === 'complete') setTimeout(go, 300); else { addEventListener('load', go); setTimeout(go, 4000); }
  }
  if ('IntersectionObserver' in window) (function () {
    var off = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('away', !e.isIntersecting); }); }, { rootMargin: '500px' });
    document.querySelectorAll('.art img,.ghost,.tank-crystal,.spin,.eye .slip').forEach(function (n) { off.observe(n); });
  })();

  /* ── 分頁：切換時保留各自的捲動位置 ── */
  var views = { home: $('#view-home'), about: $('#view-about'), stories: $('#view-stories'), game: $('#view-game') };
  var names = { home: '大染缸 精神疾病三部曲', about: '簡介｜大染缸', stories: '投稿｜大染缸', game: '遊戲｜大染缸' };
  var tabs = document.querySelectorAll('[data-tab]'), current = null, scrolls = {};
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('scroll', function () { if (current) scrolls[current] = scrollY; }, { passive: true });

  function show(name) {
    if (!views[name]) name = 'home';
    if (name === current) return;
    var first = current === null, keep = scrolls[name] || 0;
    current = null;
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
    tabs.forEach(function (a) { if (a.dataset.tab === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = names[name];
    scrollTo(0, keep);
    scrolls[name] = keep; current = name;
    if (!first) views[name].focus({ preventScroll: true });
    depth.measure();
  }

  /* 換頁過場：膠卷條從一側撕進來，遮滿時換頁，再往另一側離開，全長約 0.7 秒 */
  var cut = $('#cut'), cutting = false, label = el('b'), burn = el('u');
  function wanted() { var n = location.hash.slice(1) || 'home'; return views[n] ? n : 'home'; }
  function route() {
    var name = wanted();
    if (cutting || name === current) return;
    if (current === null || calm || root.classList.contains('loading') || !cut.animate) { show(name); return; }
    cutting = true;
    var keys = Object.keys(views), dir = keys.indexOf(name) > keys.indexOf(current) ? 1 : -1;
    var strips = [], y = 0, hot = Math.floor(rand(1, 6)), pale = (hot + 3) % 7;
    cut.replaceChildren();
    for (var i = 0; i < 7; i++) {
      var h = i === 6 ? 100 - y : i === pale ? 5 : rand(11, 19), s = el('i', i === hot ? 'hot' : i === pale ? 'pale' : ''), l = [], r = [];
      for (var p = 0; p <= 6; p++) { l.push(rand(0, 4).toFixed(1) + '% ' + (100 - p * 100 / 6).toFixed(1) + '%'); r.push((100 - rand(0, 4)).toFixed(1) + '% ' + (p * 100 / 6).toFixed(1) + '%'); }
      s.style.cssText = 'top:calc(' + y.toFixed(1) + '% - 1px);height:calc(' + h.toFixed(1) + '% + 2px);clip-path:polygon(' + r.concat(l).join() + ')';
      y += h; strips.push(s); cut.append(s);
    }
    label.textContent = $('[data-tab=' + name + ']').textContent; cut.append(burn, label); cut.classList.add('go');
    SND.play('cut');
    strips.forEach(function (s) { s.animate([{ transform: 'translateX(' + 110 * dir + '%)' }, { transform: 'none' }], { duration: 210, delay: rand(0, 60), easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' }); });
    burn.animate([{ opacity: 0, transform: 'translateX(' + 60 * dir + '%)' }, { opacity: .95, offset: .45 }, { opacity: 0, transform: 'translateX(' + -60 * dir + '%)' }], { duration: 520, delay: 120, easing: 'linear', fill: 'both' });
    label.animate([{ opacity: 0, transform: 'translateX(' + 26 * dir + 'px)' }, { opacity: 1, transform: 'translateX(-9px)', offset: .2 }, { opacity: 1, transform: 'translateX(5px)', offset: .45 }, { opacity: 1, transform: 'none', offset: .75 }, { opacity: 0, transform: 'translateX(' + -30 * dir + 'px)' }], { duration: 270, delay: 200, easing: 'steps(6)', fill: 'both' });
    setTimeout(function () {
      show(wanted());
      strips.forEach(function (s) { s.animate([{ transform: 'none' }, { transform: 'translateX(' + -110 * dir + '%)' }], { duration: 260, delay: 90 + rand(0, 80), easing: 'cubic-bezier(.6,0,.6,1)', fill: 'both' }); });
      setTimeout(function () { cut.classList.remove('go'); cut.replaceChildren(); cutting = false; route(); }, 440);
    }, 285);
  }
  addEventListener('hashchange', route);
  /* 跳到主要內容：只移動焦點，不改網址，免得被當成換分頁 */
  $('.skip').addEventListener('click', function (e) { e.preventDefault(); views[current || 'home'].focus(); });
  tabs.forEach(function (a) {
    a.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') SND.play('tick'); });
    a.addEventListener('click', function () { if (a.dataset.tab === current) scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); });
  });

  /* ── 主頁：進度圈，影片完成後換成封面 ── */
  (function () {
    var g = $('.spin'), ns = 'http://www.w3.org/2000/svg';
    for (var i = 0; i < 6; i++) { var u = document.createElementNS(ns, 'use'); u.setAttribute('href', '#seg'); u.setAttribute('transform', 'rotate(' + i * 60 + ' 100 100)'); g.append(u); }
    var v = SITE.video;
    if (!v.ready) return;
    var hero = $('#hero'), a = el('a'), img = el('img'), sub = $('#hero-sub'), b = el('a', '', v.title);
    a.href = b.href = v.url; a.target = b.target = '_blank'; a.rel = b.rel = 'noopener';
    img.src = v.cover; img.alt = '在 YouTube 觀看：' + v.title;
    a.append(img); $('.screen').replaceChildren(a); hero.classList.add('ready'); sub.replaceChildren(b);
    var t = $('#tri-3'); t.href = v.url; t.target = '_blank'; t.rel = 'noopener';
    $('.meta', t).replaceChildren(el('em', '', '在 YouTube 觀看')); $('.date', t).remove();
  })();

  /* ── 景深：data-z 是捲動時和內容錯開的比例，正的在遠處（跟得慢），負的在眼前（跑得快）；data-depth 是跟著滑鼠偏移的像素 ── */
  var depth = (function () {
    var items = [], y = 0, tx = 0, ty = 0, mx = 0, my = 0, raf = 0;
    document.querySelectorAll('[data-z]').forEach(function (n) { items.push({ n: n, z: +n.dataset.z, d: +n.dataset.depth || 0, v: n.closest('.view').id.slice(5), base: 0, max: 170 }); });
    function draw() {
      var small = innerWidth < 761 ? .7 : 1;
      items.forEach(function (o) { if (o.v === current) o.n.style.translate = (mx * o.d).toFixed(1) + 'px ' + (my * o.d + Math.max(-o.max, Math.min(o.max, (y - o.base) * o.z * small))).toFixed(1) + 'px'; });
    }
    function step() {
      y += (scrollY - y) * .16; mx += (tx - mx) * .06; my += (ty - my) * .06;
      var rest = Math.abs(scrollY - y) < .3 && Math.abs(tx - mx) + Math.abs(ty - my) < .003;
      if (rest) y = scrollY;
      draw(); raf = rest ? 0 : requestAnimationFrame(step);
    }
    function wake() { if (!calm && !raf && current !== 'stories') raf = requestAnimationFrame(step); }
    function measure() {
      if (calm) return;
      var vh = innerHeight;
      /* 每個元素捲到畫面中央時，剛好回到設計的位置 */
      items.forEach(function (o) {
        if (o.v !== current) return;
        o.n.style.translate = 'none'; var r = o.n.getBoundingClientRect();
        o.base = Math.max(0, r.top + scrollY + r.height / 2 - vh / 2);
        /* 橫幅裡的圖只能在多出來的高度內移動，邊緣才不會露出來 */
        var strip = o.n.closest('.eye'); if (strip) o.max = Math.max(0, (strip.firstElementChild.offsetHeight - strip.clientHeight) / 2 - 2);
      });
      y = scrollY; draw();
    }
    addEventListener('scroll', wake, { passive: true }); addEventListener('resize', measure); addEventListener('load', measure);
    /* 延後載入的圖片載好之後高度才確定，要重算 */
    var again = 0; items.forEach(function (o) { if (!o.n.complete) o.n.addEventListener('load', function () { clearTimeout(again); again = setTimeout(measure, 120); }); });
    if (matchMedia('(pointer:fine)').matches) addEventListener('pointermove', function (e) { if (current !== 'home') return; tx = .5 - e.clientX / innerWidth; ty = .5 - e.clientY / innerHeight; wake(); });
    document.addEventListener('dye-motion', function () {
      cancelAnimationFrame(raf); raf = 0; tx = ty = mx = my = 0;
      if (calm) items.forEach(function (o) { o.n.style.translate = 'none'; }); else measure();
    });
    return { measure: measure };
  })();

  /* ── 主頁：三則投稿，每 5 秒往上推一格 ── */
  var slots = $('#slots'), shown = [], kind = 0;
  function slot(s, i) {
    var n = el('div', 'slot glass k' + (kind++ % 3 + 1)); n.style.setProperty('--i', i);
    n.append(el('span', 't', s.title), el('span', 'line', oneLine(s))); n.story = s; return n;
  }
  function pick() {
    var ids = shown.map(function (n) { return n.story.id; }), rest = LIB.filter(function (s) { return ids.indexOf(s.id) < 0; });
    if (!rest.length) rest = LIB; return rest[Math.floor(Math.random() * rest.length)];
  }
  shuffled(LIB).slice(0, 3).forEach(function (s, i) { var n = slot(s, i); shown.push(n); slots.append(n); });
  function advance() {
    if (calm || document.hidden || current !== 'home' || shown.length < 3) return;
    var next = slot(pick(), 2); next.classList.add('new'); slots.append(next);
    var top = shown.shift(); shown.push(next);
    next.getBoundingClientRect();
    top.classList.add('gone'); next.classList.remove('new');
    shown.forEach(function (n, i) { n.style.setProperty('--i', i); });
    setTimeout(function () { top.remove(); }, 1000);
  }
  function startSlots() { setInterval(advance, SITE.rotateMs); }

  /* ── 投稿：打開網站洗牌一次，之後只有按「刷新泡泡」才會重洗 ── */
  var pool = $('#pool'), order = shuffled(LIB), nodes = {}, cols = 0;
  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { e.target.classList.toggle('live', e.isIntersecting); });
  }, { rootMargin: '80px' }) : null;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function fill(box, s) {
    var n = 0;
    s.body.split(/\n+/).forEach(function (line) {
      if (!line.trim()) return;
      var p = el('p');
      (line.match(/[^。！？!?…]+[。！？!?…]*[」』）)]*|[。！？!?…]+/g) || [line]).forEach(function (part) { var c = el('span', '', part); c.style.setProperty('--n', n++); p.append(c); });
      box.append(p);
    });
    /* 長文不拖時間，整篇最多兩秒左右浮完 */
    box.style.setProperty('--step', Math.min(.16, 2 / Math.max(1, n)) + 's');
  }
  function bubble(s) {
    var bob = el('div', 'bob'), b = el('article', 'bub glass k' + (1 + Math.floor(Math.random() * 3))), h = el('button', 'head'), line = el('span', 'line', oneLine(s)), fold = el('div', 'fold'), clip = el('div'), body = el('div', 'body');
    var w = rand(84, 100);
    bob.style.cssText = '--w:' + w.toFixed(1) + '%;--ml:' + rand(0, 100 - w).toFixed(1) + '%;--dur:' + rand(6, 11).toFixed(1) + 's;--del:-' + rand(0, 10).toFixed(1) + 's';
    h.type = 'button'; h.setAttribute('aria-expanded', 'false');
    body.id = 'body-' + s.id; h.setAttribute('aria-controls', body.id);
    /* 投稿類型一定排第一個，也只有它是實心標籤 */
    var who = { self: '病友自述', other: '旁人見聞' }[s.kind];
    if (who) h.append(el('span', 'tag who ' + s.kind, who));
    if (s.demo) h.append(el('span', 'tag demo', '示範'));
    if (s.cut) h.append(el('span', 'tag demo', '經刪減處理'));
    (s.notes || []).forEach(function (t) { h.append(el('span', 'tag', t)); });
    h.append(el('span', 't', s.title), line); bob.line = line;
    clip.append(body); fold.append(clip); b.append(h, fold); bob.append(b);
    b.addEventListener('click', function () {
      var sel = getSelection();
      if (!sel.isCollapsed && b.contains(sel.anchorNode)) return;
      toggle();
    });
    function toggle() {
      if (!body.firstChild) fill(body, s);
      var open = bob.classList.toggle('open');
      clearTimeout(body.wait); body.classList.remove('read');
      if (open) body.wait = setTimeout(function () { body.classList.add('read'); }, 180 + body.querySelectorAll('span').length * parseFloat(body.style.getPropertyValue('--step')) * 1000 + 700);
      h.setAttribute('aria-expanded', open); SND.play(open ? 'open' : 'close');
      if (!open && b.getBoundingClientRect().top < 70) scrollTo({ top: scrollY + b.getBoundingClientRect().top - 130, behavior: calm ? 'auto' : 'smooth' });
    }
    if (seen) seen.observe(bob); else bob.classList.add('live');
    return bob;
  }
  /* 搜尋：只在這台裝置上比對，不記錄也不送出。空格隔開的詞要全部符合 */
  var find = $('#find'), q = $('#q'), qClear = $('#q-clear'), qCount = $('#q-count'), terms = [];
  function plain(t) { return t.toLowerCase().replace(/臺/g, '台').replace(/[\uff01-\uff5e]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 65248); }); }
  LIB.forEach(function (s) { s.hay = plain([s.title, s.body, { self: '病友自述', other: '旁人見聞' }[s.kind] || '', s.cut ? '經刪減處理' : ''].concat(s.notes || []).join('\n')); });
  function hit(s) { return terms.every(function (t) { return s.hay.indexOf(t) >= 0; }); }
  /* 搜到內文時，泡泡上的那行字改成符合的那一段 */
  function preview(s, line) {
    var body = s.body.replace(/\s+/g, ' '), low = plain(body), at = -1, len = 0;
    terms.forEach(function (t) { var i = low.indexOf(t); if (at < 0 && i >= 0) { at = i; len = t.length; } });
    if (at < 0) { line.textContent = oneLine(s); return; }
    var from = Math.max(0, at - 5);
    line.replaceChildren((from ? '…' : '') + body.slice(from, at), el('mark', '', body.slice(at, at + len)), body.slice(at + len, at + 80));
  }
  function search() {
    terms = plain(q.value).split(/\s+/).filter(Boolean); qClear.hidden = !q.value; lay();
    var n = order.filter(hit).length;
    qCount.textContent = !terms.length ? '' : n ? '找到 ' + n + ' 篇' : '沒有符合的投稿，換個詞試試。';
  }
  q.addEventListener('input', function (e) { if (!e.isComposing) search(); });
  q.addEventListener('compositionend', search);
  q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !e.isComposing && q.value) { e.preventDefault(); q.value = ''; search(); } });
  qClear.addEventListener('click', function () { q.value = ''; search(); q.focus(); });
  find.addEventListener('submit', function (e) { e.preventDefault(); q.blur(); });
  function lay() {
    var lanes = []; pool.replaceChildren();
    for (var i = 0; i < cols; i++) { var l = el('div', 'lane'); lanes.push(l); pool.append(l); }
    pool.style.gridTemplateColumns = 'repeat(' + cols + ',minmax(0,1fr))';
    order.filter(hit).forEach(function (s, i) { var n = nodes[s.id] || (nodes[s.id] = bubble(s)); preview(s, n.line); lanes[i % cols].append(n); });
  }
  function fit() { var c = innerWidth >= 1100 ? 3 : innerWidth >= 700 ? 2 : 1; if (c !== cols) { cols = c; lay(); } }
  addEventListener('resize', fit); fit();

  var btn = $('#shuffle'), busy = false;
  btn.addEventListener('click', function () {
    if (busy) return; busy = true;
    SND.play('shuffle'); btn.classList.add('go'); pool.classList.add('pop');
    setTimeout(function () {
      order = shuffled(LIB); nodes = {}; if (seen) seen.disconnect(); lay();
      scrollTo(0, 0); pool.getBoundingClientRect(); pool.classList.remove('pop');
      setTimeout(function () { btn.classList.remove('go'); busy = false; }, 450);
    }, calm ? 0 : 320);
  });

  $('#to-top').addEventListener('click', function () {
    SND.play('close'); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); $('#view-stories').focus({ preventScroll: true });
  });

  /* ── 投稿頁背景：遠、中、近三層，隨捲動用不同速度錯開，超出畫面就從另一端接回來 ── */
  (function () {
    var f = $('#float'), list = [], y = 0, last = 0, on = false;
    function add(src, w, x, z, up, blur, op, rot, gap) {
      var im = el('img'); im.src = 'assets/' + src; im.alt = '';
      im.style.cssText = 'width:' + w + 'px;left:' + x + ';opacity:' + op + (blur ? ';filter:blur(' + blur + 'px)' : '');
      f.append(im); list.push({ n: im, w: w, z: z, up: up, rot: rot, gap: gap || 0, y: rand(0, 1), s: rand(0, 6) });
    }
    function fill() {
      var m = innerWidth < 761 ? .62 : 1, i;
      add('peony.webp', 680 * m, '-14%', .16, 0, 0, .42, 20, 900); add('column.webp', 300 * m, '64%', .1, 0, 0, .16, 0, 700);
      add('ribbon1.webp', 860 * m, '62%', .34, 0, 0, .5, 200, 1200); add('ribbon2.webp', 720 * m, '-20%', .5, 0, 0, .42, 12, 1700); add('thorn.webp', 620 * m, '66%', .72, 0, 0, .5, 100, 1500);
      list[0].y = .3; list[1].y = .05; list[2].y = .02; list[3].y = .5; list[4].y = .55;
      for (i = 0; i < 6; i++) add('bubble.webp', rand(18, 44), rand(2, 96) + '%', .22, rand(5, 11), .5, .55, 0);
      for (i = 0; i < 4; i++) add(i % 2 ? 'orb2.webp' : 'bubble.webp', rand(70, 120) * m, rand(-2, 94) + '%', .55, rand(10, 18), 0, .75, 0);
      add('orb2.webp', 250 * m, '-7%', 1.35, 22, 5, .7, 0, 500); add('bubble.webp', 300 * m, '88%', 1.55, 26, 6, .65, 0, 900);
    }
    function tick(t) {
      if (calm) { on = false; last = 0; return; }
      requestAnimationFrame(tick);
      if (current !== 'stories' || document.hidden) { last = 0; return; }
      var dt = last ? Math.min(.05, (t - last) / 1000) : 0; last = t; if (!dt) y = scrollY;
      y += (scrollY - y) * .16;
      list.forEach(function (o) {
        var span = innerHeight + o.w * 1.6 + o.gap; if (o.p == null) o.p = o.y * span;
        o.p -= o.up * dt; var at = o.p - y * o.z; at = ((at % span) + span) % span - o.w * 1.3;
        o.n.style.transform = 'translate3d(' + (o.up ? Math.sin(t / 2600 + o.s) * 14 : 0).toFixed(1) + 'px,' + at.toFixed(1) + 'px,0) rotate(' + o.rot + 'deg)';
      });
    }
    function run() { if (calm || on) return; if (!list.length) fill(); on = true; requestAnimationFrame(tick); }
    document.addEventListener('dye-motion', run); run();
  })();

  /* 先把圖解碼好，第一次換頁才不會卡 */
  addEventListener('load', function () {
    ['plate1', 'plate2', 'plate3', 'bubble', 'orb2', 'splat1', 'peony', 'ribbon1', 'ribbon2', 'thorn', 'column', 'eye'].forEach(function (n) { var i = new Image(); i.src = 'assets/' + n + '.webp'; if (i.decode) i.decode().catch(function () {}); });
  });

  /* 簡介頁眼角的水滴：不急著用，等網頁載完再拿 */
  addEventListener('load', function () {
    ['js/water-data.js', 'js/water.js?v=1'].forEach(function (src) { var n = document.createElement('script'); n.src = src; n.async = false; document.body.append(n); });
  });

  if (SITE.home) document.querySelectorAll('[data-home]').forEach(function (a) { a.href = SITE.home; });
  var m = $('#mail'); m.href = 'mailto:' + SITE.email; m.textContent = SITE.email;
  route();
})();
