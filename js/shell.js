/* ゲームの「外まわり」（はじめる前の画面・お手本・カウントダウン・結果画面・むずかしさ）
 * ②③④ で共通。ゲームの中身は各ゲームの js が持つ。 */
(function () {
  'use strict';
  var NT = window.NT;
  var $ = NT.$;

  /* キュッポ工房キット（https://kenji111w-tech.github.io/kit/）。読めなくても何もしないだけ */
  function kyuSay(t) { try { var k = window.KyuppoBrand; if (k && k.say && t) k.say(t); } catch (e) {} }

  NT.shell = function (cfg) {
    var G = {};
    var params = new URLSearchParams(location.search);
    G.isChallenge = params.get('challenge') === '1';
    G.mode = 'normal';
    var LV_MAX = cfg.levelMax || 5;
    var tutTimers = [];

    /* ---------- むずかしさ ---------- */
    G.level = function (mode) {
      return Math.max(1, Math.min(LV_MAX, Math.floor(NT.store.getExtra(cfg.id, 'lv_' + mode, 1)) || 1));
    };
    /* good=上げてよい結果, bad=むずかしすぎた結果（2回続いたら1つ下げる） */
    G.adjustLevel = function (mode, good, bad) {
      var L = G.level(mode), low = NT.store.getExtra(cfg.id, 'low_' + mode, 0) || 0, msg = null;
      if (good && L < LV_MAX) { L++; low = 0; msg = 'むずかしさが Lv.' + L + ' に あがりました'; }
      else if (bad && L > 1) {
        low++;
        if (low >= 2) { L--; low = 0; msg = 'むずかしさを Lv.' + L + ' に もどしました'; }
      } else low = 0;
      NT.store.setExtra(cfg.id, 'lv_' + mode, L);
      NT.store.setExtra(cfg.id, 'low_' + mode, low);
      return msg;
    };
    G.hardOpen = function () { return !!NT.store.getExtra(cfg.id, 'hardOpen', false); };
    G.openHard = function () {
      if (G.hardOpen()) return null;
      NT.store.setExtra(cfg.id, 'hardOpen', true);
      return '上級モードが ひらきました！';
    };
    G.modeLabel = function (m) {
      for (var i = 0; i < cfg.modes.length; i++) if (cfg.modes[i].id === m) return cfg.modes[i].label;
      return m;
    };

    /* ---------- はじめる前の画面 ---------- */
    var ready = $('#scr-ready');
    ready.innerHTML =
      '<div id="other-games-slot"></div>' +
      '<div class="bar"><h1>' + cfg.no + ' ' + NT.esc(cfg.title) + '</h1>' +
      '<button class="iconbtn" id="open-settings" aria-label="せってい（音）">' + NT.icon.speaker + '</button></div>' +
      '<div class="ch-banner" id="ch-banner" hidden></div>' +
      '<div class="hero" id="hero">' + (cfg.hero || '') + '<p>' + NT.esc(cfg.catch || '') + '</p></div>' +
      '<div class="modes" id="modes">' + cfg.modes.map(function (m) {
        return '<button class="mode-btn" data-mode="' + m.id + '" aria-pressed="false">' + NT.esc(m.label) + '<small id="sub-' + m.id + '"></small></button>';
      }).join('') + '</div>' +
      '<div class="info-line"><span id="lv-label"></span><span id="best-label"></span></div>' +
      '<div class="ready-actions"><button class="btn primary wide" id="start">あそぶ</button>' + (cfg.readyExtra || '') + '</div>' +
      '<div class="sub-actions">' +
      '<button class="btn" id="show-tut">' + NT.icon.hand.replace('<svg ', '<svg class="ico" ') + 'あそびかた</button>' +
      '<button class="btn" id="open-records">' + NT.icon.graph + 'きろく</button>' +
      '<button class="btn" id="open-stamps">' + NT.icon.stamp + 'スタンプ</button></div>' +
      '<div id="ch-share"></div>' +
      '<a class="home-link" id="home-link" href="' + NT.esc(NT.homeURL()) + '">ほかの 頭の体操ゲームへ ›</a>';

    $('#modals').innerHTML = NT.settingsHTML() + NT.stampCardHTML() + NT.recordsHTML();
    NT.bindSettings();
    var paintCal = NT.bindStampCard();
    G.openStamps = function () { NT.sound.play('tap'); paintCal(); NT.openModal('stampcard'); };
    G.openRecords = function () { NT.sound.play('tap'); NT.paintRecords(cfg.id, cfg.recordModes || cfg.modes.map(function (m) { return { id: m.id, label: m.label, unit: cfg.unit }; })); NT.openModal('records'); };
    $('#open-settings').addEventListener('click', function () { NT.sound.play('tap'); NT.openModal('settings'); });
    $('#open-stamps').addEventListener('click', G.openStamps);
    $('#open-records').addEventListener('click', G.openRecords);

    G.paintReady = function () {
      var open = G.hardOpen();
      if (G.isChallenge) { G.mode = 'normal'; $('#modes').hidden = true; }
      if (!open && G.mode === 'hard') G.mode = 'normal';
      cfg.modes.forEach(function (m) {
        var b = ready.querySelector('[data-mode="' + m.id + '"]');
        var locked = m.id === 'hard' && !open;
        b.classList.toggle('locked', locked);
        b.setAttribute('aria-disabled', locked ? 'true' : 'false');
        b.setAttribute('aria-pressed', m.id === G.mode ? 'true' : 'false');
        $('#sub-' + m.id).textContent = locked ? m.lockText : m.sub;
      });
      var L = G.level(G.mode);
      $('#lv-label').innerHTML = G.isChallenge ? 'きょうの問題（みんな同じ）' :
        'むずかしさ Lv.' + L + ' <span class="lv-dots" aria-hidden="true">' + new Array(L + 1).join('●') + new Array(LV_MAX - L + 1).join('○') + '</span>';
      var st = NT.store.modeStats(cfg.id, G.mode);
      $('#best-label').textContent = st.best === null ? '' : 'ベスト ' + st.best + cfg.unit;
      if (G.isChallenge) {
        var cs = NT.challengeStatus();
        var b2 = $('#ch-banner');
        b2.hidden = false;
        var mine = cs.scores[cfg.id];
        if (mine !== undefined) {
          b2.innerHTML = '今日のチャレンジ：<b>' + mine + cfg.unit + '</b>で きろくずみ。<br>もう一度 あそべますが、きろくは 1回目です。';
          var txt = NT.challengeShareText();
          $('#ch-share').innerHTML = '<div style="margin-top:12px">' + NT.challengePanelHTML(cfg.id, mine, false, cfg.unit) +
            NT.shareBlockHTML(txt) + '<div class="res-actions">' + NT.challengeNextHTML(cfg.id) + '</div></div>';
          NT.bindShare(txt);
        } else {
          b2.innerHTML = '今日のチャレンジ ' + NT.shortDate(NT.today()) + '（' + cfg.no + '）：きょうの問題は みんな同じです';
        }
      }
      if (cfg.onPaintReady) cfg.onPaintReady(G);
    };
    cfg.modes.forEach(function (m) {
      ready.querySelector('[data-mode="' + m.id + '"]').addEventListener('click', function () {
        if (m.id === 'hard' && !G.hardOpen()) { NT.toast(m.lockText); return; }
        G.mode = m.id; NT.sound.play('tap'); G.paintReady();
      });
    });

    G.show = function (id) {
      ['scr-ready', 'scr-play', 'scr-result'].forEach(function (s) { $('#' + s).hidden = s !== id; });
      window.scrollTo(0, 0);
    };

    /* ---------- お手本 ---------- */
    var tut = document.createElement('div');
    tut.className = 'tut'; tut.id = 'tut'; tut.hidden = true;
    tut.setAttribute('role', 'dialog'); tut.setAttribute('aria-modal', 'true');
    tut.innerHTML = '<div class="tut-box"><div class="tut-head"><h2>あそびかた</h2><button class="btn small" id="tut-skip">とばす</button></div>' +
      '<p class="tut-cap" id="tut-cap"></p><div class="tut-stage" id="tut-stage"></div>' +
      '<div class="tut-actions" id="tut-actions" hidden><button class="btn" id="tut-again">もう一度 見る</button><button class="btn primary" id="tut-start">はじめる</button></div></div>';
    document.body.appendChild(tut);
    G.tutAt = function (ms, fn) { tutTimers.push(setTimeout(fn, ms)); };
    function tutClear() { tutTimers.forEach(clearTimeout); tutTimers = []; }
    G.tutHand = function () {
      var h = document.createElement('div');
      h.className = 'tut-hand'; h.id = 'tut-hand'; h.innerHTML = NT.icon.hand;
      $('#tut-stage').appendChild(h);
      return h;
    };
    /* 手を el の上へ（stage の中の位置） */
    G.moveHand = function (hand, x, y) { hand.style.left = (x - 10) + 'px'; hand.style.top = (y - 8) + 'px'; };
    G.handTo = function (hand, el) {
      var sr = $('#tut-stage').getBoundingClientRect(), r = el.getBoundingClientRect();
      G.moveHand(hand, r.left - sr.left + r.width / 2, r.top - sr.top + r.height / 2);
    };
    G.tutCap = function (html) { $('#tut-cap').innerHTML = html; };
    G.tutDone = function () { $('#tut-actions').hidden = false; };
    function runTut() {
      tutClear();
      $('#tut-actions').hidden = true;
      $('#tut-stage').innerHTML = '';
      cfg.tutorial(G, $('#tut-stage'));
    }
    G.openTutorial = function () { tut.hidden = false; runTut(); kyuSay(cfg.kyuTut); };
    function closeTut() { tutClear(); tut.hidden = true; NT.store.setTutorialSeen(cfg.id, true); if (cfg.onTutorialClose) cfg.onTutorialClose(); }
    $('#tut-again').addEventListener('click', runTut);
    $('#tut-skip').addEventListener('click', closeTut);
    $('#tut-start').addEventListener('click', function () { closeTut(); G.start(); });
    $('#show-tut').addEventListener('click', function () { NT.sound.play('tap'); G.openTutorial(); });

    G.start = function (opts) {
      NT.sound.play('tap');
      cfg.onStart(G.mode, opts || {});
    };
    $('#start').addEventListener('click', function () {
      if (!NT.store.tutorialSeen(cfg.id)) { G.openTutorial(); return; }
      G.start();
    });

    /* ---------- カウントダウン ---------- */
    G.countdown = function (el, alive, done) {
      var n = 3;
      el.hidden = false;
      (function step() {
        if (!alive()) { el.hidden = true; return; }
        if (n === 0) {
          el.innerHTML = '<span style="font-size:56px">スタート</span>';
          NT.sound.play('go');
          setTimeout(function () { el.hidden = true; if (alive()) done(); }, 350);
          return;
        }
        el.innerHTML = '<span>' + n + '</span>';
        NT.sound.play('tick');
        n--;
        setTimeout(step, 550);
      })();
    };

    /* ---------- 結果 ---------- */
    function diffHTML(now, before) {
      if (before === null || before === undefined) return '<b>—</b><em>はじめて</em>';
      var d = now - before;
      var cls = d > 0 ? 'up' : d < 0 ? 'down' : '';
      var arrow = d > 0 ? '▲+' + d : d < 0 ? '▼' + d : '±0';
      return '<b>' + before + '</b><em class="' + cls + '">' + arrow + '</em>';
    }
    /* r = { mode, rec:{score,…}, stats:[[値HTML, 説明, id]], notes:[], shareLines:[], chDetail:{}, extraHTML, modeTag, recordMode } */
    G.finish = function (r) {
      var recMode = r.recordMode || r.mode;
      var hadStamp = !!(NT.store.stamps()[NT.today()] || []).length;
      var cmp = NT.store.recordPlay(cfg.id, recMode, r.rec);
      var notes = (r.notes || []).slice();
      if (r.afterRecord) r.afterRecord(cmp, notes);
      var chFirst = false;
      if (G.isChallenge) chFirst = NT.store.recordChallenge(cfg.id, r.rec.score, r.chDetail || {});
      var el = $('#scr-result');
      var series = NT.store.dailySeries(cfg.id, recMode, 14);
      var h = '<div class="bar"><h1>けっか</h1><button class="iconbtn" id="res-settings" aria-label="せってい（音）">' + NT.icon.speaker + '</button></div>';
      h += '<div class="res-score" id="res-score"><div class="modetag">' + cfg.no + ' ' + NT.esc(cfg.title) + '・' +
        (G.isChallenge ? '今日のチャレンジ' : NT.esc(r.modeTag || G.modeLabel(r.mode))) + '</div>' +
        '<div class="num" id="res-num">' + r.rec.score + '<small>' + cfg.unit + '</small></div>' +
        (r.badgeHTML || '') +
        (cmp.isBest ? '<span class="newbest">ベスト こうしん！</span>' : cmp.firstTime ? '<span class="newbest">はじめての きろく</span>' : '') + '</div>';
      if (r.extraHTML) h += r.extraHTML;
      if (r.stats && r.stats.length) {
        h += '<div class="stats">' + r.stats.map(function (s) {
          return '<div><b' + (s[2] ? ' id="' + s[2] + '"' : '') + '>' + s[0] + '</b><span>' + s[1] + '</span></div>';
        }).join('') + '</div>';
      }
      h += '<div class="cmp" id="res-cmp">' +
        '<div><span>これまでの ベスト</span>' + diffHTML(r.rec.score, cmp.prevBest) + '</div>' +
        '<div><span>前回</span>' + diffHTML(r.rec.score, cmp.prevLast ? cmp.prevLast.score : null) + '</div></div>';
      notes.forEach(function (n) { h += '<div class="notice">' + NT.esc(n) + '</div>'; });
      h += '<div class="panel"><h3>この2週間（日ごとの いちばん いい きろく）</h3><div id="res-graph">' + NT.sparkline(series, { label: '直近14日の記録' }) + '</div></div>';
      var newStamp = !hadStamp;
      h += '<div class="panel stamp-row"><span class="stamp-big' + (newStamp ? ' anim' : '') + '">' + NT.stampSVG(NT.parseDate(NT.today()).d) + '</span>' +
        '<div><p>' + (newStamp ? 'きょうの スタンプを おしました！' : 'きょうの スタンプは おしてあります') + '</p>' +
        '<p style="font-size:15px;color:var(--ink-2)">れんぞく ' + NT.store.streak() + '日</p>' +
        '<button class="btn small" id="res-stamps" style="margin-top:4px">スタンプカード</button></div></div>';
      var shareText;
      if (G.isChallenge) {
        h += NT.challengePanelHTML(cfg.id, r.rec.score, chFirst, cfg.unit);
        shareText = NT.challengeShareText();
      } else {
        var lines = ['あたまの たいそう ' + NT.shortDate(NT.today()), cfg.no + ' ' + cfg.title + '（' + (r.modeTag || G.modeLabel(r.mode)) + '）',
          '🏅 ' + r.rec.score + cfg.unit + (cmp.isBest ? ' ベスト更新！' : '')].concat(r.shareLines || []);
        var u = NT.selfURL(); if (u) lines.push(u);
        shareText = lines.join('\n');
      }
      h += '<div class="panel"><h3>けっかを おくる（問題の中身は 入りません）</h3>' + NT.shareBlockHTML(shareText) +
        '<button class="btn wide card-btn" id="res-card">けっかを 画像で 保存</button></div>';
      h += '<div class="res-actions">' +
        (G.isChallenge ? NT.challengeNextHTML(cfg.id) : '<button class="btn primary" id="again">もう一度</button>') +
        '<button class="btn" id="res-ready">' + (G.isChallenge ? 'もどる' : 'モードを えらぶ') + '</button>' +
        '<a class="btn" href="' + NT.esc(NT.homeURL()) + '">ほかの ゲーム</a></div>';
      el.innerHTML = h;
      NT.bindShare(shareText);
      /* 結果を画像で保存（js/kyu-daily.js：このゲームの中だけで 完結） */
      var KD = window.KyuDaily;
      var cardInfo = {
        game: cfg.title, mode: G.isChallenge ? '今日のチャレンジ' : (r.modeTag || G.modeLabel(r.mode)), date: NT.today(),
        score: r.cardScore != null ? r.cardScore : r.rec.score, unit: r.cardUnit != null ? r.cardUnit : cfg.unit, lines: r.cardLines || [], lineMax: r.lineMax, rank: r.cardRank || null,
        stars: r.cardStars, starMax: r.cardStarMax, newBest: !!(cmp.isBest && !cmp.firstTime), art: r.cardArt, theme: cfg.cardTheme || null
      };
      G.makeCard = function () { return KD ? KD.card(cardInfo) : null; };
      $('#res-card').hidden = !KD;
      $('#res-card').addEventListener('click', function () {
        var c = G.makeCard(); if (!c) return;
        NT.sound.play('tap');
        KD.save(c, ((window.NT_HERE || {}).repo || cfg.id) + '-' + cardInfo.date + '-' + r.rec.score + '.png', cfg.title, cfg.title + ' ' + cardInfo.score + cfg.unit);
      });
      $('#res-stamps').addEventListener('click', G.openStamps);
      $('#res-settings').addEventListener('click', function () { NT.openModal('settings'); });
      var ag = $('#again'); if (ag) ag.addEventListener('click', function () { G.start(r.againOpts); });
      $('#res-ready').addEventListener('click', function () { G.paintReady(); G.show('scr-ready'); });
      G.show('scr-result');
      kyuSay(cmp.isBest && !cmp.firstTime ? 'ベスト こうしん！ すごい！' : (typeof cfg.kyuResult === 'function' ? cfg.kyuResult(r, cmp) : cfg.kyuResult));
      if (newStamp) setTimeout(function () { NT.sound.play('stamp'); }, 350);
      return cmp;
    };

    G.paintReady();
    G.show('scr-ready');
    G.firstTutorial = function () { if (!NT.store.tutorialSeen(cfg.id)) G.openTutorial(); };
    /* 一覧の「▶ チュートリアル」（?tutorial=1）から来たら、最初に お手本 */
    var KB = window.KyuppoBrand = window.KyuppoBrand || {};
    KB.onTutorial = function () { if (tut.hidden) G.openTutorial(); };
    if (params.get('tutorial') === '1') window.addEventListener('load', function () { if (!KB.ready && tut.hidden) G.openTutorial(); });
    return G;
  };
})();
