"""Rewind's fight moves: how each blow lands on the body, the attacks, and what each technique adds.
One frame is one tick. Reactions start already at the moment of impact, because the game freezes there.
Keep attack timings in step with src/game/sim.ts (windup, active, recovery are noted beside each one)."""
import math
from animate_rewind import Clip, GUARD


def spin(deg, *p):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    q = (p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2])
    return q if len(p) == 3 else q + (p[3] + deg, p[4])


def play(rig, name, *keys):
    c = Clip(rig, name)
    for f, o in keys: c.key(f, **o)


HANG = dict(pl=(.6, .7, .2), pr=(-.6, .7, .2), curl=.35, loose_head=True)


# ---------------------------------------------------------------- being hit
def hit_jab(r):  # straight to the face: the head whips aside
    a = dict(yaw=-8, pitch=-8, spine=(-14, 18, 8), loose_head=True, curl=.6, hl=(.30, -.34, 1.12), hr=(-.38, -.20, 1.10), fr=(-.20, .30, .10, -40, 0))
    play(r, 'HitJab', (0, {**a, 'hips': (.03, .10, -.10), 'head': (-10, 46)}), (4, {**a, 'hips': (.05, .17, -.12), 'head': (-14, 58)}),
         (11, dict(hips=(.02, .10, -.13), spine=(14, 10, 3), head=(14, 14), hr=(-.28, -.26, 1.10), fr=(-.20, .27, .10, -42, 0))), (20, {}))


def hit_cross(r):  # the big right hand: the whole body is turned round
    a = dict(yaw=-66, pitch=-6, loose_head=True, curl=.45, hl=(.02, -.46, 1.02), hr=(-.42, .26, 1.16), pr=(-.7, .8, -.2),
             fl=(.12, -.10, .13, -20, 22), fr=(-.24, .36, .10, -70, 0))
    play(r, 'HitCross', (0, {**a, 'hips': (-.04, .12, -.13), 'spine': (4, -36, -14), 'head': (4, -44)}),
         (5, {**a, 'hips': (-.07, .20, -.19), 'spine': (12, -46, -18), 'head': (10, -50)}),
         (12, dict(hips=(-.02, .12, -.16), yaw=-44, spine=(18, -10, -6), head=(12, -8), fr=(-.21, .29, .10, -52, 0))), (20, {}))


def hit_upper(r):  # chin up, back arched, heels off the ground
    a = dict(yaw=-8, loose_head=True, curl=.3, pl=(.7, .7, -.2), pr=(-.7, .7, -.2))
    play(r, 'HitUpper', (0, {**a, 'hips': (0, .06, -.01), 'pitch': -14, 'spine': (-32, 6, 0), 'head': (-44, 6), 'hl': (.44, -.12, .98), 'hr': (-.46, -.02, .94),
                             'fl': (.13, -.20, .16, 6, 36), 'fr': (-.15, .14, .17, -14, 40)}),
         (6, {**a, 'hips': (0, .16, .03), 'pitch': -20, 'spine': (-40, 6, 0), 'head': (-50, 6), 'hl': (.54, -.02, 1.22), 'hr': (-.56, .06, 1.18),
              'fl': (.13, -.26, .22, 6, 20), 'fr': (-.15, .16, .15, -14, 40)}),
         (15, dict(hips=(0, .20, -.22), pitch=-4, spine=(20, 4, 0), head=(10, 0), hl=(.36, -.34, .92), hr=(-.40, -.20, .90), fr=(-.20, .46, .10, -30, 8), fl=(.16, -.16, .10, 8, 0), curl=.6)),
         (24, {}))


def hit_gut(r):  # folded in half around the blow, feet dragged backwards
    a = dict(yaw=-6, loose_head=True, curl=.35, pl=(.8, .3, .2), pr=(-.8, .3, .2))
    play(r, 'HitGut', (0, {**a, 'hips': (0, .30, -.12), 'pitch': 24, 'spine': (54, 0, 0), 'head': (-6, 0), 'hl': (.22, -.66, .92), 'hr': (-.24, -.62, .88),
                           'fl': (.14, -.22, .12, 6, -16), 'fr': (-.16, -.02, .12, -10, -14)}),
         (7, {**a, 'hips': (0, .40, -.22), 'pitch': 30, 'spine': (62, 0, 0), 'head': (18, 0), 'hl': (.20, -.62, .72), 'hr': (-.22, -.60, .70),
              'fl': (.16, -.24, .11, 8, -10), 'fr': (-.18, .02, .11, -14, -8)}),
         (18, dict(hips=(0, .16, -.26), yaw=-16, pitch=12, spine=(38, 6, 0), head=(-14, 0), hl=(.04, -.22, .96), hr=(-.26, -.30, .98), pl=(1, -.2, -.3), fr=(-.20, .30, .10, -30, 4))),
         (28, {}))


def hit_back(r):  # struck from behind
    a = dict(yaw=-10, loose_head=True, curl=.3, pl=(.6, .9, 0), pr=(-.6, .9, 0))
    play(r, 'HitBack', (0, {**a, 'hips': (0, -.14, -.06), 'pitch': 10, 'spine': (-34, 0, 0), 'head': (-34, 0), 'hl': (.46, .26, 1.10), 'hr': (-.46, .26, 1.08), 'fr': (-.17, .24, .17, -20, 40)}),
         (6, {**a, 'hips': (0, -.24, -.12), 'pitch': 16, 'spine': (-20, 0, 0), 'head': (-20, 0), 'hl': (.48, .12, 1.0), 'hr': (-.48, .12, .98), 'fl': (.14, -.46, .10, 4, 0), 'fr': (-.17, .22, .19, -20, 46)}),
         (14, dict(hips=(0, -.16, -.16), pitch=10, spine=(24, 4, 0), hl=(.24, -.42, 1.02), hr=(-.28, -.34, 1.0), fl=(.14, -.40, .10, 6, 0))), (24, {}))


