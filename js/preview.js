// 專輯頁的 30 秒試聽小視窗。完整版請大家去串流平台聽。歌詞填在 js/lyrics.js，填了之後，視窗裡會出現預設收合的「歌詞文字版」。
(function () {
  'use strict';
  Dye.page('#player', function (box) {
    var $ = function (id) { return box.querySelector('#' + id); };
    var audio = $('player-audio'), toggle = $('player-toggle'), seek = $('player-seek'), time = $('player-time'), volume = $('player-volume'), level = $('player-level');
    var title = $('player-title'), youtube = $('player-youtube'), lyrics = $('player-lyrics');
    var ready = !!box.dataset.ready;

    function draw() {
      var len = Math.min(30, Math.round(audio.duration || 30)), s = Math.min(len, Math.round(audio.currentTime || 0)); // 片段剪在歌詞句子之間，長度 28 到 30 秒
      seek.max = len;
      seek.value = s; seek.setAttribute('aria-valuetext', s + ' 秒，共 ' + len + ' 秒'); time.textContent = s + ' / ' + len + ' 秒';
      seek.style.setProperty('--fill', s / len * 100 + '%'); volume.style.setProperty('--fill', volume.value + '%');
      toggle.textContent = !audio.paused ? '暫停' : audio.ended ? '再聽一次' : '播放';
      box.classList.toggle('playing', !audio.paused); box.classList.toggle('ended', audio.ended);
    }
    function play() { audio.play().catch(function () { toggle.textContent = '播放'; }); }
    function open(button) {
      var li = button.closest('li'), id = button.dataset.track, name = li.querySelector('.track-title').textContent, words = ((window.TRACK_LYRICS || {})[id] || '').trim();
      title.textContent = name; toggle.setAttribute('aria-describedby', 'player-title');
      youtube.href = li.querySelector('.full').href;
      lyrics.textContent = '';
      if (words) { // 平常收著，需要文字版的人再展開。每次打開視窗都從收合開始
        var d = document.createElement('details'), s = document.createElement('summary'), p = document.createElement('p');
        s.textContent = '歌詞文字版（無障礙）'; p.className = 'lyrics'; p.textContent = words; d.append(s, p); lyrics.append(d);
      }
      audio.src = 'audio/' + id + '.mp3?v=3'; audio.volume = volume.value / 100; // 換音檔時把 v 加一，免得瀏覽器放舊的
      draw(); box.showModal(); title.focus(); play();
    }

    if (!ready) {
      box.dataset.ready = '1';
      var probe = new Audio(); probe.volume = .5;
      if (probe.volume !== .5) volume.closest('.slider').hidden = true; // iPhone 只能用側邊按鍵調音量，滑桿沒有作用就不顯示
      ['timeupdate', 'play', 'pause', 'ended', 'loadedmetadata'].forEach(function (n) { audio.addEventListener(n, draw); });
      audio.addEventListener('timeupdate', function () { if (audio.currentTime >= 30) audio.pause(); });
      toggle.addEventListener('click', function () { if (audio.paused) play(); else audio.pause(); });
      seek.addEventListener('input', function () { audio.currentTime = +seek.value; draw(); });
      volume.addEventListener('input', function () { audio.volume = volume.value / 100; level.textContent = volume.value + '%'; draw(); });
      $('player-close').addEventListener('click', function () { box.close(); });
      box.addEventListener('close', function () { audio.pause(); }); // 按 Esc 也會走這裡，焦點由瀏覽器還給原本的按鈕
      box.addEventListener('click', function (e) { if (e.target === box) { var r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close(); } });
      box.closest('main').querySelectorAll('.try').forEach(function (b) { b.hidden = false; b.setAttribute('aria-haspopup', 'dialog'); b.addEventListener('click', function () { open(b); }); });
    }
    return function () { if (box.open) box.close(); audio.pause(); };
  });
})();
