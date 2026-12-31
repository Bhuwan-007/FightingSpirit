"""Tools for hard things: smooth lofted shells, details that follow the shell they sit on, wheels, tubes, letters.
Every point carries a colour and a KIND, which tells the game's shader what it is made of."""
import bpy, bmesh, math
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree

PLAIN, PAINT, HEAD, TAIL, GLASS, GLOW, BLINK, METAL, RED, AMBER, GREEN = range(11)
sin, cos, pi = math.sin, math.cos, math.pi
lerp = lambda a, b, t: a + (b - a) * t


def curve(keys):
    """A smooth line through (at, value) points that never overshoots them."""
    xs, ys = [k[0] for k in keys], [k[1] for k in keys]
    n = len(xs); d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]) for i in range(1, n - 1)] + [d[-1]]
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(j for j in range(n - 1) if xs[j] <= x); h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h
        return (2*t**3 - 3*t*t + 1) * ys[i] + (t**3 - 2*t*t + t) * h * m[i] + (3*t*t - 2*t**3) * ys[i + 1] + (t**3 - t*t) * h * m[i + 1]
    return f


def rounded(pts, r=.03, n=4):
    """A flat outline with its corners taken off."""
    out = []
    for i, p in enumerate(pts):
        p, a, b = V(p), V(pts[i - 1]), V(pts[(i + 1) % len(pts)])
        u, w = a - p, b - p; k = min(r, u.length * .45, w.length * .45)
        s, e = p + u.normalized() * k, p + w.normalized() * k
        for j in range(n + 1): t = j / n; out.append((s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t))
    return out


