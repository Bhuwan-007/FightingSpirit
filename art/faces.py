"""Rewind's expressions. Every face is a full set of eyes, brows and mouth; the game shows one at a time.
The order is shared with MOODS in src/components/arena/rewind.ts."""
import math
from kit import toon

MOODS = ['calm', 'shout', 'pain', 'shock', 'focus', 'out', 'tired', 'blink']
LASH, BROW, DARK, TEETH, TONGUE, SHADE = '#17111d', '#35182f', '#3c161c', '#f4ece4', '#b5564f', '#7a3f35'
G = 1.13
_m = {}
pi, cos, sin = math.pi, math.cos, math.sin


def lerp(a, b, t): return a + (b - a) * t


def clip(poly, by):
    """Part of polygon `poly` inside the convex polygon `by`."""
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(by, by[1:] + by[:1])) < 0: by = by[::-1]
    for a, b in zip(by, by[1:] + by[:1]):
        side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        out = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            sp, sq = side(p), side(q)
            if sp >= 0: out.append(p)
            if (sp >= 0) != (sq >= 0):
                t = sp / (sp - sq); out.append((lerp(p[0], q[0], t), lerp(p[1], q[1], t)))
        poly = out
        if not poly: return []
    return poly


def mat(color, mood):
    if (color, mood) not in _m:
        m = toon(color, flat=True).copy(); m.name = f'toon {color} mood{mood}'; m['mood'] = mood
        _m[color, mood] = m
    return _m[color, mood]


