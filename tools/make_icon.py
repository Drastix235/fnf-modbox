"""Génère l'icône adaptative de FNF ModBox (fond + premier plan + monochrome) et un aperçu.
Usage : python tools/make_icon.py   (écrit dans android/res/mipmap-*/ et docs/)"""
import math, os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
S = 1728  # 108 dp x 16 (sur-échantillonnage)
U = S / 108.0  # 1 dp

def arrow_poly(cx, cy, size, angle):
    """Flèche FNF trapue pointant vers le haut, tournée de `angle` degrés."""
    h = size
    pts = [(0, -0.50), (0.50, 0.02), (0.22, 0.02), (0.22, 0.48), (-0.22, 0.48), (-0.22, 0.02), (-0.50, 0.02)]
    a = math.radians(angle)
    out = []
    for x, y in pts:
        x, y = x * h, y * h
        out.append((cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a)))
    return out

def draw_arrow(img, cx, cy, size, angle, color, mono=False):
    d = ImageDraw.Draw(img)
    poly = arrow_poly(cx, cy, size, angle)
    if mono:
        d.polygon(poly, fill=(255, 255, 255, 255))
        return
    # contour noir épais + liseré blanc, comme les flèches du jeu
    for w, col in ((size * 0.22, (15, 6, 30, 255)), (size * 0.12, (255, 255, 255, 255))):
        d.line(poly + [poly[0], poly[1]], fill=col, width=int(w), joint="curve")
        d.polygon(poly, fill=col)
    d.polygon(poly, fill=color)
    # reflet
    hl = arrow_poly(cx, cy - size * 0.05, size * 0.55, angle)
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(lay).polygon(hl, fill=(255, 255, 255, 70))
    img.alpha_composite(lay)

def background():
    img = Image.new("RGBA", (S, S))
    px = img.load()
    c1, c2 = (34, 10, 78), (255, 52, 150)
    for y in range(0, S, 4):
        for x in range(0, S, 4):
            t = min(1, max(0, (x * 0.35 + y * 0.65) / S))
            t = t ** 1.4
            col = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,)
            for dy in range(4):
                for dx in range(4):
                    px[x + dx, y + dy] = col
    # faisceaux de scène
    rays = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(rays)
    for k in range(-3, 4):
        a = math.radians(-90 + k * 16)
        x2, y2 = S / 2 + math.cos(a) * S * 1.2, S * 0.62 + math.sin(a) * S * 1.2
        w = math.radians(4)
        x3, y3 = S / 2 + math.cos(a + w) * S * 1.2, S * 0.62 + math.sin(a + w) * S * 1.2
        d.polygon([(S / 2, S * 0.62), (x2, y2), (x3, y3)], fill=(255, 255, 255, 22))
    img.alpha_composite(rays.filter(ImageFilter.GaussianBlur(U * 1.5)))
    return img

def box(img, mono=False):
    """Boîte ouverte (la « ModBox ») au bas de la zone sûre."""
    d = ImageDraw.Draw(img)
    cx, top, bot, half = S / 2, S * 0.565, S * 0.725, S * 0.19
    body = [(cx - half, top), (cx + half, top), (cx + half * 0.86, bot), (cx - half * 0.86, bot)]
    if mono:
        d.polygon(body, fill=(255, 255, 255, 255))
        return
    d.line(body + [body[0]], fill=(15, 6, 30, 255), width=int(U * 2.6), joint="curve")
    d.polygon(body, fill=(28, 14, 58, 255))
    # rabats
    fl = [(cx - half, top), (cx - half * 1.32, top - S * 0.055), (cx - half * 0.55, top - S * 0.02)]
    fr = [(cx + half, top), (cx + half * 1.32, top - S * 0.055), (cx + half * 0.55, top - S * 0.02)]
    for f in (fl, fr):
        d.line(f + [f[0]], fill=(15, 6, 30, 255), width=int(U * 2.2), joint="curve")
        d.polygon(f, fill=(52, 28, 100, 255))
    # néon
    d.line([(cx - half * 0.78, top + S * 0.06), (cx + half * 0.78, top + S * 0.06)], fill=(0, 229, 255, 255), width=int(U * 1.6))
    d.line([(cx - half * 0.70, top + S * 0.11), (cx + half * 0.70, top + S * 0.11)], fill=(255, 79, 180, 255), width=int(U * 1.6))

def foreground(mono=False):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    if not mono:
        glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        ImageDraw.Draw(glow).ellipse([S * 0.28, S * 0.22, S * 0.72, S * 0.62], fill=(255, 240, 255, 110))
        img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(U * 6)))
    size = S * 0.135
    # gauche, bas, haut, droite — en éventail au-dessus de la boîte
    specs = [(-0.15, 0.455, -90, (194, 75, 153, 255)), (-0.05, 0.36, 180, (0, 229, 255, 255)),
             (0.05, 0.36, 0, (18, 250, 5, 255)), (0.15, 0.455, 90, (249, 57, 63, 255))]
    box(img, mono)
    for dx, y, ang, col in specs:
        draw_arrow(img, S / 2 + dx * S, y * S, size, ang, col, mono)
    return img

def save(img, name, px):
    for dens, scale in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
        d = os.path.join(ROOT, "android", "res", "mipmap-" + dens)
        os.makedirs(d, exist_ok=True)
        img.resize((int(px * scale), int(px * scale)), Image.LANCZOS).save(os.path.join(d, name + ".png"))

bg, fg, mono = background(), foreground(), foreground(True)
save(bg, "ic_launcher_background", 108)
save(fg, "ic_launcher_foreground", 108)
save(mono, "ic_launcher_monochrome", 108)

# aperçu rond + icône 512 pour la page web
full = bg.copy(); full.alpha_composite(fg)
crop = full.crop((int(S * 0.0833), int(S * 0.0833), int(S * 0.9167), int(S * 0.9167))).resize((512, 512), Image.LANCZOS)
os.makedirs(os.path.join(ROOT, "docs"), exist_ok=True)
mask = Image.new("L", (512, 512), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, 511, 511], 120, fill=255)
web = Image.new("RGBA", (512, 512), (0, 0, 0, 0)); web.paste(crop, (0, 0), mask)
web.save(os.path.join(ROOT, "docs", "icon.png"))
# contrôle : masque rond (zone visible minimale d'une icône adaptative)
circ = Image.new("L", (512, 512), 0); ImageDraw.Draw(circ).ellipse([0, 0, 511, 511], fill=255)
c = Image.new("RGBA", (512, 512), (255, 255, 255, 255)); c.paste(crop, (0, 0), circ)
mono_prev = Image.new("RGBA", (S, S), (40, 40, 40, 255)); mono_prev.alpha_composite(mono)
sheet = Image.new("RGBA", (1040, 512), (255, 255, 255, 255)); sheet.paste(c, (0, 0))
sheet.paste(mono_prev.resize((512, 512)), (528, 0))
sheet.save(os.path.join(os.environ.get("TEMP", "."), "icon_check.png"))
print("ok")
