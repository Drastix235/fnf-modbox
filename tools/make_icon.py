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

def mic(mono=False):
    """Micro de scène stylisé, penché, au centre de la zone sûre."""
    L = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(L)
    cx, cy = S / 2, S * 0.40          # centre de la tête
    r = S * 0.125                      # rayon de la tête
    hw, top, bot = S * 0.052, cy + r * 0.78, S * 0.79   # manche
    ink = (15, 6, 30, 255)
    if mono:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255))
        d.rounded_rectangle([cx - hw * 1.25, top - S * 0.01, cx + hw * 1.25, top + S * 0.06], radius=int(U * 2), fill=(255, 255, 255, 255))
        d.polygon([(cx - hw, top), (cx + hw, top), (cx + hw * 0.62, bot), (cx - hw * 0.62, bot)], fill=(255, 255, 255, 255))
    else:
        # manche (contour + dégradé simulé par bandes)
        handle = [(cx - hw, top), (cx + hw, top), (cx + hw * 0.62, bot), (cx - hw * 0.62, bot)]
        d.line(handle + [handle[0]], fill=ink, width=int(U * 3.2), joint="curve")
        d.polygon(handle, fill=(40, 22, 80, 255))
        d.polygon([(cx - hw * 0.45, top), (cx - hw * 0.05, top), (cx - hw * 0.05, bot), (cx - hw * 0.3, bot)], fill=(80, 52, 140, 255))
        # bague rose
        ring = [cx - hw * 1.25, top - S * 0.01, cx + hw * 1.25, top + S * 0.06]
        d.rounded_rectangle(ring, radius=int(U * 2), fill=ink)
        d.rounded_rectangle([ring[0] + U * 1.2, ring[1] + U * 1.2, ring[2] - U * 1.2, ring[3] - U * 1.2], radius=int(U * 1.5), fill=(255, 79, 180, 255))
        d.line([(cx - hw * 0.9, top + S * 0.015), (cx + hw * 0.9, top + S * 0.015)], fill=(255, 190, 228, 255), width=int(U * 0.9))
        # tête : contour, métal, grille
        d.ellipse([cx - r - U * 1.8, cy - r - U * 1.8, cx + r + U * 1.8, cy + r + U * 1.8], fill=ink)
        head = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        hd = ImageDraw.Draw(head)
        for k in range(60, 0, -1):          # dégradé radial métal
            t = k / 60
            col = (int(150 + 95 * (1 - t)), int(150 + 95 * (1 - t)), int(175 + 80 * (1 - t)), 255)
            rr = r * t
            ox, oy = -r * 0.25 * (1 - t), -r * 0.3 * (1 - t)
            hd.ellipse([cx + ox - rr, cy + oy - rr, cx + ox + rr, cy + oy + rr], fill=col)
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
        grid = ImageDraw.Draw(head)
        step = r / 3.2
        for i in range(-6, 7):
            grid.line([(cx + i * step - r * 2, cy - r * 2), (cx + i * step + r * 2, cy + r * 2)], fill=(70, 60, 100, 150), width=int(U * 0.9))
            grid.line([(cx + i * step + r * 2, cy - r * 2), (cx + i * step - r * 2, cy + r * 2)], fill=(70, 60, 100, 150), width=int(U * 0.9))
        L.paste(head, (0, 0), mask)
        d = ImageDraw.Draw(L)
        # reflet
        d.ellipse([cx - r * 0.62, cy - r * 0.72, cx - r * 0.12, cy - r * 0.35], fill=(255, 255, 255, 150))
    L = L.rotate(-24, resample=Image.BICUBIC, center=(S / 2, S * 0.56))
    return L

