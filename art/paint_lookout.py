"""Paints the textures for the Lookout map: sky, stone, wall, grass, wood, plaster, roof, leaves, puddles.
Everything is generated from noise and brush filters; no outside images.
Run: blender --background --python art/paint_lookout.py -- sky | tiles"""
import bpy, sys, os
import numpy as np
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'maps', 'lookout')
rs = np.random.RandomState


def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def save(name, a, fmt='JPEG', q=88):
    a = np.clip(a, 0, 1).astype(np.float32); h, w = a.shape[:2]
    if a.shape[2] == 3: a = np.dstack([a, np.ones((h, w), np.float32)])
    im = bpy.data.images.new(name, w, h, alpha=fmt != 'JPEG'); im.colorspace_settings.name = 'sRGB'
    im.pixels.foreach_set(a[::-1].ravel()); im.update()
    im.filepath_raw = os.path.join(OUT, name); im.file_format = fmt; im.save(quality=q)
    print('PAINTED', name, w, h, os.path.getsize(im.filepath_raw) // 1024, 'KB')


def noise(h, w, beta, seed, sx=1., sy=1., low=0):
    """Seamless cloud noise, 0..1. sx / sy above 1 stretch it along that axis."""
    f = np.fft.rfft2(rs(seed).randn(h, w))
    fy, fx = np.fft.fftfreq(h)[:, None] * h * sy, np.fft.rfftfreq(w)[None] * w * sx
    r = np.hypot(fx, fy); r[0, 0] = 1; g = r ** (-beta / 2.); g[r < low] = 0; g[0, 0] = 0
    n = np.fft.irfft2(f * g, (h, w)); n = (n - n.mean()) / n.std()
    return np.clip(n * .22 + .5, 0, 1).astype(np.float32)


def box(a, r):
    for ax in (0, 1):
        p = np.take(a, range(-r - 1, a.shape[ax] + r), axis=ax, mode='wrap').cumsum(ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((np.take(p, range(2 * r + 1, n + 2 * r + 1), ax) - np.take(p, range(0, n), ax)) / (2 * r + 1)).astype(np.float32)
    return a


def brush(a, r=3):
    """Kuwahara filter: flattens detail into brush-like patches while keeping edges crisp."""
    m = box(a, r // 2 + 1); l = a.mean(2, keepdims=True); v = box(l * l, r // 2 + 1) - box(l, r // 2 + 1) ** 2
    best, bv = None, None
    for dy, dx in ((-r, -r), (-r, r), (r, -r), (r, r), (0, r), (0, -r), (r, 0), (-r, 0)):
        mm, vv = np.roll(m, (dy, dx), (0, 1)), np.roll(v, (dy, dx), (0, 1))
        if best is None: best, bv = mm.copy(), vv.copy()
        else:
            k = vv < bv; best = np.where(k, mm, best); bv = np.where(k, vv, bv)
    return best


def ramp(t, stops):
    t = np.clip(t, 0, 1); xs = [s[0] for s in stops]; cs = np.array([hexc(s[1]) for s in stops])
    return np.dstack([np.interp(t, xs, cs[:, i]) for i in range(3)]).astype(np.float32)


def tones(t, stops, soft=.02):
    """Like ramp, but in flat steps with a slightly soft edge, the way cel paint is laid down."""
    c = np.broadcast_to(hexc(stops[0][1]), t.shape + (3,)).copy()
    for at, col in stops[1:]:
        k = np.clip((t - at) / soft + .5, 0, 1)[..., None]; c = c * (1 - k) + hexc(col) * k
    return c.astype(np.float32)


def mix(a, b, k): return a * (1 - k[..., None]) + b * k[..., None]


W, H, SPAN, LOW = 3072, 1408, 130., -10.   # degrees across, and the lowest elevation
PX = W / SPAN


def sky():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    el = LOW + (H - yy) / PX
    img = ramp(el / 50, [(0, '#c9ecf6'), (.06, '#a3daf4'), (.2, '#5fb2ee'), (.45, '#2f82da'), (.75, '#1d5fc0'), (1, '#174fa8')])
    img = mix(img, hexc('#4b9be6') * np.ones_like(img), np.clip((noise(H, W, 2.2, 1, 3, 1) - .52) * 3, 0, .35))
    # High brushed streaks.
    wisp = noise(H, W, 1.7, 2, 3.2, .7); gate = noise(H, W, 2.6, 3)
    k = np.clip((wisp - .55) * 6, 0, 1) * np.clip((gate - .42) * 5, 0, 1) * np.clip((el - 12) / 12, 0, 1)
    img = mix(img, hexc('#eef8ff') * np.ones_like(img), k * .72)
    warpx, warpy = noise(H, W, 1.6, 4, low=14) - .5, noise(H, W, 1.6, 5, low=14) - .5
    fine = noise(H, W, 1.2, 6, low=30) - .5
    light = np.array([.42, .82, .38]); light = light / np.linalg.norm(light)

    def cloud(az, base, w, h, seed, dim=0., n=150):
        nonlocal img
        r = rs(seed); cx = W / 2 + az * PX; by = H - (base - LOW) * PX; w, h = w * PX, h * PX
        lumps = [(r.uniform(-.8, .8), r.uniform(.3, .8)) for _ in range(5)] + [(r.uniform(-.3, .3), 1.)]
        ps = []
        for i in range(n):
            u = r.uniform(-1, 1); env = max(a * np.sqrt(max(0, 1 - ((u - c) / (.22 + .16 * a)) ** 2)) for c, a in lumps) * (1 - .3 * u * u) + .12
            v = env * r.uniform(0, 1) ** .7
            ps.append((v, cx + u * w / 2, by - v * h, (.045 + .10 * r.rand()) * min(w, h * 1.3) * (1.15 - .35 * v) * (1 - .35 * abs(u))))
        ps.sort(key=lambda p: -p[0] + r.uniform(-.14, .14))
        for v, x, y, rad in ps:
            R = int(rad * 1.35) + 3; x0, x1, y0, y1 = int(max(0, x - R)), int(min(W, x + R)), int(max(0, y - R)), int(min(H, y + R))
            if x1 <= x0 or y1 <= y0: continue
            s = np.s_[y0:y1, x0:x1]
            dx = (xx[s] - x + warpx[s] * rad * 1.5) / rad; dy = (yy[s] - y + warpy[s] * rad * 1.5) / rad
            d2 = dx * dx + dy * dy; nz = np.sqrt(np.clip(1 - d2, 0, 1))
            lit = dx * light[0] - dy * light[1] + nz * light[2] + fine[s] * .55
            t = .62 * lit + .20 * v + .17 - dim * .2
            c = tones(t, [(0, '#7fa9d8'), (.26, '#9cc1e6'), (.42, '#c4dcf3'), (.58, '#e6f1fb'), (.72, '#fffefa')], .05)
            c = mix(c, hexc('#a9d9f3') * np.ones_like(c), np.full(d2.shape, dim * .55, np.float32))
            a = np.clip((1 - d2) * rad / 2.2, 0, 1) * np.clip((by + 10 * warpy[s] * 6 - yy[s]) / 9 + 1, 0, 1)
            img[s] = mix(img[s], c, a)
    # Far bank along the horizon, then the towers.
    for i, az in enumerate(range(-64, 66, 9)): cloud(az + rs(i).uniform(-3, 3), 1.2, 15, 4 + 3 * rs(i + 50).rand(), 100 + i, .75, 70)
    cloud(-47, 2.5, 30, 25, 11, .18, 260); cloud(-17, 2.2, 24, 15, 12, .32, 200); cloud(9, 2.4, 22, 11, 21, .4, 170)
    cloud(31, 2.2, 34, 30, 14, .08, 320); cloud(56, 2.5, 24, 17, 15, .2, 200)
    cloud(-5, 24, 9, 3.6, 16, .1, 60); cloud(13, 31, 6, 2.4, 17, .1, 45); cloud(-28, 35, 8, 3, 18, .1, 50)
    # Mountains, hazier the further they are.
    def ridge(base, amp, seed, stops, rough=2.0, shade=.35):
        nonlocal img
        line = noise(8, W, rough, seed)[0]; line = np.convolve(np.r_[line[-6:], line, line[:6]], np.ones(13) / 13, 'valid')
        top = base + amp * (line - .35) * 2
        k = np.clip((top[None] - el) * PX / 1.5, 0, 1)
        depth = np.clip((top[None] - el) / (amp + .6), 0, 1)
        t = depth * .75 + (noise(H, W, 1.8, seed + 1, 2.2, .8, 8) - .5) * shade * 2
        img = mix(img, tones(t, stops, .06), k)
    ridge(2.2, 2.6, 31, [(0, '#8dbfe3'), (.3, '#9bcbe8'), (.65, '#b3dbee')])
    ridge(.9, 2.3, 41, [(0, '#5f9fc4'), (.28, '#73b0c6'), (.6, '#8fc6cf')])
    # The bay.
    sea = np.clip(-el / 10, 0, 1); str_ = noise(H, W, 1.5, 51, 6, .4)
    c = ramp(sea + (str_ - .5) * .25, [(0, '#9fdcec'), (.12, '#58bfe0'), (.4, '#2c93cf'), (1, '#1f73b8')])
    c = mix(c, hexc('#eafaff') * np.ones_like(c), np.clip((noise(H, W, 1.1, 52, 7, .4) - .64) * 9, 0, .85))
    img = mix(img, c, np.clip(-el * PX / 1.2 + .5, 0, 1))
    # Headlands reaching into the bay.
    for side, seed in ((-1, 61), (1, 71)):
        line = noise(8, W, 2.2, seed)[0]; az = (np.arange(W) - W / 2) / PX * side
        top = -1.0 - .8 * np.clip((az - 10) / 10, 0, 1) + np.clip((az - 12) / 32, 0, 1) * (5.2 + 4 * (line - .5)) + (line - .5) * .5
        k = np.clip((top[None] - el) * PX / 1.3, 0, 1) * np.clip((el + (.9 + 2.2 * np.clip((az - 10) / 16, 0, 1) + (line - .5) * .8)[None]) * PX, 0, 1)
        t = np.clip((top[None] - el) / 4, 0, 1) * .5 + (noise(H, W, 1.3, seed + 1, 1.4, 1, 16) - .5) * 1.1 + .25
        img = mix(img, tones(t, [(0, '#8fcf72'), (.2, '#63b364'), (.42, '#3f9463'), (.66, '#2f7a68')], .05), k)
    save('sky.jpg', brush(img, 3), q=90)


def cells(n, count, seed, sx=1.):
    r = rs(seed); p = r.rand(count, 2) * n; yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    w1, w2 = (noise(n, n, 2, seed + 1) - .5) * n * .05, (noise(n, n, 2, seed + 2) - .5) * n * .05
    d1 = np.full((n, n), 1e9, np.float32); d2 = d1.copy(); idx = np.zeros((n, n), int)
    for i, (px, py) in enumerate(p):
        dx = np.abs(xx + w1 - px); dx = np.minimum(dx % n, n - dx % n) * sx; dy = np.abs(yy + w2 - py); dy = np.minimum(dy % n, n - dy % n)
        d = np.hypot(dx, dy); c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); idx = np.where(c, i, idx); d1 = np.where(c, d, d1)
    return idx, d2 - d1, r.rand(count).astype(np.float32)


def tiles():
    n = 1024
    a, b, c = noise(n, n, 1.9, 1), noise(n, n, 1.3, 2, 1, 1, 6), noise(n, n, 1.6, 3, .5, 3)
    t = a * .55 + b * .3 + c * .25 - .05
    save('stone.jpg', brush(tones(t, [(0, '#8792a6'), (.34, '#99a3b3'), (.47, '#a9b1bd'), (.58, '#b9bfc6'), (.7, '#cacdcf')], .06), 5))
    idx, edge, tint = cells(n, 70, 5, .72)
    up = np.roll(edge, 7, 0) - edge
    t = tint[idx] * .45 + b * .45 + np.clip(up / 30, -.2, .25) + .08
    im = tones(t, [(0, '#5f6f86'), (.3, '#76859a'), (.48, '#8c99aa'), (.64, '#a5afba'), (.8, '#bfc6ca')], .06)
    im = mix(im, hexc('#5d8f55') * np.ones_like(im), np.clip((a - .6) * 7, 0, .75))
    im = mix(im, hexc('#3c4a63') * np.ones_like(im), np.clip(1 - edge / 9, 0, 1))
    save('wall.jpg', brush(im, 4))
    g = noise(n, n, 1.5, 11, 2.6, .7, 5) * .7 + noise(n, n, 2.2, 12) * .4 - .05
    save('grass.jpg', brush(tones(g, [(0, '#2f7d52'), (.36, '#429a4f'), (.48, '#5cb552'), (.6, '#80c955'), (.74, '#a9dc62')], .05), 4))
    m = 512; gr = noise(m, m, 1.5, 21, .5, 5, 2); yy, xx = np.mgrid[0:m, 0:m]
    plank = xx // 128; t = gr * .8 + rs(3).rand(4)[plank] * .25 + .0
    im = tones(t, [(0, '#6d4436'), (.38, '#8a5a40'), (.55, '#a8724c'), (.72, '#c48f5f')], .07)
    save('wood.jpg', brush(mix(im, hexc('#4a2e30') * np.ones_like(im), np.clip(1 - np.minimum(xx % 128, 128 - xx % 128) / 4., 0, 1)), 3))
    t = noise(m, m, 1.9, 31) * .7 + noise(m, m, 1.4, 32, 1, .3, 5) * .35
    save('plaster.jpg', brush(tones(t, [(0, '#d5cfc6'), (.42, '#e6e0d3'), (.58, '#f3eee0')], .1), 4))
    u, v = xx % 64, yy % 64; t = np.sin(u / 64 * np.pi) * .5 + (1 - v / 64.) * .22 + noise(m, m, 1.5, 41) * .4 + rs(4).rand(64)[(yy // 64) * 8 + xx // 64] * .16 - .05
    im = tones(t, [(0, '#2c4a78'), (.36, '#3b639a'), (.56, '#4f7fb8'), (.78, '#7ba7d4')], .06)
    save('roof.jpg', brush(mix(im, hexc('#22385f') * np.ones_like(im), np.clip(1 - np.abs(v - 60) / 4., 0, 1)), 3))
    # A sprig of leaves: brightness in RGB (tinted in the game), shape in alpha.
    r = rs(9); col, al = np.zeros((m, m), np.float32), np.zeros((m, m), np.float32); yy, xx = np.mgrid[0:m, 0:m].astype(np.float32)
    for i in range(120):
        a_, d = r.uniform(0, 2 * np.pi), r.rand() ** .6 * 185; x, y = 256 + np.cos(a_) * d, 256 + np.sin(a_) * d
        th = a_ + r.uniform(-.9, .9); L, w = r.uniform(26, 44), r.uniform(9, 15)
        px, py = (xx - x) * np.cos(th) + (yy - y) * np.sin(th), -(xx - x) * np.sin(th) + (yy - y) * np.cos(th)
        k = np.clip((1 - (np.abs(px) / L) ** 1.7 - (np.abs(py) / w) ** 1.5) * 10, 0, 1)
        col = col * (1 - k) + k * (.58 + .42 * r.rand()); al = np.maximum(al, k)
    save('leaves.png', np.dstack([np.where(al > 0, col, .75)] * 3 + [al]), 'PNG')
    # Puddles: 1 where water lies, fading outward to damp stone.
    p = noise(m, m, 3.6, 83, 1.9, 1, 4) * .96 + noise(m, m, 2.4, 78) * .04
    save('puddles.jpg', np.dstack([np.clip((p - .5) / .2, 0, 1)] * 3))


{'sky': sky, 'tiles': tiles}[sys.argv[-1]]()
