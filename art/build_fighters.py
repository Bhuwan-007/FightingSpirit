"""Builds the three fighter concepts and renders them.
Render: blender --background --python art/build_fighters.py -- quill   (or rewind, toll)
Write fighters.blend: blender --background --python art/build_fighters.py -- save"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, toon, lin, V
HERE = os.path.dirname(os.path.abspath(__file__))
sin, cos, pi = math.sin, math.cos, math.pi


def lerp(a, b, t): return a + (b - a) * t


def quill():
    """Quill: a duelling scribe. Coat dipped in ink, hair like a loaded brush, a brush-staff taller than they are."""
    k = Kit('Quill')
    skin = toon('#f3d3bd', '#cf9a8b')
    black, bone = toon('#393646', '#211e2b'), toon('#efe6d6', '#b9a9a8')
    red, inkc = toon('#d8412f', '#8f2233'), toon('#201d2a', '#121019')
    wood, gold = toon('#7a4a36', '#4c2a2b'), toon('#d9ab55', '#97683a')
    hair, tip = toon('#403b52', '#1d1a27'), toon('#d8412f', '#8f2233')
    # legs: weight on the left, right foot forward
    k.tube('leg L', [(.085, .01, .93), (.105, .0, .70), (.115, -.005, .50), (.125, .03, .28), (.13, .045, .10)], [(.095, .10), (.084, .088), (.062, .066), (.056, .062), (.042, .046)], black)
    k.tube('leg R', [(-.085, .0, .93), (-.12, -.06, .71), (-.145, -.10, .50), (-.16, -.075, .28), (-.17, -.055, .10)], [(.095, .10), (.084, .088), (.062, .066), (.056, .062), (.042, .046)], black)
    for a, t in (((.13, .045), (.35, -1)), ((-.17, -.055), (-.3, -1))):
        k.shoe(a + (.08,), t, inkc, red, high=.20)
        for z in (.13, .19, .25):
            k.tube('strap', [(a[0], a[1] - (0 if z < .2 else .01), z), (a[0], a[1] - (0 if z < .2 else .01), z + .018)], [(.052, .058)] * 2, bone, steps=1)
    k.tube('torso', [(0, .005, .86), (0, .0, .96), (0, -.005, 1.08), (0, -.01, 1.22), (0, .0, 1.36), (0, .005, 1.43)], [(.125, .095), (.135, .10), (.112, .086), (.140, .100), (.145, .088), (.07, .06)], black)
    k.tube('neck', [(0, .012, 1.39), (0, .004, 1.52)], [.046, .043], skin)
    # sash
    for i, z in enumerate((1.0, 1.035, 1.07)):
        k.tube('sash', [(0, -.003, z - .02), (0, -.003, z + .02)], [(.142 - i * .006, .108 - i * .005)] * 2, red, steps=1)
    for x, L in ((.05, .36), (.085, .27)):
        k.cloth('sash tail', lambda u, v, x=x, L=L: V((x + (u - .5) * .055 * (1 + v * .5) + .03 * v, -.118 - .035 * sin(v * 3), 1.03 - v * L)), 4, 10, red, solid=.006)
    # coat: open in front, long on one side, hem soaked in ink
    def coat(u, v):
        a = lerp(.30, 2 * pi - .42, u)  # 0 = front
        z_top, long_ = 1.435, lerp(.50, .20, (1 + sin(a)) / 2 * .9 + .05)
        z = lerp(z_top, long_, v)
        body = max(0, (1.08 - z) / .85)
        rx = .165 + .012 * sin(v * 9) * 0 + .19 * body ** 1.15
        ry = .112 + .20 * body ** 1.1
        if z > 1.33:
            q = (z - 1.33) / .105; rx = lerp(.175, .085, q ** 1.7); ry = lerp(.115, .068, q ** 1.4)
        elif z > 1.02:
            q = (1.33 - z) / .31; rx = .175 - .032 * sin(q * pi * .5); ry = .115 - .006 * q
        f = 1 + .10 * body * sin(a * 7 + .8) + .04 * body * sin(a * 13)
        sweep = .10 * body ** 2
        return V((sin(a) * rx * f + .05 * body ** 2, -cos(a) * ry * f + sweep, z))
    def soaked(u, v):
        # the grid follows the ink line, so its edge stays smooth
        line = .73 + .050 * sin(u * 31) + .045 * abs(sin(u * 44 + 1)) ** 3 + .025 * sin(u * 83)
        return coat(u, line * v / .7 if v < .7 else lerp(line, 1, (v - .7) / .3))
    k.cloth('coat', soaked, 150, 50, [bone, inkc], pick=lambda u, v: 1 if v > .7 else 0, solid=.010, sub=1)
    for u0, v0, r in ((.80, .60, .016), (.86, .55, .009), (.24, .57, .012), (.14, .62, .015), (.45, .56, .018), (.55, .60, .010)):
        def drop(u, v, u0=u0, v0=v0, r=r):
            return coat(u0 + r * .55 * v * cos(2 * pi * u), v0 + r * 1.1 * v * sin(2 * pi * u) * (1.6 if u > .5 else 1)) * 1
        c0 = coat(u0, v0); out = V((c0.x, c0.y, 0)).normalized() * .009
        k.cloth('ink drop', lambda u, v, d=drop, o=out: d(u, v) + o, 18, 3, inkc, closed=True, solid=.002, outline=0, sub=0)
    def collar(u, v):
        a = lerp(.42, 2 * pi - .42, u)
        return V((sin(a) * (.078 + .034 * v), .008 - cos(a) * (.070 + .030 * v), 1.415 + .115 * v + .02 * cos(a) * -v))
    k.cloth('collar', collar, 40, 6, [bone, red], pick=lambda u, v: 1 if v > .8 else 0, solid=.012)
    # arms
    k.tube('sleeve L', [(.105, .005, 1.355), (.195, .01, 1.295), (.250, .03, 1.16), (.275, -.01, 1.03), (.292, -.055, .93)], [(.050, .056), (.070, .074), (.062, .066), (.076, .080), (.096, .100)], bone)
    k.tube('cuff L', [(.289, -.045, .952), (.293, -.057, .925)], [(.0985, .1025)] * 2, inkc, steps=1)
    k.hand((.292, -.062, .915), (.10, -.35, -1), (-1, -.2, 0), skin, curl=.38, side=-1)
    k.tube('sleeve R', [(-.105, .005, 1.355), (-.200, -.01, 1.295), (-.285, -.045, 1.19), (-.32, -.14, 1.13), (-.335, -.225, 1.11)], [(.050, .056), (.070, .074), (.062, .066), (.072, .076), (.090, .096)], bone, ref=(0, -.3, 1))
    k.tube('cuff R', [(-.333, -.205, 1.114), (-.336, -.232, 1.109)], [(.0925, .0985)] * 2, inkc, ref=(0, -.3, 1), steps=1)
    k.hand((-.337, -.232, 1.108), (-.05, -1, 0), (1, 0, 0), skin, curl=1.25, side=1)
    # brush-staff
    b0, b1 = V((-.27, -.30, .10)), V((-.33, -.30, 1.86))
    d = (b1 - b0).normalized()
    k.tube('staff', [b0, b0.lerp(b1, .5), b1], [.013, .015, .017], wood, seg=12)
    for f in (.02, .30, .80, .985):
        p = b0.lerp(b1, f); k.tube('ring', [p - d * .014, p + d * .014], [.024] * 2, gold, seg=14, steps=1)
    k.tube('brush head', [b1, b1 + d * .06, b1 + d * .15, b1 + d * .26 + V((.02, 0, 0)), b1 + d * .36 + V((.06, 0, 0))], [.024, .048, .056, .034, .003], bone, seg=18)
    k.tube('brush ink', [b1 + d * .165, b1 + d * .20 + V((.004, 0, 0)), b1 + d * .27 + V((.022, 0, 0)), b1 + d * .375 + V((.065, 0, 0))], [.0565, .053, .036, .003], inkc, seg=18)
    # head
    k.mark()
    k.head(1.475, skin)
    k.face('#7f9cc4', '#3d5279', '#2a2733', tilt=.003, open_=.82, mouth='flat')
    k.stroke('ink mark', [(.034, k.hz + .315 * k.H), (.050, k.hz + .245 * k.H), (.046, k.hz + .17 * k.H)], [.001, .011, .001], toon('#201d2a', flat=True), .003)
    k.hair_cap(hair, line=.70, back=.16)
    H, z = k.H, k.hz
    for x0, x1, zt, w in ((-.035, -.088, .40, .030), (-.01, -.040, .52, .026), (.02, .035, .54, .024), (.045, .088, .36, .032), (.0, .008, .60, .018)):
        k.lock([(x0 * .6, -.055, z + 1.05 * H), (lerp(x0, x1, .5), -.128, z + .93 * H), (x1, -.132, z + .72 * H), (x1 * 1.08, -.112, z + zt * H)], w, hair, d=.012)
    for s in (-1, 1):
        k.lock([(s * .09, -.05, z + .88 * H), (s * .122, -.062, z + .62 * H), (s * .118, -.072, z + .30 * H), (s * .098, -.080, z - .06 * H)], .020, hair, d=.012, ref=(1, 0, 0))
    k.tube('hair tie', [(0, .085, z + 1.04 * H), (0, .115, z + 1.12 * H)], [.036, .034], gold, steps=2)
    tail = [(0, .09, z + 1.06 * H), (.01, .17, z + 1.26 * H), (.05, .29, z + 1.17 * H), (.10, .36, z + .72 * H), (.13, .37, z + .12 * H), (.19, .43, z - .42 * H)]
    k.tube('ponytail', tail, [.028, .056, .070, .070, .056, .003], hair, ref=(1, 0, 0), wave=lambda t, a: 1 + .07 * sin(a * 5) * min(1, t * 3))
    k.tube('ponytail tip', [V(tail[4]).lerp(V(tail[3]), .12), V(tail[4]) + V((.012, .010, -.05)), V(tail[5]) + V((.004, .006, -.012))], [.0605, .053, .003], tip, ref=(1, 0, 0), wave=lambda t, a: 1 + .07 * sin(a * 5))
    k.grow(1.13, (0, .01, 1.485))
    return k


# Rewind's joints in the neutral pose. The right side mirrors the left.
RW = dict(shoulder=(.165, .005, 1.30), elbow=(.345, .015, 1.127), wrist=(.512, -.005, .962),
          hip=(.10, .01, .88), knee=(.125, -.008, .49), ankle=(.14, .02, .095))


def rewind(neutral=False):
    """Rewind: a brawler who steals back seconds. Huge jacket, one clockwork gauntlet, a broken dial floating behind."""
    k = Kit('Rewind')
    skin = toon('#b9784f', '#814736')
    teal, dteal = toon('#1fa394', '#12636b'), toon('#15696b', '#0d4350')
    must, dark = toon('#f0b63a', '#b9722c'), toon('#3b3d4d', '#232433')
    white, brass = toon('#f4efe6', '#b7adb8'), toon('#d99a45', '#8d5530')
    glow = toon('#8ff5e2', flat=True)
    hair, htip = toon('#6b3350', '#42203a'), toon('#2fc4b0', '#177a7c')
    J = {n: V(p) for n, p in RW.items()}
    flip = lambda p: V((-p.x, p.y, p.z))
    stand = [(.10, .01, .86), (.112, .0, .67), (.125, -.012, .47), (.133, .005, .28), (.14, .02, .15)]
    k.tube('leg L', stand if neutral else [(.10, .01, .86), (.165, -.03, .66), (.185, -.06, .46), (.20, .0, .28), (.215, .04, .15)], [(.092, .100), (.112, .115), (.092, .098), (.088, .092), (.058, .062)], dark)
    k.tube('leg R', [(-x, y, z) for x, y, z in stand] if neutral else [(-.10, .01, .86), (-.165, .0, .66), (-.20, -.01, .46), (-.225, .06, .28), (-.245, .10, .15)], [(.092, .100), (.112, .115), (.092, .098), (.088, .092), (.058, .062)], dark)
    for x, y, t in ((.14, .02, (.12, -1)), (-.14, .02, (-.12, -1))) if neutral else ((.215, .04, (.45, -1)), (-.245, .10, (-.55, -1))):
        k.tube('ankle band', [(x, y, .135), (x, y, .165)], [(.064, .068)] * 2, must, steps=1)
        k.shoe((x, y, .08), t, white, teal, size=1.12, sole_h=.036, high=.09)
    k.tube('torso', [(0, .008, .885), (0, .005, .92), (0, -.01, 1.06), (0, -.015, 1.20), (0, 0, 1.32), (0, .005, 1.38)], [(.10, .08), (.138, .105), (.132, .10), (.155, .115), (.15, .095), (.075, .065)], toon('#e9e2d3', '#a99fa9'))
    k.tube('neck', [(0, .012, 1.34), (0, -.002, 1.46)], [.054, .050], skin)
    k.tube('hips', [(0, .008, .775), (0, .008, .82), (0, .006, .88), (0, .004, .935)], [(.10, .07), (.200, .130), (.188, .130), (.150, .118)], dark, steps=3)
    k.tube('belt', [(0, .004, .925), (0, .004, .955)], [(.156, .122)] * 2, white, steps=1)
    k.tube('buckle', [(0, -.112, .94), (0, -.134, .94)], [.022, .020], brass, ref=(0, 0, 1), steps=1, seg=4)
    k.cloth('belt end', lambda u, v: V((.055 + (u - .5) * .026 + .015 * v, -.122 - .014 * sin(v * 3), .935 - v * .17)), 3, 6, white, solid=.004, outline=.004)
    # bomber jacket, open
    def jacket(u, v):
        a = lerp(.50, 2 * pi - .50, u)
        z = lerp(1.385, 1.015, v)
        puff = sin(min(1, v * 1.12) * pi) ** .55
        rx, ry = .105 + .105 * puff, .082 + .085 * puff
        f = 1 + .025 * sin(a * 9) * v + .02 * sin(v * 16 + a * 2)
        return V((sin(a) * rx * f, .004 - cos(a) * ry * f, z))
    k.cloth('jacket', jacket, 64, 26, [teal, must], pick=lambda u, v: 1 if u < .035 or u > .965 else 0, solid=.022)
    def rib(u, v):
        a = lerp(.48, 2 * pi - .48, u)
        r = 1 + .02 * (1 if int(u * 60) % 2 else -1)
        return V((sin(a) * .150 * r, .004 - cos(a) * .118 * r, lerp(1.035, .975, v)))
    k.cloth('jacket hem', rib, 60, 3, must, solid=.020)
    def on_back(x, z, off):
        puff = sin(min(1, (1.385 - z) / .37 * 1.12) * pi) ** .55
        rx, ry = .105 + .105 * puff, .082 + .085 * puff
        return V((x, .004 + ry * 1.03 * math.sqrt(1 - (x / rx) ** 2) + off, z))
    def back_dial(u, v):
        a = 2 * pi * u; r = lerp(.050, .066, v)
        x, zz = r * cos(a), 1.145 + r * sin(a)
        return on_back(x, zz, .015)
    k.cloth('back emblem', back_dial, 40, 1, must, closed=True, solid=.005, outline=0, sub=0)
    for a, L in ((pi / 2, .042), (-.5, .030)):
        k.tube('emblem hand', [on_back(0, 1.145, .015), on_back(cos(a) * L, 1.145 + sin(a) * L, .015)], [.006, .005], must, steps=1, seg=6, outline=0)
    # hood around the neck
    k.torus('hood roll', (0, .035, 1.395), .102, .040, dteal, axis=(0, -.35, 1))
    k.tube('hood', [(0, .10, 1.40), (0, .172, 1.37), (0, .185, 1.31), (0, .170, 1.265)], [(.085, .035), (.115, .050), (.095, .040), (.02, .012)], dteal, ref=(0, 1, 0))
    for s in (-1, 1):
        k.tube('drawstring', [(s * .055, -.085, 1.38), (s * .06, -.135, 1.31), (s * .058, -.142, 1.23)], [.005] * 3, white, seg=8)
    # left arm (their left): sleeve, loose fist
    S, E, W = J['shoulder'], J['elbow'], J['wrist']
    crease = lambda t, a: 1 + .035 * sin(t * 34)
    if neutral:
        d = (W - E).normalized()
        k.tube('sleeve L', [(.11, .005, 1.31), S.lerp(E, .35), E, E.lerp(W, .5), E.lerp(W, .84)], [(.056, .060), (.096, .100), (.088, .092), (.084, .088), (.062, .066)], teal, wave=crease)
        k.tube('cuff L', [E.lerp(W, .82), E.lerp(W, .99)], [.057, .053], must, steps=1)
        k.hand(W, d, (-.69, 0, -.72), skin, curl=.28, s=1.12, side=-1)
    else:
        k.tube('sleeve L', [(.11, .005, 1.31), (.225, -.005, 1.25), (.30, .01, 1.13), (.315, -.08, 1.05), (.30, -.165, 1.06)], [(.056, .060), (.098, .102), (.090, .094), (.088, .092), (.066, .070)], teal, ref=(0, -.4, 1), wave=lambda t, a: 1 + .035 * sin(t * 34))
        k.tube('cuff L', [(.303, -.155, 1.059), (.297, -.195, 1.063)], [.058, .054], must, ref=(0, 0, 1), steps=1)
        k.hand((.297, -.198, 1.063), (-.15, -1, .1), (-1, .1, 0), skin, curl=1.3, s=1.12, side=-1)
    # right arm: gauntlet, raised
    S, E, W = flip(S), flip(E), flip(W)
    k.tube('sleeve R', [(-.11, .005, 1.31), S.lerp(E, .4), E + (E - W) * .02] if neutral else [(-.11, .005, 1.31), (-.23, .0, 1.255), (-.325, .02, 1.17)], [(.056, .060), (.100, .104), (.084, .088)], teal, ref=(0, -.4, 1), wave=lambda t, a: 1 + .035 * sin(t * 20))
    e, w = V((-.335, .02, 1.15)), V((-.415, -.18, 1.30))
    if neutral: e, w = E, W
    fd = (w - e).normalized()
    k.tube('gauntlet', [e, e.lerp(w, .25), e.lerp(w, .7), w], [.062, .088, .092, .076], brass, ref=(0, 0, 1), seg=20)
    for f in (.08, .92):
        p = e.lerp(w, f); k.tube('gauntlet band', [p - fd * .014, p + fd * .014], [.092 if f > .5 else .080] * 2, dark, ref=(0, 0, 1), steps=1, seg=20)
    n = V((-.45, -.85, .45)) if neutral else V((.55, -1, -.2)); n = (n - fd * n.dot(fd)).normalized()
    c = e.lerp(w, .5) + n * .088
    k.tube('dial', [c - n * .012, c + n * .014], [.056] * 2, white, ref=fd, steps=1, seg=28, sub=0)
    k.torus('dial rim', c + n * .012, .056, .008, dark, axis=n)
    up = fd; rt = n.cross(up)
    for a, L in ((.3, .040), (2.2, .028)):
        k.tube('dial hand', [c + n * .018, c + n * .018 + (up * cos(a) + rt * sin(a)) * L], [.0045, .003], dark, ref=n, steps=1, seg=6, outline=0)
    k.hand(w + fd * .005, fd, (.69, 0, -.72) if neutral else (.6, -.5, -.6), dark, curl=.28 if neutral else 1.25, s=1.42, side=1)
    # broken dial halo
    hc = V((0, .34, 1.32))
    for a0, a1 in ((.02, .20), (.23, .47), (.52, .70), (.78, .93)):
        k.torus('halo', hc, .50, .014, glow, start=a0, end=a1, outline=.004, seg=96)
    for i in range(12):
        if i in (4, 9): continue
        a = 2 * pi * i / 12; d = V((cos(a), 0, sin(a))); L = .075 if i % 3 == 0 else .04
        k.tube('halo tick', [hc + d * (.455 - L), hc + d * .455], [.009, .012], glow, ref=(0, -1, 0), steps=1, seg=8, outline=.004)
    # head
    k.mark()
    k.head(1.415, skin, wide=1.04)
    k.face('#27b7a5', '#0f5b66', '#42203a', tilt=.006, open_=1.0, mouth='grin', nose='#6f3a2c')
    k.decal('plaster', [(-.018, k.hz + .285 * k.H), (.018, k.hz + .275 * k.H), (.018, k.hz + .315 * k.H), (-.018, k.hz + .325 * k.H)], toon('#f4efe6', flat=True), .004)
    H, z = k.H, k.hz
    k.hair_cap(hair, line=.72, back=.20)
    import random
    r = random.Random(4)
    for ring, (elev, n_, L) in enumerate(((.30, 11, .10), (.62, 12, .125), (.98, 10, .15), (1.32, 6, .15))):
        for i in range(n_):
            a = 2 * pi * (i + .5 * (ring % 2)) / n_ + r.uniform(-.1, .1)
            front = -cos(a) * -1
            if (ring == 0 and front > .05) or (ring == 1 and front > .55): continue
            c0 = V((0, .010, z + .56 * H))
            d = V((sin(a) * cos(elev), -cos(a) * cos(elev), sin(elev)))
            base = c0 + V((d.x * .108, d.y * .120, d.z * .150))
            out = (d + V((0, .25, .25))).normalized()
            LL = L * r.uniform(.85, 1.2)
            k.lock([base - d * .02, base + d * .03, base + (d + out) * .42 * LL, base + out * LL * 1.15 + V((0, .01, .012))], .046, hair, d=.026, ref=d.cross(V((0, 0, 1))).cross(d) + V((0, .001, 0)), tip_mat=htip)
    for x0, x1, zt in ((-.062, -.104, .52), (.066, .104, .54), (.0, .004, .66)):
        k.lock([(x0, -.075, z + 1.02 * H), (lerp(x0, x1, .4), -.138, z + .93 * H), (x1, -.142, z + .78 * H), (x1 * 1.1, -.128, z + zt * H)], .030, hair, d=.013, tip_mat=htip)
    # goggles pushed up
    k.tube('goggle strap', [(0, .010, z + .80 * H), (0, .010, z + .875 * H)], [(.118, .130)] * 2, dark, steps=1, seg=28)
    for s in (-1, 1):
        p = V((s * .046, -.136, z + .85 * H)); nn = V((s * .28, -1, .28)).normalized()
        k.tube('goggle', [p, p + nn * .034], [.040, .036], brass, ref=(0, 0, 1), steps=1, seg=20)
        k.tube('lens', [p + nn * .028, p + nn * .037], [.028, .027], glow, ref=(0, 0, 1), steps=1, seg=20, outline=0)
    k.grow(1.14, (0, .01, 1.425))
    return k


def toll():
    """Toll: a wandering bell-keeper. Wide hat, paper charms, enormous sleeves, and a bell that ends arguments."""
    k = Kit('Toll')
    skin = toon('#9c654c', '#6d3f3c')
    ind, dind = toon('#4a52a8', '#2c2f6e'), toon('#343a80', '#1f2255')
    lil, brass = toon('#c9b6ee', '#8f78bd'), toon('#e0b04c', '#96652f')
    paper, red = toon('#f6efdc', '#bfae b0'.replace(' ', '')), toon('#cf3f55', '#872640')
    straw, dstraw = toon('#d9bd85', '#9c7a5c'), toon('#a5804f', '#6b4a3c')
    k.tube('torso', [(0, .005, .84), (0, .0, .95), (0, -.005, 1.06), (0, -.01, 1.18), (0, 0, 1.30), (0, .005, 1.36)], [(.128, .10), (.128, .098), (.100, .080), (.124, .094), (.128, .080), (.06, .054)], ind)
    k.tube('neck', [(0, .010, 1.31), (0, .0, 1.44)], [.040, .038], skin)
    # wide trousers
    for s, foot in ((1, (.15, .05)), (-1, (-.17, -.06))):
        def leg(u, v, s=s, foot=foot):
            a = 2 * pi * u
            cx, cy = lerp(s * .066, foot[0], v ** .9), lerp(.0, foot[1], v)
            r = lerp(.088, .158, v ** .8)
            f = 1 + .11 * v * sin(a * 8 + s)
            return V((cx + sin(a) * r * f, cy - cos(a) * r * 1.05 * f, lerp(.98, .135, v)))
        k.cloth('trouser', leg, 56, 22, [dind, lil], closed=True, pick=lambda u, v: 1 if v > .93 else 0, solid=.010)
        k.tube('shin', [(foot[0], foot[1], .24), (foot[0], foot[1], .07)], [.040, .036], paper)
        k.shoe((foot[0], foot[1], .06), (s * .3, -1), dstraw, dind, size=.94, high=.05)
    # crossed collar
    def on_torso(x, zz, off):
        ks = [(1.02, .108, .084), (1.10, .108, .084), (1.18, .124, .094), (1.30, .128, .080), (1.36, .06, .054)]
        for (z0, a0, b0), (z1, a1, b1) in zip(ks, ks[1:]):
            if zz <= z1:
                t = max(0, (zz - z0) / (z1 - z0)); rx, ry = lerp(a0, a1, t), lerp(b0, b1, t); break
        return V((x, -.006 - ry * math.sqrt(max(.02, 1 - (x / rx) ** 2)) - off, zz))
    k.cloth('chest', lambda u, v: on_torso((u - .5) * .098 * (1 - v ** 1.5), 1.358 - v * .150, .004), 8, 8, skin, solid=.003, outline=0)
    for s, off in ((-1, .008), (1, .014)):
        k.tube('collar', [(s * .050, .035, 1.372), (s * .050, -.030, 1.362), on_torso(s * .036, 1.30, off), on_torso(-s * .005, 1.20, off), on_torso(-s * .062, 1.09, off)], [(.019, .008)] * 5, lil, ref=(0, -1, .2), seg=10)
    k.tube('obi', [(0, -.003, .985), (0, -.003, 1.10)], [(.122, .100), (.110, .092)], red, steps=3)
    k.torus('obi cord', (0, -.003, 1.045), .001, .001, brass, outline=0)
    k.tube('cord', [(0, -.003, 1.036), (0, -.003, 1.052)], [(.121, .100)] * 2, brass, steps=1)
    for s in (-1, 1):
        k.tube('bow', [(0, .10, 1.05), (s * .08, .15, 1.09), (s * .135, .155, 1.05), (s * .07, .14, 1.0), (0, .10, 1.04)], [(.012, .03), (.018, .045), (.016, .05), (.016, .04), (.01, .025)], red, ref=(0, 0, 1))
        k.cloth('bow tail', lambda u, v, s=s: V((s * (.03 + .05 * v) + (u - .5) * .07, .135 + .06 * v + .012 * sin(v * 7), 1.03 - v * .46)), 4, 12, red, solid=.007)
    # hip skirt panels
    for s in (-1, 1):
        def panel(u, v, s=s):
            a = s * lerp(.55, 2.3, u); r = .138 + .118 * v
            return V((sin(a) * r * 1.03, -cos(a) * r * .84, .995 - v * .27 - .03 * sin(u * pi)))
        k.cloth('hip panel', panel, 18, 10, [ind, lil], pick=lambda u, v: 1 if v > .88 else 0, solid=.009)
    def apron(u, v):
        x = (u - .5) * lerp(.105, .150, v)
        return V((x, -.118 - .085 * v ** .8 - .006 * cos(u * pi * 2) - .010 * sin(v * 5), .985 - v * .56))
    k.cloth('apron', apron, 10, 24, [paper, red, brass], pick=lambda u, v: 1 if v > .93 or .84 < v < .87 else 0, solid=.007)
    for zz, r in ((.50, .036), (.50, .022)):
        c = apron(.5, zz) + V((0, -.012, 0))
        k.torus('apron seal', c, r, .0035, red, axis=(0, -1, .15), outline=0)
    for i in range(3):
        c = apron(.5, .22 + i * .065) + V((0, -.010, 0))
        k.tube('apron mark', [c - V((.020 - i * .004, 0, 0)), c + V((.020 - i * .004, 0, 0))], [.0045] * 2, red, steps=1, seg=6, outline=0)
    # arms with huge sleeves: right hand holds the bell cord out, left hand rests on the hat brim
    def sleeve(sh, el, wr, drop, name):
        sh, el, wr = V(sh), V(el), V(wr)
        def fn(u, v):
            c = sh.lerp(el, v / .5) if v < .5 else el.lerp(wr, (v - .5) / .5)
            t = ((el - sh) if v < .5 else (wr - el)).normalized().lerp((wr - sh).normalized(), .5).normalized()
            s = t.cross(V((0, 0, 1))).normalized(); q = s.cross(t)
            a = 2 * pi * u
            r = lerp(.056, .075, v)
            low = max(0, -sin(a)) ** 1.2 * drop * v ** 1.7
            return c + s * cos(a) * r * (1 - .25 * v * max(0, -sin(a))) + q * sin(a) * r - V((0, 0, low)) + V((0, 0, .012 * v * sin(a * 6)))
        k.cloth(name, fn, 48, 22, [ind, lil], closed=True, pick=lambda u, v: 1 if v > .91 else 0, solid=.010)
        return (wr - el).normalized()
    fr = sleeve((-.115, .005, 1.31), (-.255, -.02, 1.18), (-.40, -.17, 1.22), .30, 'sleeve R')
    k.tube('forearm R', [(-.36, -.13, 1.21), (-.425, -.197, 1.225)], [.030, .025], skin, ref=(0, 0, 1))
    k.hand((-.425, -.197, 1.225), fr, (0, -.2, -1), skin, curl=1.15, s=.94, side=-1)
    fl = sleeve((.115, .005, 1.31), (.265, -.03, 1.20), (.262, -.13, 1.42), .24, 'sleeve L')
    k.tube('forearm L', [(.263, -.11, 1.37), (.258, -.145, 1.475)], [.030, .025], skin)
    k.hand((.258, -.145, 1.475), (-.12, .05, 1), (-1, .5, 0), skin, curl=.42, s=.94, side=1)
    # bell
    h = V((-.475, -.245, 1.205))
    k.tube('bell rope', [h + V((0, 0, .03)), h - V((0, 0, .10)), h - V((-.004, 0, .20))], [.009] * 3, red, seg=8)
    b = h - V((-.004, 0, .19))
    k.tube('bell', [b, b - V((0, 0, .02)), b - V((0, 0, .07)), b - V((0, 0, .15)), b - V((0, 0, .195)), b - V((0, 0, .215))], [.018, .052, .072, .080, .102, .106], brass, seg=28)
    for dz, r in ((.055, .072), (.165, .091)):
        k.tube('bell band', [b - V((0, 0, dz)), b - V((0, 0, dz + .012))], [r + .004] * 2, dstraw, steps=1, seg=28)
    k.ball('clapper', b - V((0, 0, .225)), .022, dstraw)
    k.cloth('charm', lambda u, v: b + V(((u - .5) * .046, -.086 - .022 * v, -.07 - .115 * v)), 3, 6, paper, solid=.003, outline=.003)
    # head
    k.mark()
    k.head(1.395, skin, wide=.97)
    k.face('#e3b34d', '#8c5227', '#8f78bd', tilt=.002, open_=.80, mouth='smirk', nose='#5a3230')
    k.decal('forehead mark', [(0, k.hz + .655 * k.H), (.007, k.hz + .61 * k.H), (0, k.hz + .565 * k.H), (-.007, k.hz + .61 * k.H)], toon('#cf3f55', flat=True), .003)
    H, z = k.H, k.hz
    k.hair_cap(lil, line=.74, back=.02, grow=1.12)
    for x0, x1, zt, w in ((-.05, -.082, .50, .030), (-.028, -.046, .56, .024), (.030, .050, .56, .024), (.052, .084, .50, .030)):
        k.lock([(x0 * .5, -.07, z + 1.0 * H), (lerp(x0, x1, .5), -.132, z + .90 * H), (x1, -.134, z + .72 * H), (x1 * 1.02, -.120, z + zt * H)], w, lil, d=.012)
    for s in (-1, 1):
        for y, L, w in ((-.070, -.10, .024), (-.030, -.16, .030), (.020, -.17, .034), (.065, -.15, .036)):
            k.lock([(s * .085, y, z + .80 * H), (s * .124, y, z + .50 * H), (s * .128, y - .005, z + .15 * H), (s * .104, y - .022, z + L * H)], w, lil, d=.015, ref=(1, 0, 0))
    for x in (-.06, 0, .06):
        k.lock([(x, .10, z + .7 * H), (x * 1.1, .142, z + .4 * H), (x * 1.1, .140, z + .1 * H), (x * .9, .115, z - .16 * H)], .036, lil, d=.015)
    # hat, tipped back a little
    hc = V((0, .035, z + .80 * H)); tip = .20
    def hat(u, v):
        a = 2 * pi * u; r = .335 * v
        zz = .165 * (1 - v) ** 1.15 - .012 * v + .004 * cos(a * 24) * v
        x, y = sin(a) * r, -cos(a) * r
        return hc + V((x, y * cos(tip) + zz * sin(tip), zz * cos(tip) - y * sin(tip)))
    k.cloth('hat', hat, 72, 18, [straw, dstraw, ind], closed=True, pick=lambda u, v: 2 if v > .94 else (1 if int(v * 18) % 5 == 4 else 0), solid=.010)
    k.ball('hat knob', hat(0, 0) + V((0, .002, .006)), .020, brass)
    for i, a in enumerate((-1.25, -.92, .92, 1.25, 2.3, -2.3)):
        p = hat((a / (2 * pi)) % 1, .93); t = V((cos(a), sin(a), 0))
        L = .17 if i % 2 else .13
        k.cloth('paper charm', lambda u, v, p=p, t=t, L=L, i=i: p + t * (u - .5) * .042 + V((sin(a) * .012 * sin(v * 5 + i), .010 * sin(v * 4 + i), -.008 - v * L)), 3, 8, paper, solid=.003, outline=.003)
        q = p + V((0, 0, -.008 - L * .45))
        out = V((sin(a), -cos(a), 0))
        for dz in (-.022, 0, .022):
            k.tube('charm writing', [q + V((0, 0, dz)) - t * .011 + out * .004, q + V((0, 0, dz)) + t * .011 + out * .004], [.0028] * 2, red, steps=1, seg=6, outline=0)
    k.grow(1.10, (0, .01, 1.405))
    return k


# --------------------------------------------------------------------- scene
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    try: s.render.engine = 'BLENDER_EEVEE'
    except TypeError: s.render.engine = 'BLENDER_EEVEE_NEXT'
    s.eevee.taa_render_samples = 8
    s.view_settings.view_transform = 'Standard'
    s.render.film_transparent = True
    w = bpy.data.worlds.new('w'); s.world = w
    w.use_nodes = True
    if 'Background' in w.node_tree.nodes: w.node_tree.nodes['Background'].inputs[1].default_value = 0
    sun = bpy.data.objects.new('key', bpy.data.lights.new('key', 'SUN'))
    sun.data.energy, sun.data.angle = 3.2, .02
    sun.data.use_shadow = False  # clean two-tone shapes, no noisy self-shadows
    sun.rotation_euler = V((-.45, .95, -.62)).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam); s.camera = cam
    return s, cam


def shoot(s, cam, path, target, angle, dist, lens, size, height=0):
    t = V(target)
    # the light stays over the camera's left shoulder, so back views are lit too
    a = angle - .42
    L = V((-.45, .95, -.62))
    bpy.data.objects['key'].rotation_euler = V((L.x * cos(a) - L.y * sin(a), L.x * sin(a) + L.y * cos(a), L.z)).to_track_quat('-Z', 'Y').to_euler()
    cam.location = t + V((sin(angle) * dist, -cos(angle) * dist, height))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    s.render.resolution_x, s.render.resolution_y = size
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    s, cam = setup()
    save = 'save' in args
    args = [a for a in args if a != 'save']
    makers = dict(quill=quill, rewind=rewind, toll=toll)
    kits = {n: makers[n]() for n in (args or makers)}
    out = os.path.join(HERE, 'renders')
    for n, k in ({} if save else kits).items():
        for m, o in kits.items(): o.col.hide_render = m != n
        shoot(s, cam, f'{out}/{n}-front.png', (0, 0, 1.10), .42, 8.1, 100, (900, 1200), .25)
        shoot(s, cam, f'{out}/{n}-back.png', (0, 0, 1.10), pi + .45, 8.1, 100, (900, 1200), .25)
        shoot(s, cam, f'{out}/{n}-face.png', (0, -.03, k.hz + .13), .30, 3.0, 125, (900, 900), .02)
    if save:
        for i, o in enumerate(kits.values()):
            o.col.hide_render = False
            for ob in o.col.objects: ob.location.x += (i - 1) * 1.35
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'fighters.blend'))
    print('BUILT', {n: len(k.col.objects) for n, k in kits.items()})
