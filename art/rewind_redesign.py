"""Rewind as seen in the game: model, skeleton and still pictures. animate_rewind.py animates and exports it.
Run: blender --background --python art/rewind_redesign.py -- [front side back face pose posefront] [quick]"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import Kit, V, lin, ink, OUTLINE
import kit, faces, rig_rewind as R
from build_fighters import setup, shoot, HERE
from mathutils.bvhtree import BVHTree
sin, cos, pi = math.sin, math.cos, math.pi
OUT = os.path.join(HERE, 'renders', 'redesign')

J = dict(shoulder=(.168, .005, 1.425), elbow=(.366, .015, 1.235), wrist=(.553, -.005, 1.055),
         hip=(.092, .01, .96), knee=(.118, -.010, .53), ankle=(.135, .02, .095))
CHIN, HH = 1.548, .262


def lerp(a, b, t): return a + (b - a) * t
def flip(p): return V((-p[0], p[1], p[2]))


def curve(xs, ys, t):
    """Smooth curve through the listed values."""
    i = max(0, min(len(xs) - 2, next((k for k in range(len(xs) - 1) if t <= xs[k + 1]), len(xs) - 2)))
    u = min(1, max(0, (t - xs[i]) / (xs[i + 1] - xs[i])))
    m = lambda k: (ys[min(k + 1, len(ys) - 1)] - ys[max(k - 1, 0)]) / (xs[min(k + 1, len(xs) - 1)] - xs[max(k - 1, 0)])
    h = xs[i + 1] - xs[i]
    return (2*u**3 - 3*u*u + 1) * ys[i] + (u**3 - 2*u*u + u) * h * m(i) + (-2*u**3 + 3*u*u) * ys[i + 1] + (u**3 - u*u) * h * m(i + 1)


_m = {}
def tone(base, shade, light=None, cut=.34, hi=.93):
    """Hard-edged cel paint: shadow, main colour and an optional lit band."""
    key = (base, shade, light)
    if key in _m: return _m[key]
    m = kit.toon(base, shade).copy(); m.name = f'paint {base}'
    if light: m['light'] = list(lin(light)[:3])
    r = next(n for n in m.node_tree.nodes if n.type == 'VALTORGB').color_ramp
    r.elements[1].position = cut
    if light:
        e = r.elements.new(hi); e.color = lin(light)
    _m[key] = m
    return m


def flat(c): return kit.toon(c, flat=True)


class Kit2(Kit):
    def surface(self, ob):
        o = ob.modifiers.get('outline')
        if o: o.show_viewport = False
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        t = BVHTree.FromObject(ob, dg)
        if o: o.show_viewport = True
        return t

    def crease(self, ob, tree, pts, w, mat, off=.0022, n=10):
        """A tapered, drawn fold line lying on a surface."""
        pts = [V(p) for p in pts]
        P = []
        for i in range(n + 1):
            f = i / n * (len(pts) - 1); j = min(int(f), len(pts) - 2); u = f - j
            a, b, c, d = pts[max(0, j - 1)], pts[j], pts[j + 1], pts[min(len(pts) - 1, j + 2)]
            P.append(.5 * (2*b + (c - a)*u + (2*a - 5*b + 4*c - d)*u*u + (3*b - a - 3*c + d)*u**3))
        vs = []
        for i, p in enumerate(P):
            q, nn, _, _ = tree.find_nearest(p)
            t = (P[min(i + 1, n)] - P[max(i - 1, 0)]).normalized()
            s = nn.cross(t).normalized(); t_ = i / n
            h = w * max(.05, (sin(pi * min(1, t_ * 1.15 + .02)) ** .8 if t_ < .85 else (1 - t_) * 2.4)) / 2
            for k in (-1, 0, 1):
                z = tree.find_nearest(q + s * h * k)
                vs.append(z[0] + z[1] * off)
        fs = [(i*3 + k, i*3 + k + 1, i*3 + k + 4, i*3 + k + 3) for i in range(n) for k in (0, 1)]
        return self.mesh(ob.name.split('.')[0], vs, fs, mat, sub=0, outline=0)

    def limb_creases(self, ob, a, b, r, marks, mat, ref=(0, -1, 0)):
        """marks: (t0, angle0, t1, angle1, width). Angle 0 faces the front."""
        a, b = V(a), V(b); d = (b - a).normalized()
        f = V(ref); f = (f - d * f.dot(d)).normalized(); s = d.cross(f)
        tree = self.surface(ob)
        P = lambda t, g: a.lerp(b, t) + (f * cos(g) + s * sin(g)) * r
        for t0, g0, t1, g1, w in marks:
            self.crease(ob, tree, [P(lerp(t0, t1, u), lerp(g0, g1, u)) for u in (0, .33, .66, 1)], w, mat)

    # ------------------------------------------------------------- head
    def skull(self, skin):
        T = [0, .035, .10, .19, .29, .41, .54, .70, .84, .94, 1]
        W = [.035, .105, .180, .255, .322, .368, .388, .386, .325, .215, .02]
        F = [-.315, -.372, -.392, -.385, -.383, -.372, -.396, -.385, -.300, -.165, .03]
        B = [-.20, -.10, .03, .13, .25, .37, .455, .485, .425, .31, .07]
        nu, nv = 56, 44
        H, z0 = HH, CHIN
        self.hz, self.H, self.hy = z0, H, 0
        def fn(u, v):
            t = v ** 1.0; w, f, b = (curve(T, k, t) for k in (W, F, B))
            a = 2 * pi * u; c = lerp(f, b, .52)
            x = w * sin(a)
            fr = cos(a)
            y = c - (c - f) * fr ** .92 if fr > 0 else c + (b - c) * -fr
            if fr > 0:
                g = lambda x0, sx, t0, st: math.exp(-((x - x0) / sx) ** 2 - ((t - t0) / st) ** 2)
                y -= .074 * g(0, .036, .312, .036) + .036 * g(0, .030, .375, .060)       # nose
                y -= .016 * g(0, .080, .185, .030)                                       # lips
                y += .020 * (g(.17, .10, .44, .06) + g(-.17, .10, .44, .06))             # eye sockets
            return V((x * H, y * H, z0 + t * H))
        ob = self.cloth('head', fn, nu, nv, skin, closed=True, solid=0, outline=.0035, sub=1)
        # Soft, simple face light: normals borrowed from an egg, so shadows stay clean like a drawing.
        me = ob.data
        c = V((0, .02, z0 + .50 * H))
        ob['egg'] = 1
        self.bvh = self.surface(ob)
        for s in (-1, 1):
            e = self.tube('ear', [(s * .088, .030, z0 + .31 * H), (s * .100, .034, z0 + .40 * H), (s * .106, .040, z0 + .50 * H), (s * .096, .038, z0 + .54 * H)],
                          [(.006, .008), (.011, .017), (.011, .020), (.005, .010)], skin, ref=(1, 0, 0) , seg=12, steps=3, outline=.0035)
        return ob

    # ------------------------------------------------------------- hair
    def clump(self, pts, w, th, mats, nrm, shine=None, tip=.72, bend=0):
        """Blade of hair: wide, ridged down the middle, needle-sharp tip, with a drawn zigzag shine."""
        pts = [V(p) for p in pts]; n = 22
        def at(t):
            f = min(.99999, max(0, t)) * (len(pts) - 1); j = int(f); u = f - j
            a, b, c, d = pts[max(0, j - 1)], pts[j], pts[j + 1], pts[min(len(pts) - 1, j + 2)]
            return .5 * (2*b + (c - a)*u + (2*a - 5*b + 4*c - d)*u*u + (3*b - a - 3*c + d)*u**3)
        sec = [(-1, -.10), (-.62, .55), (0, 1.0), (.62, .55), (1, -.10), (.5, -.55), (-.5, -.55)]; m = len(sec)
        slant = [.0, -.045, -.10, -.03, .02, 0, 0]
        F, side = [], None
        for i in range(61):
            t = i / 60; p = at(t); g = (at(t + .02) - at(t - .02)).normalized()
            s = g.cross(nrm(p)); s = s.normalized() if s.length > .1 or side is None else side
            if side and s.dot(side) < 0: s = -s
            side = s; q = s.cross(g).normalized()
            if q.dot(nrm(p)) < 0: q = -q
            F.append((p, s, q))
        vs = []
        for i in range(n):
            for j, (x, y) in enumerate(sec):
                t = i / n; t = min(1, max(0, t + slant[j] * min(1, 4 * t * (1 - t))))
                e = t * 60; a = min(59, int(e)); e -= a
                p, s, q = (F[a][c].lerp(F[a + 1][c], e) for c in range(3))
                k = (.55 + .45 * min(1, t / .30)) * (1 if t < .38 else (max(0, 1 - ((t - .38) / .62) ** 1.35)))
                vs.append(p + s * x * w * k + q * y * th * k)
        vs.append(at(1)); end = len(vs) - 1
        fs, idx = [], []
        for i in range(n):
            for j in range(m):
                fs.append((i*m + j, i*m + (j + 1) % m, end) if i == n - 1 else (i*m + j, i*m + (j + 1) % m, (i + 1)*m + (j + 1) % m, (i + 1)*m + j))
                t = (i + .5) / n
                idx.append(1 if t > tip else 2 if shine and j < 4 and shine[0] < t < shine[1] else 0)
        ob = self.mesh('hair', vs, fs, mats, idx, sub=1, outline=.0040)
        ink_w = ob.vertex_groups.new(name='ink')
        for v in ob.data.vertices: ink_w.add([v.index], 1 if v.index // m < n * .6 else max(.12, (1 - v.index // m / n) / .4), 'REPLACE')
        ob.modifiers['outline'].vertex_group = 'ink'
        for e in ob.data.edges:                                                       # keep the ridge crisp, so its shadow is a clean line
            a, b = e.vertices
            if a % m == b % m and a % m in (0, 2, 4): e.use_edge_sharp = True
        cr = ob.data.attributes.new('crease_edge', 'FLOAT', 'EDGE')
        for e in ob.data.edges:
            a, b = e.vertices
            if a % m == b % m and a % m in (0, 2, 4): cr.data[e.index].value = .8
        return ob

    def hairdo(self):
        root, tips, shine = tone('#46203f', '#29132f'), tone('#1fa396', '#0d5561'), flat('#7a4069')
        M = [root, tips, shine]
        H = self.H; C = V((0, .012, self.hz + .60 * H)); E = V((.108, .128, .112))
        def on(az, el, r=1.0):
            """Point around the skull. az 0 = front, positive = character's left; el in degrees."""
            a, e = math.radians(az), math.radians(el)
            return C + V((sin(a) * cos(e) * E.x, -cos(a) * cos(e) * E.y, sin(e) * E.z)) * r
        nrm = lambda p: V(((p.x - C.x) / E.x, (p.y - C.y) / E.y, (p.z - C.z) / E.z)).normalized()
        def cap(u, v):
            a = 2 * pi * u; front = (1 + cos(a)) / 2
            low = lerp(-38, 33, front ** 1.5) if abs(sin(a)) < .999 else 0
            return on(math.degrees(a), lerp(low, 90, v), 1.02)
        self.cloth('hair cap', cap, 36, 12, root, closed=True, solid=.004, outline=.003)
        def lock(p0, p1, p2, p3, w, th=.017, sh=(.20, .42), tip=.72):
            self.clump([on(*p) for p in (p0, p1, p2, p3)], w, th, M, nrm, sh, tip)
        # Nape and lower back: long, flicking out
        for az, w, L in ((124, .034, 1.40), (150, .038, 1.58), (180, .040, 1.70), (-151, .038, 1.56), (-125, .034, 1.42)):
            lock((az, 30, 1.03), (az, -8, 1.15), (az, -40, 1.26), (az + (8 if az > 0 else -8), -58, L), w, .020, None, .80)
        # Sides: swept back from the temples
        for az, w, L, up in ((80, .034, 1.70, 2), (108, .040, 1.95, -4), (138, .044, 2.10, -10), (170, .046, 2.18, -14), (-162, .046, 2.14, -12), (-134, .044, 2.06, -8), (-106, .040, 1.92, 0), (-79, .034, 1.66, 6)):
            sg = 1 if az > 0 else -1
            lock((az - sg * 30, 50, 1.02), (az - sg * 8, 38, 1.17), (az + sg * 10, 20 + up, 1.42), (az + sg * 26, 10 + up, L), w, .022, (.30, .39), .80)
        # Upper back, filling the crown
        for az, w, L, up in ((96, .046, 2.12, 34), (130, .050, 2.30, 30), (172, .052, 2.40, 26), (-140, .050, 2.28, 30), (-100, .046, 2.08, 36)):
            lock((az * .7, 78, 1.0), (az, 66, 1.20), (az, 48, 1.58), (az * 1.04, up, L), w, .026, (.34, .43), .78)
        # Top: long blades rising off the hairline and blown back over the head
        def blade(x0, x1, x2, h, L, w):
            top = self.hz + H
            self.clump([V((x0, -.088, top - .030)), V((lerp(x0, x1, .45), -.078, top + .018 + h * .22)), V((x1, .010, top + .022 + h * .56)), V((x2, .035 + L, top + .010 + h * .95))], w, .030, M, nrm, (.30, .39), .80)
        for q in ((.070, .115, .185, .070, .110, .040), (-.066, -.105, -.165, .050, .110, .040), (.040, .072, .125, .115, .135, .044), (-.036, -.060, -.100, .085, .140, .044), (.008, .012, .020, .125, .150, .046)):
            blade(*q)
        for x1, x2, y1, z1, w in ((.050, .095, .150, .085, .046), (-.045, -.085, .155, .070, .046), (.004, .010, .175, .080, .050), (.085, .150, .130, .035, .042), (-.085, -.140, .130, .025, .042)):
            t_ = self.hz + H
            self.clump([V((x1 * .6, -.050, t_ - .004)), V((x1 * .8, -.010, t_ + .034)), V((x1, .065, t_ + .030 + z1 * .35)), V((x2, y1 + .02, t_ - .01 + z1))], w, .034, M, nrm, None, .82)
        # Fringe: parted off-centre, falling between and beside the eyes
        for p0, p1, p2, p3, w in (((14, 66, 1.05), (4, 50, 1.22), (-10, 26, 1.20), (-19, -6, 1.12), .029),
                                  ((14, 68, 1.06), (16, 50, 1.24), (12, 28, 1.21), (3, 0, 1.12), .024),
                                  ((18, 66, 1.05), (32, 48, 1.22), (38, 24, 1.20), (32, -4, 1.14), .028),
                                  ((22, 64, 1.04), (50, 46, 1.20), (62, 16, 1.19), (60, -24, 1.16), .029),
                                  ((8, 66, 1.05), (-18, 52, 1.24), (-36, 28, 1.22), (-42, -4, 1.17), .030),
                                  ((2, 64, 1.04), (-36, 48, 1.20), (-60, 18, 1.19), (-64, -28, 1.17), .029)):
            lock(p0, p1, p2, p3, w, .013, (.40, .49), .90)
        # In front of the ears
        for sg in (1, -1):
            lock((sg * 62, 34, 1.03), (sg * 74, 10, 1.12), (sg * 78, -22, 1.10), (sg * 70, -52, 1.12), .019, .011, None, .86)


