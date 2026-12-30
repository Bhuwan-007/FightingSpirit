"""Quill, the duelling scribe: model, skeleton and still pictures in the game's current style.
Run: blender --background --python art/quill_redesign.py -- [front side back face glide spin vault strike ...] [quick]"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rewind_redesign as RR, rig_rewind as R, faces, kit
from rewind_redesign import Kit2, tone, flat, curve, lerp, flip
from kit import V, toon, ink
from build_fighters import setup, shoot, HERE
from mathutils import Matrix
sin, cos, pi, rad = math.sin, math.cos, math.pi, math.radians
OUT = os.path.join(HERE, 'renders', 'quill')

# Slimmer than Rewind: narrow shoulders and hips, long legs, a smaller head.
J = dict(shoulder=(.146, .005, 1.425), elbow=(.336, .015, 1.225), wrist=(.518, -.005, 1.045),
         hip=(.080, .01, .96), knee=(.098, -.008, .53), ankle=(.110, .02, .095))
CHIN, HH = 1.548, .250
SKIN, SKIN_S = '#f1cfb6', '#c58d80'
BONE, BONE_S, INK, INK_S, RED, RED_S = '#efe7d8', '#b3a5b0', '#2b2839', '#171521', '#d2412f', '#86203a'

D_L = (V(J['wrist']) - V(J['elbow'])).normalized()
PALM_L = V((-.69, 0, -.72)); PALM_L = (PALM_L - D_L * PALM_L.dot(D_L)).normalized()
GRIP = D_L * .083 + PALM_L * .026                         # from the wrist to the middle of a closed fist
BUTT, TOP = -1.02, .86                                    # staff ends, measured from the right hand; the brush adds .36


def tri(x): return 2 * abs(2 * (x - math.floor(x + .5))) - 1
def body_r(z):
    x, y = RR.coat_r(z); return x * .90, y * .96
def at(a, z, g=0):
    x, y = body_r(z); return V((sin(a) * (x + g), .006 - cos(a) * (y + g), z))


# ------------------------------------------------------------------- face
MOODS = faces.MOODS  # calm, shout, pain, shock, focus, out, tired, blink: the game relies on this order


def face(k):
    """Long, half-lidded eyes with a painted red corner, and one ink stroke down the cheek."""
    H = k.H; Z, M = k.hz + .415 * H, k.hz + .172 * H; G = 1.10
    faces._m.clear(); f = lambda c: toon(c, flat=True)
    LASH, BROW = '#17111d', '#4a4257'
    ring = lambda cx, cz, rx, rz, n=22: [(cx + rx * cos(2*pi*i/n), cz + rz * sin(2*pi*i/n)) for i in range(n)]
    def dec(mood, pts, color, off, r=3, name='eye'):
        if len(pts) > 2: k.decal(name, pts, faces.mat(color, mood), off, rings=r)['mood'] = mood
    def line(mood, pts, w, color, off, n=12, name='eye'): k.stroke(name, pts, w, faces.mat(color, mood), off, n=n)['mood'] = mood
    for mood, up, lo, angry, brow, size in ((0, .80, .82, .0, (.002, -.001), 1), (4, .60, .74, .0030, (-.005, .001), 1), (1, .95, .84, .0045, (-.006, .005), .94), (3, 1.36, 1.05, 0, (.012, .008), .68), (6, .42, .80, 0, (.004, -.004), .95)):
        for s in (-1, 1):
            c = s * .0415
            def m(x, z, k_=1):
                z = z * (up if z > 0 else lo) + .0042 * max(0, min(1, (x + .004) / .036)) - angry * max(0, min(1, (.012 - x) / .036)) * (z > -.004)
                return (c + s * x * G, Z + z * G)
            e = [m(*p) for p in ((-.0255, -.0070), (-.0200, .0030), (-.0110, .0092), (.0020, .0130), (.0150, .0122), (.0250, .0070), (.0290, .0010), (.0230, -.0075), (.0120, -.0128), (-.0020, -.0138), (-.0140, -.0120))]
            dec(mood, e, '#fbf6f1', .0010)
            dec(mood, faces.clip([m(-.03, .003), m(-.03, .03), m(.03, .03), m(.03, .0035)], e), '#c4b6c4', .0014)
            ic = (c + s * .0010, Z + .0004); rx, rz = .0150 * size, .0186 * size
            dec(mood, faces.clip(ring(*ic, rx, rz), e), '#5a1626', .0018)
            dec(mood, faces.clip(ring(*ic, rx * .85, rz * .87), e), '#cf3f2c', .0022)
            dec(mood, faces.clip(faces.clip([(ic[0]-.02, ic[1]+.0015), (ic[0]-.02, ic[1]+.03), (ic[0]+.02, ic[1]+.03), (ic[0]+.02, ic[1]+.0015)], ring(*ic, rx*.86, rz*.88)), e), '#8b2030', .0025)
            dec(mood, faces.clip(ring(ic[0], ic[1] - rz * .50, rx * .56, rz * .28, 12), e), '#ffab62', .0026)
            dec(mood, faces.clip(ring(*ic, .0044, .0072, 12), e), '#120a12', .0031)
            dec(mood, ring(ic[0] - .0048, Z + .0060 * up, .0031, .0036, 10), '#ffffff', .0040, 1)
            # painted corner, then lashes with a long outer flick
            line(mood, [m(.0245, -.0030), m(.0330, .0030), m(.0440, .0135)], [.0050, .0062, .0006], RED, .0030, 8)
            line(mood, [m(-.0285, -.0095), m(-.0215, .0022), m(-.0110, .0102), m(.0025, .0144), m(.0160, .0134), m(.0275, .0062), m(.0400, .0085)], [.0010, .0044, .0060, .0070, .0074, .0064, .0006], LASH, .0036, 18)
            line(mood, [m(-.0040, -.0146), m(.0100, -.0138), m(.0225, -.0082), m(.0275, -.0025)], [.0004, .0014, .0022, .0010], LASH, .0034, 8)
            line(mood, [m(-.0100, .0165), m(.0030, .0205), m(.0180, .0185), m(.0275, .0130)], [.0004, .0014, .0014, .0004], '#a8655c', .0030, 8)
            q = lambda x, z, t: (c + s * x * G, Z + (z + lerp(*brow, t)) * G)
            line(mood, [q(-.0225, .0215, 0), q(-.0060, .0275, .35), q(.0140, .0315, .7), q(.0360, .0270, 1)], [.0030, .0060, .0052, .0006], BROW, .0042, 14, 'brow')
    def shut(mood, s, bow, inner=0.0, tight=False):
        c = s * .0415; p = lambda x, z: (c + s * x * G, Z + z)
        line(mood, [p(.0245, -.0060), p(.0330, .0010), p(.0440, .0115)], [.0040, .0055, .0006], RED, .0030, 8)
        line(mood, [p(-.0260, -.002 + inner), p(-.0080, -.003 + bow + inner * .4), p(.0120, -.003 + bow), p(.0290, -.001), p(.0390, .005)], [.0012, .0058, .0068, .0054, .0006], LASH, .0034, 14)
        if tight:
            line(mood, [p(-.0235, .004 + inner), p(-.0080, .006 + inner * .3), p(.0060, .008)], [.0006, .0028, .0006], '#a8655c', .0030, 6)
            line(mood, [p(.0200, -.011), p(.0290, -.014)], [.0022, .0006], '#a8655c', .0030, 4)
    def shutbrow(mood, s, inner, outer):
        c = s * .0415; q = lambda x, z, t: (c + s * x * G, Z + (z + lerp(inner, outer, t)) * G)
        line(mood, [q(-.0225, .0215, 0), q(-.0060, .0275, .35), q(.0140, .0315, .7), q(.0360, .0270, 1)], [.0030, .0060, .0052, .0006], BROW, .0042, 14, 'brow')
    for s in (-1, 1):
        shut(2, s, -.001, -.004, True); shutbrow(2, s, -.0085, -.001)
        shut(5, s, -.007); shutbrow(5, s, .004, -.004)
        shut(7, s, -.008); shutbrow(7, s, .001, -.001)
    for mood in (0, 4, 7):
        line(mood, [(-.0165, M + .0016), (-.0060, M - .0006), (.0050, M - .0008), (.0140, M + .0010), (.0190, M + .0042)], [.0008, .0026, .0022, .0026, .0008], '#6a2632', .0016, 12, 'mouth')
        line(mood, [(-.0060, M - .0095), (.0010, M - .0108), (.0075, M - .0092)], [.0004, .0022, .0004], '#c07a6e', .0014, 6, 'mouth')
    dense = lambda p, q=6: [(lerp(a[0], b[0], i/q), lerp(a[1], b[1], i/q)) for a, b in zip(p, p[1:] + p[:1]) for i in range(q)]
    def mouth(mood, o, teeth=None, inside='#6a1f2a'):
        dec(mood, dense([(x * 1.08, M + (z - M) * 1.18) for x, z in o]), LASH, .0014, 4, 'mouth'); dec(mood, dense(o), inside, .0019, 4, 'mouth')
        if teeth: dec(mood, dense(faces.clip([(-.03, M + .012), (.03, M + .012), (.03, M + teeth), (-.03, M + teeth)], o), 4), '#fbf6f1', .0026, 3, 'mouth')
    mouth(1, [(-.0170, M + .0040), (0, M + .0030), (.0200, M + .0062), (.0150, M - .0080), (.0020, M - .0125), (-.0110, M - .0085)], -.0012)
    mouth(2, [(-.0165, M + .0036), (0, M + .0056), (.0165, M + .0046), (.0155, M - .0056), (0, M - .0044), (-.0150, M - .0064)], inside='#fbf6f1')
    line(2, [(-.0150, M - .0012), (0, M + .0008), (.0152, M - .0004)], [.0013] * 3, LASH, .0032, 5, 'mouth')
    mouth(3, ring(0, M - .0040, .0078, .0098, 14)); mouth(6, ring(.001, M - .0010, .0082, .0046, 14)); mouth(5, ring(.001, M - .0020, .0064, .0036, 12))
    # shared parts
    N = k.hz + .29 * H; top = Z + .112
    for (x0, a), (x1, b) in (((-.072, .020), (-.044, .034)), ((-.046, .034), (-.016, .040)), ((-.018, .040), (.012, .022)), ((.008, .030), (.044, .010)), ((.040, .016), (.072, -.004))):
        k.decal('hair shadow', dense([(x0, top), (x0, Z + a + .010), (lerp(x0, x1, .5), Z + min(a, b) + .006), (x1, Z + b + .010), (x1, top)], 4), f(SKIN_S), .0007, rings=4)
    k.stroke('nose', [(.0060, N + .0010), (.0028, N - .0036), (-.0028, N - .0030)], [.0006, .0022, .0006], f('#8d4b47'), .0012, n=6)
    k.stroke('nose', [(-.0030, N + .0220), (-.0018, N + .0130), (-.0012, N + .0080)], [.0004, .0022, .0008], f('#fff0df'), .0014, n=6)
    k.stroke('mark', [(.0360, Z - .0200), (.0470, Z - .0330), (.0480, Z - .0500), (.0400, Z - .0640)], [.0010, .0078, .0060, .0005], f(INK_S), .0024, n=12)


# ------------------------------------------------------------------- hair
PONY = [V(p) for p in ((0, .088, 1.772), (0, .150, 1.862), (0, .245, 1.880), (0, .330, 1.790), (0, .372, 1.630), (0, .388, 1.440), (0, .405, 1.230))]


def spline(P, t):
    f = min(.9999, max(0, t)) * (len(P) - 1); j = int(f); u = f - j
    a, b, c, d = P[max(0, j - 1)], P[j], P[j + 1], P[min(len(P) - 1, j + 2)]
    return .5 * (2*b + (c - a)*u + (2*a - 5*b + 4*c - d)*u*u + (3*b - a - 3*c + d)*u**3)


def hair(k):
    """A loaded brush: pale bristles pulled up tight, thick in the middle, dipped in ink at the point."""
    root, tips, shine = tone('#e6dfe0', '#a597b4'), tone(INK, INK_S), flat('#ffffff')
    M = [root, tips, shine]; H = k.H; C = V((0, .012, k.hz + .60 * H)); E = V((.103, .123, .106))
    def on(az, el, r=1.0):
        a, e = rad(az), rad(el); return C + V((sin(a) * cos(e) * E.x, -cos(a) * cos(e) * E.y, sin(e) * E.z)) * r
    nrm = lambda p: V(((p.x - C.x) / E.x, (p.y - C.y) / E.y, (p.z - C.z) / E.z)).normalized()
    def cap(u, v):
        a = 2 * pi * u; front = (1 + cos(a)) / 2
        return on(math.degrees(a), lerp(lerp(-50, 34, front ** 1.2), 90, v), 1.03 + .012 * tri(u * 13) * (1 - v))
    k.cloth('hair cap', cap, 60, 12, root, closed=True, solid=.004, outline=.003)
    lock = lambda ps, w, th=.012, sh=None, tip=.9: k.clump([on(*p) for p in ps], w, th, M, nrm, sh, tip)
    # combed back into the tie
    for az, el in ((60, 30), (88, 10), (116, -8), (146, -28), (180, -36), (-146, -28), (-116, -8), (-88, 10), (-60, 30)):
        lock(((az, el, 1.03), (lerp(az, 180 if az > 0 else -180, .3), lerp(el, 48, .45), 1.10), (lerp(az, 180 if az > 0 else -180, .72), 44, 1.12), (178 if az > 0 else -178, 50, 1.10)), .030, .013, (.30, .40) if abs(az) < 120 else None, 1.1)
    # fringe: one long sweep over the right brow, short pieces on the left
    for ps, w, tp in ((((24, 66, 1.05), (4, 50, 1.23), (-22, 20, 1.23), (-40, -14, 1.17)), .036, .92), (((20, 68, 1.05), (-16, 56, 1.23), (-50, 26, 1.24), (-68, -30, 1.19)), .036, .84),
                      (((22, 64, 1.05), (10, 44, 1.21), (-6, 20, 1.20), (-18, -6, 1.14)), .031, .94), (((26, 66, 1.05), (24, 46, 1.23), (14, 20, 1.21), (0, 2, 1.14)), .029, .94),
                      (((30, 66, 1.05), (40, 46, 1.22), (38, 18, 1.20), (26, -4, 1.14)), .030, .94), (((32, 64, 1.04), (54, 46, 1.20), (62, 14, 1.19), (52, -14, 1.15)), .031, .90),
                      (((30, 60, 1.02), (62, 38, 1.17), (78, 8, 1.17), (76, -26, 1.15)), .028, .86), (((10, 62, 1.02), (-52, 40, 1.17), (-78, 8, 1.17), (-78, -26, 1.15)), .028, .86)):
        lock(ps, w, .012, (.36, .45), 1.1)
    # long side locks, ink-dipped
    for sg, L in ((1, -.150), (-1, -.215)):
        p = on(sg * 72, 26, 1.04)
        k.clump([p, V((sg * .112, -.050, k.hz + .36 * H)), V((sg * .108, -.058, k.hz - .02)), V((sg * (.096 if sg > 0 else .104), -.074, k.hz + L))], .019, .011, M, nrm, (.24, .31), .70)
    # ponytail
    fat = lambda t: curve([0, .10, .28, .50, .74, .92, 1], [.026, .040, .062, .066, .050, .022, .002], t)
    n = 26
    k.tube('pony', [spline(PONY, i / n) for i in range(n + 1)], [fat(i / n) * .86 for i in range(n + 1)], root, ref=(1, 0, 0), steps=1, seg=14, tip_mat=tips, tip_from=.70, outline=.004)
    for i in range(12):
        a = 2 * pi * i / 12 + .25; end = .93 + .07 * tri(i * .37); ps = []
        for j in range(8):
            t = lerp(.02, end, j / 7); p = spline(PONY, t); g = (spline(PONY, t + .02) - spline(PONY, t - .02)).normalized()
            q = g.cross(V((1, 0, 0))).normalized(); ps.append(p + (V((1, 0, 0)) * cos(a) * 1.0 + q * sin(a)) * fat(t) * (.86 if j < 7 else 1.25))
        core = lambda p: min((p - spline(PONY, u / 24) for u in range(25)), key=lambda v: v.length).normalized()
        ob = k.clump(ps, .030, .014, M, core, (.27, .33) if sin(a) > -.3 else None, .70 + .035 * tri(i * .61)); ob.name = 'pony'
    d = (PONY[1] - PONY[0]).normalized()
    k.tube('hair cord', [PONY[0] - d * .012, PONY[0] + d * .036], [.034, .036], tone(RED, RED_S), steps=2, outline=.004)
    k.tube('hair cord', [PONY[0] + d * .008, PONY[0] + d * .016], [.0385, .0385], tone('#d9a648', '#8a5426', '#ffe39a'), steps=1, outline=.003)


# ------------------------------------------------------------------- body
def soak(u, k_=1.0, base=.64): return base + (.10 * abs(tri(u * 3.4 * k_ + .2)) + .06 * abs(tri(u * 8.2 * k_ + .55)))


def quill():
    RR.J.update(J); RR.CHIN, RR.HH = CHIN, HH
    k = Kit2('Quill')
    skin, bone, inkc, red = tone(SKIN, SKIN_S), tone(BONE, BONE_S), tone(INK, INK_S), tone(RED, RED_S)
    night, wrap = tone('#3a3950', '#232234'), tone('#d8cdbf', '#968a98')
    gold, wood = tone('#d9a648', '#8a5426', '#ffe39a', hi=.97), tone('#6d2b2f', '#3c1822', '#b0544a')
    fold, dfold, bfold = flat('#1b1a29'), flat('#12111b'), flat('#a3949f')
    S, E, W = (V(J[n]) for n in ('shoulder', 'elbow', 'wrist')); hip, kn, an = (V(J[n]) for n in ('hip', 'knee', 'ankle'))

    # Wide pleated trousers, tied below the knee so the feet stay quick
    for m in (V, flip):
        P = [m(p) for p in ((.078, .012, .965), (.088, .008, .85), (.098, .002, .70), (.104, .002, .54), (.108, .010, .42), (.110, .016, .335), (.110, .018, .300))]
        pleat = lambda t, a: 1 + .055 * tri(a * 9 / (2 * pi) + .2) * min(1, t * 3) + .05 * tri(t * 12 + .1 * sin(a * 2)) * max(0, min(1, (t - .78) / .1))
        leg = k.tube('leg', P, [(.080, .092), (.098, .112), (.104, .116), (.106, .118), (.104, .114), (.086, .092), (.052, .056)], night, wave=pleat, steps=7, seg=36)
        k.limb_creases(leg, m(hip), m(kn), .11, ((.15, .35, 1.05, .22, .008), (.30, -.7, 1.10, -.55, .007), (.20, 2.6, 1.05, 2.8, .008), (.35, 1.5, 1.05, 1.45, .007)), fold)
        x = m(an).x; sg = 1 if x > 0 else -1
        t = V((sg * .10, -1, 0)).normalized(); g = lambda f, z: V((x, .02, 0)) + t * f + V((0, 0, z))
        k.tube('boot shaft', [(x, .020, .05), (x, .020, .13), (x, .018, .22), (x, .016, .315)], [(.038, .046), (.036, .041), (.044, .049), (.049, .053)], wrap, steps=4)
        for i in range(6):
            z = .118 + i * .033; r = lerp(.0385, .0485, i / 5); s_ = (1 if i % 2 else -1) * .006
            k.tube('strap', [(x - .0, .0195, z - .012 + s_), (x, .0190, z + .012 + s_)], [(r + .003, r + .008)] * 2, wrap, steps=1, outline=.003)
        k.tube('strap', [(x, .0185, .296), (x, .0185, .314)], [(.056, .060)] * 2, red, steps=1, outline=.004)
        k.tube('shoe', [g(-.066, .056), g(-.030, .062), g(.04, .058), g(.11, .044), g(.162, .036), g(.186, .030)], [(.028, .030), (.039, .046), (.040, .042), (.044, .029), (.036, .021), (.014, .010)], inkc, ref=(0, 0, 1), steps=4)
        k.tube('shoe', [g(.115, .064), g(.150, .056), g(.190, .036)], [.0030, .0030, .0026], flat(BONE_S), ref=(0, 0, 1), steps=2, seg=6, outline=0)      # split toe
        k.tube('sole', [g(-.080, .012), g(-.04, .012), g(.03, .011), g(.11, .011), g(.165, .012), g(.194, .014)], [(.026, .011), (.041, .012), (.041, .011), (.046, .010), (.038, .010), (.014, .009)], red, ref=(0, 0, 1), steps=3)
    k.tube('hips', [(0, .010, .865), (0, .010, .90), (0, .008, .97), (0, .006, 1.05)], [(.08, .07), (.154, .108), (.152, .108), (.114, .092)], night, steps=4)
    # Wrapped top with crossing collars
    top = k.tube('torso', [(0, .008, 1.00), (0, .002, 1.08), (0, -.004, 1.20), (0, -.010, 1.32), (0, .0, 1.42), (0, .006, 1.470)], [(.110, .086), (.102, .082), (.114, .092), (.128, .102), (.116, .082), (.056, .052)], inkc, steps=6)
    tr = k.surface(top)
    full = lambda sg: [V(p) for p in ((sg * .050, -.060, 1.466), (sg * .040, -.110, 1.385), (sg * .008, -.125, 1.270), (-sg * .040, -.120, 1.165), (-sg * .088, -.095, 1.06), (-sg * .12, -.06, .98))]
    for sg, off, end in ((-1, .004, .40), (1, .010, .93)):
        path = [spline(full(sg), end * i / 7) for i in range(8)]
        for dx, w, o, m in ((0, .036, 0, red), (.017, .012, .002, bone)):
            k.crease(top, tr, [p + V((sg * dx, 0, dx * .7)) for p in path] + [path[-1] + (path[-1] - path[-2]) * .9 + V((sg * dx, 0, dx * .7))], w, m, off + o, 22)
    k.tube('neck', [(0, .014, 1.43), (0, .006, 1.52), (0, .006, 1.60)], [(.046, .049), (.040, .043), (.041, .045)], skin, tip_mat=flat(SKIN_S), tip_from=.45)
    # Sash, knot and tails
    for z, r in ((1.005, .010), (1.040, .013), (1.075, .009)): k.tube('belt', [(0, .004, z - .019), (0, .004, z + .019)], [(.110 + r, .088 + r)] * 2, red, steps=1)
    k.tube('belt', [(0, .004, 1.033), (0, .004, 1.047)], [(.1265, .1045)] * 2, gold, steps=1, outline=.003)
    kx = V((.052, -.108, 1.035))
    k.ball('buckle', kx, (.026, .018, .024), red)
    for x1, x2, L, w in ((.060, .095, .44, .030), (.044, .030, .34, .027)):
        k.cloth('sash', lambda u, v: V((lerp(kx.x, lerp(x1, x2, v), min(1, v * 4)) + (u - .5) * w * (1 + 1.1 * v), -.118 - .040 * sin(v * 2.6) + .006 * sin(u * 6 + v * 7), 1.030 - v * L - .035 * v * tri(u * 1.0 + .25) * (v > .9))), 6, 16, [red, inkc], pick=lambda u, v: 1 if v > .82 + .05 * tri(u * 2) else 0, solid=.006)

    # ---- coat: close at the chest, then four long floating panels
    OPEN = .62
    def ang(u, z): o = OPEN + .22 * max(0, min(1, (1.40 - z) / .3)); return lerp(o, 2 * pi - o, u)
    trim = lambda u: u < .016 or u > .984
    def upper(u, v):
        z = lerp(1.490, 1.035, v); a = ang(u, z)
        return at(a, z, .011 + .004 * tri(a * 2.3 + z * 11) * max(0, min(1, (1.20 - z) / .1)))
    jk = k.cloth('jacket', upper, 84, 26, [bone, red], pick=lambda u, v: 1 if trim(u) else 0, solid=.011)
    tr = k.surface(jk)
    for a0, z0, a1, z1, w in ((pi - .4, 1.10, pi - 1.05, 1.21, .009), (pi + .4, 1.10, pi + 1.05, 1.21, .009), (pi - .2, 1.07, pi - .7, 1.10, .007), (pi + .25, 1.07, pi + .8, 1.11, .007), (1.15, 1.10, 1.6, 1.20, .008), (-1.15, 1.10, -1.6, 1.20, .008)):
        k.crease(jk, tr, [at(lerp(a0, a1, t), lerp(z0, z1, t) + .010 * sin(pi * t), .02) for t in (0, .5, 1)], w, bfold)
    # one broad brush ring on the back, painted in a single stroke
    def back(x, z, off):
        rx, ry = body_r(z); return V((x, .006 + (ry + .017) * math.sqrt(max(0, 1 - (x / (rx + .017)) ** 2)) + off, z))
    def ens(u, v):
        a = lerp(-.5, 5.35, u) + 1.9; w = .024 * (1 - u) ** .55 + .005 + .003 * tri(u * 9); r = .078 + (v - .5) * w
        return back(cos(a) * r, 1.265 + sin(a) * r, .004)
    k.cloth('back emblem', ens, 60, 3, inkc, solid=.003, outline=0, sub=0)
    for a, r, s_ in ((1.0, .098, .006), (.80, .092, .0045), (1.25, .100, .003)):
        k.cloth('back emblem', lambda u, v: back(cos(a) * r + cos(2*pi*u) * s_ * v, 1.265 + sin(a) * r + sin(2*pi*u) * s_ * v, .004), 14, 2, inkc, closed=True, solid=.002, outline=0, sub=0)
    PAN = dict(F=(.92, 1.62, .48, .36), B=(1.56, pi - .03, .28, .16))
    for s in (1, -1):
        for q, (a0, a1, l0, l1) in PAN.items():
            def panel(u, v, inner=0, s=s, a0=a0, a1=a1, l0=l0, l1=l1, q=q):
                cut = soak(u + (.3 if s > 0 else 0) + (.17 if q == 'F' else 0))
                v = lerp(0, cut, v / .7) if v < .7 else lerp(cut, 1, (v - .7) / .3)
                hem = lerp(l0, l1, u ** .8) + .085 * abs(tri(u * 1.5 + (.15 if q == 'B' else .4))) + .012 * abs(tri(u * 6 + .1))
                z = lerp(1.050, hem, v); d = max(0, 1.03 - z); a = lerp(a0, a1, u)
                a += (u - .5) * .22 * d
                rx, ry = body_r(max(.55, z)); f = (.020 * sin(a * 8 + 1) + .010 * sin(a * 15)) * min(1, d / .4)
                g = .013 + .042 * min(1, d / .16) + .055 * d + f - inner
                return V((s * sin(a) * (rx + g), .006 - cos(a) * (ry + g) + .10 * d ** 1.4, z))
            k.cloth('panel' + q, panel, 60, 34, [bone, inkc, red], pick=lambda u, v: 1 if v > .7 else 2 if u < .022 or u > .978 else 0, solid=.007)
            k.cloth('panel' + q, lambda u, v: panel(u * .97 + .015, v * .985, .0075), 50, 26, red, solid=.002, outline=0)
            for u0, v0, r in ((.30, .44, .011), (.62, .47, .016), (.70, .38, .007)):       # spatter above the ink line
                c = panel(u0, v0); n_ = V((c.x, c.y, 0)).normalized() * .0085
                k.cloth('panel' + q, lambda u, v: panel(u0 + r * 1.2 * v * cos(2*pi*u), v0 + r * 1.3 * v * sin(2*pi*u) * (1.8 if u > .5 else 1)) + n_, 16, 2, inkc, closed=True, solid=.002, outline=0, sub=0)
    # Low open collar
    def collar(u, v):
        a = lerp(.72, 2 * pi - .72, u); b = (1 - cos(a)) / 2
        return V((sin(a) * (.078 + .040 * v), .012 - cos(a) * (.066 + .036 * v), 1.462 + (.030 + .058 * b) * v - .012 * (1 - b)))
    k.cloth('hood', collar, 44, 7, [bone, red], pick=lambda u, v: 1 if v > .86 or trim(u) else 0, solid=.010)
    k.cloth('hood', lambda u, v: (lambda p: V((p.x * .93, .012 + (p.y - .012) * .92, p.z)))(collar(u * .96 + .02, v * .95)), 36, 5, red, solid=.002, outline=0)

    # ---- arms: slim to the elbow, then a deep hanging sleeve
    for m in (V, flip):
        a, e, w = m(S), m(E), m(W); d = (w - e).normalized(); sg = 1 if a.x > 0 else -1
        wv = lambda t, g: 1 + .035 * tri(t * 7 + .2 * sin(g + 1)) * min(1, max(0, (t - .45) / .2))
        sl = k.tube('sleeve', [m((.080, .006, 1.408)), a.lerp(e, .10), a.lerp(e, .55), a.lerp(e, .95), e + d * .03], [(.046, .062), (.062, .072), (.058, .063), (.064, .068), (.058, .062)], bone, wave=wv, steps=8)
        k.limb_creases(sl, a, e, .07, ((.55, -.8, .70, .5, .008), (.74, .8, .88, -.5, .008), (.55, 2.3, .72, 3.6, .008)), bfold)
        pm = m(PALM_L)
        L = (w - e).length
        def bell(u, v, inner=0):
            cut = soak(u * 1.0, 1.0, .60); v = lerp(0, cut, v / .7) if v < .7 else lerp(cut, 1, (v - .7) / .3)
            g = 2 * pi * u; o = v ** 1.15
            back_ = max(0, sin(g))                                  # +Y half: the hanging side
            ry = lerp(.068, .080, o) + .165 * o * back_ ** .8 ; rx = lerp(.064, .074, o) * (1 + .05 * sin(g * 5) * o)
            cl = math.sqrt(max(0, 1 - (1 - min(1, v / .16)) ** 2)); rx, ry = rx * cl, ry * cl; along = lerp(-.066, L - .012, v) - .035 * o * back_
            return e + d * along + pm * cos(g) * (rx - inner) + V((0, 1, 0)) * sin(g) * (ry - inner)
        k.cloth('bell', bell, 56, 24, [bone, inkc], closed=True, pick=lambda u, v: 1 if v > .7 else 0, solid=.008)
        k.cloth('bell', lambda u, v: bell(u, .22 + v * .77, .0085), 48, 14, red, closed=True, solid=.002, outline=0)
        k.ball('bell', e - d * .046, .027, bone, outline=0)                      # covers the point where the sleeve closes
        k.tube('forearm', [e, e.lerp(w, .4), e.lerp(w, .8), w + d * .004], [(.042, .042), (.042, .044), (.033, .036), (.027, .031)], inkc, steps=4)
        k.tube('forearm', [w - d * .020, w - d * .004], [(.0325, .0365)] * 2, red, steps=1, outline=.003)
        k.hand(w, d, pm, skin, curl=.30, s=1.06, side=sg)

    # ---- brush-staff, lying through the right hand
    G = flip(W) + flip(GRIP); q = lambda t: G + V((0, -t, 0))
    k.tube('staff', [q(BUTT), q(0), q(TOP)], [.0115, .0135, .0150], wood, ref=(0, 0, 1), seg=12, steps=6)
    for t, w_, r in ((BUTT + .02, .022, .0195), (-.42, .008, .018), (-.45, .008, .018), (.30, .008, .019), (.33, .008, .019), (TOP - .06, .010, .021), (TOP, .030, .030)):
        k.tube('staff', [q(t - w_), q(t + w_)], [r, r], gold, ref=(0, 0, 1), seg=14, steps=1, outline=.004)
    k.tube('staff', [q(BUTT - .055), q(BUTT)], [.003, .017], gold, ref=(0, 0, 1), seg=12, steps=1, outline=.004)
    for i in range(9): k.tube('staff', [q(TOP - .10 - i * .019 - .008), q(TOP - .10 - i * .019 + .008)], [.0185] * 2, red, ref=(0, 0, 1), seg=12, steps=1, outline=.0025)
    k.tube('staff', [q(TOP + .02), q(TOP + .08), q(TOP + .16), q(TOP + .27), q(TOP + .35)], [.028, .048, .056, .036, .004], tone('#e6dfe0', '#a597b4'), ref=(0, 0, 1), seg=18, tip_mat=inkc, tip_from=.52, steps=5)
    for i in range(9):
        g = 2 * pi * i / 9; o = V((cos(g), 0, sin(g))); axis = lambda p: V((p.x - G.x, 0, p.z - G.z)).normalized()
        ob = k.clump([q(TOP + .025) + o * .026, q(TOP + .10) + o * .050, q(TOP + .19) + o * .052, q(TOP + .29) + o * .026, q(TOP + .355 + .02 * tri(i * .4)) + o * .010], .022, .010, [tone('#e6dfe0', '#a597b4'), inkc, flat('#ffffff')], axis, None, .50 + .03 * tri(i * .7)); ob.name = 'staff'
    # paper slips tied under the brush, marked with strokes that are not real writing
    for i, (dx, L) in enumerate(((.012, .150), (-.014, .115))):
        o = q(TOP - .075) + V((dx, 0, -.018))
        slip = lambda u, v: o + V(((u - .5) * .036, (.010 if i else -.010) + .010 * sin(v * 4), -.02 - v * L))
        k.cloth('slip', slip, 2, 8, bone, solid=.003, outline=.004)
        for v0, v1, u0, u1, w_ in ((.14, .20, .2, .8, .05), (.28, .62, .5, .42, .16), (.42, .48, .22, .78, .05), (.72, .84, .3, .7, .06)):
            for sd in (-1, 1):
                k.cloth('slip', lambda u, v: slip(lerp(u0, u1, v) + (u - .5) * w_ * (2 if v0 == .28 else 0), lerp(v0, v1, v) + (u - .5) * (0 if v0 == .28 else w_)) + V((0, sd * .0032, 0)), 1, 4, red if v0 == .72 else inkc, solid=0, outline=0, sub=0)
        k.tube('slip', [o + V((0, 0, .018)), o + V((0, (.010 if i else -.010), -.02))], [.003, .003], red, steps=1, seg=6, outline=.002)

    k.skull(skin); face(k); faces.show(k, 0); hair(k)
    return k


# --------------------------------------------------------------- skeleton
def skeleton():
    RR.J.update(J); B = RR.skeleton()
    for n in ('Halo', 'Watch', 'Dial', 'Tail_L', 'Tail_R', 'TailEnd_L', 'TailEnd_R', 'Hair', 'HairBack'): del B[n]
    for s, m in (('L', V), ('R', flip)):
        B[f'Foot_{s}'] = (m(J['ankle']), m((.121, -.095, .035)), f'Shin_{s}'); B[f'Toe_{s}'] = (m((.121, -.095, .035)), m((.130, -.185, .030)), f'Foot_{s}')
        for q, a, ln in (('F', 1.27, .44), ('B', 2.35, .27)):
            p = [m(at(a, z, g)) + V((0, y, 0)) for z, g, y in ((1.02, .02, 0), ((1.02 + ln) / 2, .10, .02), (ln, .13, .06))]
            B[f'Coat{q}_{s}'] = (p[0], p[1], 'Hips'); B[f'Coat{q}E_{s}'] = (p[1], p[2], f'Coat{q}_{s}')
        B[f'Sleeve_{s}'] = (m(J['elbow']), m(J['wrist']), f'Forearm_{s}')
    B['Sash'] = (V((.052, -.115, 1.03)), V((.062, -.155, .83)), 'Hips'); B['SashEnd'] = (V((.062, -.155, .83)), V((.070, -.140, .60)), 'Sash')
    for i, (a, b) in enumerate(((0, 2), (2, 4), (4, 6))): B[f'Pony{i+1}'] = (PONY[a], PONY[b], f'Pony{i}' if i else 'Head')
    G = flip(J['wrist']) + flip(GRIP)
    B['Staff'] = (G, G + V((0, -.12, 0)), 'Hand_R'); t = G + V((0, -(TOP - .075), -.018)); B['Slips'] = (t, t + V((0, 0, -.13)), 'Staff')
    B['GripL'] = (V(J['wrist']), B['Hand_L'][1], 'Staff')
    return B


def bind(ob, rig, B):
    base = ob.name.split('.')[0]; s = 'L' if sum(v.co.x for v in ob.data.vertices) > 0 else 'R'; sm, along = R.smooth, R.along
    if base in ('panelF', 'panelB'):
        q = base[-1]; mid = B[f'Coat{q}E_{s}'][0].z
        def f(p):
            a = sm((1.035 - p.z) / .12); b = sm((mid + .11 - p.z) / .22)
            o = sm((abs(math.atan2(p.x, -(p.y - .006))) - 1.35) / .50); main, side = (1 - o, o) if q == 'F' else (o, 1 - o)      # neighbours share the seam
            w = {'Hips': 1 - a}
            for n, k in ((q, main), ('B' if q == 'F' else 'F', side)):
                w[f'Coat{n}_{s}'] = a * (1 - b) * k; w[f'Coat{n}E_{s}'] = a * b * k
            return w
    elif base == 'bell': f = lambda p: {f'Sleeve_{s}': 1}
    elif base == 'staff': f = lambda p: {'Staff': 1}
    elif base == 'slip': f = lambda p: {'Slips': 1}
    elif base == 'sash': f = lambda p: (lambda a, b: {'Hips': 1 - a, 'Sash': a * (1 - b), 'SashEnd': a * b})(sm((1.03 - p.z) / .06), sm((.90 - p.z) / .14))
    elif base == 'pony': f = lambda p: along(p, ['Pony1', 'Pony2', 'Pony3'], B, [.07, .08])
    elif base in ('hair', 'hair cord'): f = lambda p: {'Head': 1}
    else: return RR.bind(ob, rig, B)
    for v in ob.data.vertices:
        w = {b: x for b, x in f(v.co).items() if x > .002}; t = sum(w.values())
        for b, x in w.items(): (ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)).add([v.index], x / t, 'REPLACE')
    ob.parent = rig; m = ob.modifiers.new('skeleton', 'ARMATURE'); m.object = rig; ob.modifiers.move(len(ob.modifiers) - 1, 0)


# ----------------------------------------------------------------- posing
aim, turn = R.aim, R.turn
def upd(): bpy.context.view_layer.update()
def head(r, n): return r.pose.bones[n].matrix.translation.copy()


def orient(r, n, M, pos=None):
    """Turns a bone to M times its resting direction."""
    b = r.pose.bones[n]; m = (M @ r.data.bones[n].matrix_local.to_3x3()).to_4x4(); m.translation = head(r, n) if pos is None else V(pos); b.matrix = m; upd()


def ik(r, up, lo, target, pole):
    """Two bones reach a point, bending towards the pole direction."""
    a = head(r, up); L1, L2 = r.data.bones[up].length, r.data.bones[lo].length
    v = V(target) - a; d = min(v.length, (L1 + L2) * .998); v.normalize()
    p = V(pole); p = (p - v * p.dot(v)).normalized(); c = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)
    kn = a + v * L1 * c + p * L1 * math.sqrt(max(0, 1 - c * c))
    aim(r, up, kn - a); aim(r, lo, V(target) - head(r, lo))


def leg(r, s, ankle, yaw=0, pitch=0, pole=None, toe=0):
    """Ankle position (height .095 = flat), foot heading in degrees (+ to their left), pitch + = toes down."""
    y = rad(yaw); ik(r, f'Thigh_{s}', f'Shin_{s}', ankle, pole or (sin(y), -cos(y), .15))
    M = Matrix.Rotation(y, 3, 'Z') @ Matrix.Rotation(rad(pitch), 3, 'X'); orient(r, f'Foot_{s}', M)
    if toe: orient(r, f'Toe_{s}', Matrix.Rotation(y, 3, 'Z') @ Matrix.Rotation(rad(pitch - toe), 3, 'X'))


def basis(a, b): a = V(a).normalized(); b = V(b); b = (b - a * b.dot(a)).normalized(); return Matrix((a, b, a.cross(b))).transposed()


def grip(r, s, point, along, pole, k=.92, push=(0, 0, 0)):
    """Closes a hand round a rod at `point`; `along` runs towards the thumb."""
    m = V if s == 'L' else flip; rest = basis((0, -1, 0), m(D_L)); g = m(GRIP); hd = V(point) - head(r, f'UpperArm_{s}') + V(push)
    for _ in range(4):
        M = basis(along, hd) @ rest.transposed(); ik(r, f'UpperArm_{s}', f'Forearm_{s}', V(point) - M @ g, pole)
        hd = head(r, f'Hand_{s}') - head(r, f'Forearm_{s}') + V(push)
    M = basis(along, hd) @ rest.transposed(); orient(r, f'Hand_{s}', M); R.fist(r, s, k)
    return M


def staff(r, point, along, pole, slide=0, push=(0, 0, 0), under=False):
    """Right hand holds the staff at point; slide moves the staff through the hand, towards the brush."""
    d = V(along).normalized(); grip(r, 'R', point, -d if under else d, pole, push=push)
    if under: aim(r, 'Staff', V((d.y, -d.x, 0)) + d); aim(r, 'Staff', d)
    b = r.pose.bones['Staff']; m = b.matrix.copy(); m.translation = V(point) + d * slide; b.matrix = m; upd()
    if 'Slips' in r.pose.bones: aim(r, 'Slips', (0, 0, -1))


def sag(r, s, d=(0, .45, -1)):
    """The deep side of the sleeve falls towards d."""
    m = V if s == 'L' else flip; f = (r.pose.bones[f'Forearm_{s}'].matrix.to_3x3() @ V((0, 1, 0))); orient(r, f'Sleeve_{s}', basis(f, d) @ basis(m(D_L), (0, 1, 0)).transposed())


def swing(r, n, d, deg):
    d = V(d); ax = V((0, 0, -1)).cross(d.normalized()); turn(r, n, ax, deg)


def coat(r, d, F=(0, 0), B=(0, 0), only='LR'):
    for s in only:
        for q, (a, b) in (('F', F), ('B', B)): swing(r, f'Coat{q}_{s}', d, a); swing(r, f'Coat{q}E_{s}', d, b)


def pony(r, *ds):
    for i, d in enumerate(ds): aim(r, f'Pony{i+1}', d)


def body(r, dz=0, dy=0, dx=0, yaw=0, lean=0, tilt=0, twist=0, bend=0, look=None):
    b = r.pose.bones['Hips']; m = b.matrix.copy(); m.translation += V((dx, dy, dz)); b.matrix = m; upd()
    f = V((sin(rad(yaw)), -cos(rad(yaw)), 0)); side = V((0, 0, 1)).cross(f)
    turn(r, 'Hips', (0, 0, 1), yaw); turn(r, 'Hips', side, lean); turn(r, 'Hips', f, tilt)
    for n in ('Spine', 'Chest'): turn(r, n, (0, 0, 1), twist / 2); turn(r, n, side, bend / 2)
    if look is not None:
        orient(r, 'Neck', (r.pose.bones['Chest'].matrix.to_3x3() @ r.data.bones['Chest'].matrix_local.to_3x3().inverted()).lerp(Matrix.Rotation(rad(look[0]), 3, 'Z'), .5).to_quaternion().to_matrix() if False else Matrix.Rotation(rad(lerp(yaw + twist, look[0], .5)), 3, 'Z') @ Matrix.Rotation(rad(-(lean + bend) * -.35), 3, 'X'))
        orient(r, 'Head', Matrix.Rotation(rad(look[0]), 3, 'Z') @ Matrix.Rotation(rad(look[1]), 3, 'X') @ Matrix.Rotation(rad(look[2] if len(look) > 2 else 0), 3, 'Y'))


def loose(r, s, k=.35): R.fist(r, s, k)


def stand(r):
    """Waiting: weight on the back leg, staff planted, free hand resting on the sash."""
    body(r, -.018, .0, -.012, yaw=14, tilt=-2, twist=-10, look=(4, -2, 4))
    leg(r, 'R', (-.105, .055, .095), -32); leg(r, 'L', (.120, -.085, .095), 14)
    staff(r, (-.345, -.175, 1.150), (-.02, .03, 1), (-1, .4, -.6), slide=-.075)
    ik(r, 'UpperArm_L', 'Forearm_L', (.255, -.110, 1.02), (1, .55, -.3)); aim(r, 'Hand_L', (-.55, -.50, -.62)); loose(r, 'L', .45)
    sag(r, 'L'); sag(r, 'R')
    swing(r, 'CoatB_L', (.5, 1, 0), 6); swing(r, 'CoatB_R', (-.3, 1, 0), 4)


def flare(r, a, b, trail=0):
    """Coat lifted all round by a spin; trail turns the lift behind the motion."""
    c = head(r, 'Hips')
    for s in 'LR':
        for q in 'FB':
            o = head(r, f'Coat{q}_{s}') - c; o.z = 0; o = Matrix.Rotation(rad(trail), 3, 'Z') @ o
            swing(r, f'Coat{q}_{s}', o, a); swing(r, f'Coat{q}E_{s}', o, b)


def glide(r, t=2):
    """Long, low, level steps; the head never bobs. The brush drags behind and paints the way. t: 0 gather, 1 push, 2 reach."""
    dz, lean = ((-.222, 3), (-.198, 11), (-.205, 7))[t]
    body(r, dz, 0, yaw=(-10, -20, -24)[t], lean=lean, twist=(4, 10, 14)[t], bend=3, look=(-4, 2, 0))
    if t == 0: leg(r, 'L', (.075, -.050, .095), 6); leg(r, 'R', (-.095, .150, .135), -8, 22, toe=18)
    elif t == 1: leg(r, 'R', (-.105, .360, .130), -10, 26, toe=22); leg(r, 'L', (.080, -.300, .125), 4, -10)
    else: leg(r, 'L', (.085, -.56, .100), 4, -5); leg(r, 'R', (-.120, .60, .165), -14, 44, toe=36)
    staff(r, (-.330, (.170, .200, .230)[t], .870), (-.10, .78, -.72), (-.7, .6, .2), under=True)
    ik(r, 'UpperArm_L', 'Forearm_L', ((.330, -.200, 1.00), (.320, -.350, 1.05), (.300, -.470, 1.085))[t], (.8, .2, -.6)); aim(r, 'Hand_L', (.10, -1, (-.3, -.1, .12)[t])); loose(r, 'L', .22)
    sag(r, 'L', (0, .9, -1)); sag(r, 'R', (0, 1, -.35)); k = (.72, .86, 1)[t]
    coat(r, (0, 1, 0), (32 * k, 18), (40 * k, 20)); pony(r, (.05, .75, (.45, .32, .25)[t]), (.02, 1, (-.55, -.35, -.22)[t]), (-.03, 1, (-.7, -.4, -.10)[t]))
    swing(r, 'Sash', (.2, 1, 0), 4); swing(r, 'Sash', (1, 0, 0), 30); swing(r, 'SashEnd', (.6, 1, 0), 30)


def glide0(r): glide(r, 0)
def glide1(r): glide(r, 1)


def spin(r):
    """Out of danger: a turn on one foot, coat and brush drawing the circle."""
    body(r, -.045, 0, yaw=142, lean=-9, tilt=5, twist=-30, bend=-3, look=(68, 4, -6))
    leg(r, 'R', (.030, -.020, .150), 128, 30, toe=26); leg(r, 'L', (-.080, .250, .420), 110, 48, pole=(.75, .66, .3))
    staff(r, (-.030, -.440, 1.130), (-.97, -.22, .06), (.9, -.4, -.5))
    ik(r, 'UpperArm_L', 'Forearm_L', (.300, .380, 1.330), (.4, .5, -.7)); aim(r, 'Hand_L', (.7, .6, .35)); loose(r, 'L', .15)
    sag(r, 'L', (.55, -.2, -.7)); sag(r, 'R', (.75, .1, -.7))
    flare(r, 52, 14, -28); pony(r, (.60, -.30, .30), (.85, .35, -.12), (.45, .90, -.18))
    swing(r, 'Sash', (.7, .5, 0), 60); swing(r, 'SashEnd', (.3, 1, 0), 15)


def vault(r):
    """No jump of brute force: plant the staff and float over the top, legs first."""
    body(r, .92, -.10, .10, yaw=-20, lean=-52, tilt=0, twist=-14, bend=20, look=(-14, 2, 8))
    h = head(r, 'Hips')
    leg(r, 'L', h + V((.10, -.84, .06)), -6, -28, pole=(.1, .2, 1)); leg(r, 'R', h + V((-.02, -.50, -.12)), -12, 20, pole=(-.2, -.3, 1))
    b, d = V((-.42, -.36, 0)), V((.10, .42, 1)).normalized()
    staff(r, b + d * 1.88, d, (-1, .5, -.3), slide=1.075 - 1.88)
    ik(r, 'UpperArm_L', 'Forearm_L', head(r, 'UpperArm_L') + V((.30, -.16, .26)), (.5, .6, -.6)); aim(r, 'Hand_L', (.5, -.6, .45)); loose(r, 'L', .18)
    sag(r, 'L', (0, .6, -1)); sag(r, 'R', (0, .6, -1))
    coat(r, (0, 1, 0), (0, 10), (-14, 22)); pony(r, (.05, .85, .55), (.02, 1, .10), (0, 1, -.30)); swing(r, 'Sash', (.3, 1, 0), 10)


def strike(r):
    """The full reach of the brush, written in one stroke."""
    body(r, -.255, -.06, yaw=-52, lean=5, tilt=0, twist=-8, bend=8, look=(-2, 4, 0))
    leg(r, 'L', (.075, -.63, .095), 2); leg(r, 'R', (-.13, .56, .095), -62)
    d = V((.06, -1, .07)).normalized(); p = V((-.270, .170, 1.075))
    staff(r, p, d, (-.5, 1, .1), slide=.36); grip(r, 'L', p + d * .60, d, (.9, .1, -.8))
    sag(r, 'L', (0, .7, -1)); sag(r, 'R', (0, .7, -1))
    coat(r, (.1, 1, 0), (20, 14), (34, 16)); pony(r, (.05, .65, .45), (.02, 1, -.12), (0, 1, -.28)); swing(r, 'SashEnd', (.4, 1, 0), 25)


# ------------------------------------------------------------- painted ink
def brush(k, pts, w, side, seed=1, z=0, n=48):
    """A brush stroke in the air or on the ground: many bristle lines that run dry at the end."""
    import random
    rnd = random.Random(seed); pts = [V(p) for p in pts]; made = []; N = 13
    for i in range(N):
        o = (i / (N - 1) - .5) * 2; a, b = rnd.uniform(0, .05) + .03 * abs(o), 1 - rnd.uniform(0, .30) * (1 - .5 * abs(o)) - .06 * abs(o)
        vs = []
        for j in range(n + 1):
            t = lerp(a, b, j / n); p = spline(pts, t); g = (spline(pts, min(1, t + .01)) - spline(pts, max(0, t - .01))).normalized()
            s = V(side) if not callable(side) else side(p); s = (s - g * s.dot(g)).normalized(); e = w * min(1, (t / .12) ** .6 if t < .12 else 1) * (1 - .25 * t)
            h = e / N * 1.35 * min(1, (1 - j / n) * 5 + .05) * min(1, j / 2 + .3)
            c = p + s * o * e; nn = g.cross(s) * (.002 * (i % 3)); vs += [c - s * h + nn, c + s * h + nn]
        made.append(k.mesh('ink', vs, [(2*j, 2*j + 1, 2*j + 3, 2*j + 2) for j in range(n)], flat('#4c4a72' if i in (4, 9) else '#1a1826'), sub=0, outline=0))
    for i in range(9):
        t = rnd.uniform(.05, 1); p = spline(pts, t); s = V(side) if not callable(side) else side(p)
        r_ = rnd.uniform(.006, .020); made.append(k.ball('ink', p + s * rnd.choice((-1, 1)) * w * rnd.uniform(1.25, 1.9), (r_, r_, r_ * (.25 if z else 1)), flat('#1a1826'), outline=0))
    return made


def tip(r):
    b = r.pose.bones['Staff'].matrix; return b.translation + (b.to_3x3() @ V((0, 1, 0))) * (TOP + .34)


def ink_glide(k, r):
    t = tip(r); print('BRUSH HEIGHT', round(t.z, 3)); return brush(k, [(t.x, t.y - .10, .006), (t.x + .06, t.y + .35, .006), (t.x - .05, t.y + .85, .006), (t.x + .04, t.y + 1.5, .006)], .085, (1, 0, 0), 3, 1)


def ink_spin(k, r):
    t = tip(r); c = head(r, 'Hips'); R0 = math.hypot(t.x - c.x, t.y - c.y); a0 = math.atan2(t.y - c.y, t.x - c.x)
    return brush(k, [c + V((cos(a0 - a) * R0 * (1 - .05 * a), sin(a0 - a) * R0 * (1 - .05 * a), t.z - c.z - .10 * a)) for a in [i * 4.6 / 14 for i in range(15)]], .075, (0, 0, 1), 5)


def ink_strike(k, r):
    t = tip(r); return brush(k, [t + V((0, .02, 0)), t + V((.10, .22, .34)), t + V((.10, .75, .72)), t + V((.02, 1.45, .84)), t + V((-.08, 2.05, .62))], .085, lambda p: (p - (t + V((0, 1.0, -.2)))).normalized(), 8)


def ink_vault(k, r):
    return brush(k, [(-.42, -.37, .006), (-.36, -.02, .006), (-.42, .50, .006)], .07, (1, 0, 0), 4, 1)


INKS = dict(glide=ink_glide, glide0=ink_glide, glide1=ink_glide, spin=ink_spin, strike=ink_strike, vault=ink_vault)
SHOTS = {  # name: (pose, mood, target, angle, distance, lens, size, height)
    'front': (stand, 0, (0, 0, 1.02), .32, 7.4, 90, (1000, 1300), .1), 'side': (stand, 0, (0, .05, 1.02), pi / 2 + .05, 7.4, 90, (1000, 1300), .1),
    'back': (stand, 0, (0, 0, 1.02), pi + .42, 7.4, 90, (1000, 1300), .3), 'right': (stand, 0, (0, .05, 1.02), -pi / 2 + .1, 7.4, 90, (1000, 1300), .1),
    'face': (stand, 0, (.045, -.02, 1.665), .34, 3.0, 145, (1000, 1000), .02), 'profile': (stand, 0, (0, .08, 1.63), 1.35, 3.0, 100, (1000, 1000), .02),
    'glide': (glide, 0, (0, .42, .84), -1.12, 7.6, 86, (1500, 1000), .8), 'glide-other': (glide, 0, (0, .42, .84), 1.12, 7.6, 86, (1500, 1000), .8),
    'glide-0': (glide0, 0, (0, .42, .84), -1.12, 7.6, 86, (1500, 1000), .8), 'glide-1': (glide1, 0, (0, .42, .84), -1.12, 7.6, 86, (1500, 1000), .8),
    'spin': (spin, 4, (-.15, 0, .92), .35, 7.6, 92, (1500, 1000), 1.0), 'spin-other': (spin, 4, (0, 0, .92), 2.6, 7.6, 92, (1500, 1000), .8),
    'vault': (vault, 4, (-.1, .1, 1.30), -.95, 7.8, 84, (1100, 1300), .2), 'vault-other': (vault, 4, (-.1, .1, 1.30), 1.0, 7.8, 84, (1100, 1300), .2),
    'face-strike': (strike, 1, (-.02, -.12, 1.42), .30, 3.0, 125, (1000, 1000), .02),
    'lookout-stand': (stand, 0, (0, 0, 1.0), .38, 3.6, 28.95, (1211, 908), .3), 'lookout-glide': (glide, 0, (0, 0, 1.0), -.95, 3.6, 28.95, (1211, 908), .3),
    'strike': (strike, 1, (0, -.35, 1.02), .92, 7.6, 84, (1500, 1000), .5), 'strike-other': (strike, 1, (0, -.35, 1.02), -1.0, 7.6, 84, (1500, 1000), .5)}


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True); s, cam = setup()
    if 'quick' not in args: s.eevee.taa_render_samples = 32
    k = quill(); B = skeleton(); rig = R.make_armature(B)
    for ob in list(k.col.objects): bind(ob, rig, B)
    for n in [a for a in args if a in SHOTS] or SHOTS:
        pose, mood, t, a, d, lens, size, h = SHOTS[n]
        R.reset(rig); faces.show(k, mood); pose(rig); made = INKS[pose.__name__](k, rig) if pose.__name__ in INKS else []
        shoot(s, cam, f'{OUT}/{n}.png', t, a, d, lens, size, h)
        for ob in made: bpy.data.objects.remove(ob)
    print('OK', len(k.col.objects))


if __name__ == '__main__': main()
