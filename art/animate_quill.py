"""Animates Quill and exports the game model.
Run: blender -b --python art/animate_quill.py -- sheet Run Dodge   (frame-by-frame check, into art/renders/quill/anim)
     blender -b --python art/animate_quill.py -- faces | check | export   (export writes public/models/quill.glb)
Clip names, lengths and hit frames are the same as Rewind's, so the fight rules do not care who is on screen.
The body is posed as in animate_rewind.py. The staff has its own track, and both arms are fitted to it on every frame.
What a blow does to the body comes from moves.py; there the staff finds its own way round the body."""
import bpy, sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import animate_rewind as ar, rig_rewind as rr, moves, faces, quill_redesign as qd, rewind_redesign as rd
from build_fighters import setup, shoot, HERE
from kit import V
from mathutils import Matrix, Quaternion
sin, cos, pi, rad = math.sin, math.cos, math.pi, math.radians
smooth = rr.smooth
S = ar.SIZE

# Side-on, brush towards the opponent. Reactions end here too.
GUARD = dict(hips=(0, .01, -.10), yaw=-42, pitch=2, spine=(6, 12, 0), head=(0, 0), fl=(.10, -.26, .095, 6, 0), fr=(-.13, .25, .105, -60, 8),
             kl=(.15, -1, 0), kr=(-.8, -1, 0), hl=(-.14, -.30, 1.02), hr=(-.21, .14, .94), pl=(.7, .2, -.9), pr=(-.7, .6, -.6), curl=.92)
ar.GUARD.clear(); ar.GUARD.update(GUARD)
# Real metres. r: right hand; a, e: where the brush points, turned to their left and raised, in degrees (e > 90 goes over the back);
# slide: staff pushed through the hand; l: left hand along the staff; w: 1 = left hand on the staff, 0 = free at `free`, pointing `fd`.
STAFF = dict(r=(-.23, .17, 1.03), a=7, e=11, slide=-.15, l=.50, w=1, free=(.36, -.22, 1.05), fd=(.1, -1, -.1), pr=(-.7, .6, -.6), pl=(.7, .2, -.9), open=.92)
UNDER = dict(r=(-.33, .20, .87), a=8, e=223, slide=0, w=0, open=.22)      # dragged behind, brush on the ground


def way(a, e): return V((sin(rad(a)) * cos(rad(e)), -cos(rad(a)) * cos(rad(e)), sin(rad(e))))
def turned(deg, x, y, z): a = rad(deg); return (x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), z)


class Clip:
    def __init__(self, rig, name): self.rig, self.name, self.c, self.keys = rig, name, ar.Clip(rig, name), []

    def key(self, f, **o):
        st = {k: o.pop(k, v) for k, v in STAFF.items()}
        self.c.key(f, **o); self.keys.append((f, np.array([x for k in STAFF for x in (st[k] if isinstance(st[k], tuple) else (st[k],))], float)))

    def at(self, f):
        """The staff's track: a smooth curve through the keys that never swings past them."""
        K = self.keys; i = max(0, min(len(K) - 2, next((i for i in range(len(K) - 1) if f <= K[i + 1][0]), len(K) - 2)))
        (t0, x0), (t1, x1) = K[i], K[i + 1]; h = t1 - t0; u = (f - t0) / h; d = (x1 - x0) / h
        def slope(j):
            if j in (0, len(K) - 1): return d * 0
            a = (K[j][1] - K[j-1][1]) / (K[j][0] - K[j-1][0]); b = (K[j+1][1] - K[j][1]) / (K[j+1][0] - K[j][0])
            with np.errstate(divide='ignore', invalid='ignore'): m = np.where(a * b > 0, 2 * a * b / (a + b), 0)
            return m
        v = (2*u**3 - 3*u*u + 1) * x0 + (u**3 - 2*u*u + u) * h * slope(i) + (-2*u**3 + 3*u*u) * x1 + (u**3 - u*u) * h * slope(i + 1)
        out, n = {}, 0
        for k, q in STAFF.items():
            m = len(q) if isinstance(q, tuple) else 1; out[k] = V(v[n:n + m]) if m > 1 else float(v[n]); n += m
        return out


# What another fighter with a pole changes (see animate_toll.py).
FIST, PALM = .92, .083                                                    # how far the fingers close, and wrist to grip
def underhand(p): return cos(rad(p['e'])) < -.3 and p['w'] < .5
def settle(rig, p): pass                                                  # last say on where the staff goes in a frame
HANGING = 'Slips'
LARGE = 1.                                                                # how much bigger the finished fighter is than the drawing
REACH = WRIST = None                                                      # the free hand: closest to its shoulder, and how far it bends from the forearm
BEHIND = 0.                                                               # how much the staff would rather trail behind during a blow
BELL = None                                                               # (distance along the pole, hanging length, radius)
LOOPING = ('Run', 'Sprint', 'RunIn', 'Walk', 'StepF', 'StepS', 'Idle', 'Rest')
ARMS = [f'{b}_{s}' for s in 'LR' for b in ('Shoulder', 'UpperArm', 'Forearm', 'Hand', 'Fingers1', 'Fingers2', 'Thumb')]
def curves(name): return bpy.data.actions[name].layers[0].strips[0].channelbags[0].fcurves
def bone_of(fc): return fc.data_path.split('"')[1]
def ease_shoulder(rig, s, point):
    """The shoulder follows a hand that reaches far."""
    b = rig.pose.bones[f'Shoulder_{s}']; d = V(point) - b.tail; over = max(0, min(1, (d.length - .40) / .2))
    if over: rr.aim(rig, f'Shoulder_{s}', (b.tail - b.head).normalized().lerp(d.normalized(), .42 * over))


class Keyer:
    def __init__(self, rig): self.rig, self.last = rig, {}
    def put(self, f, names, place=()):
        for n in names:
            b = self.rig.pose.bones[n]; q = b.matrix_basis.to_quaternion()
            if n in self.last: q.make_compatible(self.last[n])
            b.rotation_quaternion = self.last[n] = q; b.keyframe_insert('rotation_quaternion', frame=f)
        for n in place: self.rig.pose.bones[n].keyframe_insert('location', frame=f)


def frames(name, step):
    ks = {round(p.co.x) for fc in curves(name) for p in fc.keyframe_points}; end = max(ks); return sorted(set(range(0, end + 1, step)) | {end})


class Follow:
    """Directions with no single right answer (where an elbow points, how a wrist rolls round the staff) start from the last frame and turn at a limited speed."""
    def __init__(self, most): self.most, self.was = rad(most), {}

    def __call__(self, key, axis, want):
        a = V(axis).normalized(); w = V(want); w = w - a * w.dot(a); old = self.was.get(key)
        if old is not None: old = old - a * old.dot(a)
        if old is None or old.length < .05: out = w.normalized()
        else:
            old.normalize(); t = old.angle(w) if w.length > 1e-4 else 0; k = min(1, w.length / .5)      # nearly undecided: barely moves
            t = min(t * k, self.most); out = Quaternion(a * (1 if old.cross(w).dot(a) >= 0 else -1), t) @ old if t > 1e-5 else old
        self.was[key] = out; return out


def hold(rig, s, point, along, pole, follow, k=None):
    """Closes a hand round the staff; like quill_redesign.grip, but steady from frame to frame."""
    k = FIST if k is None else k
    m = V if s == 'L' else qd.flip; rest = qd.basis((0, -1, 0), m(qd.D_L)); g = m(qd.GRIP); a = qd.head(rig, f'UpperArm_{s}'); point = V(point)
    roll = follow.was.get('roll' + s) or point - a
    for _ in range(4):
        M = qd.basis(along, roll) @ rest.transposed(); wrist = point - M @ g
        qd.ik(rig, f'UpperArm_{s}', f'Forearm_{s}', wrist, follow.was.get('elbow' + s) or pole)
        want = qd.head(rig, f'Hand_{s}') - qd.head(rig, f'Forearm_{s}'); keep = follow.was.get('roll' + s); roll = follow('roll' + s, along, want)
        if _ < 3: follow.was['roll' + s] = keep
    M = qd.basis(along, roll) @ rest.transposed(); wrist = point - M @ g
    qd.ik(rig, f'UpperArm_{s}', f'Forearm_{s}', wrist, follow('elbow' + s, wrist - a, pole)); qd.orient(rig, f'Hand_{s}', M); rr.fist(rig, s, k)


