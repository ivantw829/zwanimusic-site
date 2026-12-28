// 影片頁和音樂頁的清單跟著 YouTube 播放清單走：新增、移除、換順序、改標題都會照著變。
// 打開頁面時查一次，之後每隔 EVERY 再查；從別的分頁切回來也會查。
// 只用 YouTube 官方管道，不用金鑰也不用轉接站：官方播放器給播放清單裡的影片代碼，oEmbed 給標題。
// 查不到時（斷線、被擋、直接雙擊開檔案），頁面照樣顯示原本的影片。
(function () {
  'use strict';
  var CHANNEL = 'UCepLhQc1AXYf8VScq4RhKOA'; // 播放清單代碼寫在各區塊的 data-list
  var EVERY = 180000; // 頁面開著時，每幾毫秒重查一次
  var REST = 30000;   // 切回分頁時，離上次查詢至少要隔這麼久
  if (!/^http/.test(location.protocol)) return;

  function idOf(li) { var a = li.querySelector('a.video'); return a ? new URL(a.href).searchParams.get('v') : ''; }
  function idsIn(box) { return Array.prototype.map.call(box.querySelectorAll('li'), idOf).filter(Boolean); }

  /* 官方播放器：每份播放清單各開一個，問裡面有哪些影片。看不見也不會播放，問完就拿掉 */
  var api;
  function loadApi() {
    return api = api || new Promise(function (ok, no) {
      var timer = setTimeout(function () { api = null; no(new Error('timeout')); }, 15000), s = document.createElement('script');
      window.onYouTubeIframeAPIReady = function () { clearTimeout(timer); ok(); };
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = function () { clearTimeout(timer); api = null; no(new Error('blocked')); };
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

  var info = {}; // 同一部影片的標題，每次開網頁只問一次
  function details(id) { // gone：已刪除或不公開；null：暫時查不到，下次再問
    if (info[id]) return Promise.resolve(info[id]);
    return fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id))
      .then(function (r) { return r.ok ? r.json() : { gone: r.status === 403 || r.status === 404 }; })
      .then(function (d) { return d.title ? (info[id] = { id: id, title: d.title }) : d.gone ? { id: id, gone: true } : null; })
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
  function plain(s) { return s.replace(/\s+/g, ''); }
  function retitle(li, title, ext) { // 標題沒變就不動，保留網頁裡標好的英文發音
    var t = li.querySelector('.video-title');
    if (plain(t.textContent) === plain(title)) return;
    t.textContent = title; t.appendChild(ext.cloneNode(true));
  }
  /* 讓一條清單的影片和順序跟 ids 完全一樣。已經有的卡片直接沿用，畫面停在原本看的那一部 */
  async function match(box, ids, uploads, ext) {
    var track = box.querySelector('.reel-track'), found = await Promise.all(ids.map(details)), have = {}, next = [];
    if (track.classList.contains('dragging')) return; // 正在拖曳，下次再換
    Array.prototype.forEach.call(track.children, function (li) { have[idOf(li)] = li; });
    ids.forEach(function (id, i) {
      var v = found[i], li = have[id], n = uploads.indexOf(id);
      if (v && v.gone) return;
      if (li) { if (v) retitle(li, v.title, ext); next.push(li); }
      else if (v) next.push(card({ id: id, title: v.title, fresh: n >= 0 && n < 3 }, ext)); // 頻道最新的三部才標「新影片」
    });
    if (!next.length && ids.length) return;
    var now = Array.prototype.slice.call(track.children);
    if (now.length !== next.length || now.some(function (li, i) { return li !== next[i]; })) {
      var left = track.scrollLeft, focus = track.contains(document.activeElement) ? document.activeElement : null;
      var seen = left < 4 ? null : now.filter(function (li) { return li.offsetLeft + li.offsetWidth / 2 > left && next.indexOf(li) >= 0; })[0];
      var gap = seen ? seen.offsetLeft - left : 0;
      track.replaceChildren.apply(track, next);
      box.hidden = !next.length;
      track.scrollTo({ left: seen ? seen.offsetLeft - gap : left < 4 ? 0 : left, behavior: 'instant' });
      if (focus) { focus = track.contains(focus) ? focus : track.querySelector('a'); if (focus) focus.focus({ preventScroll: true }); }
    }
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
    await loadApi();
    // 頻道的全部上傳影片，新的在前，用來找最新影片。UULF 只含一般影片，不含 Shorts
    var lists = await Promise.all([CHANNEL.replace(/^UC/, 'UULF')].concat(SERIES.map(function (s) { return s.dataset.list; })).map(ask));
    lists = lists.map(function (l) { return l.filter(function (id, i) { return l.indexOf(id) === i; }); });
    var uploads = lists[0], all = [];
    if (!lists.some(function (l) { return l.length; })) throw new Error('empty');
    SERIES.forEach(function (box, i) { all = all.concat(lists[i + 1], idsIn(box)); });
    // 這次沒查到的清單維持原樣
    var jobs = SERIES.map(function (box, i) { return lists[i + 1].length ? match(box, lists[i + 1], uploads, ext) : null; });
    // 剛上傳、還沒放進任何播放清單的：從最新一部往回找，遇到清單裡已有的就停
    var latest = main.querySelector('#latest'), loose = [];
    for (var k = 0; k < uploads.length && all.indexOf(uploads[k]) < 0; k++) loose.push(uploads[k]);
    if (latest && uploads.length && loose.length < uploads.length) jobs.push(match(latest.closest('.reel'), loose.slice(0, 6), uploads, ext));
    await Promise.all(jobs);
    document.documentElement.dataset.videos = 'ok';
  }
  // 第一次等過場動畫播完、畫面閒下來再查，才不會搶動畫的效能。離開這一頁或切到別的分頁時不查
  Dye.page('.reels', function (page) {
    var idle = 0, busy = false;
    function check(rest) {
      if (busy || document.hidden || Date.now() - (page.dataset.asked || 0) < rest) return;
      busy = true; page.dataset.asked = Date.now();
      run(page).catch(function (e) { document.documentElement.dataset.videos = 'fail'; console.info('影片清單維持原樣：' + e.message); })
        .then(function () { busy = false; });
    }
    function back() { check(REST); }
    var wait = setTimeout(function () {
      sharpen(page);
      if (window.requestIdleCallback) idle = requestIdleCallback(back, { timeout: 3000 }); else back();
    }, 1500);
    var timer = setInterval(function () { check(0); }, EVERY);
    document.addEventListener('visibilitychange', back);
    return function () { clearTimeout(wait); if (idle) cancelIdleCallback(idle); clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  });
})();
