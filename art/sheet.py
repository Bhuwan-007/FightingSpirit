"""Lays each fighter's renders out on one design sheet. Run with: blender --background --python art/sheet.py"""
import bpy, os, numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders')


def load(p):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1]


def hexc(s): return np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def over(c, im, x, y):
    h, w = im.shape[:2]; a = im[..., 3:]
    c[y:y + h, x:x + w] = c[y:y + h, x:x + w] * (1 - a) + im[..., :3] * a


def half(im): return (im[::2, ::2] + im[1::2, ::2] + im[::2, 1::2] + im[1::2, 1::2]) / 4


def save(c, p):
    h, w = c.shape[:2]
    im = bpy.data.images.new('s', w, h); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([c, np.ones((h, w, 1), np.float32)])[::-1].astype(np.float32).ravel())
    im.filepath_raw = p; im.file_format = 'PNG'; im.save()


BG = dict(quill=('#e4d9c7', '#cf4a38'), rewind=('#cfe3dc', '#f0b63a'), toll=('#d9d2ea', '#e6bd63'))
yy, xx = np.mgrid[0:1200, 0:1500]
fronts = []
for n, (bg, disc) in BG.items():
    if not os.path.exists(f'{R}/{n}-front.png'): continue
    c = np.ones((1200, 1500, 3), np.float32) * hexc(bg)
    e = np.clip(330 - np.hypot(xx - 450, yy - 560) + .5, 0, 1)[..., None]
    c = c * (1 - e) + hexc(disc) * e
    f = load(f'{R}/{n}-front.png')
    over(c, f, 0, 0)
    over(c, half(load(f'{R}/{n}-back.png')), 975, 580)
    face = load(f'{R}/{n}-face.png')
    p = np.ones((900, 900, 3), np.float32) * hexc(disc); over(p, face, 0, 0)
    c[50:560, 940:1450] = p[195:705, 195:705]
    save(c, f'{R}/{n}-sheet.png')
    fronts.append((bg, disc, f))
if len(fronts) == 3:
    c = np.concatenate([np.ones((1200, 800, 3), np.float32) * hexc(b) for b, _, _ in fronts], 1)
    for i, (_, d, f) in enumerate(fronts):
        s = c[:, i * 800:(i + 1) * 800]
        e = np.clip(320 - np.hypot(xx[:, :800] - 400, yy[:, :800] - 560) + .5, 0, 1)[..., None]
        s[:] = s * (1 - e) + hexc(d) * e
        over(s, f[:, 50:850], 0, 0)
    save(c, f'{R}/lineup.png')
