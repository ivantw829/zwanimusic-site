/* 音效。瀏覽器規定要等訪客第一次點擊或按鍵之後才能出聲，所以直接打開網址時是安靜的。
   從官網點進來的訪客已經點過一次，Chrome 和 Edge 允許接著出聲，所以一到就有過場聲和背景聲；其他瀏覽器不允許時，照舊等第一次點擊。 */
window.Sound = (function () {
  'use strict';
  var CFG = (window.SITE && SITE.sound) || {}, AC = window.AudioContext || window.webkitAudioContext;
  var btn = document.getElementById('sound'), on = CFG.on !== false, ctx = null, out = null, bank = {}, ready = null, bed = null, touched = false;
  /* 和官網共用同一個設定（dye-sound）；sound 是這個專題早期的舊設定 */
  try { var saved = localStorage.getItem('dye-sound'), old = localStorage.getItem('sound'); if (saved) on = saved !== 'off'; else if (old) on = old === '1'; } catch (e) {}
  function paint() { btn.querySelector('span').textContent = '音效：' + (on ? '開' : '關'); btn.dataset.on = on; }
  if (!AC) { btn.hidden = true; return { play: function () {}, intro: function () {}, drip: function () {}, hush: function () { return null; } }; }

  /* 音檔有 300 KB，等畫面出來之後才載，不要讓手機對著黑畫面等 */
  var data = null, dead = false;
  function get(src) { return new Promise(function (ok) { var s = document.createElement('script'); s.src = src; s.onload = s.onerror = ok; document.head.append(s); }); }
  function load() { return data || (data = get('js/sfx-data.js').then(function () { return get('js/crack-data.js'); })); }
  addEventListener('load', function () { if (on) load(); });

  function bytes(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
  function start() {
    if (!on) return;
    if (!ctx) {
      ctx = new AC(); out = ctx.createGain(); out.gain.value = CFG.volume == null ? .7 : CFG.volume; out.connect(ctx.destination);
      ready = load().then(function () { return Promise.all(Object.keys(window.SFX || {}).map(function (k) {
        return new Promise(function (ok) { ctx.decodeAudioData(bytes(SFX[k]), function (b) { bank[k] = b; ok(); }, ok); });
      })); }).then(ambience);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  function ambience() {
    if (bed || dead || !bank.bed || CFG.ambience === false) return;
    var g = ctx.createGain(); bed = ctx.createBufferSource(); bed.buffer = bank.bed; bed.loop = true; bed.loopStart = .25; bed.loopEnd = 6.25;
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(.16, ctx.currentTime + 2.5);
    bed.connect(g); g.connect(out); bed.start(0, .25);
  }
  var lastTick = 0;
  function play(name, patience) {
    if (!on || dead || !ctx || (!touched && ctx.state !== 'running')) return; /* 還不能出聲時不要排隊，免得第一次點擊時全部一起響 */
    var asked = performance.now();
    if (name === 'tick') { if (asked - lastTick < 90) return; lastTick = asked; }
    ready.then(function () {
      if (!on || !bank[name] || performance.now() - asked > (patience || 350)) return;
      var s = ctx.createBufferSource(); s.buffer = bank[name];
      if (name === 'open' || name === 'close') s.playbackRate.value = .92 + Math.random() * .18;
      s.connect(out); s.start();
    });
  }
  /* 水聲：水滴入水時困住的小氣泡在振動，頻率約為 3.26 ÷ 半徑（公尺） */
  function drip(size, wait) {
    if (!on || dead || !ctx || (!touched && ctx.state !== 'running')) return;
    var t = ctx.currentTime + (wait || 0) + .02;
    [[1.5, 1, 0], [.8, .35, .07]].forEach(function (b) {
      var o = ctx.createOscillator(), g = ctx.createGain(), f = 3.26 / (b[0] * (.75 + Math.random() * .3) / 1000 * (.6 + size * .8)), s = t + b[2];
      o.frequency.setValueAtTime(f * .72, s); o.frequency.exponentialRampToValueAtTime(f, s + .05);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.34 * size * b[1], s + .003); g.gain.exponentialRampToValueAtTime(.0005, s + .16);
      o.connect(g); g.connect(out); o.start(s); o.stop(s + .2);
    });
  }
  function first(e) {
    if (!on || touched) return;
    var silent = !ctx || ctx.state !== 'running';
    touched = true; start();
    if (!silent) return; /* 已經有聲音了，不用再補進場聲 */
    if (!(e.target.closest && e.target.closest('a,button,.bub')) && !(window.Crack && Crack.armed())) play('intro');
  }
  addEventListener('pointerup', first, true); addEventListener('keydown', first, true);
  /* 在官網或另一個分頁改了開關，回到這一頁時跟著變 */
  function sync() {
    var v = null; try { v = localStorage.getItem('dye-sound'); } catch (e) {}
    if (!v || (v !== 'off') === on) return;
    on = !on; paint();
    if (ctx) { if (on) ctx.resume(); else ctx.suspend(); }
  }
  addEventListener('storage', sync); addEventListener('pageshow', function (e) { if (e.persisted) sync(); });
  btn.addEventListener('click', function () {
    on = !on; paint(); try { localStorage.setItem('dye-sound', on ? 'on' : 'off'); } catch (e) {}
    if (on) { touched = true; start(); play('intro'); } else if (ctx) ctx.suspend();
  });
  document.addEventListener('visibilitychange', function () { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });
  paint();
  /* 從同一個網站點進來：馬上試著出聲 */
  if (on && document.referrer.indexOf(location.origin + '/') === 0) {
    var came = performance.now(); start();
    ctx.resume().then(function () { if (!touched && performance.now() - came < 1500) play('cut', 1500); }, function () {});
  }
  return {
    play: play, drip: drip,
    /* 全部安靜，之後網站的其他聲音都不再出現（js/erase.js 的結局用）。回傳播放需要的東西；音效關著時回傳 null */
    hush: function () { dead = true; if (bed) { bed.stop(); bed = null; } return on && ctx ? { ctx: ctx, out: out, bank: bank } : null; },
    ready: function () { return on && ctx ? ready : null; },
    /* 少數瀏覽器允許自動播放，這時加載畫面淡出就會有進場聲 */
    intro: function () { if (navigator.getAutoplayPolicy && navigator.getAutoplayPolicy('audiocontext') === 'allowed') start(); play('intro'); }
  };
})();
