// 嵌入的 YouTube 影片：按下去才載入播放器，沒按之前不會連到 YouTube。
// 直接雙擊檔案開啟時，YouTube 不允許嵌入，所以維持一般連結。
(function () {
  'use strict';
  Dye.page('.screen', function (box) {
    var link = box.querySelector('.screen-play'), frame = null;
    function play(e) {
      if (!/^http/.test(location.protocol) || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); e.stopPropagation();
      frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + link.dataset.video + '?autoplay=1&rel=0&playsinline=1&cc_load_policy=1';
      frame.title = 'YouTube 影片：' + link.dataset.title; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      link.hidden = true; box.appendChild(frame); frame.focus();
      document.dispatchEvent(new Event('dye-screen')); // 背景白噪音先讓開
    }
    link.addEventListener('click', play);
    return function () { link.removeEventListener('click', play); if (frame) { frame.remove(); document.dispatchEvent(new Event('dye-screen')); } link.hidden = false; }; // 離開頁面就停
  });
})();
