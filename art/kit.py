"""Shared building blocks for the fighter designs: toon shading, smooth tubes, cloth, faces and hands.
Characters face -Y and stand on z = 0. Units are metres."""
import bpy, math
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

OUTLINE = 0.0055


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


_mats = {}


def toon(base, shade=None, flat=False):
    """Two-tone cel material. `shade` is the shadow colour."""
    key = (base, shade, flat)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new('toon ' + base)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, em = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeEmission')
    l.new(em.outputs[0], out.inputs[0])
    if flat:
        em.inputs[0].default_value = lin(base)
    else:
        d, s, r = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeShaderToRGB'), n.new('ShaderNodeValToRGB')
        d.inputs[0].default_value = (1, 1, 1, 1)
        r.color_ramp.interpolation = 'CONSTANT'
        a, b = r.color_ramp.elements
        a.position, b.position = 0, .3
        a.color, b.color = lin(shade or base), lin(base)
        l.new(d.outputs[0], s.inputs[0]); l.new(s.outputs[0], r.inputs[0]); l.new(r.outputs[0], em.inputs[0])
    _mats[key] = m
    return m


def ink():
    if 'ink' not in _mats:
        m = toon('#14121a', flat=True).copy()
        m.name = 'outline'
        m.use_backface_culling = True
        _mats['ink'] = m
    return _mats['ink']


