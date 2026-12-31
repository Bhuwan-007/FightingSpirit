"""What stands about in a Japanese back street. The front of each looks down -Y; things that belong against a wall have it behind them (+Y)."""
import random
from street_kit import *
from street_cars import INK, RUBBER, DARK, CHROME, GLASSY, WHITE, LAMP, REDL, ORANGE, BODY

STEEL, CONCRETE, WOOD, PAPER = (.30, .31, .34), (.30, .29, .28), (.27, .17, .10), (.55, .52, .44)
T = lambda x, y, z: Matrix.Translation((x, y, z))
RX = lambda a: Matrix.Rotation(a, 4, 'X')
RY = lambda a: Matrix.Rotation(a, 4, 'Y')
RZ = lambda a: Matrix.Rotation(a, 4, 'Z')


def vending():
    k = Model('vending'); W, D, H = .58, .40, 1.85
    k.box(-W, W, -D + .04, D, .06, H, BODY, PAINT, r=.02); k.box(-W + .04, W - .04, -D + .08, D - .04, 0, .07, INK)
    k.box(-W, W, -D, -D + .05, .10, H - .01, BODY, PAINT, r=.015); k.box(-W + .05, W - .05, -D - .006, -D + .01, .86, 1.70, (.015, .02, .03)); k.box(-W + .07, W - .07, -D - .009, -D, .88, 1.68, (.70, .86, .98), GLOW)
    hues = [(.55, .06, .05), (.07, .26, .50), (.55, .42, .06), (.10, .34, .14), (.50, .50, .48), (.20, .09, .05), (.50, .20, .05)]; rnd = random.Random(2)
    for row in range(3):
        z = .915 + row * .262; k.box(-W + .07, W - .07, -D - .030, -D, z - .022, z - .008, STEEL)
        for i in range(9):
            x = -.44 + i * .11; c = hues[rnd.randrange(7)]; tall = row == 0 or rnd.random() < .3; h = .155 if tall else .115
            k.lathe([(0, z), (.030, z), (.031, z + h * .72), (.013 if tall else .029, z + h * .92), (.012 if tall else .024, z + h), (0, z + h)], c, seg=10, m=T(x, -D - .030, 0)); k.box(x - .032, x + .032, -D - .064, -D - .058, z + .03, z + .07, (.55, .54, .5))
            k.box(x - .022, x + .022, -D - .040, -D - .030, z - .034, z - .012, (.50, .10, .08) if rnd.random() < .25 else (.10, .55, .30), GLOW)
    k.box(.26, .47, -D - .012, -D, .52, .80, (.10, .10, .12), r=.008); k.box(.29, .44, -D - .018, -D, .73, .77, (.65, .10, .06), GLOW); k.box(.32, .335, -D - .022, -D, .60, .68, CHROME, METAL); k.box(.39, .43, -D - .02, -D, .60, .64, CHROME, METAL)
    k.box(-.40, .40, -D - .014, -D, .20, .42, INK, r=.01); k.box(-.37, .37, -D - .024, -D - .01, .22, .40, (.09, .09, .11), GLASS, r=.008)
    k.text('つめたい', .075, (.06, .25, .55), m=T(-.22, -D - .003, .79)); k.text('冷', .20, (.55, .54, .5), m=T(-.40, -D - .003, .56)); k.text('お茶', .13, (.55, .54, .5), m=T(-.08, -D - .003, .58))
    for s in (-1, 1): k.text('自動販売機', .13, (.55, .54, .5), m=T(s * (W + .002), 0, .98) @ RZ(s * pi / 2) @ T(0, 0, .35))
    return k


def pole():
    """A power pole with its crossarms, transformer, street lamp and too many cables. The lamp is on the +X side."""
    k = Model('pole'); k.lathe([(.165, 0), (.155, 1.2), (.105, 8.45), (0, 8.47)], CONCRETE, seg=14)
    k.lathe([(.170, .9), (.170, 1.75)], (.45, .36, .04), seg=14)
    for i in range(6): a = i * 1.05; k.box(-.022, .022, -.174, -.166, .92, 1.73, INK, m=RZ(a) @ Matrix.Shear('XZ', 4, (.0, 0)))
    k.box(-.10, .10, -.165, -.150, 1.95, 2.5, (.06, .16, .30)); k.text('霧淵町', .12, WHITE, m=T(0, -.167, 2.36)); k.text('四丁目', .10, WHITE, m=T(0, -.167, 2.12))
    for z, w in ((7.67, 1.05), (6.86, .85)):
        k.box(-w, w, -.16, -.08, z - .05, z + .05, STEEL, METAL)
        for x in ((-.98, -.7, .7, .98) if w > 1 else (-.75, 0, .75)): k.lathe([(.02, 0), (.055, .03), (.03, .06), (.055, .09), (.03, .12), (.045, .15), (0, .17)], (.50, .50, .48), seg=10, m=T(x, -.12, z + .04))
        for s in (-1, 1): k.tube([(s * w * .6, -.12, z - .04), (s * .10, -.10, z - .50)], .018, STEEL, METAL, seg=6)
    k.lathe([(0, 5.72), (.23, 5.74), (.25, 5.80), (.25, 6.42), (.23, 6.48), (0, 6.52)], (.32, .33, .34), seg=16, m=T(-.42, 0, 0)); k.tube([(-.42, 0, 5.95), (-.05, 0, 5.95)], .04, STEEL, METAL)
    for i in range(6): a = i * pi / 3; k.box(-.42 + .24 * cos(a) - .015, -.42 + .24 * cos(a) + .015, .24 * sin(a) - .015, .24 * sin(a) + .015, 5.84, 6.38, (.24, .25, .26))
    for x in (-.52, -.32): k.lathe([(.03, 6.50), (.05, 6.55), (.03, 6.60), (.05, 6.65), (0, 6.70)], (.42, .22, .14), seg=8, m=T(x, 0, 0)); k.tube([(x, 0, 6.70), (x * .8, -.08, 7.1), (x * 1.6, -.12, 7.65)], .012, INK, seg=5)
    k.tube([(.10, 0, 4.55), (.45, 0, 4.92), (.80, 0, 4.98)], .028, STEEL, METAL, seg=8); k.box(.60, 1.22, -.11, .11, 4.90, 5.00, (.33, .34, .36), r=.03)
    k.box(.12, .30, -.12, .12, 3.0, 3.42, (.34, .34, .33), r=.012); k.box(-.14, .14, -.32, -.14, 3.7, 4.1, (.30, .31, .32), r=.012)
    for i, x in enumerate((-.06, 0, .07)): k.tube([(x, .165, .1), (x, .155, 2), (x + .02, .14, 4), (x, .12, 6), (x, .10, 7.4)], .016, INK, seg=5)
    for z in (1.85, 2.7, 3.5, 4.4, 5.3): k.lathe([(.172 - z * .0068, z), (.176 - z * .0068, z + .02), (.172 - z * .0068, z + .04)], STEEL, METAL, seg=14)
    for i in range(9): z = 2.9 + i * .42; s = 1 if i % 2 else -1; k.tube([(0, s * .10, z), (0, s * .27, z)], .011, STEEL, METAL, seg=5)
    k.tube([(.05, -.14, 5.2), (.24, -.20, 5.0), (.26, -.16, 4.7), (.10, -.15, 4.6), (.0, -.17, 4.8), (.05, -.16, 5.1)], .014, INK, seg=5)
    return k