def lifted(r):  # launched: arched like a bow, then limp
    a = dict(yaw=-6, **HANG)
    play(r, 'Launched', (0, {**a, 'hips': (0, .02, .02), 'pitch': -14, 'spine': (-38, 0, 0), 'head': (-46, 0), 'hl': (.32, .06, .80), 'hr': (-.34, .10, .78), 'fl': (.10, -.04, .20, 4, 60), 'fr': (-.10, .10, .17, -4, 60)}),
         (10, {**a, 'hips': (0, .02, .06), 'pitch': -34, 'spine': (-34, 0, 4), 'head': (-34, 8), 'hl': (.48, .34, .84), 'hr': (-.48, .40, .80), 'fl': (.12, -.38, .30, 4, 50), 'fr': (-.10, -.24, .16, -4, 60)}),
         (26, {**a, 'hips': (0, .02, .04), 'pitch': -58, 'spine': (-24, 6, 4), 'head': (-24, 12), 'hl': (.50, .56, .74), 'hr': (-.52, .60, .66), 'fl': (.14, -.62, .54, 6, 30), 'fr': (-.12, -.50, .34, -6, 40)}),
         (50, {**a, 'hips': (0, .02, .02), 'pitch': -70, 'spine': (-18, 8, 4), 'head': (-14, 14), 'hl': (.52, .60, .82), 'hr': (-.54, .62, .72), 'fl': (.14, -.70, .74, 6, 20), 'fr': (-.12, -.62, .48, -6, 30)}))


def air_fold(r):
    a = dict(yaw=-4, **{**HANG, 'pl': (.8, 0, .4), 'pr': (-.8, 0, .4)})
    play(r, 'AirHitA', (0, {**a, 'hips': (0, .18, 0), 'pitch': -20, 'spine': (56, 0, 0), 'head': (12, 0), 'hl': (.24, -.70, 1.06), 'hr': (-.26, -.68, 1.02), 'fl': (.12, -.76, .62, 4, 10), 'fr': (-.12, -.70, .50, -4, 20)}),
         (7, {**a, 'hips': (0, .26, .02), 'pitch': -26, 'spine': (62, 0, 0), 'head': (24, 0), 'hl': (.26, -.74, .90), 'hr': (-.28, -.72, .88), 'fl': (.12, -.80, .78, 4, 10), 'fr': (-.12, -.76, .64, -4, 20)}),
         (22, {**a, 'hips': (0, .06, .02), 'pitch': -48, 'spine': (4, 0, 0), 'head': (-10, 0), 'hl': (.46, .22, .96), 'hr': (-.48, .26, .90), 'fl': (.14, -.66, .56, 4, 30), 'fr': (-.12, -.52, .38, -4, 40)}))


def air_twist(r):
    a = dict(**HANG)
    play(r, 'AirHitB', (0, {**a, 'hips': (0, .10, 0), 'yaw': 50, 'pitch': -30, 'spine': (-16, 46, 18), 'head': (-10, 50), 'hl': (.60, .20, 1.30), 'hr': (-.20, -.58, 1.10), 'fl': (.24, -.30, .40, 40, 50), 'fr': (-.06, -.56, .52, 30, 40)}),
         (7, {**a, 'hips': (0, .16, .02), 'yaw': 74, 'pitch': -36, 'spine': (-20, 54, 22), 'head': (-14, 56), 'hl': (.62, .34, 1.34), 'hr': (-.10, -.66, 1.16), 'fl': (.34, -.26, .46, 50, 50), 'fr': (.02, -.62, .64, 40, 40)}),
         (22, {**a, 'hips': (0, .06, .02), 'yaw': 10, 'pitch': -50, 'spine': (-14, 10, 6), 'head': (-14, 14), 'hl': (.52, .40, .96), 'hr': (-.46, .24, .84), 'fl': (.16, -.60, .52, 6, 34), 'fr': (-.10, -.52, .36, -4, 40)}))


def flung(r):  # blasted away: hips first, arms and legs left behind
    a = dict(yaw=0, **{**HANG, 'pl': (.8, 0, .4), 'pr': (-.8, 0, .4)})
    play(r, 'Flung', (0, {**a, 'hips': (0, .22, 0), 'pitch': -18, 'spine': (60, 0, 0), 'head': (16, 0), 'hl': (.24, -.74, 1.10), 'hr': (-.26, -.72, 1.06), 'fl': (.12, -.76, .66, 4, 0), 'fr': (-.12, -.72, .54, -4, 10)}),
         (10, {**a, 'hips': (0, .24, .02), 'pitch': -34, 'spine': (48, 0, 0), 'head': (10, 0), 'hl': (.34, -.68, 1.24), 'hr': (-.36, -.66, 1.20), 'fl': (.14, -.80, .86, 4, 0), 'fr': (-.13, -.76, .70, -4, 10)}),
         (30, {**a, 'hips': (0, .10, .02), 'pitch': -62, 'spine': (6, 0, 0), 'head': (-14, 0), 'hl': (.58, -.10, 1.24), 'hr': (-.60, -.08, 1.20), 'fl': (.18, -.76, .82, 6, 0), 'fr': (-.15, -.68, .60, -6, 10)}))


