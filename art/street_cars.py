"""Small Japanese cars, a taxi, a van, trucks and a bus. The front looks down -Y. All of them are invented models."""
import random
from street_kit import *

INK, RUBBER, DARK, CHROME = (.010, .010, .014), (.022, .022, .026), (.045, .046, .054), (.50, .52, .56)
GLASSY, WHITE, LAMP, REDL, ORANGE = (.030, .040, .062), (.62, .62, .60), (.80, .80, .74), (.42, .020, .018), (.60, .20, .025)
BODY = (1, 1, 1)


def shell(k, L, half, top, bottom, belt, lean, r=.07, crown=.03, n=64, extra=(), col=BODY, kind=PAINT, y0=None, y1=None):
    """One closed body: a side, a rounded edge, and a slightly domed top at every step along its length."""
    y0, y1 = -L / 2 if y0 is None else y0, L / 2 if y1 is None else y1
    ys = sorted(set([lerp(y0, y1, i / n) for i in range(n + 1)] + [y for y in extra if y0 < y < y1])); rows = []
    for y in ys:
        w, t, b = half(y), top(y), bottom(y); R = min(r, (t - b) * .3); e = t - R; q = min(belt, e); P = [(0, b), (w * .55, b), (w * .90, b)]
        def side(z):
            u = (z - b) / max(belt - b, .01)
            return w * (.955 + .045 * min(1, u / .35) if u < .35 else 1 - .018 * max(0, (u - .55) / .45) if u < 1 else .982) - lean * max(0, z - belt) - (.010 if .66 < u < .70 else 0)
        P += [(side(lerp(b + .03, q, i / 9)), lerp(b + .03, q, i / 9)) for i in range(10)] + [(side(lerp(q, e, i / 6)), lerp(q, e, i / 6)) for i in range(1, 7)]
        s = side(e); P += [(s - R + R * cos(a), e + R * sin(a)) for a in (pi / 12 * i for i in range(1, 7))]
        P += [((s - R) * (1 - i / 9), t + crown * (1 - (1 - i / 9) ** 2)) for i in range(1, 10)]
        rows.append([(x, y, z) for x, z in P] + [(-x, y, z) for x, z in P[-2:0:-1]])
    # The ends are closed in rings, so they can be crushed.
    for end, at in ((rows[0], 0), (rows[-1], None)):
        c = (max(p[2] for p in end) + min(p[2] for p in end)) / 2
        for f in (.88, .72, .54, .36, .18):
            ring = [(x * f, y, c + (z - c) * f) for x, y, z in end]
            if at is None: rows.append(ring)
            else: rows.insert(0, ring)
    m = len(rows[0]); vs = [p for row in rows for p in row]
    fs = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(len(rows) - 1) for j in range(m)]
    fs += [tuple(range(m))[::-1], tuple(range((len(rows) - 1) * m, len(rows) * m))]
    ob = k.mesh(vs, fs, col, kind, 32)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    return ob


def wheel(k, x, y, r, w, steel=True, flat=0, lift=0):
    s = 1 if x > 0 else -1; m = Matrix.Translation((x, y, r - flat + lift)) @ Matrix.Rotation(s * pi / 2, 4, 'Y')
    a = k.lathe([(r * .60, -w/2), (r * .90, -w/2), (r * .985, -w * .36), (r, -w * .15), (r, w * .15), (r * .985, w * .36), (r * .92, w/2), (r * .66, w/2 + .004), (r * .62, w * .38)], RUBBER, seg=28, m=m)
    if flat:
        for v in a.data.vertices:
            if v.co.z < .02: v.co.x += s * (.02 - v.co.z) * .5; v.co.z = .004
    k.lathe([(r * .64, w * .50), (r * .61, w * .44), (r * .55, w * .22), (0, w * .22)], DARK, seg=28, m=m)
    if steel:
        k.lathe([(r * .645, w * .50), (r * .60, w * .52), (r * .57, w * .36), (r * .40, w * .30), (r * .30, w * .42), (r * .13, w * .44), (0, w * .44)], (.30, .31, .34), METAL, seg=28, m=m)
        for i in range(8): a = i * pi / 4; k.lathe([(r * .055, w * .37), (0, w * .372)], INK, seg=8, m=m @ Matrix.Translation((r * .47 * cos(a), r * .47 * sin(a), -.002)))
        k.lathe([(r * .15, w * .42), (r * .14, w * .50), (0, w * .52)], CHROME, METAL, seg=14, m=m)
    else:
        k.lathe([(r * .645, w * .50), (r * .60, w * .53), (r * .57, w * .40)], (.42, .43, .47), METAL, seg=28, m=m)
        for i in range(5):
            for d in (-.13, .13): a = i * 2 * pi / 5 + d; k.box(r * .08, r * .60, -r * .045, r * .045, w * .34, w * .46, (.42, .43, .47), METAL, m=m @ Matrix.Rotation(a, 4, 'Z'))
        k.lathe([(r * .17, w * .34), (r * .16, w * .50), (0, w * .52)], (.42, .43, .47), METAL, seg=14, m=m)


def arches(k, body, ys, r, w):
    cs = []
    for y in ys:
        for s in (-1, 1):
            m = Matrix.Translation((s * (w - .12), y, r)) @ Matrix.Rotation(pi / 2, 4, 'Y')
            c = k.lathe([(0, -.17), (r * 1.17, -.17), (r * 1.17, .30), (0, .30)], INK, seg=36, m=m); cs.append(c)
            bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(c.data); bm.free()
    k.cut(body, cs)
    # A lip round each arch.
    k.shell([body])
    for y in ys:
        P = [(y + r * 1.19 * cos(a), r + r * 1.19 * sin(a)) for a in (lerp(-.18, pi + .18, i / 22) for i in range(23))]
        for v in 'lr': k.tube([k.hit(v, a, b)[0] for a, b in P if b > .22], .013, INK, seg=6)