# --------------------------------------------------------------------- body
def coat_r(z):
    Z = [.50, .70, .90, 1.02, 1.07, 1.15, 1.26, 1.36, 1.43, 1.475, 1.51]
    X = [.270, .225, .172, .140, .134, .142, .163, .172, .160, .118, .080]
    Y = [.235, .195, .145, .115, .108, .112, .125, .122, .102, .082, .068]
    return curve(Z, X, z), curve(Z, Y, z)


def coat_at(a, z, grow=0):
    rx, ry = coat_r(z)
    return V((sin(a) * (rx + grow), .006 - cos(a) * (ry + grow), z))


def rewind2():
    k = Kit2('Rewind2')
    skin = tone('#b87650', '#7a3f35', None)
    teal, lining = tone('#12696b', '#0c4a57'), tone('#22b3a2', '#0f6670')
    coal, black = tone('#2d3045', '#1c1e2f'), tone('#22232f', '#15161f')
    gold, brass = tone('#d49a3c', '#84491f', '#ffdf8c', hi=.97), tone('#b97a3a', '#643626', '#f0bd70')
    bone, steel = tone('#d9d0c4', '#8f8595'), tone('#4a4f63', '#262939', '#8d95ad')
    glow, fold, dfold = flat('#8ff5e2'), flat('#0a3a48'), flat('#12131e')
    S, E, W = (V(J[n]) for n in ('shoulder', 'elbow', 'wrist'))
    hip, kn, an = (V(J[n]) for n in ('hip', 'knee', 'ankle'))
    tri = lambda x: 2 * abs(2 * (x - math.floor(x + .5))) - 1

    # Trousers, gathered into the boots
    for s, m in (('L', V), ('R', flip)):
        P = [m(p) for p in ((.090, .012, .955), (.100, .008, .84), hip.lerp(kn, .55), kn, (.126, .012, .42), (.132, .018, .31), (.133, .018, .265))]
        pleat = lambda t, a: 1 + (.045 * tri(t * 9 + .10 * sin(a * 2)) * max(0, 1 - abs(t - .56) / .16) + .06 * tri(t * 15 + .12 * sin(a * 2 + 1)) * max(0, min(1, (t - .72) / .1)))
        leg = k.tube('leg', P, [(.088, .098), (.098, .108), (.095, .102), (.080, .086), (.086, .092), (.090, .094), (.058, .062)], coal, wave=pleat, steps=8)
        k.limb_creases(leg, m(hip), m(kn), .10, ((.02, .5, .30, 1.5, .008), (.05, -.4, .34, -1.5, .007), (.84, -.9, .97, .5, .008), (.93, .9, 1.05, -.3, .007), (.88, 2.3, 1.02, 3.6, .008)), dfold)
        k.limb_creases(leg, m(kn), m(an), .09, ((.10, -1.0, .30, .2, .007), (.32, .9, .50, -.4, .008), (.30, 2.4, .48, 3.6, .007)), dfold)
        x = m(an).x; sg = 1 if x > 0 else -1
        t = V((sg * .14, -1, 0)).normalized(); g = lambda f, z: V((x, .02, 0)) + t * f + V((0, 0, z))
        k.tube('shoe', [g(-.075, .060), g(-.035, .068), g(.04, .066), g(.11, .052), g(.170, .044), g(.200, .036)], [(.032, .034), (.047, .052), (.048, .050), (.051, .036), (.042, .026), (.016, .012)], black, ref=(0, 0, 1), steps=4)
        k.tube('boot shaft', [(x, .020, .05), (x, .020, .13), (x * .99, .018, .22), (x * .985, .016, .285)], [(.047, .054), (.045, .050), (.055, .060), (.061, .066)], black, steps=4)
        k.tube('sole', [g(-.088, .015), g(-.05, .015), g(.03, .013), g(.11, .013), g(.175, .015), g(.208, .018)], [(.030, .013), (.049, .014), (.049, .012), (.053, .011), (.044, .012), (.016, .010)], tone('#3a3d4e', '#1c1e2b'), ref=(0, 0, 1), steps=3)
        for z, r in ((.115, 1.0), (.175, 1.06), (.235, 1.17)):
            k.tube('strap', [(x, .019, z - .011), (x, .019, z + .011)], [(.050 * r, .056 * r)] * 2, steel, steps=1, outline=.003)
            k.tube('strap', [(x + sg * .02, .019 - .054 * r, z), (x + sg * .02, .019 - .066 * r, z)], [.011, .010], gold, ref=(0, 0, 1), steps=1, seg=4, outline=.003)
    k.tube('hips', [(0, .010, .865), (0, .010, .90), (0, .008, .96), (0, .006, 1.04)], [(.09, .07), (.172, .112), (.170, .112), (.128, .096)], coal, steps=4)
    # Fitted high-neck top
    shirt = k.tube('torso', [(0, .008, 1.00), (0, .002, 1.08), (0, -.004, 1.20), (0, -.010, 1.32), (0, .0, 1.42), (0, .006, 1.475)], [(.124, .090), (.116, .086), (.130, .098), (.146, .110), (.135, .088), (.062, .056)], black, steps=6)
    tr = k.surface(shirt)
    for s in (-1, 1):
        k.crease(shirt, tr, [(s * .004, -.12, 1.300), (s * .045, -.12, 1.284), (s * .085, -.11, 1.300)], .006, dfold)
        for z in (1.21, 1.155): k.crease(shirt, tr, [(s * .010, -.12, z), (s * .040, -.12, z + .006)], .005, dfold)
        k.crease(shirt, tr, [(s * .062, -.1, 1.25), (s * .050, -.1, 1.17), (s * .030, -.1, 1.08)], .005, dfold)
    k.tube('neck', [(0, .014, 1.44), (0, .006, 1.52), (0, .006, 1.60)], [(.052, .054), (.046, .048), (.046, .050)], skin, tip_mat=flat('#7a3f35'), tip_from=.42)
    k.tube('neck band', [(0, .012, 1.452), (0, .006, 1.505), (0, .004, 1.522)], [(.066, .064), (.054, .056), (.053, .055)], black, steps=3, outline=.004)
    # Belts and the pocket watch
    k.tube('belt', [(0, .004, 1.012), (0, .004, 1.046)], [(.137, .110)] * 2, steel, steps=1)
    k.tube('belt', [(-.012, .004, .965), (.004, .004, .998)], [(.172, .122)] * 2, black, ref=(0, -1, 0), steps=1)
    k.tube('buckle', [(0, -.104, 1.029), (0, -.124, 1.029)], [.027, .025], gold, ref=(0, 0, 1), steps=1, seg=6)
    wc = V((.082, -.128, .872))
    for i in range(9):
        t = i / 8; a, b = V((.150, -.052, .985)), wc + V((0, .004, .038))
        p = a.lerp(b, t) + V((.012 * sin(pi * t), -.03 * sin(pi * t), -.020 * sin(pi * t)))
        k.ball('chain', p, .0062, gold, outline=.0025)
    k.tube('watch', [wc + V((0, .008, 0)), wc + V((0, -.010, 0))], [.030, .030], gold, ref=(0, 0, 1), steps=1, seg=24)
    k.tube('watch', [wc + V((0, -.010, 0)), wc + V((0, -.013, 0))], [.023, .023], bone, ref=(0, 0, 1), steps=1, seg=24, outline=0)
    for a, L in ((1.1, .017), (2.7, .012)): k.tube('watch', [wc + V((0, -.0145, 0)), wc + V((cos(a) * L, -.0145, sin(a) * L))], [.0024, .0018], ink(), steps=1, seg=6, outline=0)

    # ---- the coat: fitted chest, long split tails
    OPEN = .50
    def ang(u, z): return lerp(OPEN + .10 * max(0, 1.30 - z) / .3, 2 * pi - OPEN - .10 * max(0, 1.30 - z) / .3, u)
    def yoke(u):  # lower edge of the dark shoulder panel: a chevron on the back
        a = ang(u, 1.4); return .30 + .16 * max(0, 1 - abs(a - pi) / .85) + .05 * max(0, 1 - min(abs(a - .5), abs(a - 2 * pi + .5)) / .4)
    def upper(u, v):
        v = yoke(u) * v / .4 if v < .4 else lerp(yoke(u), 1, (v - .4) / .6)
        z = lerp(1.495, 1.035, v); a = ang(u, z)
        g = .010 + .006 * tri(a * 2.1 + z * 13) * max(0, min(1, (1.24 - z) / .12))
        return coat_at(a, z, g)
    trim = lambda u: u < .014 or u > .986
    jacket = k.cloth('jacket', upper, 92, 30, [teal, coal, gold], pick=lambda u, v: 2 if trim(u) or .4 < v < .421 else 1 if v < .4 else 0, solid=.012)
    tr = k.surface(jacket)
    for a0, z0, a1, z1, w in ((pi - .5, 1.14, pi - 1.15, 1.23, .010), (pi + .5, 1.14, pi + 1.15, 1.23, .010), (pi - .25, 1.09, pi - .8, 1.13, .008), (pi + .3, 1.09, pi + .85, 1.12, .008),
                              (1.0, 1.10, 1.6, 1.19, .009), (-1.0, 1.10, -1.6, 1.19, .009), (.8, 1.24, 1.35, 1.29, .008), (-.8, 1.24, -1.35, 1.29, .008)):
        k.crease(jacket, tr, [coat_at(lerp(a0, a1, t), lerp(z0, z1, t) + .010 * sin(pi * t), .02) for t in (0, .5, 1)], w, fold)
    CUTS = ((0, .02), (.10, .09), (.13, .0), (.30, .13), (.335, .01), (.47, .07), (.50, .0), (.70, .15), (.73, .0), (.86, .06), (.90, .0), (1, -.03))
    def tear(u):
        for (a, x), (b, y) in zip(CUTS, CUTS[1:]):
            if u <= b: return lerp(x, y, (u - a) / (b - a))
        return 0
    soak = lambda u: .66 + .10 * abs(tri(u * 4.5 + .2)) + .06 * abs(tri(u * 9 + .6))
    for s in (1, -1):
        def tail(u, v, inner=0, s=s):
            a = lerp(.95, pi - .035 - .10 * v, u)                                # front edge to centre back
            long_ = lerp(.74, .40, u ** .7) + tear(u)      # long at the back, torn into points
            v = lerp(0, soak(u), v / .7) if v < .7 else lerp(soak(u), 1, (v - .7) / .3)
            z = lerp(1.045, long_, v); d = max(0, 1.03 - z)
            rx, ry = coat_r(max(.5, z))
            f = .028 * d / .5 * sin(a * 9 + 1.2) + .014 * d / .5 * sin(a * 17)
            g = .012 + .052 * min(1, d / .16) + f - inner
            sweep = .16 * d ** 1.5
            return V((s * sin(a) * (rx + g + .05 * d), .006 - cos(a) * (ry + g) + sweep, z))
        k.cloth('tail', tail, 110, 30, [teal, coal, gold], pick=lambda u, v: 2 if (u < .018 or u > .985) and v < .7 else 1 if v > .7 else 0, solid=.007)
        k.cloth('tail', lambda u, v: tail(u * .98 + .01, v * .985, .0075), 90, 24, lining, solid=.002, outline=0)
    # Tall broken collar
    def collar(u, v):
        a = lerp(.62, 2 * pi - .62, u); b = (1 - cos(a)) / 2
        z = 1.468 + (.052 + .072 * b ** .7) * v
        return V((sin(a) * (.082 + .034 * v), .010 - cos(a) * (.070 + .036 * v), z - .010 * (1 - b)))
    k.cloth('hood', collar, 48, 8, [coal, gold], pick=lambda u, v: 1 if v > .91 or u < .02 or u > .98 else 0, solid=.010)
    k.cloth('hood', lambda u, v: (lambda p: V((p.x * .93, .01 + (p.y - .01) * .92, p.z)))(collar(u * .96 + .02, v * .95)), 40, 6, lining, solid=.002, outline=0)
    # Cracked clock on the back
    def back(x, z, off):
        rx, ry = coat_r(z); return V((x, .006 + (ry + .016) * math.sqrt(max(0, 1 - (x / (rx + .016)) ** 2)) + off, z))
    bc = 1.205
    for a0, a1 in ((.10, .36), (.40, .74), (.79, 1.04)):
        k.cloth('back emblem', lambda u, v: back(cos(2*pi*lerp(a0, a1, u)) * lerp(.066, .080, v), bc + sin(2*pi*lerp(a0, a1, u)) * lerp(.066, .080, v), .004), 26, 1, gold, solid=.003, outline=0, sub=0)
    for i in range(12):
        a = i * pi / 6; r0 = .047 if i % 3 == 0 else .054
        k.cloth('back emblem', lambda u, v: back(cos(a) * lerp(r0, .062, v) - sin(a) * (u - .5) * .007, bc + sin(a) * lerp(r0, .062, v) + cos(a) * (u - .5) * .007, .004), 1, 2, gold, solid=.003, outline=0, sub=0)
    for a, L, w in ((pi / 2 + .35, .050, .008), (-.55, .036, .010)):
        k.cloth('back emblem', lambda u, v: back(cos(a) * L * v - sin(a) * (u - .5) * w * (1.1 - v), bc + sin(a) * L * v + cos(a) * (u - .5) * w * (1.1 - v), .005), 1, 5, glow, solid=.003, outline=0, sub=0)

    # ---- arms
    for s, m in (('L', V), ('R', flip)):
        a, e, w = m(S), m(E), m(W); d = (w - e).normalized()
        wave = lambda t, g: 1 + .055 * tri(t * 11 + .16 * sin(g + 1)) * min(1, max(0, (t - .42) / .2)) + .02 * tri(t * 5 + .2 * sin(g))
        sl = k.tube('sleeve', [m((.105, .006, 1.400)), a.lerp(e, .12), a.lerp(e, .55), a.lerp(e, .92), e + d * .035], [(.052, .066), (.070, .080), (.064, .068), (.074, .078), (.058, .062)], coal, wave=wave, steps=9, tip_mat=teal, tip_from=.36)
        k.limb_creases(sl, a, e, .08, ((.62, -.8, .76, .5, .009), (.78, .8, .92, -.5, .009), (.60, 2.3, .78, 3.7, .009)), fold)
        k.tube('cuff', [e + d * .018, e + d * .052], [(.062, .066), (.060, .064)], coal, steps=1)
        k.tube('cuff', [e + d * .050, e + d * .058], [(.0615, .0655)] * 2, gold, steps=1, outline=.003)
        # squared shoulder panel
        ax = m((1, 0, 0))
        k.tube('shoulder pad', [a + m((-.045, .0, .058)), a + m((.012, .0, .050)), a + m((.052, .0, .012)), a + m((.080, .0, -.040))], [(.048, .010), (.066, .013), (.070, .013), (.050, .008)], coal, ref=m((.5, 0, 1)), steps=5, seg=14)
        k.tube('shoulder pad', [a + m((.058, .0, .004)), a + m((.086, .0, -.044))], [(.071, .0145), (.051, .0095)], gold, ref=m((.5, 0, 1)), steps=1, seg=14, outline=0) if 0 else None
    d = (W - E).normalized(); palm = V((-.69, 0, -.72))
    # Left forearm: lean, wrapped in bandage
    k.tube('forearm', [E, E.lerp(W, .30), E.lerp(W, .70), W], [(.046, .046), (.047, .049), (.037, .040), (.028, .032)], skin, steps=4)
    for i in range(7):
        t = .34 + i * .10; r = lerp(.0475, .0305, (t - .3) / .7)
        c = E.lerp(W, t); tilt = V((.10, .0, .10)) * (1 if i % 2 else -1) * .04
        k.tube('forearm', [c - d * .013 + tilt, c + d * .013 - tilt], [(r + .0065, r + .0085)] * 2, bone, steps=1, outline=.003)
    k.hand(W, d, palm, skin, curl=.30, s=1.08, side=-1)
    c = W + d * .045
    k.tube('palm', [c - d * .022, c + d * .024], [(.042, .024), (.043, .022)], bone, ref=palm, steps=2, seg=14, outline=.003)
    # Right forearm: clockwork gauntlet of layered plates
    e, w = flip(E), flip(W); d = (w - e).normalized(); palm = flip(palm)
    k.tube('gauntlet', [e + d * .025, e.lerp(w, .30), e.lerp(w, .75), w + d * .012], [.056, .068, .060, .050], steel, ref=(0, 0, 1), seg=20, steps=4)
    for t0, t1, r0, r1 in ((.16, .44, .078, .072), (.42, .70, .074, .066), (.68, .95, .068, .058)):
        k.tube('gauntlet', [e.lerp(w, t0), e.lerp(w, t0 + .03), e.lerp(w, t1 - .03), e.lerp(w, t1)], [r0 * .94, r0, r1, r1 * .92], brass, ref=(0, 0, 1), seg=20, steps=2)
        k.tube('gauntlet', [e.lerp(w, t0 - .012), e.lerp(w, t0 + .022)], [r0 * 1.05] * 2, black, ref=(0, 0, 1), seg=20, steps=1, outline=.003)
    n = V((-.55, -.80, .45)); n = (n - d * n.dot(d)).normalized(); c = e.lerp(w, .42) + n * .066
    k.tube('gauntlet', [c - n * .01, c + n * .018], [.046, .043], gold, ref=d, steps=1, seg=28)
    k.tube('gauntlet', [c + n * .018, c + n * .021], [.034, .034], black, ref=d, steps=1, seg=28, outline=0)
    sx = d.cross(n)
    for i in range(12):
        a = i * pi / 6; q = d * cos(a) + sx * sin(a); k.tube('gauntlet', [c + n * .022 + q * .025, c + n * .022 + q * .031], [.0022] * 2, glow, steps=1, seg=6, outline=0)
    for a, L in ((.5, .022), (2.6, .015)): q = d * cos(a) + sx * sin(a); k.tube('dial hand', [c + n * .0225, c + n * .0225 + q * L], [.0030, .0020], glow, steps=1, seg=6, outline=0)
    k.hand(w, d, palm, steel, curl=.30, s=1.26, side=1)
    for i in range(4):
        x = d.cross(palm).normalized(); o = w + d * .092 + x * (.0265 - .0177 * i) * 1.26 - palm * .014
        k.ball('palm', o, (.0125, .0125, .0125), brass, outline=.003)

    # ---- the broken dial behind
    HC, HR = V((0, .26, 1.36)), .52
    q = lambda a, r=HR: HC + V((cos(a) * r, 0, sin(a) * r))
    for a0, a1 in ((.20, 1.05), (1.35, 2.5), (2.75, 3.9), (4.15, 4.6), (5.0, 6.05)):
        n_ = 18
        k.tube('halo', [q(lerp(a0, a1, i / n_)) for i in range(n_ + 1)], [.0015] + [.0050] * (n_ - 1) + [.0015], glow, steps=1, seg=8, outline=.0025)
    for i in range(12):
        a = i * pi / 6; k.tube('halo', [q(a, HR - (.075 if i % 3 == 0 else .045)), q(a, HR - .020)], [.0020, .0048], glow, steps=1, seg=6, outline=.0025)
    # ---- head
    k.skull(skin); faces.build(k); faces.show(k, 0); k.hairdo()
    return k


