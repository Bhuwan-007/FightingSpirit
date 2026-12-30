"""Toll, the bell-keeper: model, skeleton and still pictures in the game's current style.
Run: blender --background --python art/toll_redesign.py -- [front side back face walk-0 walk-1 walk-2 shoulder swing land ...] [quick]"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rewind_redesign as RR, rig_rewind as R, quill_redesign as Q, faces
from rewind_redesign import Kit2, tone, flat, curve, lerp, flip
from quill_redesign import tri, spline, aim, turn, head, ik, leg, sag, swing, coat, body, loose, orient
from kit import V, toon
from build_fighters import setup, shoot, HERE
sin, cos, pi, rad = math.sin, math.cos, math.pi, math.radians
OUT = os.path.join(HERE, 'renders', 'toll')
SCALE = 1.08                                              # the whole figure, applied to the skeleton

# Broad and thick: wide shoulders, heavy arms, big hands and feet, a small head.
D_L = Q.D_L; E_ = V((.392, .015, 1.215))
J = dict(shoulder=(.212, .005, 1.415), elbow=tuple(E_), wrist=tuple(E_ + D_L * .262), hip=(.108, .01, .96), knee=(.128, -.008, .53), ankle=(.150, .02, .095))
CHIN, HH = 1.506, .278
HAND = 1.32
GRIP = D_L * .103 + Q.PALM_L * .034
SKIN, SKIN_S = '#9a5f45', '#663a35'
IND, IND_S, LIL, LIL_S, RED, RED_S = '#3a4288', '#22264f', '#c4b4ea', '#8a77b8', '#c23a4c', '#76203a'
BUTT, TOP = -.40, .92                                     # pole ends, measured from the right hand; the bell hangs from TOP


def body_r(z):
    Z = [.50, .70, .90, 1.02, 1.07, 1.15, 1.26, 1.36, 1.43, 1.475, 1.51]
    return (curve(Z, [.325, .288, .238, .206, .200, .206, .226, .232, .210, .164, .112], z), curve(Z, [.265, .232, .190, .166, .158, .156, .164, .158, .132, .106, .086], z))
def at(a, z, g=0):
    x, y = body_r(z); return V((sin(a) * (x + g), .006 - cos(a) * (y + g), z))


# ------------------------------------------------------------------- face
def face(k):
    """Broad, calm and tired: level heavy lids, thick pale brows, gold eyes in the shade of the hat."""
    H = k.H; Z, M = k.hz + .410 * H, k.hz + .165 * H; G = 1.06
    faces._m.clear(); f = lambda c: toon(c, flat=True)
    LASH, BROW, LINE = '#1a1018', '#b3a0dc', '#5a2f2c'
    ring = lambda cx, cz, rx, rz, n=22: [(cx + rx * cos(2*pi*i/n), cz + rz * sin(2*pi*i/n)) for i in range(n)]
    dense = lambda p, q=6: [(lerp(a[0], b[0], i/q), lerp(a[1], b[1], i/q)) for a, b in zip(p, p[1:] + p[:1]) for i in range(q)]
    def dec(mood, pts, color, off, r=3, name='eye'):
        if len(pts) > 2: k.decal(name, pts, faces.mat(color, mood), off, rings=r)['mood'] = mood
    def line(mood, pts, w, color, off, n=12, name='eye'): k.stroke(name, pts, w, faces.mat(color, mood), off, n=n)['mood'] = mood
    def browline(mood, s, inner, outer):
        c = s * .0425; q = lambda x, z, t: (c + s * x * G, Z + (z + lerp(inner, outer, t)) * G)
        line(mood, [q(-.0250, .0215, 0), q(-.0080, .0265, .35), q(.0130, .0290, .7), q(.0350, .0215, 1)], [.0070, .0100, .0086, .0020], '#3b2742', .0040, 14, 'brow')
        line(mood, [q(-.0240, .0215, 0), q(-.0080, .0265, .35), q(.0130, .0290, .7), q(.0335, .0220, 1)], [.0046, .0076, .0062, .0010], BROW, .0046, 14, 'brow')
    # lid: how far the upper lid is open; drop: outer corner; brow: inner and outer lift
    for mood, up, lo, angry, brow, size in ((0, .62, .72, 0, (-.002, -.001), 1), (4, .52, .62, .0030, (-.008, .000), 1), (1, .88, .80, .0050, (-.010, .003), .94), (3, 1.30, 1.0, 0, (.010, .007), .70), (6, .34, .70, 0, (.003, -.005), .95)):
        for s in (-1, 1):
            c = s * .0425
            def m(x, z):
                z = z * (up if z > 0 else lo) - .0014 * max(0, min(1, (x + .004) / .036)) - angry * max(0, min(1, (.012 - x) / .036)) * (z > -.004)
                return (c + s * x * G, Z + z * G)
            e = [m(*p) for p in ((-.0250, -.0050), (-.0205, .0060), (-.0110, .0120), (.0020, .0142), (.0150, .0128), (.0245, .0066), (.0280, -.0010), (.0220, -.0090), (.0110, -.0128), (-.0030, -.0132), (-.0150, -.0108))]
            dec(mood, e, '#efe4dc', .0010)
            dec(mood, faces.clip([m(-.03, .003), m(-.03, .03), m(.03, .03), m(.03, .003)], e), '#a48a98', .0014)
            ic = (c + s * .0008, Z + .0002); rx, rz = .0146 * size, .0172 * size
            for k_, col, off in ((1, '#6e3a12', .0018), (.84, '#e6a92f', .0022)): dec(mood, faces.clip(ring(*ic, rx * k_, rz * k_), e), col, off)
            dec(mood, faces.clip(faces.clip([(ic[0]-.02, ic[1]+.002), (ic[0]-.02, ic[1]+.03), (ic[0]+.02, ic[1]+.03), (ic[0]+.02, ic[1]+.002)], ring(*ic, rx*.85, rz*.85)), e), '#a8691c', .0025)
            dec(mood, faces.clip(ring(ic[0], ic[1] - rz * .48, rx * .56, rz * .26, 12), e), '#ffe58a', .0026)
            dec(mood, faces.clip(ring(*ic, .0044, .0064, 12), e), '#160c10', .0031)
            dec(mood, ring(ic[0] - .0046, Z + .0046 * up, .0027, .0030, 10), '#ffffff', .0040, 1)
            line(mood, [m(-.0275, -.0085), m(-.0215, .0062), m(-.0110, .0132), m(.0025, .0156), m(.0160, .0142), m(.0270, .0070), m(.0345, -.0010)], [.0010, .0046, .0064, .0076, .0078, .0066, .0008], LASH, .0036, 18)
            line(mood, [m(-.0040, -.0140), m(.0100, -.0136), m(.0220, -.0092), m(.0275, -.0020)], [.0004, .0016, .0024, .0010], LASH, .0034, 8)
            line(mood, [m(-.0120, .0210), m(.0030, .0250), m(.0180, .0220), m(.0275, .0140)], [.0004, .0016, .0016, .0004], LINE, .0030, 8)
            line(mood, [(c - s * .014, Z - .0190), (c + s * .002, Z - .0225), (c + s * .015, Z - .0195)], [.0004, .0016, .0004], LINE, .0022, 6)
            browline(mood, s, *brow)
    def shut(mood, s, bow, inner=0.0, tight=False):
        c = s * .0425; p = lambda x, z: (c + s * x * G, Z + z)
        line(mood, [p(-.0260, -.001 + inner), p(-.0080, -.002 + bow + inner * .4), p(.0120, -.003 + bow), p(.0290, -.003)], [.0012, .0062, .0072, .0010], LASH, .0034, 14)
        if tight: line(mood, [p(-.0235, .006 + inner), p(-.0080, .008 + inner * .3), p(.0060, .009)], [.0006, .0030, .0006], LINE, .0030, 6)
    for s in (-1, 1):
        shut(2, s, 0, -.004, True); browline(2, s, -.0095, -.002)
        shut(5, s, -.006); browline(5, s, .003, -.004)
        shut(7, s, -.006); browline(7, s, -.002, -.001)
    for mood in (0, 4, 7):
        line(mood, [(-.0205, M - .0004), (-.0070, M + .0006), (.0070, M + .0004), (.0205, M - .0010)], [.0008, .0030, .0030, .0008], '#451c22', .0016, 12, 'mouth')
        line(mood, [(-.0080, M - .0105), (0, M - .0116), (.0080, M - .0105)], [.0004, .0024, .0004], LINE, .0014, 6, 'mouth')
    def mouth(mood, o, teeth=None, inside='#5a1a24'):
        dec(mood, dense([(x * 1.08, M + (z - M) * 1.18) for x, z in o]), LASH, .0014, 4, 'mouth'); dec(mood, dense(o), inside, .0019, 4, 'mouth')
        if teeth: dec(mood, dense(faces.clip([(-.03, M + .012), (.03, M + .012), (.03, M + teeth), (-.03, M + teeth)], o), 4), '#f3e9e0', .0026, 3, 'mouth')
    mouth(1, [(-.0220, M + .0050), (0, M + .0036), (.0220, M + .0050), (.0190, M - .0090), (.0020, M - .0140), (-.0170, M - .0095)], -.0008)
    mouth(2, [(-.0200, M + .0030), (0, M + .0052), (.0200, M + .0036), (.0190, M - .0060), (0, M - .0048), (-.0185, M - .0066)], inside='#f3e9e0')
    line(2, [(-.0185, M - .0015), (0, M + .0004), (.0188, M - .0010)], [.0013] * 3, LASH, .0032, 5, 'mouth')
    mouth(3, ring(0, M - .0040, .0088, .0098, 14)); mouth(6, ring(0, M - .0010, .0100, .0050, 14)); mouth(5, ring(0, M - .0020, .0070, .0036, 12))
    # shade of the hat, nose, an old break across the bridge, the keeper's mark
    N = k.hz + .29 * H; top = Z + .100
    for x0, x1 in ((-.090, -.045), (-.045, 0), (0, .045), (.045, .090)):
        k.decal('hair shadow', dense([(x0, top), (x0, Z + .026 + .05 * abs(x0)), (x1, Z + .026 + .05 * abs(x1)), (x1, top)], 5), f(SKIN_S), .0007, rings=4)
    k.stroke('nose', [(.0095, N + .0020), (.0050, N - .0042), (-.0050, N - .0036), (-.0090, N + .0010)], [.0006, .0026, .0022, .0006], f('#4a2426'), .0012, n=8)
    k.stroke('nose', [(-.0036, N + .0240), (-.0024, N + .0140), (-.0018, N + .0080)], [.0004, .0028, .0008], f('#c4845f'), .0014, n=6)
    k.stroke('mark', [(-.0190, N + .0215), (-.0020, N + .0275), (.0170, N + .0230)], [.0006, .0042, .0006], f('#c98d78'), .0024, n=8)
    k.decal('mark', dense([(0, Z + .064), (.0065, Z + .051), (0, Z + .036), (-.0065, Z + .051)], 3), f('#e0495a'), .0022, rings=3)


# ------------------------------------------------------------------- hair and hat
PAD = V((.62, -.06, .78)).normalized()                             # which way the shoulder bell points at rest
BRAID = [V(p) for p in ((.030, .108, 1.640), (.055, .185, 1.520), (.075, .222, 1.370), (.085, .240, 1.200), (.090, .268, 1.030), (.092, .300, .870))]
def hat_at(a, r, g=0):
    """Point on the hat: a = 0 front, r = 0 peak .. 1 rim."""
    c, t = V((0, .022, CHIN + .775 * HH)), rad(7)
    x, y, z = sin(a) * r * .335, -cos(a) * r * .335, .150 * max(0, 1 - r) ** 1.12 - .020 * r + g
    return c + V((x, y * cos(t) + z * sin(t), z * cos(t) - y * sin(t)))
def rim(a):
    """The rim, with one broken bite over the left temple."""
    d = (a - .98 + pi) % (2 * pi) - pi; w = max(0, 1 - abs(d) / .30); return 1 - (.05 + .26 * w ** .5 + .05 * tri(d * 4.1)) * (w > 0) + .010 * tri(a * 5.3)


def hair(k):
    root, tips, shine = tone('#c4b4ea', '#8a77b8'), tone('#8d79c4', '#5d4c92'), flat('#f1e9ff')
    M = [root, tips, shine]; H = k.H; C = V((0, .012, k.hz + .60 * H)); E = V((.105, .125, .104))
    def on(az, el, r=1.0):
        a, e = rad(az), rad(el); return C + V((sin(a) * cos(e) * E.x, -cos(a) * cos(e) * E.y, sin(e) * E.z)) * r
    nrm = lambda p: V(((p.x - C.x) / E.x, (p.y - C.y) / E.y, (p.z - C.z) / E.z)).normalized()
    def cap(u, v):
        a = 2 * pi * u; front = (1 + cos(a)) / 2; return on(math.degrees(a), lerp(lerp(-52, 30, front ** 1.2), 90, v), 1.03 + .012 * tri(u * 13) * (1 - v))
    k.cloth('hair cap', cap, 60, 12, root, closed=True, solid=.004, outline=.003)
    lock = lambda ps, w, sh=None, tip=.82, th=.013: k.clump([on(*p) for p in ps], w, th, M, nrm, sh, tip)
    # a heavy, blunt fringe parted in the middle, and side hair to the jaw
    for ps, w in ((((4, 50, 1.05), (-10, 36, 1.17), (-22, 14, 1.18), (-30, -10, 1.15)), .034), (((6, 50, 1.05), (14, 36, 1.17), (24, 14, 1.18), (31, -6, 1.15)), .034),
                  (((-10, 50, 1.05), (-32, 36, 1.18), (-46, 6, 1.18), (-54, -30, 1.17)), .036), (((12, 50, 1.05), (34, 36, 1.18), (48, 6, 1.18), (55, -34, 1.17)), .036)):
        lock(ps, w, (.44, .53))
    for sg in (1, -1):
        for az, end, r, w in ((66, -66, 1.36, .036), (86, -70, 1.44, .040), (110, -66, 1.40, .042), (136, -60, 1.32, .042)):
            lock(((sg * az, 40, 1.04), (sg * az, 8, 1.19), (sg * az, -30, 1.24), (sg * (az - 6), end, r)), w, (.36, .45) if az < 100 else None, .84)
    for az in (160, 180, 200): lock(((az, 40, 1.04), (az, 0, 1.18), (az, -34, 1.20), (178, -58, 1.24)), .044)
    # one thick braid down the back, weighed with a small bell
    P = lambda t: spline(BRAID, t); fat = lambda t: lerp(.036, .023, t); n = 9
    for i in range(n):
        for s in (-1, 1):
            t0 = (i + (.5 if s > 0 else 0)) / n * .90; a, b = P(t0), P(min(.97, t0 + .15)); r = fat(t0); x = V((1, 0, 0))
            k.tube('pony', [a + x * s * r * .72 + V((0, .004, 0)), a.lerp(b, .5) + x * s * r * .55 + V((0, r * .5, 0)), b - x * s * r * .15], [(r * .55, r * .55), (r * .85, r * .8), (r * .34, r * .34)], root if i < 7 else tips, steps=4, seg=12, outline=.004)
    a, b = P(.93), P(1); red, brass = tone(RED, RED_S), tone('#d49a3c', '#84491f', '#ffdf8c', hi=.97)
    k.tube('pony', [a + V((0, 0, .016)), a - V((0, 0, .016))], [.025, .025], red, steps=2, outline=.004)
    k.tube('pony', [b + V((0, 0, .015)), b - V((0, 0, .010)), b - V((0, 0, .050)), b - V((0, 0, .066))], [.010, .024, .029, .037], brass, steps=3, outline=.004)


def hat(k):
    straw, band, dark = tone('#c2a067', '#7f6246', '#e3c68b', cut=.38, hi=.96), tone('#8f7046', '#5a4336'), tone('#4a3a4c', '#2c2338')
    paper, red = tone('#ece2cd', '#a594a4'), flat('#b52f42')
    k.cloth('hat', lambda u, v: hat_at(2 * pi * u, v * rim(2 * pi * u), .0025 * tri(v * 4.5)), 120, 18, [straw, band, tone(IND, IND_S)], closed=True, pick=lambda u, v: 2 if v > .945 else 1 if int(v * 18) in (5, 11) else 0, solid=.009)
    k.cloth('hat', lambda u, v: hat_at(2 * pi * u, v * rim(2 * pi * u) * .985, -.010), 80, 8, dark, closed=True, solid=.002, outline=0)
    k.tube('hat', [hat_at(0, 0, .012), hat_at(0, 0, .030), hat_at(0, 0, .042)], [.020, .017, .003], tone('#d49a3c', '#84491f', '#ffdf8c'), steps=2)
    for i, (a, L) in enumerate(((-1.95, .150), (-1.62, .115), (1.55, .150), (2.35, .120), (-2.3, .140))):
        p = hat_at(a, .92, -.012); t = V((cos(a), sin(a), 0)); o = V((sin(a), -cos(a), 0))
        slip = lambda u, v, off=0: p + t * (u - .5) * .040 + o * (.006 * sin(v * 5 + i) + off) - V((0, 0, .004 + v * L))
        k.cloth('hat', slip, 3, 8, paper, solid=.003, outline=.0035)
        for v0, v1, u0, u1, w in ((.14, .22, .2, .8, .05), (.34, .26, .2, .8, .05), (.46, .54, .3, .7, .05), (.70, .70, .2, .8, .09)):
            for sd in (-1, 1): k.cloth('hat', lambda u, v: slip(lerp(u0, u1, v) + (u - .5) * w * 0, lerp(v0, v1, v) + (u - .5) * w, sd * .0032), 1, 4, red, solid=0, outline=0, sub=0)


# ------------------------------------------------------------------- body
def rope(k, name, path, r, mat, turns, n=60, strands=3, close=False):
    """Twisted rope along path(t)."""
    for j in range(strands):
        pts = []
        for i in range(n + 1):
            t = i / n; p = path(t); g = (path(t + .004) - path(t - .004)).normalized(); s = g.cross(V((.03, .05, 1))); s = (s if s.length > .2 else g.cross(V((0, 1, 0)))).normalized(); q = s.cross(g); a = 2 * pi * (t * turns + j / strands)
            pts.append(p + (s * cos(a) + q * sin(a)) * r * .52)
        k.tube(name, pts, [r * .62] * len(pts), mat, steps=1, seg=8, outline=.004, cap=not close)


def bronze(k, name, c, ax, prof, mats, ref=(0, -1, 0), nu=48, cut=None, solid=.012, pick=None):
    """A bell wall: prof lists (distance along the axis, radius)."""
    ax = V(ax).normalized(); s = V(ref); s = (s - ax * s.dot(ax)).normalized(); q = ax.cross(s); D, W = [p[0] for p in prof], [p[1] for p in prof]
    def f(u, v, off=0):
        a = 2 * pi * u; v = v * (cut(a) if cut else 1); d = lerp(D[0], D[-1], v); return V(c) + ax * d + (s * cos(a) + q * sin(a)) * (curve(D, W, d) + off)
    k.cloth(name, f, nu, 20, mats, closed=True, pick=pick, solid=solid); return f


def toll():
    RR.J.update(J); RR.CHIN, RR.HH = CHIN, HH; Q.GRIP = GRIP
    k = Kit2('Toll')
    skin, ind, dind, lil, red = tone(SKIN, SKIN_S), tone(IND, IND_S), tone('#2a2d55', '#191a35'), tone(LIL, LIL_S), tone(RED, RED_S)
    coal, wrap, paper = tone('#2b2838', '#181522'), tone('#cfc2b2', '#8d7f90'), tone('#ece2cd', '#a594a4')
    brass, old, wood = tone('#c98f3a', '#7a4522', '#ffd98a', cut=.40, hi=.95), tone('#8a5a2c', '#54301f'), tone('#5c3a34', '#33201f', '#95665a')
    fold, dfold, sfold = flat('#1c1f45'), flat('#12122a'), flat('#5a332f')
    S, E, W = (V(J[n]) for n in ('shoulder', 'elbow', 'wrist')); hip, kn, an = (V(J[n]) for n in ('hip', 'knee', 'ankle'))

    # Trousers bunched over wrapped shins; thick wooden-soled sandals
    for m in (V, flip):
        P = [m(p) for p in ((.100, .012, .965), (.112, .008, .85), (.124, .002, .70), (.132, .002, .54), (.140, .010, .42), (.146, .016, .345), (.148, .018, .305))]
        pleat = lambda t, a: 1 + .045 * tri(a * 7 / (2 * pi) + .2) * min(1, t * 3) + .06 * tri(t * 11 + .1 * sin(a * 2)) * max(0, min(1, (t - .70) / .1))
        lg = k.tube('leg', P, [(.108, .122), (.126, .140), (.130, .142), (.128, .138), (.124, .132), (.116, .122), (.080, .084)], dind, wave=pleat, steps=7, seg=36)
        k.limb_creases(lg, m(hip), m(kn), .13, ((.15, .35, 1.05, .22, .009), (.30, -.7, 1.10, -.55, .008), (.20, 2.6, 1.05, 2.8, .009), (.35, 1.5, 1.05, 1.45, .008)), dfold)
        x = m(an).x; sg = 1 if x > 0 else -1
        t = V((sg * .16, -1, 0)).normalized(); g = lambda f, z: V((x, .02, 0)) + t * f + V((0, 0, z))
        k.tube('boot shaft', [(x, .020, .06), (x, .020, .13), (x, .018, .22), (x, .016, .33)], [(.058, .068), (.057, .065), (.070, .078), (.080, .084)], wrap, steps=4)
        for i in range(5):
            z = .130 + i * .040; r = lerp(.0600, .0780, i / 4); s_ = (1 if i % 2 else -1) * .008
            k.tube('strap', [(x, .0195, z - .015 + s_), (x, .0190, z + .015 + s_)], [(r + .003, r + .009)] * 2, wrap, steps=1, outline=.003)
        k.tube('strap', [(x, .0185, .300), (x, .0185, .324)], [(.088, .092)] * 2, red, steps=1, outline=.004)
        k.tube('shoe', [g(-.080, .072), g(-.035, .080), g(.05, .076), g(.13, .064), g(.185, .056), g(.212, .050)], [(.036, .032), (.052, .050), (.055, .046), (.060, .031), (.050, .023), (.020, .010)], wrap, ref=(0, 0, 1), steps=4)
        k.tube('sole', [g(-.105, .023), g(-.060, .023), g(.03, .023), g(.13, .023), g(.195, .024), g(.230, .026)], [(.042, .021), (.061, .023), (.061, .023), (.067, .023), (.058, .021), (.030, .017)], wood, ref=(0, 0, 1), steps=3)
        for f0, f1 in ((.055, .110), (.150, .110)):
            for sd in (-1, 1): k.tube('shoe', [g(f1, .100 if f1 < .12 else .09) if False else g(.135, .096), g(lerp(f0, .135, .4), .098) + V((sd * .035, 0, -.004)), g(f0, .060) + V((sd * .060, 0, -.012))], [.009, .010, .009], red, ref=(0, 0, 1), steps=3, seg=8, outline=.003) if f0 < .1 else None
    k.tube('hips', [(0, .010, .865), (0, .010, .90), (0, .008, .97), (0, .006, 1.05)], [(.11, .09), (.200, .146), (.200, .150), (.176, .146)], dind, steps=4)
    # Dark sleeveless wrap, a thick neck and strong slopes to the shoulders
    top = k.tube('torso', [(0, .008, 1.00), (0, .002, 1.08), (0, -.004, 1.20), (0, -.008, 1.32), (0, .0, 1.41), (0, .010, 1.475)], [(.190, .150), (.186, .146), (.204, .152), (.220, .156), (.204, .128), (.112, .086)], coal, steps=6)
    tr = k.surface(top)
    for z0, z1 in ((1.36, 1.29), (1.29, 1.22), (1.22, 1.15)): k.crease(top, tr, [(-.17, -.12, z1), (-.10, -.16, lerp(z0, z1, .4)), (-.01, -.17, z0)], .007, dfold)
    k.crease(top, tr, [(-.150, -.08, 1.40), (-.110, -.14, 1.300), (-.030, -.16, 1.275)], .008, dfold)
    k.tube('neck', [(0, .018, 1.425), (0, .012, 1.50), (0, .008, 1.58)], [(.122, .092), (.078, .074), (.066, .066)], skin, tip_mat=flat(SKIN_S), tip_from=.55, steps=5)
    # Robe worn off the right shoulder
    def topz(a): t = min(1, max(0, (sin(a) + .50) / .85)); return lerp(1.150, 1.492, t * t * (3 - 2 * t))
    def robe(u, v):
        a = 2 * pi * u; z = lerp(topz(a), 1.030, v); return at(a, z, .012 + .005 * tri(a * 2.3 + z * 11) * max(0, min(1, (1.18 - z) / .1)))
    jk = k.cloth('jacket', robe, 96, 26, [ind, lil], closed=True, pick=lambda u, v: 1 if v < .085 else 0, solid=.013); tj = k.surface(jk)
    for a0, z0, a1, z1, w in ((.25, 1.08, .9, 1.22, .010), (.7, 1.07, 1.35, 1.18, .009), (-.2, 1.07, .45, 1.32, .009), (pi - .25, 1.08, pi - .95, 1.22, .010), (pi + .15, 1.07, pi - .5, 1.32, .009), (pi - .7, 1.07, pi - 1.3, 1.16, .009)):
        k.crease(jk, tj, [at(lerp(a0, a1, t), lerp(z0, z1, t) + .010 * sin(pi * t), .02) for t in (0, .5, 1)], w, fold)
    # the bell-keeper's seal on the back: a struck ring
    def back(x, z, off): rx, ry = body_r(z); return V((x, .006 + (ry + .020) * math.sqrt(max(0, 1 - (x / (rx + .020)) ** 2)) + off, z))
    for r0, r1, a0, a1 in ((.030, .040, 0, 1), (.054, .061, .06, .94), (.074, .079, .13, .87)):
        k.cloth('back emblem', lambda u, v: back(.055 + cos(2*pi*lerp(a0, a1, u) + pi/2) * lerp(r0, r1, v), 1.235 + sin(2*pi*lerp(a0, a1, u) + pi/2) * lerp(r0, r1, v), .004), 40, 1, lil, solid=.003, outline=0, sub=0)

    # Skirts of the robe: heavy, straight, worn at the hem
    for s in (1, -1):
        for q, (a0, a1) in dict(F=(.50, 1.60), B=(1.54, pi - .03)).items():
            def panel(u, v, inner=0, s=s, a0=a0, a1=a1, q=q):
                hem = .445 - .03 * (q == 'B') + .026 * abs(tri(u * 2.5 + (.15 if q == 'B' else .4) + .2 * s)) + .010 * abs(tri(u * 9 + .1))
                z = lerp(1.050, hem, v); d = max(0, 1.03 - z); a = lerp(a0, a1, u); rx, ry = body_r(max(.52, z))
                f = (.016 * sin(a * 7 + 1) + .007 * sin(a * 15)) * min(1, d / .4)
                gg = .016 + .036 * min(1, d / .16) + .020 * d + f - inner
                return V((s * sin(a) * (rx + gg), .006 - cos(a) * (ry + gg) + .04 * d ** 1.4, z))
            k.cloth('panel' + q, panel, 48, 30, [ind, lil, dind], pick=lambda u, v: 1 if .84 < v < .93 or (u < .025 or u > .975) and v < .93 else 2 if v >= .93 else 0, solid=.009)
            k.cloth('panel' + q, lambda u, v: panel(u * .97 + .015, v * .985, .009), 40, 22, tone(LIL_S, '#5d4c86'), solid=.002, outline=0)
    # Paper-pale front cloth with the seal
    def apron(u, v, off=0): return V(((u - .5) * lerp(.150, .195, v), -.196 - .062 * v ** .8 - .010 * cos((u - .5) * 5) - .010 * sin(v * 5) - off, 1.005 - v * (.545 + .030 * tri(u * 2.5 + .2) * (v > .9))))
    k.cloth('sash', apron, 14, 26, [paper, red], pick=lambda u, v: 1 if v > .92 or .85 < v < .885 else 0, solid=.008)
    for r0, r1, a0, a1 in ((.017, .024, 0, 1), (.035, .040, .06, .94), (.050, .054, .13, .87)):
        k.cloth('sash', lambda u, v: apron(.5 + cos(2*pi*lerp(a0, a1, u) + pi/2) * lerp(r0, r1, v) / .175, .50 - sin(2*pi*lerp(a0, a1, u) + pi/2) * lerp(r0, r1, v) / .55, .0065), 36, 1, flat('#b52f42'), solid=0, outline=0, sub=0)
    # Belt: a thick twisted bell rope, knotted at the left hip
    def waist(t, g=.030, z=1.030): a = 2 * pi * t; return at(a, z, g)
    rope(k, 'belt', lambda t: waist(t), .036, red, 11, 110, close=True)
    kx = at(.72, 1.030, .060); k.ball('buckle', kx, (.050, .040, .046), red); k.ball('buckle', kx + V((.030, -.004, -.030)), (.036, .032, .036), red)
    for dx, L in ((.012, .30), (.050, .24)):
        o = kx + V((dx, -.002, -.030)); rope(k, 'hip rope', lambda t: o + V((.040 * t, -.018 * sin(t * 3), -L * t)), .019, red, 5, 24)
        e_ = o + V((.040, -.004, -L)); k.tube('hip rope', [e_ + V((0, 0, .012)), e_ - V((0, 0, .008))], [.024, .024], brass, steps=1, outline=.004)
        k.tube('hip rope', [e_, e_ - V((0, 0, .035)), e_ - V((0, 0, .075))], [.016, .026, .020], red, steps=3, outline=.004)

    # ---- left arm: deep sleeve under half a broken temple bell
    a, e, w = S, E, W; d = (w - e).normalized()
    wv = lambda t, g: 1 + .035 * tri(t * 7 + .2 * sin(g + 1)) * min(1, max(0, (t - .45) / .2))
    sl = k.tube('sleeve', [V((.110, .006, 1.395)), a.lerp(e, .10), a.lerp(e, .55), a.lerp(e, .95), e + d * .03], [(.066, .084), (.092, .102), (.084, .090), (.088, .092), (.080, .084)], ind, wave=wv, steps=8)
    k.limb_creases(sl, a, e, .10, ((.55, -.8, .70, .5, .010), (.74, .8, .88, -.5, .010), (.55, 2.3, .72, 3.6, .010)), fold)
    L = (w - e).length; pm = Q.PALM_L
    def bell(u, v, inner=0):
        g = 2 * pi * u; o = v ** 1.15; bk = max(0, sin(g)); ry = lerp(.092, .104, o) + .150 * o * bk ** .8; rx = lerp(.086, .096, o) * (1 + .05 * sin(g * 5) * o)
        cl = math.sqrt(max(0, 1 - (1 - min(1, v / .16)) ** 2)); return e + d * (lerp(-.086, L - .035, v) - .030 * o * bk) + pm * cos(g) * (rx * cl - inner) + V((0, 1, 0)) * sin(g) * (ry * cl - inner)
    k.cloth('bell', bell, 56, 24, [ind, lil], closed=True, pick=lambda u, v: 1 if v > .86 else 0, solid=.010)
    k.cloth('bell', lambda u, v: bell(u, .22 + v * .77, .010), 48, 14, tone(LIL_S, '#5d4c86'), closed=True, solid=.002, outline=0)
    k.ball('bell', e - d * .060, .034, ind, outline=0)
    ax = PAD; c = S + ax * .150 + V((.004, 0, 0))
    chip = lambda g: 1 - .24 * max(0, 1 - abs((g - 1.1 + pi) % (2 * pi) - pi) / .42) ** .6 - .13 * max(0, 1 - abs((g - 4.4 + pi) % (2 * pi) - pi) / .25) + .015 * tri(g * 2.7)
    prof = ((0, .004), (.006, .060), (.030, .104), (.070, .130), (.120, .142), (.165, .150), (.200, .172))
    pf = bronze(k, 'shoulder pad', c, -ax, prof, [brass, old], cut=chip, pick=lambda u, v: 1 if .40 < v < .47 or .80 < v < .86 else 0)
    k.tube('shoulder pad', [c - ax * .004, c + ax * .012, c + ax * .026], [.030, .026, .008], old, ref=(0, 1, 0), steps=2)
    for i in range(16):                                        # raised studs, as on temple bells
        for v in (.55, .68):
            if chip(2 * pi * i / 16) > .92: k.ball('shoulder pad', pf(i / 16, v, .008), .0095, brass, outline=.003)
    for pts in (((.175, .84), (.185, .62), (.150, .50), (.170, .30)), ((.185, .62), (.225, .52), (.215, .40))):
        q = [pf(u, v, .0085) for u, v in pts]; k.tube('shoulder pad', q, [.0055] * (len(q) - 1) + [.0012], flat('#2a1620'), steps=3, seg=6, outline=0)
    # strap across the chest that holds it
    for sd in (-1, 1):
        path = [at(a if sd < 0 else pi - a, z, .026) for a, z in ((1.05, 1.435), (.62, 1.36), (.05, 1.24), (-.45, 1.13), (-.78, 1.035))]
        rope(k, 'back emblem', lambda t: spline(path, max(0, min(1, t))), .017, red, 6, 28)
    k.tube('forearm', [e, e.lerp(w, .4), e.lerp(w, .8), w + d * .004], [(.060, .060), (.060, .062), (.046, .050), (.036, .042)], coal, steps=4)
    k.tube('forearm', [w - d * .030, w - d * .006], [(.044, .050)] * 2, red, steps=1, outline=.003)
    k.hand(w, d, pm, skin, curl=.30, s=HAND, side=1)

    # ---- right arm: bare and strong, rope-bound at the wrist
    a, e, w = flip(S), flip(E), flip(W); d = (w - e).normalized()
    arm = k.tube('sleeve', [flip((.105, .006, 1.400)), a.lerp(e, .06), a.lerp(e, .42), a.lerp(e, .80), e + d * .03], [(.082, .092), (.104, .108), (.088, .094), (.068, .072), (.068, .070)], skin, steps=8)
    k.limb_creases(arm, a, e, .10, ((.30, -1.2, .48, -.3, .008), (.52, 1.0, .78, .55, .007), (.40, 2.4, .62, 3.0, .007)), sfold)
    k.tube('forearm', [e, e.lerp(w, .28), e.lerp(w, .70), w + d * .004], [(.067, .068), (.076, .078), (.058, .062), (.041, .047)], skin, steps=5)
    k.tube('forearm', [e.lerp(w, .44), e.lerp(w, .97)], [(.0755, .0785), (.0490, .0550)], wrap, steps=3)
    for i in range(4):
        t = .50 + i * .125; r = lerp(.0735, .0520, i / 3); k.tube('forearm', [e.lerp(w, t) - d * .010 + V((0, 0, .004 * (-1) ** i)), e.lerp(w, t) + d * .010 - V((0, 0, .004 * (-1) ** i))], [(r + .003, r + .007)] * 2, wrap, steps=1, outline=.003)
    k.tube('forearm', [e.lerp(w, .36), e.lerp(w, .45)], [(.0830, .0850), (.0800, .0825)], brass, steps=1, outline=.004)
    k.hand(w, d, flip(pm), skin, curl=.30, s=HAND, side=-1)

    # ---- carrying pole with the bell hanging from its end
    G0 = flip(W) + flip(GRIP); q = lambda t: G0 + V((0, -t, 0)); up = (0, 0, 1)
    k.tube('staff', [q(BUTT), q(0), q(TOP)], [.0185, .0175, .0240], wood, ref=up, seg=14, steps=6)
    for t, w_, r in ((BUTT + .015, .030, .030), (TOP - .015, .035, .034), (TOP - .13, .010, .031), (.185, .008, .025), (-.165, .008, .025)): k.tube('staff', [q(t - w_), q(t + w_)], [r, r], brass, ref=up, seg=16, steps=1, outline=.004)
    for i in range(12): k.tube('staff', [q(-.145 + i * .0265 - .012), q(-.145 + i * .0265 + .012)], [.0205] * 2, red if i % 2 else tone('#a32e42', '#66192f'), ref=up, seg=12, steps=1, outline=.0025)
    h = q(TOP - .055); k.torus('staff', h, .046, .011, old, axis=(0, 1, 0))
    B0 = h - V((0, 0, .050)); mouth = .205
    k.torus('bronze', B0 - V((0, 0, .018)), .030, .012, brass, axis=(1, 0, 0))
    prof = ((.045, .004), (.050, .075), (.075, .122), (.130, .150), (.240, .163), (.360, .172), (.420, .186), (.470, mouth), (.485, mouth))
    bf = bronze(k, 'bronze', B0, (0, 0, -1), prof, [brass, old], pick=lambda u, v: 1 if .22 < v < .255 or .56 < v < .60 or .82 < v < .855 else 0, solid=.016)
    k.cloth('bronze', lambda u, v: bf(u, .30 + .69 * v, -.012), 36, 8, tone('#4a2c22', '#2a1820'), closed=True, solid=.002, outline=0)
    for i in range(18):
        for v in (.33, .42, .51): k.ball('bronze', bf(i / 18, v, .010), .0105, brass, outline=.003)
    k.ball('bronze', B0 - V((0, 0, .465)), .036, old); k.tube('bronze', [B0 - V((0, 0, .1)), B0 - V((0, 0, .45))], [.010, .012], old, steps=2, seg=8)
    for u0, wd in ((.02, .10), (.52, .10)):                    # sealing strips pasted over the wall
        sl_ = lambda u, v, off=0: bf(u0 + (u - .5) * wd, .27 + .56 * v, .017 + off)
        k.cloth('bronze', sl_, 6, 10, paper, solid=.004, outline=.0035)
        for v0, v1, a0, a1, w_ in ((.10, .16, .2, .8, .045), (.24, .18, .2, .8, .045), (.76, .82, .2, .8, .045), (.90, .84, .2, .8, .045)):
            k.cloth('bronze', lambda u, v: sl_(lerp(a0, a1, v) + (u - .5) * w_ * 0, lerp(v0, v1, v) + (u - .5) * w_, .0045), 1, 5, flat('#b52f42'), solid=0, outline=0, sub=0)
        for r0, r1 in ((.10, .17), (.27, .33)):
            k.cloth('bronze', lambda u, v: sl_(.5 + cos(2*pi*u) * lerp(r0, r1, v), .50 + sin(2*pi*u) * lerp(r0, r1, v) * .42, .0045), 24, 1, flat('#b52f42'), solid=0, outline=0, sub=0)
    n0 = len(k.col.objects); k.skull(skin); face(k); faces.show(k, 0); hair(k)
    for ob in list(k.col.objects)[n0:]:                        # a broader head than the others
        if not ob.name.startswith('pony'):
            for v in ob.data.vertices: v.co.x *= 1.07
    hat(k)
    return k


# --------------------------------------------------------------- skeleton
def skeleton():
    RR.J.update(J); B = RR.skeleton()
    for n in ('Halo', 'Watch', 'Dial', 'Tail_L', 'Tail_R', 'TailEnd_L', 'TailEnd_R', 'Hair', 'HairBack'): del B[n]
    for s, m in (('L', V), ('R', flip)):
        B[f'Foot_{s}'] = (m(J['ankle']), m((.165, -.095, .035)), f'Shin_{s}'); B[f'Toe_{s}'] = (m((.165, -.095, .035)), m((.178, -.185, .030)), f'Foot_{s}')
        for q, a in (('F', 1.05), ('B', 2.35)):
            p = [m(at(a, z, g)) for z, g in ((1.02, .02), (.735, .06), (.45, .07))]
            B[f'Coat{q}_{s}'] = (p[0], p[1], 'Hips'); B[f'Coat{q}E_{s}'] = (p[1], p[2], f'Coat{q}_{s}')
        B[f'Sleeve_{s}'] = (m(J['elbow']), m(J['wrist']), f'Forearm_{s}')
    for s, m in (('L', V), ('R', flip)):                       # finger joints where these bigger hands bend
        w, d, pm = m(J['wrist']), m(D_L), m(Q.PALM_L); a = w + d * .072 * HAND; b = a + d * .024 * HAND + pm * .006 * HAND
        B[f'Hand_{s}'] = (w, a, f'Forearm_{s}'); B[f'Fingers1_{s}'] = (a, b, f'Hand_{s}'); B[f'Fingers2_{s}'] = (b, b + d * .035 * HAND + pm * .018 * HAND, f'Fingers1_{s}')
    B['Sash'] = (V((0, -.200, 1.00)), V((0, -.235, .74)), 'Hips'); B['SashEnd'] = (V((0, -.235, .74)), V((0, -.250, .47)), 'Sash')
    k = at(.72, 1.0, .06); B['HipRope'] = (k, k + V((.04, 0, -.30)), 'Hips')
    B['Pad'] = (V(J['shoulder']), V(J['shoulder']) + PAD * .15, 'Shoulder_L')
    for i, (a, b) in enumerate(((0, 2), (2, 4), (4, 5))): B[f'Pony{i+1}'] = (BRAID[a], BRAID[b], f'Pony{i}' if i else 'Head')
    G0 = flip(J['wrist']) + flip(GRIP); h = G0 + V((0, -(TOP - .055), -.046))
    B['Staff'] = (G0, G0 + V((0, -.12, 0)), 'Hand_R'); B['Bell'] = (h, h + V((0, 0, -.30)), 'Staff'); B['GripL'] = (V(J['wrist']), B['Hand_L'][1], 'Staff')
    return B


def bind(ob, rig, B):
    base = ob.name.split('.')[0]; sm = R.smooth
    if base == 'bronze': f = lambda p: {'Bell': 1}
    elif base == 'hip rope': f = lambda p: {'HipRope': 1}
    elif base == 'sash': f = lambda p: (lambda a, b: {'Hips': 1 - a, 'Sash': a * (1 - b), 'SashEnd': a * b})(sm((1.0 - p.z) / .08), sm((.83 - p.z) / .18))
    elif base in ('hat', 'mark', 'hair shadow'): f = lambda p: {'Head': 1}
    elif base == 'shoulder pad': f = lambda p: {'Pad': 1}
    else: return Q.bind(ob, rig, B)
    for v in ob.data.vertices:
        w = {b: x for b, x in f(v.co).items() if x > .002}; t = sum(w.values())
        for b, x in w.items(): (ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)).add([v.index], x / t, 'REPLACE')
    ob.parent = rig; m = ob.modifiers.new('skeleton', 'ARMATURE'); m.object = rig; ob.modifiers.move(len(ob.modifiers) - 1, 0)


# ----------------------------------------------------------------- posing
def seat(rig):
    """The shoulder bell rides on the arm: its mouth opens down the sleeve and in over the shoulder, wherever the arm points."""
    arm = (Q.head(rig, 'Forearm_L') - Q.head(rig, 'UpperArm_L')).normalized(); turn = rig.pose.bones['Chest'].matrix.to_3x3() @ rig.data.bones['Chest'].matrix_local.to_3x3().inverted()
    rig.pose.bones['Pad'].matrix_basis.identity(); Q.upd(); R.aim(rig, 'Pad', turn @ V((.60, 0, .60)) - arm * .58)


def grip(r, s, point, along, pole, k=.80, push=(0, 0, 0)):
    """Like Quill's grip, but settles slowly so that short, thick arms reach the pole exactly."""
    m = V if s == 'L' else flip; rest = Q.basis((0, -1, 0), m(D_L)).transposed(); g = m(GRIP); hd = V(point) - head(r, f'UpperArm_{s}') + V(push)
    for i in range(14):
        M = Q.basis(along, hd) @ rest; ik(r, f'UpperArm_{s}', f'Forearm_{s}', V(point) - M @ g, pole)
        hd = hd.normalized().lerp((head(r, f'Hand_{s}') - head(r, f'Forearm_{s}')).normalized(), .35) + V(push)
    orient(r, f'Hand_{s}', M); R.fist(r, s, k); return M
