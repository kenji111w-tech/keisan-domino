"""結果を画像で保存の確かめ（Playwright / python）
使い方:  python3 tests/test_card.py
  C1 ふつうのプレイの結果に「けっかを 画像で 保存」：720x960 の PNG（点・キュッポのしるし）・保存（共有が使えないときは ダウンロード）
  C2 今日のチャレンジ（?challenge=1）の結果にも 同じボタン
  C3 画像の保存ボタンと 右下の刻印が 重ならない（320x568 / 375x667 / 390x844）
写真：/home/claude/ui-refresh/shots/daily-keisan-domino.png（390x844 の結果）・daily-keisan-domino-card*.png（画像）"""
import base64
import json
import os
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright
from helpers import check, new_page, start_server, summary

GAME = "keisan-domino"
R = GAME + "/"
GID = "domino"
QUIET = {"tutorial": {GID: True}, "settings": {"se": False, "bgm": False}}
OUT = pathlib.Path(os.environ.get("DAILY_SHOTS", "/home/claude/ui-refresh/shots"))
OUT.mkdir(parents=True, exist_ok=True)
TODAY = "2026-12-20"

G_EXPR = "__domino.G"
C2_PATH = "?challenge=1"


def play_short(pg):
    pg.click("#start")
    for i in range(5):
        pg.wait_for_function("__domino.phase()==='ask'", timeout=15000)
        cur = pg.evaluate("__domino.question()")
        ans = cur["ans"] if i < 3 else (cur["ans"] + 1)
        for ch in str(ans):
            pg.locator('#pad [data-k="%s"]' % ch).dispatch_event("pointerdown")
        pg.wait_for_timeout(300)
        if pg.evaluate("__domino.phase()") not in ("ask", "next", "ok"):
            if pg.is_visible("#scr-result"):
                break


play_normal = play_short
play_c2 = play_short


def wait_result(pg):
    pg.wait_for_selector("#scr-result:not([hidden])", timeout=30000)
    pg.wait_for_timeout(600)


def page(browser, base, path="", w=390, h=844):
    ctx, pg = new_page(browser, base, w, h, storage=json.dumps(QUIET), init="window.NT={_fakeToday:'%s'};" % TODAY)
    ctx.set_default_timeout(10000)
    pg.goto(base + R + path)
    pg.wait_for_timeout(400)
    return ctx, pg


def card_info(pg):
    return pg.evaluate("""(()=>{const c=window.__card_G.makeCard();const g=c.getContext('2d');const px=g.getImageData(142,856,1,1).data;
      return {w:c.width,h:c.height,url:c.toDataURL('image/png'),mark:[px[0],px[1],px[2]]}})()""")


def save_png(info, name):
    open(OUT / name, "wb").write(base64.b64decode(info["url"].split(",")[1]))


def stamp_hit(pg):
    pg.locator("#res-card").scroll_into_view_if_needed()
    pg.wait_for_timeout(250)
    return pg.evaluate("""(()=>{const R=e=>e&&e.getClientRects().length?e.getBoundingClientRect():null;
      const s=R(document.querySelector('.kyb-stamp')), b=R(document.getElementById('res-card'));
      return {hit: !!(s&&b&&!(s.right<=b.left||s.left>=b.right||s.bottom<=b.top||s.top>=b.bottom)), stamp: !!s, b: b&&[b.top,b.bottom]}})()""")


def test_card(browser, base):
    print("[C1・C3] ふつうのプレイの結果の画像・刻印")
    ctx, pg = page(browser, base)
    play_normal(pg)
    wait_result(pg)
    check("C1 結果に「けっかを 画像で 保存」", pg.is_visible("#res-card"))
    pg.evaluate("window.__card_G = %s" % G_EXPR)
    info = card_info(pg)
    save_png(info, "daily-%s-card.png" % GAME)
    check("C1 720x960 の PNG（キュッポのしるし入り）", info["w"] == 720 and info["h"] == 960 and len(info["url"]) > 20000 and info["mark"][0] > 200 and info["mark"][2] < 120,
          (info["w"], info["h"], len(info["url"]), info["mark"]))
    pg.locator("#res-card").scroll_into_view_if_needed()
    with pg.expect_download() as dl:
        pg.click("#res-card")
    name = dl.value.suggested_filename
    check("C1 保存（共有が使えないときは ダウンロード）・ファイル名に 日付", name.startswith(GAME + "-") and name.endswith(".png") and TODAY in name, name)
    for w, h in ((320, 568), (375, 667), (390, 844)):
        pg.set_viewport_size({"width": w, "height": h})
        pg.wait_for_timeout(250)
        r = stamp_hit(pg)
        check("C3 %dx%d：画像の保存ボタンと 刻印が 重ならない" % (w, h), not r["hit"], r)
    pg.screenshot(path=str(OUT / ("daily-%s.png" % GAME)))
    ctx.close()


def test_c2(browser, base):
    print("[C2] 今日のチャレンジ（?challenge=1）の結果にも 同じボタン")
    ctx, pg = page(browser, base, C2_PATH)
    play_c2(pg)
    wait_result(pg)
    check("C2 結果にも 画像の保存", pg.is_visible("#res-card"))
    pg.evaluate("window.__card_G = %s" % G_EXPR)
    info = card_info(pg)
    save_png(info, "daily-%s-card-2.png" % GAME)
    check("C2 画像（720x960・今日のチャレンジ と 書いてある元データ）", info["w"] == 720 and info["h"] == 960 and len(info["url"]) > 20000)
    for w, h in ((320, 568), (375, 667)):
        pg.set_viewport_size({"width": w, "height": h})
        pg.wait_for_timeout(250)
        r = stamp_hit(pg)
        check("C3 %s %dx%d：刻印と 重ならない" % ("今日のチャレンジ", w, h), not r["hit"], r)
    ctx.close()


def main():
    srv, base = start_server()
    t0 = time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for t in (test_card, test_c2):
            t(browser, base)
        browser.close()
    srv.shutdown()
    sys.exit(summary(t0))


if __name__ == "__main__":
    main()
