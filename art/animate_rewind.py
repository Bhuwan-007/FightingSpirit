"""Animates Rewind and exports the game model.
Run: blender --background --python art/animate_rewind.py -- sheet Run Light1   (frame-by-frame check, into art/renders/anim)
     blender --background --python art/animate_rewind.py -- faces              (every expression)
     blender --background --python art/animate_rewind.py -- export             (writes public/models/rewind.glb)
The basic clips are here; reactions, big attacks and technique moves are in moves.py, expressions in faces.py.
One frame is one tick of the fight (60 per second), so hits land on the frame the game counts them:
light attacks strike at 8, the finisher at 11. Keep these in step with src/game/sim.ts."""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig_rewind as rr
from rig_rewind import aim, turn, fist, reset, smooth
from build_fighters import setup, shoot, HERE
from kit import V
from mathutils import Matrix
sin, cos, pi = math.sin, math.cos, math.pi

KEYED = ['Hips', 'Spine', 'Chest', 'Neck', 'Head'] + [f'{b}_{s}' for s in 'LR' for b in
         ('Shoulder', 'UpperArm', 'Forearm', 'Hand', 'Fingers1', 'Fingers2', 'Thumb', 'Thigh', 'Shin', 'Foot', 'Toe')]


# Every pose below is written in metres for a slightly smaller body; this fits them to Rewind's real size.
SIZE, SOLE = 1.097, .095


def fit(p):
    p = dict(p)
    for n in ('hips', 'hl', 'hr'): p[n] = tuple(x * SIZE for x in p[n])
    for n in ('fl', 'fr'): x, y, z, a, b = p[n]; p[n] = (x * SIZE, y * SIZE, SOLE + (z - SOLE) * SIZE, a, b)
    return p


def reach(rig, upper, lower, target, pole):
    """Bends a two-bone limb so its end lands on target, with the joint pushed toward pole."""
    bpy.context.view_layer.update()
    a = rig.pose.bones[upper].head.copy(); t = V(target)
    l1, l2 = rig.data.bones[upper].length, rig.data.bones[lower].length
    d = t - a; L = min(max(d.length, abs(l1 - l2) + .02), (l1 + l2) * .998); u = d.normalized()
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(0, l1 * l1 - x * x))
    p = V(pole); p = (p - u * p.dot(u)).normalized()
    j = a + u * x + p * h
    aim(rig, upper, j - a); aim(rig, lower, a + u * L - j)


GUARD = dict(hips=(0, 0, -.075), yaw=-24, pitch=2, spine=(7, 8, 0), head=(0, 0),
             fl=(.14, -.21, .095, 8, 0), fr=(-.20, .20, .105, -42, 6),
             hl=(.06, -.36, 1.30), hr=(-.12, -.23, 1.29), pl=(.30, .15, -1), pr=(-.38, .25, -1), kl=(.15, -1, 0), kr=(-.6, -1, 0), curl=.95)


def pose(rig, **o):
    """Poses the whole body. Positions are metres from the feet, facing -Y; yaw + brings the right side forward."""
    p = fit({**GUARD, **o})
    reset(rig)
    b = rig.pose.bones['Hips']; m = b.matrix.copy(); m.translation += V(p['hips']); b.matrix = m
    bpy.context.view_layer.update()
    turn(rig, 'Hips', (1, 0, 0), p['pitch']); turn(rig, 'Hips', (0, 0, 1), p['yaw'])
    if p.get('roll'): turn(rig, 'Hips', (0, 1, 0), p['roll'])
    sp, sy, sr = p['spine']
    for n in ('Spine', 'Chest'):
        turn(rig, n, (1, 0, 0), sp / 2); turn(rig, n, (0, 1, 0), sr / 2); turn(rig, n, (0, 0, 1), sy / 2)
    if not p.get('loose_head'):
        turn(rig, 'Head', (0, 0, 1), -(p['yaw'] + sy) * .9); turn(rig, 'Head', (1, 0, 0), -(p['pitch'] + sp) * .7)
    turn(rig, 'Head', (1, 0, 0), p['head'][0]); turn(rig, 'Head', (0, 0, 1), p['head'][1])
    for s, f, k in (('L', 'fl', 'kl'), ('R', 'fr', 'kr')):
        x, y, z, yaw, tip = p[f]
        reach(rig, f'Thigh_{s}', f'Shin_{s}', (x, y, z), p[k])
        d = V((.015 if s == 'L' else -.015, -.115, -.06))
        d = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Matrix.Rotation(math.radians(tip), 3, 'X') @ d
        aim(rig, f'Foot_{s}', d)
        # toes stay flat while the heel lifts
        if tip > 0: turn(rig, f'Toe_{s}', Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V((1, 0, 0)), -min(tip, 50) * p.get('toes', 1))
    for s, h, k in (('L', 'hl', 'pl'), ('R', 'hr', 'pr')):
        if p.get('shrug'): aim(rig, f'Shoulder_{s}', p['shrug'][s])
        if p.get('arms'): swing_arm(rig, s, *p['arms'][s])
        else: reach(rig, f'UpperArm_{s}', f'Forearm_{s}', p[h], p[k])
        fist(rig, s, p['curl'])