def staff(r, point, along, pole, slide=0, push=(0, 0, 0), under=False):
    old_, Q.grip = Q.grip, grip
    try: Q.staff(r, point, along, pole, slide, push, under)
    finally: Q.grip = old_


def hang(r, d=(0, 0, -1)): aim(r, 'Bell', d); aim(r, 'HipRope', (d[0] * .6, d[1] * .6 - .02, -1))
def braid(r, *ds): Q.pony(r, *ds)
def rest_l(r, p=(.250, -.250, 1.02)):
    """Left hand hooked on the rope belt."""
    ik(r, 'UpperArm_L', 'Forearm_L', p, (1, .5, -.2)); aim(r, 'Hand_L', (-.75, -.15, -.62)); loose(r, 'L', .55); sag(r, 'L')
def shoulder_pole(r, p=(-.300, -.330, 1.420), d=(.10, 1, .10), bell=(0, 0, -1)):
    """The pole lies on the right shoulder, hand in front, bell behind."""
    staff(r, p, d, (-.7, -.2, -1), slide=0); hang(r, bell)


def stand(r):
    """Waiting: the bell set down on its mouth, one hand on the pole, all the weight sunk into both feet."""
    body(r, -.022, .0, .0, yaw=8, lean=2, tilt=0, twist=-4, look=(2, 2, 0))
    leg(r, 'R', (-.200, .040, .095), -26); leg(r, 'L', (.190, -.050, .095), 24)
    foot = V((-.520, -.150, 0)); top_ = foot + V((0, 0, .590)); d = V((.06, .02, -1)).normalized(); p = top_ - d * .50
    staff(r, p, d, (-1, .5, -.4), slide=.50 - (TOP - .055), under=True); hang(r)
    rest_l(r)