class Kit:
    def __init__(self, name):
        self.col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.col)

    def mesh(self, name, verts, faces, mats, idx=None, sub=1, outline=OUTLINE, solid=0):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        me.update()
        mats = mats if isinstance(mats, (list, tuple)) else [mats]
        for m in mats:
            me.materials.append(m)
        for i, p in enumerate(me.polygons):
            p.use_smooth = True
            if idx:
                p.material_index = idx[i]
        ob = bpy.data.objects.new(name, me)
        self.col.objects.link(ob)
        import bmesh
        if not solid:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        if solid:
            s = ob.modifiers.new('thickness', 'SOLIDIFY'); s.thickness = solid; s.offset = 0
        if sub:
            s = ob.modifiers.new('smooth', 'SUBSURF'); s.levels = s.render_levels = sub
        if outline:
            me.materials.append(ink())
            s = ob.modifiers.new('outline', 'SOLIDIFY')
            s.thickness, s.offset, s.use_flip_normals, s.use_rim = outline, 1, True, False
            s.material_offset = len(me.materials)
        return ob

    def tube(self, name, pts, radii, mat, ref=(0, -1, 0), seg=16, steps=5, cap=True, sub=1, outline=OUTLINE, wave=None, tip_mat=None, tip_from=.55):
        """Smooth tube through pts. Each radius is a number or (width, depth)."""
        pts = [V(p) for p in pts]
        rad = [r if isinstance(r, tuple) else (r, r) for r in radii]
        P, R = [], []
        n = len(pts)
        for i in range(n - 1):
            a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(n - 1, i + 2)]
            for k in range(steps if i < n - 2 else steps + 1):
                t = k / steps
                P.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
                e = t * t * (3 - 2 * t)
                R.append(tuple(rad[i][j] + (rad[i + 1][j] - rad[i][j]) * e for j in (0, 1)))
        ref = V(ref)
        vs, fs = [], []
        side = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            s = t.cross(ref)
            s = s.normalized() if s.length > .15 or side is None else (side - t * side.dot(t)).normalized()
            if side and s.dot(side) < 0:
                s = -s
            side = s
            q = s.cross(t)
            for j in range(seg):
                a = 2 * math.pi * j / seg
                k = wave(i / (len(P) - 1), a) if wave else 1
                vs.append(p + s * math.cos(a) * R[i][0] * k + q * math.sin(a) * R[i][1] * k)
        for i in range(len(P) - 1):
            for j in range(seg):
                a, b = i * seg + j, i * seg + (j + 1) % seg
                fs.append((a, b, b + seg, a + seg))
        if cap:
            for base, c in ((0, P[0]), ((len(P) - 1) * seg, P[-1])):
                vs.append(c)
                k = len(vs) - 1
                fs += [(base + j, base + (j + 1) % seg, k) for j in range(seg)]
        idx = None
        if tip_mat:
            rows = len(P) - 1
            idx = [1 if i // seg / rows > tip_from else 0 for i in range(rows * seg)] + ([0] * seg + [1] * seg if cap else [])
            mat = [mat, tip_mat]
        return self.mesh(name, vs, fs, mat, idx, sub=sub, outline=outline)

    def cloth(self, name, fn, nu, nv, mats, closed=False, pick=None, solid=.008, outline=OUTLINE, sub=1):
        """Sheet from fn(u, v) with u, v in 0..1. `pick` chooses a material per face."""
        cols = nu if closed else nu + 1
        vs = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(cols)]
        fs, idx = [], []
        for j in range(nv):
            for i in range(nu):
                a, b = j * cols + i, j * cols + (i + 1) % cols
                fs.append((a, b, b + cols, a + cols))
                idx.append(pick((i + .5) / nu, (j + .5) / nv) if pick else 0)
        return self.mesh(name, vs, fs, mats, idx, sub=sub, outline=outline, solid=solid)

    def ball(self, name, c, r, mat, outline=OUTLINE):
        r = r if isinstance(r, tuple) else (r, r, r)
        fn = lambda u, v: V(c) + V((r[0] * math.sin(math.pi * v) * math.cos(2 * math.pi * u),
                                    r[1] * math.sin(math.pi * v) * math.sin(2 * math.pi * u), r[2] * math.cos(math.pi * v)))
        nu, nv = 20, 12
        vs = [fn(0, 0)] + [fn(i / nu, j / nv) for j in range(1, nv) for i in range(nu)] + [fn(0, 1)]
        fs = [(0, 1 + i, 1 + (i + 1) % nu) for i in range(nu)]
        for j in range(nv - 2):
            fs += [(1 + j * nu + i, 1 + j * nu + (i + 1) % nu, 1 + (j + 1) * nu + (i + 1) % nu, 1 + (j + 1) * nu + i) for i in range(nu)]
        e, b = len(vs) - 1, 1 + (nv - 2) * nu
        fs += [(b + i, b + (i + 1) % nu, e) for i in range(nu)]
        return self.mesh(name, vs, fs, mat, outline=outline)

    def torus(self, name, c, R, r, mat, axis=(0, 1, 0), start=0, end=1, outline=OUTLINE, seg=48):
        ax = V(axis).normalized()
        a = ax.orthogonal().normalized(); b = ax.cross(a)
        n = max(3, int(seg * (end - start)))
        pts = [V(c) + (a * math.cos(2 * math.pi * t) + b * math.sin(2 * math.pi * t)) * R
               for t in (start + (end - start) * i / n for i in range(n + 1))]
        return self.tube(name, pts, [r] * len(pts), mat, ref=ax, steps=1, seg=10, outline=outline)

    def mark(self):
        """Everything built after this can be resized together with grow()."""
        self._mark = len(self.col.objects)

    def grow(self, k, pivot):
        for ob in list(self.col.objects)[self._mark:]:
            for v in ob.data.vertices:
                v.co = V(pivot) + (v.co - V(pivot)) * k

    # ---------------------------------------------------------------- body
    def head(self, z0, skin, H=.30, wide=1.0, y0=0):
        """Anime head with chin at z0."""
        prof = [(0, .012, .014, -.062), (.05, .036, .036, -.048), (.14, .062, .066, -.028), (.26, .086, .092, -.010),
                (.40, .103, .110, .002), (.55, .110, .121, .008), (.70, .107, .120, .012), (.84, .086, .100, .014),
                (.95, .048, .058, .014), (1, .008, .01, .014)]
        self.hz, self.H, self.hy = z0, H, y0
        ob = self.tube('head', [(0, y0 + p[3], z0 + p[0] * H) for p in prof], [(p[1] * wide, p[2]) for p in prof],
                       skin, ref=(0, -1, 0), seg=28, steps=3)
        dg = bpy.context.evaluated_depsgraph_get()
        ob.modifiers['outline'].show_viewport = False
        dg.update()
        self.bvh = BVHTree.FromObject(ob, dg)
        ob.modifiers['outline'].show_viewport = True
        for s in (-1, 1):
            self.ball('ear', (s * .108 * wide, y0 + .018, z0 + .40 * H), (.014, .026, .036), skin)
        return ob

    def on_face(self, x, z, off):
        hit = self.bvh.ray_cast(V((x, self.hy - 1, z)), V((0, 1, 0)))[0]
        return V((x, (hit.y if hit else self.hy) - off, z))

    def decal(self, name, pts, mat, off, rings=5):
        """Star-shaped patch projected onto the face. pts are (x, z)."""
        cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        n = len(pts)
        vs = [self.on_face(cx, cz, off)]
        for r in range(1, rings + 1):
            vs += [self.on_face(cx + (x - cx) * r / rings, cz + (z - cz) * r / rings, off) for x, z in pts]
        fs = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        for r in range(rings - 1):
            a = 1 + r * n
            fs += [(a + i, a + (i + 1) % n, a + n + (i + 1) % n, a + n + i) for i in range(n)]
        return self.mesh(name, vs, fs, mat, sub=0, outline=0)

    def stroke(self, name, pts, widths, mat, off, n=14):
        """Tapered brush line on the face through (x, z) points."""
        def at(t):
            f = t * (len(pts) - 1); i = min(int(f), len(pts) - 2); k = f - i
            a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
            return [.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k * k + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k ** 3) for j in (0, 1)]
        vs = []
        for i in range(n + 1):
            t = i / n
            p, q = at(max(0, t - .02)), at(min(1, t + .02))
            dx, dz = q[0] - p[0], q[1] - p[1]
            L = math.hypot(dx, dz) or 1
            f = t * (len(widths) - 1); j = min(int(f), len(widths) - 2)
            w = (widths[j] + (widths[j + 1] - widths[j]) * (f - j)) / 2
            c = at(t)
            for s in (-1, 0, 1):
                vs.append(self.on_face(c[0] - dz / L * w * s, c[1] + dx / L * w * s, off))
        fs = [(i * 3 + k, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3) for i in range(n) for k in (0, 1)]
        return self.mesh(name, vs, fs, mat, sub=0, outline=0)

    def face(self, iris, iris_dark, brow, tilt=.004, open_=1.0, mouth='flat', lash='#1b1620', nose='#a8645c'):
        z = self.hz + .40 * self.H
        el = lambda cx, cz, rx, rz, n=24: [(cx + rx * math.cos(2 * math.pi * i / n), cz + rz * math.sin(2 * math.pi * i / n)) for i in range(n)]
        L = toon(lash, flat=True)
        for s in (-1, 1):
            c = s * .046
            m = lambda x, dz: (c + s * x, z + dz * open_)
            white = [m(-.024, -.004), m(-.020, .012), m(-.008, .021), m(.008, .021 + tilt), m(.021, .013 + tilt), m(.026, .002 + tilt),
                     m(.020, -.012), m(.008, -.019), m(-.008, -.019), m(-.019, -.013)]
            self.decal('eye white', white, toon('#fbf8f4', flat=True), .0012)
            ic = c + s * .001
            self.decal('iris', el(ic, z - .0005, .0145, .0185 * open_), toon(iris, flat=True), .0020)
            self.decal('iris top', [(x, max(zz, z)) for x, zz in el(ic, z - .0005, .0140, .0180 * open_)][:13], toon(iris_dark, flat=True), .0024)
            self.decal('pupil', el(ic, z, .0058, .0088 * open_), toon('#120e18', flat=True), .0028)
            self.decal('shine', el(ic - .005, z + .0085 * open_, .0042, .0050), toon('#ffffff', flat=True), .0036)
            self.stroke('lash', [m(-.026, .004), m(-.016, .018), m(0, .0245), m(.017, .021 + tilt), m(.032, .008 + tilt)], [.002, .006, .0075, .0085, .002], L, .0034)
            self.stroke('lower lash', [m(.004, -.0195), m(.016, -.016), m(.024, -.006)], [.0008, .0024, .001], L, .0030)
            self.stroke('brow', [m(-.024, .034 - tilt), m(0, .042), m(.030, .037 + tilt * 1.5)], [.004, .0075, .0015], toon(brow, flat=True), .004)
        nz = self.hz + .265 * self.H
        self.stroke('nose', [(.002, nz + .012), (.008, nz), (-.001, nz - .004)], [.0006, .0032, .0006], toon(nose, flat=True), .0016)
        mz = self.hz + .155 * self.H
        dark = toon('#6b2f35', flat=True)
        if mouth == 'flat':
            self.stroke('mouth', [(-.014, mz), (0, mz - .001), (.014, mz + .001)], [.001, .003, .001], dark, .002)
        elif mouth == 'smirk':
            self.stroke('mouth', [(-.016, mz - .001), (0, mz - .003), (.021, mz + .006)], [.001, .0035, .001], dark, .002)
        else:
            self.decal('grin', [(-.022, mz + .006), (-.010, mz + .004), (.010, mz + .004), (.024, mz + .007), (.016, mz - .009), (0, mz - .014), (-.014, mz - .009)], dark, .0018)
            self.decal('teeth', [(-.018, mz + .0045), (0, mz + .003), (.020, mz + .0055), (.015, mz - .001), (0, mz - .003), (-.013, mz - .001)], toon('#fff9f0', flat=True), .0026)

    def lock(self, pts, w, mat, d=None, ref=(0, -1, 0), tip=.002, name='hair', tip_mat=None):
        """One pointed clump of hair."""
        n = len(pts)
        rad = [(w * (.62 if i == 0 else 1.0 - .42 * max(0, i - 1) / max(1, n - 2)), (d or w * .5)) for i in range(n - 1)] + [(tip, tip)]
        return self.tube(name, pts, rad, mat, ref=ref, seg=10, steps=4, outline=.0045, tip_mat=tip_mat)

    def hair_cap(self, mat, line=.60, back=.12, grow=1.10):
        """Shell over the skull. `line` is the front hairline and `back` the nape, as fractions of head height."""
        z0, H = self.hz, self.H
        def fn(u, v):
            a = 2 * math.pi * u  # 0 = front
            front = (1 + math.cos(a)) / 2
            low = back + (line - back) * front ** 1.3
            ph = math.pi / 2 * (1 - v)
            zz = low + (1.07 - low) * math.sin(ph)
            t = min(1, max(0, (zz - .55) / .52))
            r = math.sqrt(max(0, 1 - t * t)) if zz > .55 else 1 - .28 * ((.55 - zz) / .55) ** 1.6
            return V((math.sin(a) * .113 * grow * r, self.hy + .010 - math.cos(a) * .125 * grow * r, z0 + zz * H))
        return self.cloth('hair cap', fn, 32, 14, mat, closed=True, solid=.006)

    def hand(self, w, d, palm, skin, curl=.5, s=1.0, side=1):
        """w = wrist, d = pointing direction, palm = the way the palm faces."""
        w, d, palm = V(w), V(d).normalized(), V(palm)
        palm = (palm - d * palm.dot(d)).normalized()
        x = d.cross(palm).normalized() * side
        self.tube('palm', [w - d * .012 * s, w + d * .030 * s, w + d * .068 * s, w + d * .080 * s],
                  [(.022 * s, .017 * s), (.034 * s, .018 * s), (.036 * s, .016 * s), (.028 * s, .012 * s)], skin, ref=palm, seg=12, steps=3)
        for i, L in enumerate((.054, .061, .057, .045)):
            o = w + d * .072 * s + x * (.0265 - .0177 * i) * s
            p, cur = [o], d.copy()
            for k in range(3):
                a = curl * (.7 if k == 0 else 1.0)
                cur = (cur * math.cos(a) + palm * math.sin(a)).normalized()
                cur_p = p[-1] + cur * L * s / 2.4
                p.append(cur_p)
            self.tube('finger', p, [.0098 * s, .0098 * s, .009 * s, .0065 * s], skin, ref=x, seg=8, steps=2, outline=.0035)
        o = w + d * .022 * s + x * .028 * s
        self.tube('thumb', [o, o + (d * .6 + x * .7 + palm * .3) * .03 * s, o + (d * 1.5 + x * .75 + palm * .8 * (0.5 + curl)) * .034 * s],
                  [.0125 * s, .0115 * s, .008 * s], skin, ref=palm, seg=8, steps=2, outline=.0035)

    def shoe(self, ankle, toe, mat, sole, size=1.0, sole_h=.022, high=.09):
        """Ankle position plus the direction the foot points."""
        a, t = V(ankle), V((toe[0], toe[1], 0)).normalized()
        g = lambda f, z: V((a.x, a.y, 0)) + t * f * size + V((0, 0, z))
        self.tube('shoe', [g(-.075, .055), g(-.04, .062), g(.03, .062), (g(.10, .048)), g(.165, .040), g(.188, .034)],
                  [(.030, .030), (.047, .046), (.049, .048), (.054, .034), (.044, .024), (.018, .012)], mat, ref=(0, 0, 1), seg=16, steps=3)
        self.tube('shoe collar', [V((a.x, a.y, .05)), V((a.x, a.y, .05 + high))], [(.046, .052), (.043, .048)], mat, seg=16, steps=3)
        self.tube('sole', [g(-.085, sole_h / 2), g(-.05, sole_h / 2), g(.03, sole_h / 2), g(.10, sole_h / 2), g(.165, sole_h / 2), g(.195, sole_h / 2)],
                  [(.030, sole_h / 2), (.050, sole_h / 2), (.052, sole_h / 2), (.058, sole_h / 2), (.048, sole_h / 2), (.018, sole_h / 2)], sole, ref=(0, 0, 1), seg=16, steps=3)
