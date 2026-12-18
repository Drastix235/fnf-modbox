"""Construit la version web (docs/app/, servie par GitHub Pages) : même interface que les applis + web/bridge.js.
Usage : python tools/build_web.py   (à relancer après chaque changement de android/assets/web ou de web/)"""
import os, shutil
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC, WEB, OUT = (os.path.join(ROOT, *p) for p in (("android", "assets", "web"), ("web",), ("docs", "app")))
os.makedirs(OUT, exist_ok=True)
for d, f in ((SRC, "app.js"), (SRC, "style.css"), (WEB, "bridge.js"), (WEB, "sw.js"), (WEB, "manifest.webmanifest")):
    shutil.copyfile(os.path.join(d, f), os.path.join(OUT, f))
html = open(os.path.join(SRC, "index.html"), encoding="utf-8").read()
mark = '<link rel="stylesheet"'
assert html.count(mark) == 1
html = html.replace(mark, """<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="../favicon.png">
<meta name="theme-color" content="#eef0f7">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="FNF ModBox">
<script src="bridge.js"></script>
""" + mark)
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8", newline="\n").write(html)
art = Image.open(os.path.join(ROOT, "tools", "icon-source.webp")).convert("RGB")
for px in (180, 512):
    art.resize((px, px), Image.LANCZOS).save(os.path.join(OUT, f"icon-{px}.png"), optimize=True)
