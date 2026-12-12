"""③ 計算ドミノの通しテスト（Playwright / python）
使い方:  python3 tests/test_domino.py [--no-shots] [名前の一部]"""
import json
import sys
import time

from playwright.sync_api import sync_playwright
from helpers import (BROKEN, NO_STORAGE, check, new_page, no_health_words, no_overflow, page_errors, pwa_checks,
                     shot, start_server, stored, summary)

R = "keisan-domino/"


def q(pg):
    return pg.evaluate("__domino.question()")


def wait_ask(pg, n=None, timeout=12000):
    if n is None:
        pg.wait_for_function("__domino.phase()==='ask'", timeout=timeout)
    else:
        pg.wait_for_function("__domino.phase()==='ask' && __domino.question().n===%d" % n, timeout=timeout)


def press(pg, k, how="dispatch"):
    loc = pg.locator('#pad [data-k="%s"]' % k)
    if how == "tap":
        loc.tap()
    elif how == "click":
        loc.click()
    else:
        loc.dispatch_event("pointerdown")


def type_answer(pg, value, how="dispatch"):
    for ch in str(value):
        press(pg, ch, how)


def correct(pg, how="dispatch"):
    wait_ask(pg)
    cur = q(pg)
    type_answer(pg, cur["ans"], how)
    pg.wait_for_function("__domino.question() && __domino.question().n===%d" % (cur["n"] + 1), timeout=5000)
    return cur


def wrong(pg):
    wait_ask(pg)
    cur = q(pg)
    bad = (cur["ans"] + 1) % 100
    if len(str(bad)) != len(str(cur["ans"])):
        bad = 0 if cur["ans"] != 0 else 1
        if len(str(cur["ans"])) == 2:
            bad = cur["ans"] - 1 if cur["ans"] > 10 else 11
    type_answer(pg, bad)
    if len(str(bad)) < len(str(cur["ans"])):
        press(pg, "OK")
    return cur