def loosen(rig):
    """Opens the right hand. Changing the frame brings back the curl keyed so far, and closing the hand again would add to it."""
    for n in ('Fingers1_R', 'Fingers2_R'): rig.pose.bones[n].matrix_basis.identity()
    qd.upd()


def bake(clip, step=2):
    """Puts both arms on the staff, frame by frame."""
    rig, name = clip.rig, clip.name; cv = curves(name)
    fs = frames(name, step)
    for fc in [c for c in cv if bone_of(c) in ARMS]: cv.remove(fc)
    K = Keyer(rig); sc = bpy.context.scene; room = clear(clip, fs); follow = Follow(17 * step); todo = list(zip(fs, room)); loop = name in LOOPING
    for nth, (f, (off, turn)) in enumerate(todo * 2 if loop else todo):      # a loop goes round once first, so its end meets its start
        for n in ARMS + ['Staff', 'GripL', HANGING]: rig.pose.bones[n].matrix_basis.identity()
        sc.frame_set(f); loosen(rig); p = clip.at(f); settle(rig, p); p['r'] = p['r'] + V(off); p['a'] += turn[0]; p['e'] += turn[1]; d = way(p['a'], p['e'])
        under = underhand(p)
        ease_shoulder(rig, 'R', p['r']); hold(rig, 'R', p['r'], -d if under else d, p['pr'], follow)
        if under: rr.aim(rig, 'Staff', V((d.y, -d.x, 0)) + d)
        rr.aim(rig, 'Staff', d); b = rig.pose.bones['Staff']; m = b.matrix.copy(); m.translation = p['r'] + d * p['slide']; b.matrix = m; qd.upd()
        # left hand: its place on the staff, its free place, and anything between
        spot = p['r'] + d * p['l']; ease_shoulder(rig, 'L', p['free'].lerp(spot, p['w']))
        hold(rig, 'L', spot, d, p['pl'], follow); H = rig.pose.bones['Hand_L']; on = H.matrix.copy()
        g = rig.pose.bones['GripL']; g.matrix = on; qd.upd()
        m = V; hd = p['fd'].normalized(); up = V((0, 0, 1)) if abs(hd.z) < .8 else V((0, -1, 0))
        rest = rig.data.bones['Hand_L'].matrix_local.to_3x3()
        for n in ('UpperArm_L', 'Forearm_L', 'Hand_L', 'Fingers1_L', 'Fingers2_L'): rig.pose.bones[n].matrix_basis.identity()
        qd.upd(); w = smooth(p['w']); target = p['free'].lerp(on.translation, w)
        if REACH:
            a = qd.head(rig, 'UpperArm_L'); o = target - a; target = a + o.normalized() * max(o.length, REACH + (o.length - REACH) * w)
        qd.ik(rig, 'UpperArm_L', 'Forearm_L', target, follow('free', target - qd.head(rig, 'UpperArm_L'), p['pl']))
        if WRIST:
            arm = (qd.head(rig, 'Hand_L') - qd.head(rig, 'Forearm_L')).normalized(); t = arm.angle(hd)
            if t > rad(WRIST): hd = arm.slerp(hd, rad(WRIST) / t)
        rr.aim(rig, 'Hand_L', hd)
        q = rig.pose.bones['Hand_L'].matrix.to_quaternion().slerp(on.to_quaternion(), w).to_matrix().to_4x4(); q.translation = qd.head(rig, 'Hand_L'); H.matrix = q; qd.upd()
        rr.fist(rig, 'L', p['open'] * (1 - w) + FIST * w)
        # the weight of the left hand's hold is carried by the size of its marker
        if loop and nth < len(todo): continue
        K.put(f, ARMS + ['Staff', 'GripL'], ['Staff', 'GripL']); g.scale = (max(.01, w),) * 3; g.keyframe_insert('scale', frame=f); g.scale = (1, 1, 1)


# ---- blows: the arms fall where the blow throws them, and the staff keeps out of the body
_dirs = np.array([way(a, e) for e in range(-85, 90, 10) for a in range(0, 360, 12)])
STEADY = 9                                                                # how reluctantly it turns
TIDY = 2                                                                  # passes of smoothing over a blow's staff track
SPOTS = np.linspace(qd.BUTT, qd.TOP + .34, 20)
BODY = [('Hips', 'Hips', .17), ('Spine', 'Spine', .15), ('Chest', 'Chest', .17), ('Neck', 'Head', .15)] + [(f'{b}_{s}', f'{b}_{s}', r) for s in 'LR' for b, r in (('Thigh', .115), ('Shin', .09))] + [('UpperArm_L', 'Forearm_L', .06)]


def clash(rig, at, d, floor, slide=0.0, dirs=None, spare=0.0, parts=None):
    """How deep a staff held at `at` would cut into the body or the floor, for each direction."""
    D = _dirs if dirs is None else dirs; P = np.array(at).reshape(-1, 1, 3) + D[:, None] * (SPOTS + slide)[None, :, None]; out = np.zeros(len(D))
    for a, b, r in (BODY[:-1] if spare else BODY):  # planning comes before the arms are placed
        r += spare
        A, B_ = np.array(rig.pose.bones[a].head), np.array(rig.pose.bones[b].tail); ab = B_ - A
        t = np.clip(((P - A) @ ab) / (ab @ ab), 0, 1)[..., None]; x = np.clip(r - np.linalg.norm(P - A - t * ab, axis=-1), 0, None).sum(1); out += x
        if BELL:
            far, drop, wide = BELL; C = np.array(at).reshape(-1, 3) + D * (far + slide) - np.array([0, 0, drop]); t = np.clip((C - A) @ ab / (ab @ ab), 0, 1)[:, None]
            y = np.clip(r + wide - np.linalg.norm(C - A - t * ab, axis=-1), 0, None); out += y; x = x + y
        if parts is not None and x[0] > .02: parts.append(f'{a} {x[0]:.2f}')
    if floor: out += 1.5 * np.clip(.03 - P[..., 2], 0, None).sum(1)
    return out


_rng = np.random.default_rng(4)
_OFF = np.vstack([np.zeros(3)] + [_rng.normal(0, 1, (110, 3)) * k * .09 for k in (.35, .7, 1, 1.4)])
_TURN = np.vstack([np.zeros(2)] + [_rng.normal(0, 1, (110, 2)) * k * 11 for k in (.35, .7, 1, 1.4)])
size = lambda x: np.sqrt((x * x).sum(-1))


def best_path(cost, move):
    """The cheapest way through all frames: cost[frame][choice], move[choice][choice]."""
    total, back = cost[0], []
    for c in cost[1:]:
        m = total[:, None] + move; b = m.argmin(0); back.append(b); total = m[b, np.arange(len(b))] + c
    k = [int(total.argmin())]
    for b in reversed(back): k.append(int(b[k[-1]]))
    return k[::-1]


def clear(clip, fs):
    """Small shifts and turns, smooth over time, that keep a planned staff out of the body."""
    cost = []
    for f in fs:
        bpy.context.scene.frame_set(f); p = clip.at(f); settle(clip.rig, p)
        cost.append(clash(clip.rig, np.array(p['r']) + _OFF, None, False, p['slide'], np.array([way(p['a'] + a, p['e'] + e) for a, e in _TURN]), .03) * 20 + 4 * size(_OFF) + .02 * size(_TURN))
    k = best_path(cost, 60 * size(_OFF[:, None] - _OFF[None]) ** 2 + .003 * size(_TURN[:, None] - _TURN[None]) ** 2)
    P = np.hstack([_OFF, _TURN])[k]
    for _ in range(3): P[1:-1] = P[1:-1] * .5 + (P[:-2] + P[2:]) * .25
    return [(x[:3], x[3:]) for x in P]