def signal():
    """Traffic lights over the road: the arm reaches out to +X."""
    k = Model('signal'); k.lathe([(.16, 0), (.16, .04), (.10, .06), (.095, 2), (.075, 5.6), (0, 5.62)], (.36, .37, .38), METAL, seg=14); k.tube([(0, 0, 5.05), (1.2, 0, 5.25), (3.1, 0, 5.35)], [.05, .045, .035], (.36, .37, .38), METAL)
    k.tube([(0, 0, 5.5), (1.7, 0, 5.32)], .016, STEEL, METAL, seg=5); m = T(2.55, 0, 5.05)
    k.box(-.62, .62, -.09, .10, -.19, .19, (.15, .16, .17), r=.03, m=m)
    for x, c, kind in ((-.40, (.05, .75, .50), GREEN), (0, (.85, .50, .06), BLINK), (.40, (.90, .06, .04), RED)):
        k.lathe([(.145, 0), (.145, .02), (0, .035)], c, kind, seg=20, m=m @ T(x, -.09, 0) @ RX(pi / 2)); k.lathe([(.165, 0), (.165, .02), (.150, .02), (.150, 0)], INK, seg=20, m=m @ T(x, -.09, 0) @ RX(pi / 2))
        vs = [(x + .165 * cos(a), -.09 - d, .165 * sin(a)) for d in (0, .20) for a in (lerp(-.15, pi + .15, i / 12) for i in range(13))]; k.mesh([m @ V(v) for v in vs], [(i, i + 1, i + 14, i + 13) for i in range(12)], INK, smooth=60)
    k.box(2.05, 3.05, -.01, .02, 5.42, 5.72, (.05, .13, .32)); k.text('辻', .22, WHITE, m=T(2.35, -.013, 5.57)); k.text('Tsuji', .15, WHITE, m=T(2.72, -.013, 5.57))
    # The one for people on foot.
    k.tube([(0, 0, 2.75), (-.20, -.10, 2.75)], .025, STEEL, METAL, seg=6); m = T(-.24, -.16, 2.62)
    k.box(-.15, .15, -.09, .09, -.28, .28, (.15, .16, .17), r=.02, m=m)
    for z, c, kind in ((.135, (.90, .07, .05), RED), (-.135, (.03, .40, .25), GREEN)):
        k.box(-.11, .11, -.098, -.088, z - .11, z + .11, (.03, .03, .035), m=m); k.lathe([(.022, 0), (0, .004)], c, kind, seg=10, m=m @ T(0, -.099, z + .07) @ RX(pi / 2)); k.box(-.026, .026, -.104, -.099, z - .02, z + .04, c, kind, m=m)
        for s in (-1, 1): k.box(-.011, .011, -.104, -.099, -.075, 0, c, kind, m=m @ T(s * .013, 0, z - .015) @ RY(-s * (.35 if kind == GREEN else .05)))
    k.box(-.075, .075, -.17, -.08, 1.0, 1.24, (.48, .36, .04), r=.012); k.lathe([(.03, 0), (.028, .02), (0, .024)], (.55, .06, .05), seg=12, m=T(0, -.17, 1.09) @ RX(pi / 2)); k.box(-.18, .18, .10, .30, 1.7, 2.3, (.34, .35, .35), r=.012)
    return k


def rail():
    """Two metres of the white rail between pavement and road, running along X."""
    k = Model('rail'); c = (.50, .50, .47)
    for x in (-.93, .93): k.tube([(x, 0, 0), (x, 0, .74), (x * .985, 0, .80), (x * .95, 0, .82)], .030, c, METAL, seg=10); k.lathe([(.07, 0), (.07, .015), (.035, .03)], STEEL, METAL, seg=10, m=T(x, 0, 0))
    k.tube([(-.90, 0, .82), (.90, 0, .82)], .030, c, METAL, seg=10)
    for z in (.36, .60): k.tube([(-.93, 0, z), (.93, 0, z)], .020, c, METAL, seg=8)
    k.box(-.13, .13, -.026, -.018, .40, .56, (.45, .05, .05)); return k