def notes(img):
    """Petites notes de musique aux couleurs des flèches FNF."""
    d = ImageDraw.Draw(img)
    for (x, y, sz, col) in ((0.30, 0.30, 0.050, (0, 229, 255, 255)), (0.72, 0.66, 0.042, (18, 250, 5, 255)),
                            (0.70, 0.26, 0.036, (249, 57, 63, 255)), (0.29, 0.68, 0.034, (194, 75, 153, 255))):
        x, y, sz = x * S, y * S, sz * S
        ink = (15, 6, 30, 255)
        d.line([(x + sz * 0.9, y + sz * 0.6), (x + sz * 0.9, y - sz * 1.6)], fill=ink, width=int(sz * 0.55))
        d.ellipse([x - sz * 0.15, y - sz * 0.1, x + sz * 1.15, y + sz * 0.95], fill=ink)
        d.line([(x + sz * 0.9, y + sz * 0.6), (x + sz * 0.9, y - sz * 1.6)], fill=col, width=int(sz * 0.28))
        d.ellipse([x + sz * 0.02, y + sz * 0.07, x + sz * 0.98, y + sz * 0.78], fill=col)
        d.line([(x + sz * 0.9, y - sz * 1.6), (x + sz * 1.6, y - sz * 1.0)], fill=ink, width=int(sz * 0.55))
        d.line([(x + sz * 0.9, y - sz * 1.6), (x + sz * 1.6, y - sz * 1.0)], fill=col, width=int(sz * 0.28))

def character():
    """« Nova » : personnage original (rappeuse aux cheveux roses, visière futuriste, casque, micro)."""
    L = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(L)
    P = lambda x, y: (x * S, y * S)
    ink = (18, 8, 36, 255)
    w = int(U * 1.7)
    skin, skin2 = (255, 214, 186, 255), (240, 176, 150, 255)
    # sweat à capuche
    d.rounded_rectangle([*P(0.27, 0.70), *P(0.73, 1.05)], radius=int(S * 0.12), fill=(58, 30, 118, 255), outline=ink, width=w)
    d.polygon([P(0.42, 0.70), P(0.5, 0.80), P(0.58, 0.70)], fill=skin2, outline=ink, width=w)
    d.line([P(0.5, 0.80), P(0.5, 1.0)], fill=(63, 233, 255, 255), width=int(U * 1.6))
    # cou + tête
    d.rectangle([*P(0.45, 0.62), *P(0.55, 0.72)], fill=skin2, outline=ink, width=w)
    d.ellipse([*P(0.33, 0.29), *P(0.67, 0.66)], fill=skin, outline=ink, width=w)
    # oreillettes du casque (derrière les cheveux)
    for x0 in (0.285, 0.645):
        d.rounded_rectangle([*P(x0, 0.43), *P(x0 + 0.07, 0.57)], radius=int(U * 3), fill=(245, 245, 255, 255), outline=ink, width=w)
        d.rounded_rectangle([*P(x0 + 0.018, 0.455), *P(x0 + 0.052, 0.545)], radius=int(U * 1.5), fill=(63, 233, 255, 255))
    # cheveux en pointes
    hair = [P(0.33, 0.47), P(0.31, 0.36), P(0.25, 0.27), P(0.36, 0.28), P(0.35, 0.16), P(0.45, 0.24), P(0.50, 0.10),
            P(0.56, 0.23), P(0.67, 0.13), P(0.65, 0.27), P(0.77, 0.25), P(0.69, 0.36), P(0.67, 0.47),
            P(0.62, 0.38), P(0.55, 0.41), P(0.48, 0.36), P(0.42, 0.41), P(0.37, 0.38)]
    d.polygon(hair, fill=(255, 79, 180, 255), outline=ink, width=w)
    d.polygon([P(0.40, 0.30), P(0.47, 0.20), P(0.50, 0.30)], fill=(255, 160, 214, 255))
    d.polygon([P(0.57, 0.28), P(0.64, 0.19), P(0.63, 0.31)], fill=(255, 160, 214, 255))
    # arceau du casque
    d.arc([*P(0.30, 0.17), *P(0.70, 0.75)], 198, 342, fill=ink, width=int(U * 3.4))
    d.arc([*P(0.30, 0.17), *P(0.70, 0.75)], 200, 340, fill=(63, 233, 255, 255), width=int(U * 1.4))
    # visière futuriste
    d.rounded_rectangle([*P(0.355, 0.445), *P(0.645, 0.525)], radius=int(U * 4), fill=(20, 12, 50, 255), outline=ink, width=w)
    d.rounded_rectangle([*P(0.375, 0.46), *P(0.625, 0.475)], radius=int(U * 1), fill=(63, 233, 255, 255))
    d.polygon([P(0.40, 0.51), P(0.44, 0.485), P(0.46, 0.485), P(0.42, 0.51)], fill=(255, 79, 180, 255))
    # sourire
    d.chord([*P(0.43, 0.53), *P(0.59, 0.625)], 0, 180, fill=(255, 255, 255, 255), outline=ink, width=w)
    d.line([P(0.445, 0.578), P(0.575, 0.578)], fill=ink, width=int(U * 1.6))
    # main + micro
    mic_head = [*P(0.585, 0.60), *P(0.685, 0.70)]
    d.polygon([P(0.625, 0.68), P(0.665, 0.67), P(0.73, 0.86), P(0.69, 0.875)], fill=(40, 22, 80, 255), outline=ink, width=w)
    d.ellipse([mic_head[0] - U, mic_head[1] - U, mic_head[2] + U, mic_head[3] + U], fill=ink)
    d.ellipse(mic_head, fill=(200, 200, 225, 255))
    for i in range(1, 6):
        x = 0.585 + i * 0.0167
        d.line([P(x, 0.605), P(x, 0.695)], fill=(120, 110, 160, 255), width=int(U * 0.7))
    d.ellipse([*P(0.60, 0.613), *P(0.63, 0.635)], fill=(255, 255, 255, 255))
    d.ellipse([*P(0.63, 0.72), *P(0.73, 0.81)], fill=skin, outline=ink, width=w)
    # un peu plus petit et plus bas pour rester dans la zone visible de l'icône
    k = 0.88
    small = L.resize((int(S * k), int(S * k)), Image.LANCZOS)
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    out.alpha_composite(small, (int(S * (1 - k) / 2), int(S * (1 - k) / 2 + S * 0.05)))
    return out

