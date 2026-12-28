// 社群頁彩蛋：點星冉會哭，連點會越哭越兇，停手一下就恢復。純裝飾，不影響任何內容。
(function () {
  'use strict';
  Dye.page('.community .star', function (el) {
    var calm = { src: 'images/star.webp', set: 'images/star-sm.webp 800w, images/star.webp 1400w' };
    var sad = { src: 'images/cry.webp', set: 'images/cry-sm.webp 800w, images/cry.webp 1400w' };
    var tears = 0, timer = 0, ready = new Image();
    ready.sizes = el.sizes; ready.srcset = sad.set; ready.src = sad.src; // 先載好，點下去才不會等
    function face(f) { el.srcset = f.set; el.src = f.src; }
    function hit(e) {
      e.preventDefault(); clearTimeout(timer); // 換掉全站共用的點擊聲
      if (!tears) face(sad);
      tears = Math.min(6, tears + 1); Dye.sfx('cry', tears);
      if (Dye.moving()) { // 抽噎：肩膀一聳一聳，越來越小
        var k = tears, steps = [{ translate: '0 0', scale: '1 1' }];
        for (var i = 0; i < 3; i++) {
          var f = (1 - i * .3) * (.6 + k * .12);
          steps.push({ translate: '0 ' + -.7 * f + '%', scale: 1 - .006 * f + ' ' + (1 + .014 * f) }, { translate: '0 0', scale: 1 + .008 * f + ' ' + (1 - .012 * f) });
        }
        steps.push({ translate: '0 0', scale: '1 1' });
        el.getAnimations().forEach(function (a) { if (a.id === 'cry') a.cancel(); });
        el.animate(steps, { duration: 640 + k * 40, easing: 'ease-in-out', id: 'cry' });
        Dye.burst(e.clientX, e.clientY, .8 + k * .12);
      }
      timer = setTimeout(cool, 2200);
    }
    function cool() { clearTimeout(timer); if (tears) face(calm); tears = 0; }
    el.classList.add('poke'); el.draggable = false; el.addEventListener('click', hit);
    return function () { cool(); el.removeEventListener('click', hit); };
  });
})();