# ---------------------------------------------------------------- skeleton
def skeleton():
    R.RW = J
    B = R.skeleton()
    B.update(Root=(V((0, 0, 0)), V((0, .15, 0)), None),
             Hips=(V((0, .005, .96)), V((0, .004, 1.06)), 'Root'), Spine=(V((0, .004, 1.06)), V((0, 0, 1.22)), 'Hips'), Chest=(V((0, 0, 1.22)), V((0, .008, 1.465)), 'Spine'),
             Neck=(V((0, .008, 1.465)), V((0, .006, 1.55)), 'Chest'), Head=(V((0, .006, 1.55)), V((0, .006, 1.81)), 'Neck'), Hair=(V((0, .03, 1.74)), V((0, .10, 1.95)), 'Head'),
             Halo=(V((0, .30, 1.40)), V((0, .45, 1.40)), 'Chest'), Watch=(V((.120, -.08, .97)), V((.082, -.125, .85)), 'Hips'))
    for s, m in (('L', V), ('R', flip)):
        B[f'Shoulder_{s}'] = (m((.045, .008, 1.445)), m(J['shoulder']), 'Chest')
        B[f'Tail_{s}'] = (m((.09, .09, 1.02)), m((.13, .17, .76)), 'Hips'); B[f'TailEnd_{s}'] = (m((.13, .17, .76)), m((.17, .24, .48)), f'Tail_{s}')
    e, w = flip(J['elbow']), flip(J['wrist']); d = (w - e).normalized(); n = V((-.55, -.80, .45)); n = (n - d * n.dot(d)).normalized(); c = e.lerp(w, .42) + n * .066
    B['Dial'] = (c, c + n * .06, 'Forearm_R')
    B['Hair'] = (V((0, -.02, 1.80)), V((0, .13, 1.90)), 'Head'); B['HairBack'] = (V((0, .10, 1.74)), V((0, .23, 1.71)), 'Head')
    del B['BeltEnd']
    return B


