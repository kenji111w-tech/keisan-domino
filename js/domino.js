/* ③ 計算ドミノ */
(function () {
  'use strict';
  var $ = NT.$;
  var GAME = 'domino';
  /* 仮決めの数字 */
  var LIMIT = { normal: { start: 10000, step: 250, min: 4000 }, hard: { start: 8000, step: 200, min: 3000 } }; // 1問の制限時間
  var STAGE_MID = 6, STAGE_LATE = 14;   // この枚数から 中盤（×・2桁）／終盤（÷）
  var LV_SHIFT = 3;                      // Lv が1上がるごとに 3枚ぶん先の問題から
  var HARD_SHIFT = 10;                   // 上級は 10枚ぶん先から
  var LIVES = 1;                         // 1回だけ耐える
  var HARD_OPEN = 20;                    // ふつうで20枚 並べると上級
  var COLORS = ['#1f2a44', '#D55E00', '#0072B2', '#009E73', '#7b4ea3', '#b8860b', '#c2185b'];
  var COLOR_NAMES = ['こん', 'オレンジ', 'あお', 'みどり', 'むらさき', 'こがね', 'べに'];

  /* ---------- 問題を作る（答えは かならず 0〜99、行きづまらない） ---------- */
  function stageOf(k) { return k < STAGE_MID ? 0 : k < STAGE_LATE ? 1 : 2; }
  function candidates(v, stage) {
    var out = [], b;
    var addMax = stage === 0 ? 9 : 20, maxAns = stage === 0 ? 20 : 99;
    for (b = 1; b <= addMax; b++) {
      if (v + b <= maxAns) out.push({ op: '+', b: b, ans: v + b });
      if (v - b >= 0) out.push({ op: '−', b: b, ans: v - b });
    }
    if (stage >= 1 && v >= 2) for (b = 2; b <= 9; b++) if (v * b <= 99) out.push({ op: '×', b: b, ans: v * b });
    if (stage >= 2 && v >= 4) for (b = 2; b <= 9; b++) if (v % b === 0 && v / b >= 1) out.push({ op: '÷', b: b, ans: v / b });
    return out;
  }
  /* v から次の問題を1つ。k はこれまでに並べた枚数（＋ずらし） */
  function nextProblem(rng, v, k, prevOp) {
    var stage = stageOf(k);
    if (stage === 0 && v > 20) stage = 1; // 念のため（序盤は20までの数）
    var cs = candidates(v, stage);
    // 演算ごとの重み：新しい計算を多めに、数が大きすぎ・小さすぎなら戻す方向へ
    var w = { '+': 1, '−': 1, '×': stage >= 1 ? 1.2 : 0, '÷': stage >= 2 ? 1.6 : 0 };
    if (v >= 60) { w['+'] = 0.3; w['×'] = 0.2; w['−'] = 1.4; }
    if (v <= 5) { w['−'] = 0.4; w['+'] = 1.4; }
    if (prevOp && w[prevOp]) w[prevOp] *= 0.5;
    var ops = {};
    cs.forEach(function (c) { (ops[c.op] = ops[c.op] || []).push(c); });
    var keys = Object.keys(ops).filter(function (o) { return w[o] > 0; });
    if (!keys.length) keys = Object.keys(ops);
    var tot = 0; keys.forEach(function (o) { tot += w[o] || 0.1; });
    var r = rng() * tot, op = keys[keys.length - 1];
    for (var i = 0; i < keys.length; i++) { r -= (w[keys[i]] || 0.1); if (r < 0) { op = keys[i]; break; } }
    var list = ops[op];
    // 中盤からは 2桁の数も混ぜる（＋−で10以上を選びやすく）
    if ((op === '+' || op === '−') && stage >= 1 && rng() < 0.45) {
      var big = list.filter(function (c) { return c.b >= 10; });
      if (big.length) list = big;
    }
    var c = list[Math.floor(rng() * list.length)];
    return { a: v, op: c.op, b: c.b, ans: c.ans, stage: stage };
  }
  function limitFor(mode, n) {
    var L = LIMIT[mode];
    return Math.max(L.min, L.start - L.step * n);
  }

  /* ---------- ドミノ1枚 ---------- */
  function tileHTML(p, idx, extraCls) {
    var col = COLORS[Math.floor(idx / 10) % COLORS.length];
    return '<div class="tile' + (extraCls ? ' ' + extraCls : '') + '" style="--c:' + col + '" data-i="' + idx + '">' +
      '<span class="t-q">' + p.a + p.op + p.b + '</span><span class="t-a">' + p.ans + '</span>' +
      (idx % 10 === 9 ? '<span class="t-n">' + (idx + 1) + '</span>' : '') + '</div>';
  }

  /* ---------- 状態 ---------- */
  var S = null;
  var G = NT.shell({
    id: GAME, no: '③', title: '計算ドミノ', unit: '枚',
    catch: '答えが つぎの 問題の 最初の数に。どこまで ならぶかな？',
    kyuTut: '答えが つぎの 問題の 最初の数に なるよ',
    kyuResult: 'おつかれさま！ 計算、ばっちり つながったね',
    hero: '<div class="hero-row" aria-hidden="true">' + [{ a: 7, op: '+', b: 5, ans: 12 }, { a: 12, op: '−', b: 4, ans: 8 }, { a: 8, op: '×', b: 3, ans: 24 }, { a: 24, op: '÷', b: 6, ans: 4 }]
      .map(function (p, i) { return tileHTML(p, i * 10); }).join('') + '</div>',
    modes: [
      { id: 'normal', label: 'ふつう', sub: '1けたの たし算から' },
      { id: 'hard', label: '上級', sub: 'かけ算から・時間みじかめ', lockText: 'ふつうで ' + HARD_OPEN + '枚 ならべると ひらく' }
    ],
    onStart: start,
    tutorial: tutorial
  });

  // キーパッド
  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
  function padHTML() {
    return KEYS.map(function (k) {
      var label = k === 'C' ? 'けす' : k === 'OK' ? 'けってい' : k;
      return '<button class="key' + (k === 'C' || k === 'OK' ? ' fn' : '') + '" data-k="' + k + '" aria-label="' + label + '">' + label + '</button>';
    }).join('');
  }
  $('#pad').innerHTML = padHTML();

  function start() {
    var mode = G.mode;
    var L = G.isChallenge ? 2 : G.level(mode);
    var rng = G.isChallenge ? NT.rng(NT.challengeSeed(GAME)) : NT.rng((Math.random() * 4294967296) >>> 0);
    var shift = (L - 1) * LV_SHIFT + (mode === 'hard' ? HARD_SHIFT : 0);
    S = { mode: mode, level: L, rng: rng, shift: shift, n: 0, lives: LIVES, placed: [], input: '', times: [], phase: 'count', timers: [], misses: 0 };
    S.v = 1 + Math.floor(rng() * 9);
    $('#row').innerHTML = '';
    $('#count').textContent = '0';
    paintLives();
    $('#qline').innerHTML = '';
    G.show('scr-play');
    var my = S;
    G.countdown($('#countdown'), function () { return S === my; }, function () {
      NT.sound.bgmStart();
      ask();
    });
  }
  function later(ms, fn) { var my = S; S.timers.push(setTimeout(function () { if (S === my) fn(); }, ms)); }
  function paintLives() {
    $('#lives').innerHTML = '<span class="life' + (S.lives > 0 ? '' : ' lost') + '" aria-label="ライフ ' + S.lives + '">' +
      '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 56S6 40 6 22a13 13 0 0126-4 13 13 0 0126 4c0 18-26 34-26 34z"/></svg></span>';
  }
  function ask() {
    S.p = nextProblem(S.rng, S.v, S.n + S.shift, S.p && S.p.op);
    S.input = '';
    S.phase = 'ask';
    S.limit = limitFor(S.mode, S.n);
    S.askAt = performance.now();
    paintQ();
    loop();
  }
  function paintQ() {
    var p = S.p;
    $('#qline').innerHTML = '<span class="qa">' + p.a + '</span><span class="qop">' + p.op + '</span><span class="qb">' + p.b + '</span><span class="qeq">=</span>' +
      '<span class="qin' + (S.input ? '' : ' empty') + '" id="qin">' + (S.input || '?') + '</span>';
  }
  var raf = 0;
  function loop() {
    cancelAnimationFrame(raf);
    var my = S;
    (function f() {
      if (S !== my || S.phase !== 'ask') return;
      var el = performance.now() - S.askAt;
      var r = Math.max(0, 1 - el / S.limit);
      $('#qtime').style.transform = 'scaleX(' + r.toFixed(3) + ')';
      $('#qbar').classList.toggle('low', r < 0.3);
      $('#qsec').textContent = (Math.max(0, S.limit - el) / 1000).toFixed(1);
      if (r <= 0) { miss(true); return; }
      raf = requestAnimationFrame(f);
    })();
  }
  function key(k) {
    if (!S || S.phase !== 'ask') return;
    var want = String(S.p.ans);
    if (k === 'C') { S.input = ''; NT.sound.play('tap'); paintQ(); return; }
    if (k === 'OK') { if (S.input) judge(); return; }
    if (S.input.length >= 2) return;
    if (S.input === '0') S.input = '';
    S.input += k;
    NT.sound.play('tap');
    paintQ();
    if (S.input.length >= want.length) judge(); // 桁数がそろったら自動で判定
  }
  function judge() {
    var t = performance.now() - S.askAt;
    if (+S.input === S.p.ans) {
      S.phase = 'ok';
      S.times.push(t);
      var p = S.p;
      S.placed.push(p);
      S.n++;
      S.v = p.ans;
      $('#count').textContent = S.n;
      var row = $('#row');
      row.insertAdjacentHTML('beforeend', tileHTML(p, S.n - 1, 'new'));
      row.scrollLeft = row.scrollWidth;
      $('#qin').classList.add('ok');
      if (S.n % 10 === 0) {
        NT.sound.play('fanfare');
        var col = COLOR_NAMES[Math.floor(S.n / 10) % COLORS.length];
        flash(S.n + '枚！ ' + col + 'いろの ドミノに かわるよ', 'big');
        $('#scr-play').classList.remove('milestone'); void $('#scr-play').offsetWidth; $('#scr-play').classList.add('milestone');
      } else NT.sound.play('clack', S.n);
      later(S.n % 10 === 0 ? 700 : 260, ask);
    } else {
      miss(false);
    }
  }
  function miss(timeout) {
    S.phase = 'miss';
    cancelAnimationFrame(raf);
    S.misses++;
    var play = $('#scr-play');
    play.classList.remove('shake'); void play.offsetWidth; play.classList.add('shake');
    NT.sound.play('miss');
    $('#qline').innerHTML = '<span class="qa">' + S.p.a + '</span><span class="qop">' + S.p.op + '</span><span class="qb">' + S.p.b + '</span><span class="qeq">=</span><span class="qin ans">' + S.p.ans + '</span>';
    if (S.lives > 0) {
      S.lives--;
      paintLives();
      $('#lives .life').classList.add('break');
      flash((timeout ? '時間ぎれ！' : 'おしい！') + ' ライフで セーフ。こたえは ' + S.p.ans, 'warn');
      var rowEl = $('#row');
      rowEl.classList.remove('wobble'); void rowEl.offsetWidth; rowEl.classList.add('wobble');
      S.v = S.p.ans; // 正しい答えから つづける
      later(1600, ask);
    } else {
      flash(timeout ? '時間ぎれ… ドミノが たおれる！' : 'まちがい… ドミノが たおれる！', 'warn');
      later(500, topple);
    }
  }
  function flash(text, cls) {
    var f = $('#flash');
    f.className = 'flash ' + (cls || ''); f.textContent = text;
    void f.offsetWidth; f.classList.add('show');
  }
  /* 倒れる：左から順に 連鎖して倒れる */
  function topple() {
    S.phase = 'fall';
    var tiles = [].slice.call(document.querySelectorAll('#row .tile'));
    var row = $('#row');
    row.scrollLeft = 0;
    row.classList.add('falling');
    var step = tiles.length > 30 ? 40 : 70;
    tiles.forEach(function (t, i) {
      later(i * step, function () {
        t.classList.add('fall');
        // 倒れている所が見えるように 追いかける
        if (t.offsetLeft - row.scrollLeft > row.clientWidth * 0.6) row.scrollLeft = t.offsetLeft - row.clientWidth * 0.4;
      });
    });
    NT.sound.play('fall', tiles.length);
    later(tiles.length * step + 900, finish);
  }

  $('#pad').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.key');
    if (!b) return;
    e.preventDefault();
    b.classList.add('down'); setTimeout(function () { b.classList.remove('down'); }, 120);
    key(b.getAttribute('data-k'));
  });
  $('#pad').addEventListener('click', function (e) {
    if (e.detail !== 0) return;
    var b = e.target.closest('.key');
    if (b) key(b.getAttribute('data-k'));
  });
  // PC：キーボードの数字でも
  document.addEventListener('keydown', function (e) {
    if (!S || S.phase !== 'ask' || $('#scr-play').hidden) return;
    if (/^[0-9]$/.test(e.key)) key(e.key);
    else if (e.key === 'Backspace' || e.key === 'Escape') key('C');
    else if (e.key === 'Enter') key('OK');
  });

  function stop() {
    if (!S) return;
    S.timers.forEach(clearTimeout);
    cancelAnimationFrame(raf);
    S = null;
    NT.sound.bgmStop();
  }
  $('#quit').addEventListener('click', function () {
    stop();
    $('#countdown').hidden = true;
    G.paintReady(); G.show('scr-ready');
  });
  // 画面を離れていた間は 時間を止める
  var hiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (!S || S.phase !== 'ask') return;
    if (document.hidden) hiddenAt = performance.now();
    else if (hiddenAt) { S.askAt += performance.now() - hiddenAt; hiddenAt = 0; }
  });

  function finish() {
    var my = S;
    stop();
    NT.sound.play('end');
    var avg = my.times.length ? my.times.reduce(function (a, b) { return a + b; }, 0) / my.times.length : 0;
    var maxV = my.placed.reduce(function (m, p) { return Math.max(m, p.ans); }, 0);
    var hardOps = my.placed.filter(function (p) { return p.op === '×' || p.op === '÷'; }).length;
    var rec = { score: my.n, avg: Math.round(avg), max: maxV, md: hardOps, lv: my.level };
    var notes = [];
    if (!G.isChallenge) {
      var goal = 12 + 4 * my.level;
      var m = G.adjustLevel(my.mode, my.n >= goal, my.n < 5);
      if (m) notes.push(m);
    }
    if (my.mode === 'normal' && my.n >= HARD_OPEN) { var o = G.openHard(); if (o) notes.push(o); }
    var rowHTML = my.placed.length ? my.placed.map(function (p, i) { return tileHTML(p, i); }).join('') : '<p class="empty-row">まだ 1枚も ならんで いません</p>';
    G.finish({
      mode: my.mode, rec: rec, notes: notes,
      modeTag: G.modeLabel(my.mode) + ' Lv.' + my.level,
      extraHTML: '<div class="panel"><h3>ならべた ドミノ（よこに スクロール）</h3><div class="row res-row" id="res-row" tabindex="0">' + rowHTML + '</div></div>',
      stats: [[(avg / 1000).toFixed(1) + '<small>秒</small>', '平均 回答時間', 'res-avg'], [hardOps + '<small>回</small>', '× ÷ の 問題'], [maxV, 'いちばん 大きい 答え']],
      shareLines: ['🁢 ' + new Array(Math.min(10, Math.ceil(my.n / 5)) + 1).join('▮') + ' ' + my.n + '枚ならべた', '⏱ 平均 ' + (avg / 1000).toFixed(1) + '秒'],
      cardLines: [my.n + '枚 ならべた', '平均 回答時間 ' + (avg / 1000).toFixed(1) + '秒', '× ÷ の 問題 ' + hardOps + '回・いちばん 大きい 答え ' + maxV],
      chDetail: {}
    });
  }

  /* ---------- お手本 ---------- */
  function tutorial(G, stage) {
    stage.innerHTML = '<div class="row tut-row" id="tut-row"></div><div class="qline" id="tut-q"></div><div class="pad tut-pad" id="tut-pad">' + padHTML() + '</div>';
    var hand = G.tutHand();
    var steps = [{ a: 3, op: '+', b: 4, ans: 7 }, { a: 7, op: '−', b: 2, ans: 5 }];
    function showQ(p, input) {
      $('#tut-q').innerHTML = '<span class="qa">' + p.a + '</span><span class="qop">' + p.op + '</span><span class="qb">' + p.b + '</span><span class="qeq">=</span><span class="qin' + (input ? ' ok' : ' empty') + '">' + (input || '?') + '</span>';
    }
    function press(k, at) {
      G.tutAt(at, function () { G.handTo(hand, $('#tut-pad [data-k="' + k + '"]')); });
      G.tutAt(at + 800, function () { hand.classList.add('tap'); var b = $('#tut-pad [data-k="' + k + '"]'); b.classList.add('down'); NT.sound.play('tap'); setTimeout(function () { b.classList.remove('down'); }, 150); });
      G.tutAt(at + 1000, function () { hand.classList.remove('tap'); });
    }
    showQ(steps[0]);
    G.tutCap('けいさんの 答えを <em>数字の ボタン</em>で');
    press('7', 600);
    G.tutAt(1700, function () { showQ(steps[0], '7'); NT.sound.play('clack', 1); $('#tut-row').innerHTML = tileHTML(steps[0], 0, 'new'); G.tutCap('せいかいで ドミノが 1枚 ならぶ'); });
    G.tutAt(3200, function () { showQ(steps[1]); G.tutCap('答えの <em>7</em> が つぎの 問題の 最初の数に！'); });
    press('5', 4300);
    G.tutAt(5400, function () { showQ(steps[1], '5'); NT.sound.play('clack', 2); $('#tut-row').innerHTML = tileHTML(steps[0], 0) + tileHTML(steps[1], 1, 'new'); });
    G.tutAt(6400, function () {
      G.tutCap('けたが そろうと 自動で 答え合わせ。<br>まちがいは 1回まで セーフ、2回目で たおれる！');
      G.tutDone();
    });
  }

  G.firstTutorial();

  // テスト・確認用（遊びには影響しない）
  window.__domino = {
    G: G,
    nextProblem: function (seed) { var r = NT.rng(seed); return function (v, k, prev) { return nextProblem(r, v, k, prev); }; },
    chain: function (seed, steps, shift) {
      var r = NT.rng(seed), v = 1 + Math.floor(r() * 9), out = [], prev = null;
      for (var i = 0; i < steps; i++) { var p = nextProblem(r, v, i + (shift || 0), prev); out.push(p); v = p.ans; prev = p.op; }
      return out;
    },
    limitFor: limitFor,
    question: function () { return S && S.p ? { a: S.p.a, op: S.p.op, b: S.p.b, ans: S.p.ans, stage: S.p.stage, limit: S.limit, n: S.n } : null; },
    phase: function () { return S ? S.phase : null; },
    lives: function () { return S ? S.lives : null; }
  };
})();
