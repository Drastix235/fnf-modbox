"""Génère l'icône de FNF ModBox : les lettres « FNF », dessinées ici (aucune police utilisée), sur le dégradé de l'appli.
Usage : python tools/make_icon.py   (écrit dans android/res/mipmap-*/, ios/ et docs/)"""
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
S = 1728       # 108 dp x 16 (sur-échantillonnage)
U = S / 108.0  # 1 dp

def gradient(stops, angle=(1, 1)):
    """Dégradé linéaire ; angle = direction (x, y)."""
    n = 216
    img = Image.new("RGB", (n, n))
    px = img.load()
    tot = (angle[0] + angle[1]) * (n - 1)
    for y in range(n):
        for x in range(n):
            t = (x * angle[0] + y * angle[1]) / tot
            for (t0, a), (t1, b) in zip(stops, stops[1:]):
                if t <= t1:
                    k = (t - t0) / (t1 - t0)
                    px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))
                    break
    return img.resize((S, S), Image.BICUBIC).convert("RGBA")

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

PINK, VIOLET, CYAN = (255, 45, 146), (139, 92, 246), (34, 199, 240)

def background():
    img = gradient([(0, PINK), (0.22, PINK), (0.52, VIOLET), (0.82, CYAN), (1, CYAN)])
    glow = Image.new("RGBA", (S, S), (255, 255, 255, 0))
    ImageDraw.Draw(glow).ellipse([-S * 0.1, -S * 0.45, S * 1.1, S * 0.45], fill=(255, 255, 255, 26))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(U * 10)))
    return img

def foreground(mono=False):
    m = letters()
    img = Image.new("RGBA", (S, S), (255, 255, 255, 0))
    if not mono:
        shadow = Image.new("RGBA", (S, S), (50, 10, 110, 0))
        shadow.putalpha(ImageChops.offset(m, 0, round(U * 1.6)).filter(ImageFilter.GaussianBlur(U * 2)).point(lambda v: v * 95 // 255))
        img.alpha_composite(shadow)
    img.paste((255, 255, 255, 255), (0, 0), m)
    return img

def visible(img, px):
    """Partie visible d'une icône adaptative (72 dp sur 108, avec une petite marge)."""
    a, b = round(S * 0.0833), round(S * 0.9167)
    return img.crop((a, a, b, b)).resize((px, px), Image.LANCZOS)

def main():
    layers = {"background": background(), "foreground": foreground(), "monochrome": foreground(True)}
    for name, img in layers.items():
        for dens, scale in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
            img.resize((int(108 * scale),) * 2, Image.LANCZOS).save(
                os.path.join(ROOT, "android", "res", "mipmap-" + dens, f"ic_launcher_{name}.png"))
    full = layers["background"].copy(); full.alpha_composite(layers["foreground"])
    # iOS : icône carrée sans transparence (iOS arrondit lui-même les coins)
    visible(full, 1024).convert("RGB").save(os.path.join(ROOT, "ios", "Resources", "Assets.xcassets", "AppIcon.appiconset", "icon-1024.png"))
    mask = Image.new("L", (2048, 2048), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, 2047, 2047], 480, fill=255)
    web = visible(full, 512); web.putalpha(mask.resize((512, 512), Image.LANCZOS))
    web.save(os.path.join(ROOT, "docs", "icon.png"))
    web.resize((192, 192), Image.LANCZOS).save(os.path.join(ROOT, "docs", "favicon.png"))

if __name__ == "__main__":
    main()