def bind(ob, rig, B):
    base = ob.name.split('.')[0]
    n = len(ob.data.vertices); s = 'L' if sum(v.co.x for v in ob.data.vertices) > 0 else 'R'
    A = lambda *q: [f'{x}_{s}' for x in q]
    sm, along = R.smooth, R.along
    one = lambda b: lambda p: {b: 1}
    if base == 'leg': f = lambda p: along(p, ['Hips'] + A('Thigh', 'Shin'), {**B, 'Hips': (V((0, 0, 1.16)), V((0, 0, .98)), None)}, [.07, .07])
    elif base in ('shoe', 'sole'): f = lambda p: (lambda k: {f'Foot_{s}': 1 - k, f'Toe_{s}': k})(sm((-.055 - p.y) / .08))
    elif base in ('boot shaft', 'strap'): f = lambda p: (lambda k: {f'Foot_{s}': 1 - k, f'Shin_{s}': k})(sm((p.z - .07) / .08))
    elif base == 'hips':
        def f(p):
            k = .7 * sm((.985 - p.z) / .10) * sm(abs(p.x) / .09); return {'Hips': 1 - k, f"Thigh_{'L' if p.x > 0 else 'R'}": k}
    elif base in ('belt', 'buckle'): f = one('Hips')
    elif base in ('chain', 'watch'): f = lambda p: (lambda k: {'Hips': 1 - k, 'Watch': k})(sm((.985 - p.z) / .06))
    elif base in ('torso', 'jacket', 'back emblem'): f = lambda p: along(V((0, .004, p.z)), ['Hips', 'Spine', 'Chest'], B, [.05, .07])
    elif base == 'tail':
        def f(p):
            a = sm((1.03 - p.z) / .10); b = sm((.84 - p.z) / .16); fr = sm((.10 - p.y) / .16) * .75
            return {'Hips': (1 - a), f'Tail_{s}': a * (1 - b) * (1 - fr), f'TailEnd_{s}': a * b * (1 - fr), f'Thigh_{s}': a * fr}
    elif base == 'hood': f = one('Chest')
    elif base in ('neck', 'neck band'): f = lambda p: along(p, ['Chest', 'Neck', 'Head'], B, [.03, .02])
    elif base == 'sleeve': f = lambda p: along(p, A('Shoulder', 'UpperArm', 'Forearm'), B, [.05, .05])
    elif base == 'shoulder pad': f = lambda p: {f'Shoulder_{s}': .45, f'UpperArm_{s}': .55}
    elif base in ('cuff', 'gauntlet', 'forearm'): f = one(f'Forearm_{s}')
    elif base == 'palm': f = lambda p: along(p, A('Forearm', 'Hand'), B, .015)
    elif base == 'finger': f = lambda p: along(p, A('Hand', 'Fingers1', 'Fingers2'), B, .010)
    elif base == 'thumb': f = lambda p: (lambda k: {f'Hand_{s}': 1 - k, f'Thumb_{s}': k})(sm((p - B[f'Thumb_{s}'][0]).length / .02))
    elif base == 'halo': f = one('Halo')
    elif base == 'hair':
        def f(p):
            k = .85 * sm(((p - V((0, .012, 1.705))).length - .145) / .13); u = sm((p.z - 1.745) / .07); return {'Head': 1 - k, 'Hair': k * u, 'HairBack': k * (1 - u)}
    elif base == 'dial hand': f = one('Dial')
    else: f = one('Head')
    for v in ob.data.vertices:
        w = {b: x for b, x in f(v.co).items() if x > .002}; t = sum(w.values())
        for b, x in w.items(): (ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)).add([v.index], x / t, 'REPLACE')
    ob.parent = rig
    m = ob.modifiers.new('skeleton', 'ARMATURE'); m.object = rig
    ob.modifiers.move(len(ob.modifiers) - 1, 0)