class Clip:
    def __init__(self, rig, name):
        self.rig, self.last = rig, {}
        a = bpy.data.actions.new(name); a.use_fake_user = True
        rig.animation_data_create().action = a

    def key(self, frame, **o):
        pose(self.rig, **o)
        for n in KEYED:
            b = self.rig.pose.bones[n]
            q = b.rotation_quaternion.copy()
            if n in self.last: q.make_compatible(self.last[n])
            b.rotation_quaternion = q; self.last[n] = q
            b.keyframe_insert('rotation_quaternion', frame=frame)
        self.rig.pose.bones['Hips'].keyframe_insert('location', frame=frame)


def idle(rig):  # guard up: used when the opponent is close
    c = Clip(rig, 'Idle')
    for f in range(0, 97, 12):
        a = 2 * pi * f / 96; b = sin(a); d = sin(a - .7)
        c.key(f, hips=(.006 * sin(a), 0, -.080 + .012 * b), spine=(9 - 2.0 * b, 8, 0), head=(3 + 1.2 * d, 0),
              hl=(.06, -.36 + .008 * d, 1.295 + .016 * d), hr=(-.12, -.23 + .006 * d, 1.285 + .013 * sin(a - 1.1)))


def rest(rig):  # standing easy: arms hang from the shoulders, weight on one leg
    c = Clip(rig, 'Rest')
    for f in range(0, 97, 12):
        a = 2 * pi * f / 96; b = sin(a); d = sin(a - .8)
        c.key(f, hips=(.022 + .004 * b, 0, -.028 + .004 * b), yaw=-14, pitch=0, spine=(1 - 1.6 * b, 5, -2), head=(1 + .8 * d, 0),
              hl=(.235, -.075 + .006 * d, .862 + .006 * b), hr=(-.262, -.020 + .006 * d, .872 + .006 * b), pl=(.45, 1, 0), pr=(-.5, 1, 0), curl=.42,
              fl=(.115, -.075, .095, 16, 0), fr=(-.135, .075, .095, -32, 0))


BALL, HEEL = (-.115, .035 - SOLE), (.045, .004 - SOLE)  # from the ankle, along the foot and up


def tipped(tip, at):
    a = math.radians(tip)
    return at[0] * cos(a) - at[1] * sin(a), at[0] * sin(a) + at[1] * cos(a)


def stride(ph, side, front, back, duty, lift, strike=16, off=46, flat=(.16, .52), wide=.085):
    """One foot over a cycle, in real metres. front and back are where the ball of the foot meets and leaves the ground.
    It lands on the heel, rolls flat, and leaves over the toes; whichever part is down moves back at exactly the ground's speed."""
    ph %= 1
    def down(t):
        ball = front + (back - front) * t
        if t < flat[0]: tip = -strike * (1 - smooth(t / flat[0]))
        else: tip = off * max(0, (t - flat[1]) / (1 - flat[1])) ** 1.6
        if tip < 0: y, z = tipped(tip, HEEL); return ball - BALL[0] + HEEL[0] - y, .004 - z, tip
        y, z = tipped(tip, BALL); return ball - y, .035 - z, tip
    if ph < duty: y, z, tip = down(ph / duty)
    else:
        t = (ph - duty) / (1 - duty); (y0, z0, t0), (y1, z1, t1) = down(1), down(0)
        v = (back - front) / duty * (1 - duty) * .55  # still moving back as it lifts, and again just before it lands
        h = lambda a, b: (2 * t**3 - 3 * t * t + 1) * a + (t**3 - 2 * t * t + t) * v + (-2 * t**3 + 3 * t * t) * b + (t**3 - t * t) * v
        y = h(y0, y1); z = z0 + (z1 - z0) * smooth(t) + lift * sin(pi * t ** .8)
        tip = t0 + (t1 - t0) * smooth(min(1, t * 1.15)) + 26 * sin(pi * min(1, t * 1.7)) * (1 - t)
    return (side * wide / SIZE, y / SIZE, SOLE + (z - SOLE) / SIZE, 0, tip)


