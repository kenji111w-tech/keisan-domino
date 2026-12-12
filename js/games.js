/* ゲームの一覧と「今日のチャレンジ」のつなぎ。
 * 4本は別々のリポジトリ（同じ kenji111w-tech.github.io の下）にある。
 * ページは <script>NT_HERE={repo:'…',depth:n}</script> で自分の場所を知らせる（depth はリポジトリの直下から何階層下か）。 */
(function () {
  'use strict';
  var NT = (window.NT = window.NT || {});

  NT.GAMES = [
    { id: 'stroop', no: '①', title: '逆ストループ', sub: 'いみ？ いろ？ 切りかえて答える', repo: 'nou-tore', path: 'games/stroop.html', ready: true, mode: 'normal', unit: '点' },
    { id: 'memory', no: '②', title: '記憶の部屋', sub: 'へやの 変化を さがす', repo: 'kioku-no-heya', path: '', ready: true, mode: 'normal', unit: '点' },
    { id: 'domino', no: '③', title: '計算ドミノ', sub: '答えが つぎの 問題に', repo: 'keisan-domino', path: '', ready: true, mode: 'normal', unit: '枚', chMul: 50 }, // チャレンジの合計では 1枚＝50点
    { id: 'hitofude', no: '④', title: '一筆書きパズル', sub: 'すべての線を 1回ずつ', repo: 'hitofude', path: '', ready: true, mode: 'normal', unit: '点' }
  ];
  NT.HOME = { repo: 'nou-tore', path: '' };

  var here = window.NT_HERE || { repo: 'nou-tore', depth: 0 };
  function up(n) { var s = ''; for (var i = 0; i < n; i++) s += '../'; return s; }
  /* g（ゲームか NT.HOME）へのリンク。qs は '?challenge=1' など */
  NT.urlFor = function (g, qs) {
    var p = g.path || '';
    var u = g.repo === here.repo ? (up(here.depth) + p) : (up(here.depth + 1) + g.repo + '/' + p);
    if (u === '') u = './';
    return u + (qs || '');
  };
  NT.homeURL = function () { return NT.urlFor(NT.HOME); };

  NT.gameById = function (id) {
    for (var i = 0; i < NT.GAMES.length; i++) if (NT.GAMES[i].id === id) return NT.GAMES[i];
    return null;
  };

  NT.challengeGames = function () {
    return NT.GAMES.filter(function (g) { return g.ready; });
  };

  /* 今日のチャレンジ用の乱数（JSTの日付＋ゲームIDから。同じ日なら誰でも同じ） */
  NT.challengeSeed = function (gameId, date) {
    return NT.hash('atama-challenge|' + (date || NT.today()) + '|' + gameId);
  };

  /* 今日のチャレンジの進みぐあい */
  NT.challengeStatus = function () {
    var games = NT.challengeGames();
    var ch = NT.store.challenge() || { scores: {}, detail: {} };
    var total = 0, done = 0, next = null;
    games.forEach(function (g) {
      if (ch.scores[g.id] !== undefined) { total += ch.scores[g.id] * (g.chMul || 1); done++; }
      else if (!next) next = g;
    });
    return { games: games, scores: ch.scores, detail: ch.detail, total: total, done: done, count: games.length, complete: done === games.length, next: next };
  };
})();