def spiked(r):  # driven at the ground, back first
    a = dict(yaw=0, **{**HANG, 'pl': (.8, 0, .4), 'pr': (-.8, 0, .4)})
    play(r, 'Spiked', (0, {**a, 'hips': (0, .06, -.04), 'pitch': -64, 'spine': (40, 0, 0), 'head': (20, 0), 'hl': (.26, -.34, 1.50), 'hr': (-.28, -.32, 1.48), 'fl': (.12, -.50, 1.30, 4, 0), 'fr': (-.12, -.56, 1.16, -4, 10)}),
         (12, {**a, 'hips': (0, .06, -.10), 'pitch': -82, 'spine': (30, 0, 0), 'head': (10, 0), 'hl': (.34, -.10, 1.50), 'hr': (-.36, -.06, 1.46), 'fl': (.16, -.44, 1.42, 4, 0), 'fr': (-.14, -.52, 1.28, -4, 10)}))


def slam(r):  # hits the ground, bounces, rolls up
    a = dict(yaw=0, loose_head=True, curl=.3, pl=(.5, 0, .8), pr=(-.5, 0, .8), kl=(.4, -.2, 1), kr=(-.4, -.2, 1))
    play(r, 'Slam', (0, {**a, 'hips': (0, .24, -.74), 'pitch': -86, 'spine': (16, 0, 0), 'head': (-10, 0), 'hl': (.56, .30, .40), 'hr': (-.58, .26, .38), 'fl': (.20, -.46, .56, 6, 0), 'fr': (-.18, -.52, .44, -6, 0)}),
         (6, {**a, 'hips': (0, .26, -.52), 'pitch': -84, 'spine': (-22, 0, 0), 'head': (-24, 0), 'hl': (.60, .50, .20), 'hr': (-.62, .46, .20), 'fl': (.20, -.42, .20, 6, 0), 'fr': (-.18, -.44, .16, -6, 0)}),
         (13, {**a, 'hips': (0, .20, -.72), 'pitch': -70, 'spine': (34, 0, 0), 'head': (20, 0), 'hl': (.42, .24, .30), 'hr': (-.44, .20, .28), 'fl': (.18, -.34, .12, 6, 0), 'fr': (-.18, -.28, .11, -6, 0)}),
         (20, dict(hips=(0, .06, -.46), yaw=-14, pitch=10, spine=(40, 6, 0), head=(-10, 0), hl=(.26, -.40, .50), hr=(-.32, -.36, .30), curl=.4)), (26, dict(hips=(0, 0, -.16), spine=(14, 8, 0))))


def wall(r):  # back against a wall, then slides down it
    a = dict(yaw=0, loose_head=True, curl=.2, pl=(.6, .8, -.2), pr=(-.6, .8, -.2))
    play(r, 'WallSlam', (0, {**a, 'hips': (0, .16, .02), 'pitch': -6, 'spine': (-20, 0, 0), 'head': (-34, 0), 'hl': (.66, .18, 1.36), 'hr': (-.68, .18, 1.32), 'fl': (.20, -.16, .24, 16, 40), 'fr': (-.18, -.10, .20, -16, 40)}),
         (7, {**a, 'hips': (0, .18, -.04), 'pitch': -4, 'spine': (4, 0, 0), 'head': (18, 0), 'hl': (.62, .10, 1.10), 'hr': (-.64, .10, 1.06), 'fl': (.20, -.22, .10, 16, 0), 'fr': (-.18, -.16, .10, -16, 0)}),
         (17, dict(hips=(0, .16, -.34), yaw=-6, pitch=-2, spine=(34, 0, 0), head=(16, 0), loose_head=True, hl=(.34, -.24, .72), hr=(-.36, -.20, .70), curl=.4, fl=(.18, -.28, .10, 14, 0), fr=(-.18, -.10, .10, -16, 0))),
         (26, dict(hips=(0, 0, -.14), spine=(14, 8, 0))))


def land(r):
    play(r, 'Land', (0, dict(hips=(0, .06, -.50), yaw=-14, pitch=12, spine=(44, 4, 0), head=(-6, 0), hl=(.30, -.42, .62), hr=(-.26, -.46, .12), fl=(.18, -.26, .10, 10, 0), fr=(-.20, .22, .16, -30, 36), curl=.4)),
         (8, dict(hips=(0, .04, -.36), yaw=-18, pitch=8, spine=(28, 6, 0), hr=(-.30, -.38, .62))), (18, {}))


def recoil(r):  # parried: the arm is thrown wide and the chest is open
    a = dict(loose_head=True, curl=.3, pr=(-.6, .8, .2), pl=(.7, .7, -.2))
    play(r, 'Recoil', (0, {**a, 'hips': (0, .10, -.04), 'yaw': -44, 'pitch': -12, 'spine': (-24, -26, 0), 'head': (-16, 20), 'hr': (-.52, .24, 1.72), 'hl': (.46, -.10, 1.06), 'fr': (-.22, .32, .10, -50, 0), 'fl': (.13, -.16, .15, 6, -20)}),
         (9, {**a, 'hips': (0, .22, -.10), 'yaw': -56, 'pitch': -16, 'spine': (-28, -30, 0), 'head': (-18, 26), 'hr': (-.60, .38, 1.60), 'hl': (.52, .04, 1.16), 'fr': (-.24, .46, .10, -56, 0), 'fl': (.13, -.08, .16, 6, -24)}),
         (22, dict(hips=(.03, .16, -.18), yaw=-30, pitch=4, spine=(24, 2, 8), head=(16, -10), loose_head=True, hr=(-.44, .02, .86), hl=(.36, -.20, .88), curl=.4, fr=(-.21, .36, .10, -46, 0))), (36, {}))