def plate(k, view, z, kei=False):
    base, ink = ((.60, .46, .04), INK) if kei else ((.62, .64, .60), (.02, .13, .06)); s = -1 if view == 'f' else 1
    y = k.hit(view, 0, z)[0].y + s * .012
    k.box(-.165, .165, y - .006, y + .006, z - .082, z + .082, base)
    rnd = random.Random(k.name); no = '%02d-%02d' % (rnd.randint(10, 99), rnd.randint(10, 99))
    m = Matrix.Translation((0, y + s * .007, z)) @ (Matrix() if s < 0 else Matrix.Rotation(pi, 4, 'Z'))
    k.text('霧ヶ淵 ' + str(rnd.randint(300, 599)), .042, ink, m=m @ Matrix.Translation((0, 0, .055)), deep=.001)
    k.text(no, .105, ink, m=m @ Matrix.Translation((.015, 0, -.022)), deep=.001)


def panes(k, side, pts, frame=.022):
    """A window: the rubber round it, then the glass, in the same outline."""
    c = sum((V(p) for p in pts), V((0, 0))) / len(pts)
    out = [V(p) + (V(p) - c).normalized() * frame for p in pts]
    k.lay(side, rounded(out, .05), INK, up=.004); k.lay(side, rounded(pts, .045), GLASSY, GLASS, up=.008)


def both(f):
    for v in 'lr': f(v, 1 if v == 'l' else -1)


def handle(k, v, s, y, z):
    p, n = k.hit(v, y, z); k.lay(v, rounded([(y - .075, z - .026), (y + .075, z - .026), (y + .075, z + .024), (y - .075, z + .024)], .02), INK, up=.004)
    k.box(p.x + s * .008, p.x + s * .030, y - .07, y + .07, z - .004, z + .016, CHROME, METAL, r=.006)


def mirror(k, y, z, x, big=1, tall=False):
    for s in (-1, 1):
        a = s * x; k.tube([(a - s * .03, y, z - .02), (a + s * .07, y - .02, z)], .014, INK)
        k.box(a + s * .05, a + s * (.05 + .15 * big), y - .055, y + .035, z - (.12 if tall else .045), z + (.14 if tall else .075), BODY if not tall else INK, PAINT if not tall else PLAIN, r=.022)
        k.box(a + s * .065, a + s * (.035 + .15 * big), y + .034, y + .038, z - (.10 if tall else .03), z + (.12 if tall else .06), (.10, .12, .16), GLASS)


def wipers(k, y, z, w, view='f', n=2, long=.5):
    for i in range(n):
        x = (-w * .75, w * .05)[i] if n > 1 else -.1
        P = [k.hit(view, x + long * t * .92, z + .02 + long * .30 * t) for t in (0, .25, .5, .75, 1)]; k.tube([p + q * .018 for p, q in P], .007, INK, seg=5)


def lights(k, polys_f, polys_b):
    """Lamps are drawn on one side and mirrored: (outline, colour, kind)."""
    for view, polys in (('f', polys_f), ('b', polys_b)):
        for pts, col, kind in polys:
            for s in (-1, 1): k.lay(view, rounded([(s * x, z) for x, z in pts], .02), col, kind, up=.006 if kind == PLAIN else .012 if kind in (HEAD, AMBER) else .010)


def grille(k, x, z0, z1, n, col=CHROME, view='f'):
    k.lay(view, rounded([(-x, z0), (x, z0), (x, z1), (-x, z1)], .03), INK, up=.005)
    for i in range(n): z = lerp(z0, z1, (i + .5) / n); k.line(view, [(-x + .02, z), (x - .02, z)], (z1 - z0) / n * .34, col, METAL, up=.012)


def base(k, L, W, z=.2):
    """What hangs underneath."""
    k.box(-W * .36, W * .36, -L * .40, L * .40, z - .06, z + .06, INK); k.tube([(-W * .28, L * .25, z - .02), (-W * .28, L / 2 + .015, z - .02)], .028, (.16, .15, .15), METAL)


