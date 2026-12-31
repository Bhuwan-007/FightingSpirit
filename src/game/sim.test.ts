import { describe, expect, it } from "vitest";
import { createBot, think, type BotStyle } from "./bot";
import {
  ARENA_RADIUS, bannedMove, canChase, canDodge, canJuggle, createMatch, isScrambled, NO_INPUT, SHRUNK_RADIUS, step, TPS,
  type GameEvent, type Input, type State,
} from "./sim";
import { buildPrice, energyCost, techniqueById, TECHNIQUES, validate } from "./techniques";
import { createProps, heightAt, PROP_SIZE, standing, TERRACE_HEIGHT, TERRACE_Z } from "./terrain";

const tech = (id: string) => techniqueById(id);
const press = (over: Partial<Input>): Input => ({ ...NO_INPUT, ...over });

/** Starts a fight with the two fighters face to face. */
function duel(a: string | null, b: string | null = null, gap = 1.2) {
  const s = createMatch(tech(a ?? ""), tech(b ?? ""), 25);
  while (s.phase === "countdown") step(s, [NO_INPUT, NO_INPUT]);
  s.fighters[0].x = -gap / 2;
  s.fighters[1].x = gap / 2;
  return s;
}
function run(s: State, ticks: number, a: Input = NO_INPUT, b: Input = NO_INPUT) {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    step(s, i === 0 ? [a, b] : [NO_INPUT, NO_INPUT]);
    events.push(...s.events);
  }
  return events;
}
function hold(s: State, ticks: number, a: Partial<Input>) {
  for (let i = 0; i < ticks; i++) step(s, [press(a), NO_INPUT]);
}
function combo(s: State) {
  const events = run(s, 21, press({ light: true }));
  events.push(...run(s, 24, press({ light: true })));
  events.push(...run(s, 50, press({ light: true })));
  return events;
}

describe("techniques", () => {
  it("are all legal and match the prices in the rules document", () => {
    for (const t of TECHNIQUES) expect(validate(t), t.name).toEqual([]);
    expect(TECHNIQUES.map(energyCost)).toEqual([26, 25, 21, 10]);
    expect(TECHNIQUES.map(buildPrice)).toEqual([22, 25, 21, 10]);
  });
});

describe("basic fighting", () => {
  it("deals 14 damage with a full combo, then the target is safe for a moment", () => {
    const s = duel(null);
    combo(s);
    expect(s.fighters[1].hp).toBe(86);
  });
  it("dodging avoids a heavy attack", () => {
    const s = duel(null);
    run(s, 23, press({ heavy: true }));
    const events = run(s, 20, NO_INPUT, press({ dodge: true, mx: 1 }));
    expect(s.fighters[1].hp).toBe(100);
    expect(events.some((e) => e.kind === "hit")).toBe(false);
  });
  it("sprinting is faster than jogging", () => {
    const go = (more: Partial<Input>) => {
      const s = duel(null);
      Object.assign(s.fighters[1], { x: -11 });
      const from = s.fighters[0].x;
      hold(s, 30, { mx: 1, ...more });
      return s.fighters[0].x - from;
    };
    expect(go({ run: true })).toBeGreaterThan(go({}) * 1.3);
  });
  it("keeps facing a close opponent while sidestepping, but not while sprinting", () => {
    const s = duel(null);
    const off = () => {
      const [a, b] = s.fighters;
      const d = a.facing - Math.atan2(b.x - a.x, b.z - a.z);
      return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    };
    hold(s, 12, { mz: 1 });
    expect(off()).toBeLessThan(0.1);
    hold(s, 3, { mz: 1, run: true });
    expect(off()).toBeGreaterThan(0.8);
  });
  it("a heavy swing pushes through a jab but still takes its damage", () => {
    const s = duel(null);
    run(s, 10, press({ heavy: true }));
    run(s, 40, NO_INPUT, press({ light: true }));
    expect(s.fighters.map((f) => f.hp)).toEqual([96, 88]);
  });
  it("ends the round on time and rewards the healthier fighter", () => {
    const s = duel(null);
    s.fighters[1].hp = 50;
    s.clock = 2;
    run(s, 3);
    expect(s.phase).toBe("roundEnd");
    expect(s.fighters[0].wins).toBe(1);
  });
  it("a beaten fighter keeps flying and comes down, instead of stopping in the air", () => {
    const s = duel(null);
    Object.assign(s.fighters[0], { y: 1, vy: 2, vx: 3, launched: true });
    Object.assign(s.fighters[1], { hp: 0, y: 1, vy: 4, vx: 6, launched: true, stun: 30 });
    run(s, 1);
    expect(s.phase).toBe("roundEnd");
    const from = s.fighters[1].x;
    run(s, 10);
    expect(Math.abs(s.fighters[1].x - from)).toBeGreaterThan(0.5);
    run(s, 100);
    const rest = { ...s.fighters[1] };
    expect(rest.y).toBe(heightAt(rest.x, rest.z));
    expect(s.fighters[0].hp).toBe(100);
    run(s, 10);
    expect(s.fighters[1].x).toBeCloseTo(rest.x, 2);
  });
});