def cone():
    k = Model('cone'); k.box(-.18, .18, -.18, .18, 0, .035, (.45, .10, .03), r=.012); k.lathe([(.135, .035), (.10, .22), (.030, .68), (.022, .70), (0, .70)], (.62, .13, .03), seg=18)
    for a, b in ((.26, .36), (.47, .55)): r = lambda z: .135 - .105 * (z - .035) / .645 + .002; k.lathe([(r(a), a), (r(b), b)], (.60, .60, .57), seg=18)
    return k


def barrier():
    k = Model('barrier')
    for s in (-1, 1):
        for d in (-1, 1): k.tube([(s * .62, d * .24, 0), (s * .62, 0, .98)], .020, (.50, .36, .04), METAL, seg=7)
    k.box(-.75, .75, -.05, -.02, .70, .92, (.55, .42, .04))
    for i in range(6): x = -.62 + i * .25; k.mesh([(x - .10, -.053, .70), (x, -.053, .70), (x + .10, -.053, .92), (x, -.053, .92)], [(0, 1, 2, 3)], INK)
    k.box(-.75, .75, -.04, -.015, .38, .50, (.55, .42, .04))
    for s in (-1, 1): k.lathe([(.05, .98), (.05, 1.02), (.045, 1.09), (0, 1.12)], (.95, .12, .05), BLINK, seg=12, m=T(s * .62, 0, 0))
    k.text('立入禁止', .13, INK, m=T(0, -.042, .44)); return k


def wheel(k, x, r, c=(.42, .43, .46), n=14, t=.017):
    P = [(x + r * cos(a), 0, r + .0 + r * sin(a)) for a in (i * 2 * pi / 26 for i in range(26))]; k.tube(P, t, RUBBER, seg=6, closed=True)
    k.tube([(x + (r - .024) * cos(a), 0, r + (r - .024) * sin(a)) for a in (i * 2 * pi / 26 for i in range(26))], .008, c, METAL, seg=5, closed=True)
    for i in range(n): a = i * 2 * pi / n; s = .03 if i % 2 else -.03; k.tube([(x, s, r), (x + (r - .024) * cos(a), 0, r + (r - .024) * sin(a))], .0022, c, METAL, seg=3)
    k.lathe([(.022, -.04), (.026, 0), (.022, .04)], c, METAL, seg=8, m=T(x, 0, r) @ RX(pi / 2))


def bicycle():
    """A shopping bicycle, along X, front to -X."""
    k = Model('bicycle'); r = .325; wheel(k, -.54, r); wheel(k, .52, r); c = BODY; q = PAINT; head, seat, crank = V((-.36, 0, .80)), V((.17, 0, .72)), V((.06, 0, .28))
    for a, b, w in ((head, crank, .018), (head + V((.02, 0, -.12)), crank + V((.03, 0, .10)), .013), (crank, seat, .016)): k.tube([a, b], w, c, q, seg=7)
    for s in (-1, 1): k.tube([crank + V((0, s * .02, 0)), (.52, s * .055, r)], .010, c, q, seg=6); k.tube([seat + V((-.01, s * .015, -.10)), (.52, s * .055, r)], .009, c, q, seg=6); k.tube([head + V((-.02, s * .02, -.13)), (-.50, s * .05, .50), (-.54, s * .055, r)], .012, c, q, seg=6)
    k.tube([head + V((-.03, 0, -.14)), head + V((.03, 0, .16))], .018, CHROME, METAL, seg=7); g = head + V((.03, 0, .19))
    k.tube([g + V((.24, -.27, -.02)), g + V((.10, -.24, .02)), g + V((-.02, -.10, .03)), g, g + V((-.02, .10, .03)), g + V((.10, .24, .02)), g + V((.24, .27, -.02))], .011, CHROME, METAL, seg=6)
    for s in (-1, 1): k.tube([g + V((.15, s * .252, .006)), g + V((.25, s * .272, -.022))], .017, INK, seg=7)
    k.tube([seat, seat + V((.03, 0, .13))], .012, CHROME, METAL, seg=6); k.box(-.12, .14, -.075, .075, .86, .92, (.05, .035, .03), r=.028, m=T(.21, 0, 0))
    for x, a0, a1 in ((-.54, .3, 2.6), (.52, .1, 2.8)): k.tube([(x + (r + .035) * cos(a), 0, r + (r + .035) * sin(a)) for a in (lerp(a0, a1, i / 12) for i in range(13))], .022, c, q, seg=6)
    # Basket and carrier.
    X = -.58
    for z, w, d in ((.62, .13, .11), (.70, .145, .125), (.78, .16, .14), (.86, .175, .155)): k.tube([(X - w, -d, z), (X + w * .8, -d, z), (X + w * .8, d, z), (X - w, d, z)], .005, CHROME, METAL, seg=4, closed=True)
    for i in range(6):
        u = i / 5
        for s in (-1, 1): k.tube([(X + lerp(-.13, .104, u), s * .11, .62), (X + lerp(-.175, .14, u), s * .155, .86)], .004, CHROME, METAL, seg=4)
        k.tube([(X - .13, lerp(-.11, .11, u), .62), (X - .175, lerp(-.155, .155, u), .86)], .004, CHROME, METAL, seg=4); k.tube([(X - .13, lerp(-.11, .11, u), .62), (X + .104, lerp(-.11, .11, u), .62)], .004, CHROME, METAL, seg=4)
    for y in (-.06, 0, .06): k.tube([(.30, y, .71), (.78, y, .70)], .006, CHROME, METAL, seg=5)
    for s in (-1, 1): k.tube([(.70, s * .06, .70), (.52, s * .06, r)], .006, CHROME, METAL, seg=5)
    k.lathe([(.085, -.006), (.085, .006)], CHROME, METAL, seg=16, m=T(*crank) @ T(0, -.05, 0) @ RX(pi / 2)); k.tube([crank + V((0, -.07, 0)), crank + V((.10, -.07, -.12))], .009, CHROME, METAL, seg=5); k.tube([crank + V((0, .07, 0)), crank + V((-.10, .07, .12))], .009, CHROME, METAL, seg=5)
    k.box(-.045, .045, -.03, .03, -.012, .012, INK, m=T(*(crank + V((.10, -.11, -.12))))); k.box(-.045, .045, -.03, .03, -.012, .012, INK, m=T(*(crank + V((-.10, .11, .12)))))
    k.tube([(.50, -.07, .0), (.56, -.06, .25)], .009, STEEL, METAL, seg=5); k.lathe([(0, 0), (.035, .01), (.035, .05), (0, .055)], LAMP, HEAD, seg=10, m=T(-.42, 0, .66) @ RY(-pi / 2)); k.box(.86, .875, -.03, .03, .52, .58, REDL, TAIL); return k