# ---------------------------------------------------------------- heavy attacks: 26, 5, 20. One per technique.
def heavy_echo(r):  # wound back like a clock spring, then a full-body gauntlet haymaker
    play(r, 'HeavyEcho', (0, {}),
         (12, dict(hips=(-.05, .12, -.20), yaw=-70, pitch=4, spine=(10, -34, 0), hr=(-.40, .44, 1.06), hl=(.10, -.46, 1.28), pr=(-1, .4, .2), fl=(.15, -.26, .095, 4, 0), fr=(-.22, .30, .10, -60, 0))),
         (22, dict(hips=(-.06, .16, -.26), yaw=-82, pitch=6, spine=(14, -42, 0), hr=(-.34, .54, .98), hl=(.06, -.52, 1.32), pr=(-1, .4, .2), fl=(.16, -.24, .12, 4, -16), fr=(-.22, .32, .10, -66, 0))),
         (26, dict(hips=(.05, -.36, -.22), yaw=46, pitch=12, spine=(12, 44, 0), hr=(.02, -1.20, 1.24), hl=(.36, .10, 1.02), pl=(.7, .8, -.3), fl=(.16, -.58, .095, 14, 0), fr=(-.12, .30, .20, -6, 50))),
         (31, dict(hips=(.07, -.42, -.26), yaw=66, pitch=14, spine=(16, 56, 0), hr=(.36, -1.02, 1.00), hl=(.38, .22, .98), pl=(.7, .8, -.3), fl=(.16, -.60, .095, 14, 0), fr=(-.10, .28, .22, 4, 54))),
         (40, dict(hips=(.03, -.24, -.20), yaw=34, pitch=8, spine=(14, 24, 0), hr=(.12, -.66, .96), hl=(.26, -.12, 1.08), fl=(.15, -.44, .095, 10, 0), fr=(-.16, .24, .15, -20, 26))), (51, {}))


def heavy_world(r):  # arms thrown wide, then the space between them crushed shut
    play(r, 'HeavyWorld', (0, {}),
         (12, dict(hips=(0, .08, -.10), yaw=0, pitch=-6, spine=(-20, 0, 0), head=(4, 0), hl=(.72, .16, 1.40), hr=(-.74, .16, 1.38), pl=(.4, .9, -.3), pr=(-.4, .9, -.3), curl=.15, fl=(.20, -.18, .10, 14, 0), fr=(-.20, .16, .10, -20, 0))),
         (22, dict(hips=(0, .12, -.06), yaw=0, pitch=-8, spine=(-28, 0, 0), head=(6, 0), hl=(.72, .30, 1.52), hr=(-.74, .30, 1.50), pl=(.4, .9, -.3), pr=(-.4, .9, -.3), curl=.1, fl=(.20, -.20, .13, 14, -14), fr=(-.20, .18, .10, -20, 0))),
         (26, dict(hips=(0, -.34, -.24), yaw=0, pitch=14, spine=(24, 0, 0), hl=(.07, -1.08, 1.20), hr=(-.08, -1.08, 1.20), pl=(1, 0, -.3), pr=(-1, 0, -.3), curl=.1, fl=(.18, -.56, .095, 6, 0), fr=(-.17, .32, .18, -10, 44))),
         (31, dict(hips=(0, -.40, -.30), yaw=0, pitch=16, spine=(30, 0, 0), hl=(.05, -1.10, 1.06), hr=(-.06, -1.10, 1.06), pl=(1, 0, -.3), pr=(-1, 0, -.3), curl=.2, fl=(.18, -.58, .095, 6, 0), fr=(-.17, .32, .19, -10, 46))),
         (41, dict(hips=(0, -.22, -.20), yaw=-8, pitch=8, spine=(18, 0, 0), hl=(.20, -.66, 1.06), hr=(-.22, -.64, 1.04), curl=.5, fl=(.16, -.44, .095, 8, 0))), (51, {}))


def heavy_guilt(r):  # the verdict: a slow, straight-backed axe kick
    a = dict(yaw=4, curl=.8, kr=(-.1, -1, .2), pl=(.8, .6, -.2), pr=(-.8, .6, -.2))
    play(r, 'HeavyGuilt', (0, {}),
         (10, {**a, 'hips': (.05, .02, -.06), 'pitch': 0, 'spine': (4, 0, 0), 'fl': (.08, -.04, .095, 14, 0), 'fr': (-.10, -.34, .74, 0, 20), 'hl': (.42, -.10, 1.02), 'hr': (-.44, -.06, 1.02)}),
         (21, {**a, 'hips': (.06, .02, .02), 'pitch': -14, 'spine': (4, 0, 0), 'fl': (.07, -.02, .12, 14, 20), 'fr': (-.04, -.46, 1.66, 0, -20), 'hl': (.52, .04, 1.10), 'hr': (-.54, .06, 1.12)}),
         (26, {**a, 'hips': (.05, -.18, -.08), 'pitch': 8, 'spine': (14, 0, 0), 'fl': (.09, .06, .14, 14, 30), 'fr': (-.04, -.92, .56, 0, 0), 'hl': (.50, .16, 1.00), 'hr': (-.52, .18, 1.00)}),
         (31, {**a, 'hips': (.02, -.38, -.30), 'pitch': 16, 'spine': (26, 0, 0), 'fl': (.12, .22, .17, 14, 44), 'fr': (-.08, -.66, .10, 0, 0), 'hl': (.48, .10, .86), 'hr': (-.48, .08, .84)}),
         (41, dict(hips=(0, -.24, -.20), yaw=16, pitch=8, spine=(16, 4, 0), fl=(.14, .16, .13, 20, 24), fr=(-.14, -.50, .095, -6, 0), hl=(.24, -.30, 1.06), hr=(-.26, -.36, 1.06))), (51, {}))