def carry(rig, name, floor=True, step=2, want=(-10, 62)):
    fs = frames(name, step); K = Keyer(rig); sc = bpy.context.scene; cost = []; drop = [c for c in curves(name) if bone_of(c) in ('Hand_R', 'Fingers1_R', 'Fingers2_R')]
    for c in drop: curves(name).remove(c)
    for f in fs:
        for n in ('Hand_R', 'Fingers1_R', 'Fingers2_R', 'Staff', 'GripL', HANGING): rig.pose.bones[n].matrix_basis.identity()
        sc.frame_set(f); loosen(rig); hd = (qd.head(rig, 'Hand_R') - qd.head(rig, 'Forearm_R')).normalized(); at = qd.head(rig, 'Hand_R') + hd * PALM
        cost.append(clash(rig, at, None, floor, spare=.02) * 30 + .3 * np.abs(_dirs @ np.array(hd)) ** 2 + (0 if cost else 1 - _dirs @ np.array(way(*want))) + BEHIND * (1 - _dirs @ np.array(way(*want))))
    if name not in AIRBORNE and name != 'Down': cost[-1] += 2 * (1 - _dirs @ np.array(way(STAFF['a'], STAFF['e'])))  # back towards the opponent
    P = _dirs[best_path(cost, STEADY * (1 - _dirs @ _dirs.T))]
    for _ in range(TIDY): P[1:-1] = P[1:-1] * .5 + (P[:-2] + P[2:]) * .25; P /= np.linalg.norm(P, axis=1, keepdims=True)
    for f, d in zip(fs, P):
        for n in ('Hand_R', 'Fingers1_R', 'Fingers2_R', 'Staff', 'GripL', HANGING): rig.pose.bones[n].matrix_basis.identity()
        sc.frame_set(f); loosen(rig); hd = (qd.head(rig, 'Hand_R') - qd.head(rig, 'Forearm_R')).normalized(); m = qd.flip
        M = qd.basis(V(d), hd) @ qd.basis((0, -1, 0), m(qd.D_L)).transposed(); qd.orient(rig, 'Hand_R', M); rr.fist(rig, 'R', FIST)
        g = rig.pose.bones['GripL']; g.matrix = rig.pose.bones['Hand_L'].matrix.copy(); qd.upd()
        K.put(f, ['Hand_R', 'Fingers1_R', 'Fingers2_R', 'Staff', 'GripL'], ['Staff', 'GripL']); g.scale = (.01,) * 3; g.keyframe_insert('scale', frame=f); g.scale = (1, 1, 1)


# ------------------------------------------------------------- getting around
def skim(ph, side, front, back, duty, lift, off=40, wide=.075, strike=3):
    """One foot over a cycle, in real metres: a push along the ground, a long trail behind, then straight through to the front, just above the ground."""
    ph %= 1; flat = (.10, .45)
    if ph < duty: return ar.stride(ph, side, front, back, duty, 0, strike, off, flat, wide)
    t = (ph - duty) / (1 - duty); a = ar.stride(duty - 1e-6, side, front, back, duty, 0, strike, off, flat, wide); b = ar.stride(0, side, front, back, duty, 0, strike, off, flat, wide)
    v = (back - front) / duty * (1 - duty) / S; k = smooth((t - .16) / .62)
    y = a[1] + (b[1] - a[1]) * k + v * .35 * (t * (1 - t) ** 9 - (1 - t) * t ** 9)
    return (side * wide / S, y, a[2] + (b[2] - a[2]) * smooth(t * 1.3) + lift / S * sin(pi * t) ** .8, 0, a[4] + (b[4] - a[4]) * smooth((t - .1) / .7))


def go(rig, name, front, back, duty, lift, lean, drop, hip, chest, staff, N=36, bob=0, sway=.010, off=40, strike=3, wide=.075, foot=skim):
    """staff(w): the staff's track over the stride."""
    c = Clip(rig, name)
    for f in range(0, N + 1, 2):
        ph = f / N; w = 2 * pi * ph; sw = cos(w - .1); late = cos(w - .5)
        c.key(f, hips=(sway * cos(w - pi * duty), 0, drop + bob * cos(2 * (w - pi * duty))), yaw=-14 - hip * sw, roll=1.5 * cos(w - pi * duty), pitch=lean * .5, spine=(lean * .5, 10 + hip * sw + chest * late, -1.5 * cos(w - .8)), head=(1, 0),
              fl=foot(ph, 1, front, back, duty, lift, off, wide, strike), fr=foot(ph + .5, -1, front, back, duty, lift, off, wide, strike), kl=(.08, -1, .1), kr=(-.08, -1, .1), toes=.8, **staff(w))
    bake(c)


# Metres per cycle is (back - front) / duty; GAIT in src/components/arena/fighters.ts must match.
def glide(rig):
    go(rig, 'Run', -.58, .50, .22, .030, 9, -.175, 9, 4, lambda w: {**UNDER, 'r': (-.335, .20 + .020 * cos(w - .7), .868 + .006 * sin(2 * w)), 'free': (.335 + .02 * sin(w), -.36 - .07 * cos(w - .6), 1.03 + .025 * sin(w - .4)), 'fd': (.12, -1, .05 + .15 * sin(w - .9))}, N=48)


def rush(rig):  # sprint: lower and longer, the free arm swept back
    go(rig, 'Sprint', -.60, .50, .18, .045, 26, -.205, 11, 6, lambda w: {**UNDER, 'r': (-.345, .13 + .025 * cos(w - .7), .80), 'e': 219, 'free': (.40, .20 + .06 * cos(w - .6), .93 + .02 * sin(w)), 'fd': (.25, 1, -.35), 'pl': (.6, .3, .6)}, N=48, off=46)


def glide_in(rig):  # closing in, brush first
    go(rig, 'RunIn', -.58, .50, .22, .030, 8, -.175, 7, 3, lambda w: dict(r=(-.22, .12 + .015 * cos(w - .7), 1.0 + .008 * sin(2 * w)), e=9 + 2 * sin(w - .6)), N=48)


def walk(rig):  # unhurried and level, the staff upright beside them
    def foot(ph, side, front, back, duty, lift, off, wide, strike): return ar.stride(ph, side, front, back, duty, lift, strike, off, (.14, .55), wide)
    go(rig, 'Walk', -.46, .40, .58, .030, 2, -.055, 6, 4, lambda w: dict(r=(-.335, -.10 + .035 * cos(w - .5), 1.12), a=0, e=96 + 4 * cos(w - .7), slide=-.02, w=0, free=(.255, -.02 - .11 * cos(w + pi - .5), .88 + .01 * sin(2 * w)), fd=(-.05, -.35 + .2 * cos(w), -1), pl=(.5, 1, .1), open=.35),
       bob=.003, foot=foot, off=34, strike=10, wide=.065)


def steps(rig, name, dx, dy):
    c = Clip(rig, name); N = 24
    def foot(ph, x0, y0, yaw):
        ph %= 1; A = .28 if dy else .24
        if ph < .55: k = 1 - 2 * ph / .55; up = 0
        else: t = (ph - .55) / .45; k = -1 + 2 * smooth(t); up = sin(pi * t)
        return (x0 + dx * A * k, y0 + dy * A * k, .095 + .045 * up, yaw, 8 * up)
    for f in range(0, N + 1, 2):
        w = 2 * pi * f / N; q = sin(w - .5)
        c.key(f, hips=(dx * .03, dy * .03, -.120), yaw=-38, spine=(7, 10 + 3 * sin(w), 2 * dx + q), fl=foot(f / N, .11, -.20, 6), fr=foot(f / N + .5, -.14, .20, -54), r=(-.22 + .008 * q, .15 + .015 * q, 1.02), e=11 + 2 * q, a=7 + 2 * sin(w - .9))
    bake(c)


def step_f(rig): steps(rig, 'StepF', 0, -1)
def step_s(rig): steps(rig, 'StepS', 1, 0)


def idle(rig):  # the brush never stops moving, like someone about to write
    for n in ('Idle',):
        c = Clip(rig, n)
        for f in range(0, 97, 12):
            a = 2 * pi * f / 96; b = sin(a); d = sin(a - .8)
            c.key(f, hips=(.005 * b, .01, -.105 + .010 * b), spine=(6 - 1.5 * b, 12, 0), head=(1 + d, 0), r=(-.23, .17, 1.020 + .012 * d), e=11 + 2.5 * sin(a - 1.4), a=7 + 2.5 * cos(a - 1.4))
        bake(c)


def rest(rig):  # weight on one leg, staff planted, free hand on the sash
    c = Clip(rig, 'Rest')
    for f in range(0, 97, 12):
        a = 2 * pi * f / 96; b = sin(a); d = sin(a - .8)
        c.key(f, hips=(-.011 + .003 * b, 0, -.018 + .003 * b), yaw=14, pitch=0, spine=(-1.4 * b, -10, 2), head=(1 + .8 * d, 0), fl=(.11, -.078, .095, 14, 0), fr=(-.096, .05, .095, -32, 0),
              r=(-.345, -.175, 1.150), a=0, e=91, slide=-.075, w=0, free=(.255, -.110, 1.020 + .004 * b), fd=(-.55, -.50, -.62), pl=(1, .55, -.3), pr=(-1, .4, -.6), open=.45)
    bake(c)