def foreground(mono=False):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ch = character()
    if mono:
        a = ch.getchannel("A").point(lambda v: 255 if v > 40 else 0)
        white = Image.new("RGBA", (S, S), (255, 255, 255, 255))
        img.paste(white, (0, 0), a)
        return img
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([S * 0.24, S * 0.16, S * 0.76, S * 0.70], fill=(255, 225, 250, 110))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(U * 7)))
    notes(img)
    img.alpha_composite(ch)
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
# iOS : icône carrée 1024 sans transparence (iOS arrondit lui-même les coins)
ios = full.crop((int(S * 0.0833), int(S * 0.0833), int(S * 0.9167), int(S * 0.9167))).resize((1024, 1024), Image.LANCZOS).convert("RGB")
ios.save(os.path.join(ROOT, "ios", "Resources", "Assets.xcassets", "AppIcon.appiconset", "icon-1024.png"))
# contrôle : masque rond (zone visible minimale d'une icône adaptative)
circ = Image.new("L", (512, 512), 0); ImageDraw.Draw(circ).ellipse([0, 0, 511, 511], fill=255)
c = Image.new("RGBA", (512, 512), (255, 255, 255, 255)); c.paste(crop, (0, 0), circ)
mono_prev = Image.new("RGBA", (S, S), (40, 40, 40, 255)); mono_prev.alpha_composite(mono)
sheet = Image.new("RGBA", (1040, 512), (255, 255, 255, 255)); sheet.paste(c, (0, 0))
sheet.paste(mono_prev.resize((512, 512)), (528, 0))
sheet.save(os.path.join(os.environ.get("TEMP", "."), "icon_check.png"))
print("ok")