def heavy_hud(r):  # a spinning backfist that looks away from you until it lands
    def turned(d, **o):
        return dict(yaw=d, loose_head=True, hl=spin(d, .26, -.24, 1.14), pl=spin(d, .7, .2, -.6), fl=spin(d, .15, -.10, .10, 10, 6), fr=spin(d, -.16, .12, .12, -10, 16), kl=spin(d, .15, -1, 0), kr=spin(d, -.3, -1, 0), **o)
    play(r, 'HeavyHud', (0, {}),
         (9, dict(hips=(-.02, .06, -.24), yaw=-58, spine=(20, -20, -6), head=(8, -8), hr=(-.10, -.34, .96), hl=(.20, -.30, 1.0), fl=(.15, -.22, .095, 0, 0))),
         (15, turned(60, hips=(0, .02, -.22), spine=(16, 10, 0), hr=spin(60, -.18, -.34, 1.06), pr=spin(60, -.8, 0, -.4))),
         (20, turned(170, hips=(0, -.02, -.18), spine=(12, 14, 0), hr=spin(170, -.30, -.26, 1.14), pr=spin(170, -.8, .2, -.3))),
         (24, turned(290, hips=(0, -.12, -.16), spine=(10, 20, 0), hr=spin(290, -.66, -.10, 1.28), pr=spin(290, -.6, .6, -.3))),
         (26, dict(hips=(.03, -.26, -.18), yaw=364, pitch=6, spine=(8, 24, 0), loose_head=True, head=(-6, -24), hr=(-.16, -1.10, 1.36), hl=(.42, .20, 1.02), pl=(.7, .8, -.3), pr=(-.8, .3, -.3), fl=(.15, -.46, .095, 14, 0), fr=(-.13, .24, .18, -10, 44))),
         (31, dict(hips=(.04, -.32, -.22), yaw=396, pitch=8, spine=(10, 40, 0), loose_head=True, head=(-8, -66), hr=(.40, -.86, 1.42), hl=(.44, .32, .98), pl=(.7, .8, -.3), pr=(-.6, -.2, -.6), fl=(.15, -.48, .095, 18, 0), fr=(-.10, .22, .20, 0, 48))),
         (41, dict(hips=(.02, -.18, -.16), yaw=356, spine=(12, 14, 0), loose_head=True, head=(0, -10), hr=(-.10, -.52, 1.12), fl=(.15, -.36, .095, 10, 0))), (51, {}))


# ---------------------------------------------------------------- launcher and air string
def launch(r):  # 9, 5, 24: drops low and kicks straight up
    play(r, 'Launch', (0, dict(hips=(0, -.04, -.12))),
         (5, dict(hips=(.02, .04, -.40), yaw=-16, pitch=16, spine=(34, -10, 0), hl=(.34, -.36, .60), hr=(-.34, -.10, .56), fl=(.14, -.20, .095, 10, 0), fr=(-.18, .30, .14, -20, 30))),
         (9, dict(hips=(.05, -.10, -.02), yaw=26, pitch=-24, spine=(-4, 10, 0), hl=(.52, .20, .98), hr=(-.46, .26, .92), pl=(.6, .8, .2), pr=(-.6, .8, .2), fl=(.07, -.02, .12, 20, 22), fr=(-.03, -.66, 1.42, 0, 30), kr=(-.1, -1, .4), curl=.6)),
         (14, dict(hips=(.05, -.10, .08), yaw=34, pitch=-34, spine=(-10, 14, 0), hl=(.56, .30, 1.10), hr=(-.50, .36, 1.00), pl=(.6, .8, .2), pr=(-.6, .8, .2), fl=(.07, .02, .20, 20, 50), fr=(-.03, -.42, 1.78, 0, 40), kr=(-.1, -1, .4), curl=.6)),
         (25, dict(hips=(.02, -.06, -.12), yaw=10, pitch=2, spine=(12, 4, 0), fl=(.11, .06, .095, 14, 0), fr=(-.12, -.40, .40, 0, 20), hl=(.36, -.16, 1.04), hr=(-.38, -.12, 1.02))), (38, {}))