def sedan(name='sedan', taxi=False):
    k = Model(name); L, W = 4.55, .86
    top = curve([(-2.275, .60), (-2.20, .70), (-1.95, .765), (-1.10, .895), (-.98, .925), (-.30, 1.375), (-.12, 1.415), (.45, 1.43), (.95, 1.375), (1.42, 1.04), (1.50, 1.005), (2.10, .985), (2.24, .93), (2.275, .80)])
    half = curve([(-2.275, .62), (-2.24, .72), (-2.12, .80), (-1.7, .85), (0, W), (1.6, .85), (2.1, .81), (2.24, .74), (2.275, .66)])
    b = shell(k, L, half, top, curve([(-2.275, .30), (-2.1, .20), (2.1, .22), (2.275, .34)]), .92, .36, extra=(-1.04, -.98, 1.42, 1.5))
    arches(k, b, (-1.38, 1.30), .315, W); k.shell([b]); base(k, L, W)
    for y in (-1.38, 1.30):
        for s in (-1, 1): wheel(k, s * .755, y, .315, .19, steel=taxi)
    k.lay('f', rounded([(-.66, .965), (.66, .965), (.535, 1.345), (-.535, 1.345)], .07), INK, up=.004); k.lay('f', rounded([(-.63, .985), (.63, .985), (.51, 1.33), (-.51, 1.33)], .06), GLASSY, GLASS, up=.008)
    k.lay('b', rounded([(-.63, 1.06), (.63, 1.06), (.53, 1.345), (-.53, 1.345)], .06), INK, up=.004); k.lay('b', rounded([(-.60, 1.08), (.60, 1.08), (.505, 1.33), (-.505, 1.33)], .05), GLASSY, GLASS, up=.008)
    def side(v, s):
        panes(k, v, [(-.80, .955), (.13, .955), (.13, 1.345), (-.24, 1.33)]); panes(k, v, [(.22, .955), (.93, .955), (.93, 1.20), (.78, 1.335), (.22, 1.35)]); panes(k, v, [(.99, .975), (1.20, .985), (.99, 1.19)], .015)
        k.line(v, [(-.86, .93), (-.90, .60), (-.84, .27), (.10, .25), (.175, .30), (.175, 1.37), (-.22, 1.36), (-.86, .93)], .010)
        k.line(v, [(.175, .30), (.23, .25), (.80, .27), (.98, .50), (1.04, .72), (.98, .95), (.96, 1.24), (.82, 1.365), (.175, 1.375)], .010)
        handle(k, v, s, -.05, .80); handle(k, v, s, .78, .80)
        k.line(v, [(-1.00, .50), (.98, .50)], .040, INK if taxi else (.10, .10, .115), up=.012); k.line(v, [(-.98, .235), (.96, .235)], .05, INK, up=.004)
        k.line(v, [(-2.02, .66), (-1.90, .66)], .05, ORANGE, AMBER, up=.008)
        if taxi: k.line(v, [(-1.95, .625), (2.0, .625)], .085, (.05, .30, .16), up=.004); k.text('夜行交通', .125, (.03, .06, .05), m=Matrix.Translation((s * .864, .55, .765)) @ Matrix.Rotation(s * pi / 2, 4, 'Z') , deep=.004)
    both(side)
    k.line('t', [(-.70, -2.02), (.70, -2.02)], .012); k.line('t', [(-.66, -1.02), (-.72, -2.02)], .012); k.line('t', [(.66, -1.02), (.72, -2.02)], .012); k.line('t', [(-.60, -1.0), (.60, -1.0)], .05, INK)
    k.line('t', [(-.66, 1.50), (.66, 1.50)], .012); k.line('t', [(-.66, 1.5), (-.69, 2.18)], .012); k.line('t', [(.66, 1.5), (.69, 2.18)], .012)
    lights(k, [([(.40, .545), (.71, .545), (.76, .685), (.40, .675)], DARK, PLAIN), ([(.44, .562), (.60, .562), (.60, .662), (.44, .660)], LAMP, HEAD), ([(.63, .562), (.71, .562), (.735, .665), (.63, .663)], ORANGE, AMBER)],
           [([(.42, .66), (.76, .66), (.76, .83), (.42, .83)], DARK, PLAIN), ([(.54, .675), (.745, .675), (.745, .815), (.54, .815)], REDL, TAIL), ([(.435, .75), (.525, .75), (.525, .815), (.435, .815)], ORANGE, AMBER), ([(.435, .675), (.525, .675), (.525, .735), (.435, .735)], WHITE, PLAIN)])
    grille(k, .36, .555, .675, 5); k.lay('f', rounded([(-.50, .345), (.50, .345), (.53, .425), (-.53, .425)], .03), INK, up=.005)
    for v in 'fb': k.line(v, [(-.68, .47), (.68, .47)], .05, CHROME if taxi else (.10, .10, .115), METAL, up=.014); k.line(v, [(-.72, .515), (.72, .515)], .010)
    plate(k, 'f', .40); plate(k, 'b', .60); mirror(k, -.72, .99, .80); wipers(k, -.95, .985, .6)
    k.tube([(-.62, 1.65, .99), (-.64, 1.80, 1.75)], .004, INK, seg=4)
    if taxi:
        k.box(-.20, .20, .02, .17, 1.435, 1.47, INK); k.box(-.175, .175, .035, .155, 1.465, 1.60, (.95, .72, .30), GLOW, r=.03)
        for s in (0, pi): k.text('夜行', .10, (.05, .02, .01), m=Matrix.Translation((0, .095, 1.53)) @ Matrix.Rotation(s, 4, 'Z') @ Matrix.Translation((0, -.064, 0)))
    return k