def walk(r, t=0):
    """Each step is a drop of the whole weight. t: 0 heel lands, 1 weight sinks, 2 the other leg is hauled past."""
    if t == 0:
        body(r, -.060, -.02, .015, yaw=-12, lean=7, tilt=2, twist=14, bend=5, look=(0, 3, 0))
        leg(r, 'L', (.190, -.390, .125), 12, -20); leg(r, 'R', (-.180, .330, .150), -18, 30, toe=28)
        arm = ((.420, .160, 1.000), (.15, .15, -1)); b = (.05, -.16, -1)
    elif t == 1:
        body(r, -.175, -.10, .070, yaw=-4, lean=13, tilt=-7, twist=6, bend=9, look=(0, 5, 2))
        leg(r, 'L', (.190, -.210, .095), 14); leg(r, 'R', (-.170, .390, .185), -16, 46, toe=42)
        arm = ((.440, -.020, .900), (.15, -.15, -1)); b = (-.10, .22, -1)
    else:
        body(r, -.028, -.03, .085, yaw=8, lean=6, tilt=-6, twist=-10, bend=4, look=(0, 3, 1))
        leg(r, 'L', (.180, .010, .095), 14); leg(r, 'R', (-.185, .060, .235), -12, 24, toe=10)
        arm = ((.420, -.200, .960), (.05, -.45, -1)); b = (.14, .05, -1)
    c = head(r, 'UpperArm_R'); shoulder_pole(r, c + V((-.050, -.330, (.045, .030, .045)[t])), (.09, 1, (.10, .20, .12)[t]), b)
    ik(r, 'UpperArm_L', 'Forearm_L', arm[0], (.8, .7, -.1)); aim(r, 'Hand_L', arm[1]); loose(r, 'L', .7); sag(r, 'L', (0, .5, -1))
    k = (12, 5, 9)[t]; coat(r, (0, 1, 0), (k * .6, k * .5), (k, k)); swing(r, 'Sash', (0, 1 if t else -1, 0), (6, -4, 5)[t]); braid(r, (.05, .55, -1), (.03, (.30, .1, .25)[t], -1), (0, .15, -1))