FINE = ('eye', 'brow', 'mouth', 'nose', 'mark', 'hair shadow', 'dial hand')


def game_mesh(k, rig):
    """One joined, skinned mesh with plain materials that carry their toon colours. Light enough to draw several at once."""
    dg = bpy.context.evaluated_depsgraph_get
    parts, count = [], {}
    keep = {'head': 1, 'hair': .42, 'jacket': .26, 'tail': .16, 'sleeve': .45, 'leg': .45, 'torso': .5, 'hood': .32, 'hair cap': .3, 'chain': .22, 'halo': .45, 'palm': .35, 'gauntlet': .5,
            'panelF': .16, 'panelB': .16, 'bell': .22, 'staff': .4, 'pony': .4,  # these only Quill has
            'bronze': .34, 'shoulder pad': .22, 'hat': .3, 'belt': .3, 'back emblem': .3, 'hip rope': .35}  # and these Toll
    for ob in list(k.col.objects):
        base = ob.name.split('.')[0]
        for m in list(ob.modifiers):
            if m.type == 'ARMATURE': ob.modifiers.remove(m)
            elif m.type == 'SUBSURF': m.levels = 0
        if base not in FINE and len(ob.data.polygons) > 60 and keep.get(base, .5) < 1:
            d = ob.modifiers.new('lighten', 'DECIMATE'); d.ratio = keep.get(base, .5)  # before the outline, so both get lighter
            # Points on a colour border or an open edge stay, so painted lines keep their shape.
            faces_of = {}
            for q in ob.data.polygons:
                for e in q.edge_keys: faces_of.setdefault(e, []).append(q.material_index)
            fixed = {v for e, ms in faces_of.items() if len(ms) == 1 or len(set(ms)) > 1 for v in e}
            if fixed and base != 'chain':
                free = ob.vertex_groups.new(name='free')
                for v in ob.data.vertices: free.add([v.index], 0 if v.index in fixed else 1, 'REPLACE')
                d.vertex_group = 'free'; d.vertex_group_factor = 100
            with bpy.context.temp_override(object=ob, active_object=ob):
                bpy.ops.object.modifier_move_to_index(modifier=d.name, index=next((i for i, m in enumerate(ob.modifiers) if m.type == 'SOLIDIFY' and m.name == 'outline'), len(ob.modifiers) - 1))
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg()), preserve_all_data_layers=True, depsgraph=dg())
        ob.modifiers.clear(); ob.data = me; ob.hide_render = False; parts.append(ob)
        for g in ('ink', 'free'):
            if g in ob.vertex_groups: ob.vertex_groups.remove(ob.vertex_groups[g])
        me.calc_loop_triangles(); count[base] = count.get(base, 0) + len(me.loop_triangles)
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, object=parts[0]):
        bpy.ops.object.join()
    ob = parts[0]; ob.name = ob.data.name = 'Rewind'
    ob.modifiers.new('skeleton', 'ARMATURE').object = rig
    for m in ob.data.materials:
        em = next(n for n in m.node_tree.nodes if n.type == 'EMISSION')
        ramp = next((n for n in m.node_tree.nodes if n.type == 'VALTORGB'), None)
        hi = tuple(ramp.color_ramp.elements[1].color) if ramp else tuple(em.inputs[0].default_value)
        lo = tuple(ramp.color_ramp.elements[0].color) if ramp else hi
        m['shade'] = list(lo[:3]); m['kind'] = 'outline' if m.name.startswith('outline') else 'toon' if ramp else 'flat'
        nt = m.node_tree; nt.nodes.clear()
        o, p = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeBsdfPrincipled')
        p.inputs['Base Color'].default_value = hi; p.inputs['Roughness'].default_value = 1
        nt.links.new(p.outputs[0], o.inputs[0])
    print('TRIS', sum(count.values()), dict(sorted(count.items(), key=lambda x: -x[1])), 'verts', len(ob.data.vertices), 'bones', len(rig.data.bones), 'loose', sum(1 for v in ob.data.vertices if not v.groups))
    return ob