def swing_arm(rig, s, swing, bend, out=.16, cross=.20):
    """Swings an arm from the shoulder. Degrees: swing is + ahead and - behind of hanging straight down, bend is the elbow."""
    a, b = math.radians(swing), math.radians(swing + bend); k = 1 if s == 'L' else -1
    aim(rig, f'UpperArm_{s}', V((k * out, -sin(a), -cos(a)))); aim(rig, f'Forearm_{s}', V((-k * cross * max(0, sin(b)), -sin(b), -cos(b))))


def running(rig, name, front, back, duty, lift, lean, bob, drop, hip, chest, arms=None, high=False, **foot):
    """hip and chest: how far the hips turn with the leading leg, and the shoulders against it.
    arms: middle and size of the shoulder swing, then of the elbow bend. Without it the guard stays up.
    high: a walk is highest over the planted foot; a run is lowest there."""
    c = Clip(rig, name); N = 36
    for f in range(0, N + 1, 2):
        ph = f / N; w = 2 * pi * ph; sw = cos(w - .1)  # +1: left foot landing in front, left arm behind
        late = cos(w - .45)  # the shoulders follow the hips
        over = cos(2 * (w - pi * duty))  # +1 with a foot flat under the body
        o = {}
        if arms:
            m, a, e, d = arms; elbow = cos(w - .9)  # and the elbows follow the shoulders
            o = dict(arms=dict(L=(m - a * late, e - d * elbow), R=(m + a * late, e + d * elbow)), curl=.45 if high else .7)
        else:
            up = .016 * sin(2 * w - 1.1)
            o = dict(hl=(.07, -.38 + .030 * late, 1.25 + up), hr=(-.13, -.27 - .030 * late, 1.23 + up))
        c.key(f, hips=((.022 if high else .012) * cos(w - pi * duty), 0, drop + bob * over * (1 if high else -1)), yaw=-hip * sw, roll=(3.5 if high else 2.5) * cos(w - pi * duty), pitch=lean * .45,
              spine=(lean * .55 - 1.5 * over, hip * sw + chest * late, (-3.5 if high else -2.5) * cos(w - pi * duty - .3)), head=(2, 0),
              fl=stride(ph, 1, front, back, duty, lift, **foot), fr=stride(ph + .5, -1, front, back, duty, lift, **foot), kl=(.05, -1, .1), kr=(-.05, -1, .1), toes=.8, **o)


# Metres covered per cycle is (back - front) / duty; GAIT in src/components/arena/rewind.ts must match.
def walk(rig): running(rig, 'Walk', -.47, .39, .60, .055, 4, .014, -.045, 7, 6, (-2, 24, 17, 10), high=True, strike=20, off=44, flat=(.18, .55))


def run(rig): running(rig, 'Run', -.50, .50, .30, .25, 13, .028, -.105, 8, 12, (-10, 31, 78, 13), strike=12)


def run_in(rig): running(rig, 'RunIn', -.50, .50, .30, .23, 15, .024, -.12, 7, 5, strike=12)  # closing in with the guard up


def sprint(rig): running(rig, 'Sprint', -.50, .62, .26, .40, 34, .034, -.125, 10, 19, (-8, 50, 88, 15), strike=5, off=54)