def scooter():
    """A small delivery scooter, along X, front to -X."""
    k = Model('scooter'); c = BODY; q = PAINT
    for x in (-.60, .56): k.tube([(x + .185 * cos(a), 0, .235 + .185 * sin(a)) for a in (i * 2 * pi / 22 for i in range(22))], .050, RUBBER, seg=8, closed=True); k.lathe([(.14, -.03), (.13, -.02), (.03, -.045), (.03, .045), (.13, .02), (.14, .03)], (.36, .37, .40), METAL, seg=18, m=T(x, 0, .235) @ RX(pi / 2))
    k.tube([(-.60, 0, .52), (-.44, 0, .50), (-.36, 0, .45)], [.05, .075, .05], c, q, seg=10); k.tube([(-.60, -.075, .235), (-.50, -.06, .56), (-.38, 0, .92)], .017, STEEL, METAL); k.tube([(-.60, .075, .235), (-.50, .06, .56), (-.38, 0, .92)], .017, STEEL, METAL)
    k.mesh([(-.44, -.19, .30), (-.44, .19, .30), (-.40, .20, .55), (-.40, -.20, .55), (-.30, .13, .92), (-.30, -.13, .92), (-.34, -.18, .30), (-.34, .18, .30), (-.33, .18, .55), (-.33, -.18, .55), (-.25, .11, .92), (-.25, -.11, .92)], [(0, 1, 2, 3), (3, 2, 4, 5), (7, 6, 9, 8), (8, 9, 11, 10), (1, 7, 8, 2), (2, 8, 10, 4), (6, 0, 3, 9), (9, 3, 5, 11), (5, 4, 10, 11), (0, 6, 7, 1)], c, q, smooth=60)
    k.box(-.40, .22, -.14, .14, .26, .32, INK, r=.02); k.tube([(.10, 0, .34), (.20, 0, .56), (.50, 0, .62), (.78, 0, .60)], [.10, .15, .155, .07], c, q, seg=12); k.tube([(.08, 0, .72), (.30, 0, .765), (.60, 0, .77), (.70, 0, .76)], [.06, .115, .115, .06], (.035, .03, .03), seg=10)
    k.box(.42, .86, -.21, .21, .84, 1.24, (.50, .10, .07), r=.03); k.box(.40, .88, -.225, .225, 1.20, 1.27, (.42, .08, .06), r=.02); k.text('出前', .19, WHITE, m=T(.64, -.213, 1.03)); k.text('出前', .19, WHITE, m=T(.64, .213, 1.03) @ RZ(pi)); k.box(.45, .82, -.10, .10, .74, .84, STEEL, METAL)
    k.tube([(-.24, -.34, 1.02), (-.36, -.20, 1.02), (-.37, 0, .99), (-.36, .20, 1.02), (-.24, .34, 1.02)], .014, CHROME, METAL)
    for s in (-1, 1): k.tube([(-.31, s * .26, 1.02), (-.22, s * .36, 1.02)], .019, INK); k.tube([(-.34, s * .16, 1.03), (-.33, s * .24, 1.17)], .006, INK, seg=4); k.lathe([(.055, 0), (.05, .02), (0, .022)], INK, seg=12, m=T(-.33, s * .25, 1.20) @ RY(-pi / 2))
    k.tube([(-.46, 0, .95), (-.36, 0, .97)], [.075, .06], c, q, seg=12); k.lathe([(.065, 0), (.05, .015), (0, .02)], LAMP, HEAD, seg=14, m=T(-.46, 0, .95) @ RY(-pi / 2)); k.box(.83, .87, -.07, .07, .60, .68, REDL, TAIL, r=.01); k.tube([(.20, -.13, .30), (.55, -.16, .26), (.80, -.17, .30)], [.025, .045, .045], STEEL, METAL)
    k.tube([(.12, .10, .24), (.16, .20, .01)], .012, STEEL, METAL, seg=5); return k


