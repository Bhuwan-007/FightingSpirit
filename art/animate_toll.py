"""Animates Toll and exports the game model.
Run: blender -b --python art/animate_toll.py -- sheet Run Dodge | faces | check [clips] | export   (see animate_quill.py)
Same clip names, lengths and hit frames as the others. Toll carries the pole on the right shoulder with the bell behind,
keeps the broken bell on the left shoulder towards the opponent, and only swings the big bell when it counts.
Weight is in the timing: the body sinks after each foot lands, and rises late. The bell itself hangs free; the game swings it."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, animate_quill as aq, animate_rewind as ar, rig_rewind as rr, quill_redesign as qd, toll_redesign as td, numpy as np
from animate_quill import Clip, bake, turned, sin, cos, pi, rad, smooth
from kit import V
S = ar.SIZE
qd.GRIP = td.GRIP; aq.FIST, aq.PALM, aq.HANGING, aq.BELL = .80, .103, 'Bell', (td.TOP - .055, .30, .19)
aq.SPOTS = np.linspace(td.BUTT, td.TOP, 16)
aq.BODY = [('Hips', 'Hips', .19), ('Spine', 'Spine', .18), ('Chest', 'Chest', .19), ('Neck', 'Head', .15)] + [(f'{b}_{s}', f'{b}_{s}', r) for s in 'LR' for b, r in (('Thigh', .13), ('Shin', .10))] + [('UpperArm_L', 'Forearm_L', .08)]

GUARD = dict(hips=(.01, .01, -.115), yaw=-38, pitch=3, spine=(9, 6, 0), head=(0, 0), fl=(.16, -.26, .095, 10, 0), fr=(-.19, .24, .105, -52, 6),
             kl=(.35, -1, 0), kr=(-.8, -1, 0), hl=(.10, -.36, 1.12), hr=(-.21, -.10, 1.30), pl=(.8, .1, -.8), pr=(-.8, .2, -.8), curl=.92)
ar.GUARD.clear(); ar.GUARD.update(GUARD)
# As in animate_quill.py, and: sh = 1 the pole lies on the shoulder, with the hand at `on` from the shoulder joint, however the body moves.
# free is measured from the left shoulder joint.
aq.STAFF.clear(); aq.STAFF.update(r=(-.25, -.22, 1.42), a=-6, e=171, slide=0., l=-.24, w=0., free=(-.05, -.36, -.04), fd=(-.25, -.6, .75), pr=(-.8, -.1, -1), pl=(.9, .1, -.8), open=.95, sh=1., on=(-.075, -.31, .045))
def settle(rig, p): p['r'] = p['r'].lerp(qd.head(rig, 'UpperArm_R') + p['on'], smooth(p['sh'])); p['free'] = p['free'] + qd.head(rig, 'UpperArm_L')
aq.settle = settle; aq.LARGE = td.SCALE; aq.REACH, aq.WRIST, aq.BEHIND = .28, 45, .3; aq.STEADY, aq.TIDY = 30, 5
aq.underhand = lambda p: p['e'] < -60 and p['w'] < .5                      # only when the bell stands on the ground


# ------------------------------------------------------------- getting around
def tread(rig, name, front, back, duty, lift, lean, drop, bob, sway, hip, chest, arm, N=36, strike=16, off=40, wide=.115, late=.55, pole=1.0):
    """A heavy stride. The foot lands, and only then the weight comes down on it (`late`); the hips swing out over whichever leg carries.
    arm(w): where the free left hand is."""
    c = Clip(rig, name)
    for f in range(0, N + 1, 2):
        ph = f / N; w = 2 * pi * ph; sw = cos(w - .1); up = cos(w - .7); load = cos(2 * (w - pi * duty * late)); over = cos(w - pi * duty)
        c.key(f, hips=(sway * over, 0, drop - bob * load), yaw=-hip * sw, roll=3.5 * over, pitch=lean * .45 + 1.5 * load, spine=(lean * .55 + 3 * cos(2 * (w - pi * duty * late) - .7), hip * sw + chest * up, -5 * cos(w - pi * duty - .4)), head=(1.5 * cos(2 * w - 1.6), 0),
              fl=ar.stride(ph, 1, front, back, duty, lift, strike, off, (.14, .60), wide), fr=ar.stride(ph + .5, -1, front, back, duty, lift, strike, off, (.14, .60), wide), kl=(.25, -1, .1), kr=(-.25, -1, .1), toes=.8,
              on=(-.075, -.31 - .015 * up, .045 - .012 * cos(2 * w - 1.9)), e=171 + 2.5 * pole * cos(2 * w - 2.2), a=-6 + 2 * pole * up, **arm(w, up))
    bake(c)


def hang(w, up, swing=.16): return dict(free=(.14, .02 + swing * up, -.43 + .05 * up * up), fd=(.05, -.25 + .5 * up, -1), pl=(.9, .8, 0), open=.75)


# World metres per cycle are (back - front) / duty * 1.08; gaits in src/components/arena/fighters.ts must match.
def walk(rig): tread(rig, 'Walk', -.50, .42, .63, .045, 6, -.060, .026, .040, 7, 6, hang, strike=20, off=38)
def run(rig): tread(rig, 'Run', -.56, .56, .36, .15, 15, -.135, .046, .032, 9, 9, lambda w, up: dict(free=(.08, -.10 + .22 * up, -.28 - .06 * up), fd=(-.1, -1, -.1 - .4 * up), pl=(.8, .9, -.2), open=.95), strike=14)
def run_in(rig):  # closing in: the broken bell goes first
    tread(rig, 'RunIn', -.56, .56, .36, .13, 17, -.165, .036, .024, 7, 4, lambda w, up: dict(free=(-.06, -.36 + .03 * up, -.06 + .015 * up)), strike=14)
def sprint(rig): tread(rig, 'Sprint', -.56, .64, .28, .24, 32, -.165, .055, .026, 11, 14, lambda w, up: dict(free=(.08, -.10 + .28 * up, -.26 - .08 * up), fd=(-.1, -1, -.1 - .5 * up), pl=(.8, .9, 0), open=.95), strike=8, off=46)


def steps(rig, name, dx, dy):  # shuffles behind the shoulder, each foot set down hard
    c = Clip(rig, name); N = 24
    def foot(ph, x0, y0, yaw):
        ph %= 1; A = .28 if dy else .24
        if ph < .55: k = 1 - 2 * ph / .55; up = 0
        else: t = (ph - .55) / .45; k = -1 + 2 * smooth(t); up = sin(pi * t)
        return (x0 + dx * A * k, y0 + dy * A * k, .095 + .060 * up, yaw, 6 * up)
    for f in range(0, N + 1, 2):
        w = 2 * pi * f / N; q = sin(w - .5); b = cos(2 * w - .8)
        c.key(f, hips=(.01 + dx * .03 + .012 * cos(w - 1.7), dy * .03, -.135 - .016 * b), spine=(11 + 1.5 * b, 6 + 3 * sin(w), 2 * dx + 2 * q), fl=foot(f / N, .16, -.21, 10), fr=foot(f / N + .5, -.19, .19, -48), free=(-.05, -.36 + .01 * q, -.04 + .010 * b))
    bake(c)
def step_f(rig): steps(rig, 'StepF', 0, -1)
def step_s(rig): steps(rig, 'StepS', 1, 0)


def idle(rig):
    c = Clip(rig, 'Idle')
    for f in range(0, 97, 12):
        a = 2 * pi * f / 96; b = sin(a); d = sin(a - .8)
        c.key(f, hips=(.01 + .006 * b, .01, -.118 + .011 * b), spine=(9 - 2 * b, 6, 0), head=(1 + d, 0), free=(-.05, -.36, -.04 + .012 * d), e=171 + 1.2 * sin(a - 1.2))
    bake(c)


def rest(rig):  # the bell set down on its mouth, a hand on the pole
    c = Clip(rig, 'Rest')
    for f in range(0, 97, 12):
        a = 2 * pi * f / 96; b = sin(a); d = sin(a - .8)
        c.key(f, hips=(.0 + .003 * b, 0, -.020 + .005 * b), yaw=8, pitch=0, spine=(2 - 1.8 * b, -4, 0), head=(1 + .8 * d, 0), fl=(.170, -.046, .095, 24, 0), fr=(-.180, .036, .095, -26, 0), kl=(.4, -1, 0), kr=(-.4, -1, 0),
              r=(-.550, -.160, 1.055), a=180, e=-87, slide=-.365, sh=0., free=(.05, -.24, -.38 + .005 * b), fd=(-.75, -.15, -.62), pl=(1, .5, -.2), pr=(-1, .5, -.4), open=.55)
    bake(c)


RAM = dict(a=10, e=184, slide=-.05, sh=0., open=1., pl=(.2, -1, -.5), pr=(-.8, .7, .2))
def charge(rig):
    """21 ticks. No rolling: Toll drops behind the broken bell and drives through in two stamping steps."""
    c = Clip(rig, 'Dodge')
    c.key(0, hips=(0, .04, -.20), yaw=-46, spine=(14, 0, 0))
    c.key(3, hips=(0, .06, -.29), yaw=-58, pitch=4, spine=(24, -8, 0), head=(-4, 0), fl=(.10, -.26, .15, 0, 4), fr=(-.13, .26, .11, -56, 14), **{**RAM, 'sh': .5, 'a': 0, 'e': 176, 'slide': 0.}, r=(-.42, -.06, 1.12), free=(-.24, -.18, -.14), fd=(-.6, -.1, .6))
    low = dict(yaw=-66, pitch=17, r=(-.28, .40, .95), free=(-.28, .04, -.16), fd=(-.6, .1, .6), **RAM)
    c.key(6, hips=(0, -.14, -.26), spine=(42, -10, 0), head=(-8, 0), fl=(.07, -.56, .095, -6, -6), fr=(-.13, .50, .16, -50, 40), **{**low, 'r': (-.45, .03, 1.03), 'a': 6, 'e': 180, 'slide': -.02})
    c.key(10, hips=(0, -.16, -.22), spine=(44, -8, 0), head=(-8, 0), fl=(.09, .10, .10, -16, 20), fr=(-.12, -.14, .24, -40, 10), **low)
    c.key(13, hips=(0, -.12, -.27), spine=(42, -10, 0), head=(-8, 0), fl=(.09, -.20, .22, -8, 4), fr=(-.13, .22, .10, -56, 16), **low)
    c.key(16, hips=(0, -.10, -.28), spine=(30, -8, 0), head=(-6, 0), fl=(.09, -.50, .095, -4, -4), fr=(-.13, .36, .13, -54, 26), **low)
    c.key(21, hips=(0, .0, -.17), yaw=-46, spine=(15, 2, 0), **{**RAM, 'sh': .55, 'a': 2, 'e': 178}, r=(-.27, .10, 1.22), free=(-.12, -.32, -.06), fd=(-.4, -.4, .7)); bake(c, 1)


def hop(rig):  # backwards: one heavy skid behind the shoulder, the opponent never out of sight
    c = Clip(rig, 'Hop'); c.key(0, hips=(0, -.02, -.20), spine=(14, 4, 0))
    c.key(4, hips=(0, .06, -.10), yaw=-46, spine=(12, 2, 0), fl=(.15, -.30, .20, 8, -10), fr=(-.18, .34, .18, -52, 20))
    c.key(10, hips=(0, .10, -.22), yaw=-50, pitch=4, spine=(18, 0, 0), fl=(.16, -.42, .10, 8, -4), fr=(-.20, .38, .095, -58, 2))
    c.key(15, hips=(0, .08, -.25), yaw=-48, pitch=4, spine=(18, 2, 0), fl=(.16, -.38, .095, 8, 0), fr=(-.20, .36, .095, -56, 2)); c.key(21, hips=(.01, .02, -.15)); bake(c, 1)


def jump(rig):
    """0-5 winds up; then by speed: 10 leaving the ground, 18 the top, 30 falling. Knees up, bell dragging behind, then all of it coming down."""
    c = Clip(rig, 'Jump'); k = dict(kl=(.4, -1, .3), kr=(-.4, -1, .3)); up = lambda x, y, z: dict(free=(x, y, z), fd=(.2, -.7, .4) if z > -.2 else (.1, -.4, -.9), pl=(.8, .4, -.7))
    c.key(0, hips=(0, 0, -.17), yaw=-14, pitch=5, spine=(12, 2, 0), **up(.16, .02, -.42))
    c.key(5, hips=(0, .05, -.36), yaw=-14, pitch=16, spine=(28, 2, 0), head=(-10, 0), fl=(.17, -.12, .095, 14, 0), fr=(-.18, .12, .105, -26, 8), **k, **up(.16, .14, -.40))
    c.key(7, hips=(0, .0, -.12), yaw=-14, pitch=8, spine=(12, 2, 0), head=(-6, 0), fl=(.15, -.02, .13, 10, 34), fr=(-.15, .12, .16, -18, 38), **up(.18, -.04, -.40))
    c.key(10, hips=(0, -.02, .03), yaw=-14, pitch=-2, spine=(-4, 2, 0), head=(-6, 0), fl=(.14, .02, .18, 8, 56), fr=(-.14, .16, .20, -14, 58), **up(.20, -.30, -.18))
    c.key(18, hips=(0, 0, .02), yaw=-18, pitch=6, spine=(12, 2, 0), fl=(.18, -.26, .50, 10, 18), fr=(-.18, .06, .42, -18, 34), **k, **up(.26, -.24, .10))
    c.key(24, hips=(0, 0, .0), yaw=-18, pitch=5, spine=(14, 2, 0), fl=(.18, -.20, .28, 10, 10), fr=(-.18, .10, .24, -20, 20), **k, **up(.30, -.16, .08))
    c.key(30, hips=(0, 0, -.02), yaw=-18, pitch=4, spine=(12, 2, 0), fl=(.18, -.14, .12, 12, 10), fr=(-.18, .10, .14, -24, 14), **k, **up(.30, -.14, 0)); bake(c, 1)


def touch(rig):  # a dead weight coming down: straight into the knees
    c = Clip(rig, 'Touch'); feet = dict(fl=(.18, -.17, .095, 14, 0), fr=(-.19, .15, .100, -34, 4), kl=(.5, -1, .1), kr=(-.5, -1, .1)); k = dict(fd=(.2, -.7, .2), pl=(.9, .5, -.4))
    c.key(0, **feet, hips=(0, 0, -.10), yaw=-18, pitch=4, spine=(12, 2, 0), free=(.28, -.18, -.04), **k)
    c.key(4, **feet, hips=(0, .03, -.38), yaw=-20, pitch=12, spine=(30, 2, 0), head=(-8, 0), free=(.20, -.26, -.28), **k)
    c.key(8, **feet, hips=(0, .03, -.32), yaw=-24, pitch=9, spine=(24, 3, 0), head=(-6, 0), free=(.14, -.32, -.22), **k); c.key(12, **feet, hips=(0, .01, -.18), yaw=-30, spine=(14, 5, 0), free=(.02, -.36, -.10)); bake(c)


def dive(rig):
    """40 ticks: 22 thrown forward behind the shoulder like a battering ram, then 18 ploughing to a stop on one knee."""
    c = Clip(rig, 'Dive'); c.key(0, hips=(0, -.03, -.24), yaw=-46, pitch=12, spine=(22, -4, 0), free=(-.22, -.22, -.12), fd=(-.6, -.1, .6), **{**RAM, 'sh': 1., 'a': -4, 'e': 174, 'slide': 0.})
    fly = dict(yaw=-64, r=(-.28, .44, .98), free=(-.28, .04, -.16), fd=(-.6, .1, .6), **RAM)
    c.key(5, **{**fly, 'r': (-.44, .06, 1.08), 'a': 6, 'e': 180, 'slide': -.02}, hips=(0, -.06, -.06), pitch=8, spine=(40, -8, 0), head=(-10, 0), fl=(.13, .24, .34, -10, 50), fr=(-.13, .50, .32, -30, 56))
    c.key(14, **fly, hips=(0, -.06, -.04), pitch=10, spine=(44, -8, 0), head=(-12, 0), fl=(.15, .06, .46, -6, 40), fr=(-.13, .58, .40, -30, 58))
    c.key(20, **fly, hips=(0, -.02, -.16), pitch=8, spine=(34, -8, 0), head=(-8, 0), fl=(.15, -.36, .20, 0, -6), fr=(-.14, .48, .24, -40, 46))
    low = dict(fl=(.17, -.46, .095, 6, 0), fr=(-.18, .40, .150, -40, 50), kl=(.4, -1, .1), kr=(-.6, -.6, -.6))
    c.key(24, **{**fly, 'yaw': -56, 'r': (-.29, .44, .84)}, **low, hips=(0, .02, -.41), pitch=8, spine=(28, -4, 0), head=(-6, 0)); c.key(32, **{**fly, 'yaw': -52, 'r': (-.29, .40, .88)}, **low, hips=(0, .03, -.38), pitch=7, spine=(24, 0, 0), head=(-5, 0))
    c.key(40, hips=(0, .02, -.20), yaw=-44, spine=(14, 4, 0), sh=.8, a=0, e=176, r=(-.27, .02, 1.24), free=(-.12, -.32, -.04)); bake(c, 1)


def vault(rig):
    """26: a hand slapped on the rail (the game holds it there), the body kept low over it, a foot thrown across, and the rest hauled up."""
    c = Clip(rig, 'Vault'); h = dict(fd=(0, -.9, -.3), pl=(1, .5, 0), open=.2)
    c.key(0, hips=(0, .0, -.24), yaw=-12, pitch=10, spine=(20, 2, 0), free=(.06, -.34, -.16), **h)
    c.key(5, hips=(0, .0, -.22), yaw=-8, pitch=24, spine=(32, 2, 0), head=(-10, 0), fl=(.16, -.14, .20, 10, 24), fr=(-.16, .20, .13, -16, 44), kl=(.6, -1, .3), free=(.08, -.34, -.26), **h)
    c.key(10, hips=(.02, .0, -.40), yaw=-6, pitch=38, roll=-4, spine=(34, 0, 2), head=(-16, 0), fl=(.22, -.24, .30, 14, 6), fr=(-.16, .16, .20, -12, 48), kl=(.9, -1, .3), free=(.08, -.22, -.40), **h)
    c.key(15, hips=(.03, .0, -.52), yaw=-8, pitch=38, roll=-4, spine=(32, 0, 2), head=(-16, 0), fl=(.20, -.34, .12, 14, 0), fr=(-.17, .02, .20, -14, 36), kl=(.8, -1, .2), kr=(-.6, -1, .3), free=(.10, -.10, -.46), **h)
    c.key(20, hips=(.01, .02, -.42), yaw=-16, pitch=20, spine=(30, 3, 0), head=(-8, 0), fl=(.18, -.30, .095, 12, 0), fr=(-.19, .12, .12, -32, 14), free=(.10, -.24, -.32), fd=(-.1, -.9, .2)); c.key(26, hips=(.01, .01, -.18)); bake(c, 1)


# --------------------------------------------------------------------- fighting
TWO = dict(sh=0., w=1.)
LUNGE = dict(fl=(.15, -.52, .095, 6, 0), fr=(-.18, .30, .150, -46, 34))


def light1(rig):  # 8: the broken bell, straight into them
    c = Clip(rig, 'Light1'); c.key(0)
    c.key(4, hips=(0, .07, -.20), yaw=-30, spine=(6, 6, 0), free=(-.14, -.30, -.06), fd=(-.5, -.3, .6))
    hit = dict(yaw=-70, pitch=6, spine=(26, -14, 0), head=(-4, 0), **LUNGE, free=(-.28, .02, -.08), fd=(-.6, .1, .7), pl=(.2, -1, -.5))
    c.key(8, **hit, hips=(0, -.26, -.20)); c.key(11, **hit, hips=(0, -.29, -.21))
    c.key(17, hips=(.01, -.12, -.16), yaw=-52, spine=(15, -2, 0), fl=(.15, -.40, .10, 8, 0), fr=(-.18, .26, .12, -50, 16), free=(-.16, -.28, -.05)); c.key(24); return c


def light2(rig):  # 8: the butt of the pole, rammed forward off the shoulder
    c = Clip(rig, 'Light2'); c.key(0)
    c.key(4, hips=(-.01, .05, -.17), yaw=-56, spine=(8, -4, 0), w=.8, sh=.4, r=(-.26, -.06, 1.36), l=-.24, a=-6, e=176)
    hit = dict(yaw=6, pitch=5, spine=(12, 22, 0), fl=(.15, -.44, .095, 12, 0), fr=(-.18, .28, .16, -30, 36), l=-.22, a=2, e=180, pr=(-.9, .3, -.7), **TWO)
    c.key(8, **hit, hips=(.02, -.22, -.18), r=(-.13, -.46, 1.30)); c.key(11, **hit, hips=(.02, -.25, -.19), r=(-.11, -.50, 1.30))
    c.key(17, hips=(.01, -.10, -.15), yaw=-20, spine=(10, 14, 0), fl=(.15, -.36, .10, 10, 0), fr=(-.18, .25, .12, -46, 16), w=.5, sh=.5, r=(-.22, -.28, 1.38), e=174); c.key(24); return c


def light3(rig):  # 11: off the shoulder and round, the whole body dragged after the bell
    c = Clip(rig, 'Light3'); c.key(0)
    c.key(5, hips=(-.03, .08, -.20), yaw=-72, spine=(8, -14, 0), **TWO, r=(-.34, .02, 1.24), a=-112, e=24, slide=-.12)
    hit = dict(pitch=5, fl=(.17, -.46, .095, 18, 0), fr=(-.18, .26, .16, -26, 38), slide=.05, pr=(-.8, .2, -.7), **TWO)
    c.key(8, hips=(0, -.06, -.20), yaw=-30, spine=(10, 4, 0), **{**hit, 'slide': -.02}, r=(-.30, -.26, 1.18), a=-62, e=10)
    c.key(11, hips=(.02, -.20, -.21), yaw=18, spine=(12, 14, 0), **hit, r=(-.12, -.42, 1.14), a=-6, e=4)
    c.key(15, hips=(.04, -.22, -.23), yaw=50, spine=(14, 22, 0), **hit, r=(.08, -.40, 1.10), a=62, e=-2)
    c.key(20, hips=(.04, -.16, -.22), yaw=46, spine=(14, 18, 0), fl=(.17, -.42, .095, 18, 0), fr=(-.18, .25, .14, -32, 28), **{**TWO}, slide=-.15, r=(.06, -.32, 1.12), a=58, e=30)
    c.key(27, hips=(.01, -.06, -.16), yaw=-6, spine=(9, 10, 0), fl=(.16, -.32, .10, 12, 0), fr=(-.19, .24, .11, -46, 12), sh=.3, w=.4, r=(-.18, -.24, 1.40), a=10, e=112, slide=-.10); c.key(35); return c


def heavy(rig):  # 26, 5, 20: heaved overhead, a moment of nothing, then all of it comes down
    c = Clip(rig, 'Heavy'); c.key(0)
    c.key(8, hips=(-.02, .06, -.26), yaw=-44, pitch=6, spine=(16, 0, 0), **{**TWO, 'sh': .5}, r=(-.24, -.18, 1.34), a=-4, e=176, slide=0.)
    c.key(18, hips=(-.02, .12, -.04), yaw=-34, pitch=-6, spine=(-14, 0, 0), fl=(.16, -.30, .14, 8, -12), fr=(-.19, .22, .10, -48, 4), **TWO, r=(-.13, -.14, 1.72), a=0, e=128, slide=-.05, pr=(-1, 0, -.2), pl=(1, -.2, -.2))
    c.key(22, hips=(0, .04, .0), yaw=-20, pitch=-2, spine=(-8, 4, 0), fl=(.16, -.42, .22, 8, -8), fr=(-.18, .24, .15, -44, 28), **TWO, r=(-.10, -.26, 1.76), a=0, e=104, slide=0., pr=(-1, 0, -.2), pl=(1, -.2, -.2))
    low = dict(fl=(.18, -.58, .095, 14, 0), fr=(-.19, .30, .160, -26, 42), kl=(.4, -1, .1), slide=0., pr=(-1, .3, -.3), pl=(1, .2, -.4), **TWO)
    c.key(26, hips=(.02, -.24, -.30), yaw=2, pitch=12, spine=(26, 8, 0), **low, r=(-.09, -.60, 1.02), a=0, e=6); c.key(31, hips=(.02, -.26, -.34), yaw=6, pitch=14, spine=(30, 8, 0), **low, r=(-.09, -.60, .92), a=0, e=-12)
    c.key(41, hips=(.01, -.16, -.26), yaw=-14, pitch=8, spine=(18, 6, 0), fl=(.17, -.44, .095, 12, 0), fr=(-.19, .27, .13, -40, 24), **{**TWO, 'w': .7}, r=(-.18, -.34, 1.22), a=-2, e=62, slide=-.12); c.key(51); return c


def launch(rig):  # 9, 5, 24: gets under them with the shoulder and stands up
    c = Clip(rig, 'Launch'); c.key(0)
    c.key(5, hips=(0, .02, -.42), yaw=-60, pitch=10, spine=(32, -6, 0), head=(-10, 0), fl=(.16, -.34, .095, 6, 0), kl=(.5, -1, .1), free=(-.10, -.24, -.30), fd=(-.7, -.3, .2), pl=(.8, -.6, -.2))
    c.key(9, hips=(0, -.24, -.06), yaw=-64, pitch=-2, spine=(8, -10, 0), head=(-8, 0), fl=(.14, -.42, .11, 4, 6), fr=(-.17, .16, .17, -44, 40), free=(0, -.36, .10), fd=(-.3, -.3, 1), pl=(.8, -.8, .3))
    c.key(14, hips=(0, -.24, .04), yaw=-56, pitch=-8, spine=(-10, -8, 0), head=(-14, 0), fl=(.14, -.38, .16, 4, 34), fr=(-.17, .10, .20, -44, 48), free=(.06, -.28, .34), fd=(-.1, -.2, 1), pl=(.9, -.6, .2))
    c.key(20, hips=(.0, -.16, -.08), yaw=-48, spine=(0, -2, 0), fl=(.15, -.36, .11, 8, 10), fr=(-.18, .20, .14, -48, 26), free=(.02, -.36, .12)); c.key(27, hips=(.0, -.08, -.18), yaw=-42, spine=(12, 4, 0), fl=(.16, -.32, .095, 10, 0), fr=(-.19, .24, .11, -52, 10)); c.key(38); return c


FLOAT = dict(hips=(0, 0, 0), yaw=-30, spine=(12, 6, 0), fl=(.17, -.14, .32, 10, 30), fr=(-.17, .20, .28, -20, 44))


def air1(rig):  # 10, 4, 14: shoulder first
    c = Clip(rig, 'Air1'); c.key(0, **FLOAT); c.key(5, **{**FLOAT, 'hips': (0, .08, .0), 'yaw': -20})
    hit = dict(hips=(0, -.22, .03), yaw=-70, pitch=8, spine=(28, -14, 0), head=(-6, 0), fl=(.15, -.10, .46, 4, 34), fr=(-.15, .50, .34, -30, 60), free=(-.28, .02, -.08), fd=(-.6, .1, .7), pl=(.2, -1, -.5)); c.key(10, **hit); c.key(14, **hit); c.key(28, **FLOAT); return c


def air2(rig):  # 9, 4, 14: a flat swing
    c = Clip(rig, 'Air2'); c.key(0, **FLOAT); c.key(5, **{**FLOAT, 'yaw': -66, 'spine': (8, -12, 0)}, **TWO, r=(-.33, .0, 1.30), a=-100, e=24, slide=-.15)
    legs = dict(fl=(.17, -.10, .44, 16, 36), fr=(-.16, .40, .36, -16, 58), **TWO)
    c.key(9, hips=(0, -.12, .02), yaw=14, spine=(12, 14, 0), **legs, r=(-.12, -.40, 1.24), a=-8, e=4, slide=0.); c.key(13, hips=(.02, -.14, .02), yaw=46, spine=(12, 22, 0), **legs, r=(.08, -.38, 1.18), a=60, e=-4, slide=0.)
    c.key(20, **{**FLOAT, 'yaw': 0}, sh=.3, w=.5, r=(-.18, -.24, 1.46), a=10, e=108, slide=-.10); c.key(27, **FLOAT); return c


def air3(rig):  # 13, 4, 18: the game adds the somersault; the bell comes over at the end of it
    c = Clip(rig, 'Air3'); c.key(0, **FLOAT)
    tuck = dict(hips=(0, 0, 0), yaw=-8, pitch=8, spine=(30, 0, 0), head=(12, 0), loose_head=True, fl=(.17, -.20, .52, 8, 40), fr=(-.17, -.08, .50, -8, 44), a=0, slide=-.10, pr=(-1, 0, -.3), pl=(1, 0, -.3), **TWO)
    c.key(4, **tuck, r=(-.14, -.32, 1.56), e=130); c.key(9, **tuck, r=(-.12, -.36, 1.60), e=112)
    low = dict(yaw=2, pitch=10, spine=(26, 8, 0), fl=(.18, -.16, .40, 10, 36), fr=(-.17, .40, .48, -12, 60), a=0, slide=0., **TWO)
    c.key(13, hips=(0, -.12, .02), **low, r=(-.10, -.56, 1.12), e=0); c.key(17, hips=(0, -.12, .0), **low, r=(-.10, -.54, .98), e=-28)
    c.key(26, **{**FLOAT, 'hips': (0, 0, -.06)}, sh=.2, w=.5, r=(-.20, -.30, 1.36), a=0, e=80, slide=-.10); c.key(35, **{**FLOAT, 'hips': (0, 0, -.10), 'fl': (.17, -.16, .13, 12, 14), 'fr': (-.18, .16, .16, -28, 24)}); return c


def air4(rig):  # 12, 4, 14: the whole body behind the bell's mouth
    c = Clip(rig, 'Air4'); c.key(0, **FLOAT); c.key(7, **{**FLOAT, 'yaw': -58, 'spine': (8, -4, 0)}, **TWO, r=(-.32, .04, 1.34), a=-40, e=60, slide=-.20)
    fly = dict(hips=(.01, -.22, .02), yaw=4, pitch=26, spine=(12, 16, 0), fl=(.15, .36, .48, 8, 60), fr=(-.15, .56, .40, -10, 64), a=0, slide=0., **TWO)
    c.key(12, **fly, r=(-.10, -.66, 1.20), e=8); c.key(16, **fly, r=(-.10, -.68, 1.18), e=4); c.key(22, **{**FLOAT, 'yaw': -14}, sh=.2, w=.5, r=(-.20, -.30, 1.42), a=0, e=90, slide=-.10); c.key(30, **FLOAT); return c


def chase(rig):  # 4, 28, 14: a thrown boulder, shoulder first
    c = Clip(rig, 'Chase'); c.key(0, hips=(0, 0, -.30), yaw=-46, pitch=12, spine=(24, 0, 0), fr=(-.19, .30, .15, -36, 34))
    fly = dict(yaw=-64, pitch=10, spine=(46, -8, 0), head=(-14, 0), fl=(.14, .30, .50, -8, 54), fr=(-.14, .66, .44, -26, 62), r=(-.28, .42, 1.0), free=(-.28, .04, -.16), fd=(-.6, .1, .6), **RAM)
    c.key(5, **{**fly, 'r': (-.44, .04, 1.10), 'a': 6, 'e': 180, 'slide': -.02}, hips=(0, -.10, -.03)); c.key(10, **fly, hips=(0, -.12, -.01)); c.key(18, **fly, hips=(0, -.12, .0)); c.key(32, **fly, hips=(0, -.10, -.03))
    c.key(38, hips=(0, -.12, -.32), pitch=9, spine=(24, 2, 0), fl=(.16, -.44, .10, 8, -6), sh=.7, a=0, e=176, r=(-.27, .02, 1.16), free=(-.12, -.32, -.06)); c.key(46); return c


def chase_hit(rig):
    c = Clip(rig, 'ChaseHit'); a = dict(fl=(.16, -.44, .13, 8, 0), fr=(-.18, .42, .24, -36, 54))
    c.key(0, **a, hips=(0, -.30, -.14), yaw=-70, pitch=10, spine=(32, -14, 0), free=(-.28, .02, -.08), fd=(-.6, .1, .7), pl=(.2, -1, -.5)); c.key(8, **a, hips=(0, -.30, -.20), yaw=-60, pitch=8, spine=(22, -8, 0), free=(-.24, -.18, -.06), fd=(-.5, -.1, .7), pl=(.3, -.8, -.6)); c.key(18); return c


def parry(rig):  # 32, the first 12 turn blows aside: everything behind the broken bell
    c = Clip(rig, 'Parry'); c.key(0, yaw=-50)
    b = dict(yaw=-72, pitch=4, spine=(14, -10, 0), head=(4, 0), fl=(.15, -.32, .095, 6, 0), fr=(-.19, .26, .10, -60, 4), free=(-.10, -.20, .29), fd=(-.3, -.1, .9), pl=(.4, -1, -.5), e=174)
    c.key(2, **b, hips=(0, .0, -.21)); c.key(12, **b, hips=(0, .01, -.225)); c.key(20, hips=(0, .01, -.15), yaw=-50, spine=(11, 0, 0)); c.key(32); return c


def parry_win(rig):  # rings them off
    c = Clip(rig, 'ParryWin'); b = dict(fl=(.16, -.40, .095, 8, 0), fr=(-.19, .27, .12, -54, 16), fd=(-.6, -.1, .8), pl=(.7, -1, -.2))
    c.key(0, **b, hips=(0, -.10, -.22), yaw=-74, spine=(20, -14, 0), free=(-.10, -.26, .24)); c.key(8, **b, hips=(0, -.16, -.17), yaw=-60, spine=(8, -8, 0), free=(.02, -.38, .08)); c.key(22); return c


def cast(rig):  # holds the bell out and strikes it with a fist
    c = Clip(rig, 'Cast'); b = dict(yaw=-16, sh=0., pr=(-1, .1, -.6), a=-26, slide=-.38)
    c.key(0); c.key(9, **b, spine=(-2, -6, 0), r=(-.27, -.32, 1.56), e=20, free=(.16, .10, -.28), fd=(0, -1, -.2), pl=(.9, .6, -.2))
    c.key(15, **b, spine=(-2, -14, 0), r=(-.26, -.34, 1.58), e=14, free=(.18, .14, -.26), fd=(0, -1, -.1), pl=(.9, .8, -.1))
    c.key(19, **b, spine=(8, 14, 0), r=(-.25, -.36, 1.58), e=12, free=(-.34, -.36, .04), fd=(-.8, -.7, 0), pl=(.9, -.1, -.3)); c.key(24, **b, spine=(6, 12, 0), r=(-.26, -.36, 1.58), e=13, free=(-.32, -.34, .04), fd=(-.8, -.7, 0), pl=(.9, -.1, -.3))
    c.key(35, **b, spine=(2, 2, 0), r=(-.27, -.34, 1.56), e=18, free=(-.05, -.36, -.04)); c.key(46); return c


OWN = dict(Run=run, Dodge=charge, Hop=hop, Sprint=sprint, RunIn=run_in, Walk=walk, StepF=step_f, StepS=step_s, Idle=idle, Rest=rest, Jump=jump, Touch=touch, Dive=dive, Vault=vault)
STRIKES = dict(Light1=light1, Light2=light2, Light3=light3, Heavy=heavy, Launch=launch, Air1=air1, Air2=air2, Air3=air3, Air4=air4, Chase=chase, ChaseHit=chase_hit, Parry=parry, ParryWin=parry_win, Cast=cast)


def seat(rig, n):
    fs = aq.frames(n, 2); K = aq.Keyer(rig)
    for f in fs: bpy.context.scene.frame_set(f); td.seat(rig); K.put(f, ['Pad'], [])


def make(rig, n):
    if n in OWN: OWN[n](rig)
    elif n in STRIKES: bake(STRIKES[n](rig), 1)
    else: (ar.down if n == 'Down' else aq.moves.MOVES[n])(rig); aq.carry(rig, n, floor=n not in aq.AIRBORNE, want=(-10, 160))
    seat(rig, n)


if __name__ == '__main__': aq.main(sys.argv[sys.argv.index('--') + 1:], 'Toll', td.skeleton, td.toll, td.bind, make, [*OWN, *STRIKES, *aq.BLOWS])
