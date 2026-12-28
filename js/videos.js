// 每次打開影片頁或音樂頁，都向 YouTube 查有沒有新影片，有就補到各播放清單最前面。
// 只用 YouTube 官方管道，不用金鑰也不用轉接站：官方播放器給播放清單裡的影片代碼，oEmbed 給標題。
// 查不到時（斷線、被擋、直接雙擊開檔案），頁面照樣顯示網頁裡寫好的影片。
(function () {
  'use strict';
  var CHANNEL = 'UCepLhQc1AXYf8VScq4RhKOA'; // 播放清單代碼寫在各區塊的 data-list
  if (!/^http/.test(location.protocol)) return;

  function idOf(li) { var a = li.querySelector('a.video'); return a ? new URL(a.href).searchParams.get('v') : ''; }
  function idsIn(box) { return Array.prototype.map.call(box.querySelectorAll('li'), idOf).filter(Boolean); }

  /* 官方播放器：每份播放清單各開一個，問裡面有哪些影片。看不見也不會播放，問完就拿掉 */
  var api;
  function loadApi() {
    return api = api || new Promise(function (ok, no) {
      var timer = setTimeout(function () { no(new Error('timeout')); }, 15000), s = document.createElement('script');
      window.onYouTubeIframeAPIReady = function () { clearTimeout(timer); ok(); };
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = function () { clearTimeout(timer); no(new Error('blocked')); };
      document.head.appendChild(s);
    });
  }
  function ask(list) {
    return new Promise(function (ok) {
      var frame = document.createElement('div'), spot = document.createElement('div'), player, tries = 0, over = false;
      frame.className = 'yt-probe'; frame.setAttribute('aria-hidden', 'true'); frame.inert = true;
      frame.appendChild(spot); document.body.appendChild(frame);
      function end(ids) { if (over) return; over = true; clearTimeout(timer); try { player.destroy(); } catch (e) { /* 還沒建好 */ } frame.remove(); ok(ids); }
      var timer = setTimeout(function () { end([]); }, 12000);
      player = new window.YT.Player(spot, {
        host: 'https://www.youtube-nocookie.com', width: 320, height: 200,
        playerVars: { listType: 'playlist', list: list, autoplay: 0, controls: 0 },
        events: { onReady: function look() {
          var ids = player.getPlaylist();
          if (ids && ids.length) end(ids); else if (++tries < 50 && !over) setTimeout(look, 150); else end([]);
        } }
      });
    });
  }

  function details(id) { // 已刪除或不公開的影片會查不到，直接略過
    return fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return d && d.title ? { id: id, title: d.title } : null; })
      .catch(function () { return null; });
  }
  function card(v, ext) {
    var li = document.createElement('li'), a = document.createElement('a'), img = document.createElement('img'), t = document.createElement('span');
    a.className = 'video'; a.href = 'https://www.youtube.com/watch?v=' + v.id; a.target = '_blank'; a.rel = 'noopener'; a.title = '另開新視窗';
    img.alt = ''; img.width = 1280; img.height = 720;
    img.onload = function () { if (img.naturalWidth < 200) img.src = 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg'; }; // 沒有高畫質縮圖
    img.onerror = function () { img.onerror = null; img.src = 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg'; };
    img.src = 'https://i.ytimg.com/vi/' + v.id + '/maxresdefault.jpg';
    t.className = 'video-title'; t.textContent = v.title;
    t.appendChild(ext.cloneNode(true));
    a.append(img, t);
    if (v.fresh) { var tag = document.createElement('span'); tag.className = 'new'; tag.textContent = '新影片'; a.appendChild(tag); }
    li.appendChild(a);
    return li;
  }
  function put(box, videos, ext) {
    var track = box.querySelector('.reel-track'), first = track.scrollLeft < 4;
    videos.slice().reverse().forEach(function (v) { track.prepend(card(v, ext)); });
    if (first) track.scrollLeft = 0;
    track.dispatchEvent(new Event('reel-update'));
  }
  /* 連得上 YouTube 時，把小張的縮圖換成大張 */
  function sharpen(main) {
    main.querySelectorAll('.reel img[src*="/thumbs/"]').forEach(function (img) {
      var id = idOf(img.closest('li')), big = new Image();
      big.onload = function () { if (big.naturalWidth > 400) img.src = big.src; };
      big.src = 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
    });
  }

  async function run(main) {
    var SERIES = Array.prototype.slice.call(main.querySelectorAll('.reel[data-list]')), ext = main.querySelector('.video .ext');
    sharpen(main);
    await loadApi();
    // 頻道的全部上傳影片，新的在前，用來排新舊。UULF 只含一般影片，不含 Shorts
    var lists = await Promise.all([CHANNEL.replace(/^UC/, 'UULF')].concat(SERIES.map(function (s) { return s.dataset.list; })).map(ask));
    var uploads = lists[0];
    if (!lists.some(function (l) { return l.length; })) throw new Error('empty');
    var jobs = [], claimed = [];
    for (var i = 0; i < SERIES.length; i++) {
      var box = SERIES[i], ids = lists[i + 1], known = idsIn(box);
      claimed = claimed.concat(ids);
      var fresh = ids.filter(function (id) { return known.indexOf(id) < 0; });
      fresh.sort(function (a, b) { return (uploads.indexOf(a) + 1 || 1e4) - (uploads.indexOf(b) + 1 || 1e4); });
      if (fresh.length) jobs.push({ box: box, ids: fresh });
    }
    // 剛上傳、還沒放進任何播放清單的：從最新一部往回找，遇到頁面上已有的就停
    var all = idsIn(main).concat(claimed), loose = [];
    for (var k = 0; k < uploads.length && all.indexOf(uploads[k]) < 0; k++) loose.push(uploads[k]);
    var latest = main.querySelector('#latest');
    if (latest && loose.length && loose.length < uploads.length) jobs.push({ box: latest.closest('.reel'), ids: loose.slice(0, 6) });
    for (var n = 0; n < jobs.length; n++) {
      var found = (await Promise.all(jobs[n].ids.map(details))).filter(Boolean);
      if (!found.length) continue;
      found.forEach(function (v) { var n = uploads.indexOf(v.id); v.fresh = n >= 0 && n < 3; }); // 頻道最新的三部才標「新影片」
      jobs[n].box.hidden = false;
      put(jobs[n].box, found, ext);
    }
    document.documentElement.dataset.videos = 'ok';
  }
  // 等過場動畫播完、畫面閒下來再查，才不會搶動畫的效能。每一頁只查一次
  Dye.page('.reels', function (page) {
    if (page.dataset.asked) return;
    page.dataset.asked = '1';
    setTimeout(function () {
      function start() { run(page).catch(function (e) { document.documentElement.dataset.videos = 'fail'; console.info('影片清單維持原樣：' + e.message); }); }
      if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 3000 }); else start();
    }, 1500);
  });
})();