/** Presses whatever `plan` says each tick, until the time is up. */
function drive(s: State, ticks: number, plan: (s: State) => Partial<Input>, foe: (s: State) => Partial<Input> = () => ({})) {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    step(s, [press(plan(s)), press(foe(s))]);
    events.push(...s.events);
  }
  return events;
}
const hitsOf = (events: GameEvent[]) => events.flatMap((e) => (e.kind === "hit" ? [`${e.move}${e.move === "air" ? e.combo : ""}`] : []));
/** Light, launcher, then the air combo; `end` picks the last air hit. */
const rise = (end: "light" | "heavy") => (s: State): Partial<Input> => {
  const [me, foe] = s.fighters;
  if (canJuggle(s, 0)) return end === "heavy" && foe.airHits === 2 ? { heavy: true } : { light: true };
  if (me.move === "light" && me.hitThisSwing && !foe.risen) return { heavy: true };
  return foe.string === 0 && !me.move && foe.grace === 0 ? { light: true } : {};
};

describe("anime moves", () => {
  it("heavy during a light combo launches, and lights in the air end in a spike", () => {
    const s = duel(null);
    let top = 0;
    const events = drive(s, 130, (x) => { top = Math.max(top, x.fighters[1].y); return rise("light")(x); });
    expect(hitsOf(events)).toEqual(["light", "launch", "air0", "air1", "air2"]);
    expect(top).toBeGreaterThan(2);
    expect(events.filter((e) => e.kind === "slam")).toHaveLength(1);
    expect(s.fighters[1].y).toBe(0);
    // 4 + 5 + 3, then 60% of 3 and 6, then the landing.
    expect(s.fighters[1].hp).toBe(100 - 4 - 5 - 3 - 2 - 4 - 3);
  });
  it("heavy in the air blasts them away, and a chase catches them", () => {
    const s = duel(null);
    s.fighters[0].x -= 5; s.fighters[1].x -= 5;
    let chased = false;
    const events = drive(s, 150, (x) => {
      if (canChase(x, 0) && !chased && x.fighters[0].move === "air" && x.fighters[1].launched) { chased = true; return { dodge: true }; }
      return chased ? {} : rise("heavy")(x);
    });
    expect(hitsOf(events)).toEqual(["light", "launch", "air0", "air1", "air3", "chase"]);
  });
  it("only allows one launcher and one chase in a string, so no combo is endless", () => {
    const s = duel(null);
    const events = drive(s, 60 * TPS, (x) => {
      const [me, foe] = x.fighters;
      if (canChase(x, 0)) return { dodge: true };
      if (canJuggle(x, 0)) return x.tick % 2 ? { heavy: true } : { light: true };
      const dx = foe.x - me.x, dz = foe.z - me.z;
      return { mx: dx, mz: dz, light: x.tick % 7 < 5, heavy: x.tick % 7 >= 5 };
    });
    let hp = 0, worst = 0;
    for (const e of events) if (e.kind === "hit" && e.side === 1) { hp += e.damage; worst = Math.max(worst, e.damage); }
    expect(hp).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(12);
  });
  it("one full string costs less than half a health bar", () => {
    const s = duel(null);
    s.fighters[0].x -= 5; s.fighters[1].x -= 5;
    let over = false;
    drive(s, 400, (x) => {
      const [me, foe] = x.fighters;
      if (foe.string === 0 && foe.hp < 100) over = true;
      if (over) return {};
      if (canChase(x, 0)) return { dodge: true };
      if (foe.chased && !canJuggle(x, 0)) return foe.stun > 0 || me.move ? { light: true } : {};
      return rise("heavy")(x);
    });
    expect(s.fighters[1].hp).toBeGreaterThan(50);
    expect(s.fighters[1].hp).toBeLessThan(80);
  });
  it("a well-timed parry stops the damage and leaves the attacker open", () => {
    const s = duel(null);
    run(s, 20, press({ heavy: true }));
    const events = run(s, 14, NO_INPUT, press({ parry: true }));
    expect(events.some((e) => e.kind === "parry")).toBe(true);
    expect(s.fighters[1].hp).toBe(100);
    expect(s.fighters[0].stun).toBeGreaterThan(20);
    expect(s.fighters[1].move).toBeNull();
  });
  it("a parry pressed too early fails", () => {
    const s = duel(null);
    run(s, 2, press({ heavy: true }));
    run(s, 40, NO_INPUT, press({ parry: true }));
    expect(s.fighters[1].hp).toBe(88);
  });
  it("a chase can be parried by the one being chased", () => {
    const s = duel(null);
    const events = drive(s, 90,
      (x) => (canChase(x, 0) ? { dodge: true } : x.tick < 92 ? { heavy: true } : {}),
      (x) => (x.fighters[0].move === "chase" ? { parry: true } : {}));
    expect(events.some((e) => e.kind === "parry" && e.side === 1)).toBe(true);
    expect(s.fighters[1].hp).toBe(88);
  });
});