def test_first_play(browser, base):
    print("[1] お手本 → プレイ → ライフ → 倒れる → 結果")
    ctx, pg = new_page(browser, base)
    pg.goto(base + R)
    check("最初の1回は お手本", pg.is_visible("#tut"))
    pg.wait_for_selector("#tut-actions:not([hidden])", timeout=12000)
    check("お手本：答えが次の最初の数に（ドミノ2枚）", pg.locator("#tut-row .tile").count() == 2)
    check("健康効果をうたう言葉がない", no_health_words(pg.inner_text("body")))
    pg.click("#tut-start")
    wait_ask(pg)
    c1 = q(pg)
    check("1問目：1けたの たし算・ひき算", c1["op"] in "+−" and c1["a"] < 10 and c1["b"] < 10 and c1["limit"] == 10000, c1)
    prev = correct(pg, "tap")
    check("正解でドミノが1枚", pg.locator("#row .tile").count() == 1 and pg.inner_text("#count") == "1")
    wait_ask(pg)
    check("答えが次の最初の数", q(pg)["a"] == prev["ans"], (prev, q(pg)))
    # 桁数がそろったら自動判定：2桁の答えのとき1桁目では判定しない
    for i in range(2, 13):
        cur = correct(pg, "click" if i == 2 else "dispatch")
        if i == 11:
            pg.wait_for_timeout(300)
            shot(pg, "domino-play.png")
    wait_ask(pg)
    lim = q(pg)["limit"]
    check("制限時間が少しずつ短く（13枚目 7秒）", lim == 7000, lim)
    check("10枚で色が変わる", pg.evaluate("getComputedStyle(document.querySelectorAll('#row .tile')[10]).getPropertyValue('--c')") != pg.evaluate("getComputedStyle(document.querySelectorAll('#row .tile')[0]).getPropertyValue('--c')"))
    # ライフ：1回目のまちがいは セーフ
    cur = wrong(pg)
    pg.wait_for_timeout(200)
    check("1回目のまちがい：ライフで セーフ（答えを見せる）", pg.evaluate("__domino.lives()") == 0 and "ライフで セーフ" in pg.inner_text("#flash") and str(cur["ans"]) in pg.inner_text("#qline"))
    wait_ask(pg)
    check("正しい答えから つづく", q(pg)["a"] == cur["ans"])
    # 桁数自動判定の確認：答えが2桁のときは1文字では判定されない
    for i in range(30):
        cur = q(pg)
        if len(str(cur["ans"])) == 2:
            press(pg, str(cur["ans"])[0])
            pg.wait_for_timeout(100)
            check("2桁の答えは1文字目では判定しない", pg.evaluate("__domino.phase()") == "ask")
            press(pg, "C")
            break
        correct(pg)
    n_before = int(pg.inner_text("#count"))
    wrong(pg)
    pg.wait_for_function("__domino.phase()==='fall'", timeout=5000)
    pg.wait_for_timeout(min(700, 70 * n_before // 2))
    shot(pg, "domino-fall.png")
    check("2回目のまちがいで 連鎖して倒れる", pg.locator("#row .tile.fall").count() >= 1)
    pg.wait_for_selector("#scr-result:not([hidden])", timeout=15000)
    check("結果：並べた枚数がスコア", pg.inner_text("#res-num").startswith(str(n_before)))
    rr = pg.evaluate("(function(){var r=document.querySelector('#res-row');return {n:r.querySelectorAll('.tile').length,sw:r.scrollWidth,cw:r.clientWidth,ox:getComputedStyle(r).overflowX};})()")
    check("結果でドミノの列を横スクロール", rr["n"] == n_before and rr["sw"] > rr["cw"] and rr["ox"] == "auto", rr)
    pg.evaluate("document.querySelector('#res-row').scrollIntoView({block:'center'}); document.querySelector('#res-row').scrollLeft=200")
    pg.wait_for_timeout(400)
    shot(pg, "domino-result-row.png")
    st = stored(pg)
    m = st["games"]["domino"]["modes"]["normal"]
    check("記録（ベスト・前回）", m["best"] == n_before and m["last"]["score"] == n_before)
    check("スタンプ（共有）", "domino" in st["stamps"].get(pg.evaluate("NT.today()"), []))
    res = pg.inner_text("#scr-result")
    check("Lv.1 で16枚以上ならむずかしさ上がる", ("Lv.2 に あがりました" in res) == (n_before >= 16), n_before)
    text = pg.inner_text("#share-text")
    check("共有文（ネタバレなし）", "計算ドミノ" in text and ("%d枚" % n_before) in text and "=" not in text and "+" not in text, text)
    ctx.close()


def test_generation(browser, base):
    print("[2] 生成のきまり（0〜99・行きづまらない 1000回）")
    ctx, pg = new_page(browser, base, storage=json.dumps({"tutorial": {"domino": True}}))
    pg.goto(base + R)
    r = pg.evaluate("""(function(){
      var bad=[], ops={'+':0,'−':0,'×':0,'÷':0}, firstMul=1e9, firstDiv=1e9, two=0;
      for (var t=0;t<1000;t++){
        var shift=(t%5)*3 + (t%7===0?10:0);
        var ch=__domino.chain(t*7919+1, 60, shift), v=ch[0].a;
        for (var i=0;i<ch.length;i++){ var p=ch[i], k=i+shift;
          if(p.a!==v) bad.push(['chain',t,i]);
          var a = p.op==='+'?p.a+p.b : p.op==='−'?p.a-p.b : p.op==='×'?p.a*p.b : p.a/p.b;
          if(a!==p.ans || !(a>=0 && a<=99) || Math.floor(a)!==a) bad.push(['ans',t,i,p]);
          if(k<6 && (p.op==='×'||p.op==='÷'||p.b>9||p.ans>20)) bad.push(['early',t,i,p]);
          if(k<14 && p.op==='÷') bad.push(['div-early',t,i,p]);
          if(p.op==='÷' && (p.b<2 || p.a%p.b)) bad.push(['div',t,i,p]);
          if(p.op==='×' && p.b<2) bad.push(['mul',t,i,p]);
          ops[p.op]++; if(p.op==='×') firstMul=Math.min(firstMul,k); if(p.op==='÷') firstDiv=Math.min(firstDiv,k);
          if(p.b>=10) two++;
          v=p.ans; }
      }
      // どの数からでも 次の問題が作れる（全段階）
      var f=__domino.nextProblem(42);
      for (var v2=0; v2<=99; v2++) for (var k2 of [0,8,20]) { if (k2===0 && v2>20) continue; var p2=f(v2,k2,null); if(!p2||p2.a!==v2) bad.push(['stuck',v2,k2]); }
      return {nbad:bad.length,bad:bad.slice(0,4),ops:ops,firstMul:firstMul,firstDiv:firstDiv,two:two};})()""")
    check("答えはいつも 0〜99・÷は割り切れる・序盤は1桁＋−（1000回×60問）", r["nbad"] == 0, r)
    check("×は中盤（6枚目）から・÷は終盤（14枚目）から", r["firstMul"] == 6 and r["firstDiv"] == 14, r)
    check("4つの計算と2桁の数が出る", all(v > 1000 for v in r["ops"].values()) and r["two"] > 1000, r)
    lim = pg.evaluate("[0,10,30,100].map(n=>__domino.limitFor('normal',n)).concat([0,100].map(n=>__domino.limitFor('hard',n)))")
    check("制限時間 10秒→下限4秒（上級 8秒→3秒）", lim == [10000, 7500, 4000, 4000, 8000, 3000], lim)
    ctx.close()


def test_levels_hard(browser, base):
    print("[3] むずかしさ・上級")
    seed = {"tutorial": {"domino": True}, "settings": {"se": False, "bgm": False},
            "games": {"domino": {"modes": {"normal": {"best": 25, "last": {"score": 18}, "plays": 3, "daily": {}, "history": []}}, "extra": {"hardOpen": True, "lv_normal": 3}}}}
    ctx, pg = new_page(browser, base, storage=json.dumps(seed))
    pg.goto(base + R)
    check("Lv.3 表示・ベスト25枚", "Lv.3" in pg.inner_text("#lv-label") and "25枚" in pg.inner_text("#best-label"))
    pg.click("#start")
    wait_ask(pg)
    check("Lv.3 は かけ算が出る段階から", q(pg)["stage"] == 1, q(pg))
    pg.click("#quit")
    pg.click('[data-mode="hard"]')
    pg.click("#start")
    wait_ask(pg)
    c = q(pg)
    check("上級：かけ算の段階から・制限8秒", c["stage"] >= 1 and c["limit"] == 8000, c)
    pg.click("#quit")
    pg.click("#open-records")
    check("きろく画面（ふつう25枚）", "25" in pg.inner_text('#records .rec-panel[data-mode="normal"]'))
    ctx.close()


def test_challenge(browser, base):
    print("[4] 今日のチャレンジ")
    seqs = []
    for touch in (True, False):
        ctx, pg = new_page(browser, base, storage=json.dumps({"tutorial": {"domino": True}, "settings": {"se": False, "bgm": False}}), touch=touch)
        pg.goto(base + R + "?challenge=1")
        check("チャレンジ表示", pg.is_visible("#ch-banner") and pg.is_hidden("#modes"))
        pg.click("#start")
        seq = []
        for i in range(8):
            seq.append(correct(pg))
        seqs.append([(s["a"], s["op"], s["b"]) for s in seq])
        if touch:
            wrong(pg)
            wrong(pg)
            pg.wait_for_selector("#scr-result:not([hidden])", timeout=15000)
            check("つぎは ④", pg.get_attribute("#ch-next", "href") == "../hitofude/?challenge=1", pg.get_attribute("#ch-next", "href"))
            check("チャレンジの記録", pg.evaluate("NT.store.challenge().scores.domino") == 8)
        ctx.close()
    check("同じ日は同じ問題", seqs[0] == seqs[1])


def test_broken_storage(browser, base):
    print("[5] localStorage が空・壊れている・使えない")
    cases = dict(BROKEN)
    cases["空"] = None
    for name, raw in list(cases.items()) + [("使えない", "NOSTORE")]:
        before = len(page_errors)
        ctx, pg = new_page(browser, base, init=NO_STORAGE) if raw == "NOSTORE" else new_page(browser, base, storage=raw)
        pg.goto(base + R)
        if pg.is_visible("#tut"):
            pg.click("#tut-skip")
        pg.click("#start")
        correct(pg)
        ok = pg.inner_text("#count") == "1"
        pg.click("#quit")
        check("%s でも動く" % name, ok and len(page_errors) == before, page_errors[before:])
        ctx.close()


def test_widths(browser, base):
    print("[6] 幅 320 / 390 / 430")
    for w, h in ((320, 568), (390, 844), (430, 932)):
        ctx, pg = new_page(browser, base, width=w, height=h, storage=json.dumps({"tutorial": {"domino": True}, "settings": {"se": False, "bgm": False}}))
        pg.goto(base + R)
        a = no_overflow(pg)
        pg.click("#show-tut")
        pg.wait_for_selector("#tut-actions:not([hidden])", timeout=12000)
        tbox = pg.evaluate("(function(){var r=document.querySelector('.tut-box').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth})()")
        pg.click("#tut-skip")
        pg.click("#start")
        for i in range(12):
            correct(pg)
        b = no_overflow(pg)
        keys = pg.evaluate("""(function(){var r=[].slice.call(document.querySelectorAll('#pad .key')).map(function(c){return c.getBoundingClientRect();});
          return {min:Math.min.apply(null,r.map(function(x){return x.height;})),bottom:Math.max.apply(null,r.map(function(x){return x.bottom;}))};})()""")
        qfit = pg.evaluate("(function(){var c=document.querySelector('.qcard').getBoundingClientRect(),l=document.querySelector('#qline').scrollWidth;return l<=c.width;})()")
        pg.click("#quit")
        check("幅%d：はみ出しなし・キー%.0fpx・キーパッドが画面内・お手本が画面内" % (w, keys["min"]), a and b and keys["min"] >= 48 and keys["bottom"] <= h + 1 and qfit and tbox,
              dict(ready=a, play=b, keys=keys, q=qfit, tut=tbox))
        ctx.close()


def test_settings_pwa(browser, base):
    print("[7] 設定・BGM・キーボード・ホーム画面用")
    ctx, pg = new_page(browser, base, storage=json.dumps({"tutorial": {"domino": True}, "settings": {"se": True, "bgm": True}}), touch=False)
    pg.goto(base + R)
    pg.click("#start")
    wait_ask(pg)
    check("BGM が鳴る", pg.evaluate("NT.sound.isBgmPlaying()"))
    cur = q(pg)
    pg.keyboard.type(str(cur["ans"]))
    pg.wait_for_function("__domino.question() && __domino.question().n===1", timeout=5000)
    check("PC のキーボードでも答えられる", pg.inner_text("#count") == "1")
    pg.click("#quit")
    check("やめたら BGM 止まる", not pg.evaluate("NT.sound.isBgmPlaying()"))
    pwa_checks(pg, R)
    ctx.close()


def main():
    srv, base = start_server()
    t0 = time.time()
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for fn in (test_first_play, test_generation, test_levels_hard, test_challenge, test_broken_storage, test_widths, test_settings_pwa):
            if only and not any(o in fn.__name__ for o in only):
                continue
            try:
                fn(browser, base)
            except Exception as e:
                check(fn.__name__ + " が途中で止まった", False, repr(e)[:300])
        browser.close()
    srv.shutdown()
    sys.exit(summary(t0))


if __name__ == "__main__":
    main()