def stand(r):
    """Resting, but ready: weight on one leg, gauntlet half raised."""
    aim, turn = R.aim, R.turn
    R.drop(r, -.022); turn(r, 'Hips', (0, 0, 1), -10); turn(r, 'Hips', (0, 1, 0), 3); turn(r, 'Spine', (0, 1, 0), -5); turn(r, 'Head', (0, 0, 1), 8); turn(r, 'Head', (1, 0, 0), 4)
    aim(r, 'Thigh_L', (.20, -.16, -1)); aim(r, 'Shin_L', (.10, .20, -1)); aim(r, 'Foot_L', (.45, -1, -.45))
    aim(r, 'Thigh_R', (-.20, .03, -1)); aim(r, 'Shin_R', (-.08, .10, -1)); aim(r, 'Foot_R', (-.6, -1, -.5))
    aim(r, 'UpperArm_L', (.36, .10, -1)); aim(r, 'Forearm_L', (.14, -.34, -1)); aim(r, 'Hand_L', (.02, -.35, -1)); R.fist(r, 'L', .35)
    aim(r, 'UpperArm_R', (-.50, -.05, -1)); aim(r, 'Forearm_R', (-.12, -1, .38)); aim(r, 'Hand_R', (0, -1, .55)); R.fist(r, 'R', .95)
    for s, x in (('L', .22), ('R', -.10)): turn(r, f'Tail_{s}', (1, 0, 0), 8); turn(r, f'Tail_{s}', (0, 1, 0), -x * 45); turn(r, f'TailEnd_{s}', (1, 0, 0), 10)