def spin(rig):
    """21 ticks. The game turns the whole body once round; here they rise onto one foot, open out, and sink back into the guard."""
    c = Clip(rig, 'Dodge')
    c.key(0, hips=(-.02, .02, -.17), yaw=-34, spine=(8, 6, 0), fl=(.10, -.20, .12, 6, 14), fr=(-.10, .16, .10, -40, 6), r=(-.25, -.10, 1.05), a=-30, e=8, slide=-.15, w=0, free=(.38, -.22, 1.10), fd=(.4, -.8, .1), open=.4)
    out = dict(fl=(.05, .24, .44, 10, 46), kl=(.75, -.5, .3), curl=.92, w=0, pl=(.4, .6, -.7), pr=(-.6, .4, -.6), open=.15)
    c.key(4, hips=(-.045, .0, -.05), yaw=-22, pitch=-3, spine=(-3, -10, 4), fr=(-.045, .00, .125, -26, 26), r=(-.34, -.30, 1.12), a=-78, e=4, slide=.10, free=(.50, .02, 1.22), fd=(.85, .2, .35), **out)
    c.key(12, hips=(-.045, .0, -.025), yaw=-16, pitch=-4, spine=(-6, -14, 5), fr=(-.045, .00, .145, -20, 34), r=(-.36, -.31, 1.14), a=-86, e=2, slide=.14, free=(.54, .10, 1.28), fd=(.85, .35, .35), **out)
    c.key(17, hips=(-.02, .0, -.14), yaw=-34, spine=(6, 4, 0), fl=(.11, -.14, .20, 6, 20), fr=(-.10, .14, .10, -44, 8), r=(-.32, -.24, 1.14), a=-30, e=72, slide=-.05, w=0, free=(.38, -.24, 1.14), fd=(.3, -.9, .1), open=.4)
    c.key(21, hips=(0, .01, -.13), spine=(8, 12, 0), w=0, open=.6)
    bake(c, 1)


def jump(rig):
    """0-5 winds up; then the game picks the frame from how fast the body rises: 10 leaving the ground, 18 the top, 30 falling. One long leg, one folded: they hang like a brushstroke."""
    c = Clip(rig, 'Jump'); u = {**UNDER, 'e': 206, 'pl': (.6, .7, -.4)}
    c.key(0, hips=(0, 0, -.16), yaw=-16, pitch=5, spine=(12, 6, 0), **{**u, 'r': (-.36, .08, .90), 'free': (.36, -.14, .92), 'fd': (.3, -.6, -.7)})
    c.key(5, hips=(0, .04, -.32), yaw=-18, pitch=14, spine=(26, 6, 0), head=(-8, 0), fl=(.10, -.14, .095, 6, 0), fr=(-.11, .16, .11, -20, 14), **{**u, 'r': (-.38, .18, .78), 'e': 199, 'free': (.38, .10, .80), 'fd': (.3, .5, -.8)})
    c.key(7, hips=(0, .0, -.12), yaw=-17, pitch=8, spine=(12, 5, 0), head=(-6, 0), fl=(.09, -.04, .13, 6, 36), fr=(-.09, .16, .16, -14, 40), **{**u, 'r': (-.39, .10, .92), 'e': 203, 'free': (.42, -.06, .92), 'fd': (.5, -.2, -.6)})
    c.key(10, hips=(0, -.03, .04), yaw=-16, pitch=-2, spine=(-6, 6, 0), head=(-6, 0), fl=(.08, .02, .18, 6, 60), fr=(-.08, .20, .20, -10, 64), **{**u, 'r': (-.40, -.02, 1.05), 'e': 210, 'free': (.44, -.26, 1.20), 'fd': (.6, -.6, .3)})
    c.key(14, hips=(0, -.02, .04), yaw=-18, pitch=0, spine=(-2, 6, 0), fl=(.09, -.24, .46, 6, 30), fr=(-.09, .30, .24, -8, 62), kl=(.1, -1, .5), **{**u, 'r': (-.44, -.02, 1.12), 'e': 204, 'free': (.48, -.22, 1.36), 'fd': (.7, -.5, .3)})
    c.key(18, hips=(0, 0, .02), yaw=-20, pitch=2, spine=(4, 8, 0), fl=(.09, -.30, .54, 6, 26), fr=(-.09, .38, .28, -10, 64), kl=(.1, -1, .5), **{**u, 'r': (-.46, .02, 1.14), 'e': 196, 'free': (.50, -.16, 1.36), 'fd': (.8, -.4, .1)})
    c.key(24, hips=(0, 0, .0), yaw=-22, pitch=2, spine=(6, 8, 0), fl=(.10, -.26, .28, 6, 30), fr=(-.10, .24, .24, -16, 50), **{**u, 'r': (-.46, .04, 1.20), 'e': 190, 'free': (.50, -.14, 1.42), 'fd': (.8, -.3, .3)})
    c.key(30, hips=(0, 0, -.02), yaw=-24, pitch=2, spine=(8, 8, 0), fl=(.10, -.18, .13, 6, 26), fr=(-.12, .16, .17, -24, 30), **{**u, 'r': (-.45, .04, 1.24), 'e': 188, 'free': (.49, -.14, 1.44), 'fd': (.8, -.3, .4)})
    bake(c, 1)


def touch(rig):  # sinks without a sound, staff swept out behind
    c = Clip(rig, 'Touch'); feet = dict(fl=(.11, -.20, .095, 8, 0), fr=(-.13, .20, .105, -38, 8)); u = {**UNDER, 'pl': (.6, .7, -.4)}
    c.key(0, **feet, hips=(0, 0, -.10), yaw=-24, pitch=3, spine=(10, 8, 0), **{**u, 'r': (-.45, .04, 1.14), 'e': 190, 'free': (.49, -.16, 1.32), 'fd': (.8, -.3, .3)})
    c.key(4, **feet, hips=(0, .02, -.30), yaw=-26, pitch=9, spine=(22, 8, 0), head=(-6, 0), **{**u, 'r': (-.42, .12, .86), 'e': 198, 'free': (.44, -.26, .92), 'fd': (.6, -.6, -.2)})
    c.key(8, **feet, hips=(0, .02, -.22), yaw=-30, pitch=6, spine=(16, 10, 0), **{**u, 'r': (-.38, .12, .90), 'e': 204, 'free': (.38, -.26, .98), 'fd': (.3, -.8, -.2)})
    c.key(12, **feet, hips=(0, .01, -.12), yaw=-32, spine=(8, 10, 0), **{**u, 'r': (-.35, .14, .94), 'e': 212, 'free': (.33, -.24, 1.02)})
    bake(c)


def dive(rig):
    """40 ticks: 22 in the air, long and flat while the game turns them once round, then 18 of low sliding on one knee."""
    c = Clip(rig, 'Dive'); fly = dict(yaw=-10, loose_head=True, w=0, open=.15, pl=(.5, .6, -.5), pr=(-.5, .6, -.5))
    c.key(0, hips=(0, -.03, -.22), yaw=-18, pitch=14, spine=(20, 6, 0), fr=(-.12, .26, .13, -20, 30), **{**UNDER, 'r': (-.36, .10, .88), 'e': 205})
    c.key(6, **fly, hips=(0, -.02, .0), pitch=34, spine=(8, 0, 0), head=(-30, 0), fl=(.09, .22, .30, 4, 60), fr=(-.09, .46, .34, -4, 64), r=(-.40, -.16, 1.10), a=0, e=180, slide=-.25, free=(.44, -.34, 1.18), fd=(.7, -.7, .2))
    c.key(12, **fly, hips=(0, -.02, .02), pitch=48, spine=(4, 0, 0), head=(-38, 0), fl=(.10, .44, .50, 4, 62), fr=(-.10, .72, .62, -4, 64), r=(-.40, -.22, 1.06), a=0, e=176, slide=-.30, free=(.48, -.34, 1.12), fd=(.8, -.6, .1))
    c.key(18, **fly, hips=(0, -.02, -.10), pitch=26, spine=(12, 0, 0), head=(-24, 0), fl=(.11, -.10, .34, 6, 26), fr=(-.11, .50, .34, -8, 60), r=(-.42, -.02, 1.02), a=0, e=186, slide=-.15, free=(.46, -.26, 1.06), fd=(.7, -.6, 0))
    low = dict(yaw=-26, fl=(.11, -.46, .095, 6, 0), fr=(-.15, .42, .150, -30, 50), kr=(-.5, -.6, -.6), pl=(.6, .5, -.4))
    c.key(23, hips=(0, .02, -.36), pitch=10, spine=(18, 10, 0), head=(-4, 0), **low, **{**{k: v for k, v in UNDER.items()}, 'r': (-.38, .16, .74), 'e': 208, 'free': (.42, -.34, .80), 'fd': (.4, -.9, -.1)})
    c.key(31, hips=(0, .02, -.34), pitch=8, spine=(16, 10, 0), head=(-4, 0), **low, **{**UNDER, 'r': (-.37, .20, .76), 'e': 211, 'free': (.38, -.38, .86), 'fd': (.3, -1, 0)})
    c.key(40, hips=(0, .01, -.16), yaw=-34, spine=(9, 11, 0), **{**UNDER, 'r': (-.34, .16, .90), 'e': 214, 'free': (.34, -.28, 1.00)})
    bake(c, 1)


