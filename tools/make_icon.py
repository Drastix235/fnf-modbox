"""Génère l'icône de FNF ModBox à partir de tools/icon-source.webp (illustration ronde sur fond noir).
La version monochrome (icônes à thème d'Android 13+) reste les lettres « FNF », dessinées ici.
Usage : python tools/make_icon.py   (écrit dans android/res/mipmap-*/, ios/ et docs/)"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
S = 1728       # 108 dp x 16 (sur-échantillonnage)
U = S / 108.0  # 1 dp

def letters(width=58.0, height=26.0, w=5.6, gap=3.8, slant=0.14, wide=1.65):
    """Masque des lettres : traits épais à bouts ronds, légèrement penchés."""
    m = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(m)
    h = height - w                                           # hauteur entre axes
    lw = (width - 2 * gap - 3 * w - slant * h) / (2 + wide)  # largeur du F entre axes ; le N est plus large (wide)
    x0, y0 = 54 - (width - w) / 2, 54 - h / 2
    def at(x, y): return ((x + slant * (h - y)) * U, (y0 + y) * U)
    def stroke(pts):
        p = [at(*q) for q in pts]
        r = w * U / 2
        for (ax, ay), (bx, by) in zip(p, p[1:]):
            n = ((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5
            nx, ny = -(by - ay) / n * r, (bx - ax) / n * r
            d.polygon([(ax + nx, ay + ny), (bx + nx, by + ny), (bx - nx, by - ny), (ax - nx, ay - ny)], fill=255)
        for x, y in p: d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    x = x0
    stroke([(x + lw, 0), (x, 0), (x, h)]); stroke([(x, h * 0.54), (x + lw * 0.78, h * 0.54)])
    x += lw + w + gap
    stroke([(x, h), (x, 0), (x + lw * wide, h), (x + lw * wide, 0)])
    x += lw * wide + w + gap
    stroke([(x + lw, 0), (x, 0), (x, h)]); stroke([(x, h * 0.54), (x + lw * 0.78, h * 0.54)])
    return m

def disc(px):
    """Masque rond lissé."""
    m = Image.new("L", (px * 4, px * 4), 0)
    ImageDraw.Draw(m).ellipse([0, 0, px * 4 - 1, px * 4 - 1], fill=255)
    return m.resize((px, px), Image.LANCZOS)

def main():
    art = Image.open(os.path.join(ROOT, "tools", "icon-source.webp")).convert("RGB")
    mono = Image.new("RGBA", (S, S), (255, 255, 255, 0))
    mono.paste((255, 255, 255, 255), (0, 0), letters())
    for dens, scale in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
        full, seen = int(108 * scale), int(72 * scale)  # icône adaptative : 72 dp visibles sur 108
        out = os.path.join(ROOT, "android", "res", "mipmap-" + dens, "ic_launcher_")
        fg = Image.new("RGBA", (full, full), (0, 0, 0, 0))
        fg.paste(art.resize((seen, seen), Image.LANCZOS), ((full - seen) // 2,) * 2, disc(seen))
        fg.save(out + "foreground.webp", quality=92, method=6)
        Image.new("RGB", (full, full), (0, 0, 0)).save(out + "background.png", optimize=True)
        mono.resize((full, full), Image.LANCZOS).save(out + "monochrome.png")
        if os.path.exists(out + "foreground.png"): os.remove(out + "foreground.png")
    # iOS : icône carrée sans transparence (iOS arrondit lui-même les coins)
    art.resize((1024, 1024), Image.LANCZOS).save(os.path.join(ROOT, "ios", "Resources", "Assets.xcassets", "AppIcon.appiconset", "icon-1024.png"))
    for name, px in (("icon", 512), ("favicon", 192)):
        web = art.resize((px, px), Image.LANCZOS); web.putalpha(disc(px))
        web.save(os.path.join(ROOT, "docs", name + ".png"), optimize=True)

if __name__ == "__main__":
    main()
