// 影片播放清單：每隔幾秒往前一格，到底再回開頭。可以滑動、拖曳、用按鈕或鍵盤操作。
// 滑鼠或鍵盤焦點停在上面、按了暫停、關掉動畫、不在畫面裡時，都不會自己動。
(function () {
  'use strict';
  var EVERY = 3600; // 每幾毫秒往前一格
  var ICON = { prev: 'M10.5 2.500 5 8l5.500 5.500', next: 'M5.500 2.500 11 8l-5.500 5.500', pause: 'M5 3v10M11 3v10', play: 'M5 3l7 5-7 5z' };
  function icon(name) { return '<svg aria-hidden="true" focusable="false" viewBox="0 0 16 16"><path d="' + ICON[name] + '"/></svg>'; }
  var order = 0;

  Dye.page('.reel', function (reel) {
    var track = reel.querySelector('.reel-track'), name = reel.querySelector('h2').textContent;
    var hover = false, inside = false, drag = null, seen = false, timer = 0, bar = reel.querySelector('.reel-controls');

    function step() { var c = track.children; return c.length > 1 ? c[1].offsetLeft - c[0].offsetLeft : track.clientWidth; }
    function end() { return track.scrollWidth - track.clientWidth; }
    function to(x) { track.scrollTo({ left: x, behavior: Dye.moving() ? 'smooth' : 'auto' }); }
    function go(d) {
      var x = Math.round(track.scrollLeft / step()) * step() + d * step();
      if (d > 0 && track.scrollLeft >= end() - 4) x = 0; else if (d < 0 && track.scrollLeft <= 4) x = end();
      to(Math.max(0, Math.min(end(), x)));
    }
    function label() {
      var on = reel.dataset.paused !== 'yes', b = bar.querySelector('.reel-pause');
      b.innerHTML = icon(on ? 'pause' : 'play') + (on ? '暫停' : '繼續') + '<span class="sr">' + name + '自動播放</span>';
      b.hidden = !Dye.moving();
    }
    function where() {
      var n = track.children.length, l = track.scrollLeft, r = l + track.clientWidth, a = 0, z = 0; // 完整露出來的第一部和最後一部
      Array.prototype.forEach.call(track.children, function (li, i) { if (li.offsetLeft >= l - 6 && li.offsetLeft + li.offsetWidth <= r + 6) { a = a || i + 1; z = i + 1; } });
      a = a || Math.min(n, Math.round(l / step()) + 1);
      bar.querySelector('.reel-count').textContent = n ? '第 ' + a + (z > a ? '–' + z : '') + ' 部，共 ' + n + ' 部' : '';
      bar.style.setProperty('--at', end() > 0 ? track.scrollLeft / end() : 0);
      bar.hidden = end() <= 4;
    }

    if (!bar) { // 第一次進來才做按鈕，之後回到這一頁沿用
      bar = document.createElement('div'); bar.className = 'reel-controls wrap';
      bar.innerHTML = '<div class="reel-buttons"><button class="button" type="button" data-go="-1">' + icon('prev') + '<span class="button-word">上一部</span><span class="sr">：' + name + '</span></button><button class="button reel-pause" type="button"></button><button class="button" type="button" data-go="1"><span class="button-word">下一部</span><span class="sr">：' + name + '</span>' + icon('next') + '</button></div><p class="reel-count"></p><i class="reel-bar" aria-hidden="true"></i>';
      reel.appendChild(bar);
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.dataset.go) go(+b.dataset.go); else { reel.dataset.paused = reel.dataset.paused === 'yes' ? 'no' : 'yes'; label(); }
      });
      track.addEventListener('scroll', function () { requestAnimationFrame(where); }, { passive: true });
      track.addEventListener('dragstart', function (e) { e.preventDefault(); });
      track.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') reel.dataset.hover = '1'; });
      track.addEventListener('pointerleave', function () { delete reel.dataset.hover; });
      track.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, left: track.scrollLeft, moved: false }; else reel.dataset.touched = Date.now(); });
      addEventListener('pointermove', function (e) {
        if (!drag) return;
        var d = e.clientX - drag.x;
        if (!drag.moved && Math.abs(d) > 6) { drag.moved = true; track.classList.add('dragging'); }
        if (drag.moved) track.scrollLeft = drag.left - d;
      });
      addEventListener('pointerup', function () {
        if (!drag) return;
        var moved = drag.moved; drag = null;
        if (!moved) return;
        track.dataset.moved = '1'; setTimeout(function () { delete track.dataset.moved; }, 60);
        track.classList.remove('dragging'); go(0);
      });
      track.addEventListener('click', function (e) { if (track.dataset.moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    }
    label(); where();
    track.addEventListener('reel-update', where);
    document.addEventListener('dye-motion', label);
    var eye = new IntersectionObserver(function (l) { seen = l[l.length - 1].isIntersecting; }, { threshold: .35 }); eye.observe(track);
    var size = new ResizeObserver(where); size.observe(track);
    var wait = setTimeout(function () { // 幾條清單錯開，不會同時跳
      timer = setInterval(function () {
        hover = !!reel.dataset.hover; inside = reel.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
        if (seen && Dye.moving() && !hover && !inside && !drag && !document.hidden && reel.dataset.paused !== 'yes' && Date.now() - (reel.dataset.touched || 0) > 8000) go(1);
      }, EVERY);
    }, (order++ % 4) * 900);
    return function () { clearTimeout(wait); clearInterval(timer); eye.disconnect(); size.disconnect(); document.removeEventListener('dye-motion', label); track.removeEventListener('reel-update', where); };
  });
})();