def bin_():
    k = Model('bin'); W, D = .62, .42; c = (.055, .13, .115)
    k.mesh([(-W*.9, -D*.85, .14), (W*.9, -D*.85, .14), (W*.9, D*.85, .14), (-W*.9, D*.85, .14), (-W, -D, .94), (W, -D, .94), (W, D, .94), (-W, D, .94)], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], c)
    for z in (.32, .56, .80): k.box(-W * .975, W * .975, -D * .97 - .012, D * .97 + .012, z - .018, z + .018, (.075, .17, .15))
    k.box(-W - .025, W + .025, -D - .025, D + .025, .92, .97, (.075, .17, .15), r=.008)
    for s in (-1, 1): k.box(s * W * .5 - W * .49, s * W * .5 + W * .49, -D - .01, D + .01, 0, .04, (.04, .09, .08), r=.012, m=T(0, D, .97) @ RX(.16 if s > 0 else -.04) @ T(0, -D, 0)); k.box(s * (W + .02) - .02, s * (W + .02) + .02, -.12, .12, .70, .76, STEEL, METAL)
    for x in (-.45, .45):
        for y in (-.28, .28): k.lathe([(.065, -.025), (.065, .025)], RUBBER, seg=12, m=T(x, y, .065) @ RY(pi / 2)); k.box(x - .035, x + .035, y - .03, y + .03, .06, .15, STEEL, METAL)
    k.text('可燃', .22, (.50, .50, .44), m=T(0, -D * .95 - .03, .66)); bag(k, .20, -.05, 1.02, .22, 5); return k


def bag(k, x, y, z, r, seed, col=(.045, .045, .055)):
    from mathutils import noise
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=12, radius=1)
    for v in bm.verts:
        p = v.co.copy(); n = noise.noise(p * 2.2 + V((seed, 0, 0))); a = math.atan2(p.y, p.x); up = max(0, p.z - .55) / .45
        w = (1 + .16 * n + .05 * sin(a * 9 + seed) * (.3 + up)) * (1 - .55 * up); v.co = V((p.x * w * r, p.y * w * r, (max(p.z, -.72) + .72) * r * .86 * (1 + .1 * n)))
    me = bpy.data.meshes.new('bag'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('bag', me); bpy.context.collection.objects.link(ob); me.transform(T(x, y, z)); k.own(ob, col, METAL if col[0] < .1 else PLAIN, 60)
    h = r * .86 * 1.72; k.lathe([(r * .16, h - r * .16), (r * .10, h), (r * .20, h + r * .22), (r * .05, h + r * .16)], col, METAL if col[0] < .1 else PLAIN, seg=9, m=T(x, y, z) @ RY(.2 * sin(seed)))


def bags():
    k = Model('bags')
    for i, (x, y, z, r) in enumerate(((-.42, .02, 0, .27), (.02, -.06, 0, .30), (.44, .05, 0, .25), (-.18, .10, .36, .23), (.25, .02, .36, .22))): bag(k, x, y, z, r, i * 3 + 1, (.50, .51, .50) if i in (1, 4) else (.045, .045, .055))
    k.box(-.20, .20, -.02, .02, 0, .34, (.34, .24, .14), m=T(.55, -.24, 0) @ RZ(.5) @ RX(-.25)); return k


def aircon():
    """The outside half of an air conditioner; hangs on a wall or stands on blocks."""
    k = Model('aircon'); k.box(-.40, .40, -.15, .14, 0, .56, (.46, .45, .41), r=.012); k.lathe([(.225, 0), (.235, .012), (.215, .014), (.205, -.02)], (.38, .37, .34), seg=26, m=T(-.12, -.15, .28) @ RX(pi / 2)); k.lathe([(.21, .002), (0, .002)], INK, seg=26, m=T(-.12, -.15, .28) @ RX(pi / 2))
    for r in (.06, .10, .14, .18): k.tube([(-.12 + r * cos(a), -.163, .28 + r * sin(a)) for a in (i * 2 * pi / 20 for i in range(20))], .0035, (.34, .33, .31), seg=4, closed=True)
    for i in range(6): a = i * pi / 6; k.tube([(-.12 + .215 * cos(a), -.166, .28 + .215 * sin(a)), (-.12 - .215 * cos(a), -.166, .28 - .215 * sin(a))], .003, (.34, .33, .31), seg=4)
    for i in range(4): a = i * pi / 2 + .4; k.box(.02, .19, -.03, .03, 0, .004, (.13, .13, .14), m=T(-.12, -.154, .28) @ RX(pi / 2) @ RZ(a))
    for i in range(7): k.box(.17, .36, -.156, -.148, .10 + i * .055, .118 + i * .055, (.30, .29, .27))
    for s in (-1, 1): k.box(s * .28 - .02, s * .28 + .02, -.16, .16, -.05, 0, STEEL, METAL)
    k.tube([(.40, .05, .12), (.47, .05, .10), (.49, .10, -.1), (.49, .13, -.6)], .020, (.45, .44, .40), seg=7); k.tube([(.40, 0, .18), (.52, .0, .16), (.54, .10, .0), (.54, .13, -.6)], .016, (.45, .44, .40), seg=7); return k


def postbox():
    """An old round one."""
    k = Model('postbox'); c = (.50, .045, .035); k.lathe([(.24, 0), (.24, .10), (.20, .13), (.19, .16), (.19, 1.08), (.21, 1.10), (.23, 1.13), (.23, 1.17), (.20, 1.21), (.12, 1.28), (.03, 1.32), (0, 1.33)], c, seg=26)
    k.box(-.10, .10, -.215, -.15, .93, .96, INK); k.box(-.12, .12, -.225, -.15, .965, .985, (.36, .03, .025)); k.box(-.09, .09, -.198, -.15, .30, .72, (.42, .04, .03), r=.01); k.text('〒', .16, WHITE, m=T(0, -.192, .82)); k.text('郵便', .085, WHITE, m=T(0, -.201, .62)); k.lathe([(.016, 0), (0, .01)], CHROME, METAL, seg=8, m=T(.05, -.198, .5) @ RX(pi / 2)); return k


def phone():
    """A telephone box. The light still works."""
    k = Model('phone'); W = .45; c = (.10, .19, .16); k.box(-W, W, -W, W, 0, .08, CONCRETE); k.box(-W - .02, W + .02, -W - .02, W + .02, 2.08, 2.26, c, METAL, r=.02); k.box(-W + .06, W - .06, -W + .06, W - .06, 2.05, 2.075, (.75, .95, .85), GLOW)
    for a in (-1, 1):
        for b in (-1, 1): k.box(a * W - .025, a * W + .025, b * W - .025, b * W + .025, .08, 2.08, c, METAL)
    for i in range(4):
        m = RZ(i * pi / 2)
        for z in (.42, 1.25): k.box(-W, W, -W - .012, -W + .012, z - .02, z + .02, c, METAL, m=m)
        if i != 2: k.box(-.02, .02, -W - .008, -W + .008, .08, 2.08, c, METAL, m=m)
        k.text('公衆電話', .13, WHITE, m=m @ T(0, -W - .024, 2.17))
    k.box(-W + .05, W - .05, W - .14, W - .10, .5, 1.9, (.22, .25, .25)); k.box(-.16, .16, W - .30, W - .10, .98, 1.46, (.06, .34, .20), r=.02); k.box(-.07, .07, W - .31, W - .29, 1.30, 1.38, (.45, .75, .50), GLOW)
    for i in range(12): x, z = -.045 + i % 3 * .045, 1.08 + i // 3 * .042; k.box(x - .015, x + .015, W - .315, W - .29, z, z + .028, (.55, .55, .52))
    k.tube([(-.21, W - .22, 1.02), (-.22, W - .27, 1.10), (-.22, W - .27, 1.32), (-.21, W - .22, 1.40)], [.035, .018, .018, .035], INK); k.tube([(-.21, W - .22, 1.02), (-.24, W - .25, .75), (-.12, W - .26, .68), (-.05, W - .2, .98)], .009, STEEL, METAL, seg=5); k.box(-.36, .36, W - .32, W - .10, .84, .88, STEEL, METAL); k.box(-.05, .30, W - .30, W - .12, .88, .95, (.45, .42, .10)); return k


def stopsign():
    """The red triangle that says stop."""
    k = Model('stopsign'); k.tube([(0, 0, 0), (0, 0, 2.62)], .032, (.42, .42, .40), METAL); o = [(-.40, 2.62), (.40, 2.62), (0, 1.93)]
    for pts, c, d in ((rounded(o, .07, 4), WHITE, .036), (rounded([(x * .92, 2.42 + (z - 2.42) * .92) for x, z in o], .06, 4), (.52, .035, .03), .039)):
        n = len(pts); vs = [(p.x, y, p.y) for y in (-d, -d + .012) for p in pts]; k.mesh(vs, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], c)
    k.text('止まれ', .165, WHITE, m=T(0, -.042, 2.46)); k.box(-.30, .30, -.036, -.026, 1.62, 1.82, WHITE); k.text('この先 霊区', .085, (.05, .05, .07), m=T(0, -.038, 1.72)); return k