def build(k):
    H = k.H; Z, M = k.hz + .415 * H, k.hz + .172 * H
    ring = lambda cx, cz, rx, rz, n=22: [(cx + rx * cos(2 * pi * i / n), cz + rz * sin(2 * pi * i / n)) for i in range(n)]
    dense = lambda p, q=7: [(lerp(a[0], b[0], i / q), lerp(a[1], b[1], i / q)) for a, b in zip(p, p[1:] + p[:1]) for i in range(q)]

    def dec(mood, name, pts, color, off, r=3):
        if len(pts) > 2: k.decal(name, pts, mat(color, mood), off, rings=r)['mood'] = mood
    def line(mood, name, pts, w, color, off, n=10): k.stroke(name, pts, w, mat(color, mood), off, n=n)['mood'] = mood

    def eye(mood, s, up=1.0, lo=1.0, angry=0.0, size=1.0, glow=False, look=0.0, droop=0.0):
        """up and lo open the lids; angry pulls the inner corner down, droop the outer one."""
        c = s * .0425
        def m(x, z):
            z = z * (up if z > 0 else lo)
            z -= angry * max(0, min(1, (.012 - x) / .036)) * (1 if z > -.004 else .2) + droop * max(0, min(1, (x + .006) / .034))
            return (c + s * x * G, Z + z * G * 1.04)
        e = [m(*p) for p in ((-.0245, -.0060), (-.0200, .0030), (-.0110, .0088), (.0020, .0128), (.0150, .0128), (.0240, .0080), (.0275, 0),
                             (.0225, -.0085), (.0120, -.0140), (-.0020, -.0152), (-.0140, -.0125))]
        dec(mood, 'eye', e, '#f7f3f2', .0010)
        dec(mood, 'eye', clip([m(-.03, .003), m(-.03, .03), m(.03, .03), m(.03, .0035)], e), '#b9b3cc', .0014)
        ic = (c + s * .0005 + look, Z - .0010); rx, rz = .0156 * size, .0196 * size
        if glow:
            dec(mood, 'eye', clip(ring(*ic, rx, rz), e), '#18a99b', .0018)
            dec(mood, 'eye', clip(ring(*ic, rx * .84, rz * .86), e), '#8ff5e2', .0022)
            dec(mood, 'eye', clip(ring(*ic, .0030, .0080, 12), e), '#0b3f4c', .0031)
        else:
            dec(mood, 'eye', clip(ring(*ic, rx, rz), e), '#0b3f4c', .0018)
            dec(mood, 'eye', clip(ring(*ic, rx * .86, rz * .88), e), '#18a99b', .0022)
            dec(mood, 'eye', clip(clip([(ic[0] - .02, ic[1] + .0015 * size), (ic[0] - .02, ic[1] + .03), (ic[0] + .02, ic[1] + .03), (ic[0] + .02, ic[1] + .0015 * size)], ring(*ic, rx * .87, rz * .89)), e), '#0c6672', .0025)
            dec(mood, 'eye', clip(ring(ic[0], ic[1] - rz * .52, rx * .52, rz * .26, 12), e), '#8ff5e2', .0026)
            dec(mood, 'eye', clip(ring(*ic, .0046 * size, .0072 * size, 12), e), '#0a0a14', .0031)
        for i in range(12):                                                        # clock marks
            a = i * pi / 6; dx, dz = cos(a), sin(a); z0, z1 = ic[1] + dz * rz * .66, ic[1] + dz * rz * .82
            if max(z0, z1) < Z + .011 * up and min(z0, z1) > Z - .013 * lo:
                line(mood, 'eye', [(ic[0] + dx * rx * .66, z0), (ic[0] + dx * rx * .82, z1)], [.0011, .0011], '#0b3f4c' if glow else '#d8fff6', .0029, 1)
        if up > .5:
            dec(mood, 'eye', ring(ic[0] - .0050 * size, Z + .0062 * min(1, up) * size, .0033 * size, .0040 * size, 10), '#ffffff', .0040, 1)
            dec(mood, 'eye', ring(ic[0] + .0052 * size, Z - .0088 * size, .0017 * size, .0020 * size, 8), '#ffffff', .0040, 1)
        line(mood, 'eye', [m(-.0275, -.0085), m(-.0215, .0020), m(-.0110, .0098), m(.0025, .0142), m(.0160, .0142), m(.0265, .0070), m(.0355, .0045)],
             [.0012, .0045, .0062, .0072, .0080, .0070, .0008], LASH, .0036, 16)
        line(mood, 'eye', [m(.0235, .0060), m(.0285, -.0010), m(.0310, -.0030)], [.0050, .0028, .0006], LASH, .0036, 4)
        line(mood, 'eye', [m(-.0060, -.0160), m(.0100, -.0150), m(.0225, -.0092), m(.0270, -.0030)], [.0004, .0016, .0024, .0010], LASH, .0034, 8)
        if not angry: line(mood, 'eye', [m(-.0110, .0150), m(.0020, .0190), m(.0170, .0190), m(.0260, .0145)], [.0004, .0014, .0014, .0004], '#6d3526', .0030, 8)

    def shut(mood, s, bow=-.006, inner=0.0, tight=False):
        c = s * .0425; p = lambda x, z: (c + s * x * G, Z + z)
        line(mood, 'eye', [p(-.0250, -.003 + inner), p(-.0080, -.003 + bow + inner * .4), p(.0120, -.003 + bow), p(.0320, .001)], [.0014, .0066, .0076, .0008], LASH, .0034, 12)
        if tight:
            line(mood, 'eye', [p(-.0235, .004 + inner), p(-.0080, .006 + inner * .3), p(.0060, .008)], [.0006, .0030, .0006], '#6d3526', .0030, 6)
            line(mood, 'eye', [p(.0200, -.010), p(.0290, -.013)], [.0024, .0006], '#6d3526', .0030, 4)
            line(mood, 'eye', [p(.0290, .004), p(.0370, .008)], [.0026, .0006], LASH, .0034, 4)
        else:
            line(mood, 'eye', [p(.0060, -.012 + bow * .3), p(.0100, -.015 + bow * .3)], [.0022, .0006], LASH, .0034, 3)

    def brow(mood, s, inner=0.0, outer=0.0, lift=0.0, w=1.0):
        c = s * .0425; q = lambda x, z, k_: (c + s * x * G, Z + (z + lift + lerp(inner, outer, k_)) * G * 1.04)
        line(mood, 'brow', [q(-.0235, .0140, 0), q(-.0150, .0195, .15), q(.0060, .0275, .5), q(.0230, .0312, .8), q(.0350, .0262, 1)],
             [.0040 * w, .0088 * w, .0080 * w, .0058 * w, .0008], BROW, .0042, 14)

    def grim(mood):
        line(mood, 'mouth', [(-.0170, M + .0004), (-.0060, M - .0004), (.0060, M - .0006), (.0150, M + .0004), (.0195, M + .0026)], [.0008, .0026, .0022, .0028, .0010], DARK, .0016, 12)
        line(mood, 'mouth', [(-.0065, M - .0095), (.0010, M - .0110), (.0080, M - .0092)], [.0004, .0024, .0004], '#7a4030', .0014, 6)

    def roar(mood, w, h, up=.008):
        o = [(-w, M + up), (-w * .4, M + up + .002), (w * .4, M + up + .002), (w, M + up), (w * .92, M - h * .45), (w * .5, M - h), (-w * .5, M - h), (-w * .92, M - h * .45)]
        grow = lambda p, d: [(x + d * (1 if x > 0 else -1), z + d * (1 if z > M - h * .3 else -1)) for x, z in p]
        dec(mood, 'mouth', grow(o, .0014), LASH, .0014, 4)
        dec(mood, 'mouth', o, '#5a1f26', .0019, 4)
        if h > .01: dec(mood, 'mouth', clip([(-w, M + up + .004), (w, M + up + .004), (w * .8, M + up - .0065), (-w * .8, M + up - .0065)], o), TEETH, .0026)
        dec(mood, 'mouth', clip(ring(0, M - h * .95, w * .62, h * .42, 14), o), TONGUE, .0026)

    def grit(mood, w, h):
        o = [(-w, M + h * .5), (0, M + h * .85), (w, M + h * .7), (w * .95, M - h * .8), (0, M - h * .6), (-w * .9, M - h)]
        grow = [(x * 1.10, M + (z - M) * 1.28) for x, z in o]
        dec(mood, 'mouth', dense(grow, 3), LASH, .0016); dec(mood, 'mouth', dense(o, 3), TEETH, .0024)
        line(mood, 'mouth', [(-w * .92, M - h * .22), (0, M + h * .12), (w * .92, M - h * .05)], [.0014] * 3, LASH, .0032, 5)
        for x in (-.5, 0, .5): line(mood, 'mouth', [(w * x, M + h * .62), (w * x, M - h * .62)], [.0011, .0011], '#8d7f86', .0030, 2)

    for s in (-1, 1):
        eye(0, s); brow(0, s)
        eye(1, s, .98, .92, .0050, .84); brow(1, s, -.0055, .0050, 0, 1.2)
        shut(2, s, -.001, -.005, True); brow(2, s, -.0085, -.0010, -.001, 1.15)
        eye(3, s, 1.50, 1.12, 0, .62); brow(3, s, .0110, .0020, .0070)
        eye(4, s, .66, .80, .0040, 1, True); brow(4, s, -.0060, .0010, -.0010, 1.15)
        shut(5, s, -.007); brow(5, s, .0050, -.0050, .0010, .9)
        eye(6, s, .42, .84, 0, .94, False, 0, .0030); brow(6, s, .0040, -.0040, -.0010)
        shut(7, s, -.008); brow(7, s, -.0005, -.0005)
    grim(0); grim(4); grim(7); roar(1, .0235, .0270); grit(2, .0210, .0085); roar(3, .0115, .0180, .004); roar(6, .0110, .0085, .003)
    dec(5, 'mouth', ring(.001, M - .003, .0085, .0050, 12), '#5a1f26', .0018)

    # ---- parts every expression shares
    top = Z + .078
    for a, b in (((-.075, .036), (-.050, .012)), ((-.052, .040), (-.034, .018)), ((-.034, .042), (-.008, .008)), ((-.012, .042), (.010, .020)), ((.008, .042), (.030, .012)), ((.030, .040), (.052, .020)), ((.050, .036), (.074, .004))):
        x0, x1 = a[0], b[0]
        k.decal('hair shadow', dense([(x0, top), (x0, Z + a[1] + .012), (lerp(x0, x1, .55), Z + b[1] + .026), (x1, Z + a[1] + .014), (x1, top)], 4), toon(SHADE, flat=True), .0007, rings=4)
    N = k.hz + .29 * H; f = lambda c: toon(c, flat=True)
    k.stroke('nose', [(.0065, N + .0010), (.0030, N - .0040), (-.0030, N - .0035)], [.0006, .0024, .0006], f('#5f2b25'), .0012, n=6)
    k.stroke('nose', [(-.0035, N + .0240), (-.0020, N + .0140), (-.0015, N + .0080)], [.0004, .0026, .0008], f('#dd9d70'), .0014, n=6)
    for x, z, L in ((.030, -.0265, .0075), (.0385, -.0245, .0105), (.0470, -.0215, .0075)):       # stolen seconds, marked under one eye
        k.stroke('mark', [(x, Z + z), (x + .0012, Z + z - L)], [.0026, .0012], f('#8ff5e2'), .0022, n=3)


def show(k, mood):
    for ob in k.col.objects:
        if 'mood' in ob: ob.hide_render = ob['mood'] != mood