def kei(name='kei'):
    """Tall, short and square."""
    k = Model(name); L, W = 3.395, .735
    top = curve([(-1.6975, .70), (-1.66, .86), (-1.50, .955), (-1.05, 1.04), (-.96, 1.08), (-.52, 1.60), (-.36, 1.665), (.30, 1.70), (1.40, 1.665), (1.60, 1.60), (1.675, 1.30), (1.6975, 1.0)])
    half = curve([(-1.6975, .56), (-1.66, .65), (-1.52, .705), (-1.2, .73), (0, W), (1.45, .73), (1.65, .69), (1.6975, .63)])
    b = shell(k, L, half, top, curve([(-1.6975, .32), (-1.55, .20), (1.55, .21), (1.6975, .34)]), 1.02, .13, r=.08, extra=(-1.0, -.96))
    arches(k, b, (-1.12, 1.17), .275, W); k.shell([b]); base(k, L, W)
    for y in (-1.12, 1.17):
        for s in (-1, 1): wheel(k, s * .645, y, .275, .155, steel=False)
    k.lay('f', rounded([(-.63, 1.085), (.63, 1.085), (.57, 1.60), (-.57, 1.60)], .08), INK, up=.004); k.lay('f', rounded([(-.60, 1.105), (.60, 1.105), (.545, 1.58), (-.545, 1.58)], .07), GLASSY, GLASS, up=.008)
    k.lay('b', rounded([(-.58, 1.07), (.58, 1.07), (.54, 1.54), (-.54, 1.54)], .07), INK, up=.004); k.lay('b', rounded([(-.55, 1.09), (.55, 1.09), (.515, 1.52), (-.515, 1.52)], .06), GLASSY, GLASS, up=.008)
    def side(v, s):
        panes(k, v, [(-.70, 1.055), (.06, 1.055), (.06, 1.58), (-.36, 1.57)]); panes(k, v, [(.15, 1.055), (.84, 1.055), (.84, 1.58), (.15, 1.585)]); panes(k, v, [(.93, 1.07), (1.42, 1.09), (1.36, 1.56), (.93, 1.575)])
        k.line(v, [(-.76, 1.03), (-.79, .60), (-.74, .27), (.03, .26), (.105, .31), (.105, 1.62), (-.38, 1.61), (-.76, 1.03)], .010); k.line(v, [(.105, .31), (.16, .26), (.72, .27), (.88, .62), (.885, 1.62), (.105, 1.625)], .010)
        k.line(v, [(.93, 1.02), (1.60, 1.02)], .028, INK, up=.006); handle(k, v, s, -.04, .92); handle(k, v, s, .24, .92)
        k.line(v, [(-.80, .235), (.84, .235)], .05, INK, up=.004); k.line(v, [(-1.46, .80), (-1.36, .80)], .04, ORANGE, AMBER, up=.008)
    both(side)
    k.line('t', [(-.60, -1.52), (.60, -1.52)], .010); k.line('t', [(-.57, -1.0), (-.62, -1.52)], .010); k.line('t', [(.57, -1.0), (.62, -1.52)], .010); k.line('t', [(-.54, -.99), (.54, -.99)], .05, INK)
    k.line('b', [(-.60, .56), (.60, .56), (.60, 1.60), (-.60, 1.60)], .010, closed=True)
    lights(k, [([(.36, .70), (.63, .72), (.66, .90), (.42, .87)], DARK, PLAIN), ([(.41, .725), (.535, .732), (.555, .865), (.445, .85)], LAMP, HEAD), ([(.56, .735), (.62, .74), (.64, .875), (.58, .867)], ORANGE, AMBER)],
           [([(.46, .60), (.605, .60), (.605, .90), (.46, .90)], DARK, PLAIN), ([(.475, .735), (.592, .735), (.592, .885), (.475, .885)], REDL, TAIL), ([(.475, .615), (.592, .615), (.592, .715), (.475, .715)], ORANGE, AMBER)])
    grille(k, .30, .74, .81, 2); k.lay('f', rounded([(-.42, .32), (.42, .32), (.46, .45), (-.46, .45)], .03), INK, up=.005); grille(k, .30, .345, .425, 3, DARK)
    k.line('f', [(-.62, .55), (.62, .55)], .010); k.line('b', [(-.62, .50), (.62, .50)], .010); plate(k, 'f', .53, True); plate(k, 'b', .76, True)
    mirror(k, -.62, 1.12, .70); wipers(k, 0, 1.105, .52)
    for s in (-1, 1): k.tube([(s * .53, y, 1.715 - .05 * abs(y - .4) ** 2) for y in (-.25, .1, .5, .9, 1.25)], .012, CHROME, METAL, seg=6)
    return k