def air_knee(r):  # 10, 4, 14
    a = dict(yaw=10, kr=(-.1, -1, .7), pl=(.6, .9, 0), pr=(-.6, .9, 0))
    play(r, 'Air1', (0, dict(hips=(0, 0, -.16), fl=(.12, -.06, .20, 6, 40), fr=(-.13, .20, .22, -10, 50))),
         (6, {**a, 'hips': (0, .06, 0), 'pitch': 8, 'spine': (16, 0, 0), 'hl': (.24, -.74, 1.42), 'hr': (-.24, -.72, 1.42), 'curl': .3, 'fl': (.11, .30, .24, 6, 60), 'fr': (-.10, .10, .40, 0, 60)}),
         (10, {**a, 'hips': (0, -.24, .08), 'pitch': -8, 'spine': (26, 10, 0), 'hl': (.30, -.30, 1.00), 'hr': (-.30, -.26, .98), 'fl': (.11, .46, .36, 6, 66), 'fr': (-.06, -.26, .66, 0, 60)}),
         (14, {**a, 'hips': (0, -.28, .10), 'pitch': -12, 'spine': (24, 12, 0), 'hl': (.32, -.18, .94), 'hr': (-.34, -.14, .92), 'fl': (.11, .50, .38, 6, 66), 'fr': (-.06, -.30, .76, 0, 60)}),
         (28, dict(hips=(0, 0, 0), spine=(10, 6, 0), fl=(.12, -.04, .20, 6, 46), fr=(-.13, .20, .26, -10, 56))))


def air_round(r):  # 9, 4, 14: roundhouse with the left leg
    a = dict(pl=(.6, .8, .1), pr=(-.6, .8, .1))
    play(r, 'Air2', (0, dict(hips=(0, 0, 0), fl=(.12, -.04, .30, 6, 46), fr=(-.13, .20, .26, -10, 56))),
         (5, {**a, 'yaw': 36, 'hips': (0, .06, .02), 'spine': (8, 26, 0), 'fl': (.42, .14, .72, 30, 50), 'fr': (-.10, .10, .22, 20, 56), 'kl': (.8, -.6, .4), 'hl': (.40, -.40, 1.20), 'hr': (-.30, -.20, 1.20)}),
         (9, {**a, 'yaw': -58, 'hips': (0, -.16, .06), 'pitch': -10, 'spine': (0, -24, -16), 'fl': (.06, -1.00, 1.22, -40, 40), 'fr': (-.12, .22, .26, -50, 60), 'kl': (.6, -.6, .8), 'hl': (.56, .22, 1.16), 'hr': (-.34, .16, 1.26)}),
         (13, {**a, 'yaw': -84, 'hips': (0, -.18, .06), 'pitch': -10, 'spine': (0, -34, -16), 'fl': (-.36, -.88, 1.22, -70, 40), 'fr': (-.10, .26, .28, -60, 60), 'kl': (.4, -.6, .8), 'hl': (.52, .32, 1.10), 'hr': (-.36, .20, 1.26)}),
         (27, dict(hips=(0, 0, 0), spine=(10, 6, 0), fl=(.12, -.04, .20, 6, 46), fr=(-.13, .20, .26, -10, 56))))


def air_axe(r):  # 13, 4, 18: the game adds the somersault, this adds the heel at the end of it
    tuck = dict(yaw=0, pitch=10, spine=(44, 0, 0), head=(16, 0), loose_head=True, hl=(.22, -.40, .72), hr=(-.24, -.40, .72), fl=(.12, -.16, .52, 4, 50), fr=(-.12, -.18, .54, -4, 50))
    a = dict(yaw=6, kr=(-.1, -1, .3), pl=(.7, .7, .1), pr=(-.7, .7, .1))
    play(r, 'Air3', (0, dict(hips=(0, 0, 0), fl=(.12, -.04, .24, 6, 46), fr=(-.13, .10, .30, -10, 56))), (4, tuck), (9, tuck),
         (13, {**a, 'hips': (0, -.16, .06), 'pitch': 6, 'spine': (18, 0, 0), 'fl': (.12, .30, .42, 6, 60), 'fr': (-.04, -.98, .82, 0, 0), 'hl': (.54, .18, 1.36), 'hr': (-.56, .20, 1.34)}),
         (17, {**a, 'hips': (0, -.22, .06), 'pitch': 24, 'spine': (30, 0, 0), 'fl': (.12, .46, .60, 6, 66), 'fr': (-.04, -.52, .08, 0, 10), 'hl': (.54, .30, 1.20), 'hr': (-.56, .32, 1.18)}),
         (35, dict(hips=(0, 0, -.10), spine=(14, 6, 0), fl=(.13, -.10, .14, 6, 26), fr=(-.15, .16, .18, -20, 36))))


def air_blast(r):  # 12, 4, 14: every bit of the body in one straight line behind the gauntlet
    play(r, 'Air4', (0, dict(hips=(0, 0, 0), fl=(.12, -.04, .24, 6, 46), fr=(-.13, .20, .26, -10, 56))),
         (8, dict(yaw=-70, hips=(0, .16, .02), pitch=0, spine=(6, -36, 0), hr=(-.30, .56, 1.16), hl=(.08, -.62, 1.34), pr=(-1, .4, .3), fl=(.14, -.26, .56, 0, 40), fr=(-.12, .14, .36, -30, 56))),
         (12, dict(yaw=50, hips=(.02, -.34, .06), pitch=26, spine=(10, 44, 0), hr=(.02, -1.30, 1.16), hl=(.44, .30, 1.06), pl=(.6, .9, .1), fl=(.12, .44, .52, 10, 66), fr=(-.12, .58, .34, 0, 66))),
         (16, dict(yaw=58, hips=(.02, -.38, .06), pitch=30, spine=(10, 50, 0), hr=(.08, -1.32, 1.12), hl=(.46, .38, 1.04), pl=(.6, .9, .1), fl=(.12, .50, .58, 10, 66), fr=(-.12, .64, .40, 0, 66))),
         (30, dict(hips=(0, 0, 0), spine=(12, 8, 0), fl=(.12, -.04, .20, 6, 46), fr=(-.13, .20, .26, -10, 56))))