def vault(rig):
    """26: the staff is planted (the game holds its foot on the spot), the body swings up past it and settles on the terrace."""
    c = Clip(rig, 'Vault'); a = dict(a=0, e=78, w=0, open=.18, pl=(.6, .5, -.6), pr=(-.8, .4, -.4))
    c.key(0, hips=(0, .0, -.22), yaw=-18, pitch=8, spine=(16, 6, 0), r=(-.26, -.34, 1.18), slide=-.10, free=(.36, -.20, 1.02), **a)
    c.key(5, hips=(-.02, .0, -.10), yaw=-22, pitch=2, spine=(8, 4, 0), fl=(.09, -.10, .20, 6, 40), fr=(-.09, .12, .13, -14, 40), r=(-.24, -.32, 1.42), slide=-.35, free=(.42, -.16, 1.24), fd=(.7, -.5, .4), **a)
    c.key(11, hips=(-.03, .06, .02), yaw=-26, pitch=-22, spine=(16, 0, 4), fl=(.12, -.62, .74, 0, -10), fr=(-.05, -.40, .56, -10, 10), kl=(.1, -.3, 1), kr=(-.1, -.3, 1), r=(-.30, -.06, 1.24), slide=-.45, free=(.48, .02, 1.42), fd=(.8, -.2, .5), **a)
    c.key(17, hips=(-.02, .04, -.02), yaw=-22, pitch=-14, spine=(14, 2, 2), fl=(.12, -.50, .34, 4, -8), fr=(-.07, -.16, .30, -16, 20), r=(-.38, .16, 1.06), slide=-.40, free=(.50, -.08, 1.40), fd=(.8, -.3, .4), **a)
    c.key(22, hips=(0, .02, -.26), yaw=-26, pitch=6, spine=(18, 8, 0), fl=(.11, -.26, .095, 6, 0), fr=(-.13, .16, .11, -38, 10), **{**a, 'e': 50}, r=(-.34, .02, 1.04), slide=-.25, free=(.42, -.28, 1.08), fd=(.4, -.8, 0))
    c.key(26, hips=(0, .01, -.12), yaw=-38, w=0, e=20)
    bake(c, 1)


# --------------------------------------------------------------------- fighting
LUNGE = dict(fl=(.11, -.50, .095, 4, 0), fr=(-.13, .30, .150, -50, 34))


def light1(rig):  # 8: a straight thrust, sliding through the front hand
    c = Clip(rig, 'Light1'); c.key(0)
    c.key(4, hips=(-.01, .06, -.14), yaw=-52, spine=(7, 8, 0), r=(-.29, .34, 1.06), a=8, e=8, l=.62)
    c.key(8, hips=(.02, -.18, -.17), yaw=-18, pitch=5, spine=(7, 22, 0), **LUNGE, r=(-.15, -.24, 1.16), a=3, e=5, l=.30, slide=-.08)
    c.key(11, hips=(.02, -.20, -.175), yaw=-14, pitch=5, spine=(7, 24, 0), **LUNGE, r=(-.14, -.27, 1.16), a=2, e=4, l=.28, slide=-.08)
    c.key(17, hips=(.01, -.10, -.13), yaw=-32, spine=(6, 16, 0), fl=(.10, -.38, .10, 6, 0), fr=(-.13, .26, .12, -56, 16), r=(-.21, .02, 1.08), a=5, e=9, l=.44)
    c.key(24); return c


def light2(rig):  # 8: a flat stroke from right to left
    c = Clip(rig, 'Light2'); c.key(0)
    c.key(4, hips=(-.02, .04, -.16), yaw=-70, spine=(7, -14, 0), r=(-.20, .10, 1.08), a=-62, e=6, l=.34, slide=-.25)
    hit = dict(fl=(.12, -.42, .095, 14, 0), fr=(-.13, .26, .15, -30, 34), l=.34, slide=-.12)
    c.key(8, hips=(.02, -.18, -.17), yaw=0, pitch=5, spine=(8, 14, 0), **hit, r=(-.12, -.24, 1.12), a=-6, e=1)
    c.key(11, hips=(.03, -.20, -.175), yaw=30, pitch=5, spine=(8, 26, 0), **hit, r=(-.02, -.27, 1.08), a=50, e=-3)
    c.key(17, hips=(.01, -.10, -.14), yaw=8, spine=(7, 18, 0), fl=(.11, -.36, .10, 10, 0), fr=(-.13, .24, .12, -44, 18), r=(-.14, -.08, 1.05), a=36, e=4, l=.40)
    c.key(24); return c


def light3(rig):  # 11: a whole turn behind the brush
    c = Clip(rig, 'Light3'); c.key(0)
    def t(f, yaw, a, z, o, lift=0):
        fl, fr = turned(yaw, .11, -.16, .10 + lift), turned(yaw, -.11, .16, .11)
        c.key(f, yaw=yaw, loose_head=True, spine=(8, 16, 0), hips=o, fl=(*fl, yaw + 6, 10), fr=(*fr, yaw - 40, 14), kl=turned(yaw, .15, -1, 0), kr=turned(yaw, -.5, -1, 0),
              r=turned(yaw + 18, -.16, -.24, z), a=a, e=3, l=.34, slide=-.18, pl=turned(yaw, .7, .2, -.9), pr=turned(yaw, -.7, .6, -.6))
    c.key(3, hips=(-.02, .04, -.22), yaw=-74, spine=(10, -12, 0), r=(-.20, .10, 1.02), a=-66, e=0, l=.34, slide=-.25)
    t(5, 36, 40, 1.04, (0, .02, -.20)); t(7, 140, 150, 1.06, (0, -.02, -.18), .03); t(9, 240, 262, 1.08, (0, -.08, -.18), .03)
    hit = dict(pitch=5, loose_head=True, fl=(.12, -.44, .095, 14, 0), fr=(-.13, .24, .16, -28, 38), l=.34, slide=-.06)
    c.key(11, hips=(.02, -.18, -.20), yaw=346, spine=(8, 14, 0), head=(-4, 6), **hit, r=(-.12, -.26, 1.12), a=356, e=2)
    c.key(15, hips=(.03, -.20, -.21), yaw=392, spine=(8, 26, 0), head=(-4, -34), **hit, r=(.00, -.27, 1.06), a=424, e=2)
    c.key(24, hips=(.01, -.10, -.15), yaw=350, spine=(7, 18, 0), head=(-2, -6), loose_head=True, fl=(.11, -.34, .10, 10, 0), fr=(-.13, .24, .12, -48, 16), r=(-.16, -.02, 1.05), a=390, e=6, l=.42)
    c.key(35, yaw=318, loose_head=True, head=(-5, 27), a=367); return c


