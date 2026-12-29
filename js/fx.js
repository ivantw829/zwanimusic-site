// 音效、過場、景深、換頁。操作音效只在訪客操作時響，例外是少數彩蛋（糖漿爆炸、螢幕碎裂）。背景有一層很輕的白噪音，和精神疾病三部曲專題網站同一段，
// 訪客第一次點擊或按鍵之後才開始，試聽歌曲或播放嵌入影片時會先淡出。
// 音效和動畫都能在頁首關掉，選擇會記在訪客自己的瀏覽器。系統設定「減少動態效果」時，動畫預設關閉。
(function () {
  'use strict';
  var root = document.documentElement;
  var motion = root.classList.contains('motion'), sound = true;
  try { sound = localStorage.getItem('dye-sound') !== 'off'; } catch (e) { /* 無痕模式 */ }
  function save(key, on) { try { localStorage.setItem(key, on ? 'on' : 'off'); } catch (e) { /* 存不了就算了 */ } }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* ---------- 音效 ---------- */
  var ctx, out, bank = {}, ready, lastTick = 0, bed, bedDuck;
  function wake() {
    if (!sound) return false;
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC(); out = ctx.createGain(); out.gain.value = .7; out.connect(ctx.destination);
      ready = Promise.all(Object.keys(window.SFX || {}).map(function (k) {
        var s = atob(window.SFX[k]), a = new Uint8Array(s.length);
        for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
        return ctx.decodeAudioData(a.buffer).then(function (b) { bank[k] = b; }, function () {});
      }));
      ready.then(ambience);
    }
    if (ctx.state === 'suspended') ctx.resume();
    // 正在播放歌曲試聽時不插嘴
    return !listening();
  }
  function listening() { return Array.prototype.some.call(document.querySelectorAll('audio'), function (a) { return !a.paused; }); }
  // 背景白噪音：檔案、循環點、音量、淡入時間都和專題網站的 js/sound.js 一樣
  function ambience() {
    if (bed || !bank.bed) return;
    var g = ctx.createGain(); bed = ctx.createBufferSource(); bed.buffer = bank.bed; bed.loop = true; bed.loopStart = .25; bed.loopEnd = 6.25;
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(.16, ctx.currentTime + 2.5);
    bedDuck = ctx.createGain(); bed.connect(g); g.connect(bedDuck); bedDuck.connect(out); bed.start(0, .25);
    duck();
  }
  function duck() { if (bedDuck) bedDuck.gain.setTargetAtTime(listening() || document.querySelector('.screen iframe') ? 0 : 1, ctx.currentTime, .25); }
  ['play', 'pause', 'ended', 'dye-screen'].forEach(function (n) { document.addEventListener(n, duck, true); });
  ['pointerup', 'keydown'].forEach(function (n) { addEventListener(n, function first() { removeEventListener(n, first, true); wake(); }, true); });
  // 從精神疾病專題回來是整頁重新載入：訪客剛點過連結，瀏覽器允許的話背景聲直接接上，不允許就等第一次點擊
  if (document.referrer.indexOf(location.origin + '/mental/') === 0) document.addEventListener('DOMContentLoaded', wake); // 等 sfx-data.js 載完
  document.addEventListener('visibilitychange', function () { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (sound) ctx.resume(); });
  function play(name) {
    if (name === 'tick') { // 滑過的聲音，要等訪客先點過一次才會有
      if (!ctx || ctx.state !== 'running' || performance.now() - lastTick < 90) return;
      lastTick = performance.now();
    }
    if (!wake()) return;
    var asked = performance.now();
    ready.then(function () {
      if (!sound || !bank[name] || performance.now() - asked > 400) return;
      var s = ctx.createBufferSource(); s.buffer = bank[name];
      s.playbackRate.value = rand(.94, 1.08); s.connect(out); s.start();
    });
  }
  // 水滴：困在水裡的小氣泡在振動，越小音越高
  function drip(size, wait) {
    if (!wake()) return;
    var t = ctx.currentTime + (wait || 0) + .01, o = ctx.createOscillator(), g = ctx.createGain(), f = rand(1100, 1700) / (.5 + size);
    o.frequency.setValueAtTime(f * .7, t); o.frequency.exponentialRampToValueAtTime(f, t + .05);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.32 * size, t + .003); g.gain.exponentialRampToValueAtTime(.0005, t + .17);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + .2);
  }

  /* 現場合成的音效：shutter 底片過片、glitch 雜訊、beacon 遠方訊號
     光碟盒：fall 墜落、slam 砸進墨裡、knock 敲一下、flick 甩出去；星球：ping 訊號波、servo 轉動、zoom 縮放 */
  var hiss;
  function noise(t, len, type, from, to, vol, q) {
    if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); var d = hiss.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss; f.type = type; f.Q.value = q || .8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0004, t + len);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len);
  }
  function tone(t, len, from, to, vol, type) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(.0004, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0004, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len);
  }
  var SYNTH = {
    fall: function (t) { swell(t, 1, 420, 2600, .3); tone(t, 1.02, 900, 210, .07, 'triangle'); },
    slam: function (t) { // 塑膠盒拍上去、悶聲、水花、光碟在盒裡顫
      noise(t, .03, 'highpass', 2600, 1500, .8); tone(t, .05, 1900, 700, .22, 'square'); tone(t, .9, 120, 28, 1); tone(t + .01, .22, 240, 60, .5, 'triangle');
      noise(t + .02, .75, 'lowpass', 3400, 140, .85); noise(t + .1, .6, 'bandpass', 900, 2600, .22, 1.2);
      [2310, 3470, 4890].forEach(function (f, i) { tone(t + .015, .8 - i * .18, f, f * .995, .05 - i * .012); });
      for (var i = 0; i < 9; i++) drip(rand(.3, 1), .3 + i * rand(.07, .13));
    },
    knock: function (t) { noise(t, .025, 'bandpass', 2400, 1500, .7, 1.5); tone(t, .06, rand(620, 780), 380, .3, 'triangle'); noise(t + .045, .02, 'highpass', 3000, 2400, .3); tone(t + .02, .35, 105, 45, .55); noise(t + .05, .3, 'lowpass', 1400, 200, .35); drip(.8, .16); drip(.5, .27); },
    flick: function (t) { swell(t, .32, 500, rand(2600, 3600), .45); for (var i = 0; i < 5; i++) noise(t + .05 + i * i * .014, .012, 'bandpass', 3200 - i * 250, 2200, .28, 4); tone(t + .03, .5, 2850, 2780, .03); },
    rage: function (t, k) { // 低吼、咬牙、青筋爆開，k 是第幾下
      var f = 92 + k * 9; [1, 1.06, 1.5].forEach(function (m) { tone(t, .42 + k * .03, f * m * 1.5, f * m * .7, .13, 'sawtooth'); });
      noise(t, .4 + k * .03, 'bandpass', 420 + k * 90, 170, .5, 1.6); noise(t, .03, 'highpass', 2600, 1800, .4); tone(t, .16, 130, 48, .6);
      for (var i = 0; i < 3 + k; i++) noise(t + .05 + i * .035, .014, 'bandpass', rand(1500, 3200), 1100, .22, 5);
    },
    cry: function (t, k) { for (var i = 0; i < 2 + k; i++) drip(rand(.35, .9), i * rand(.08, .12)); }, // 眼淚一滴滴掉，k 是第幾下
    charge: function (t) { // 核彈倒數：越來越尖、抖越來越快，最後突然安靜，爆炸才顯得大聲
      var len = .97, g = ctx.createGain(), lfo = ctx.createOscillator(), dep = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + len * .9); g.gain.linearRampToValueAtTime(0, t + len); g.connect(out);
      lfo.type = 'square'; lfo.frequency.setValueAtTime(7, t); lfo.frequency.exponentialRampToValueAtTime(34, t + len); dep.gain.setValueAtTime(0, t); dep.gain.linearRampToValueAtTime(.09, t + len * .8); dep.gain.linearRampToValueAtTime(0, t + len * .96); lfo.connect(dep); dep.connect(g.gain); lfo.start(t); lfo.stop(t + len);
      [1, 1.5, 2.02].forEach(function (m, i) { var o = ctx.createOscillator(), f = ctx.createBiquadFilter(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(5200, t + len); o.frequency.setValueAtTime(95 * m, t); o.frequency.exponentialRampToValueAtTime(760 * m, t + len); o.connect(f); f.connect(g); o.start(t); o.stop(t + len); });
      swell(t, len, 300, 4800, .5);
    },
    nuke: function (t) { // 核彈：爆裂、衝擊波、低頻轟鳴、碎片、遠處回音；全部擠進同一個破音限幅器，粗糙又滿，但不會超過上限
      var i, bus = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver(), clip = ctx.createWaveShaper(), trim = ctx.createGain(), hp = ctx.createBiquadFilter(), rate = ctx.sampleRate;
      var curve = new Float32Array(2049); for (i = 0; i < 2049; i++) { var x = (i / 1024 - 1) * 1.6, y = Math.tanh(x * 2.4); curve[i] = y * .72 + Math.round(y * 14) / 14 * .28; }
      clip.curve = curve; trim.gain.value = .5; hp.type = 'highpass'; hp.frequency.value = 26; bus.connect(hp); hp.connect(clip); clip.connect(trim); trim.connect(out);
      var ir = ctx.createBuffer(2, rate * 3.4, rate); for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch), lp = 0; for (i = 0; i < d.length; i++) { var s = i / rate; lp += ((Math.random() * 2 - 1) - lp) * (.5 * Math.exp(-s * 1.5) + .03); d[i] = lp * Math.exp(-s * 1.55) * (s < .02 ? s / .02 : 1); } }
      room.buffer = ir; wet.gain.value = .5; room.connect(wet); wet.connect(clip);
      function env(node, list) { node.gain.setValueAtTime(.0001, t); list.forEach(function (p) { node.gain.exponentialRampToValueAtTime(Math.max(.0001, p[1]), t + p[0]); }); }
      function blast(type, freqs, vol, end, slow, q) { // 一層噪音：freqs 是 [秒, 頻率]，vol 是 [秒, 音量]
        if (!hiss) noise(t, .001, 'lowpass', 200, 200, .0005);
        var n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = hiss; n.loop = true; n.playbackRate.value = slow || 1; f.type = type; f.Q.value = q || .7; f.frequency.setValueAtTime(freqs[0][1], t);
        freqs.forEach(function (p) { f.frequency.exponentialRampToValueAtTime(p[1], t + p[0] + .001); }); env(g, vol); n.connect(f); f.connect(g); g.connect(bus); g.connect(room); n.start(t, Math.random()); n.stop(t + end);
      }
      function deep(type, from, to, len, vol, end) { var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); env(g, [[.004, vol * .8], [.1, vol * .3], [.34, vol * .05], [.43, vol], [end * .45, vol * .4], [end, .0001]]); o.connect(g); g.connect(bus); o.start(t); o.stop(t + end); }
      blast('highpass', [[0, 1500], [.3, 700]], [[.002, 3.4], [.045, .5], [.06, 2.6], [.1, .4], [.115, 1.7], [.2, .12], [.4, .0001]], .42); // 爆裂：啪、啪啪
      blast('lowpass', [[0, 9000], [.25, 3200], [1.6, 420], [3.2, 130]], [[.003, 2.4], [.14, .35], [.35, .05], [.42, 2.2], [.9, .75], [1.8, .3], [3.4, .0001]], 3.5); // 火球：先縮一下，再整個炸開
      blast('bandpass', [[0, 300], [.42, 900], [1.3, 130]], [[.38, .02], [.43, 3], [.62, .9], [1.6, .0001]], 1.7, .8, .9); // 第二波衝擊
      blast('lowpass', [[0, 260], [2, 150], [5, 60]], [[.05, .5], [.36, .08], [.5, 1.7], [.95, .8], [1.25, 1.5], [1.7, .7], [2.1, 1.15], [2.7, .5], [3.2, .7], [5.2, .0001]], 5.3, .45); // 滾動的低鳴
      deep('sine', 170, 30, .9, 1.5, 2.8); deep('triangle', 84, 23, 1.2, .8, 3.2);
      for (i = 0; i < 34; i++) { var a = .12 + Math.pow(Math.random(), 1.6) * 2.7; noise(t + a, rand(.015, .06), 'bandpass', rand(900, 4200), 500, .5 * Math.exp(-a * .9), 2.5); } // 碎片
      for (i = 0; i < 16; i++) drip(rand(.4, 1), 1 + i * rand(.09, .17)); // 糖漿落下來
    },
    acid: function (t) { // 強酸腐蝕 7.9 秒：滋滋聲越來越兇、冒泡、金屬被溶軟的呻吟，最後整個塌掉、戛然而止
      var len = 7.88, i, a, rate = ctx.sampleRate, b = ctx.createBuffer(2, rate * 3, rate);
      for (var ch = 0; ch < 2; ch++) { var d = b.getChannelData(ch), e = 0, slow = 0; for (i = 0; i < d.length; i++) { if (Math.random() < 260 / rate) e = Math.max(e, Math.pow(Math.random(), 3)); e *= 1 - 330 / rate; slow += (Math.random() - .5 - slow) * .0007; d[i] = (Math.random() * 2 - 1) * (.16 + slow * 6 * .16 + e * .95); } } // 油炸般的爆裂聲
      [[3800, .42, 1], [1500, .26, .62]].forEach(function (v) {
        var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.playbackRate.setValueAtTime(v[2], t); s.playbackRate.linearRampToValueAtTime(v[2] * 1.25, t + len); f.type = 'bandpass'; f.Q.value = .5; f.frequency.setValueAtTime(v[0] * 1.5, t); f.frequency.exponentialRampToValueAtTime(v[0] * .8, t + len);
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v[1] * .5, t + .7); g.gain.linearRampToValueAtTime(v[1] * 1.5, t + 5); g.gain.linearRampToValueAtTime(v[1] * 2.1, t + len - .25); g.gain.linearRampToValueAtTime(0, t + len); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 2); s.stop(t + len);
      });
      for (i = 0; i < 64; i++) { a = .3 + Math.pow(Math.random(), .75) * 7; drip(rand(.25, 1.1), a); } // 冒泡
      [[41, 27], [61.7, 40]].forEach(function (f) { var o = ctx.createOscillator(), l = ctx.createOscillator(), dep = ctx.createGain(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + len); l.frequency.setValueAtTime(3, t); l.frequency.linearRampToValueAtTime(11, t + len); dep.gain.value = 130; lp.type = 'lowpass'; lp.Q.value = 5; lp.frequency.value = 230; l.connect(dep); dep.connect(lp.frequency); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.15, t + 2.5); g.gain.linearRampToValueAtTime(.30, t + len - .2); g.gain.linearRampToValueAtTime(0, t + len); o.connect(lp); lp.connect(g); g.connect(out); [o, l].forEach(function (n) { n.start(t); n.stop(t + len); }); });
      for (i = 0; i < 9; i++) { a = 1 + i * .68 + rand(0, .3); var p = rand(170, 420); tone(t + a, rand(.35, .8), p, p * rand(.35, .6), .05 + i * .006, 'sawtooth'); noise(t + a, .3, 'bandpass', p * 4, p * 1.5, .12, 7); } // 呻吟
      noise(t + len - 1.3, 1.28, 'lowpass', 2600, 60, .55); tone(t + len - 1.25, 1.22, 128, 22, .5); swell(t + len - 1.1, 1.08, 240, 3400, .42);
    },
    trip: function (t) { // 迷幻復原 8.4 秒：一滴落進黑暗、和弦慢慢旋開、反轉的風聲、亂跳的鈴，最後安穩落地
      var i, len = 8.3, bus = ctx.createGain(), lp = ctx.createBiquadFilter(), echo = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain(), pan = ctx.createStereoPanner && ctx.createStereoPanner(), keep = out;
      echo.delayTime.value = .29; back.gain.value = .5; wet.gain.value = .55; echo.connect(back); back.connect(echo); echo.connect(wet); wet.connect(keep);
      tone(t, .6, 2300, 420, .05); // 墜落
      var bells = ctx.createGain(); bells.connect(keep); bells.connect(echo); out = bells; // 這一段的聲音都帶回音
      tone(t + .62, 1.1, 190, 46, .85); drip(1.3, .62); drip(.8, .76); drip(.5, .95);
      [1.5, 2.45, 3.5].forEach(function (a, n) { swell(t + a, 1, 260 + n * 120, 4200, .16 + n * .05); });
      for (i = 0; i < 30; i++) { var at = 1.2 + i * .2 + rand(0, .09), f = [587.3, 740, 880, 1108.7, 1318.5, 1480, 1760][Math.floor(rand(0, 7))]; tone(t + at, 1.2, f, f * .997, .035); tone(t + at, .5, f * 2.01, f * 2, .012); }
      noise(t + 4.1, 2.6, 'bandpass', 5200, 380, .26, .9); tone(t + 4.1, 1.5, 98, 36, .55); // 網頁長回來的那道浪
      [1174.7, 1480, 1760, 2349.3].forEach(function (f, n) { tone(t + 7 + n * .09, 1.2, f, f * .999, .07); }); drip(.7, 7.35);
      out = keep;
      lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.setValueAtTime(160, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 3); lp.frequency.exponentialRampToValueAtTime(700, t + 4.1); lp.frequency.exponentialRampToValueAtTime(4200, t + 6); lp.frequency.exponentialRampToValueAtTime(500, t + len);
      bus.gain.setValueAtTime(.0001, t + .7); bus.gain.exponentialRampToValueAtTime(.075, t + 2.8); bus.gain.linearRampToValueAtTime(.095, t + 5.6); bus.gain.linearRampToValueAtTime(0, t + len); bus.connect(lp); lp.connect(echo);
      if (pan) { var l = ctx.createOscillator(), dp = ctx.createGain(); l.frequency.setValueAtTime(.35, t); l.frequency.linearRampToValueAtTime(1.1, t + 5); dp.gain.value = .75; l.connect(dp); dp.connect(pan.pan); l.start(t); l.stop(t + len); lp.connect(pan); pan.connect(keep); } else lp.connect(keep);
      [73.4, 146.8, 220, 277.2, 329.6, 440, 554.4].forEach(function (f, n) { [-7, 7].forEach(function (c) { var o = ctx.createOscillator(), v = ctx.createOscillator(), dv = ctx.createGain(); o.type = n % 2 ? 'sawtooth' : 'triangle'; o.detune.value = c; o.frequency.setValueAtTime(f * .5, t + .7); o.frequency.exponentialRampToValueAtTime(f, t + 2.9 + n * .1); v.frequency.value = 4.2 + n * .3; dv.gain.setValueAtTime(0, t); dv.gain.linearRampToValueAtTime(34, t + 4); dv.gain.linearRampToValueAtTime(0, t + 7); v.connect(dv); dv.connect(o.detune); o.connect(bus); [o, v].forEach(function (x) { x.start(t + .7); x.stop(t + len); }); }); });
      setTimeout(function () { back.gain.value = 0; }, (len + 2.5) * 1000);
    },
    ping: function (t) { [0, .21, .42].forEach(function (d, i) { tone(t + d, .5, 1480, 1460, .13 / (i * 1.8 + 1)); tone(t + d, .3, 2960, 2920, .035 / (i + 1)); }); tone(t, .5, 90, 55, .4); },
    servo: function (t) { tone(t, .2, 190, 340, .07, 'sawtooth'); tone(t + .2, .12, 340, 210, .05, 'sawtooth'); noise(t, .02, 'highpass', 3000, 2000, .25); noise(t + .3, .025, 'bandpass', 1800, 900, .3, 2); },
    crack: function (t, s) { // 螢幕碎裂：樣本由 js/crack.js 現場算好，這裡只負責播
      var b = ctx.createBuffer(2, s.l.length, s.rate), n = ctx.createBufferSource(); b.copyToChannel(s.l, 0); b.copyToChannel(s.r, 1); n.buffer = b; n.connect(out); n.start(t);
    },
    zoom: function (t) { swell(t, .28, 260, 1500, .2); tone(t, .26, 220, 520, .09); },
    shutter: function (t) { noise(t, .035, 'highpass', 3200, 1800, .4); noise(t + .055, .05, 'bandpass', 1500, 700, .5, 2); tone(t + .055, .05, 220, 90, .22, 'square'); },
    glitch: function (t) { for (var i = 0; i < 7; i++) { var a = t + i * .028; if (Math.random() < .75) tone(a, .024, rand(180, 2600), rand(120, 900), .1, 'square'); if (Math.random() < .5) noise(a, .02, 'bandpass', rand(900, 5000), 700, .3, 3); } },
    beacon: function (t) { tone(t, 1.3, 62, 48, .5); [0, .16, .52].forEach(function (d, i) { tone(t + d, .34, 1180 - i * 190, 1170 - i * 190, .09); }); noise(t, 1.2, 'bandpass', 500, 2400, .07, 6); }
  };
  function swell(t, len, from, to, vol) { // 由小到大的風聲
    noise(t, .001, 'lowpass', 200, 200, .0005);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = hiss; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(.0004, t); g.gain.exponentialRampToValueAtTime(vol, t + len * .85); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len);
  }
  function touched() { return !navigator.userActivation || navigator.userActivation.hasBeenActive; } // 訪客還沒點過頁面時，瀏覽器不准出聲
  var LONG = { nuke: 1, acid: 1, trip: 1, crack: 1 }, lately = []; // 長的音效各走一條音軌，中途可以收掉
  function synth(name, k) {
    if (!touched() || !wake()) return;
    var keep = out; if (LONG[name]) { out = ctx.createGain(); out.connect(keep); lately.push(out); if (lately.length > 3) lately.shift(); }
    SYNTH[name](ctx.currentTime + .01, k || 1); out = keep;
  }
  function hush() { lately.splice(0).forEach(function (g) { g.gain.setTargetAtTime(0, ctx.currentTime, .04); setTimeout(function () { g.disconnect(); }, 400); }); }

  /* 跟著轉速變化的持續聲：wind 光碟盒甩動的風聲，orbit 星球的低鳴。v 是 0 到 1，停下來就沒有聲音 */
  var hums = {};
  function hum(kind, v) {
    var h = hums[kind], on = v > .04 && touched() && wake();
    if (!h) {
      if (!on) return;
      var g = ctx.createGain(), f = ctx.createBiquadFilter(), beat = ctx.createOscillator(), depth = ctx.createGain(), src = [];
      g.gain.value = 0; depth.gain.value = 0; beat.frequency.value = 1; beat.connect(depth); depth.connect(g.gain); beat.start(); f.connect(g); g.connect(out);
      if (kind === 'wind') { noise(ctx.currentTime, .001, 'lowpass', 200, 200, .0005); var n = ctx.createBufferSource(); n.buffer = hiss; n.loop = true; f.type = 'bandpass'; f.Q.value = 1.1; n.connect(f); n.start(); src = [n]; }
      else { f.type = 'lowpass'; src = [1, 1.007, 2.01].map(function (m) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.mul = m; o.connect(f); o.start(); return o; }); }
      h = hums[kind] = { g: g, f: f, beat: beat, depth: depth, src: src, quiet: 0 };
    }
    var t = ctx.currentTime; v = on ? Math.min(1, v) : 0;
    var vol = kind === 'wind' ? .34 * v : .07 * v;
    h.g.gain.setTargetAtTime(vol * .6, t, .07); h.depth.gain.setTargetAtTime(vol * .4, t, .07); h.beat.frequency.setTargetAtTime(.8 + v * (kind === 'wind' ? 5 : 9), t, .1);
    h.f.frequency.setTargetAtTime(kind === 'wind' ? 260 + v * 1500 : 160 + v * 900, t, .1);
    h.src.forEach(function (o) { if (o.mul) o.frequency.setTargetAtTime((46 + v * 70) * o.mul, t, .12); });
    if (v) h.quiet = 0; else if (!h.quiet) h.quiet = t; else if (t - h.quiet > 1) { h.src.concat(h.beat).forEach(function (o) { o.stop(); }); h.g.disconnect(); delete hums[kind]; }
  }

  /* ---------- 飛濺 ---------- */
  function burst(x, y, size) {
    if (!motion) return;
    var b = document.createElement('i'), turn = rand(0, 360);
    b.className = 'burst'; b.setAttribute('aria-hidden', 'true');
    b.style.left = x + 'px'; b.style.top = y + 'px';
    document.body.appendChild(b);
    b.animate([
      { transform: 'rotate(' + turn + 'deg) scale(.08)', opacity: 1 },
      { transform: 'rotate(' + (turn + 8) + 'deg) scale(' + size + ')', opacity: 1, offset: .4 },
      { transform: 'rotate(' + (turn + 12) + 'deg) scale(' + size * 1.12 + ')', opacity: 0 }
    ], { duration: 480, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = function () { b.remove(); };
  }
  function at(event, el) { // 用鍵盤按的時候沒有座標，改用元件中央
    if (event.detail && (event.clientX || event.clientY)) return [event.clientX, event.clientY];
    var r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }

  /* ---------- 過場：膠卷條撕進來，遮滿時跳到目的地，再撕出去，全長約 0.7 秒 ---------- */
  var cutting = false;
  function cut(text, dir, go, away) {
    if (cutting) return;
    cutting = true;
    var box = document.createElement('div'), strips = [], y = 0, hot = Math.floor(rand(1, 6)), pale = (hot + 3) % 7;
    box.className = 'cut'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 7; i++) {
      var h = i === 6 ? 100 - y : i === pale ? 5 : rand(11, 17), s = document.createElement('i'), l = [], r = [];
      s.className = i === hot ? 'hot' : i === pale ? 'pale' : '';
      for (var p = 0; p <= 6; p++) {
        l.push(rand(0, 4).toFixed(1) + '% ' + (100 - p * 100 / 6).toFixed(1) + '%');
        r.push((100 - rand(0, 4)).toFixed(1) + '% ' + (p * 100 / 6).toFixed(1) + '%');
      }
      s.style.cssText = 'top:calc(' + y + '% - 1px);height:calc(' + h + '% + 2px);clip-path:polygon(' + r.concat(l).join() + ')';
      y += h; strips.push(s); box.appendChild(s);
    }
    var burn = document.createElement('u'), label = document.createElement('b');
    label.textContent = text; label.className = text.length > 3 ? 'long' : ''; box.append(burn, label); document.body.appendChild(box);
    strips.forEach(function (s) { s.animate([{ transform: 'translateX(' + 110 * dir + '%)' }, { transform: 'none' }], { duration: 210, delay: rand(0, 60), easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both' }); });
    burn.animate([{ opacity: 0, transform: 'translateX(' + 60 * dir + '%)' }, { opacity: .8, offset: .45 }, { opacity: 0, transform: 'translateX(' + -60 * dir + '%)' }], away ? { duration: 240, delay: 80, fill: 'both' } : { duration: 520, delay: 120, fill: 'both' });
    label.animate([{ opacity: 0, transform: 'translateX(' + 26 * dir + 'px)' }, { opacity: 1, transform: 'translateX(-9px)', offset: .3 }, { opacity: 1, transform: 'translateX(5px)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 180, easing: 'steps(5)', fill: 'both' });
    if (away) { // 換到別的頁面：把這張膠卷存起來，新頁面接著撕開
      setTimeout(function () {
        try { sessionStorage.setItem('dye-cut', JSON.stringify({ dir: dir, text: text, strips: strips.map(function (s) { return [s.className, s.style.cssText]; }), at: Date.now() })); } catch (e) { /* 存不了就直接換頁 */ }
        go();
      }, 330);
      setTimeout(clear, 5000); // 換頁失敗時不要一直蓋著
      return;
    }
    setTimeout(function () { Promise.resolve(go()).then(function () { leave(box, dir, 90); }); }, 285);
  }
  function clear() { document.querySelectorAll('.cut').forEach(function (b) { b.remove(); }); cutting = false; }
  function leave(box, dir, wait) {
    box.querySelectorAll('i').forEach(function (s) { s.animate([{ transform: 'none' }, { transform: 'translateX(' + -110 * dir + '%)' }], { duration: 260, delay: wait + rand(0, 80), easing: 'cubic-bezier(.6,0,.6,1)', fill: 'both' }); });
    box.querySelector('b').animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + -30 * dir + 'px)' }], { duration: 90, delay: Math.max(0, wait - 20), easing: 'steps(3)', fill: 'both' });
    setTimeout(clear, wait + 360);
  }
  /* 從別的頁面撕過來的：先原樣蓋著，再撕開 */
  (function () {
    var c = null;
    try { c = JSON.parse(sessionStorage.getItem('dye-cut')); sessionStorage.removeItem('dye-cut'); } catch (e) { /* 沒有就算了 */ }
    if (c && motion && root.classList.contains('arriving')) {
      var box = document.createElement('div'), label = document.createElement('b');
      box.className = 'cut'; box.setAttribute('aria-hidden', 'true');
      c.strips.forEach(function (s) { var i = document.createElement('i'); i.className = s[0]; i.style.cssText = s[1]; box.appendChild(i); });
      label.textContent = c.text; label.className = c.text.length > 3 ? 'long' : ''; box.appendChild(label); document.body.appendChild(box);
      cutting = true;
      requestAnimationFrame(function () { requestAnimationFrame(function () { leave(box, c.dir, 30); }); });
    }
    root.classList.remove('arriving');
  })();
  addEventListener('pageshow', function (e) { if (e.persisted) clear(); }); // 按上一頁回來時不要還蓋著

  /* ---------- 點擊 ---------- */
  document.addEventListener('click', function (event) {
    if (!event.target.closest) return;
    if (event.defaultPrevented) return; // 拖曳播放清單時不算點擊
    var el = event.target.closest('a, button, summary, dialog');
    if (!el || el.tagName === 'DIALOG') { if (event.isTrusted && !event.target.closest('form, dialog')) { drip(.35); } return; }
    if (el.closest('.error-summary, .fx-controls')) return;
    var p = at(event, el);
    if (el.tagName === 'SUMMARY') { play(el.parentNode.open ? 'close' : 'open'); burst(p[0], p[1], .7); return; }
    if (el.tagName === 'BUTTON') {
      if (el.type === 'submit') return;
      if (el.closest('.reel')) synth('shutter'); else play('right');
      burst(p[0], p[1], .8); return;
    }
    var href = el.getAttribute('href'), target = href.charAt(0) === '#' && document.getElementById(href.slice(1));
    if (target && !el.classList.contains('skip')) {
      play('cut');
      if (motion && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
        event.preventDefault();
        var name = el.dataset.cut || (href === '#top' ? '大染缸' : '曲目');
        cut(name, target.getBoundingClientRect().top > 0 ? 1 : -1, function () {
          if (location.hash === href) target.scrollIntoView(); else location.hash = href;
        });
      }
      return;
    }
    if (el.target === '_blank') { play('open'); drip(.7, .05); burst(p[0], p[1], 1.1); return; }
    play('cut');
    if (motion && el.origin === location.origin && isPage(el.pathname) && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      // 往選單後面的頁面走，膠卷從右邊撕進來，往前面走則相反
      var from = ORDER.indexOf(file(location.pathname)), to = ORDER.indexOf(file(el.pathname));
      // 已經在這一頁：不用重新載入，過場後回到頁首或該區塊
      var here = key(el.pathname) === current.key;
      if (!here && inPlace) load(key(el.pathname)).catch(function () {}); // 膠卷撕進來的同時就去拿
      if (!here) { if (/unknown/.test(el.pathname)) synth('beacon'); else synth('glitch'); }
      cut(el.dataset.cut || (el.textContent.length > 8 ? '大染缸' : el.textContent), to >= 0 && to < from ? -1 : 1, function () {
        if (!here) return inPlace ? visit(el) : (location.href = el.href);
        var spot = el.hash && document.getElementById(el.hash.slice(1));
        if (spot) { if (location.hash === el.hash) spot.scrollIntoView(); else location.hash = el.hash; return; }
        if (location.hash) history.pushState(null, '', el.pathname);
        scrollTo(0, 0);
      }, !here && !inPlace);
      return;
    }
    burst(p[0], p[1], .8);
  });

  /* ---------- 換頁：不重新載入，膠卷蓋滿時直接把頁首、內容、頁尾換掉，動畫才不會停 ----------
     看過的頁面留在記憶體裡，填到一半的表單也還在。拿不到新頁面時，就照一般方式換頁 */
  var inPlace = /^http/.test(location.protocol) && !!window.fetch && !!history.pushState;
  var PARTS = ['.site-header', '#main', '.site-footer'], pages = {}, current;
  var ORDER = ['', 'about', 'videos', 'music', 'inked', 'unknown', 'community', 'contact', 'sitemap', 'accessibility'] /* 空字串是主頁；新增頁面要加在這裡 */;
  /* 網址一律不帶 .html，主頁是資料夾本身 */
  function key(path) { return path.replace(/\.html$/, '').replace(/\/index$/, '/'); }
  function file(path) { return key(path).split('/').pop(); }
  function folder(path) { return path.replace(/[^/]*$/, ''); }
  function isPage(path) { return folder(path) === folder(location.pathname) && ORDER.indexOf(file(path)) >= 0; } // mental/ 是另一個網站，照一般方式開
  if (location.protocol === 'file:') { // 直接雙擊檔案時沒有主機幫忙對應，連結要補回 .html
    document.querySelectorAll('a[href]').forEach(function (a) {
      var m = /^(\.\/|\w+)(#.*)?$/.exec(a.getAttribute('href'));
      if (m) a.setAttribute('href', (m[1] === './' ? 'index' : m[1]) + '.html' + (m[2] || ''));
    });
  } else if (inPlace && key(location.pathname) !== location.pathname) { // 從帶 .html 的舊網址進來
    history.replaceState(history.state, '', key(location.pathname) + location.search + location.hash);
  }
  /* 換頁時跟著換的 <head> 標籤：正式網址、描述、是否收錄。那一頁沒有的就拿掉 */
  var HEAD = ['link[rel="canonical"]', 'meta[name="description"]', 'meta[name="robots"]'];
  function headOf(doc) { return HEAD.map(function (s) { var n = doc.head.querySelector(s); return n && document.importNode(n, true); }); }
  function setHead(tags) {
    HEAD.forEach(function (s, i) {
      var old = document.head.querySelector(s), tag = tags[i] && tags[i].cloneNode(true);
      if (old && tag) old.replaceWith(tag); else if (old) old.remove(); else if (tag) document.head.appendChild(tag);
    });
  }
  function load(k) {
    if (pages[k]) return pages[k];
    pages[k] = fetch(k).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var parts = PARTS.map(function (s) { return doc.querySelector(s); });
      if (parts.indexOf(null) >= 0) throw new Error('parts');
      var need = Array.prototype.map.call(doc.querySelectorAll('head script[src]'), function (s) { return s.getAttribute('src'); });
      need.forEach(function (src) { // 那一頁的程式也先抓，點下去才不用等
        if (document.querySelector('script[src="' + src + '"], link[rel="preload"][href="' + src + '"]')) return;
        var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = src; document.head.appendChild(l);
      });
      return {
        key: k, title: doc.title, head: headOf(doc), theme: doc.documentElement.dataset.theme || '', y: 0, parts: parts.map(function (n) { return document.adoptNode(n); }),
        scripts: need
      };
    });
    pages[k].catch(function () { delete pages[k]; });
    return pages[k];
  }
  function show(page, hash, y) {
    leavePage();
    document.querySelectorAll('audio').forEach(function (a) { a.pause(); });
    current.parts.forEach(function (n, i) { n.replaceWith(page.parts[i]); });
    document.title = page.title;
    setHead(page.head);
    if (page.theme) root.dataset.theme = page.theme; else delete root.dataset.theme;
    var tint = document.querySelector('meta[name="theme-color"]'); if (tint) tint.content = page.theme === 'day' ? '#e9f0fa' : '#070504';
    current = page;
    enter(page);
    (page.scripts || []).forEach(function (src) { // 那一頁自己的程式，只跑一次
      if (document.querySelector('script[src="' + src + '"]')) return;
      var s = document.createElement('script'); s.src = src; s.async = false; document.head.appendChild(s);
    });
    enterPage(); requestAnimationFrame(lineUp);
    var spot = hash && document.getElementById(hash.slice(1));
    if (spot && y == null) spot.scrollIntoView(); else scrollTo(0, y || 0);
    // 焦點移到新標題，報讀軟體才知道換頁了
    var title = !spot ? page.parts[1].querySelector('h1') : spot.matches('h1, h2, h3') ? spot : spot.querySelector('h1, h2, h3');
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }
  /* 各頁自己的程式用 Dye.page(選擇器, 開始) 登記：進入有那個元件的頁面時執行，開始()可以回傳「離開時要做的事」 */
  var jobs = [], leaving = [];
  function run(job) {
    Array.prototype.forEach.call(current.parts[1].querySelectorAll(job.sel), function (el) {
      try { var stop = job.start(el); if (stop) leaving.push(stop); } catch (e) { console.error(e); }
    });
  }
  function enterPage() { jobs.forEach(run); }
  function leavePage() { leaving.splice(0).forEach(function (stop) { stop(); }); }
  window.Dye = {
    page: function (sel, start) { var job = { sel: sel, start: start }; jobs.push(job); run(job); },
    moving: function () { return motion; },
    sfx: synth, hush: hush, hum: hum, burst: burst
  };

  function visit(link) {
    return load(key(link.pathname)).then(function (page) {
      current.y = scrollY;
      history.pushState(null, '', link.href);
      show(page, link.hash);
    }).catch(function () { location.href = link.href; return new Promise(function () {}); });
  }
  if (inPlace) addEventListener('popstate', function () { // 上一頁、下一頁
    var k = key(location.pathname);
    if (k === current.key) return;
    load(k).then(function (page) {
      if (k !== key(location.pathname) || page === current) return;
      show(page, location.hash, page.y); requestAnimationFrame(function () { if (current === page) scrollTo(0, page.y); });
    }).catch(function () { location.reload(); });
  });

  /* 滑到連結上就先把那一頁抓好 */
  function fetchAhead(el) {
    if (inPlace && el.tagName === 'A' && el.origin === location.origin && isPage(el.pathname) && key(el.pathname) !== current.key) load(key(el.pathname)).catch(function () {});
  }

  document.addEventListener('pointerover', function (event) {
    if (event.pointerType !== 'mouse') return;
    var el = event.target.closest('a, button, summary, fieldset label');
    if (!el || el.contains(event.relatedTarget)) return;
    if (el.classList.contains('gate-void')) { if (ctx && ctx.state === 'running') synth('glitch'); } else play('tick');
    fetchAhead(el);
  });

  document.addEventListener('pointerdown', function (event) { // 觸控沒有滑過，手指一按下就先抓
    if (event.pointerType === 'mouse' || !event.target.closest) return;
    var el = event.target.closest('a'); if (el) fetchAhead(el);
  }, { passive: true });

  /* ---------- 表單 ---------- */
  var last = 0;
  function wireForm(form) {
    form.addEventListener('input', function (event) {
      if (event.target.type === 'radio' || Date.now() - last < 60) return;
      last = Date.now(); drip(.16);
    });
    form.addEventListener('change', function (event) {
      if (event.target.type !== 'radio') return;
      drip(.7); var r = event.target.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, .5);
    });
    document.addEventListener('submit', function () { // contact.js 先檢查完，這裡再回應結果
      if (document.getElementById('error-summary').hidden) {
        var r = form.querySelector('[type="submit"]').getBoundingClientRect();
        play('intro'); burst(r.left + r.width / 2, r.top + r.height / 2, 1.6); return;
      }
      play('wrong'); form.classList.remove('is-wrong'); void form.offsetWidth; form.classList.add('is-wrong');
    });
  }

  /* ---------- 景深：data-z 是捲動時和內容錯開的比例，正的在遠處、負的在眼前；data-depth 是跟著滑鼠偏移的像素 ---------- */
  var items = [], y = scrollY, tx = 0, ty = 0, mx = 0, my = 0, raf = 0;
  function draw() {
    var k = innerWidth < 760 ? .6 : 1;
    items.forEach(function (o) {
      var gap = y - o.base;
      if (Math.abs(gap) > innerHeight * 2) return;
      o.n.style.translate = (mx * o.d).toFixed(1) + 'px ' + (my * o.d + Math.max(-190, Math.min(190, gap * o.z * k))).toFixed(1) + 'px';
    });
  }
  function step() {
    raf = 0;
    if (!motion) return;
    y += (scrollY - y) * .16; mx += (tx - mx) * .06; my += (ty - my) * .06;
    var rest = Math.abs(scrollY - y) < .3 && Math.abs(tx - mx) + Math.abs(ty - my) < .003;
    if (rest) y = scrollY;
    draw();
    if (!rest) raf = requestAnimationFrame(step);
  }
  function stir() { if (!raf && motion) raf = requestAnimationFrame(step); }
  function measure() { // 每個素材捲到畫面中央時，剛好回到設計的位置
    items.forEach(function (o) { o.n.style.translate = 'none'; });
    if (!motion) return;
    items.forEach(function (o) { var r = o.n.getBoundingClientRect(); o.base = Math.max(0, r.top + scrollY + r.height / 2 - innerHeight / 2); });
    y = scrollY; draw();
  }
  addEventListener('scroll', stir, { passive: true });
  addEventListener('load', measure);
  if (window.ResizeObserver) new ResizeObserver(function () { measure(); }).observe(document.body);
  if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', function (e) {
    if (scrollY > innerHeight * 1.2) return;
    tx = .5 - e.clientX / innerWidth; ty = .5 - e.clientY / innerHeight; stir();
  }, { passive: true });

  /* ---------- 頁首 ---------- */
  var header;

  /* 手機的進場動畫：捲到才播，播一次就到位。樣式在 style.css 最後面 */
  var ARRIVE = '.trilogy, .trilogy-row, .trilogy-films li, .gate, .discord, .video-grid li';
  var arrive = window.IntersectionObserver && new IntersectionObserver(function (list) {
    list.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.remove('waiting'); arrive.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -12% 0px' });
  function lineUp() { // 還在畫面下方的才等，已經看得到的不要倒退重播
    if (arrive) document.querySelectorAll(ARRIVE).forEach(function (n) { if (n.arrived) return; n.arrived = true; if (n.getBoundingClientRect().top > innerHeight * .88) { n.classList.add('waiting'); arrive.observe(n); } });
  }
  /* 字型和第一批圖片都好了，背景裝飾才開始動 */
  function settle() { requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('settled'); }); }); }
  var fonts = document.fonts ? document.fonts.ready : Promise.resolve();
  if (document.readyState === 'complete') fonts.then(settle); else addEventListener('load', function () { fonts.then(settle); });
  setTimeout(settle, 5000); // 有圖一直載不完也不要永遠停著

  /* 不在畫面裡的區塊，動畫先停著 */
  var eye = window.IntersectionObserver && new IntersectionObserver(function (list) { list.forEach(function (e) { e.target.classList.toggle('away', !e.isIntersecting); }); }, { rootMargin: '500px' });

  /* ---------- 開關 ---------- */
  var box = document.createElement('div');
  box.className = 'fx-controls';
  var SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fill" d="M2.8 9h4.400l5.600-4.700v15.4L7.200 15H2.800z"/><path class="yes" d="M15.800 9a4.300 4.300 0 0 1 0 6M18.600 6.200a8.200 8.200 0 0 1 0 11.6"/><path class="no" d="m16.200 9.400 5.200 5.200M21.400 9.400l-5.200 5.200"/></svg>';
  var EYE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="yes"><path d="M1.800 13C4.800 8.400 8.300 6.600 12 6.600s7.200 1.800 10.200 6.400c-3 4.200-6.500 5.900-10.200 5.900S4.800 17.200 1.800 13zM5.600 7.300 4.200 5M12 4.700V2.200M18.400 7.300 19.800 5"/><circle class="fill" cx="12" cy="12.700" r="3.300"/></g><path class="no" d="M1.800 10.500c3 4.200 6.500 5.900 10.200 5.900s7.200-1.700 10.200-5.900M5 13.900l-1.900 2.500M9.400 16l-.8 3M14.600 16l.8 3M19 13.900l1.900 2.500"/></svg>';
  function toggle(label, icon, get, set) {
    var b = document.createElement('button');
    var text = document.createElement('span');
    b.type = 'button'; b.innerHTML = icon; b.appendChild(text);
    function show() { text.textContent = label + '：' + (get() ? '開' : '關'); b.dataset.on = get(); }
    b.addEventListener('click', function (event) {
      set(!get()); show();
      if (get()) { play('intro'); var p = at(event, b); burst(p[0], p[1], .7); }
    });
    show(); box.appendChild(b);
    return function (v) { if (v !== get()) { set(v); show(); } };
  }
  var setSound = toggle('音效', SPEAKER, function () { return sound; }, function (v) { sound = v; save('dye-sound', v); if (!v && ctx) ctx.suspend(); });
  var setMotion = toggle('動畫', EYE, function () { return motion; }, function (v) { motion = v; save('dye-motion', v); root.classList.toggle('motion', v); root.classList.remove('intro'); measure(); document.dispatchEvent(new Event('dye-motion')); });
  /* 在另一個分頁或精神疾病專題改了開關，按上一頁回來時也要跟著變 */
  function sync() {
    var s, m;
    try { s = localStorage.getItem('dye-sound'); m = localStorage.getItem('dye-motion'); } catch (e) { return; }
    if (s) setSound(s !== 'off');
    if (m) setMotion(m !== 'off');
  }
  addEventListener('storage', sync);
  addEventListener('pageshow', function (e) { if (e.persisted) sync(); });

  /* 進入一個頁面：第一次先整理好，之後直接換上 */
  function enter(page) {
    var main = page.parts[1];
    header = page.parts[0];
    if (!page.ready) {
      page.ready = true;
      page.items = Array.prototype.map.call(main.querySelectorAll('[data-z]'), function (n) { return { n: n, z: +n.dataset.z, d: +n.dataset.depth || 0, base: 0 }; });
      if (eye) main.querySelectorAll('section, .hero, .reels').forEach(function (s) { eye.observe(s); });
      var form = main.querySelector('#contact-form');
      if (form) wireForm(form);
    }
    items = page.items;
    header.querySelector('.wrap').appendChild(box);
    measure();
  }
  current = { key: key(location.pathname), title: document.title, head: headOf(document), theme: root.dataset.theme || '', y: 0, parts: PARTS.map(function (s) { return document.querySelector(s); }) };
  pages[current.key] = Promise.resolve(current);
  enter(current);
  requestAnimationFrame(lineUp);

  /* 開場字卡：點一下或按任何鍵就跳過 */
  function skip() { root.classList.remove('intro'); }
  addEventListener('pointerdown', skip, { once: true }); addEventListener('keydown', skip, { once: true });
  setTimeout(skip, 2700);

})();
