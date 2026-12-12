/* 効果音とBGM（Web Audio で合成。音声ファイルなし） */
(function () {
  'use strict';
  var NT = (window.NT = window.NT || {});
  var ctx = null, master = null, bgmGain = null;
  var bgmTimer = null, bgmStep = 0, bgmNext = 0, bgmWanted = false;

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.0;
      bgmGain.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  // iOS はユーザー操作の中で resume が必要
  function unlock() {
    var c = ensure();
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) { /* noop */ } }
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, unlock, { passive: true });
  });

  function seOn() { return NT.store ? NT.store.settings().se : true; }
  function bgmOn() { return NT.store ? NT.store.settings().bgm : true; }

  function tone(freq, start, dur, type, vol, dest, slideTo) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(dest || master);
    o.start(start); o.stop(start + dur + 0.02);
  }

  var SE = {
    pon: function (t, lv) { // 正解：ポン（コンボで少し高く）
      var f = 660 * Math.pow(1.06, Math.min(lv || 0, 8));
      tone(f, t, 0.16, 'sine', 0.28, null, f * 1.5);
      tone(f * 2, t, 0.08, 'triangle', 0.06);
    },
    miss: function (t) {
      tone(180, t, 0.22, 'square', 0.07, null, 120);
      tone(150, t + 0.05, 0.2, 'triangle', 0.12, null, 100);
    },
    combo: function (t) {
      tone(784, t, 0.12, 'triangle', 0.14);
      tone(1047, t + 0.08, 0.18, 'triangle', 0.14);
    },
    swap: function (t) { tone(1200, t, 0.05, 'sine', 0.06); },
    tick: function (t) { tone(880, t, 0.08, 'sine', 0.12); },
    go: function (t) { tone(1320, t, 0.2, 'sine', 0.16); },
    end: function (t) {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, t + i * 0.09, 0.3, 'triangle', 0.12); });
    },
    tap: function (t) { tone(520, t, 0.05, 'sine', 0.08); },
    clack: function (t, lv) { // ドミノを置く・線を引く：コトッ
      var f = 300 + Math.min(lv || 0, 30) * 12;
      tone(f, t, 0.06, 'square', 0.05, null, f * 0.7);
      tone(f * 2.4, t, 0.04, 'sine', 0.08);
    },
    fanfare: function (t) {
      [523, 659, 784, 659, 784, 1047].forEach(function (f, i) {
        tone(f, t + i * 0.1, i === 5 ? 0.5 : 0.14, 'triangle', 0.13);
      });
      tone(262, t + 0.5, 0.5, 'sine', 0.12);
    },
    fall: function (t, n) { // ドミノが倒れる：タタタタ…
      var k = Math.max(4, Math.min(n || 8, 24));
      for (var i = 0; i < k; i++) tone(420 - i * 8, t + i * 0.07, 0.05, 'square', 0.045, null, 200);
    },
    sparkle: function (t) {
      [1568, 2093, 2637, 3136, 2637, 3520].forEach(function (f, i) { tone(f, t + i * 0.06, 0.18, 'sine', 0.05); });
    },
    dark: function (t) { tone(330, t, 0.18, 'sine', 0.05, null, 220); },
    undo: function (t) { tone(600, t, 0.08, 'sine', 0.08, null, 400); },
    stamp: function (t) {
      tone(220, t, 0.12, 'sine', 0.25, null, 110);
      tone(1568, t + 0.1, 0.25, 'sine', 0.06);
    }
  };

  NT.sound = {
    play: function (name, arg) {
      if (!seOn()) return;
      var c = ensure();
      if (!c || !SE[name]) return;
      try { SE[name](c.currentTime + 0.005, arg); } catch (e) { /* noop */ }
    },
    bgmStart: function () {
      bgmWanted = true;
      if (!bgmOn()) return;
      var c = ensure();
      if (!c || bgmTimer) return;
      bgmStep = 0;
      bgmNext = c.currentTime + 0.1;
      bgmGain.gain.cancelScheduledValues(c.currentTime);
      bgmGain.gain.setValueAtTime(0.0001, c.currentTime);
      bgmGain.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.6);
      bgmTimer = setInterval(schedule, 60);
      schedule();
    },
    bgmStop: function (keepWanted) {
      if (!keepWanted) bgmWanted = false;
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
      if (ctx && bgmGain) {
        bgmGain.gain.cancelScheduledValues(ctx.currentTime);
        bgmGain.gain.setValueAtTime(bgmGain.gain.value || 0.0001, ctx.currentTime);
        bgmGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      }
    },
    // 設定を変えたとき鳴っている BGM に反映
    refresh: function () {
      if (!bgmOn()) NT.sound.bgmStop(true);
      else if (bgmWanted && !bgmTimer) NT.sound.bgmStart();
    },
    isBgmPlaying: function () { return !!bgmTimer; }
  };

  /* BGM：2小節×4 の短いループ（ペンタトニックの分散和音＋やわらかいベース） */
  var STEP = 60 / 112 / 2; // 8分音符
  var CHORDS = [
    [261.63, 329.63, 392.0],  // C
    [220.0, 261.63, 329.63],  // Am
    [174.61, 220.0, 261.63],  // F
    [196.0, 246.94, 293.66]   // G
  ];
  var PATTERN = [0, 1, 2, 1, 2, 1, 0, 2];
  function schedule() {
    if (!ctx) return;
    while (bgmNext < ctx.currentTime + 0.25) {
      var bar = Math.floor(bgmStep / 8) % CHORDS.length;
      var s = bgmStep % 8;
      var ch = CHORDS[bar];
      var f = ch[PATTERN[s]] * 2;
      tone(f, bgmNext, STEP * 0.9, 'triangle', 0.028, bgmGain);
      if (s === 0 || s === 4) tone(ch[0] / 2, bgmNext, STEP * 3.6, 'sine', 0.05, bgmGain);
      bgmNext += STEP;
      bgmStep = (bgmStep + 1) % (8 * CHORDS.length);
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) { try { ctx.suspend(); } catch (e) { /* noop */ } }
    else { try { ctx.resume(); } catch (e) { /* noop */ } }
  });
})();