def steps(rig, name, dx, dy):
    """Footwork with the guard up. Played backwards it goes the other way."""
    c = Clip(rig, name); N = 24
    def foot(ph, x0, y0, yaw):
        ph %= 1; A = .28 if dy else .24
        if ph < .55: k = 1 - 2 * ph / .55; up = 0
        else: t = (ph - .55) / .45; k = -1 + 2 * smooth(t); up = sin(pi * t)
        return (x0 + dx * A * k, y0 + dy * A * k, .095 + .075 * up, yaw, 10 * up)
    for f in range(0, N + 1, 2):
        w = 2 * pi * f / N; b = sin(2 * w); d = sin(2 * w - .9); q = sin(w - .5)  # the fists float behind the body's bounce
        c.key(f, hips=(dx * .03, dy * .03, -.105 + .014 * b), spine=(11 + 1.5 * d, 8 + 5 * sin(w), 3 * dx + 2 * q), head=(3, 0),
              fl=foot(f / N, .13, -.18, 8), fr=foot(f / N + .5, -.17, .17, -38),
              hl=(.065 + .012 * q, -.37 + .030 * q, 1.255 + .022 * d), hr=(-.125 + .012 * q, -.25 - .030 * q, 1.245 + .020 * d))


def step_f(rig): steps(rig, 'StepF', 0, -1)


def step_s(rig): steps(rig, 'StepS', 1, 0)  # toward the character's left


def light1(rig):  # snapping left jab
    c = Clip(rig, 'Light1')
    c.key(0)
    c.key(4, hips=(-.02, .05, -.10), yaw=-6, spine=(9, 14, 0), hl=(.24, -.13, 1.20), hr=(-.22, -.27, 1.20))
    hit = dict(hips=(.02, -.15, -.13), yaw=-46, pitch=5, spine=(9, -26, 0), fl=(.13, -.42, .095, 4, 0), fr=(-.18, .24, .150, -40, 32),
               hr=(-.17, -.26, 1.22), pl=(.6, 0, -.5))
    c.key(8, **hit, hl=(.02, -.90, 1.33))
    c.key(11, **{**hit, 'hips': (.02, -.17, -.135)}, hl=(.01, -.92, 1.32))
    c.key(17, hips=(.01, -.08, -.10), yaw=-32, spine=(8, -4, 0), fl=(.14, -.33, .10, 6, 0), fr=(-.19, .20, .115, -42, 12), hl=(.13, -.48, 1.24))
    c.key(24)


def light2(rig):  # gauntlet cross with the whole body behind it
    c = Clip(rig, 'Light2')
    c.key(0, hips=(.01, -.08, -.10), yaw=-34, spine=(8, -8, 0), fl=(.14, -.33, .10, 6, 0))
    c.key(4, hips=(-.02, .02, -.13), yaw=-52, spine=(9, -24, 0), fl=(.14, -.28, .095, 6, 0), hr=(-.40, .06, 1.17), hl=(.12, -.42, 1.24), pr=(-1, .5, -.2))
    hit = dict(hips=(.03, -.22, -.15), yaw=36, pitch=8, spine=(10, 34, 0), fl=(.15, -.40, .095, 20, 0), fr=(-.15, .24, .185, -8, 45),
               hl=(.25, -.24, 1.16), pr=(-.8, 0, -.3), pl=(.8, .5, -.6))
    c.key(8, **hit, hr=(-.02, -1.02, 1.28))
    c.key(11, **{**hit, 'hips': (.03, -.25, -.155), 'yaw': 40}, hr=(.03, -1.05, 1.26))
    c.key(17, hips=(.01, -.12, -.12), yaw=14, spine=(9, 14, 0), fl=(.14, -.32, .10, 12, 0), fr=(-.18, .20, .13, -26, 20), hr=(-.10, -.56, 1.16))
    c.key(24)


def light3(rig):  # crouch, then a rising gauntlet uppercut
    c = Clip(rig, 'Light3')
    c.key(0, hips=(.01, -.08, -.12), yaw=-10, spine=(9, 4, 0), hr=(-.18, -.40, 1.12))
    c.key(7, hips=(-.03, .02, -.30), yaw=-46, pitch=10, spine=(22, -28, 8), fl=(.16, -.26, .095, 8, 0), fr=(-.22, .20, .12, -46, 14),
          hr=(-.44, .16, .74), hl=(.12, -.40, 1.02), pr=(-.8, 1, .1))
    c.key(9, hips=(-.01, -.06, -.24), yaw=-10, pitch=8, spine=(16, -4, 5), fl=(.16, -.27, .095, 10, 0), fr=(-.20, .20, .14, -36, 22),
          hr=(-.36, -.30, .82), hl=(.18, -.32, 1.02), pr=(-.6, 1, -.2))
    hit = dict(yaw=44, pitch=-6, spine=(-12, 36, -6), head=(-8, 0), fr=(-.13, .10, .24, 0, 48), hl=(.36, .10, .98), pl=(.8, .8, -.3), pr=(-.6, -.6, -.6))
    c.key(11, **hit, hips=(.02, -.16, -.005), fl=(.15, -.27, .125, 16, 22), hr=(-.10, -.56, 1.60))
    c.key(15, **{**hit, 'spine': (-16, 42, -6)}, hips=(.02, -.17, .03), fl=(.15, -.26, .155, 16, 32), hr=(-.10, -.40, 1.80))
    c.key(23, hips=(.01, -.10, -.14), yaw=18, spine=(6, 14, 0), fl=(.14, -.24, .095, 10, 0), fr=(-.18, .16, .13, -30, 18), hr=(-.26, -.34, 1.34))
    c.key(35)