def heavy(rig):  # 26, 5, 20: raised overhead like a full brush, then one long falling stroke
    c = Clip(rig, 'Heavy'); c.key(0)
    c.key(10, hips=(-.02, .08, -.10), yaw=-50, spine=(0, 0, 0), r=(-.25, .06, 1.24), a=0, e=92, l=.34, slide=-.10, pr=(-1, .2, -.5))
    c.key(20, hips=(-.03, .13, -.07), yaw=-58, pitch=-4, spine=(-12, -4, 0), fl=(.10, -.24, .12, 6, -10), r=(-.24, .06, 1.54), a=0, e=146, l=.26, slide=.05, pr=(-1, .1, -.2), pl=(.8, -.4, -.4))
    c.key(23, hips=(-.01, -.04, -.10), yaw=-34, pitch=2, spine=(-4, 6, 0), fl=(.11, -.40, .16, 6, -6), fr=(-.12, .28, .14, -50, 24), r=(-.22, -.14, 1.50), a=0, e=88, l=.28, slide=.12, pr=(-1, .1, -.3), pl=(.8, -.4, -.4))
    low = dict(fl=(.12, -.60, .095, 8, 0), fr=(-.12, .32, .180, -24, 46), l=.36, slide=.16)
    c.key(26, hips=(.03, -.32, -.22), yaw=2, pitch=10, spine=(14, 18, 0), **low, r=(-.13, -.44, 1.06), a=2, e=-4)
    c.key(31, hips=(.04, -.36, -.26), yaw=12, pitch=12, spine=(18, 20, 0), **low, r=(-.10, -.46, .94), a=6, e=-26)
    c.key(41, hips=(.02, -.20, -.19), yaw=-14, pitch=6, spine=(12, 16, 0), fl=(.11, -.44, .095, 8, 0), fr=(-.13, .26, .14, -44, 24), r=(-.18, -.14, .98), a=6, e=-6, l=.42, slide=0)
    c.key(51); return c


def launch(rig):  # 9, 5, 24: scoops from the ground to the sky
    c = Clip(rig, 'Launch'); c.key(0)
    c.key(5, hips=(-.01, .04, -.34), yaw=-54, pitch=12, spine=(20, -4, 0), r=(-.27, .06, .80), a=-14, e=-30, l=.36, slide=-.12)
    c.key(9, hips=(.02, -.14, -.08), yaw=-14, pitch=2, spine=(2, 16, 0), fl=(.11, -.34, .095, 8, 0), fr=(-.12, .22, .17, -34, 40), r=(-.15, -.30, 1.16), a=0, e=36, l=.34, slide=-.02)
    c.key(14, hips=(.02, -.16, .02), yaw=2, pitch=-6, spine=(-10, 18, 0), head=(-10, 0), fl=(.11, -.28, .15, 10, 34), fr=(-.11, .14, .20, -24, 48), r=(-.29, -.32, 1.38), a=8, e=78, l=.30, slide=.05, pr=(-1, 0, -.5))
    c.key(19, hips=(.01, -.10, -.08), yaw=-14, pitch=-2, spine=(-2, 16, 0), fl=(.11, -.29, .11, 9, 12), fr=(-.12, .20, .15, -38, 30), r=(-.29, -.14, 1.22), a=6, e=62, l=.36)
    c.key(25, hips=(.01, -.06, -.14), yaw=-26, spine=(6, 14, 0), fl=(.11, -.30, .095, 8, 0), fr=(-.13, .24, .11, -50, 12), r=(-.27, .02, 1.10), a=5, e=38, l=.42)
    c.key(38); return c


FLOAT = dict(hips=(0, 0, 0), yaw=-24, spine=(8, 10, 0), fl=(.10, -.10, .26, 6, 46), fr=(-.11, .24, .24, -14, 58))


def air1(rig):  # 10, 4, 14
    c = Clip(rig, 'Air1'); c.key(0, **FLOAT)
    c.key(6, **{**FLOAT, 'hips': (0, .06, .02), 'yaw': -48}, r=(-.27, .32, 1.16), a=8, e=0, l=.58)
    hit = dict(hips=(0, -.16, .05), yaw=-14, pitch=10, spine=(8, 22, 0), fl=(.10, -.30, .52, 6, 30), fr=(-.10, .50, .34, -10, 64), a=2, e=-3, l=.30, slide=-.12)
    c.key(10, **hit, r=(-.14, -.30, 1.18)); c.key(14, **hit, r=(-.13, -.33, 1.18)); c.key(28, **FLOAT); return c


def air2(rig):  # 9, 4, 14
    c = Clip(rig, 'Air2'); c.key(0, **FLOAT)
    c.key(5, **{**FLOAT, 'yaw': -68, 'spine': (6, -12, 0)}, r=(-.20, .10, 1.16), a=-60, e=14, l=.34, slide=-.22)
    legs = dict(fl=(.12, -.10, .44, 14, 40), fr=(-.10, .44, .36, -10, 64), l=.34, slide=-.14)
    c.key(9, hips=(0, -.12, .04), yaw=2, spine=(8, 16, 0), **legs, r=(-.12, -.26, 1.18), a=-4, e=0); c.key(13, hips=(0, -.14, .04), yaw=34, spine=(8, 26, 0), **legs, r=(-.01, -.27, 1.12), a=54, e=-8)
    c.key(27, **FLOAT); return c


def air3(rig):  # 13, 4, 18: the game adds the somersault, this brings the staff down at the end of it
    c = Clip(rig, 'Air3'); c.key(0, **FLOAT)
    tuck = dict(hips=(0, 0, 0), yaw=-10, pitch=8, spine=(34, 0, 0), head=(12, 0), loose_head=True, fl=(.11, -.20, .50, 4, 50), fr=(-.11, -.10, .50, -4, 54), r=(-.24, -.28, 1.14), a=0, l=.32, slide=-.10, pr=(-1, .2, -.4))
    c.key(4, **tuck, e=70); c.key(9, **tuck, e=96)
    low = dict(yaw=0, pitch=10, spine=(18, 14, 0), fl=(.11, -.16, .40, 6, 40), fr=(-.11, .46, .50, -8, 66), l=.34, slide=-.05)
    c.key(13, hips=(0, -.12, .04), **low, r=(-.13, -.42, 1.10), a=0, e=-14); c.key(17, hips=(0, -.14, .02), **low, r=(-.12, -.40, .98), a=2, e=-44)
    c.key(35, **{**FLOAT, 'hips': (0, 0, -.10), 'fl': (.10, -.16, .13, 6, 20), 'fr': (-.12, .18, .16, -26, 30)}); return c


def air4(rig):  # 12, 4, 14: one line from the heels to the tip of the brush
    c = Clip(rig, 'Air4'); c.key(0, **FLOAT)
    c.key(8, **{**FLOAT, 'yaw': -60, 'spine': (6, 0, 0)}, r=(-.28, .34, 1.16), a=8, e=2, l=.56)
    fly = dict(hips=(.01, -.20, .05), yaw=-6, pitch=30, spine=(4, 24, 0), fl=(.09, .42, .50, 6, 64), fr=(-.09, .62, .40, -4, 66), a=0, e=-2, l=.26, slide=.0)
    c.key(12, **fly, r=(-.12, -.56, 1.16)); c.key(16, **fly, r=(-.12, -.58, 1.14)); c.key(30, **FLOAT); return c


def chase(rig):  # 4, 28, 14: rides behind the brush like an arrow
    c = Clip(rig, 'Chase')
    c.key(0, hips=(0, 0, -.28), pitch=14, spine=(18, 8, 0), fr=(-.14, .30, .15, -30, 36))
    fly = dict(yaw=-24, pitch=46, spine=(4, 14, 0), fl=(.09, .56, .50, 0, 66), fr=(-.09, .82, .48, -6, 66), kl=(.2, -.6, -1), kr=(-.2, -.6, -1), a=2, e=2, l=.40, slide=-.10)
    c.key(4, **fly, hips=(0, -.06, -.04), r=(-.18, -.34, 1.02)); c.key(18, **fly, hips=(0, -.08, .0), r=(-.18, -.36, 1.05)); c.key(32, **fly, hips=(0, -.06, -.04), r=(-.18, -.34, 1.02))
    c.key(38, hips=(0, -.12, -.28), pitch=10, spine=(16, 10, 0), fl=(.11, -.42, .10, 6, -6), r=(-.21, .0, .98), a=5, e=4); c.key(46); return c


def chase_hit(rig):
    c = Clip(rig, 'ChaseHit'); a = dict(fl=(.12, -.40, .15, 8, 0), fr=(-.12, .44, .26, -10, 58), l=.32, slide=-.04)
    c.key(0, **{**a, 'hips': (.02, -.26, -.10), 'yaw': -6, 'pitch': 14, 'spine': (6, 22, 0), 'r': (-.13, -.48, 1.12), 'a': 0, 'e': 6})
    c.key(8, **{**a, 'hips': (.02, -.28, -.16), 'yaw': 14, 'pitch': 10, 'spine': (2, 26, 0), 'r': (-.10, -.42, 1.24), 'a': 14, 'e': 34}); c.key(18); return c