def walk0(r): walk(r, 0)
def walk1(r): walk(r, 1)
def walk2(r): walk(r, 2)


def shoulder(r):
    """No rolling away: Toll drops behind the broken bell on their shoulder and goes through."""
    body(r, -.235, -.12, 0, yaw=-62, lean=6, tilt=20, twist=-14, bend=8, look=(-6, 6, 6))
    leg(r, 'L', (.050, -.560, .095), -14); leg(r, 'R', (-.120, .620, .135), -58, 24, toe=22)
    c = head(r, 'UpperArm_L')
    ik(r, 'UpperArm_L', 'Forearm_L', c + V((-.250, -.180, -.300)), (.5, -1, -.5)); aim(r, 'Hand_L', (-.8, .1, .25)); loose(r, 'L', 1); sag(r, 'L', (0, .8, -1))
    staff(r, (-.300, .460, .900), (-.18, 1, -.10), (-.8, .6, .4), slide=-.05); hang(r, (0, .75, -1))
    coat(r, (.05, 1, 0), (24, 14), (32, 16)); swing(r, 'Sash', (0, 1, 0), 20); braid(r, (.05, 1, -.10), (.02, 1, -.20), (0, 1, -.45))


def swing_bell(r):
    """The whole body turns behind the bell."""
    body(r, -.170, -.05, 0, yaw=30, lean=10, tilt=0, twist=8, bend=8, look=(12, 4, 0))
    leg(r, 'R', (-.180, -.420, .095), 6); leg(r, 'L', (.230, .400, .120), 52, 14, toe=14)
    d = V((-.42, -1, .08)).normalized(); p = V((-.150, -.500, 1.080))
    staff(r, p, d, (-.8, .1, -.7), slide=.17); grip(r, 'L', p - d * .215, d, (1, .2, -.6)); hang(r, (-1, -.45, -.22)); sag(r, 'L', (0, .5, -1))
    coat(r, (-.6, .8, 0), (18, 12), (26, 14)); swing(r, 'Sash', (-1, .2, 0), 24); braid(r, (-.5, .8, -.5), (-.7, .6, -.5), (-.6, .4, -.8))