def roll(rig):  # tucked into a ball; the game turns it over once (21 ticks)
    c = Clip(rig, 'Dodge')
    ball = dict(yaw=0, pitch=40, spine=(96, 0, 0), head=(46, 0), loose_head=True, fl=(.11, -.26, .22, 4, 20), fr=(-.11, -.22, .21, -4, 20),
                kl=(.25, -1, .8), kr=(-.25, -1, .8), hl=(.17, -.44, .34), hr=(-.17, -.42, .33), pl=(1, 0, .1), pr=(-1, 0, .1), curl=.5)
    c.key(0, hips=(0, -.02, -.20), yaw=0, pitch=16, spine=(30, 0, 0), hl=(.17, -.46, .80), hr=(-.17, -.42, .76), pl=(.8, .3, -.3), pr=(-.8, .3, -.3), curl=.3)
    c.key(4, **ball, hips=(0, .02, -.52))
    c.key(14, **ball, hips=(0, .02, -.52))
    c.key(18, hips=(0, -.03, -.36), yaw=-6, pitch=14, spine=(34, 4, 0), fl=(.15, -.30, .095, 8, 0), fr=(-.17, .20, .15, -20, 36), hl=(.20, -.40, .78), hr=(-.24, -.26, .74), pl=(.6, .5, -.6), pr=(-.6, .5, -.6), curl=.6)
    c.key(21, hips=(0, -.02, -.20), pitch=8, spine=(18, 6, 0), hl=(.12, -.38, 1.10), hr=(-.18, -.26, 1.08))


def hop(rig):  # springs back without taking the eyes off the opponent
    c = Clip(rig, 'Hop')
    c.key(0, hips=(0, -.03, -.20), spine=(18, 8, 0))
    air = dict(pitch=6, spine=(16, 8, 0), fl=(.13, -.36, .24, 8, -8), fr=(-.16, .02, .26, -26, 26), hl=(.10, -.38, 1.22), hr=(-.16, -.24, 1.20))
    c.key(4, **air, hips=(0, .06, .00)); c.key(12, **air, hips=(0, .06, .02))
    c.key(17, hips=(0, .06, -.24), spine=(22, 8, 0), fl=(.15, -.26, .095, 8, 0), fr=(-.21, .28, .12, -42, 14), hl=(.12, -.40, 1.06), hr=(-.18, -.26, 1.04)); c.key(21, hips=(0, .02, -.13))