def van(name='van'):
    k = Model(name); L, W = 4.70, .85
    top = curve([(-2.35, .82), (-2.31, .98), (-2.18, 1.09), (-2.02, 1.18), (-1.50, 1.80), (-1.30, 1.90), (-.4, 1.955), (1.9, 1.95), (2.2, 1.91), (2.31, 1.75), (2.35, 1.2)])
    half = curve([(-2.35, .68), (-2.31, .76), (-2.15, .825), (-1.6, W), (2.1, W), (2.31, .81), (2.35, .75)])
    b = shell(k, L, half, top, curve([(-2.35, .30), (-2.2, .20), (2.2, .24), (2.35, .36)]), 1.06, .11, r=.10, n=70, extra=(-2.05,))
    arches(k, b, (-1.42, 1.18), .325, W); k.shell([b]); base(k, L, W)
    for y in (-1.42, 1.18):
        for s in (-1, 1): wheel(k, s * .745, y, .325, .19)
    k.lay('f', rounded([(-.75, 1.20), (.75, 1.20), (.66, 1.81), (-.66, 1.81)], .08), INK, up=.004); k.lay('f', rounded([(-.72, 1.225), (.72, 1.225), (.635, 1.79), (-.635, 1.79)], .07), GLASSY, GLASS, up=.008)
    k.lay('b', rounded([(-.68, 1.16), (.68, 1.16), (.63, 1.74), (-.63, 1.74)], .07), INK, up=.004); k.lay('b', rounded([(-.65, 1.18), (.65, 1.18), (.605, 1.72), (-.605, 1.72)], .06), GLASSY, GLASS, up=.008)
    def side(v, s):
        panes(k, v, [(-1.80, 1.12), (-.93, 1.12), (-.93, 1.75), (-1.40, 1.74)]); panes(k, v, [(-.80, 1.14), (.42, 1.14), (.42, 1.75), (-.80, 1.75)]); panes(k, v, [(.52, 1.14), (2.12, 1.14), (2.08, 1.74), (.52, 1.75)])
        k.line(v, [(-1.86, 1.08), (-1.80, .72), (-1.05, .50), (-1.00, .27), (-.90, .27), (-.865, .4), (-.865, 1.81), (-1.42, 1.80), (-1.86, 1.08)], .011); k.line(v, [(-.865, .27), (.47, .27), (.47, 1.81), (-.865, 1.81)], .011)
        k.line(v, [(.47, .98), (2.16, .98)], .03, INK, up=.006); handle(k, v, s, -1.02, .93); handle(k, v, s, -.72, .93); k.line(v, [(-1.0, .24), (.78, .24)], .06, INK, up=.004)
        k.line(v, [(-2.12, .86), (-2.0, .86)], .05, ORANGE, AMBER, up=.008); k.line(v, [(-1.9, .66), (2.2, .66)], .07, (.10, .16, .30), up=.004)
        k.text('黒羽配送', .19, (.06, .09, .17), m=Matrix.Translation((s * .857, -.2, .83)) @ Matrix.Rotation(s * pi / 2, 4, 'Z'), deep=.006)
    both(side)
    k.line('b', [(-.74, .52), (.74, .52), (.74, 1.82), (-.74, 1.82)], .011, closed=True); k.line('t', [(-.70, -2.16), (.70, -2.16)], .011); k.line('f', [(-.70, 1.17), (.70, 1.17)], .05, INK)
    lights(k, [([(.44, .74), (.76, .77), (.78, .99), (.49, .95)], DARK, PLAIN), ([(.49, .765), (.645, .78), (.66, .945), (.525, .93)], LAMP, HEAD), ([(.67, .785), (.74, .79), (.755, .965), (.685, .955)], ORANGE, AMBER)],
           [([(.55, .66), (.715, .66), (.715, 1.09), (.55, 1.09)], DARK, PLAIN), ([(.565, .86), (.70, .86), (.70, 1.075), (.565, 1.075)], REDL, TAIL), ([(.565, .675), (.70, .675), (.70, .84), (.565, .84)], ORANGE, AMBER)])
    grille(k, .40, .78, .92, 3); k.lay('f', rounded([(-.55, .30), (.55, .30), (.60, .47), (-.60, .47)], .03), INK, up=.005)
    for v in 'fb': k.line(v, [(-.76, .60), (.76, .60)], .011)
    plate(k, 'f', .56); plate(k, 'b', .86); mirror(k, -1.66, 1.24, .83, 1.0, True); wipers(k, 0, 1.225, .62, long=.6)
    for y in (-.6, .5, 1.6):
        for s in (-1, 1): k.box(s * .70 - .02, s * .70 + .02, y - .05, y + .05, 1.93, 2.04, INK)
    for s in (-1, 1): k.tube([(s * .70, -.9, 2.04), (s * .70, 1.95, 2.04)], .018, (.35, .36, .38), METAL, seg=6)
    for y in (-.6, .5, 1.6): k.tube([(-.74, y, 2.06), (.74, y, 2.06)], .016, (.35, .36, .38), METAL, seg=6)
    for x in (-.35, -.05): k.tube([(x, -.95, 2.095), (x, 2.0, 2.095)], .022, (.42, .43, .44), METAL, seg=6)
    for i in range(9): k.tube([(-.35, -.8 + i * .33, 2.095), (-.05, -.8 + i * .33, 2.095)], .014, (.42, .43, .44), METAL, seg=5)
    return k


def cab(k, L0, L1, W, H, belt, r, wheels):
    """The flat-nosed cab of a truck, from L0 (front) to L1."""
    top = curve([(L0, belt - .06), (L0 + .05, belt + .12), (L0 + .36, H - .14), (L0 + .50, H - .035), (L0 + .8, H), (L1 - .08, H - .02), (L1, H - .10)])
    half = curve([(L0, W * .86), (L0 + .05, W * .94), (L0 + .22, W), (L1, W)])
    b = shell(k, 0, half, top, lambda y: .30 if H < 2 else .42, belt, .11, r=.08, n=40, y0=L0, y1=L1, extra=(L0 + .02,))
    arches(k, b, wheels, r, W); return b


