import { describe, expect, it } from "vitest";
import { createBot, think } from "./bot";
import { clean, EXAMPLES, finish, fromCode, nameProblem, READY, toCode } from "./custom";
import { cleanLook, ends, layer, MOMENTS, MOTIONS, place, PLACES, SHAPES } from "./look";
import { ARENA_RADIUS, canDodge, canParry, castOf, createMatch, effectOf, NO_INPUT, sealedMove, step, techReady, TPS, type GameEvent, type Input, type State } from "./sim";
import { cleanPath, lengthOf, MAX_PATH, READY_PATHS, STRAIGHT, tidy, type Path } from "./path";
import { castDelay, countersFor, EFFECTS, energyCost, LINKS, REACHES, TRIGGERS, validate, VOWS, type Link, type Step, type EffectKind, type Part, type Reach, type Technique, type Trigger, type Vow } from "./techniques";

const press = (over: Partial<Input>): Input => ({ ...NO_INPUT, ...over });
const tech = (over: Partial<Technique> & { effects: Part[] }): Technique =>
  finish({ id: "t", name: "T", type: "", trigger: "press", duration: 5, vows: [], counter: "hit2", reach: "burst", rule: "", beat: "", ...over });

function duel(t: Technique, gap = 2, foe: Technique | null = null) {
  const s = createMatch(t, foe, 25);
  while (s.phase === "countdown") step(s, [NO_INPUT, NO_INPUT]);
  s.fighters[0].x = -gap / 2;
  s.fighters[1].x = gap / 2;
  s.fighters[0].energy = 100;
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
const cast = press({ tech: true });
const steps = (e: GameEvent[]) => e.filter((x) => x.kind === "step").length;

describe("aimed effects", () => {
  it("damage gives at least 0.3s to react, then lands", () => {
    for (const reach of Object.keys(REACHES) as Reach[]) {
      const s = duel(tech({ effects: [{ kind: "damage", power: 20 }], reach }));
      run(s, 19, cast);
      expect(s.fighters[1].hp, reach).toBe(100);
      run(s, 50);
      expect(s.fighters[1].hp, reach).toBe(80);
    }
  });
  it("misses someone out of reach, and someone who dodges", () => {
    const far = duel(tech({ effects: [{ kind: "damage", power: 20 }] }), 8);
    expect(run(far, 60, cast).some((e) => e.kind === "blast" && !e.hit)).toBe(true);
    expect(far.fighters[1].hp).toBe(100);
    const s = duel(tech({ effects: [{ kind: "damage", power: 20 }], reach: "all" }));
    run(s, 48, cast);
    run(s, 30, NO_INPUT, press({ dodge: true, mz: 1 }));
    expect(s.fighters[1].hp).toBe(100);
  });
  it("blows away and drags in", () => {
    const away = duel(tech({ effects: [{ kind: "push" }] }));
    run(away, 90, cast);
    expect(away.fighters[1].x - away.fighters[0].x).toBeGreaterThan(4);
    const near = duel(tech({ effects: [{ kind: "pull" }], reach: "line" }), 6);
    near.props = [];
    run(near, 90, cast);
    expect(near.fighters[1].x - near.fighters[0].x).toBeLessThan(2.2);
    expect(near.fighters[1].x - near.fighters[0].x).toBeGreaterThan(0.8);
  });
  it("can't stun twice within 4 seconds", () => {
    const s = duel(tech({ effects: [{ kind: "stun", power: 10 }] }));
    run(s, 40, cast);
    expect(s.fighters[1].stun).toBeGreaterThan(30);
    run(s, 80);
    s.fighters[0].techCd = 0;
    s.fighters[0].energy = 100;
    run(s, 45, cast);
    expect(s.fighters[1].stun).toBe(0);
  });
  it("seals one move, and slows, only if it connects", () => {
    const t = tech({ effects: [{ kind: "seal", move: "parry" }], duration: 4 });
    const s = duel(t);
    run(s, 40, cast);
    expect(sealedMove(s, 1)).toBe("parry");
    expect(canParry(s, 1)).toBe(false);
    const missed = duel(t, 8);
    run(missed, 60, cast);
    expect(effectOf(missed, 0)).toBeUndefined();
    const walk = (slow: boolean) => {
      const x = duel(tech({ effects: slow ? [{ kind: "slow" }] : [{ kind: "damage", power: 5 }] }), 3);
      run(x, 90, cast);
      const from = x.fighters[1].x;
      for (let i = 0; i < 40; i++) step(x, [NO_INPUT, press({ mx: 1, run: true })]);
      return x.fighters[1].x - from;
    };
    expect(walk(true)).toBeLessThan(walk(false) * 0.8);
  });
});

describe("effects on the caster", () => {
  it("heals, shields, and stops at 20 a round", () => {
    const s = duel(tech({ effects: [{ kind: "heal", power: 15 }] }), 6);
    s.fighters[0].hp = 40;
    for (const want of [55, 60, 60]) {
      s.fighters[0].techCd = 0;
      s.fighters[0].energy = 100;
      run(s, 2, cast);
      expect(s.fighters[0].hp).toBe(want);
    }
    const g = duel(tech({ effects: [{ kind: "shield", power: 10 }] }), 1.2);
    run(g, 2, cast);
    run(g, 40, NO_INPUT, press({ light: true }));
    expect(g.fighters[0]).toMatchObject({ hp: 100, shield: 6 });
  });
});

describe("triggers and vows", () => {
  const boost: Part[] = [{ kind: "haste" }];
  it("a charge holds still, and a hit cancels it", () => {
    const s = duel(tech({ effects: boost, trigger: "charge" }), 6);
    const x = s.fighters[0].x;
    for (let i = 0; i < 80; i++) step(s, [press({ tech: i === 0, mx: 1 }), NO_INPUT]);
    expect(s.fighters[0].x).toBeCloseTo(x);
    expect(effectOf(s, 0)).toBeUndefined();
    run(s, 15);
    expect(effectOf(s, 0)).toBeDefined();
    const hit = duel(tech({ effects: boost, trigger: "charge" }), 1.2);
    run(hit, 5, cast);
    const events = run(hit, 120, NO_INPUT, press({ light: true }));
    expect(events.some((e) => e.kind === "cancelled")).toBe(true);
    expect(effectOf(hit, 0)).toBeUndefined();
  });
  it("fires on a dodge, and once below 30 health", () => {
    const d = duel(tech({ effects: boost, trigger: "dodge" }), 6);
    run(d, 3, NO_INPUT, press({ dodge: true }));
    expect(effectOf(d, 0)).toBeDefined();
    const l = duel(tech({ effects: boost, trigger: "last" }), 6);
    run(l, 5);
    expect(l.fighters[0].uses).toBe(0);
    l.fighters[0].hp = 29;
    run(l, 60 * 20);
    expect(l.fighters[0].uses).toBe(1);
  });
  it("vows cost what they say", () => {
    const s = duel(tech({ effects: boost, vows: ["rooted", "blood", "once"] }), 6);
    run(s, 3, cast);
    expect(s.fighters[0].hp).toBe(90);
    expect(canDodge(s, 0)).toBe(false);
    run(s, 60 * 12);
    s.fighters[0].energy = 100;
    run(s, 3, cast);
    expect(s.fighters[0].uses).toBe(1);
    const weak = duel(tech({ effects: boost, vows: ["weak"] }), 1.2);
    run(weak, 20, press({ light: true }));
    expect(weak.fighters[1].hp).toBe(97);
  });
  it("each weakness ends the effect", () => {
    const parried = duel(tech({ effects: boost, counter: "parry" }), 1.2);
    run(parried, 2, cast);
    run(parried, 6, press({ light: true }));
    run(parried, 12, NO_INPUT, press({ parry: true }));
    expect(effectOf(parried, 0)).toBeUndefined();
    const far = duel(tech({ effects: boost, counter: "far" }), 4);
    run(far, 2, cast);
    expect(effectOf(far, 0)).toBeDefined();
    far.fighters[1].x = 8;
    run(far, 2);
    expect(effectOf(far, 0)).toBeUndefined();
    const up = duel(tech({ effects: boost, counter: "launch" }), 1.2);
    run(up, 2, cast);
    run(up, 21, NO_INPUT, press({ light: true }));
    expect(effectOf(up, 0)).toBeDefined();
    run(up, 20, NO_INPUT, press({ heavy: true }));
    expect(effectOf(up, 0)).toBeUndefined();
  });
});

describe("drawn paths", () => {
  const ahead: Path = { points: tidy([0, 9], "me"), from: "me", pace: "steady" };
  const hook: Path = { points: tidy([4, 1, 4, 6, 0, 6], "me"), from: "me", pace: "steady" };
  const drawn = (path: Path, more: Partial<Technique> = {}) => tech({ effects: [{ kind: "damage", power: 10 }], reach: "drawn", path, ...more });
  it("reach them after the time it takes to fly there", () => {
    const s = duel(drawn(ahead), 6);
    s.props = [];
    run(s, 24, cast);
    expect(s.fighters[1].hp).toBe(100);
    const events = run(s, 40);
    expect(s.fighters[1].hp).toBe(90);
    expect(events.filter((e) => e.kind === "blast")).toHaveLength(1);
  });
  it("go round a pillar that would stop a straight one", () => {
    const wall = { id: 90, kind: "pillar" as const, x: 0, y: 0, z: 0, r: 0.5, hp: 18, lastHitSwing: -1 };
    const hp = (p: Path) => { const s = duel(drawn(p), 6); s.fighters.forEach((f) => (f.z = 0)); s.props = [wall]; run(s, 110, cast); return s.fighters[1].hp; };
    expect(hp(ahead)).toBe(100);
    expect(hp(hook)).toBe(90);
  });
  it("can be rolled through, and miss someone who has walked away", () => {
    const s = duel(drawn(ahead), 6);
    s.props = [];
    run(s, 36, cast);
    const events = run(s, 40, NO_INPUT, press({ dodge: true, mz: 1 }));
    expect(s.fighters[1].hp).toBe(100);
    expect(events.some((e) => e.kind === "blast" && !e.hit)).toBe(true);
  });
  it("stretch to where they stand, and turn with the caster", () => {
    for (const gap of [4, 6, 9]) {
      const s = duel(drawn(hook), gap);
      s.props = [];
      s.fighters[0].z = 2;
      s.fighters[1].z = -1;
      run(s, 110, cast);
      expect(s.fighters[1].hp, `${gap} m`).toBe(90);
    }
  });
  it("all catch someone who stands still, when they come ready-made", () => {
    for (const from of ["me", "them"] as const) for (const [name, points] of READY_PATHS[from]) for (const gap of [4.5, 6, 8.5]) {
      const s = duel(drawn({ points: tidy(points, from), from, pace: "steady" }), gap);
      s.props = [];
      run(s, 150, cast);
      expect(s.fighters[1].hp, `${name} at ${gap} m`).toBe(90);
    }
  });
  it("are cleaned up, capped, and never change when saved again", () => {
    const wild = cleanPath({ points: Array.from({ length: 400 }, (_, i) => Math.sin(i) * 90), from: "them", pace: "toString" });
    expect(lengthOf(wild.points)).toBeLessThanOrEqual(MAX_PATH + 0.2);
    expect(wild.pace).toBe("steady");
    expect(cleanPath(wild)).toEqual(wild);
    for (const p of [ahead, hook]) expect(cleanPath(p)).toEqual(p);
    for (const bad of [null, { points: [1] }, { points: ["a", "b", "c", "d"] }, { points: [0, 0, 0.1, 0] }]) expect(cleanPath(bad).points).toEqual(STRAIGHT.points);
  });
});

describe("chains", () => {
  const second = (when: Link, more: Partial<Step> = {}): Step => ({ when, after: 0.3, effects: [{ kind: "damage", power: 10 }], reach: "all", duration: 5, ...more });
  const chain = (then: Step[], more: Partial<Technique> = {}) => tech({ effects: [{ kind: "damage", power: 5 }], then, ...more });
  it("go on after a hit, or after a miss, as they were told to", () => {
    for (const [when, gap, goes] of [["hit", 2, 1], ["hit", 8, 0], ["miss", 2, 0], ["miss", 8, 1], ["always", 2, 1], ["always", 8, 1]] as const) {
      expect(steps(run(duel(chain([second(when)]), gap), 60, cast)), `${when} at ${gap} m`).toBe(goes);
    }
  });
  it("wait for a dodge, for them to come close, or for another press, and give up in time", () => {
    const hit = (s: State) => s.fighters[1].hp;
    const dodge = duel(chain([second("dodge")]), 8);
    expect(steps(run(dodge, 60, cast))).toBe(0);
    expect(steps(run(dodge, 60, NO_INPUT, press({ dodge: true })))).toBe(1);
    const near = duel(chain([second("near")]), 8);
    expect(steps(run(near, 60, cast))).toBe(0);
    near.fighters[1].x = near.fighters[0].x + 2;
    run(near, 90);
    expect(hit(near)).toBe(90);
    const again = duel(chain([second("again")]), 8);
    run(again, 60, cast);
    expect(techReady(again, 0)).toBe(false);
    expect(steps(run(again, 60, cast))).toBe(1);
    const late = duel(chain([second("again")]), 8);
    run(late, 60 * 4, cast);
    expect(late.chains).toHaveLength(0);
    expect(steps(run(late, 60, cast))).toBe(0);
  });
  it("cost energy once, and break when the caster is hit in between", () => {
    const s = duel(chain([second("always", { after: 2 })]), 1.4);
    const before = s.fighters[0].energy;
    run(s, 50, cast);
    expect(before - s.fighters[0].energy).toBeLessThan(energyCost(s.fighters[0].technique!) + 1);
    const events = run(s, 180, NO_INPUT, press({ light: true }));
    expect(events.some((e) => e.kind === "cancelled")).toBe(true);
    expect(steps(events)).toBe(0);
  });
  it("leave a way out between a hit and the next one", () => {
    const s = duel(chain([second("hit", { after: 0.2, reach: "burst" })]), 2);
    run(s, 25, cast);
    expect(s.fighters[1].hp).toBe(95);
    for (let i = 0; i < 60; i++) step(s, [NO_INPUT, press({ dodge: true, mx: 1 })]);
    expect(s.fighters[1].hp).toBe(95);
  });
  it("run three steps in order, each with its own effect", () => {
    const s = duel(chain([second("always", { effects: [{ kind: "heal", power: 5 }] }), second("always", { effects: [{ kind: "slow" }], duration: 4 })]), 2);
    s.fighters[0].hp = 50;
    run(s, 160, cast);
    expect(s.fighters[0].hp).toBe(55);
    expect(effectOf(s, 0)).toMatchObject({ step: 2, landed: true });
  });
  it("are priced by their steps, and checked step by step", () => {
    const one = tech({ effects: [{ kind: "damage", power: 10 }] });
    const two = (when: Link) => energyCost(chain([second(when, { reach: "burst" })], { effects: one.effects }));
    expect(two("always")).toBe(energyCost(one) * 2);
    expect(two("hit")).toBeLessThan(two("always"));
    expect(validate(chain([second("hit")], { effects: [{ kind: "heal", power: 5 }] })).join()).toContain("step 2");
    expect(validate(chain([second("always", { effects: [{ kind: "slow" }] })], { effects: [{ kind: "slow" }] })).join()).toContain("earlier step");
    expect(validate(chain([second("hit"), second("hit"), second("hit")])).join()).toContain("3 steps");
  });
});

describe("made by players", () => {
  it("every ready one is legal and survives being shared", () => {
    for (const t of READY) expect(validate(t), t.name).toEqual([]);
    for (const t of EXAMPLES) {
      const back = fromCode(toCode(t))!;
      // Hand-made camera work belongs to the ready-made one only: a copy is drawn from its shapes.
      expect(back.film).toBeUndefined();
      expect({ ...back, id: t.id }).toEqual(JSON.parse(JSON.stringify({ ...t, film: undefined, domain: undefined, cuts: undefined })));
    }
  });
  it("rejects nonsense, and repairs what it can", () => {
    for (const bad of ["", "hello", btoa("[]"), btoa("null"), btoa('{"effects":[]}'), btoa('{"trigger":"toString","effects":[{"kind":"damage"}]}'), "x".repeat(70_000)]) expect(fromCode(bad)).toBeNull();
    const wild = clean({ trigger: "press", effects: [{ kind: "damage", power: 9999 }, { kind: "constructor" }], duration: 1e9, look: { layers: Array(50).fill({ count: 1e9, size: -5, color: "url(x)", drawing: [[1, "a", 500]] }) }, name: "x".repeat(500) })!;
    expect(validate(wild).length).toBeGreaterThan(0);
    expect(wild.name.length).toBeLessThanOrEqual(28);
    expect(wild.look.layers).toHaveLength(8);
    expect(wild.look.layers[0]).toMatchObject({ count: 48, size: 0.2, color: "#ffd35c", drawing: [[1, 0]] });
  });
  it("keeps other people's names out", () => {
    expect(nameProblem("Hollow-Purple!")).toBeTruthy();
    expect(nameProblem("  ")).toBeTruthy();
    expect(nameProblem("Last Candle")).toBeNull();
  });
  it("any legal mix of pieces, chains and paths plays without breaking a limit", { timeout: 60_000 }, () => {
    let n = 11;
    const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const one = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
    const any = (): Technique => {
      for (;;) {
        const kinds = [...new Set([0, 1, 2].slice(0, 1 + Math.floor(rand() * 3)).map(() => one(Object.keys(EFFECTS) as EffectKind[])))];
        const t = tech({
          effects: kinds.map((kind) => ({ kind, ...(EFFECTS[kind].power ? { power: EFFECTS[kind].power!.min + Math.floor(rand() * 8) } : {}), ...(kind === "seal" ? { move: one(["heavy", "parry", "jump"] as const) } : {}) })),
          trigger: one(Object.keys(TRIGGERS) as Trigger[]), reach: one(Object.keys(REACHES) as Reach[]), duration: one([3, 4, 5, 10]), vows: (Object.keys(VOWS) as Vow[]).filter(() => rand() < 0.25),
        });
        for (let k = Math.floor(rand() * 3); k > 0; k--) {
          const kind = one(Object.keys(EFFECTS) as EffectKind[]);
          (t.then ??= []).push({ when: one(Object.keys(LINKS) as Link[]), after: 0.2 + Math.floor(rand() * 10) / 10, effects: [{ kind, ...(EFFECTS[kind].power ? { power: EFFECTS[kind].power!.min } : {}) }], reach: one(Object.keys(REACHES) as Reach[]), duration: 3 });
        }
        for (const x of [t, ...(t.then ?? [])]) if (x.reach === "drawn") x.path = cleanPath({ points: Array.from({ length: 24 }, () => rand() * 16 - 8), from: one(["me", "them"]), pace: one(["slow", "steady", "fast"]) });
        const c = { ...t, counter: one(countersFor(t)) };
        if (validate(c).length === 0) return c;
      }
    };
    let casts = 0, went = 0;
    for (let k = 0; k < 90; k++) {
      const s = createMatch(any(), any());
      const bots = [createBot(one(["rusher", "patient", "keepaway"]), k), createBot(one(["rusher", "patient", "keepaway"]), k + 500)];
      while (s.phase !== "matchEnd" && s.tick < TPS * 60 * 20) {
        step(s, [think(bots[0], s, 0), think(bots[1], s, 1)]);
        went += steps(s.events);
        casts += s.events.filter((e) => e.kind === "cast").length;
        for (const f of s.fighters) {
          if (!Number.isFinite(f.x + f.y + f.z + f.hp + f.energy + f.shield) || f.hp < 0 || f.hp > 100 || f.energy < 0 || f.mended > 20) throw new Error(`bad state with ${JSON.stringify(f.technique)}`);
          if (Math.hypot(f.x, f.z) > ARENA_RADIUS) throw new Error("outside the arena");
        }
        if (s.casts.length > 2 || s.chains.length > 2 || s.effects.length > 6) throw new Error("too much at once");
      }
      expect(s.phase).toBe("matchEnd");
    }
    expect(casts).toBeGreaterThan(200);
    expect(went).toBeGreaterThan(60);
  });
  it("shows a cast for exactly as long as it takes", () => {
    const t = tech({ effects: [{ kind: "damage", power: 10 }], vows: ["telegraph"], reach: "spot" });
    const s = duel(t);
    run(s, castDelay(t) - 1, cast);
    expect(castOf(s, 0)).toBeDefined();
    run(s, 2);
    expect(castOf(s, 0)).toBeUndefined();
    expect(s.fighters[0].energy).toBeLessThan(101 - energyCost(t) + 8);
  });
});

describe("looks", () => {
  const at = { me: { x: 1, y: 0, z: 2 }, foe: { x: 4, y: 0, z: 2 }, target: { x: 4, y: 0, z: 2 } };
  it("every shape, place and motion stays finite, inside its time and near the fight", () => {
    for (const motion of Object.keys(MOTIONS) as (keyof typeof MOTIONS)[]) for (const where of Object.keys(PLACES) as (keyof typeof PLACES)[]) for (const when of Object.keys(MOMENTS) as (keyof typeof MOMENTS)[]) {
      const l = layer({ motion, at: where, when, spread: 12, height: 5, delay: 0.3, spin: 3 });
      expect(place(l, 0, 0.2, at, when === "during")).toBeNull();
      let seen = 0;
      for (let age = 0; age < 3; age += 0.05) for (let i = 0; i < l.count; i++) {
        const p = place(l, i, age, at, when === "during");
        if (!p) continue;
        seen++;
        const fine = (when === "during" || age <= ends(l) + 0.001) && Object.values(p).every(Number.isFinite) && p.alpha >= -0.001 && p.alpha <= 1 && Math.hypot(p.x, p.z) < 20;
        if (!fine) throw new Error(`${motion} ${where} ${when} at ${age}: ${JSON.stringify(p)}`);
      }
      expect(seen, `${motion} ${where} ${when}`).toBeGreaterThan(20);
    }
  });
  it("cleans up every shape name", () => {
    expect(cleanLook({ layers: Object.keys(SHAPES).slice(0, 8).map((shape) => ({ shape })) }).layers.map((l) => l.shape)).toEqual(Object.keys(SHAPES).slice(0, 8));
  });
});