describe("Closing World", () => {
  it("fires on 3 hits, shrinks the arena, and stops the caster dodging", () => {
    const s = duel("closing-world");
    expect(combo(s).some((e) => e.kind === "cast")).toBe(true);
    expect(canDodge(s, 0)).toBe(false);
    run(s, 2 * TPS);
    expect(s.radius).toBeCloseTo(SHRUNK_RADIUS);
    run(s, 12 * TPS);
    expect(s.radius).toBeCloseTo(ARENA_RADIUS);
  });
  it("breaks when the caster is hit twice", () => {
    const s = duel("closing-world");
    combo(s);
    s.fighters[0].x = 0;
    s.fighters[1].x = 1.2;
    s.fighters[0].z = s.fighters[1].z = 0;
    run(s, 21, NO_INPUT, press({ light: true }));
    expect(s.effects).toHaveLength(1);
    run(s, 24, NO_INPUT, press({ light: true }));
    expect(s.effects).toHaveLength(0);
  });
});

describe("Yesterday's Body", () => {
  it("repeats old attacks for half damage", () => {
    const s = duel("yesterdays-body", null, 8);
    run(s, 40);
    run(s, 60, press({ heavy: true })); // swings at nothing
    const f = s.fighters[0];
    const spot = { x: f.x + 1, z: f.z };
    run(s, 1, press({ tech: true }));
    expect(s.ghosts).toHaveLength(1);
    f.z = 8;
    Object.assign(s.fighters[1], spot);
    const hits = run(s, 100).filter((e) => e.kind === "hit");
    expect(hits).toHaveLength(1);
    expect(s.fighters[1].hp).toBe(94);
  });
  it("can be destroyed", () => {
    const s = duel("yesterdays-body", null, 4);
    run(s, 230);
    run(s, 1, press({ tech: true }));
    const at = s.ghosts[0].frames[0];
    s.fighters[0].z = 8;
    Object.assign(s.fighters[1], { x: at.x + 2.2, z: at.z, facing: -Math.PI / 2 });
    s.ghosts[0].hp = 10;
    const events = run(s, 60, NO_INPUT, press({ heavy: true }));
    expect(events.some((e) => e.kind === "broken")).toBe(true);
    expect(s.ghosts).toHaveLength(0);
  });
});