def keitruck(name='keitruck'):
    k = Model(name); L, W = 3.395, .735; F = -L / 2
    b = cab(k, F, -.28, W, 1.75, 1.03, .265, (-1.18,)); k.shell([b])
    for y in (-1.18, 1.05):
        for s in (-1, 1): wheel(k, s * .645, y, .265, .145)
    k.lay('f', rounded([(-.63, 1.10), (.63, 1.10), (.58, 1.61), (-.58, 1.61)], .07), INK, up=.004); k.lay('f', rounded([(-.605, 1.12), (.605, 1.12), (.555, 1.59), (-.555, 1.59)], .06), GLASSY, GLASS, up=.008)
    k.lay('b', rounded([(-.50, 1.13), (.50, 1.13), (.50, 1.56), (-.50, 1.56)], .05), GLASSY, GLASS, up=.006)
    def side(v, s):
        panes(k, v, [(-1.36, 1.07), (-.50, 1.07), (-.50, 1.61), (-1.12, 1.60)]); k.line(v, [(-1.42, 1.04), (-1.42, .74), (-.90, .52), (-.84, .33), (-.42, .33), (-.42, 1.66), (-1.14, 1.65), (-1.42, 1.04)], .010)
        handle(k, v, s, -.56, .95); k.line(v, [(-1.60, .80), (-1.52, .80)], .05, ORANGE, AMBER, up=.008)
    both(side)
    lights(k, [([(.38, .66), (.64, .66), (.66, .85), (.38, .85)], DARK, PLAIN), ([(.41, .685), (.545, .685), (.545, .825), (.41, .825)], LAMP, HEAD), ([(.565, .685), (.63, .685), (.64, .825), (.565, .825)], ORANGE, AMBER)], [])
    k.line('f', [(-.33, .755), (.33, .755)], .10, (.09, .09, .10), up=.006); k.box(-.70, .70, F - .035, F + .05, .33, .50, (.13, .13, .145), r=.02); k.line('f', [(-.62, .58), (.62, .58)], .010); k.shell([b, k.parts[-2]])
    plate(k, 'f', .44, True); mirror(k, -1.35, 1.22, .70, .9, True); wipers(k, 0, 1.12, .5, long=.48)
    # The bed, with sides that fold down.
    for s in (-1, 1): k.box(s * .30 - .035, s * .30 + .035, -.35, L / 2 - .05, .36, .50, INK)
    k.box(-W + .01, W - .01, -.24, L / 2, .60, .66, (.16, .17, .18)); k.box(-W + .04, W - .04, -.24, L / 2, .54, .60, INK)
    for s in (-1, 1):
        k.box(s * W - .02, s * W + .02, -.24, L / 2, .60, .92, BODY, PAINT, r=.008)
        for y in (.05, .60, 1.15): k.box(s * (W + .02) - .008, s * (W + .02) + .008, y - .035, y + .035, .62, .90, BODY, PAINT, r=.004)
        k.tube([(s * (W + .035), -.18, .86), (s * (W + .035), L / 2 - .06, .86)], .008, INK, seg=5)
        k.box(s * .66 - .06, s * .66 + .06, L / 2 - .02, L / 2 + .022, .44, .56, REDL, TAIL, r=.008); k.box(s * .52 - .05, s * .52 + .05, L / 2 - .02, L / 2 + .022, .44, .56, ORANGE, AMBER, r=.008)
    k.box(-W, W, L / 2 - .02, L / 2 + .02, .60, .92, BODY, PAINT, r=.008); k.box(-W, W, -.27, -.23, .60, .92, BODY, PAINT, r=.008)
    for x in (-.68, -.34, 0, .34, .68): k.tube([(x, -.25, .92), (x, -.25, 1.62)], .014, INK, seg=6)
    k.tube([(-.69, -.25, 1.62), (.69, -.25, 1.62)], .017, INK, seg=6)
    # What it was carrying.
    rnd = random.Random(4)
    for x, y, w, d, h, c in ((-.38, .25, .55, .45, .36, (.36, .25, .15)), (.28, .15, .60, .50, .46, (.40, .28, .17)), (-.30, .80, .50, .50, .40, (.33, .23, .14)), (-.36, .28, .42, .36, .30, (.38, .27, .17))):
        z = 1.02 if x == -.36 else .66; k.box(-w/2, w/2, -d/2, d/2, 0, h, c, m=Matrix.Translation((x, y, z)) @ Matrix.Rotation(rnd.uniform(-.15, .15), 4, 'Z')); k.box(-w/2 - .001, w/2 + .001, -.03, .03, .001, h + .002, (.50, .40, .26), m=Matrix.Translation((x, y, z)))
    k.tube([(.30, .95, .69), (.52, 1.05, .69), (.60, 1.30, .69), (.40, 1.45, .69), (.18, 1.32, .70), (.20, 1.08, .71), (.40, 1.02, .73), (.54, 1.20, .73), (.40, 1.38, .73)], .022, (.42, .33, .16), seg=6)
    return k


