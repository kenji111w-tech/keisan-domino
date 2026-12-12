/* あたまの たいそう — 共通の土台（日付・乱数・記録の保存）
 * すべて window.NT にぶら下げる。外部ライブラリなし。 */
(function () {
  'use strict';
  var NT = (window.NT = window.NT || {});

  /* ---------- 日付（JST 固定） ---------- */
  function jstParts(d) {
    var t = new Date((d ? d.getTime() : Date.now()) + 9 * 3600 * 1000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), wd: t.getUTCDay() };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  NT.today = function () {
    if (NT._fakeToday) return NT._fakeToday; // テスト用（URL ?today= では変えない）
    var p = jstParts();
    return ymd(p.y, p.m, p.d);
  };
  NT.ymd = ymd;
  NT.parseDate = function (s) {
    var a = String(s).split('-');
    return { y: +a[0], m: +a[1], d: +a[2] };
  };
  // s から n 日ずらした日付文字列
  NT.addDays = function (s, n) {
    var p = NT.parseDate(s);
    var t = new Date(Date.UTC(p.y, p.m - 1, p.d) + n * 86400000);
    return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  };
  NT.shortDate = function (s) {
    var p = NT.parseDate(s);
    return p.m + '/' + p.d;
  };
  NT.isDate = function (s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); };

  /* ---------- シード付き乱数 ---------- */
  NT.hash = function (str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };
  NT.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- 記録の保存 ---------- */
  var KEY = 'atama.v1';
  var HISTORY_MAX = 30;   // 直近のプレイ記録
  var DAILY_DAYS = 90;    // 日ごとの記録を残す日数

  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

  function defaults() {
    return { v: 1, settings: { se: true, bgm: true, cvd: false }, tutorial: {}, games: {}, stamps: {}, challenge: {} };
  }
  function cleanRecord(r) {
    if (!isObj(r) || num(r.score) === null) return null;
    var o = {};
    for (var k in r) {
      if (!Object.prototype.hasOwnProperty.call(r, k)) continue;
      var v = r[k];
      if (typeof v === 'number' && isFinite(v)) o[k] = v;
      else if (typeof v === 'string' && v.length < 40) o[k] = v;
      else if (typeof v === 'boolean') o[k] = v;
    }
    return o;
  }
  function cleanMode(m) {
    var o = { best: null, last: null, plays: 0, daily: {}, history: [] };
    if (!isObj(m)) return o;
    o.best = num(m.best);
    o.last = cleanRecord(m.last);
    o.plays = Math.max(0, Math.floor(num(m.plays) || 0));
    if (isObj(m.daily)) {
      for (var d in m.daily) if (NT.isDate(d) && num(m.daily[d]) !== null) o.daily[d] = m.daily[d];
    }
    if (Array.isArray(m.history)) {
      o.history = m.history.map(cleanRecord).filter(Boolean).slice(-HISTORY_MAX);
    }
    return o;
  }
  function cleanGame(g) {
    var o = { modes: {}, extra: {} };
    if (!isObj(g)) return o;
    if (isObj(g.modes)) for (var k in g.modes) o.modes[k] = cleanMode(g.modes[k]);
    if (isObj(g.extra)) {
      for (var e in g.extra) {
        var v = g.extra[e];
        if (typeof v === 'number' && isFinite(v)) o.extra[e] = v;
        else if (typeof v === 'boolean' || typeof v === 'string') o.extra[e] = v;
      }
    }
    return o;
  }
  function sanitize(d) {
    var out = defaults();
    if (!isObj(d)) return out;
    if (isObj(d.settings)) {
      out.settings.se = d.settings.se !== false;
      out.settings.bgm = d.settings.bgm !== false;
      out.settings.cvd = d.settings.cvd === true; // 色の見分けサポート（初期オフ）
    }
    if (isObj(d.tutorial)) for (var t in d.tutorial) out.tutorial[t] = !!d.tutorial[t];
    if (isObj(d.games)) for (var id in d.games) out.games[id] = cleanGame(d.games[id]);
    if (isObj(d.stamps)) {
      for (var s in d.stamps) {
        if (NT.isDate(s) && Array.isArray(d.stamps[s])) {
          out.stamps[s] = d.stamps[s].filter(function (x) { return typeof x === 'string'; });
        }
      }
    }
    if (isObj(d.challenge)) {
      for (var c in d.challenge) {
        var ch = d.challenge[c];
        if (!NT.isDate(c) || !isObj(ch) || !isObj(ch.scores)) continue;
        var sc = {};
        for (var g in ch.scores) if (num(ch.scores[g]) !== null) sc[g] = ch.scores[g];
        var extra = {};
        if (isObj(ch.detail)) {
          for (var g2 in ch.detail) { var r = cleanRecord(ch.detail[g2]); if (r) extra[g2] = r; }
        }
        out.challenge[c] = { scores: sc, detail: extra };
      }
    }
    return out;
  }

  var data = null;
  var lsOK = true;
  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { lsOK = false; }
    var parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    }
    data = sanitize(parsed);
  }
  function save() {
    if (!lsOK) return false;
    try { window.localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) { return false; }
  }
  load();

  function game(id) {
    if (!data.games[id]) data.games[id] = cleanGame(null);
    return data.games[id];
  }
  function mode(id, m) {
    var g = game(id);
    if (!g.modes[m]) g.modes[m] = cleanMode(null);
    return g.modes[m];
  }

  NT.store = {
    reload: load,
    save: save,
    available: function () { return lsOK; },
    settings: function () { return data.settings; },
    setSetting: function (k, v) { data.settings[k] = !!v; save(); },
    tutorialSeen: function (id) { return !!data.tutorial[id]; },
    setTutorialSeen: function (id, v) { data.tutorial[id] = v !== false; save(); },
    resetTutorials: function () { data.tutorial = {}; save(); },
    getExtra: function (id, k, def) {
      var v = game(id).extra[k];
      return v === undefined ? def : v;
    },
    setExtra: function (id, k, v) { game(id).extra[k] = v; save(); },
    modeStats: function (id, m) { return mode(id, m); },
    /* 1プレイぶんを記録。比較のため記録前のベスト・前回を返す */
    recordPlay: function (id, m, rec) {
      var st = mode(id, m);
      var today = NT.today();
      var r = cleanRecord(Object.assign({ d: today }, rec));
      var before = { best: st.best, last: st.last };
      st.plays += 1;
      st.last = r;
      var isBest = st.best === null || r.score > st.best;
      if (isBest) st.best = r.score;
      if (st.daily[today] === undefined || r.score > st.daily[today]) st.daily[today] = r.score;
      st.history.push(r);
      if (st.history.length > HISTORY_MAX) st.history = st.history.slice(-HISTORY_MAX);
      var cutoff = NT.addDays(today, -DAILY_DAYS);
      for (var d in st.daily) if (d < cutoff) delete st.daily[d];
      NT.store.stamp(id, true);
      save();
      return { prevBest: before.best, prevLast: before.last, isBest: isBest && before.best !== null, firstTime: before.best === null };
    },
    /* 直近 n 日ぶんの日ごとの最高点（遊んでいない日は null） */
    dailySeries: function (id, m, n) {
      var st = mode(id, m);
      var today = NT.today();
      var out = [];
      for (var i = n - 1; i >= 0; i--) {
        var d = NT.addDays(today, -i);
        out.push({ d: d, v: st.daily[d] === undefined ? null : st.daily[d] });
      }
      return out;
    },
    stamp: function (id, noSave) {
      var t = NT.today();
      if (!data.stamps[t]) data.stamps[t] = [];
      if (data.stamps[t].indexOf(id) < 0) data.stamps[t].push(id);
      if (!noSave) save();
    },
    stamps: function () { return data.stamps; },
    streak: function () {
      var d = NT.today(), n = 0;
      if (!data.stamps[d]) d = NT.addDays(d, -1); // 今日まだでも昨日まで続いていれば数える
      while (data.stamps[d] && data.stamps[d].length) { n++; d = NT.addDays(d, -1); }
      return n;
    },
    challenge: function (date) { return data.challenge[date || NT.today()] || null; },
    recordChallenge: function (id, score, detail) {
      var t = NT.today();
      if (!data.challenge[t]) data.challenge[t] = { scores: {}, detail: {} };
      var ch = data.challenge[t];
      var first = ch.scores[id] === undefined;
      if (first) { // 1日1回目の点を公式記録にする
        ch.scores[id] = score;
        var r = cleanRecord(Object.assign({ score: score }, detail || {}));
        if (r) ch.detail[id] = r;
        save();
      }
      return first;
    },
    clearAll: function () {
      data = defaults();
      try { window.localStorage.removeItem(KEY); } catch (e) { /* noop */ }
      save();
    },
    _raw: function () { return data; }
  };
})();