def parry(rig):  # 32, the first 12 turn blows aside: the staff stands across the body
    c = Clip(rig, 'Parry'); c.key(0, e=30)
    b = dict(yaw=-14, spine=(3, 10, 0), fl=(.12, -.28, .095, 8, 0), fr=(-.15, .24, .10, -46, 4), l=.44, slide=-.12, pr=(-1, .2, -.6), pl=(1, .1, -.6))
    c.key(2, **b, hips=(0, .0, -.15), r=(-.17, -.33, .98), a=60, e=64); c.key(12, **b, hips=(0, .0, -.16), r=(-.16, -.34, .98), a=62, e=62)
    c.key(20, hips=(0, .01, -.12), yaw=-32, r=(-.21, -.02, 1.02), a=24, e=34); c.key(32); return c


def parry_win(rig):  # the blow slides off and the brush whips round
    c = Clip(rig, 'ParryWin'); b = dict(l=.36, slide=-.15, fl=(.13, -.34, .095, 10, 0), fr=(-.15, .26, .11, -44, 10))
    c.key(0, **b, hips=(0, -.06, -.18), yaw=-10, spine=(5, 14, 0), r=(-.16, -.28, 1.10), a=40, e=48); c.key(9, **b, hips=(0, -.08, -.21), yaw=-52, spine=(6, -6, 0), r=(-.24, -.02, 1.12), a=-56, e=14); c.key(22); return c


def cast(rig):  # writes in the air: down, across, and a full stop
    c = Clip(rig, 'Cast'); b = dict(yaw=-16, w=0, slide=-.34, open=.1, pl=(.8, .3, -.6), pr=(-.9, .3, -.5), free=(.16, -.40, 1.26), fd=(-.15, -.35, 1))
    c.key(0); c.key(8, **b, spine=(-6, 4, 0), r=(-.27, -.30, 1.34), a=-26, e=52); c.key(14, **b, spine=(4, 8, 0), r=(-.24, -.40, 1.10), a=-10, e=-8)
    c.key(18, **b, spine=(0, -6, 0), r=(-.32, -.28, 1.18), a=-46, e=20); c.key(25, **b, spine=(2, 18, 0), r=(-.12, -.42, 1.22), a=38, e=20); c.key(30, **b, spine=(6, 12, 0), r=(-.20, -.50, 1.20), a=2, e=8)
    c.key(35, **b, spine=(6, 12, 0), r=(-.20, -.50, 1.20), a=2, e=8); c.key(46); return c


def script(rig):
    """210 ticks, only seen in the film of Cinder Script: the brush is dragged out behind, two whole turns write a ring round them, and it goes up over the head."""
    c = Clip(rig, 'Script'); c.key(0)
    low = dict(fl=(.17, -.44, .095, 10, 0), fr=(-.19, .40, .12, -48, 16), kr=(-.7, -.8, 0), pl=(.6, .3, -.7))
    drag = {**UNDER, 'free': (.34, -.46, 1.02), 'fd': (.1, -1, .15)}
    c.key(12, hips=(-.01, .05, -.24), yaw=-52, pitch=10, spine=(16, -6, 0), head=(-6, 0), **low, **{**drag, 'r': (-.40, .26, .80), 'e': 212})
    c.key(26, hips=(-.03, .11, -.36), yaw=-66, pitch=14, spine=(20, -16, 0), head=(-10, 0), **low, **{**drag, 'r': (-.42, .34, .74), 'e': 211})
    c.key(48, hips=(-.03, .13, -.38), yaw=-72, pitch=15, spine=(22, -20, 0), head=(-12, 0), **low, **{**drag, 'r': (-.42, .37, .73), 'e': 211, 'free': (.30, -.44, 1.08)})
    c.key(84, hips=(-.03, .14, -.39), yaw=-76, pitch=15, spine=(22, -24, 0), head=(-12, 0), **low, **{**drag, 'r': (-.42, .39, .73), 'e': 211, 'free': (.28, -.40, 1.10)})
    def t(f, yaw, z, e, o, lift=0, lean=10):                              # the brush leads, the hips follow, the feet step round under them
        fl, fr = turned(yaw - 14, .15, -.22, .10 + lift), turned(yaw - 34, -.15, .22, .11 + (.05 if not lift else 0))
        c.key(f, yaw=yaw, loose_head=True, spine=(lean, 20, 0), hips=o, fl=(*fl, yaw + 6, 10), fr=(*fr, yaw - 40, 18), kl=turned(yaw, .3, -1, 0), kr=turned(yaw, -.6, -1, 0),
              r=turned(yaw + 16, -.16, -.30, z), a=yaw + 34, e=e, l=.34, slide=-.10, pl=turned(yaw, .7, .2, -.9), pr=turned(yaw, -.7, .6, -.6))
    c.key(92, hips=(-.02, .06, -.32), yaw=-70, pitch=10, spine=(18, -14, 0), loose_head=True, fl=(.15, -.36, .10, 10, 0), fr=(-.17, .32, .12, -46, 14), r=(-.34, .10, .82), a=-88, e=-36, l=.32, slide=-.14)
    for i, (f, yaw) in enumerate(((98, 10), (104, 100), (110, 200), (115, 300), (120, 400), (125, 500), (130, 600), (136, 690))): t(f, yaw, .84 + .02 * (i % 2), -35 + 1.5 * i, (0, 0, -.27 + .012 * i), .05 * (i % 2))
    up = dict(kl=(.15, -1, .2), pr=(-1, .1, -.2), pl=(.8, -.4, -.4))
    c.key(148, hips=(-.03, .08, -.16), yaw=690, pitch=2, spine=(2, 0, 0), loose_head=True, head=(0, 20), fl=(.12, -.30, .11, 8, 0), fr=(-.13, .26, .12, -48, 14), r=(-.26, -.10, 1.34), a=722, e=60, l=.30, slide=0, **up)
    c.key(162, hips=(-.04, .13, -.05), yaw=664, pitch=-5, spine=(-12, -6, 0), loose_head=True, head=(4, 40), fl=(.10, -.22, .20, 6, 10), fr=(-.12, .20, .11, -52, 10), r=(-.24, .02, 1.56), a=720, e=118, l=.26, slide=.05, **up)
    top = dict(pitch=-6, loose_head=True, fr=(-.12, .20, .11, -52, 10), l=.26, slide=.06)
    c.key(176, hips=(-.045, .14, -.03), yaw=660, spine=(-15, -8, 0), head=(4, 44), fl=(.10, -.24, .30, 6, 22), r=(-.24, .05, 1.58), a=720, e=134, **top, **up)
    c.key(210, hips=(-.05, .16, -.03), yaw=656, spine=(-18, -10, 0), head=(4, 48), fl=(.10, -.25, .34, 6, 26), r=(-.24, .07, 1.58), a=720, e=142, **top, **up); return c


def stroke(rig):
    """84 ticks, down on 26: coils once more, leaves the ground, and the whole body falls behind the brush."""
    c = Clip(rig, 'Stroke'); up = dict(kl=(.15, -1, .2), pr=(-1, .1, -.2), pl=(.8, -.4, -.4), l=.26)
    c.key(0, hips=(-.05, .16, -.03), yaw=-64, pitch=-6, spine=(-18, -10, 0), head=(4, 0), fl=(.10, -.25, .34, 6, 26), fr=(-.12, .20, .11, -52, 10), r=(-.24, .07, 1.58), a=0, e=142, slide=.06, **up)
    c.key(9, hips=(-.05, .20, -.16), yaw=-66, pitch=-8, spine=(-20, -14, 0), head=(6, 0), fl=(.10, -.18, .30, 6, 20), fr=(-.13, .22, .10, -54, 6), r=(-.24, .12, 1.48), a=0, e=158, slide=.04, **up)
    c.key(16, hips=(-.02, -.10, .26), yaw=-40, pitch=-2, spine=(-14, 0, 0), head=(0, 0), fl=(.11, -.42, .62, 6, 10), fr=(-.12, .34, .42, -30, 56), r=(-.22, -.06, 1.90), a=0, e=128, slide=.10, **up)
    c.key(21, hips=(.0, -.34, .20), yaw=-16, pitch=8, spine=(4, 10, 0), head=(-2, 0), fl=(.12, -.74, .44, 6, -8), fr=(-.12, .22, .44, -20, 62), r=(-.20, -.50, 1.72), a=0, e=62, slide=.14, **up)
    low = dict(fl=(.15, -1.02, .095, 8, 0), fr=(-.15, .20, .16, -26, 46), l=.34, slide=.16)
    c.key(26, hips=(.03, -.58, -.30), yaw=8, pitch=16, spine=(22, 20, 0), head=(-14, 0), **low, r=(-.12, -.84, .86), a=2, e=-34)
    c.key(32, hips=(.04, -.62, -.37), yaw=16, pitch=18, spine=(26, 22, 0), head=(-18, 0), **low, r=(-.10, -.88, .76), a=5, e=-30)
    c.key(54, hips=(.04, -.60, -.34), yaw=14, pitch=16, spine=(24, 22, 0), head=(-18, 0), **low, r=(-.11, -.86, .78), a=5, e=-31)
    c.key(70, hips=(.02, -.24, -.20), yaw=-16, pitch=8, spine=(12, 16, 0), fl=(.11, -.52, .10, 8, 0), fr=(-.13, .24, .13, -46, 22), r=(-.20, -.20, .98), a=6, e=-8, l=.42, slide=0)
    c.key(84); return c