def truck(name='truck'):
    """A two-tonne delivery truck with a shut box."""
    k = Model(name); F = -3.0
    b = cab(k, F, -1.42, .86, 2.08, 1.24, .35, (-2.22,)); k.shell([b])
    for y in (-2.22, 1.75):
        for s in (-1, 1): wheel(k, s * .78, y, .35, .20)
    k.lay('f', rounded([(-.76, 1.33), (.76, 1.33), (.70, 1.90), (-.70, 1.90)], .08), INK, up=.004); k.lay('f', rounded([(-.73, 1.355), (.73, 1.355), (.675, 1.88), (-.675, 1.88)], .07), GLASSY, GLASS, up=.008)
    def side(v, s):
        panes(k, v, [(-2.62, 1.29), (-1.68, 1.29), (-1.68, 1.90), (-2.36, 1.89)]); k.line(v, [(-2.68, 1.25), (-2.68, .95), (-1.82, .72), (-1.76, .46), (-1.58, .46), (-1.58, 1.96), (-2.38, 1.95), (-2.68, 1.25)], .011)
        handle(k, v, s, -1.74, 1.12); k.line(v, [(-2.88, .92), (-2.78, .92)], .06, ORANGE, AMBER, up=.008)
    both(side)
    lights(k, [([(.44, .70), (.76, .70), (.78, .93), (.44, .93)], DARK, PLAIN), ([(.48, .73), (.63, .73), (.63, .90), (.48, .90)], LAMP, HEAD), ([(.66, .73), (.74, .73), (.755, .90), (.66, .90)], ORANGE, AMBER)], [])
    grille(k, .38, .74, .92, 4, (.12, .12, .13)); k.box(-.84, .84, F - .05, F + .06, .40, .62, (.45, .46, .47), METAL, r=.02); k.shell([k.parts[-1]]); plate(k, 'f', .51); k.shell([b]); k.line('f', [(-.66, 1.10), (.66, 1.10)], .04, (.30, .06, .06), up=.006)
    mirror(k, -2.72, 1.48, .84, 1.1, True); wipers(k, 0, 1.355, .62, long=.6)
    for s in (-1, 1): k.box(s * .34 - .045, s * .34 + .045, -1.5, 2.95, .50, .68, INK)
    k.box(-.62, -.40, -.9, -.2, .36, .62, (.14, .14, .15), METAL, r=.03); k.tube([(.55, -.85, .48), (.55, .1, .48)], .15, (.20, .20, .21), METAL, seg=14)
    # The box: ribs, rails, doors with bars.
    X, Y0, Y1, Z0, Z1 = 1.0, -1.32, 2.98, .74, 2.92; W_ = (.50, .50, .48)
    k.box(-X, X, Y0, Y1, Z0, Z1, W_, r=.025)
    for z in (Z0 + .04, Z1 - .04):
        for s in (-1, 1): k.box(s * X - .018, s * X + .018, Y0, Y1, z - .05, z + .05, (.36, .37, .39), METAL)
    for s in (-1, 1):
        for i in range(9): y = lerp(Y0 + .06, Y1 - .06, i / 8); k.box(s * X - .010, s * X + .010, y - .018, y + .018, Z0, Z1, (.42, .43, .44), METAL)
        k.text('黒羽配送', .62, (.055, .08, .16), m=Matrix.Translation((s * (X + .010), .83, 1.92)) @ Matrix.Rotation(s * pi / 2, 4, 'Z'), deep=.004); k.box(s * X - .006, s * X + .006, Y0 + .05, Y1 - .05, 1.28, 1.42, (.30, .055, .05))
        k.box(s * .5 - .47, s * .5 + .47, Y1 - .005, Y1 + .022, Z0 + .07, Z1 - .07, (.46, .46, .45), r=.008)
        for x in (.16, .72): k.tube([(s * x, Y1 + .045, Z0 + .02), (s * x, Y1 + .045, Z1 - .04)], .015, CHROME, METAL, seg=6); k.box(s * x - .03, s * x + .10, Y1 + .03, Y1 + .06, 1.40, 1.44, CHROME, METAL)
        k.box(s * .78 - .12, s * .78 + .12, Y1 - .04, Y1 + .02, .53, .66, REDL, TAIL, r=.01); k.box(s * .56 - .07, s * .56 + .07, Y1 - .04, Y1 + .02, .53, .66, ORANGE, AMBER, r=.01)
        for z in (.44, .58): k.tube([(s * .92, -1.0, z), (s * .92, 1.2, z)], .018, (.3, .3, .32), METAL, seg=6)
        for y in (-.9, .1, 1.1): k.tube([(s * .92, y, .44), (s * .92, y, .76)], .018, (.3, .3, .32), METAL, seg=6)
    k.box(-.92, .92, Y1 - .10, Y1 - .02, .36, .46, (.36, .06, .05)); k.shell([k.parts[-1]]); 
    return k