def jump(rig):
    """0-5 winds up. After that the game picks the frame from how fast the body is rising: 10 leaving the ground, 18 at the top, 30 falling."""
    c = Clip(rig, 'Jump')
    c.key(0, hips=(0, 0, -.16), pitch=6, spine=(14, 5, 0), hl=(.34, -.24, .84), hr=(-.36, -.16, .82), pl=(.5, 1, -.1), pr=(-.5, 1, -.1), curl=.5)
    c.key(5, hips=(0, .05, -.36), yaw=-8, pitch=16, spine=(30, 4, 0), head=(-10, 0), hl=(.36, .10, .74), hr=(-.38, .14, .72), pl=(.4, 1, .1), pr=(-.4, 1, .1), fl=(.13, -.12, .095, 8, 0), fr=(-.15, .12, .11, -20, 14), curl=.5)
    c.key(7, hips=(0, .01, -.14), yaw=-7, pitch=10, spine=(14, 4, 0), head=(-8, 0), hl=(.36, -.04, .74), hr=(-.38, .02, .72), pl=(.6, 1, -.2), pr=(-.6, 1, -.2), fl=(.12, -.05, .13, 7, 36), fr=(-.13, .14, .16, -14, 40), curl=.5)
    c.key(10, hips=(0, -.03, .05), yaw=-6, pitch=2, spine=(-6, 4, 0), head=(-6, 0), hl=(.34, -.42, 1.06), hr=(-.38, -.32, 1.00), pl=(.7, .6, -.5), pr=(-.7, .6, -.5), fl=(.10, .06, .17, 6, 62), fr=(-.11, .16, .19, -10, 64), curl=.5)
    c.key(14, hips=(0, -.02, .04), yaw=-8, pitch=4, spine=(4, 4, 0), hl=(.30, -.42, 1.50), hr=(-.36, -.26, 1.40), pl=(.7, .4, -.6), pr=(-.7, .4, -.6), fl=(.12, -.16, .40, 6, 34), fr=(-.12, .24, .30, -10, 62), curl=.4)
    c.key(18, hips=(0, 0, .02), yaw=-10, pitch=8, spine=(18, 6, 0), hl=(.46, -.24, 1.20), hr=(-.50, .04, 1.14), pl=(.6, .8, -.3), pr=(-.6, .8, -.3), fl=(.13, -.30, .52, 8, 18), fr=(-.13, .14, .42, -14, 54), curl=.4)
    c.key(24, hips=(0, 0, .0), yaw=-10, pitch=6, spine=(14, 6, 0), hl=(.52, -.20, 1.34), hr=(-.56, .02, 1.28), pl=(.6, .8, -.4), pr=(-.6, .8, -.4), fl=(.14, -.28, .30, 8, 4), fr=(-.15, .10, .28, -16, 34), curl=.35)
    c.key(30, hips=(0, 0, -.02), yaw=-10, pitch=4, spine=(12, 6, 0), hl=(.50, -.22, 1.46), hr=(-.54, -.02, 1.40), pl=(.6, .8, -.5), pr=(-.6, .8, -.5), fl=(.15, -.20, .13, 8, 8), fr=(-.17, .12, .15, -20, 22), curl=.35)


def touch(rig):  # landing: feet first, then the knees and the arms take the weight
    c = Clip(rig, 'Touch')
    feet = dict(fl=(.16, -.18, .095, 10, 0), fr=(-.19, .16, .10, -30, 6))
    c.key(0, **feet, hips=(0, 0, -.10), pitch=4, spine=(12, 6, 0), hl=(.46, -.24, 1.30), hr=(-.50, -.06, 1.24), pl=(.6, .8, -.4), pr=(-.6, .8, -.4), curl=.4)
    c.key(4, **feet, hips=(0, .03, -.36), pitch=14, spine=(32, 4, 0), head=(-8, 0), hl=(.36, -.34, .72), hr=(-.40, -.20, .66), pl=(.6, .7, -.1), pr=(-.6, .7, -.1), curl=.4)
    c.key(8, **feet, hips=(0, .02, -.24), pitch=8, spine=(22, 6, 0), hl=(.28, -.30, .86), hr=(-.32, -.18, .84), pl=(.5, .8, -.1), pr=(-.5, .8, -.1), curl=.5)
    c.key(12, **feet, hips=(0, 0, -.10), spine=(10, 7, 0), hl=(.20, -.26, 1.04), hr=(-.24, -.16, 1.02), curl=.7)