def land(r):
    """Comes down like dropped iron: deep, wide, one fist on the ground, the bell a moment late."""
    body(r, -.545, .10, 0, yaw=-6, lean=40, tilt=0, twist=-10, bend=24, look=(0, -4, 0))
    leg(r, 'L', (.330, -.230, .095), 34, pole=(.75, -1, .2)); leg(r, 'R', (-.330, .120, .125), -40, 16, pole=(-.8, -1, .2), toe=14)
    ik(r, 'UpperArm_L', 'Forearm_L', (.215, -.520, .120), (1, .3, .4)); aim(r, 'Hand_L', (-.05, -.15, -1)); loose(r, 'L', 1); sag(r, 'L', (0, .8, -1))
    c = head(r, 'UpperArm_R'); staff(r, c + V((-.180, -.200, .060)), (-.12, 1, .46), (-1, -.3, -.5)); hang(r, (0, .35, 1) if False else (0, .55, -.35))
    coat(r, (0, 1, 0), (30, 10), (40, 6)); swing(r, 'Sash', (0, -1, 0), -14); braid(r, (.10, 1, .35), (.08, 1, .15), (0, 1, -.3))


# ------------------------------------------------------------- painted effects
def puff(k, c, w, h, seed, n=7):
    """Drawn dust: low banks of cloud thrown outwards from a point on the ground."""
    import random
    rnd = random.Random(seed); out = []; m = tone('#ddd4c6', '#b3a69d')
    for i in range(n):
        a = 2 * pi * (i + rnd.uniform(-.2, .2)) / n; t = V((-sin(a), cos(a), 0)); o = V((cos(a), sin(a), 0)); s = rnd.uniform(.75, 1.2) * h
        for off, r_, out_ in ((0, 1, 0), (1.05, .72, .1), (-1.05, .66, .15), (1.8, .42, .3), (-1.75, .38, .4)):
            out.append(k.ball('ink', V(c) + o * (w + s * out_) + t * off * s + V((0, 0, r_ * s * .55)), (r_ * s, r_ * s, r_ * s * .85), m, outline=.003))
        for q in (.9, -.5): b = V(c) + o * (w + s * 1.7) + t * q * s; out.append(k.tube('ink', [b + V((0, 0, .02)), b + o * s * 1.1 + V((0, 0, .02 + s * .5))], [.0045, .0008], flat('#3a3140'), steps=2, seg=6, outline=0))
    return out