def bus(name='bus'):
    k = Model(name); L, W = 9.4, 1.16
    top = curve([(-4.7, 2.40), (-4.66, 2.80), (-4.5, 2.92), (-4, 2.96), (4.2, 2.96), (4.58, 2.92), (4.7, 2.70)]); half = curve([(-4.7, 1.00), (-4.64, 1.09), (-4.4, W), (4.5, W), (4.7, 1.08)])
    b = shell(k, L, half, top, curve([(-4.7, .38), (-4.5, .30), (4.5, .32), (4.7, .42)]), 1.05, .045, r=.14, crown=.03, n=60)
    arches(k, b, (-2.35, 2.35), .47, W); k.shell([b]); base(k, L, W, .35)
    for y in (-2.35, 2.35):
        for s in (-1, 1): wheel(k, s * 1.03, y, .47, .26)
    k.lay('f', rounded([(-1.02, 1.10), (1.02, 1.10), (.99, 2.36), (-.99, 2.36)], .10), INK, up=.004); k.lay('f', rounded([(-.98, 1.14), (.98, 1.14), (.955, 2.32), (-.955, 2.32)], .09), GLASSY, GLASS, up=.009)
    k.lay('f', rounded([(-.92, 2.46), (.92, 2.46), (.90, 2.80), (-.90, 2.80)], .05), INK, up=.006); y = k.hit('f', 0, 2.62)[0].y
    k.text('13 黄泉駅前', .26, (1.0, .52, .12), GLOW, Matrix.Translation((0, y - .03, 2.63))); k.lay('b', rounded([(-.80, 1.62), (.80, 1.62), (.78, 2.36), (-.78, 2.36)], .08), GLASSY, GLASS, up=.008)
    CREAM, STRIPE = (.52, .47, .36), (.33, .055, .05)
    def side(v, s):
        k.line(v, [(-4.55, .82), (4.6, .82)], .16, STRIPE, up=.004); k.line(v, [(-4.55, .68), (4.6, .68)], .035, STRIPE, up=.004); k.line(v, [(-4.45, 1.84), (4.45, 1.84)], 1.04, INK, up=.003)
        for y in [-3.95 + i * 1.18 for i in range(8)]:
            door = s < 0 and round(y, 2) in (-3.95, .77)
            if door: panes(k, v, [(y - .50, .52), (y + .50, .52), (y + .50, 2.40), (y - .50, 2.40)]); k.line(v, [(y, .42), (y, 2.44)], .05, INK, up=.012); k.line(v, [(y - .55, .42), (y - .55, 2.46), (y + .55, 2.46), (y + .55, .42)], .025, CHROME, METAL, up=.010)
            else: panes(k, v, [(y - .53, 1.38), (y + .53, 1.38), (y + .53, 2.30), (y - .53, 2.30)]); k.line(v, [(y - .53, 2.02), (y + .53, 2.02)], .025, (.3, .31, .33), METAL, up=.012)
        k.line(v, [(-4.4, 1.16), (4.5, 1.16)], .02, CHROME, METAL, up=.008); k.line(v, [(3.35, .45), (3.35, 1.08), (4.35, 1.08), (4.35, .45)], .012, closed=True)
        for i in range(5): k.line(v, [(3.5, .56 + i * .09), (4.2, .56 + i * .09)], .03, INK)
        k.text('黄泉交通', .30, STRIPE, m=Matrix.Translation((s * 1.172, 2.35 + .95, .0)) @ Matrix.Rotation(s * pi / 2, 4, 'Z') @ Matrix.Translation((0, 0, 2.62)), deep=.03)
    both(side)
    lights(k, [([(.55, .62), (1.02, .62), (1.02, .86), (.55, .86)], DARK, PLAIN), ([(.58, .645), (.73, .645), (.73, .835), (.58, .835)], LAMP, HEAD), ([(.76, .645), (.88, .645), (.88, .835), (.76, .835)], LAMP, HEAD), ([(.91, .645), (.995, .645), (.995, .835), (.91, .835)], ORANGE, AMBER)],
           [([(.84, .80), (1.04, .80), (1.04, 1.50), (.84, 1.50)], DARK, PLAIN), ([(.86, 1.16), (1.02, 1.16), (1.02, 1.48), (.86, 1.48)], REDL, TAIL), ([(.86, .98), (1.02, .98), (1.02, 1.14), (.86, 1.14)], ORANGE, AMBER)])
    k.box(-1.08, 1.08, -4.76, -4.62, .34, .56, (.18, .18, .19), r=.03); k.shell([k.parts[-1], b]); plate(k, 'f', .45); plate(k, 'b', .60)
    k.line('b', [(-.70, .78), (.70, .78), (.70, 1.46), (-.70, 1.46)], .014, closed=True)
    for i in range(5): k.line('b', [(-.6, .88 + i * .08), (.6, .88 + i * .08)], .03, INK)
    k.shell([b]); mirror(k, -4.62, 2.05, 1.12, 1.4, True); wipers(k, 0, 1.15, .9, long=.8); k.box(-.55, .55, -1.2, .5, 2.97, 3.12, (.42, .42, .40), r=.04); k.box(-.4, .4, 1.6, 2.4, 2.97, 3.05, (.36, .36, .35), r=.03)
    return k


def wreck(ob, name, seed, end=-1, much=.5):
    """The same car after something got hold of it: one end crushed, the roof pressed in, the glass gone."""
    from mathutils import noise
    me = ob.data.copy(); o = bpy.data.objects.new(name, me); me.name = name; bpy.context.collection.objects.link(o)
    L = max(v.co.y for v in me.vertices); H = max(v.co.z for v in me.vertices); C, K = me.attributes['Color'].data, me.attributes['_KIND'].data
    N = [v.normal.copy() for v in me.vertices]
    for i, v in enumerate(me.vertices):
        if round(K[i].value) == GLASS: v.co += N[i] * .022
        p = v.co.copy(); u = max(0, (p.y * end / L - .30) / .70)
        q = noise.noise_vector(p * 2.1 + V((seed, 0, 0))); f = noise.noise_vector(p * 5.5 + V((0, seed, 0)))
        v.co.y -= end * u * u * much * (1 + .7 * q.x); v.co += q * (.05 + .17 * u) * min(1, p.z / .5) + f * (.012 + .05 * u) * min(1, p.z / .5)
        roof = max(0, (p.z / H - .62) / .38) * max(0, 1 - abs(p.y - .1) / (L * .62)); v.co.z -= roof * (.16 + .13 * q.y + .10 * max(0, min(1, .5 + p.x * 1.5))); v.co.x += .05 * roof
        v.co.z = max(.005, v.co.z - .05 - .03 * max(0, min(1, .5 + p.x)))
        k = round(K[i].value)
        if k == GLASS: C[i].color = (.006, .006, .009, 1); K[i].value = PLAIN
        elif k in (HEAD, TAIL, AMBER, GLOW): C[i].color = (.05, .04, .04, 1); K[i].value = PLAIN
    # What is left of the windscreen lies about.
    rnd = random.Random(seed); vs, fs = [], []
    for _ in range(46):
        a, r = rnd.uniform(0, 2 * pi), rnd.uniform(.4, 1.2); c = V((r * cos(a) * 1.1, end * L * .62 + r * sin(a) * .9, .006)); n = len(vs)
        vs += [c + V((rnd.uniform(-.05, .05), rnd.uniform(-.05, .05), rnd.uniform(0, .02))) for _ in range(3)]; fs.append((n, n + 1, n + 2))
    k = Model(name); k.parts.append(o); k.mesh(vs, fs, (.10, .14, .17), GLASS, 0); return k.done()


CARS = [sedan, lambda: sedan('taxi', True), kei, van, keitruck, truck, bus]