def fight(r):
    """Mid-lunge, gauntlet drawn back."""
    R.guard(r)
    R.aim(r, 'UpperArm_L', (.30, -.95, -.75)); R.aim(r, 'Forearm_L', (-.18, -.75, .62)); R.aim(r, 'Hand_L', (-.15, -.75, .6)); R.aim(r, 'UpperArm_R', (-.75, .25, -.60)); R.aim(r, 'Forearm_R', (.05, -.95, .30)); R.aim(r, 'Hand_R', (.1, -1, .25))
    for s, x in (('L', 14), ('R', 4)): R.turn(r, f'Tail_{s}', (1, 0, 0), 22); R.turn(r, f'Tail_{s}', (0, 1, 0), -x); R.turn(r, f'TailEnd_{s}', (1, 0, 0), 22)


SHOTS = {  # name: (pose, target, angle, distance, lens, size, height)
    'front': (stand, (0, 0, .97), .32, 7.4, 100, (900, 1300), .1), 'side': (stand, (0, .05, .97), pi / 2 + .05, 7.4, 100, (900, 1300), .1),
    'back': (stand, (0, 0, .97), pi + .42, 7.4, 100, (900, 1300), .3), 'face': (stand, (0, -.02, 1.67), .30, 3.0, 125, (1000, 1000), .02),
    'pose': (fight, (0, 0, .92), .42, 7.6, 100, (1100, 1300), -.5), 'lookout-front': (stand, (0, 0, 1.0), .38, 3.6, 28.95, (1211, 908), .3), 'lookout-back': (fight, (0, 0, 1.0), pi + .45, 3.6, 28.95, (1211, 908), .3),
    'profile': (stand, (0, 0, 1.67), 1.35, 3.0, 125, (1000, 1000), .02)}

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    os.makedirs(OUT, exist_ok=True)
    s, cam = setup()
    if 'quick' not in args: s.eevee.taa_render_samples = 32
    k = rewind2(); B = skeleton(); rig = R.make_armature(B)
    for ob in list(k.col.objects): bind(ob, rig, B)
    for n in [a for a in args if a in SHOTS] or SHOTS:
        pose, t, a, d, lens, size, h = SHOTS[n]
        R.reset(rig); pose(rig)
        shoot(s, cam, f'{OUT}/{n}.png', t, a, d, lens, size, h)
    if 'save' in args: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'rewind_redesign.blend'))
    print('OK', len(k.col.objects))