def cracks(k, c, R_, seed, n=9):
    import random
    rnd = random.Random(seed); out = []
    for i in range(n):
        a = 2 * pi * i / n + rnd.uniform(-.25, .25); L = R_ * rnd.uniform(.6, 1.1); p = [V(c) + V((cos(a + rnd.uniform(-.22, .22)) * L * t, sin(a + rnd.uniform(-.22, .22)) * L * t, .003)) for t in (.18, .45, .72, 1)]
        out.append(k.tube('ink', p, [(.013, .002), (.010, .002), (.007, .002), (.001, .001)], flat('#2a2430'), ref=(0, 0, 1), steps=2, seg=6, outline=0))
    return out
def rings(k, c, ax, sizes, w=.012, gap=0):
    """The sound of the bell: broken bright rings."""
    out = []
    for i, (R_, push) in enumerate(sizes):
        for a0, a1 in ((.02, .30), (.35, .62), (.68, .95)):
            out.append(k.torus('ink', V(c) + V(ax).normalized() * push, R_, w * (1 - .2 * i), flat('#ffe9ae' if i % 2 == 0 else '#e2a53a'), axis=ax, start=a0 + .06 * i, end=a1 + .06 * i, outline=.004, seg=64))
    return out
def fx_walk0(k, r): return puff(k, (.19, -.36, 0), .13, .030, 2, 5)
def fx_walk1(k, r): return puff(k, (.20, -.27, 0), .24, .048, 3, 7) + cracks(k, (.20, -.27, 0), .30, 3)
def fx_shoulder(k, r):
    c = head(r, 'UpperArm_L') + V((.02, -.20, .04)); ax = V((.05, -1, .05)); return rings(k, c, ax, ((.20, .12), (.33, .20), (.46, .28))) + puff(k, (-.12, .74, 0), .13, .060, 5, 5)
