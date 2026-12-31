import { describe, expect, it } from "vitest";
import { READY } from "./custom";
import { CLASH_TICKS, clashOdds, createMatch, DOMAIN_COST, gradeOf, NO_INPUT, SIGN_TICKS, step, techReady, TPS, type GameEvent, type Input, type State } from "./sim";
import { growthOf, type Technique } from "./techniques";

const press = (over: Partial<Input>): Input => ({ ...NO_INPUT, ...over });
const shrine = READY.find((t) => t.id === "dismantle")!;
function duel(control: number, gap = 1.2, a: Technique | null = shrine, b: Technique | null = null) {
  const s = createMatch(a, b, control);
  while (s.phase === "countdown") step(s, [NO_INPUT, NO_INPUT]);
  s.fighters[0].x = -gap / 2;
  s.fighters[1].x = gap / 2;
  s.fighters.forEach((f) => (f.energy = 100));
  return s;
}
function play(s: State, ticks: number, a: (i: number) => Partial<Input> = () => ({}), b: (i: number) => Partial<Input> = () => ({})) {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    step(s, [press(a(i)), press(b(i))]);
    events.push(...s.events);
  }
  return events;
}
const kinds = (e: GameEvent[]) => e.map((x) => x.kind);
const open = (s: State) => play(s, SIGN_TICKS + 1, (i) => ({ domain: i === 0 }));

describe("cursed energy control", () => {
  it("keeps the technique shut until it is awake", () => {
    const s = duel(0);
    expect(techReady(s, 0)).toBe(false);
    expect(kinds(play(s, 40, () => ({ tech: true })))).not.toContain("cast");
    s.fighters[0].control = 25;
    expect(kinds(play(s, 5, () => ({ tech: true })))).toContain("cast");
  });
  it("comes from fighting, and stays for the next round", () => {
    const s = duel(0);
    play(s, 80, (i) => ({ light: i === 0 || i === 21 || i === 45 }));
    const had = s.fighters[0].control;
    expect(had).toBeGreaterThanOrEqual(10);
    expect(s.fighters[1].control).toBeGreaterThan(0);
    s.fighters[1].hp = 0;
    play(s, 160);
    expect(s.round).toBe(2);
    expect(s.fighters[0].control).toBe(had);
  });
  it("gathering helps, but only so far, and only standing still", () => {
    const s = duel(0, 9);
    play(s, 60, () => ({ focus: true, mx: 1 }));
    expect(s.fighters[0].x).toBeCloseTo(-4.5);
    expect(s.fighters[0].control).toBeGreaterThan(6);
    play(s, 900, () => ({ focus: true }));
    expect(gradeOf(s.fighters[0])).toBe(2);
    expect(s.fighters[0].control).toBe(60);
  });
  it("makes the technique stronger and cheaper", () => {
    const cut = (control: number) => {
      const s = duel(control, 5);
      s.fighters[0].energy = 60;
      play(s, 40, (i) => ({ tech: i === 0 }));
      return [100 - s.fighters[1].hp, s.fighters[0].energy];
    };
    const [raw, refined, mastered] = [25, 60, 100].map(cut);
    expect([raw[0], refined[0], mastered[0]]).toEqual([16, 18, 21]);
    expect(mastered[1]).toBeGreaterThan(raw[1]);
    for (const t of READY) expect(growthOf(t).length, t.name).toBeGreaterThan(20);
  });
});

describe("a black blow", () => {
  const heavy = (at: number[]) => {
    const s = duel(0, 1.2, null);
    const events = play(s, 45, (i) => ({ heavy: at.includes(i) }));
    return { flash: kinds(events).includes("flash"), lost: 100 - s.fighters[1].hp, control: s.fighters[0].control };
  };
  it("needs one more press just before it lands", () => {
    expect(heavy([0])).toMatchObject({ flash: false, lost: 12 });
    expect(heavy([0, 24])).toMatchObject({ flash: true, lost: 18 });
    expect(heavy([0, 24]).control).toBeGreaterThanOrEqual(20);
  });
  it("is not given to someone who hammers the button", () => {
    expect(heavy([0, 12]).flash).toBe(false);
    expect(heavy([0, 6, 12, 18, 24]).flash).toBe(false);
  });
});