def chase(r):  # 4, 28, 14: skims forward like a thrown spear
    fly = dict(yaw=-36, pitch=52, spine=(16, -20, 0), hr=(-.26, .14, 1.04), hl=(.16, -.98, 1.02), pr=(-1, .3, .4), fl=(.14, .66, .56, 0, 66), fr=(-.12, .86, .44, -6, 66), kl=(.2, -.6, -1), kr=(-.2, -.6, -1))
    play(r, 'Chase', (0, dict(hips=(0, 0, -.30), pitch=18, spine=(24, 0, 0), fr=(-.17, .30, .15, -20, 36))), (4, {**fly, 'hips': (0, -.10, -.06)}),
         (18, {**fly, 'hips': (0, -.12, -.02)}), (32, {**fly, 'hips': (0, -.10, -.06)}),
         (38, dict(hips=(0, -.16, -.30), pitch=14, spine=(22, 0, 0), fl=(.15, -.42, .10, 6, -8))), (46, {}))


def chase_hit(r):
    a = dict(pl=(.7, .8, 0), pr=(-1, -.4, .2), loose_head=False)
    play(r, 'ChaseHit', (0, {**a, 'hips': (.02, -.32, -.10), 'yaw': 60, 'pitch': 20, 'spine': (10, 40, 0), 'hr': (.04, -1.16, 1.20), 'hl': (.42, .26, 1.08), 'fl': (.13, -.40, .20, 10, 0), 'fr': (-.12, .48, .30, 0, 60)}),
         (8, {**a, 'hips': (.02, -.34, -.16), 'yaw': 66, 'pitch': 20, 'spine': (12, 44, 0), 'hr': (.12, -1.12, 1.12), 'hl': (.42, .30, 1.04), 'fl': (.13, -.46, .10, 10, 0), 'fr': (-.12, .44, .24, 0, 56)}), (18, {}))


def parry(r):  # 32 in all, the first 12 turn blows aside
    a = dict(yaw=18, spine=(6, 20, 0), hl=(.20, -.30, 1.06), pr=(-1, .1, -.6), fl=(.17, -.28, .095, 10, 0), fr=(-.20, .24, .10, -36, 4))
    play(r, 'Parry', (0, dict(hr=(-.34, -.24, 1.14))), (2, {**a, 'hips': (0, -.02, -.16), 'hr': (.06, -.54, 1.50)}), (12, {**a, 'hips': (0, -.02, -.17), 'hr': (.10, -.52, 1.50)}), (20, dict(hips=(0, 0, -.12), yaw=0, hr=(-.08, -.42, 1.30))), (32, {}))


def parry_win(r):
    a = dict(pr=(-.6, .6, -.4), pl=(.9, .2, -.5), fl=(.18, -.40, .095, 12, 0), fr=(-.20, .28, .11, -34, 10))
    play(r, 'ParryWin', (0, {**a, 'hips': (0, -.10, -.20), 'yaw': -10, 'spine': (8, -14, 0), 'hr': (-.62, -.38, 1.52), 'hl': (.18, -.34, 1.10)}),
         (9, {**a, 'hips': (0, -.12, -.24), 'yaw': -40, 'spine': (10, -30, 0), 'hr': (-.72, .06, 1.34), 'hl': (.12, -.44, 1.16)}), (22, {}))


# ---------------------------------------------------------------- techniques: stance and cast
def stance(rig, name, make):
    c = Clip(rig, name)
    for f in range(0, 97, 12): c.key(f, **make(2 * math.pi * f / 96))


def idle_world(r):  # wide and low, open hands holding the space in front
    stance(r, 'IdleWorld', lambda a: dict(yaw=-6, hips=(0, .02, -.16 + .012 * math.sin(a)), spine=(10 - 2 * math.sin(a), 2, 0), curl=.2,
           hl=(.13, -.45, 1.22 + .02 * math.sin(a - .8)), hr=(-.17, -.24, .98 + .02 * math.sin(a - 1.4)), pl=(.45, .2, -1), pr=(-.5, 1, -.2),
           fl=(.24, -.14, .095, 20, 0), fr=(-.26, .14, .10, -34, 0)))


def idle_guilt(r):  # upright and still, one hand behind the back
    stance(r, 'IdleGuilt', lambda a: dict(yaw=-34, hips=(0, 0, -.035 + .008 * math.sin(a)), pitch=0, spine=(-3 - 1.5 * math.sin(a), 4, 0), head=(3, 0), curl=.35,
           hl=(.05, -.25, 1.10 + .010 * math.sin(a - .8)), hr=(-.06, .20, .96), pl=(.5, .6, -.8), pr=(-1, .5, 0),
           fl=(.07, -.14, .095, 4, 0), fr=(-.11, .12, .095, -50, 0)))


def idle_hud(r):  # loose and never quite still
    stance(r, 'IdleHud', lambda a: dict(yaw=-18 + 5 * math.sin(a), hips=(.035 * math.sin(a), 0, -.13 + .028 * math.sin(2 * a)), spine=(16, 6, 7 * math.sin(a)), head=(-2, 6 * math.sin(a)), curl=.45,
           hl=(.22, -.20, .86 + .03 * math.sin(2 * a - .6)), hr=(-.25, -.14, .84 + .03 * math.sin(2 * a - 1.2)), pl=(.45, 1, -.1), pr=(-.5, 1, -.1),
           fl=(.16, -.20, .10, 12, 4 + 4 * math.sin(2 * a)), fr=(-.18, .16, .11, -26, 10)))