class Model:
    def __init__(self, name): self.name, self.parts, self.tree = name, [], None

    def mesh(self, verts, faces, col, kind=PLAIN, smooth=38, m=None):
        me = bpy.data.meshes.new(self.name); me.from_pydata([tuple(v) for v in verts], [], faces)
        ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob)
        if m is not None: me.transform(m)
        return self.own(ob, col, kind, smooth)

    def own(self, ob, col, kind=PLAIN, smooth=38):
        me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        for f in bm.faces: f.smooth = bool(smooth)
        for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(smooth or 1))
        bm.to_mesh(me); bm.free()
        c = me.attributes.new('Color', 'FLOAT_COLOR', 'POINT'); k = me.attributes.new('_KIND', 'FLOAT', 'POINT')
        for i in range(len(me.vertices)): c.data[i].color = (*col, 1); k.data[i].value = kind
        self.parts.append(ob); return ob

    # ---- plain shapes
    def box(self, x0, x1, y0, y1, z0, z1, col, kind=PLAIN, r=0, m=None):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((abs(x1-x0), abs(y1-y0), abs(z1-z0), 1)))
        if r: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=2, profile=.6, affect='EDGES')
        if m is not None: bm.transform(m)
        me = bpy.data.meshes.new(self.name); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob)
        return self.own(ob, col, kind, 50 if r else 0)

    def tube(self, pts, r, col, kind=PLAIN, seg=8, closed=False):
        pts = [V(p) for p in pts]; n = len(pts); rs = r if isinstance(r, (list, tuple)) else [r] * n
        vs, fs, up = [], [], None
        for i, p in enumerate(pts):
            a, b = pts[i - 1] if i or closed else p, pts[(i + 1) % n] if i < n - 1 or closed else p
            t = (b - a).normalized()
            if up is None: up = V((0, 0, 1)) if abs(t.z) < .9 else V((1, 0, 0))
            s = t.cross(up).normalized(); up = s.cross(t).normalized()
            vs += [p + (s * cos(q * 2 * pi / seg) + up * sin(q * 2 * pi / seg)) * rs[i] for q in range(seg)]
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            fs += [(i * seg + q, i * seg + (q + 1) % seg, j * seg + (q + 1) % seg, j * seg + q) for q in range(seg)]
        if not closed: fs += [tuple(reversed(range(seg))), tuple(range((n - 1) * seg, n * seg))]
        return self.mesh(vs, fs, col, kind, 50)

    def lathe(self, prof, col, kind=PLAIN, seg=24, m=None, smooth=38):
        """Turned round the up axis; prof is (radius, height)."""
        vs = [(r * cos(q * 2 * pi / seg), r * sin(q * 2 * pi / seg), z) for r, z in prof for q in range(seg)]
        fs = [(i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q) for i in range(len(prof) - 1) for q in range(seg)]
        return self.mesh(vs, fs, col, kind, smooth, m)

    def text(self, words, size, col, kind=PLAIN, m=None, deep=.002):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = words; cu.size = size; cu.align_x = cu.align_y = 'CENTER'; cu.extrude = deep; cu.resolution_u = 2
        ob = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob)
        # Stands up, facing the front.
        me.transform((m if m is not None else Matrix()) @ Matrix.Rotation(pi / 2, 4, 'X'))
        o = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(o)
        while me.materials: me.materials.pop()
        return self.own(o, col, kind, 0)

    # ---- things that follow a shell
    def shell(self, obs):
        """What later details are laid on."""
        vs, fs = [], []
        for o in obs:
            k = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [tuple(k + i for i in p.vertices) for p in o.data.polygons]
        self.tree = BVHTree.FromPolygons(vs, fs)

    def hit(self, view, a, b):
        o, d = {'l': ((6, a, b), (-1, 0, 0)), 'r': ((-6, a, b), (1, 0, 0)), 'f': ((a, -12, b), (0, 1, 0)), 'b': ((a, 12, b), (0, -1, 0)), 't': ((a, b, 9), (0, 0, -1))}[view]
        p, n, _, _ = self.tree.ray_cast(V(o), V(d))
        if p is None: p, n, _, _ = self.tree.find_nearest(V(o) + V(d) * (V(o).length - .6))
        return p, (n if n.dot(V(d)) < 0 else -n)

    def lay(self, view, pts, col, kind=PLAIN, up=.004, fine=.09):
        """A flat outline, laid over the shell as seen from one side."""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((p[0], p[1], 0)) for p in pts]); bmesh.ops.triangulate(bm, faces=[f])
        for _ in range(4):
            long = [e for e in bm.edges if e.calc_length() > fine]
            if not long: break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces[:])
        out = []
        for v in bm.verts: p, n = self.hit(view, v.co.x, v.co.y); out.append(p + n * up)
        want = {'l': V((1, 0, 0)), 'r': V((-1, 0, 0)), 'f': V((0, -1, 0)), 'b': V((0, 1, 0)), 't': V((0, 0, 1))}[view]
        bm.verts.index_update(); fs = []
        for f in bm.faces:
            i = [v.index for v in f.verts]; n = (out[i[1]] - out[i[0]]).cross(out[i[2]] - out[i[0]])
            if n.length > 1e-9: fs.append(tuple(i if n.dot(want) > 0 else i[::-1]))
        bm.free(); return self.mesh(out, fs, col, kind, 60)

    def line(self, view, pts, w, col=(.012, .012, .016), kind=PLAIN, up=.003, closed=False):
        """A seam or a strip drawn over the shell."""
        P = [V(p) for p in pts] + ([V(pts[0])] if closed else []); Q = [P[0]]
        for a, b in zip(P, P[1:]):
            n = max(1, int((b - a).length / .07)); Q += [a.lerp(b, (i + 1) / n) for i in range(n)]
        vs = []
        for i, p in enumerate(Q):
            t = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized(); s = V((-t.y, t.x)) * w / 2
            for q in (p + s, p - s): h, n = self.hit(view, q.x, q.y); vs.append(h + n * up)
        fs = [(2*i, 2*i + 1, 2*i + 3, 2*i + 2) for i in range(len(Q) - 1)]
        ob = self.mesh(vs, fs, col, kind, 60); return ob

    def cut(self, ob, cutters):
        body, hole = bpy.data.materials.new('body'), bpy.data.materials.new('hole'); ob.data.materials.append(body)
        for c in cutters:
            c.data.materials.append(hole); self.parts.remove(c); m = ob.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'
            dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = me; bpy.data.objects.remove(c)
        # The inside of the arch keeps its own points, so its black does not bleed into the paint.
        me = ob.data; col = tuple(me.attributes['Color'].data[0].color); kind = me.attributes['_KIND'].data[0].value; hollow = {i for i, m in enumerate(me.materials) if m and m.name.startswith('hole')}
        bm = bmesh.new(); bm.from_mesh(me); fs = [f for f in bm.faces if f.material_index in hollow]; bmesh.ops.split(bm, geom=fs); bm.verts.ensure_lookup_table()
        c, k = bm.verts.layers.float_color['Color'], bm.verts.layers.float['_KIND']
        for v in bm.verts:
            inner = bool(v.link_faces) and v.link_faces[0].material_index in hollow; v[c] = (.010, .010, .014, 1) if inner else col; v[k] = 0 if inner else kind
        bm.to_mesh(me); bm.free(); me.materials.clear()

    def done(self):
        for o in bpy.context.selected_objects: o.select_set(False)
        for p in self.parts: p.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]; bpy.ops.object.join()
        ob = bpy.context.object; ob.name = ob.data.name = self.name
        ob.data.color_attributes.active_color = ob.data.color_attributes['Color']
        return ob