def dive(rig):  # stretched out like an arrow; the game tips the body over and the hands meet the ground at 22
    c = Clip(rig, 'Dive')
    c.key(0, hips=(0, -.03, -.26), yaw=0, pitch=18, spine=(30, 0, 0), hl=(.26, .10, .84), hr=(-.26, .10, .84), pl=(.4, 1, .1), pr=(-.4, 1, .1), fr=(-.14, .24, .13, -10, 30), curl=.3)
    air = dict(yaw=0, loose_head=True, pl=(1, .1, .1), pr=(-1, .1, .1), curl=.12)
    c.key(8, **air, hips=(0, -.04, .02), pitch=4, spine=(-4, 0, 0), head=(-14, 0), hl=(.17, -.34, 1.88), hr=(-.17, -.34, 1.86), fl=(.09, .14, .16, 4, 62), fr=(-.09, .30, .22, -4, 64))
    c.key(13, **air, hips=(0, -.04, .02), pitch=6, spine=(-16, 0, 0), head=(-20, 0), hl=(.17, -.22, 1.94), hr=(-.17, -.22, 1.92), fl=(.09, .20, .14, 4, 66), fr=(-.09, .24, .16, -4, 66))
    c.key(18, **air, hips=(0, 0, 0), pitch=2, spine=(14, 0, 0), head=(16, 0), hl=(.19, -.36, 1.84), hr=(-.19, -.34, 1.82), fl=(.10, .02, .20, 4, 60), fr=(-.10, .06, .24, -4, 60))
    c.key(22, **air, hips=(0, .02, -.06), pitch=10, spine=(44, 0, 0), head=(38, 0), hl=(.20, -.56, 1.50), hr=(-.20, -.54, 1.48), fl=(.11, -.10, .34, 4, 40), fr=(-.11, -.06, .38, -4, 40))


def vault(rig):  # 26: hands to the rail at 5, weight on them, knees through, down on the other side
    c = Clip(rig, 'Vault')
    grab = dict(pl=(.8, .5, -.2), pr=(-.8, .5, -.2), curl=.15)
    c.key(0, hips=(0, -.02, -.20), yaw=0, pitch=12, spine=(18, 0, 0), hl=(.24, -.44, 1.24), hr=(-.24, -.44, 1.24), **grab)
    c.key(5, hips=(0, -.02, -.12), yaw=0, pitch=22, spine=(32, 0, 0), head=(-12, 0), hl=(.27, -.46, 1.02), hr=(-.27, -.46, 1.02), fl=(.10, .10, .16, 4, 50), fr=(-.10, -.10, .22, -4, 40), **grab)
    c.key(10, hips=(.02, -.02, -.36), yaw=-4, pitch=42, roll=-5, spine=(36, 0, 3), head=(-18, 0), hl=(.27, -.50, .60), hr=(-.27, -.50, .60), fl=(.13, .06, .16, 10, 46), fr=(-.10, -.16, .22, 0, 34), **grab)
    c.key(15, hips=(.03, -.02, -.52), yaw=-8, pitch=44, roll=-6, spine=(34, 0, 4), head=(-20, 0), hl=(.27, -.46, .30), hr=(-.27, -.46, .30), fl=(.15, -.26, .13, 12, 14), fr=(-.12, -.06, .15, -4, 36), **grab)
    c.key(20, hips=(.01, -.01, -.44), yaw=-14, pitch=22, spine=(32, 5, 0), head=(-10, 0), hl=(.34, -.32, .56), hr=(-.36, -.20, .52), fl=(.15, -.30, .11, 8, 0), fr=(-.16, .08, .15, -20, 26), **{**grab, 'curl': .3})
    c.key(26, hips=(0, 0, -.14), spine=(12, 7, 0), hl=(.20, -.28, 1.04), hr=(-.24, -.18, 1.02))


CHAIN = dict(Thigh=-2, Shin=-2, Foot=-2, Toe=-2, Hips=-2, Spine=-1.4, Chest=-.8, Shoulder=-.4, Hand=.6, Fingers1=.8, Fingers2=1)


def chain(name):
    """A blow starts at the feet: hips lead, the chest follows, the fist arrives last and exactly on its frame."""
    for fc in bpy.data.actions[name].layers[0].strips[0].channelbags[0].fcurves:
        lead = CHAIN.get(fc.data_path.split('"')[1].split('_')[0], 0)
        k = fc.keyframe_points; end = k[-1].co.x
        for i in range(1, len(k) - 1):
            x = max(k[i - 1].co.x + 1, min(end - 1, k[i].co.x + lead)); d = x - k[i].co.x
            k[i].co.x = x; k[i].handle_left.x += d; k[i].handle_right.x += d
        fc.update()


STRIKES = ['Light1', 'Light2', 'Light3', 'HeavyEcho', 'HeavyWorld', 'HeavyGuilt', 'HeavyHud', 'Launch', 'Air2', 'Air4']