describe("Guilty Step", () => {
  const spam = () => {
    const s = duel("guilty-step", null, 9);
    for (let i = 0; i < 3; i++) run(s, 70, NO_INPUT, press({ dodge: true, mz: i % 2 ? 1 : -1 }));
    return s;
  };
  it("bans a move used 3 times in a row and charges 8 health for it", () => {
    const s = spam();
    expect(bannedMove(s, 1)).toBe("dodge");
    expect(s.fighters[1].hp).toBe(100);
    run(s, 5, NO_INPUT, press({ dodge: true }));
    expect(s.fighters[1].hp).toBe(92);
  });
  it("counts a full combo as one move", () => {
    const s = duel(null, "guilty-step");
    combo(s);
    expect(s.fighters[0].repeats).toBe(1);
  });
  it("ends after two hits with other moves", () => {
    const s = spam();
    s.fighters[0].x = 0; s.fighters[0].z = 0;
    s.fighters[1].x = 1.2; s.fighters[1].z = 0;
    run(s, 21, NO_INPUT, press({ light: true }));
    run(s, 24, NO_INPUT, press({ light: true }));
    expect(bannedMove(s, 1)).toBeNull();
  });
});

describe("Broken HUD", () => {
  it("scrambles only the opponent, for 5s", () => {
    const s = duel("broken-hud", null, 8);
    run(s, 1, press({ tech: true }));
    expect([isScrambled(s, 0), isScrambled(s, 1)]).toEqual([false, true]);
    run(s, 5 * TPS);
    expect(isScrambled(s, 1)).toBe(false);
  });
});