def fx_swing(k, r):
    b = r.pose.bones['Bell']; d = (b.matrix.to_3x3() @ V((0, 1, 0))).normalized(); return rings(k, b.matrix.translation + d * .60, d, ((.24, 0), (.36, .13), (.48, .27)))
def fx_land(k, r): return cracks(k, (.05, -.2, 0), .85, 4, 13) + puff(k, (0, -.08, 0), .66, .075, 6, 11)


FX = dict(walk0=fx_walk0, walk1=fx_walk1, shoulder=fx_shoulder, swing_bell=fx_swing, land=fx_land)
SHOTS = {  # name: (pose, mood, target, angle, distance, lens, size, height)
    'front': (stand, 0, (-.06, 0, 1.03), .32, 7.4, 84, (1000, 1300), .1), 'side': (stand, 0, (-.06, .05, 1.03), pi / 2 + .05, 7.4, 84, (1000, 1300), .1),
    'back': (stand, 0, (-.06, 0, 1.03), pi + .42, 7.4, 84, (1000, 1300), .3), 'right': (stand, 0, (0, .05, 1.03), -pi / 2 + .1, 7.4, 84, (1000, 1300), .1),
    'face': (stand, 0, (.01, -.02, 1.76), .30, 3.0, 122, (1000, 1000), -.12), 'profile': (stand, 0, (0, .05, 1.72), 1.35, 3.0, 100, (1000, 1000), .02),
    'face-shout': (swing_bell, 1, (-.02, -.14, 1.56), .10, 3.0, 105, (1000, 1000), -.05),
    'walk-front': (walk1, 0, (0, 0, 1.0), .30, 7.6, 84, (1000, 1300), .2), 'walk-back': (walk0, 0, (0, .1, 1.0), pi + .5, 7.6, 84, (1000, 1300), .3),
    'swing': (swing_bell, 1, (0, -.35, .98), .95, 7.8, 80, (1500, 1000), .5), 'swing-other': (swing_bell, 1, (0, -.35, .98), -1.0, 7.8, 80, (1500, 1000), .5),
    'shoulder': (shoulder, 1, (0, 0, .92), 1.02, 7.8, 80, (1500, 1000), .5), 'shoulder-other': (shoulder, 1, (0, .22, .95), -1.05, 8.6, 80, (1500, 1000), .5),
    'land': (land, 4, (0, .05, .85), .62, 7.8, 84, (1300, 1000), .9), 'land-other': (land, 4, (0, .05, .85), -.8, 7.8, 84, (1300, 1000), .6),
    'lookout-stand': (stand, 0, (0, 0, 1.0), .38, 3.6, 28.95, (1211, 908), .3), 'lookout-walk': (walk1, 0, (0, 0, 1.0), .95, 3.6, 28.95, (1211, 908), .3)}