def busstop():
    k = Model('busstop'); k.lathe([(.22, 0), (.22, .06), (.16, .10), (.03, .11)], CONCRETE, seg=16); k.tube([(0, 0, .1), (0, 0, 2.30)], .026, STEEL, METAL)
    m = T(0, 0, 2.12) @ RX(pi / 2); k.lathe([(.24, -.02), (.24, .02), (0, .021)], WHITE, seg=26, m=m); k.lathe([(0, -.021), (.24, -.02)], WHITE, seg=26, m=m); k.lathe([(.225, .022), (.17, .022)], (.42, .05, .04), seg=26, m=m); k.box(-.20, .20, -.026, -.022, 2.07, 2.17, (.05, .12, .26)); k.text('黄泉駅', .09, WHITE, m=T(0, -.028, 2.12))
    k.box(-.21, .21, -.03, -.005, 1.05, 1.75, (.40, .40, .37)); k.box(-.18, .18, -.034, -.03, 1.09, 1.56, PAPER); k.text('時刻表', .08, (.42, .05, .04), m=T(0, -.032, 1.66))
    for i in range(9): k.box(-.15, .15 - (i * 37 % 5) * .03, -.036, -.034, 1.13 + i * .046, 1.143 + i * .046, (.12, .12, .13))
    return k


def bench():
    k = Model('bench'); c = (.10, .22, .36)
    for i in range(3): k.box(-.88, .88, -.20 + i * .14, -.08 + i * .14, .42, .455, c, r=.008)
    for i in range(3): k.box(-.88, .88, .215, .245, .54 + i * .13, .65 + i * .13, c, r=.008, m=T(0, 0, 0))
    for s in (-1, 1): k.tube([(s * .66, -.18, 0), (s * .66, -.16, .40), (s * .66, .20, .41), (s * .66, .25, .90)], .020, STEEL, METAL); k.tube([(s * .66, .22, 0), (s * .66, .20, .41)], .020, STEEL, METAL)
    k.text('ボンネコーラ', .13, WHITE, m=T(0, .213, .725)); return k