describe("the arena", () => {
  const put = (s: State, i: 0 | 1, x: number, z: number, y = 0) => Object.assign(s.fighters[i], { x, z, y, stoodAt: y });
  it("is the same for both sides", () => {
    for (const p of createProps()) expect(createProps().some((q) => q.x === -p.x && q.z === p.z && q.kind === p.kind)).toBe(true);
    for (let x = 0; x < 12; x += 0.1) for (let z = -12; z < 12; z += 0.5) expect(heightAt(x, z)).toBe(heightAt(-x, z));
  });
  it("lets fighters climb the stairs but not the ledge", () => {
    const s = duel(null, null, 8);
    put(s, 0, 0, -3); put(s, 1, 4.2, -4);
    for (let i = 0; i < 40; i++) step(s, [press({ mz: -1 }), press({ mz: -1 })]);
    expect(s.fighters[0].y).toBe(TERRACE_HEIGHT);
    expect(s.fighters[1].y).toBe(0);
    expect(s.fighters[1].z).toBeGreaterThan(TERRACE_Z);
  });
  it("keeps the terrace out of reach from the floor", () => {
    const s = duel(null);
    put(s, 0, 2.2, -5.2); put(s, 1, 2.2, -6, TERRACE_HEIGHT);
    run(s, 60, press({ heavy: true }));
    expect(s.fighters[1].hp).toBe(100);
  });
  it("blocks attacks with cover until it breaks", () => {
    const s = duel(null);
    put(s, 0, 4.2, -1.75); put(s, 1, 4.2, -3.7);
    s.fighters[1].y = 0;
    run(s, 21, press({ light: true }));
    expect(s.fighters[1].hp).toBe(100);
    const pillar = s.props.find((p) => p.x === 4.2 && p.z === -2.7)!;
    expect(pillar.hp).toBe(14);
    pillar.hp = 4;
    const events = run(s, 40, press({ heavy: true }));
    expect(events.some((e) => e.kind === "propBreak")).toBe(true);
    expect(s.fighters[1].hp).toBeLessThan(100);
  });
  it("hurts a fighter knocked into a pillar, and breaks the pillar", () => {
    const s = duel(null);
    put(s, 0, 4.2, 0.2); put(s, 1, 4.2, -1.2);
    const slams = run(s, 60, press({ heavy: true })).filter((e) => e.kind === "slam");
    expect(slams).toHaveLength(1);
    expect(s.fighters[1].hp).toBe(82);
  });
  it("hurts a fighter knocked off the terrace", () => {
    const s = duel(null);
    put(s, 0, 2.2, -7.4, TERRACE_HEIGHT); put(s, 1, 2.2, -6, TERRACE_HEIGHT);
    const slams = run(s, 80, press({ heavy: true })).filter((e) => e.kind === "slam");
    expect(slams).toHaveLength(1);
    expect(s.fighters[1].hp).toBe(84);
    expect(s.fighters[1].y).toBe(0);
  });
  it("lets a jump clear a low swing, hang, and land with a recovery", () => {
    const s = duel(null, null, 6);
    const heights: number[] = [];
    const moves: (string | null)[] = [];
    for (let i = 0; i < 80; i++) {
      step(s, [press({ jump: i === 0 }), NO_INPUT]);
      heights.push(s.fighters[0].y);
      moves.push(s.fighters[0].move);
    }
    expect(heights.slice(0, 4).every((y) => y === 0)).toBe(true); // crouches first
    const top = Math.max(...heights);
    expect(top).toBeGreaterThan(1.2);
    expect(top).toBeLessThan(1.7);
    expect(heights.filter((y) => y > top - 0.15).length).toBeGreaterThan(16);
    expect(moves).toContain("land");
    expect(s.fighters[0]).toMatchObject({ y: 0, move: null });
  });
  it("lets fighters climb the terrace with a jump or a sprint", () => {
    for (const how of [{ jump: true, run: false }, { jump: false, run: true }]) {
      const s = duel(null, null, 8);
      put(s, 0, 3.4, -4.6);
      hold(s, 1, { mz: -1, ...how });
      hold(s, 59, { mz: -1, run: how.run });
      expect(s.fighters[0].y, JSON.stringify(how)).toBe(TERRACE_HEIGHT);
      expect(s.fighters[0].z).toBeLessThan(TERRACE_Z);
    }
  });
  it("fits a dive to what is in the way", () => {
    const over = (x: number, z: number, y: number, dir: Partial<Input>) => {
      const s = duel(null, null, 8);
      put(s, 0, x, z, y); put(s, 1, -8, 4);
      step(s, [press({ dodge: true, ...dir }), NO_INPUT]);
      const first = s.fighters[0].move;
      const low: number[] = [];
      for (let i = 0; i < 60; i++) {
        step(s, [NO_INPUT, NO_INPUT]);
        if (Math.hypot(s.fighters[0].x - 2.6, s.fighters[0].z - 3.8) < 0.45) low.push(s.fighters[0].y);
      }
      return { first, f: s.fighters[0], low };
    };
    const urn = over(1.2, 3.8, 0, { mx: 1 });
    expect(urn.first).toBe("dive");
    expect(Math.min(...urn.low)).toBeGreaterThan(PROP_SIZE.urn.height);
    expect(urn.f.x).toBeGreaterThan(3.6);
    const ledge = over(2.2, -6.6, TERRACE_HEIGHT, { mz: 1 });
    expect(ledge.first).toBe("dive");
    expect(ledge.f.y).toBe(0);
    expect(over(0, 0, 0, { mx: 1, run: true }).first).toBe("dive");
    expect(over(0, 0, 0, { mx: 1 }).first).toBe("dodge");
    expect(over(4.2, -1.4, 0, { mz: -1, run: true }).first).toBe("dodge"); // a pillar is too tall
  });
  it("runs up a wall once per jump and kicks off it", () => {
    const s = duel(null, null, 8);
    put(s, 0, 4.2, -1.6);
    run(s, 14, press({ jump: true }));
    run(s, 1, press({ jump: true }));
    expect(s.fighters[0].move).toBe("wall");
    let top = 0;
    for (let i = 0; i < 40; i++) {
      step(s, [press({ jump: i === 25 }), NO_INPUT]);
      top = Math.max(top, s.fighters[0].y);
      if (i > 18) expect(s.fighters[0].move).not.toBe("wall");
    }
    expect(top).toBeGreaterThan(1.9);
    expect(s.fighters[0].z).toBeGreaterThan(-0.5);
  });
  it("never breaks its limits whatever is pressed", () => {
    const s = createMatch(tech("closing-world"), tech("yesterdays-body"));
    let n = 7;
    const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 20000 && s.phase !== "matchEnd"; i++) {
      const any = (): Input => ({
        mx: rand() * 2 - 1, mz: rand() * 2 - 1, light: rand() < 0.03, heavy: rand() < 0.02, dodge: rand() < 0.03, parry: rand() < 0.01,
        tech: rand() < 0.02, jump: rand() < 0.08, run: rand() < 0.5, walk: rand() < 0.2, focus: rand() < 0.1, domain: rand() < 0.02,
      });
      step(s, [any(), any()]);
      for (const f of s.fighters) {
        if (!Number.isFinite(f.x + f.y + f.z) || f.y < heightAt(f.x, f.z) - 0.001 || f.y > 7) throw new Error(`bad height ${f.y} during ${f.move}`);
        if (Math.hypot(f.x, f.z) > s.radius) throw new Error("outside the arena");
      }
    }
  });
  it("is rebuilt every round", () => {
    const s = duel(null);
    s.props[0].hp = 0;
    s.fighters[1].hp = 0;
    run(s, 200);
    expect(s.round).toBe(2);
    expect(s.props[0].hp).toBeGreaterThan(0);
  });
});

