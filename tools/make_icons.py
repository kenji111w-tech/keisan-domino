"""アイコン画像を作る（オリジナルの図形）: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw, ImageFont
import os
S = 2048
img = Image.new("RGB", (S, S), "#0b5f63")
d = ImageDraw.Draw(img)
for k in range(-S, S * 2, 180):
    d.polygon([(k, 0), (k + 80, 0), (k + 80 - S, S), (k - S, S)], fill="#0e6a6e")
ol = "#1b1b1b"
cols = ["#D55E00", "#0072B2", "#F0E442", "#009E73"]
# ななめに ならんだ ドミノ（だんだん倒れる）
import math
for i, c in enumerate(cols):
    w, h = 270, 700
    cx, cy = 330 + i * 360, 1180
    ang = math.radians([0, 0, 14, 30][i])
    pts = [(-w / 2, -h), (w / 2, -h), (w / 2, 0), (-w / 2, 0)]
    def rot(p):
        x, y = p[0] + w / 2, p[1]
        return (cx - w / 2 + x * math.cos(ang) - y * math.sin(ang), cy + 380 + x * math.sin(ang) + y * math.cos(ang))
    poly = [rot(p) for p in pts]
    d.polygon(poly, fill="#fffdf6", outline=ol)
    d.line(poly + [poly[0]], fill=ol, width=40, joint="curve")
    m1 = rot((-w / 2 + 30, -h / 2)); m2 = rot((w / 2 - 30, -h / 2))
    d.line([m1, m2], fill=c, width=34)
    for yy in (-h * 0.75, -h * 0.25):
        p = rot((0, yy)); r = 70
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=c, outline=ol, width=14)
# ゆか
d.rounded_rectangle([200, 1560, S - 200, 1660], radius=50, fill="#c9b48f", outline=ol, width=30)
out = os.path.join(os.path.dirname(__file__), "..", "icons")
os.makedirs(out, exist_ok=True)
for n in (180, 192, 512):
    img.resize((n, n), Image.LANCZOS).save(os.path.join(out, f"icon-{n}.png"), optimize=True)
print("ok")