STRIKES = dict(Light1=light1, Light2=light2, Light3=light3, Heavy=heavy, Launch=launch, Air1=air1, Air2=air2, Air3=air3, Air4=air4, Chase=chase, ChaseHit=chase_hit, Parry=parry, ParryWin=parry_win, Cast=cast, Script=script, Stroke=stroke)
OWN = dict(Run=glide, Dodge=spin, Sprint=rush, RunIn=glide_in, Walk=walk, StepF=step_f, StepS=step_s, Idle=idle, Rest=rest, Jump=jump, Touch=touch, Dive=dive, Vault=vault)
BLOWS = ['HitJab', 'HitCross', 'HitUpper', 'HitGut', 'HitBack', 'Launched', 'AirHitA', 'AirHitB', 'Flung', 'Spiked', 'Slam', 'WallSlam', 'Land', 'Recoil', 'Down']
AIRBORNE = ('Launched', 'AirHitA', 'AirHitB', 'Flung', 'Spiked')


def make(rig, n):
    if n in OWN: OWN[n](rig)
    elif n in STRIKES: bake(STRIKES[n](rig), 1)
    else: (ar.down if n == 'Down' else moves.MOVES[n])(rig); carry(rig, n, floor=n not in AIRBORNE, want=(-10, 20) if n in ('Down', 'Slam', 'Land') else (-10, 62))


NAMES = [*OWN, *STRIKES, *BLOWS]
def main(args, title, bones, build, bind, make_, names_):
    s, cam = setup(); s.render.fps = 60
    B = bones(); rig = rr.make_armature(B); rig.name = f'{title}_rig'; rig.data.name = f'{title}_skeleton'
    for b in rig.pose.bones: b.rotation_mode = 'QUATERNION'
    names = args[1:] if args[0] in ('sheet', 'check') and args[1:] else names_
    for n in names: make_(rig, n)
    if args[0] == 'check':
        for n in names:
            rig.animation_data.action = bpy.data.actions[n]; worst = (0, 0, []); off = 0; was = {}; flip = (0, 0, ''); fs = frames(n, 1)
            for f in range(fs[-1] + 1):
                s.frame_set(f); b = rig.pose.bones['Staff']; d = (b.matrix.to_3x3() @ V((0, 1, 0))).normalized(); who = []; c = clash(rig, b.head, None, n not in AIRBORNE and n not in ('Vault',), dirs=np.array([d]), parts=who)[0]
                if c > worst[0]: worst = (c, f, who)
                for m in ('UpperArm_L', 'UpperArm_R', 'Forearm_L', 'Forearm_R', 'Hand_L', 'Hand_R', 'Staff'):
                    q = rig.pose.bones[m].matrix.to_quaternion(); t = math.degrees(q.rotation_difference(was[m]).angle) if m in was else 0; was[m] = q; t = min(t, 360 - t)
                    if t > flip[0]: flip = (t, f, m)
                if rig.pose.bones['GripL'].scale.x > .97: off = max(off, (rig.pose.bones['GripL'].head - rig.pose.bones['Hand_L'].head).length)
            print(f'CHECK {n:9s} staff in body {worst[0]:.2f} at {worst[1]:3d}   left hand off staff {off * 100:.1f} cm   fastest turn {flip[0]:.0f} at {flip[1]} {flip[2]}  ', *worst[2])
        sys.exit()
    rig.animation_data.action = None; rr.reset(rig)
    k = build()
    for ob in list(k.col.objects): bind(ob, rig, B)
    from sheet_util import contact
    out = os.path.join(HERE, 'renders', title.lower(), 'anim'); os.makedirs(out, exist_ok=True)
    if args[0] == 'sheet':
        # Drawn with the light model the game gets, plainly shaded: every frame frozen side by side, a row per clip, one picture.
        for o in list(k.col.objects):
            if o.get('mood', 0) != 0 or o.type != 'MESH': bpy.data.objects.remove(o)
        ob = rd.game_mesh(k, rig); a = float(os.environ.get('SIDE', -64)) * pi / 180; side = V((cos(a), sin(a), 0)); count = 8; wide = 2.75; high = 2.5; inks = set()
        for i, m in enumerate(ob.data.materials):
            m.diffuse_color = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value
            if m['kind'] == 'outline': inks.add(i)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.material_index in inks], context='FACES'); bm.to_mesh(ob.data)
        lot = []
        for row, n in enumerate(names):
            rig.animation_data.action = bpy.data.actions[n]; end = frames(n, 1)[-1]
            for i in range(count):
                f = round(end * i / (count if n in LOOPING[:6] else count - 1)); s.frame_set(f)
                for q in 'LR': qd.sag(rig, q)
                rr.aim(rig, 'Bell' if BELL else 'Slips', (0, 0, -1)); qd.upd()
                c = bpy.data.objects.new('f', bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))); lot.append(c)
                c.matrix_world = Matrix.Translation(side * wide * (i - (count - 1) / 2) + V((0, 0, high * ((len(names) - 1) / 2 - row)))) @ ob.matrix_world
                for m in ('Sleeve_L', 'Sleeve_R', 'Bell' if BELL else 'Slips'): rig.pose.bones[m].matrix_basis.identity()
        for c in lot: s.collection.objects.link(c)
        ob.hide_render = True; s.render.engine = 'BLENDER_WORKBENCH'; s.display.shading.light = 'STUDIO'; s.display.shading.color_type = 'MATERIAL'; s.display.render_aa = '5'
        s.render.film_transparent = False; s.display.shading.background_type = 'VIEWPORT'; s.display.shading.background_color = (.6, .7, .78)
        cam.data.type = 'ORTHO'; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.ortho_scale = wide * count
        shoot(s, cam, f'{out}/strip-{names[0]}.png', (0, -.05, 1.05), a, 40, 72, (2400, round(2400 * high * len(names) / (wide * count))), 0)
    elif args[0] == 'faces':
        tiles = []
        for i, m in enumerate(faces.MOODS): faces.show(k, i); tiles.append(f'{out}/face-{m}.png'); shoot(s, cam, tiles[-1], (0, -.03, k.hz + .13), .25, 3, 150, (330, 330), .02)
        contact(tiles, f'{out}/faces.png')
    else:
        ob = rd.game_mesh(k, rig); ob.name = ob.data.name = title
        for o in list(bpy.data.objects):
            if o not in (ob, rig): bpy.data.objects.remove(o)
        if LARGE != 1:
            for x in (ob, rig): x.data.transform(Matrix.Scale(LARGE, 4))
            for act in bpy.data.actions:
                for fc in curves(act.name):
                    if fc.data_path.endswith('location'):
                        for q in fc.keyframe_points: q.co.y *= LARGE; q.handle_left.y *= LARGE; q.handle_right.y *= LARGE
        path = os.path.join(HERE, '..', 'public', 'models', f'{title.lower()}.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_extras=True, export_yup=True, export_animations=True, export_animation_mode='ACTIONS', export_optimize_animation_size=True, export_texcoords=False)
        print('EXPORTED', os.path.getsize(path), len(bpy.data.actions), 'clips')
    print('OK')


if __name__ == '__main__': main(sys.argv[sys.argv.index('--') + 1:], 'Quill', qd.skeleton, qd.quill, qd.bind, make, NAMES)