describe("whole matches", () => {
  const play = (seed: number, styles: [BotStyle, BotStyle]) => {
    const s = createMatch(TECHNIQUES[seed % 4], TECHNIQUES[(seed >> 2) % 4]);
    const bots = [createBot(styles[0], seed), createBot(styles[1], seed + 999)];
    while (s.phase !== "matchEnd" && s.tick < 60 * TPS * 20) {
      step(s, [think(bots[0], s, 0), think(bots[1], s, 1)]);
      for (const f of s.fighters) {
        if (!Number.isFinite(f.x + f.z + f.hp) || f.hp < 0 || f.energy < 0) throw new Error("bad state");
        if (Math.hypot(f.x, f.z) > s.radius) throw new Error("outside the arena");
        if (f.y < heightAt(f.x, f.z) - 0.001) throw new Error("under the ground");
        if (s.radius === ARENA_RADIUS && s.props.some((p) => standing(p) && f.y > p.y - 1 && f.y < p.y + PROP_SIZE[p.kind].height && Math.hypot(p.x - f.x, p.z - f.z) < p.r)) throw new Error("inside a prop");
      }
    }
    return s;
  };
  it("always finish without breaking a limit", { timeout: 30_000 }, () => {
    for (let seed = 0; seed < 48; seed++) expect(play(seed, ["rusher", "patient"]).phase).toBe("matchEnd");
  });
  it("replay identically from the same seed", () => {
    expect(JSON.stringify(play(7, ["patient", "keepaway"]))).toBe(JSON.stringify(play(7, ["patient", "keepaway"])));
  });
});
