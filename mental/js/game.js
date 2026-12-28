/* 遊戲：從 data/quiz.js 抽題，每種星級 2 題、共 10 題，由易到難。
   不計分，也不儲存或上傳任何作答紀錄，重新整理就什麼都不留。 */
(function () {
  'use strict';
  var Q = window.QUIZ, box = document.getElementById('quiz'), view = document.getElementById('view-game'), round = [], at = 0, lastRound = [], log = [];
  var SND = window.Sound || { play: function () {} };
  var calm = document.documentElement.classList.contains('calm');
  document.addEventListener('dye-motion', function () { calm = document.documentElement.classList.contains('calm'); });
  if (!Q || !box) return;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function button(text, fn) { var b = el('button', 'q-btn', text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function top() { scrollTo(0, 0); }

  function intro() {
    var h = el('h1'); h.append(el('span', '', '你對精神疾病'), el('span', '', '知多少？'));
    box.replaceChildren(h, el('p', 'q-slogan', '增加你的腦容量'), el('p', 'q-intro', '一局十題，越後面越機掰。沒有總分，也不會記錄你有多丟臉，答錯頂多被我們罵。'), button('來啊，誰怕誰', start));
  }

  function start() {
    round = [];
    for (var s = 1; s <= 5; s++) {
      /* 題目夠的話，避開上一局剛出過的 */
      var all = shuffled(Q.items.filter(function (q) { return q.s === s; })), fresh = all.filter(function (q) { return lastRound.indexOf(q) < 0; });
      round = round.concat((fresh.length >= 2 ? fresh : all).slice(0, 2));
    }
    lastRound = round; at = 0; log = []; view.classList.remove('done'); SND.play('open'); ask();
  }

  function stars(n) {
    var w = el('div', 'stars'), ns = 'http://www.w3.org/2000/svg'; w.setAttribute('role', 'img'); w.setAttribute('aria-label', '難度 ' + n + ' 顆星');
    for (var i = 0; i < 5; i++) {
      var v = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
      v.setAttribute('viewBox', '0 0 24 24'); if (i < n) v.setAttribute('class', 'lit'); v.style.setProperty('--i', i);
      p.setAttribute('d', 'M12 2.2 14.9 8.7 21.9 9.3 16.6 14 18.2 21 12 17.3 5.8 21 7.4 14 2.1 9.3 9.1 8.7Z'); v.append(p); w.append(v);
    }
    return w;
  }

  function ask() {
    var q = round[at], head = el('div', 'q-top'), h = el('h1', 'q-text', q.q), list = el('div', 'opts'), done = false;
    var level = el('div', 'level'); level.append(el('b', '', '難度'), stars(q.s));
    head.append(level, el('span', '', '第 ' + (at + 1) + ' 題，共 ' + round.length + ' 題')); h.tabIndex = -1;
    shuffled(q.a).forEach(function (text, i) {
      var b = el('button', 'opt glass k' + (i + 1)); b.type = 'button'; b.append(el('span', '', text)); b.value = text;
      b.addEventListener('pointerenter', function (e) { if (!done && e.pointerType === 'mouse') SND.play('tick'); });
      b.addEventListener('click', function () { if (done) return; done = true; judge(q, b, list); });
      list.append(b);
    });
    var again = el('button', 'q-again', '重新開始'); again.type = 'button';
    again.addEventListener('click', function () { var s = document.querySelector('.slam'); if (s) s.remove(); start(); });
    box.replaceChildren(head, h, list, again); top(); h.focus({ preventScroll: true });
  }

  function judge(q, picked, list) {
    var ok = picked.value === q.a[0], words = ok ? Q.right : Q.wrong, word = words[Math.floor(Math.random() * words.length)];
    [].forEach.call(list.children, function (b) {
      b.setAttribute('aria-disabled', 'true');
      if (b.value === q.a[0]) { b.classList.add('good'); b.append(el('em', '', '正確答案')); }
      else if (b === picked) { b.classList.add('bad'); b.append(el('em', '', '你選的')); }
      else b.classList.add('rest');
    });
    log.push({ q: q, ok: ok, picked: picked.value, opts: [].map.call(list.children, function (b) { return b.value; }) });
    SND.play(ok ? 'right' : 'wrong');

    var slam = el('div', 'slam' + (ok ? ' ok' : '')); slam.setAttribute('aria-hidden', 'true'); slam.append(el('b', '', word)); slam.style.setProperty('--n', word.length); if (word.length < 3) slam.style.setProperty('--cap', '21.1765em'); document.body.append(slam);
    setTimeout(function () { slam.remove(); }, 1300);

    var v = el('div', 'verdict' + (ok ? ' ok' : '')), src = el('small', '', '出處：'), a = el('a', '', q.src), last = at === round.length - 1;
    v.setAttribute('role', 'status');
    a.href = q.url; a.target = '_blank'; a.rel = 'noopener'; src.append(a);
    v.append(el('h2', '', word), el('p', '', (ok ? '答對了。' : '答錯了。') + q.why), src);
    v.append(button(last ? '看結尾' : '下一題', function () { slam.remove(); at++; if (last) end(); else { SND.play('close'); ask(); } }));
    list.after(v);
    setTimeout(function () { if (v.isConnected && v.getBoundingClientRect().bottom > innerHeight) v.scrollIntoView({ block: 'end', behavior: calm ? 'auto' : 'smooth' }); }, calm ? 0 : 1000);
  }

  /* 結算：依作答順序列出每一題，可以只看答錯或答對的。只留在畫面上，不算分數 */
  function review(r, i) {
    var li = el('li', 'r-item ' + (r.ok ? 'hit' : 'miss')), top = el('div', 'r-top'), ul = el('ul', 'r-opts'), src = el('small', '', '出處：'), a = el('a', '', r.q.src), level = el('div', 'level');
    li.id = 'r' + (i + 1); li.tabIndex = -1;
    level.append(el('span', '', '難度'), stars(r.q.s));
    top.append(el('b', '', '第 ' + (i + 1) + ' 題'), level, el('em', '', r.ok ? '✓ 答對' : '✗ 答錯'));
    r.opts.forEach(function (text, k) {
      var right = text === r.q.a[0], mine = text === r.picked, o = el('li', right ? 'yes' : mine ? 'no' : '');
      o.append(el('i', '', 'ABC'.charAt(k)), el('span', '', text));
      if (right || mine) o.append(el('em', '', right ? (mine ? '你答對了' : '正確答案') : '你的答案'));
      ul.append(o);
    });
    a.href = r.q.url; a.target = '_blank'; a.rel = 'noopener'; src.append(a);
    li.append(top, el('h2', '', r.q.q), ul, el('p', 'r-why', r.q.why), src);
    return li;
  }

  function end() {
    var h = el('h1', '', '測驗結果'), sheet = el('div', 'sheet'), map = el('div', 'r-map'), tabs = el('div', 'r-tabs'), items = el('ol', 'r-list'), foot = el('div', 'r-foot');
    var filters = [['', '全部'], ['miss', '答錯的'], ['hit', '答對的']].filter(function (f) { return !f[0] || log.some(function (r) { return r.ok === (f[0] === 'hit'); }); });
    function filter(name) {
      items.dataset.only = name;
      [].forEach.call(tabs.children, function (b) { b.setAttribute('aria-pressed', b.value === name); });
    }
    log.forEach(function (r, i) {
      var b = el('button', r.ok ? 'hit' : 'miss'); b.type = 'button'; b.append(el('b', '', i + 1), el('span', '', r.ok ? '✓' : '✗'));
      b.setAttribute('aria-label', '第 ' + (i + 1) + ' 題，' + (r.ok ? '答對' : '答錯') + '，前往檢視');
      b.addEventListener('click', function () { filter(''); var n = items.children[i]; n.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); n.focus({ preventScroll: true }); });
      map.append(b); items.append(review(r, i));
    });
    filters.forEach(function (f) { var b = el('button', '', f[1]); b.type = 'button'; b.value = f[0]; b.addEventListener('click', function () { filter(f[0]); }); tabs.append(b); });
    filter('');
    foot.append(button('再來一局', start));
    sheet.append(h, el('p', 'r-lead', '本測驗不計總分，作答內容不會儲存。點題號可以直接跳到該題。'), map, tabs, items, foot);
    SND.play('shuffle');
    view.classList.add('done'); box.replaceChildren(sheet); top();
    h.tabIndex = -1; h.focus({ preventScroll: true });
  }
  intro();
})();