describe("a domain", () => {
  it("opens only when mastered, and its cuts cannot be dodged", () => {
    const early = duel(99);
    expect(kinds(open(early))).not.toContain("sign");
    const s = duel(100, 14);
    open(s);
    expect(s.domain?.owner).toBe(0);
    expect(s.fighters[0].energy).toBeLessThan(100 - DOMAIN_COST + 5);
    const events = play(s, 8 * TPS + 5, undefined, (i) => ({ dodge: i % 60 === 40, mx: 1 }));
    expect(events.filter((e) => e.kind === "cut")).toHaveLength(10);
    expect(s.fighters[1].hp).toBe(50);
    expect(s.domain).toBeNull();
    // Burnt out: mastery is lost, and the technique rests.
    expect(gradeOf(s.fighters[0])).toBe(2);
    expect(techReady(s, 0)).toBe(false);
  });
  it("a shell of cursed energy stops the cuts for as long as the energy lasts", () => {
    const s = duel(100, 14);
    open(s);
    const events = play(s, 200, undefined, () => ({ focus: true }));
    expect(events.filter((e) => e.kind === "cut" && e.shell).length).toBeGreaterThan(3);
    expect(s.fighters[1].hp).toBe(100);
    expect(s.fighters[1].energy).toBeLessThan(80);
  });
  it("a hit stops the sign, and enough hits on its owner break it", () => {
    const s = duel(100, 1.2);
    const stopped = play(s, 40, (i) => ({ domain: i === 0 }), (i) => ({ light: i === 2 }));
    expect(kinds(stopped)).toContain("cancelled");
    expect(s.domain).toBeNull();
    const t = duel(100, 1.2);
    open(t);
    const broken = play(t, 320, undefined, (i) => ({ light: i % 22 === 0 }));
    expect(broken.some((e) => e.kind === "domain" && e.state === "broken")).toBe(true);
  });
});

describe("two domains", () => {
  /** Side 0 opens, and side 1 answers in it. `wait` more ticks make every clash end its own way. */
  const clash = (wait = 0) => {
    const s = duel(100, 14, shrine, shrine);
    open(s);
    play(s, 5 + wait);
    play(s, SIGN_TICKS + 1, undefined, (i) => ({ domain: i === 0 }));
    return s;
  };
  it("meet instead of cancelling out, and neither rule holds meanwhile", () => {
    const s = clash();
    expect(s.clash?.first).toBe(0);
    expect(s.fighters.map((f) => f.x)).toEqual([-3, 3]);
    const hp = s.fighters.map((f) => f.hp);
    const events = play(s, CLASH_TICKS - 5);
    expect(kinds(events)).not.toContain("cut");
    expect(s.fighters.map((f) => f.hp)).toEqual(hp);
    expect(s.clash).not.toBeNull();
  });
  it("answering the hand sign itself skips straight to the clash", () => {
    const s = duel(100, 14, shrine, shrine);
    const events = play(s, SIGN_TICKS + 2, (i) => ({ domain: i === 0 }), (i) => ({ domain: i === 12 }));
    expect(events.some((e) => e.kind === "domain")).toBe(false);
    expect(events.filter((e) => e.kind === "clash" && e.state === "start")).toHaveLength(1);
    expect(s.clash?.first).toBe(0);
  });
  it("a hit on the first sign leaves the answer standing", () => {
    const s = duel(100, 1.2, shrine, shrine);
    s.reply = { owner: 1, t: 4 };
    s.opening = { owner: 0, t: 10 };
    s.fighters[1].hp = 100;
    play(s, 20, undefined, (i) => ({ light: i === 0 }));
    expect(s.opening?.owner).toBe(1);
    expect(s.reply).toBeNull();
  });
  it("ends with one of them, or with neither, and burns out whoever lost", () => {
    const ends = { 0: 0, 1: 0, both: 0 };
    for (let i = 0; i < 60; i++) {
      const s = clash(i);
      const events = play(s, CLASH_TICKS + 1);
      const won = events.flatMap((e) => (e.kind === "clash" && e.state === "won" ? [e] : []))[0];
      expect(s.clash).toBeNull();
      if (won) {
        ends[won.side]++;
        expect(s.domain?.owner).toBe(won.side);
        expect(s.domain!.left).toBeGreaterThan(100);
        expect(gradeOf(s.fighters[won.side === 0 ? 1 : 0])).toBe(2);
        expect(gradeOf(s.fighters[won.side])).toBe(3);
      } else {
        ends.both++;
        expect(s.domain).toBeNull();
        expect(s.fighters.map(gradeOf)).toEqual([2, 2]);
      }
    }
    expect(ends[0]).toBeGreaterThan(12);
    expect(ends[1]).toBeGreaterThan(12);
    expect(ends.both).toBeGreaterThan(0);
  });
  it("counts levels, energy and blows, and is never certain", () => {
    const s = clash();
    s.fighters.forEach((f) => Object.assign(f, { energy: 40, depth: 1 }));
    expect(clashOdds(s)).toBeCloseTo(0.5);
    s.fighters[0].depth = 4;
    expect(clashOdds(s)).toBeCloseTo(0.62);
    s.fighters[0].energy = 100;
    expect(clashOdds(s)).toBeCloseTo(0.72);
    s.fighters[0].depth = 10;
    expect(clashOdds(s)).toBe(0.85);
    Object.assign(s.fighters[0], { energy: 40, depth: 1, x: -0.6 });
    s.fighters[1].x = 0.6;
    const before = clashOdds(s);
    play(s, 30, (i) => ({ light: i === 0 }));
    expect(s.clash!.push).toBeCloseTo(0.02);
    expect(clashOdds(s)).toBeGreaterThan(before);
  });
  it("ends the same way when the same fight is played again", () => {
    const run = () => { const s = clash(3); const e = play(s, CLASH_TICKS + 1); return JSON.stringify([e, s.domain]); };
    expect(run()).toBe(run());
  });
});
