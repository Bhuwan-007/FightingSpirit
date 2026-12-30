"""Neutral pose, skeleton and pose tests for Rewind.
Run: blender --background --python art/rig_rewind.py -- test   (renders into art/renders/rig)
     blender --background --python art/rig_rewind.py -- save   (writes rewind_rig.blend and rewind.glb)"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_fighters import rewind, setup, shoot, RW, HERE
from kit import V, lin
pi = math.pi


def flip(p): return V((-p[0], p[1], p[2]))


def skeleton():
    """Bone name -> (head, tail, parent)."""
    B = {
        'Root': ((0, 0, 0), (0, .15, 0), None),
        'Hips': ((0, .005, .88), (0, .004, .98), 'Root'),
        'Spine': ((0, .004, .98), (0, 0, 1.13), 'Hips'),
        'Chest': ((0, 0, 1.13), (0, .008, 1.36), 'Spine'),
        'Neck': ((0, .008, 1.36), (0, .004, 1.435), 'Chest'),
        'Head': ((0, .004, 1.435), (0, .004, 1.74), 'Neck'),
        'Hair': ((0, .015, 1.66), (0, .05, 1.92), 'Head'),
        'Halo': ((0, .34, 1.32), (0, .49, 1.32), 'Chest'),
        'BeltEnd': ((.055, -.124, .935), (.07, -.13, .77), 'Hips'),
    }
    d = (V(RW['wrist']) - V(RW['elbow'])).normalized()
    for s, m in (('L', V), ('R', flip)):
        sh, el, wr, hip, kn, an = (m(RW[n]) for n in ('shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'))
        k = 1.12 if s == 'L' else 1.42
        dd = m(d)
        palm = m((-.69, 0, -.72))
        kn1 = wr + dd * .072 * k
        kn2 = kn1 + dd * .024 * k + palm * .006 * k
        B.update({
            f'Shoulder_{s}': (m((.045, .008, 1.335)), sh, 'Chest'),
            f'UpperArm_{s}': (sh, el, f'Shoulder_{s}'),
            f'Forearm_{s}': (el, wr, f'UpperArm_{s}'),
            f'Hand_{s}': (wr, kn1, f'Forearm_{s}'),
            f'Fingers1_{s}': (kn1, kn2, f'Hand_{s}'),
            f'Fingers2_{s}': (kn2, kn2 + dd * .035 * k + palm * .018 * k, f'Fingers1_{s}'),
            f'Thumb_{s}': (wr + dd * .022 * k + V((0, -.028 * k, 0)), wr + dd * .06 * k + V((0, -.055 * k, 0)), f'Hand_{s}'),
            f'Thigh_{s}': (hip, kn, 'Hips'),
            f'Shin_{s}': (kn, an, f'Thigh_{s}'),
            f'Foot_{s}': (an, m((.155, -.095, .035)), f'Shin_{s}'),
            f'Toe_{s}': (m((.155, -.095, .035)), m((.166, -.185, .03)), f'Foot_{s}'),
        })
    e, w = flip(RW['elbow']), flip(RW['wrist'])
    fd = (w - e).normalized(); n = V((-.45, -.85, .45)); n = (n - fd * n.dot(fd)).normalized()
    c = e.lerp(w, .5) + n * .088
    B['Dial'] = (c, c + n * .06, 'Forearm_R')
    return {n: (V(a), V(b), p) for n, (a, b, p) in B.items()}


def make_armature(B):
    arm = bpy.data.armatures.new('Rewind_skeleton')
    ob = bpy.data.objects.new('Rewind_rig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for n, (a, b, p) in B.items():
        e = arm.edit_bones.new(n)
        e.head, e.tail = a, b
        if p: e.parent = arm.edit_bones[p]
        # Same bend axis everywhere: local Z faces forward (up for feet).
        if abs((b - a).normalized().y) < .9: e.align_roll(V((0, -1, 0)))
        if n.startswith(('Foot', 'Toe')): e.align_roll(V((0, 0, 1)))
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.display_type = 'STICK'; ob.show_in_front = True
    return ob


def smooth(t):
    t = min(1, max(0, t)); return t * t * (3 - 2 * t)


def along(p, chain, B, soft):
    """Weights for a point following a chain of bones, blended around each joint."""
    pts = [B[chain[0]][0]] + [B[n][1] if i == len(chain) - 1 else B[chain[i + 1]][0] for i, n in enumerate(chain)]
    best, s0, at = 1e9, 0, 0
    joints = []
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        ab = b - a; L = ab.length
        t = (p - a).dot(ab) / L
        tc = t if (i == 0 and t < 0) or (i == len(chain) - 1 and t > L) else min(L, max(0, t))
        q = (p - (a + ab / L * min(L, max(0, t)))).length
        if q < best - 1e-6: best, at = q, s0 + tc
        s0 += L
        joints.append(s0)
    w = {}
    rest = 1.0
    for i, n in enumerate(chain[:-1]):
        r = soft[i] if isinstance(soft, (list, tuple)) else soft
        k = smooth((at - joints[i] + r) / (2 * r))
        w[n] = rest * (1 - k); rest *= k
    w[chain[-1]] = rest
    return w


def bind(ob, rig, B):
    base = ob.name.split('.')[0]
    cx = sum(v.co.x for v in ob.data.vertices) / len(ob.data.vertices)
    s = 'L' if cx > 0 else 'R'
    if base[-2:] in (' L', ' R'): s, base = base[-1], base[:-2]
    A = lambda *n: [f'{x}_{s}' for x in n]
    body = ['Hips', 'Spine', 'Chest']
    top = max(v.co.z for v in ob.data.vertices)
    if base == 'leg': f = lambda p: along(p, ['Hips'] + A('Thigh', 'Shin'), LEG, [.07, .075])
    elif base == 'ankle band': f = lambda p: {f'Shin_{s}': 1}
    elif base in ('shoe', 'sole'): f = lambda p: (lambda k: {f'Foot_{s}': 1 - k, f'Toe_{s}': k})(smooth((-.055 - p.y) / .08))
    elif base == 'shoe collar': f = lambda p: (lambda k: {f'Foot_{s}': 1 - k, f'Shin_{s}': k})(smooth((p.z - .06) / .08))
    elif base == 'belt end': f = lambda p: (lambda k: {'Hips': 1 - k, 'BeltEnd': k})(smooth((.935 - p.z) / .08))
    elif base == 'hips':  # the lower edge follows each leg so it never flares out
        def f(p):
            k = .75 * smooth((.915 - p.z) / .10) * smooth(abs(p.x) / .09)
            return {'Hips': 1 - k, f"Thigh_{'L' if p.x > 0 else 'R'}": k}
    elif base in ('belt', 'buckle'): f = lambda p: {'Hips': 1}
    elif base in ('torso', 'jacket', 'jacket hem', 'back emblem', 'emblem hand'): f = lambda p: along(V((0, .004, p.z)), body, B, [.05, .07])
    elif base == 'neck': f = lambda p: along(p, ['Chest', 'Neck', 'Head'], B, [.03, .02])
    elif base in ('hood roll', 'hood', 'drawstring'): f = lambda p: {'Chest': 1}
    elif base == 'sleeve': f = lambda p: along(p, A('Shoulder', 'UpperArm', 'Forearm'), B, [.05, .055])
    elif base in ('cuff', 'gauntlet', 'gauntlet band', 'dial', 'dial rim'): f = lambda p: {f'Forearm_{s}': 1}
    elif base == 'dial hand': f = lambda p: {'Dial': 1}
    elif base == 'palm': f = lambda p: along(p, A('Forearm', 'Hand'), B, .015)
    elif base == 'finger': f = lambda p: along(p, A('Hand', 'Fingers1', 'Fingers2'), B, .010)
    elif base == 'thumb': f = lambda p: (lambda k: {f'Hand_{s}': 1 - k, f'Thumb_{s}': k})(smooth((p - B[f'Thumb_{s}'][0]).length / .02))
    elif base in ('halo', 'halo tick'): f = lambda p: {'Halo': 1}
    elif base == 'hair': f = lambda p: (lambda k: {'Head': 1 - k, 'Hair': k})(.8 * smooth(((p - V((0, .01, 1.62))).length - .15) / .16))
    elif base in HEAD: f = lambda p: {'Head': 1}
    else: raise ValueError('no skeleton rule for ' + ob.name)
    for v in ob.data.vertices:
        w = {n: x for n, x in f(v.co).items() if x > .002}
        t = sum(w.values())
        for n, x in w.items():
            g = ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n)
            g.add([v.index], x / t, 'REPLACE')
    ob.parent = rig
    m = ob.modifiers.new('skeleton', 'ARMATURE'); m.object = rig
    ob.modifiers.move(len(ob.modifiers) - 1, 0)


HEAD = {'eye', 'mouth', 'head', 'ear', 'eye white', 'iris', 'iris top', 'pupil', 'shine', 'lash', 'lower lash', 'brow', 'nose', 'grin', 'teeth',
        'plaster', 'hair cap', 'goggle strap', 'goggle', 'lens'}
LEG = {}


# ------------------------------------------------------------------- posing
def reset(rig):
    for b in rig.pose.bones: b.matrix_basis.identity()
    bpy.context.view_layer.update()


def aim(rig, name, d):
    """Turns a bone so it points along d, keeping its twist as small as possible."""
    b = rig.pose.bones[name]
    m = b.matrix.copy()
    q = (m.to_3x3() @ V((0, 1, 0))).rotation_difference(V(d).normalized())
    n = (q.to_matrix() @ m.to_3x3()).to_4x4(); n.translation = m.translation
    b.matrix = n
    bpy.context.view_layer.update()


def turn(rig, name, axis, deg):
    """Rotates a bone around a world axis through its own joint."""
    from mathutils import Matrix
    b = rig.pose.bones[name]
    m = b.matrix.copy()
    n = (Matrix.Rotation(math.radians(deg), 3, V(axis)) @ m.to_3x3()).to_4x4(); n.translation = m.translation
    b.matrix = n
    bpy.context.view_layer.update()


def fist(rig, s, k=1.0):
    ax = (rig.pose.bones[f'Hand_{s}'].matrix.to_3x3() @ rig.data.bones[f'Hand_{s}'].matrix_local.to_3x3().inverted()) @ V((0, 1 if s == 'L' else -1, 0))
    for n, a in (('Fingers1', 75), ('Fingers2', 80)): turn(rig, f'{n}_{s}', ax, a * k)


def drop(rig, z, y=0):
    b = rig.pose.bones['Hips']; m = b.matrix.copy(); m.translation += V((0, y, z)); b.matrix = m
    bpy.context.view_layer.update()


def guard(r):
    drop(r, -.09); turn(r, 'Hips', (0, 0, 1), -25); turn(r, 'Spine', (1, 0, 0), 8); turn(r, 'Head', (0, 0, 1), 20)
    aim(r, 'Thigh_L', (.25, -.55, -.85)); aim(r, 'Shin_L', (.05, .30, -1)); aim(r, 'Foot_L', (.1, -1, -.45))
    aim(r, 'Thigh_R', (-.40, .10, -.9)); aim(r, 'Shin_R', (-.15, .60, -.85)); aim(r, 'Foot_R', (-.5, -.8, -.5))
    aim(r, 'UpperArm_L', (.35, -.55, -.75)); aim(r, 'Forearm_L', (-.25, -.65, .75)); aim(r, 'Hand_L', (-.2, -.5, .85)); fist(r, 'L')
    aim(r, 'UpperArm_R', (-.55, -.15, -.8)); aim(r, 'Forearm_R', (.15, -.75, .65)); aim(r, 'Hand_R', (.15, -.75, .65)); fist(r, 'R')


def punch(r):
    drop(r, -.12, -.08); turn(r, 'Hips', (0, 0, 1), 30); turn(r, 'Spine', (0, 0, 1), 20); turn(r, 'Spine', (1, 0, 0), 12); turn(r, 'Head', (0, 0, 1), -40)
    aim(r, 'Thigh_L', (.15, -.85, -.6)); aim(r, 'Shin_L', (.0, .1, -1)); aim(r, 'Foot_L', (0, -1, -.45))
    aim(r, 'Thigh_R', (-.2, .55, -.85)); aim(r, 'Shin_R', (-.1, .75, -.65)); aim(r, 'Foot_R', (-.3, -.5, -.85))
    aim(r, 'Shoulder_R', (-.8, -.6, .0)); aim(r, 'UpperArm_R', (-.12, -1, .02)); aim(r, 'Forearm_R', (.08, -1, .03)); aim(r, 'Hand_R', (.08, -1, .03)); fist(r, 'R')
    aim(r, 'UpperArm_L', (.6, .5, -.65)); aim(r, 'Forearm_L', (.1, -.75, .5)); fist(r, 'L')


def kick(r):
    turn(r, 'Hips', (0, 1, 0), -14); turn(r, 'Spine', (0, 1, 0), -10)
    aim(r, 'Thigh_L', (.75, -.65, .25)); aim(r, 'Shin_L', (.75, -.65, .30)); aim(r, 'Foot_L', (.7, -.5, .7))
    aim(r, 'Thigh_R', (-.03, -.1, -1)); aim(r, 'Shin_R', (-.02, .18, -1)); aim(r, 'Foot_R', (-.5, -1, -.45))
    aim(r, 'UpperArm_L', (.75, .35, -.4)); aim(r, 'Forearm_L', (.4, -.4, .8)); fist(r, 'L')
    aim(r, 'UpperArm_R', (-.8, -.3, -.2)); aim(r, 'Forearm_R', (.2, -.6, .8)); fist(r, 'R')


def crouch(r):
    drop(r, -.38, .10); turn(r, 'Spine', (1, 0, 0), 28); turn(r, 'Head', (1, 0, 0), -22)
    aim(r, 'Thigh_L', (.45, -.95, -.05)); aim(r, 'Shin_L', (.0, .45, -1)); aim(r, 'Foot_L', (.3, -1, -.45))
    aim(r, 'Thigh_R', (-.45, -.95, -.05)); aim(r, 'Shin_R', (0, .45, -1)); aim(r, 'Foot_R', (-.3, -1, -.45))
    aim(r, 'UpperArm_L', (.5, -.6, -.7)); aim(r, 'Forearm_L', (-.1, -.7, -.6))
    aim(r, 'UpperArm_R', (-.5, -.6, -.7)); aim(r, 'Forearm_R', (.1, -.7, -.6))


def cast(r):
    turn(r, 'Spine', (1, 0, 0), -10); turn(r, 'Head', (1, 0, 0), -8)
    aim(r, 'Shoulder_R', (-.75, 0, .6)); aim(r, 'UpperArm_R', (-.30, -.15, 1)); aim(r, 'Forearm_R', (.05, -.15, 1)); aim(r, 'Hand_R', (.1, -.2, 1))
    aim(r, 'UpperArm_L', (.95, -.1, -.35)); aim(r, 'Forearm_L', (.95, -.35, .15))
    turn(r, 'Halo', (0, 1, 0), 45)


def run(r):
    turn(r, 'Hips', (1, 0, 0), 12); turn(r, 'Spine', (1, 0, 0), 10); turn(r, 'Head', (1, 0, 0), -18)
    aim(r, 'Thigh_L', (.08, -.95, -.45)); aim(r, 'Shin_L', (.0, .35, -1)); aim(r, 'Foot_L', (0, -1, -.3))
    aim(r, 'Thigh_R', (-.06, .55, -.9)); aim(r, 'Shin_R', (0, 1, -.15)); aim(r, 'Foot_R', (0, .3, -1))
    aim(r, 'UpperArm_L', (.35, .85, -.6)); aim(r, 'Forearm_L', (.05, -.2, -1)); fist(r, 'L')
    aim(r, 'UpperArm_R', (-.35, -.6, -.7)); aim(r, 'Forearm_R', (.2, -.75, .6)); fist(r, 'R')


POSES = dict(guard=guard, punch=punch, kick=kick, crouch=crouch, cast=cast, run=run)


def build():
    s, cam = setup()
    k = rewind(neutral=True)
    B = skeleton()
    LEG.update(B); LEG['Hips'] = (V((0, 0, 1.08)), V((0, 0, .9)), None)
    rig = make_armature(B)
    for ob in list(k.col.objects): bind(ob, rig, B)
    return s, cam, k, rig


def game_mesh(k, rig, smooth_level=0):
    """One joined, skinned mesh with plain materials that carry their two toon colours."""
    dg = bpy.context.evaluated_depsgraph_get
    parts = []
    for ob in list(k.col.objects):
        for m in list(ob.modifiers):
            if m.type == 'ARMATURE': ob.modifiers.remove(m)
            elif m.type == 'SUBSURF': m.levels = smooth_level
        if len(ob.data.polygons) > 60 and not any(w in ob.name for w in ('eye', 'brow', 'iris', 'mouth', 'pupil')):
            d = ob.modifiers.new('lighten', 'DECIMATE'); d.ratio = .45  # before the outline, so both get lighter
            with bpy.context.temp_override(object=ob, active_object=ob):
                bpy.ops.object.modifier_move_to_index(modifier=d.name, index=next((i for i, m in enumerate(ob.modifiers) if m.type == 'SOLIDIFY'), len(ob.modifiers) - 1))
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg()), preserve_all_data_layers=True, depsgraph=dg())
        ob.modifiers.clear(); ob.data = me; parts.append(ob)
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
    return ob


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    s, cam, k, rig = build()
    if args[0] == 'test':
        out = os.path.join(HERE, 'renders', 'rig'); os.makedirs(out, exist_ok=True)
        want = args[1:] or ['neutral', *POSES]
        for n in want:
            reset(rig)
            if n in POSES: POSES[n](rig)
            for v, a in (('front', .45), ('side', pi / 2), ('back', pi + .5)) if n != 'neutral' else (('front', 0), ('side', pi / 2), ('back', pi)):
                shoot(s, cam, f'{out}/{n}-{v}.png', (0, 0, .95), a, 9, 100, (600, 700), .3)
        reset(rig)
    elif args[0] == 'close':
        out = os.path.join(HERE, 'renders', 'rig'); os.makedirs(out, exist_ok=True)
        for n, part, a in (('punch', 'UpperArm_R', -.7), ('punch', 'Hips', 2.4), ('kick', 'Hips', .5), ('cast', 'UpperArm_R', .2), ('crouch', 'Shin_L', 1.2), ('guard', 'Hand_L', .4)):
            reset(rig); POSES[n](rig)
            shoot(s, cam, f'{out}/close-{n}-{part}.png', rig.pose.bones[part].head, a, 3.2, 100, (600, 600), .3)
    else:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'rewind_rig.blend'))
        ob = game_mesh(k, rig)
        ob.data.calc_loop_triangles()
        for o in list(bpy.data.objects):
            if o not in (ob, rig): bpy.data.objects.remove(o)
        bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'rewind.glb'), export_extras=True, export_animations=False, export_yup=True)
        loose = sum(1 for v in ob.data.vertices if not v.groups)
        print('GAME', dict(tris=len(ob.data.loop_triangles), verts=len(ob.data.vertices), mats=len(ob.data.materials), bones=len(rig.data.bones),
                           unweighted=loose, most_bones=max(len(v.groups) for v in ob.data.vertices), size=os.path.getsize(os.path.join(HERE, 'rewind.glb'))))
    print('OK')