for i, p in enumerate((walk0, walk1, walk2)):
    SHOTS[f'walk-{i}'] = (p, 0, (0, .12, .98), -1.12, 7.6, 84, (1300, 1000), .5); SHOTS[f'walk-{i}-other'] = (p, 0, (0, .12, .98), 1.12, 7.6, 84, (1300, 1000), .5)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True); s, cam = setup()
    if 'quick' not in args: s.eevee.taa_render_samples = 32
    k = toll(); B = skeleton(); rig = R.make_armature(B); rig.scale = (SCALE,) * 3
    for ob in list(k.col.objects): bind(ob, rig, B)
    for n in [a for a in args if a in SHOTS] or SHOTS:
        pose, mood, t, a, d, lens, size, h = SHOTS[n]
        body_ = [o for o in k.col.objects if o.type == 'MESH']
        for o in body_: o.hide_viewport = True                 # posing is slow while every mesh follows along
        R.reset(rig); faces.show(k, mood); pose(rig); seat(rig)
        for o in body_: o.hide_viewport = False
        made = FX[pose.__name__](k, rig) if pose.__name__ in FX else []
        for ob in made: ob.parent = rig
        s.render.resolution_percentage = 50 if 'quick' in args else 100; shoot(s, cam, f'{OUT}/{n}.png', t, a, d, lens, size, h)
        for ob in made: bpy.data.objects.remove(ob)
    print('OK', len(k.col.objects))


if __name__ == '__main__': main()