def down(rig):
    c = Clip(rig, 'Down')
    c.key(0, hips=(0, .06, -.12), pitch=-12, spine=(-18, 10, 0), hl=(.38, -.3, 1.2), hr=(-.4, -.2, 1.15))
    c.key(14, hips=(0, .30, -.45), yaw=0, pitch=-52, spine=(-6, 0, 0), loose_head=True, fl=(.16, -.36, .16, 6, -25), fr=(-.18, -.22, .11, -20, 0),
          hl=(.48, .30, .90), hr=(-.50, .28, .80), pl=(.4, 1, -.6), pr=(-.4, 1, -.6), curl=.4)
    flat = dict(yaw=0, pitch=-88, spine=(4, 0, 0), head=(6, 14), loose_head=True, fl=(.20, -.42, .07, 26, -48), fr=(-.17, -.20, .10, -16, 0),
                hl=(.55, .62, .10), hr=(-.56, .40, .13), pl=(.3, 0, .5), pr=(-.3, 0, .5), kr=(-.3, -.4, 1), kl=(.4, -.2, 1), curl=.35)
    c.key(24, **flat, hips=(0, .34, -.745))
    c.key(40, **flat, hips=(0, .34, -.75))


CLIPS = dict(Idle=idle, Rest=rest, Run=run, RunIn=run_in, Sprint=sprint, StepF=step_f, StepS=step_s, Hop=hop, Light1=light1, Light2=light2, Light3=light3, Dodge=roll, Down=down, Walk=walk, Jump=jump, Touch=touch, Dive=dive, Vault=vault)

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    sys.modules['animate_rewind'] = sys.modules['__main__']
    import faces, moves, rewind_redesign as rd
    CLIPS.update(moves.MOVES)
    s, cam = setup()
    s.render.fps = 60
    B = rd.skeleton()
    rig = rr.make_armature(B)
    for b in rig.pose.bones: b.rotation_mode = 'QUATERNION'
    names = args[1:] if args[0] == 'sheet' and args[1:] else list(CLIPS)
    for n in names: CLIPS[n](rig)
    for n in set(names) & set(STRIKES): chain(n)
    rig.animation_data.action = None
    reset(rig)
    k = rd.rewind2()
    for ob in list(k.col.objects): rd.bind(ob, rig, B)
    if args[0] == 'sheet':
        out = os.path.join(HERE, 'renders', 'anim'); os.makedirs(out, exist_ok=True)
        from sheet_util import contact
        shots = dict(Idle=[0, 24, 48, 72], Run=[0, 4, 9, 13, 18, 22, 27, 31], Light1=[0, 4, 8, 11, 17, 24], Light2=[0, 4, 8, 11, 17, 24],
                     Light3=[0, 7, 9, 11, 15, 23, 35], Dodge=[0, 2, 4, 12, 17, 21], Down=[0, 7, 14, 24, 40])
        for n in names:
            rig.animation_data.action = bpy.data.actions[n]
            faces.show(k, faces.MOODS.index(moves.mood_of(n)))
            keys = shots.get(n) or sorted({round(p.co.x) for p in rig.animation_data.action.layers[0].strips[0].channelbags[0].fcurves[0].keyframe_points})
            tiles = []
            for f in keys[:8]:
                s.frame_set(f)
                tiles.append(f'{out}/{n}-{f:02d}.png')
                shoot(s, cam, tiles[-1], (0, 0, 1.0), pi / 2 - .5, 9.6, 85, (250, 280), .9)
            contact(tiles, f'{out}/{n}.png')
    elif args[0] == 'faces':
        from sheet_util import contact
        out = os.path.join(HERE, 'renders', 'anim'); os.makedirs(out, exist_ok=True)
        tiles = []
        for i, m in enumerate(faces.MOODS):
            faces.show(k, i); tiles.append(f'{out}/face-{m}.png')
            shoot(s, cam, tiles[-1], (0, -.03, k.hz + .15), .25, 3, 150, (330, 330), .02)
        contact(tiles, f'{out}/faces.png')
    else:
        ob = rd.game_mesh(k, rig)
        for o in list(bpy.data.objects):
            if o not in (ob, rig): bpy.data.objects.remove(o)
        out = os.path.join(HERE, '..', 'public', 'models'); os.makedirs(out, exist_ok=True)
        path = os.path.join(out, 'rewind.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_extras=True, export_yup=True, export_animations=True, export_animation_mode='ACTIONS',
                                  export_optimize_animation_size=True, export_texcoords=False)
        print('EXPORTED', os.path.getsize(path), [a.name for a in bpy.data.actions])
    print('OK')