def cast_echo(r):  # raises the clock on the gauntlet and winds it back
    a = dict(yaw=-14, pr=(-1, -.2, -.2), pl=(.9, -.2, -.5), curl=.6)
    play(r, 'CastEcho', (0, {}), (8, {**a, 'spine': (-6, 0, 0), 'hr': (.06, -.42, 1.46), 'hl': (.30, -.40, 1.40)}), (15, {**a, 'spine': (-8, 6, 0), 'hr': (.08, -.42, 1.48), 'hl': (.02, -.46, 1.56)}),
         (22, {**a, 'spine': (4, -24, 0), 'hr': (-.22, -.42, 1.40), 'hl': (.34, -.40, 1.20)}), (34, {**a, 'spine': (4, -28, 0), 'hr': (-.26, -.40, 1.38), 'hl': (.40, -.34, 1.14)}), (46, {}))


def cast_world(r):  # gathers the arena in and claps it shut
    a = dict(yaw=0, pl=(.8, .4, -.4), pr=(-.8, .4, -.4), curl=.1)
    play(r, 'CastWorld', (0, {}), (10, {**a, 'spine': (-18, 0, 0), 'hl': (.70, .06, 1.62), 'hr': (-.72, .06, 1.60)}), (15, {**a, 'spine': (-20, 0, 0), 'hl': (.72, .10, 1.66), 'hr': (-.74, .10, 1.64)}),
         (20, {**a, 'spine': (16, 0, 0), 'hl': (.05, -.56, 1.28), 'hr': (-.06, -.56, 1.28), 'pl': (1, 0, -.2), 'pr': (-1, 0, -.2)}), (34, {**a, 'spine': (18, 0, 0), 'hl': (.05, -.54, 1.24), 'hr': (-.06, -.54, 1.24), 'pl': (1, 0, -.2), 'pr': (-1, 0, -.2)}), (46, {}))


def cast_guilt(r):  # an arm raised high, brought down to accuse
    play(r, 'CastGuilt', (0, {}), (10, dict(yaw=-20, spine=(-14, -10, 0), hr=(-.26, .02, 1.98), hl=(.20, .06, .98), pr=(-1, .4, 0), curl=.05)), (15, dict(yaw=-20, spine=(-16, -12, 0), hr=(-.26, .06, 2.0), hl=(.20, .08, .98), pr=(-1, .4, 0), curl=.05)),
         (19, dict(yaw=10, spine=(10, 30, 0), hr=(-.06, -1.0, 1.36), hl=(.22, .14, .98), pr=(-.8, 0, -.5), curl=.05)), (34, dict(yaw=10, spine=(8, 32, 0), hr=(-.06, -1.0, 1.38), hl=(.22, .14, .98), pr=(-.8, 0, -.5), curl=.05)), (46, {}))


def cast_hud(r):  # grabs their view and rips it apart
    a = dict(yaw=0, pl=(.9, .2, -.4), pr=(-.9, .2, -.4))
    play(r, 'CastHud', (0, {}), (8, {**a, 'spine': (8, 0, 0), 'hl': (.09, -.66, 1.46), 'hr': (-.10, -.66, 1.46), 'curl': .5}), (13, {**a, 'spine': (12, 0, 0), 'hl': (.06, -.60, 1.44), 'hr': (-.07, -.60, 1.44), 'curl': 1}),
         (18, {**a, 'spine': (-16, 0, 0), 'hl': (.70, -.20, 1.62), 'hr': (-.72, -.20, 1.12), 'curl': 1}), (32, {**a, 'spine': (-18, 0, 0), 'hl': (.72, -.14, 1.66), 'hr': (-.74, -.14, 1.08), 'curl': 1}), (46, {}))


MOVES = dict(HitJab=hit_jab, HitCross=hit_cross, HitUpper=hit_upper, HitGut=hit_gut, HitBack=hit_back, Launched=lifted, AirHitA=air_fold, AirHitB=air_twist,
             Flung=flung, Spiked=spiked, Slam=slam, WallSlam=wall, Land=land, Recoil=recoil,
             HeavyEcho=heavy_echo, HeavyWorld=heavy_world, HeavyGuilt=heavy_guilt, HeavyHud=heavy_hud,
             Launch=launch, Air1=air_knee, Air2=air_round, Air3=air_axe, Air4=air_blast, Chase=chase, ChaseHit=chase_hit, Parry=parry, ParryWin=parry_win,
             IdleWorld=idle_world, IdleGuilt=idle_guilt, IdleHud=idle_hud, CastEcho=cast_echo, CastWorld=cast_world, CastGuilt=cast_guilt, CastHud=cast_hud)
MOOD = dict(Idle='calm', Rest='calm', Run='calm', Sprint='focus', Walk='calm', Jump='focus', Touch='focus', Dive='focus', Vault='focus', Step='calm', Dodge='focus', Hop='focus', Heavy='shout', Launch='shout', Air='shout', Chase='shout', Parry='focus', Cast='focus', Launched='shock', AirHit='pain', Flung='shock', Recoil='shock', Land='tired', Down='out')


def mood_of(name):
    return MOOD[max((p for p in MOOD if name.startswith(p)), key=len)] if any(name.startswith(p) for p in MOOD) else 'pain'
