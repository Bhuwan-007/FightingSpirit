"""Paints the textures for the Backstreet map: house fronts with their lit windows, the row of shops, signs, road and puddles.
Everything is drawn here from shapes, noise and Windows' own fonts; no outside images. Needs Pillow and numpy.
Run: python art/paint_backstreet.py"""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'maps', 'backstreet')
FONT = 'C:/Windows/Fonts/YuGothB.ttc'
INK = (9, 20, 24)


def noise(h, w, beta, seed, sx=1., sy=1.):
    """Seamless cloud noise, 0..1. sx / sy above 1 stretch it along that axis."""
    f = np.fft.rfft2(np.random.RandomState(seed).randn(h, w)); fy, fx = np.fft.fftfreq(h)[:, None] * h * sy, np.fft.rfftfreq(w)[None] * w * sx
    r = np.hypot(fx, fy); r[0, 0] = 1; g = r ** (-beta / 2.); g[0, 0] = 0; n = np.fft.irfft2(f * g, (h, w)); return np.clip((n - n.mean()) / n.std() * .22 + .5, 0, 1)


def save(im, name, q=86):
    p = os.path.join(OUT, name); im.save(p, quality=q); print(name, im.size, os.path.getsize(p) // 1024, 'KB')


def grime(im, seed, wet=1.):
    """Streaks running down, blotches, and flat paint steps instead of smooth shading."""
    a = np.asarray(im, np.float32) / 255; h, w = a.shape[:2]
    k = .80 + .34 * noise(h, w, 1.9, seed); s = noise(h, w, 1.4, seed + 1, 14, .9); k *= 1 - .42 * wet * np.clip((s - .54) * 5, 0, 1)
    k = np.round(k * 14) / 14; return Image.fromarray((np.clip(a * k[..., None], 0, 1) * 255).astype(np.uint8))


def front(seed, wall, cols, rows, lit=.3):
    """12 m wide, 18 m high; repeats upwards. Returns the picture and what glows in it."""
    W, H = 1024, 1536; r = np.random.RandomState(seed); im = Image.new('RGB', (W, H), wall); d = ImageDraw.Draw(im); em = Image.new('RGB', (W, H)); e = ImageDraw.Draw(em)
    dark = tuple(int(c * .62) for c in wall); pale = tuple(min(255, int(c * 1.25)) for c in wall)
    cw, rh = W / cols, H / rows
    for j in range(rows):
        y = int(j * rh); d.rectangle((0, y, W, y + 13), fill=pale); d.rectangle((0, y + 13, W, y + 26), fill=dark); d.line((0, y + 27, W, y + 27), fill=INK, width=3)
    for i in range(cols + 1): d.rectangle((i * cw - 9, 0, i * cw + 9, H), fill=dark); d.line((i * cw + 10, 0, i * cw + 10, H), fill=INK, width=2)
    for j in range(rows):
        for i in range(cols):
            x0, y0 = int(i * cw + cw * .17), int(j * rh + rh * .27); x1, y1 = int(i * cw + cw * .84), int(j * rh + rh * .76); on = r.rand() < lit
            glass = (22, 52, 58) if r.rand() < .6 else (15, 38, 46); d.rectangle((x0 - 9, y0 - 9, x1 + 9, y1 + 9), fill=INK); d.rectangle((x0 - 5, y0 - 5, x1 + 5, y1 + 5), fill=(74, 100, 98))
            glow = [(255, 176, 84), (255, 206, 128), (240, 120, 62), (150, 226, 214)][r.choice(4, p=[.4, .3, .15, .15])]
            d.rectangle((x0, y0, x1, y1), fill=glow if on else glass)
            if on:
                e.rectangle((x0, y0, x1, y1), fill=glow); c = tuple(int(v * .6) for v in glow); k = r.randint(4)
                for p in (d, e):
                    if k == 0: p.rectangle((x0, y0, x0 + (x1 - x0) * .32, y1), fill=c); p.rectangle((x1 - (x1 - x0) * .25, y0, x1, y1), fill=c)
                    if k == 1:
                        for yy in range(y0 + 6, y1, 13): p.line((x0, yy, x1, yy), fill=c, width=5)
                    if k == 2:                                                                    # somebody at the window
                        cx = int(x0 + (x1 - x0) * r.uniform(.3, .7)); p.ellipse((cx - 13, y1 - 74, cx + 13, y1 - 44), fill=(30, 34, 34)); p.polygon([(cx - 32, y1), (cx - 24, y1 - 38), (cx + 24, y1 - 38), (cx + 32, y1)], fill=(30, 34, 34))
            else:
                d.polygon([(x0 + 8, y1), (x0 + (x1 - x0) * .35, y0), (x0 + (x1 - x0) * .55, y0), (x0 + (x1 - x0) * .28, y1)], fill=tuple(int(c * 1.5) for c in glass))
            for p, c in ((d, INK), (e, (0, 0, 0))): p.line(((x0 + x1) // 2, y0, (x0 + x1) // 2, y1), fill=c, width=6); p.line((x0, y0 + (y1 - y0) * .3, x1, y0 + (y1 - y0) * .3), fill=c, width=4)
            k = r.rand()
            if k < .34:                                                                          # air conditioner, with its stain
                ax, ay = int(x0 + r.uniform(0, .4) * (x1 - x0)), y1 + 6
                for p, c in ((e, (0, 0, 0)), (d, INK)): p.rectangle((ax - 3, ay - 3, ax + 89, ay + 57), fill=c)
                d.rectangle((ax, ay, ax + 86, ay + 54), fill=(120, 142, 136)); d.rectangle((ax, ay + 40, ax + 86, ay + 54), fill=(74, 98, 96)); d.ellipse((ax + 8, ay + 6, ax + 50, ay + 48), fill=(32, 54, 56), outline=INK, width=3); d.line((ax + 29, ay + 6, ax + 29, ay + 48), fill=INK, width=2); d.line((ax + 8, ay + 27, ax + 50, ay + 27), fill=INK, width=2)
                d.polygon([(ax + 60, ay + 58), (ax + 74, ay + 58), (ax + 68, ay + 58 + r.randint(40, 120))], fill=dark)
            elif k < .62:                                                                        # rail, sometimes with washing
                ry = int(j * rh + rh * .62); by = int(j * rh + rh * .93)
                if r.rand() < .55:
                    for n in range(4): xx = x0 + 6 + n * (x1 - x0) // 4; d.polygon([(xx, ry), (xx + 30, ry), (xx + 27, ry + 60 + r.randint(26)), (xx + 4, ry + 58)], fill=[(138, 58, 48), (150, 160, 148), (60, 96, 104), (164, 120, 70)][r.randint(4)], outline=INK)
                for p, c in ((d, INK), (e, (0, 0, 0))):
                    p.rectangle((x0 - 20, ry - 4, x1 + 20, ry + 4), fill=c)
                    for xx in range(x0 - 18, x1 + 20, 17): p.line((xx, ry, xx, by), fill=c, width=4)
                    p.rectangle((x0 - 22, by - 4, x1 + 22, by + 8), fill=c)
    for _ in range(3):                                                                           # pipes and cables
        x = int(r.uniform(.05, .95) * W); d.rectangle((x - 9, 0, x + 9, H), fill=INK); d.rectangle((x - 5, 0, x + 5, H), fill=(86, 110, 104)); d.rectangle((x - 5, 0, x - 1, H), fill=(128, 150, 138)); e.rectangle((x - 9, 0, x + 9, H), fill=(0, 0, 0))
        for y in range(60, H, 220): d.rectangle((x - 13, y, x + 13, y + 14), fill=INK)
    for _ in range(4):
        x, x2 = r.uniform(0, W, 2); pts = [(x + (x2 - x) * t, H * t + 14 * np.sin(t * 40)) for t in np.linspace(0, 1, 40)]; d.line(pts, fill=INK, width=4)
    return grime(im, seed), em


def shops():
    """The ground floors, 24 m by 4.5 m, repeating sideways."""
    W, H = 2048, 384; r = np.random.RandomState(8); im = Image.new('RGB', (W, H), (52, 74, 74)); d = ImageDraw.Draw(im); em = Image.new('RGB', (W, H)); e = ImageDraw.Draw(em); f = ImageFont.truetype(FONT, 46); small = ImageFont.truetype(FONT, 24)
    names = ['ラーメン', None, '薬局', '喫茶 月', None, '古本', '湯', None]; tint = [(212, 62, 40), 0, (70, 190, 170), (230, 150, 60), 0, (214, 176, 96), (60, 140, 190), 0]; n = len(names)
    for i, name in enumerate(names):
        x0, x1 = i * W // n, (i + 1) * W // n; d.rectangle((x0, 0, x0 + 16, H), fill=(34, 50, 52)); d.line((x0 + 17, 0, x0 + 17, H), fill=INK, width=4); a, b = x0 + 30, x1 - 14
        if name is None:                                                                         # shutter down, painted over
            d.rectangle((a, 74, b, H), fill=(84, 108, 106))
            for y in range(78, H, 11): d.line((a, y, b, y), fill=(56, 78, 78), width=4)
            d.rectangle((a - 4, 58, b + 4, 78), fill=INK); c = [(176, 64, 52), (190, 170, 110), (70, 160, 150)][r.randint(3)]
            for _ in range(5): p = [(a + 20 + r.randint(b - a - 40), 160 + r.randint(150)) for _ in range(4)]; d.line(p, fill=c, width=9, joint='curve')
            continue
        lamp = [(255, 188, 98), (255, 160, 76), (196, 240, 226)][0 if name != '薬局' else 2]
        for p in (d, e): p.rectangle((a, 110, b, H - 40), fill=lamp)
        for k in range(7):                                                                       # shelves, bottles, people inside
            xx = a + r.randint(b - a - 24); hh = 30 + r.randint(70); c = tuple(int(v * r.uniform(.35, .6)) for v in lamp)
            for p in (d, e): p.rectangle((xx, H - 40 - hh, xx + 12 + r.randint(18), H - 40), fill=c)
        for p, c in ((d, INK), (e, (0, 0, 0))):
            for xx in (a, (a + b) // 2, b): p.line((xx, 108, xx, H), fill=c, width=9)
            p.line((a, 150, b, 150), fill=c, width=6)
        d.rectangle((a, H - 40, b, H), fill=(40, 58, 58)); d.rectangle((a - 8, 26, b + 8, 92), fill=INK); d.rectangle((a - 3, 31, b + 3, 87), fill=tint[i]); e.rectangle((a - 3, 31, b + 3, 87), fill=tuple(int(v * .55) for v in tint[i]))
        for p in (d, e): p.text(((a + b) // 2, 58), name, font=f, fill=(255, 240, 208), anchor='mm')
        if i % 2 == 0:                                                                           # split curtain over the door
            for k in range(4): xx = a + 6 + k * (b - a - 10) // 4; q = [(xx, 108), (xx + (b - a) // 4 - 6, 108), (xx + (b - a) // 4 - 9, 176), (xx + 2, 172)]; d.polygon(q, fill=tuple(int(v * .7) for v in tint[i]), outline=INK); e.polygon(q, fill=tuple(int(v * .22) for v in tint[i]))
    for _ in range(26): xx, yy = r.randint(W), 190 + r.randint(110); d.rectangle((xx, yy, xx + 26, yy + 36), fill=[(168, 156, 124), (150, 70, 56), (90, 130, 124)][r.randint(3)], outline=INK, width=2)
    return grime(im, 30, .7), em


SIGNS = [('夜市', '#ff5a36'), ('カラオケ', '#ff4f86'), ('質', '#ffb03a'), ('歯科', '#5fe6cf'), ('酒場', '#ff7a2c'), ('中華料理', '#ff4630'), ('旅館', '#ffcf6a'), ('占い', '#c98bff')]
def signs():
    """Eight tall boards side by side, 128 x 512 each."""
    im = Image.new('RGB', (1024, 512), INK); glow = Image.new('RGB', im.size)
    for i, (t, c) in enumerate(SIGNS):
        x = i * 128; d, g = ImageDraw.Draw(im), ImageDraw.Draw(glow); rgb = tuple(int(c[k:k + 2], 16) for k in (1, 3, 5)); solid = i % 3 == 0
        d.rectangle((x + 5, 5, x + 122, 506), fill=tuple(int(v * (.8 if solid else .13)) for v in rgb), outline=rgb, width=6); size = min(98, 460 // len(t)); f = ImageFont.truetype(FONT, size); step = 470 / len(t)
        for k, ch in enumerate(t):
            y = 21 + step * (k + .5); ch = '｜' if ch == 'ー' else ch
            g.text((x + 64, y), ch, font=f, fill=rgb, anchor='mm'); d.text((x + 64, y), ch, font=f, fill=(255, 246, 222) if solid else tuple((v + 255) // 2 for v in rgb), anchor='mm')
    return ImageChops.add(im, glow.filter(ImageFilter.GaussianBlur(9)))


def road():
    """8 m across, seamless: patched asphalt with cracks."""
    N = 1024; a = .5 + .5 * (noise(N, N, 2., 3) - .5) + .25 * (noise(N, N, .4, 4) - .5); r = np.random.RandomState(5); im = Image.fromarray((np.clip(np.round(a * 16) / 16, 0, 1) * 150).astype(np.uint8)); d = ImageDraw.Draw(im)
    for x, y, w, h in ((90, 160, 300, 190), (560, 610, 260, 330), (640, 90, 190, 120)): d.rectangle((x, y, x + w, y + h), fill=58, outline=26, width=5)
    for _ in range(9):
        x, y = r.randint(0, N, 2).astype(float); t = r.uniform(0, 6.28); p = [(x, y)]
        for _ in range(26): t += r.normal(0, .5); x += np.cos(t) * 17; y += np.sin(t) * 17; p.append((x, y))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N): d.line([(q[0] + ox, q[1] + oy) for q in p], fill=20, width=4)
    return im


def wet():
    """How much water lies where, 26 m across: seen by the road and by the fighters' reflections."""
    a = noise(1024, 1024, 2.7, 12); return Image.fromarray((np.clip((a - .36) * 2.6, 0, 1) * 255).astype(np.uint8))


for i, (seed, wall, c, r, lit) in enumerate([(1, (70, 100, 96), 5, 6, .30), (2, (92, 94, 84), 4, 5, .26), (3, (54, 82, 88), 6, 7, .34)]):
    im, em = front(seed, wall, c, r, lit); save(im, f'front{i}.jpg'); save(em.resize((512, 768)), f'front{i}-lit.jpg', 80)
im, em = shops(); save(im, 'shops.jpg'); save(em, 'shops-lit.jpg'); save(signs(), 'signs.jpg', 90); save(road(), 'road.jpg'); save(wet(), 'wet.jpg')


def vending():
    """The front of a drinks machine, 1 m by 2 m, and what glows in it."""
    im = Image.new('RGB', (256, 512), (150, 44, 34)); d = ImageDraw.Draw(im); em = Image.new('RGB', im.size); e = ImageDraw.Draw(em); r = np.random.RandomState(3)
    d.rectangle((0, 0, 255, 511), outline=INK, width=8)
    for p in (d, e): p.rectangle((20, 22, 236, 268), fill=(214, 240, 232))
    for j in range(3):
        for i in range(6):
            x, y = 28 + i * 35, 34 + j * 78; c = [(196, 52, 40), (44, 110, 120), (226, 170, 60), (70, 130, 80), (232, 232, 220)][r.randint(5)]
            for p in (d, e): p.rectangle((x, y, x + 24, y + 50), fill=tuple(int(v * .7) for v in c)); p.rectangle((x, y + 18, x + 24, y + 30), fill=(240, 236, 220)); p.rectangle((x + 5, y + 58, x + 19, y + 64), fill=(255, 90, 50))
    f = ImageFont.truetype(FONT, 40); d.text((128, 306), 'つめたい', font=f, fill=(255, 236, 210), anchor='mm'); d.rectangle((40, 400, 216, 470), fill=INK); d.rectangle((48, 408, 208, 440), fill=(52, 66, 66)); d.rectangle((190, 338, 226, 384), fill=(60, 70, 70), outline=INK, width=4)
    return grime(im, 40, .6), em


im, em = vending(); save(im, 'vending.jpg'); save(em, 'vending-lit.jpg')
