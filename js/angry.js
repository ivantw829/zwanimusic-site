// 主頁彩蛋：點張瑋會生氣，連點會越來越氣，停手一下就恢復；連點到第十下，整頁跳到 BOOM 那支影片。純裝飾，不影響任何內容。
(function () {
  'use strict';
  Dye.page('.hero .character', function (el) {
    var calm = { src: 'images/character.webp', set: 'images/character-sm.webp 900w, images/character.webp 1500w' };
    var mad = { src: 'images/angry.webp', set: 'images/angry-sm.webp 900w, images/angry.webp 1500w' };
    var BOOM = 'https://youtu.be/XqZsoesa55w', LIMIT = 10;
    var rage = 0, hits = 0, timer = 0, ready = new Image();
    ready.sizes = el.sizes; ready.srcset = mad.set; ready.src = mad.src; // 先載好，點下去才不會等
    function face(f) { el.srcset = f.set; el.src = f.src; }
    function hit(e) {
      e.preventDefault(); clearTimeout(timer); // 換掉全站共用的點擊聲
      if (++hits >= LIMIT) { cool(); location.href = BOOM; return; }
      if (!rage) face(mad);
      rage = Math.min(6, rage + 1); Dye.sfx('rage', rage);
      if (Dye.moving()) {
        var k = rage, steps = [{ rotate: '0deg', scale: 1 }];
        for (var i = 0; i < 9; i++) steps.push({ rotate: (i % 2 ? -1 : 1) * (.7 + k * .45) * (1 - i / 10) + 'deg', scale: 1 + (.02 + k * .012) * (1 - i / 9) });
        steps.push({ rotate: '0deg', scale: 1 });
        el.getAnimations().forEach(function (a) { if (a.id === 'rage') a.cancel(); });
        el.animate(steps, { duration: 420 + k * 40, easing: 'linear', id: 'rage' });
        Dye.burst(e.clientX, e.clientY, 1 + k * .15);
      }
      timer = setTimeout(cool, 2200);
    }
    function cool() { clearTimeout(timer); if (rage) face(calm); rage = hits = 0; }
    el.classList.add('poke'); el.draggable = false; el.addEventListener('click', hit);
    return function () { cool(); el.removeEventListener('click', hit); };
  });
})();