def crates():
    """Beer crates behind the bar."""
    k = Model('crates')
    for x, z, a, c in ((-.24, 0, .04, (.50, .30, .03)), (.26, 0, -.06, (.45, .05, .04)), (-.23, .31, -.03, (.50, .30, .03)), (.24, .31, .10, (.50, .30, .03)), (-.22, .62, .12, (.45, .05, .04))):
        m = T(x, 0, z) @ RZ(a); W, D, H = .225, .18, .30
        for y in (-1, 1): k.box(-W, W, y * D - .009, y * D + .009, .10, .22, c, m=m); k.box(-W, W, y * D - .009, y * D + .009, .26, H, c, m=m); k.box(-W, W, y * D - .009, y * D + .009, 0, .05, c, m=m)
        for s in (-1, 1): k.box(s * W - .009, s * W + .009, -D, D, .05, .22, c, m=m); k.box(s * W - .009, s * W + .009, -D, D, .26, H, c, m=m)
        for s in (-1, 1):
            for y in (-1, 1): k.box(s * W - .02, s * W + .02, y * D - .02, y * D + .02, 0, H, c, m=m)
        k.box(-W, W, -D, D, 0, .02, c, m=m)
        for i in range(12):
            if (i * 7 + int(z * 10)) % 5: k.lathe([(0, .02), (.034, .02), (.034, .19), (.013, .25), (.013, .30), (0, .305)], (.10, .045, .015) if i % 3 else (.03, .10, .05), METAL, seg=8, m=m @ T(-.15 + i % 4 * .10, -.10 + i // 4 * .10, 0))
    return k


def cardboard():
    k = Model('cardboard'); c = (.36, .25, .15)
    for x, y, z, w, d, h, a in ((-.25, .05, 0, .55, .42, .38, .06), (.30, .02, 0, .46, .40, .30, -.12), (-.20, .04, .38, .42, .36, .28, .22)):
        m = T(x, y, z) @ RZ(a); k.box(-w/2, w/2, -d/2, d/2, 0, h, c, m=m); k.box(-w/2 - .002, w/2 + .002, -.028, .028, .002, h + .002, (.48, .38, .24), m=m); k.box(-.09, .09, -d/2 - .002, -d/2, h * .3, h * .62, (.26, .17, .10), m=m)
    for s in (-1, 1): k.box(-.21, .21, 0, .17, -.002, .002, c, m=T(-.20, .04, .66) @ RZ(.22) @ T(0, s * .18, 0) @ RX(s * .7 + (0 if s > 0 else pi)))
    return k


def plants():
    k = Model('plants'); rnd = random.Random(3)
    for i, (x, r, h) in enumerate(((-.42, .13, .22), (-.10, .16, .28), (.24, .12, .20), (.50, .14, .25))):
        k.lathe([(r * .7, 0), (r, h), (r * 1.08, h), (r * 1.08, h + .025), (r * .9, h + .025), (r * .88, h - .02), (0, h - .02)], (.30, .13, .08) if i % 2 else (.26, .27, .29), seg=14, m=T(x, 0, 0)); vs, fs = [], []
        for _ in range(26):
            a, u, l = rnd.uniform(0, 2 * pi), rnd.uniform(.15, .85), rnd.uniform(.16, .40) * (1.4 if i == 1 else 1); d = V((cos(a) * u, sin(a) * u, 1)).normalized(); s = V((-sin(a), cos(a), 0)) * l * .13; p = V((x, 0, h)); n = len(vs)
            vs += [p, p + d * l * .5 + s, p + d * l + V((cos(a), sin(a), -.6)) * l * .25, p + d * l * .5 - s]; fs.append((n, n + 1, n + 2, n + 3))
        k.mesh(vs, fs, (.06, .15, .065) if i % 2 else (.10, .15, .05), smooth=0)
    return k


def standsign():
    """A lit sign that stands outside a bar."""
    k = Model('standsign'); k.box(-.25, .25, -.15, .15, 0, .10, INK, r=.02); k.box(-.26, .26, -.10, .10, .12, 1.32, (.06, .06, .07), r=.02)
    for s in (0, pi): k.box(-.23, .23, -.108, -.10, .16, 1.28, (.95, .62, .28), GLOW, m=RZ(s)); [k.text(ch, .30, (.35, .03, .03), m=RZ(s) @ T(0, -.111, 1.09 - i * .30)) for i, ch in enumerate('居酒屋')]; k.text('夜もすがら', .085, (.05, .03, .03), m=RZ(s) @ T(0, -.111, .24))
    k.tube([(.2, .15, .03), (.35, .4, .012), (.2, .7, .012), (.3, 1.0, .012)], .010, INK, seg=5); return k


def cafe():
    """A round table with two chairs, for outside."""
    k = Model('cafe'); c = (.20, .21, .23); k.lathe([(0, .70), (.32, .70), (.33, .715), (.32, .73), (0, .73)], (.42, .41, .38), METAL, seg=24); k.tube([(0, 0, .03), (0, 0, .70)], .025, c, METAL); k.lathe([(.20, 0), (.19, .02), (.03, .035)], c, METAL, seg=18)
    k.lathe([(0, .73), (.03, .73), (.038, .80), (.034, .80), (.028, .745), (0, .745)], WHITE, seg=12, m=T(.10, -.08, 0)); k.lathe([(0, .735), (.06, .74), (.065, .745)], WHITE, seg=14, m=T(.10, -.08, 0)); k.box(-.16, -.02, .03, .13, .73, .737, PAPER)
    for s, a, fall in ((1, .3, 0), (-1, -.5, 1)):
        m = T(s * .62, 0, 0) @ RZ(a) @ (T(0, .1, .20) @ RX(-pi / 2) @ T(0, -.02, -.3) if fall else Matrix()); n = -s
        k.box(-.19, .19, -.19, .19, .43, .455, (.33, .22, .13), r=.01, m=m)
        for q in (-1, 1):
            for w in (-1, 1): k.tube([m @ V((q * .16, w * .16, .43)), m @ V((q * .20, w * .18, 0))], .011, c, METAL, seg=6)
            k.tube([m @ V((s * .17, q * .16, .44)), m @ V((s * .22, q * .16, .86))], .011, c, METAL, seg=6)
        for z in (.60, .72, .84): k.box(s * .20 - .008, s * .20 + .008, -.17, .17, z - .03, z + .03, (.33, .22, .13), m=m)
    return k


def shutter():
    """A shop front that is never opened: 2.6 m wide, flat against the wall behind it."""
    k = Model('shutter'); W, H = 1.3, 2.45; c = (.33, .34, .34); vs, n = [], 41
    for i in range(n): z = .06 + (H - .06) * i / (n - 1); y = -.03 - (.014 if i % 2 else 0); vs += [(-W, y, z), (W, y, z)]
    k.mesh(vs, [(2*i, 2*i + 1, 2*i + 3, 2*i + 2) for i in range(n - 1)], c, METAL, 0); k.box(-W, W, -.055, 0, 0, .07, STEEL, METAL); k.box(-W - .06, W + .06, -.20, 0, H - .02, H + .26, (.28, .28, .29), METAL, r=.015)
    for s in (-1, 1): k.box(s * (W + .03) - .035, s * (W + .03) + .035, -.07, 0, 0, H, STEEL, METAL)
    k.box(-.10, .10, -.065, -.045, .10, .13, INK); k.box(-.62, -.30, -.052, -.046, 1.25, 1.70, PAPER, m=RY(.03)); k.text('閉店', .13, (.40, .04, .035), m=T(-.41, -.055, 1.55)); k.box(.35, .62, -.052, -.046, 1.32, 1.68, (.50, .49, .45), m=RY(-.05)); return k


def meters():
    k = Model('meters')
    for x in (-.22, .16): k.box(x - .10, x + .10, -.13, 0, .02, .32, (.38, .38, .36), r=.012); k.lathe([(.07, 0), (.065, .02), (0, .025)], GLASSY, GLASS, seg=16, m=T(x, -.13, .20) @ RX(pi / 2)); k.box(x - .05, x + .05, -.135, -.13, .05, .09, WHITE)
    for x in (-.24, -.18, .14, .20): k.tube([(x, -.05, .02), (x, -.045, -.9)], .014, (.40, .39, .37), seg=6)
    k.tube([(-.22, -.05, .32), (-.20, -.05, .8), (.0, -.045, 1.2), (.02, -.04, 2.2)], .016, INK, seg=5); return k


def manhole():
    k = Model('manhole'); k.lathe([(.33, .004), (.33, .012), (.30, .014), (.29, .010), (0, .010)], (.13, .125, .13), METAL, seg=30)
    for r in (.08, .16, .24): k.tube([(r * cos(a), r * sin(a), .011) for a in (i * 2 * pi / 24 for i in range(24))], .009, (.19, .185, .19), METAL, seg=5, closed=True)
    for i in range(12): a = i * pi / 6; k.box(.09, .27, -.007, .007, .008, .019, (.19, .185, .19), METAL, m=RZ(a))
    return k


def drain():
    k = Model('drain'); k.box(-.50, .50, -.20, .20, .002, .012, (.16, .16, .17), METAL)
    for i in range(16): x = -.45 + i * .06; k.box(x - .014, x + .014, -.16, .16, .012, .015, INK)
    return k


def tyres():
    k = Model('tyres')
    for i, (x, z) in enumerate(((0, 0), (.03, .19), (-.02, .38))): k.lathe([(.19, z + .02), (.27, z), (.31, z + .03), (.32, z + .095), (.31, z + .16), (.27, z + .19), (.19, z + .17), (.185, z + .095), (.19, z + .02)], RUBBER, seg=26, m=T(x, 0, 0))
    k.lathe([(.19, -.085), (.27, -.095), (.31, -.065), (.32, 0), (.31, .065), (.27, .095), (.19, .085), (.185, 0), (.19, -.085)], RUBBER, seg=26, m=T(.48, .02, .305) @ RY(1.38)); return k


def lantern():
    """A paper lantern on its hook, for beside a door."""
    k = Model('lantern'); k.tube([(0, 0, .62), (0, -.16, .62), (0, -.20, .56)], .012, INK, seg=6); prof = [(.05, -.02), (.06, 0)] + [(.06 + .10 * sin(pi * i / 14) ** .6 + (.004 if i % 2 else 0), .02 + .46 * i / 14) for i in range(1, 14)] + [(.06, .50), (.05, .52)]
    k.lathe(prof, (.95, .16, .07), GLOW, seg=18, m=T(0, -.20, 0), smooth=0); k.lathe([(.07, -.03), (.07, .01)], INK, seg=14, m=T(0, -.20, 0)); k.lathe([(.07, .49), (.07, .53), (0, .54)], INK, seg=14, m=T(0, -.20, 0)); k.text('酒', .17, (.06, .01, .01), m=T(0, -.366, .25)); return k


THINGS = [vending, pole, signal, rail, cone, barrier, bicycle, scooter, bin_, bags, aircon, postbox, phone, stopsign, busstop, bench, crates, cardboard, plants, standsign, cafe, shutter, meters, manhole, drain, tyres, lantern]
