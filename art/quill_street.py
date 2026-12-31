"""Quill in modern clothes: the same body, skeleton and animations as the robe, only dressed differently.
Run: blender -b --python art/quill_street.py -- pics    (still pictures, into art/renders/quill/street-*.png)
     blender -b --python art/quill_street.py -- export  (writes public/models/quill-street.glb)"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import quill_redesign as qd, rewind_redesign as RR, rig_rewind as R, faces
from quill_redesign import J, V, flip, lerp, tone, flat, tri, body_r, at, sin, cos, pi, rad, spline, GRIP, PALM_L, BUTT, TOP, CHIN, HH, SKIN, SKIN_S, RED, RED_S
from rewind_redesign import Kit2

COAT, COAT_S, LINE = '#26242f', '#100f17', '#0b0a10'
CLOTH, CLOTH_S = '#34323f', '#1a1923'
STAIN, STAIN_S = '#15131d', '#08070c'
WINE, WINE_S = '#7c1626', '#420a18'


def tired(k):
    """Shadows under the eyes, a scar over the bridge of the nose, and black that has climbed up the neck."""
    Z = k.hz + .415 * k.H; N = k.hz + .29 * k.H
    for s in (-1, 1):
        k.stroke('mark', [(s * .0415 + s * x, Z + z) for x, z in ((-.024, -.0165), (-.010, -.0235), (.008, -.0240), (.026, -.0150))], [.0005, .0058, .0062, .0006], flat('#b0788a'), .0020, n=10)
    k.stroke('mark', [(-.030, N + .0135), (-.012, N + .0185), (.008, N + .0160), (.027, N + .0205)], [.0006, .0034, .0036, .0006], flat('#a8505a'), .0026, n=12)
    for x, w in ((-.013, .0022), (.009, .0022)): k.stroke('mark', [(x, N + .0240), (x + .003, N + .0100)], [.0006, w], flat('#a8505a'), .0028, n=5)


def street():
    RR.J.update(J); RR.CHIN, RR.HH = CHIN, HH
    k = Kit2('QuillStreet')
    skin, coat, cloth, stain, wine = tone(SKIN, SKIN_S), tone(COAT, COAT_S), tone(CLOTH, CLOTH_S), tone(STAIN, STAIN_S), tone(WINE, WINE_S)
    boot, steel, pole = tone('#1b1a22', '#0b0a10', '#565266', hi=.95), tone('#9aa0ad', '#474b5a', '#eef2f8', hi=.95), tone('#1d1b25', '#0a0910', '#5a5568', hi=.95)
    shirt, wrap = tone('#cfcbd0', '#8a8494'), tone('#bdb6b2', '#7d7580')
    fold, seam = flat(LINE), flat('#4b4858')
    S, E, W = (V(J[n]) for n in ('shoulder', 'elbow', 'wrist')); hip, kn, an = (V(J[n]) for n in ('hip', 'knee', 'ankle'))

    # Loose trousers that narrow into heavy boots
    for m in (V, flip):
        P = [m(p) for p in ((.078, .012, .965), (.088, .008, .85), (.096, .002, .70), (.100, .000, .54), (.105, .008, .40), (.110, .016, .29), (.110, .018, .235))]
        slack = lambda t, a: 1 + .030 * tri(t * 13 + .16 * sin(a * 2 + 1)) * max(0, min(1, (t - .62) / .15))
        leg = k.tube('leg', P, [(.080, .092), (.091, .106), (.086, .100), (.077, .088), (.073, .080), (.072, .076), (.058, .062)], cloth, wave=slack, steps=7, seg=30)
        k.limb_creases(leg, m(hip), m(kn), .10, ((.15, .35, 1.05, .22, .007), (.30, -.7, 1.10, -.55, .006), (.35, 1.5, 1.05, 1.45, .006), (.86, -.6, .98, .7, .007)), fold)
        x = m(an).x; sg = 1 if x > 0 else -1
        t = V((sg * .10, -1, 0)).normalized(); g = lambda f, z: V((x, .02, 0)) + t * f + V((0, 0, z))
        k.tube('boot shaft', [(x, .020, .05), (x, .020, .13), (x, .018, .20), (x, .017, .262)], [(.044, .052), (.043, .049), (.047, .052), (.053, .058)], boot, steps=4)
        for i in range(4): k.tube('strap', [(x, .0195, .120 + i * .036), (x, .0192, .127 + i * .036)], [(.0475 + i * .0012, .0535 + i * .001)] * 2, flat('#4b4858'), steps=1, outline=0)
        k.tube('strap', [(x, .0175, .238), (x, .0172, .256)], [(.0545, .0595)] * 2, wine, steps=1, outline=.003)
        k.tube('shoe', [g(-.070, .062), g(-.030, .070), g(.04, .066), g(.11, .054), g(.165, .046), g(.194, .038)], [(.032, .036), (.043, .050), (.044, .046), (.049, .036), (.043, .030), (.018, .014)], boot, ref=(0, 0, 1), steps=4)
        k.tube('sole', [g(-.086, .015), g(-.04, .015), g(.03, .014), g(.11, .014), g(.170, .015), g(.200, .018)], [(.030, .015), (.046, .016), (.046, .015), (.051, .014), (.043, .014), (.017, .012)], tone('#4a4754', '#23212b'), ref=(0, 0, 1), steps=3)
    k.tube('hips', [(0, .010, .865), (0, .010, .90), (0, .008, .97), (0, .006, 1.05)], [(.08, .07), (.154, .108), (.152, .108), (.114, .092)], cloth, steps=4)
    k.tube('torso', [(0, .008, 1.00), (0, .002, 1.08), (0, -.004, 1.20), (0, -.010, 1.32), (0, .0, 1.42), (0, .006, 1.470)], [(.110, .086), (.102, .082), (.112, .090), (.124, .098), (.114, .080), (.056, .052)], shirt, steps=6)
    k.tube('neck', [(0, .014, 1.43), (0, .006, 1.52), (0, .006, 1.60)], [(.046, .049), (.040, .043), (.041, .045)], skin, tip_mat=flat(SKIN_S), tip_from=.45)
    # Two belts, the second one loose
    for z, r in ((1.020, .010),): k.tube('belt', [(0, .004, z - .017), (0, .004, z + .017)], [(.110 + r, .088 + r)] * 2, boot, steps=1)
    k.ball('buckle', (0, -.104, 1.020), (.019, .010, .016), steel)
    # One long wine-red strap keeps the sash's movement
    kx = V((.052, -.106, 1.015))
    k.cloth('sash', lambda u, v: V((lerp(kx.x, .092, min(1, v * 3)) + (u - .5) * .022, -.114 - .040 * sin(v * 2.6) + .004 * sin(v * 7), 1.012 - v * .42)), 2, 14, [wine, boot], pick=lambda u, v: 1 if v > .90 else 0, solid=.005)

    # ---- coat: shut to the throat with a slanting zip, hanging open below the belt
    OPEN = .16
    def ang(u, z): o = OPEN + .75 * max(0, min(1, (1.16 - z) / .14)); return lerp(o, 2 * pi - o, u)
    def upper(u, v):
        z = lerp(1.490, 1.020, v); a = ang(u, z)
        return at(a, z, .012 + .003 * tri(a * 2.3 + z * 11) * max(0, min(1, (1.20 - z) / .1)))
    jk = k.cloth('jacket', upper, 84, 26, [coat, seam], pick=lambda u, v: 1 if u < .008 or u > .992 else 0, solid=.011)
    tr = k.surface(jk)
    # the flap that closes the chest
    k.cloth('jacket', lambda u, v: at(lerp(-.34, .30 - .10 * v, u), lerp(1.488, 1.170, v), .0245), 10, 12, [coat, wine], pick=lambda u, v: 1 if u > .88 else 0, solid=.006)
    for z in (1.43, 1.36, 1.29, 1.22): k.ball('buckle', at(-.27, z, .031), (.0085, .0055, .0085), steel, outline=.002)
    for a0, z0, a1, z1, w in ((pi - .4, 1.10, pi - 1.05, 1.21, .008), (pi + .4, 1.10, pi + 1.05, 1.21, .008), (pi - .2, 1.07, pi - .7, 1.10, .006), (pi + .25, 1.07, pi + .8, 1.11, .006), (1.15, 1.10, 1.6, 1.20, .007), (-1.15, 1.10, -1.6, 1.20, .007)):
        k.crease(jk, tr, [at(lerp(a0, a1, t), lerp(z0, z1, t) + .010 * sin(pi * t), .02) for t in (0, .5, 1)], w, fold)
    for sg in (-1, 1): k.crease(jk, tr, [at(pi + sg * lerp(.10, 1.25, t), 1.405 - .02 * sin(pi * t), .02) for t in (0, .3, .6, 1)], .0035, seam)      # yoke seam
    # a single torn brush stroke down the back, the only thing left of the robe's ring
    def back(x, z, off):
        rx, ry = body_r(z); return V((x, .006 + (ry + .018) * math.sqrt(max(0, 1 - (x / (rx + .018)) ** 2)) + off, z))
    k.cloth('back emblem', lambda u, v: back(.030 * sin(v * 3.0 + .4) - .012 + (u - .5) * (.040 * (1 - v) ** .6 + .004 + .006 * tri(v * 9)), 1.385 - .30 * v, .004), 3, 30, wine, solid=.003, outline=0, sub=0)
    PAN = dict(F=(.92, 1.62, .60, .50), B=(1.56, pi - .03, .42, .34))
    for s in (1, -1):
        for q, (a0, a1, l0, l1) in PAN.items():
            def panel(u, v, inner=0, s=s, a0=a0, a1=a1, l0=l0, l1=l1, q=q):
                hem = lerp(l0, l1, u ** .8) + .035 * abs(tri(u * 2.5 + .3)) * (q == 'B') + (.05 if s < 0 and q == 'F' else 0)
                z = lerp(1.035, hem, v); d = max(0, 1.02 - z); a = lerp(a0, a1, u); a += (u - .5) * .20 * d
                rx, ry = body_r(max(.55, z)); f = (.014 * sin(a * 7 + 1) + .006 * sin(a * 15)) * min(1, d / .4)
                g = .014 + .032 * min(1, d / .16) + .050 * d + f - inner
                return V((s * sin(a) * (rx + g), .006 - cos(a) * (ry + g) + .10 * d ** 1.4, z))
            k.cloth('panel' + q, panel, 50, 28, [coat, seam], pick=lambda u, v: 1 if v > .965 else 0, solid=.007)
            k.cloth('panel' + q, lambda u, v: panel(u * .97 + .015, v * .985, .0075), 40, 22, wine, solid=.002, outline=0)
    # High collar, open a hand's width at the throat, and a hood lying on the back
    def collar(u, v):
        a = lerp(.34, 2 * pi - .34, u); b = (1 - cos(a)) / 2
        return V((sin(a) * (.074 + .020 * v), .012 - cos(a) * (.064 + .022 * v), 1.462 + (.072 + .026 * b) * v))
    k.cloth('hood', collar, 44, 7, [coat, wine], pick=lambda u, v: 1 if u < .02 or u > .98 else 0, solid=.010)
    k.cloth('hood', lambda u, v: (lambda p: V((p.x * .92, .012 + (p.y - .012) * .91, p.z)))(collar(u * .97 + .015, v * .96)), 36, 5, wine, solid=.002, outline=0)
    def hood(u, v):
        a = lerp(1.15, 2 * pi - 1.15, u); b = max(0, -cos(a)); r = sin(pi * v)
        return V((sin(a) * (.100 + .034 * r), .020 - cos(a) * (.086 + .030 * r + .034 * b * r), 1.492 - v * (.060 + .115 * b ** 1.5) + .016 * r))
    k.cloth('hood', hood, 36, 10, coat, solid=.012)

    # ---- arms: straight sleeves pushed up, and hands stained black to the elbow
    for m in (V, flip):
        a, e, w = m(S), m(E), m(W); d = (w - e).normalized(); sg = 1 if a.x > 0 else -1; pm = m(PALM_L)
        wv = lambda t, g: 1 + .032 * tri(t * 8 + .2 * sin(g + 1)) * min(1, max(0, (t - .35) / .2))
        cut = .40 if sg > 0 else .72
        sl = k.tube('sleeve', [m((.080, .006, 1.408)), a.lerp(e, .10), a.lerp(e, .55), a.lerp(e, .95), e.lerp(w, cut * .55), e.lerp(w, cut)], [(.046, .062), (.061, .071), (.056, .061), (.057, .060), (.055, .057), (.050, .052)], coat, wave=wv, steps=8)
        k.limb_creases(sl, a, e, .07, ((.55, -.8, .70, .5, .007), (.74, .8, .88, -.5, .007), (.55, 2.3, .72, 3.6, .007)), fold)
        k.tube('sleeve', [e.lerp(w, cut - .05), e.lerp(w, cut + .07)], [(.056, .058), (.055, .057)], cloth, steps=1)
        k.tube('forearm', [e, e.lerp(w, .4), e.lerp(w, .8), w + d * .004], [(.040, .040), (.040, .042), (.032, .035), (.026, .030)], skin, steps=4, tip_mat=stain, tip_from=.62)
        if sg > 0:                                                            # the left arm is bandaged where the stain begins
            for i in range(5): k.tube('forearm', [e.lerp(w, .55 + i * .075) + V((0, 0, .003 * (-1) ** i)), e.lerp(w, .615 + i * .075)], [(.0405 - i * .0018, .0430 - i * .0016)] * 2, wrap, steps=1, outline=.003)
        k.hand(w, d, pm, stain, curl=.30, s=1.06, side=sg)

    # ---- the pole: thin black steel ending in a split nib instead of the brush
    G = flip(W) + flip(GRIP); q = lambda t: G + V((0, -t, 0))
    k.tube('staff', [q(BUTT), q(0), q(TOP + .03)], [.0095, .0112, .0112], pole, ref=(0, 0, 1), seg=12, steps=6)
    for i in range(12): k.tube('staff', [q(-.13 + i * .026), q(-.114 + i * .026)], [.0136] * 2, wine, ref=(0, 0, 1), seg=10, steps=1, outline=.0025)
    for t, w_, r in ((BUTT + .02, .020, .0135), (.34, .006, .0145), (TOP - .02, .012, .0160), (TOP + .03, .026, .0175)): k.tube('staff', [q(t - w_), q(t + w_)], [r, r], steel, ref=(0, 0, 1), seg=14, steps=1, outline=.003)
    k.tube('staff', [q(BUTT - .070), q(BUTT)], [.002, .0135], steel, ref=(0, 0, 1), seg=10, steps=1, outline=.003)
    nib = [q(TOP + .05), q(TOP + .10), q(TOP + .17), q(TOP + .26), q(TOP + .35)]
    k.tube('staff', nib, [(.016, .013), (.030, .012), (.034, .010), (.017, .006), (.0012, .0012)], steel, ref=(0, 0, 1), seg=14, steps=5, tip_mat=stain, tip_from=.52)
    for sd in (-1, 1): k.tube('staff', [q(TOP + .16) + V((0, 0, sd * .0108)), q(TOP + .33) + V((0, 0, sd * .0022))], [.0022, .0012], flat(LINE), ref=(1, 0, 0), seg=6, steps=2, outline=0)
    # two paper slips, marked with strokes that are not real writing
    for i, (dx, L) in enumerate(((.010, .120), (-.012, .090))):
        o = q(TOP - .075) + V((dx, 0, -.012))
        slip = lambda u, v: o + V(((u - .5) * .030, (.010 if i else -.010) + .010 * sin(v * 4), -.02 - v * L))
        k.cloth('slip', slip, 2, 8, shirt, solid=.003, outline=.004)
        for v0, v1, u0, u1, w_ in ((.16, .22, .2, .8, .05), (.30, .66, .5, .42, .16), (.44, .50, .22, .78, .05)):
            for sd in (-1, 1): k.cloth('slip', lambda u, v: slip(lerp(u0, u1, v) + (u - .5) * w_ * (2 if v0 == .30 else 0), lerp(v0, v1, v) + (u - .5) * (0 if v0 == .30 else w_)) + V((0, sd * .0032, 0)), 1, 4, wine, solid=0, outline=0, sub=0)
        k.tube('slip', [o + V((0, 0, .012)), o + V((0, (.010 if i else -.010), -.02))], [.0025, .0025], wine, steps=1, seg=6, outline=.002)

    k.skull(skin); qd.face(k); tired(k); faces.show(k, 0); qd.hair(k)
    return k


def pics():
    os.makedirs(qd.OUT, exist_ok=True); s, cam = qd.setup(); k = street(); B = qd.skeleton(); rig = R.make_armature(B)
    for ob in list(k.col.objects): qd.bind(ob, rig, B)
    for n in ('front', 'back', 'face', 'glide'):
        pose, mood, t, a, d, lens, size, h = qd.SHOTS[n]
        R.reset(rig); faces.show(k, mood); pose(rig); qd.shoot(s, cam, f'{qd.OUT}/street-{n}.png', t, a, d, lens, size, h)
    print('OK')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    if args[0] == 'pics': pics()
    else:
        import animate_quill as aq
        aq.main(args, 'Quill-Street', qd.skeleton, street, qd.bind, aq.make, aq.NAMES)
