// 社群頁彩蛋：點星冉會哭，連點會越哭越兇，停手一下就恢復；連點到第十下，她會爆成藍色糖漿（js/syrup.js）；連爆三次會變成強酸把整頁吃掉（js/acid.js）。純裝飾，不影響任何內容。
(function () {
  'use strict';
  Dye.page('.community .star', function (el) {
    if (window.Syrup && Syrup.gone()) { el.style.visibility = 'hidden'; return; } // 已經被溶掉，重新整理網頁才會回來
    var calm = { src: 'images/star.webp', set: 'images/star-sm.webp 800w, images/star.webp 1400w' };
    var sad = { src: 'images/cry.webp', set: 'images/cry-sm.webp 800w, images/cry.webp 1400w' };
    var LIMIT = 10, tears = 0, hits = 0, timer = 0, ready = new Image();
    ready.sizes = el.sizes; ready.srcset = sad.set; ready.src = sad.src; // 先載好，點下去才不會等
    function face(f) { el.srcset = f.set; el.src = f.src; }
    function hit(e) {
      e.preventDefault(); // 換掉全站共用的點擊聲
      if (window.Syrup && (Syrup.busy() || Syrup.gone())) return; // 正在爆，或已經被溶掉
      clearTimeout(timer); hits++;
      if (!tears) face(sad);
      if (window.Syrup && Dye.moving()) {
        if (hits === 2) { var sm = /-sm\./.test(el.currentSrc) ? '-sm.webp' : '.webp'; Syrup.warm('images/cry' + sm, 'images/star' + sm); }
        if (hits >= LIMIT && Syrup.pop(el, cool)) return;
      }
      tears = Math.min(6, tears + 1); Dye.sfx('cry', tears);
      if (Dye.moving()) { // 抽噎：肩膀一聳一聳，越來越小
        var k = tears, big = 1 + Math.max(0, hits - 4) * .014, was = parseFloat(el.style.scale) || 1, steps = [{ translate: '0 0', scale: was + ' ' + was }]; // 第五下開始，每點一下就脹大一點
        for (var i = 0; i < 3; i++) {
          var f = (1 - i * .3) * (.6 + k * .12);
          steps.push({ translate: '0 ' + -.7 * f + '%', scale: big * (1 - .006 * f) + ' ' + big * (1 + .014 * f) }, { translate: '0 0', scale: big * (1 + .008 * f) + ' ' + big * (1 - .012 * f) });
        }
        steps.push({ translate: '0 0', scale: big + ' ' + big }); el.style.scale = big;
        el.getAnimations().forEach(function (a) { if (a.id === 'cry') a.cancel(); });
        el.animate(steps, { duration: 640 + k * 40, easing: 'ease-in-out', id: 'cry' });
        Dye.burst(e.clientX, e.clientY, .8 + k * .12);
      }
      timer = setTimeout(cool, 2200);
    }
    function cool() { clearTimeout(timer); if (tears) face(calm); tears = hits = 0;
      var was = parseFloat(el.style.scale) || 1; el.style.scale = '';
      if (was > 1 && Dye.moving()) el.animate([{ scale: was + ' ' + was }, { scale: '1 1' }], { duration: 260, easing: 'ease-out', id: 'cry' }); // 消氣
    }
    el.classList.add('poke'); el.draggable = false; el.addEventListener('click', hit);
    return function () { if (window.Syrup) Syrup.leave(); cool(); el.removeEventListener('click', hit); };
  });
})();
