import { beforeEach, describe, expect, it } from "vitest";
import { along, CITY, groundAt, HALF, HILL, isOpen, placeAt, Trail } from "./city";
import { CURSES, type CurseGrade } from "./curses";
import { READY } from "./custom";
import { LEVELS } from "./progress";
import { ABOUT, createOuting, LEASH, put, venture, type Outing } from "./roam";
import { NO_INPUT, type GameEvent, type Input } from "./sim";
import { heightAt } from "./terrain";
import { createMatch } from "./sim";

const total = Object.values(ABOUT).reduce((a, b) => a + b);
const out = (seed = 5) => createOuting(null, 0, LEVELS[3], seed);
const go = (o: Outing, ticks: number, input: (t: number) => Partial<Input> = () => ({}), each?: (e: GameEvent) => void) => {
  for (let t = 0; t < ticks; t++) {
    venture(o, { ...NO_INPUT, ...input(t) });
    if (each) o.s.events.forEach(each);
  }
};
/** Only the curses a test asks for: whoever sleeps is moved to a far corner. */
const empty = (o: Outing) => { o.curses.length = 0; for (const c of o.asleep) Object.assign(c, { x: -180, z: 180 }); };
const deathless = (o: Outing) => { o.s.fighters[0].hp = o.s.fighters[0].maxHp; };

describe("the city", () => {
  const trail = new Trail(CITY.start.x, CITY.start.z);
  it("lets you walk into every building and every zone", () => {
    for (const z of CITY.zones) {
      const spots = Array.from({ length: 400 }, (_, i) => [z.x0 + ((i % 20) + 0.5) * (z.x1 - z.x0) / 20, z.z0 + (Math.floor(i / 20) + 0.5) * (z.z1 - z.z0) / 20]).filter(([x, y]) => isOpen(x, y));
      expect(spots.length, z.name).toBeGreaterThan(30);
      const shut = spots.filter(([x, y]) => trail.stepsAt(x, y) < 0);
      expect(shut.length / spots.length, `${z.name} ${shut[0]}`).toBeLessThan(0.03);
    }
  });
  it("keeps every doorway free", () => {
    for (const b of CITY.buildings) for (const d of b.doors) {
      const flat = d.side === "n" || d.side === "s";
      const [x, z] = flat ? [d.at, d.side === "n" ? b.z0 : b.z1] : [d.side === "w" ? b.x0 : b.x1, d.at];
      const [a, c] = flat ? [0, 1.3] : [1.3, 0];
      expect(along(x - a, z - c, x + a, z + c, 0, 0.45), `${b.name} ${d.side}`).toBe(1);
    }
  });
  it("is about eighteen times the first district", () => {
    expect((HALF * 2) ** 2).toBeGreaterThan(130000);
    expect(CITY.buildings.length).toBeGreaterThan(100);
    expect(new Set(CITY.buildings.map((b) => b.name)).size).toBe(CITY.buildings.length);
  });
  it("lets you cross the river only where a bridge stands", () => {
    for (const x of [-144, -48, 0, 48, 144]) expect(along(x + 1, 108, x + 1, 132, 0, 0.4), `${x}`).toBe(1);
    for (const x of [-96, 96, 20]) expect(along(x, 108, x, 132, 0, 0.4), `${x}`).toBeLessThan(1);
    // It stops feet, not eyes.
    expect(along(20, 111, 20, 129)).toBe(1);
  });
  it("lets you run up the hill and down again", () => {
    const o = out();
    empty(o);
    const me = o.s.fighters[0];
    Object.assign(me, { x: HILL.x, z: -100, y: 0 });
    go(o, 420, () => { empty(o); deathless(o); return { mz: -1, run: true }; });
    expect(me.z).toBeLessThan(-125);
    expect(me.y).toBeCloseTo(groundAt(me.x, me.z), 1);
    expect(me.y).toBeGreaterThan(4);
    go(o, 420, () => { empty(o); deathless(o); return { mz: 1, run: true }; });
    expect(me.y).toBeCloseTo(0, 1);
  });
  it("has special grade places in many parts", () => {
    expect(CITY.zones.filter((z) => z.lives[0]).length).toBeGreaterThanOrEqual(20);
  });
  it("leaves arenas as they were", () => {
    out();
    expect(heightAt(0, -8)).toBe(0);
    createMatch(null, null);
    expect(heightAt(0, -8)).toBe(1.2);
  });
});

describe("what lives there", () => {
  let o: Outing;
  beforeEach(() => { o = out(); });

  it("fills the city, never next to you", () => {
    expect(o.curses.length + o.asleep.length).toBeGreaterThanOrEqual(total);
    // Only those near you cost anything.
    expect(o.curses.length).toBeLessThan(40);
    for (const c of [...o.curses.map((c) => c.body), ...o.asleep]) {
      expect(Math.hypot(c.x - CITY.start.x, c.z - CITY.start.z)).toBeGreaterThan(13);
      expect(placeAt(c.x, c.z)).not.toBeNull();
    }
  });
  it("wakes them when you come and lets them sleep when you leave", () => {
    const c = o.asleep.find((x) => x.grade === 4 && Math.hypot(x.x, x.z) > 110)!;
    const all = o.curses.length + o.asleep.length;
    const spot = CITY.start;
    c.hp = 7;
    Object.assign(o.s.fighters[0], { x: c.x + 20 * Math.sign(-c.x), z: c.z });
    deathless(o);
    go(o, 16);
    expect(o.asleep).not.toContain(c);
    const body = o.curses.map((x) => x.body).find((b) => b.hp >= 7 && b.hp < 12);
    expect(body).toBeDefined();
    o.curses.forEach((x) => { x.mood = "idle"; });
    Object.assign(o.s.fighters[0], spot);
    go(o, 40);
    expect(o.asleep.some((x) => x.hp >= 7 && x.hp < 20)).toBe(true);
    expect(o.curses.length + o.asleep.length).toBeGreaterThanOrEqual(all - 1);
  });
  it("puts special grades in different places each time", () => {
    const homes = new Set(Array.from({ length: 12 }, (_, i) => out(i * 77 + 1).asleep.filter((c) => c.grade === 0).map((c) => c.home.name)).flat());
    expect(homes.size).toBeGreaterThanOrEqual(15);
  });
  it("goes the same way with the same seed", () => {
    const [a, b] = [out(9), out(9)].map((x) => { go(x, 900, (t) => ({ mx: Math.sin(t / 90), mz: -1, light: t % 40 === 0 })); return x; });
    expect(a.curses.map((c) => [c.body.x, c.body.z, c.body.hp])).toEqual(b.curses.map((c) => [c.body.x, c.body.z, c.body.hp]));
  });
  it("keeps everyone out of the walls", () => {
    go(o, 3000, (t) => ({ mx: Math.sin(t / 130), mz: Math.cos(t / 210), run: true, dodge: t % 70 === 0, jump: t % 97 === 0 }), () => deathless(o));
    for (const f of [o.s.fighters[0], ...o.curses.map((c) => c.body)]) {
      expect(Math.max(Math.abs(f.x), Math.abs(f.z))).toBeLessThan(HALF);
      if (f.y < groundAt(f.x, f.z) + 0.1) expect(CITY.walls.filter((w) => f.x > w.x0 && f.x < w.x1 && f.z > w.z0 && f.z < w.z1), `${f.x} ${f.z}`).toEqual([]);
    }
  });

  it("comes back at random after being beaten", () => {
    const places = new Set<string>();
    for (let n = 0; n < 8; n++) {
      const c = o.curses[Math.floor(o.curses.length / 2)];
      c.body.hp = 0;
      let gone = 0;
      go(o, 1, undefined, (e) => { if (e.kind === "gone") gone++; });
      expect(gone).toBe(1);
      expect(o.curses).not.toContain(c);
      const left = o.curses.length + o.asleep.length;
      const old = new Set<object>([...o.curses.map((x) => x.home), ...o.asleep]);
      go(o, 25 * 60, () => { deathless(o); return {}; });
      expect(o.curses.length + o.asleep.length).toBeGreaterThan(left);
      o.asleep.filter((x) => !old.has(x)).forEach((x) => places.add(`${x.kind} ${x.home.name}`));
    }
    expect(places.size).toBeGreaterThan(5);
    expect(o.curses.length + o.asleep.length).toBeGreaterThanOrEqual(total - 1);
  }, 30000);

  it("hunts from the street into a building", () => {
    empty(o);
    Object.assign(o.s.fighters[0], { x: 11, z: 11 });
    o.trail.aim(11, 11);
    const c = put(o, "lasttrain", 3, 12);
    let hurt = 0;
    go(o, 12 * 60, () => { deathless(o); return {}; }, (e) => { if (e.kind === "hit" && e.side === 0) hurt++; });
    expect(c.mood).toBe("hunt");
    expect(hurt).toBeGreaterThan(0);
  });

  const flee = (kind: "lasttrain" | "stillwater" | "glutton", run: boolean) => {
    empty(o);
    const me = o.s.fighters[0];
    Object.assign(me, { x: 0, z: 34 });
    o.trail.aim(0, 34);
    const c = put(o, kind, 0, 39);
    c.mood = "hunt";
    let lost = -1;
    let hits = 0;
    // Up the avenue, and round the corner along the street.
    const stops = [[0, 0], [38, 0], [42, 5], [42, 42], [26, 42], [26, 6]];
    let i = 0;
    for (let t = 0; t < 30 * 60 && lost < 0; t++) {
      if (Math.hypot(stops[i][0] - me.x, stops[i][1] - me.z) < 1.5 && i < stops.length - 1) i++;
      const d = Math.hypot(stops[i][0] - me.x, stops[i][1] - me.z) || 1;
      deathless(o);
      venture(o, { ...NO_INPUT, mx: (stops[i][0] - me.x) / d, mz: (stops[i][1] - me.z) / d, run });
      for (const e of o.s.events) { if (e.kind === "lost" && e.who === c.body.id) lost = t; if (e.kind === "hit" && e.side === 0) hits++; }
      if (o.s.domain) throw new Error("opened while running");
    }
    return { lost, hits, c, me };
  };
  it("gives up once you have run far enough", () => {
    for (const kind of ["lasttrain", "stillwater", "glutton"] as const) {
      o = out();
      const { lost, c } = flee(kind, true);
      expect(lost, kind).toBeGreaterThan(3 * 60);
      expect(c.mood).not.toBe("hunt");
      expect(LEASH[c.body.curse!.grade as CurseGrade]).toBeGreaterThan(20);
    }
  });
  it("catches you if you only jog", () => {
    expect(flee("lasttrain", false).hits).toBeGreaterThan(0);
  });
  it("does not notice someone behind a wall", () => {
    empty(o);
    Object.assign(o.s.fighters[0], { x: 5, z: 20 });
    const c = put(o, "overtime", 10, 20);
    go(o, 10);
    expect(c.mood).toBe("idle");
  });

  it("lets one swing hit two of them, and both hit back", () => {
    empty(o);
    const me = o.s.fighters[0];
    Object.assign(me, { x: 0, z: 0, facing: 0 });
    const [a, b] = [put(o, "fret", -0.5, 1.3), put(o, "fret", 0.5, 1.3)];
    const who = new Set<number>();
    venture(o, NO_INPUT);
    go(o, 40, (t) => ({ light: t === 2 }), (e) => { if (e.kind === "hit" && e.side === 1) who.add(e.who!); });
    expect(who).toEqual(new Set([a.body.id, b.body.id]));
    const by = new Set<number>();
    go(o, 40 * 60, () => { deathless(o); return {}; }, (e) => { if (e.kind === "swing" && e.side === 1) by.add(e.who!); });
    expect(by.size).toBeGreaterThanOrEqual(2);
  });

  it("takes you into a special grade's domain and puts you back in the street", () => {
    empty(o);
    const me = o.s.fighters[0];
    Object.assign(me, { x: -20, z: 1 });
    const c = put(o, "stillwater", -14, 1);
    Object.assign(c.body, { hp: 60, energy: 100 });
    c.hp = 60;
    let before = { x: 0, z: 0 };
    let opened = 0;
    for (let t = 0; t < 40 * 60 && !opened; t++) {
      before = { x: me.x, z: me.z };
      deathless(o);
      venture(o, NO_INPUT);
      if (o.s.domain) opened = t;
    }
    expect(opened).toBeGreaterThan(0);
    expect(Math.hypot(me.x, me.z)).toBeLessThan(11);
    expect(heightAt(0, -8)).toBe(1.2);
    for (let t = 0; t < 20 * 60 && o.s.domain; t++) { deathless(o); venture(o, NO_INPUT); }
    expect(o.s.domain).toBeNull();
    expect(Math.hypot(me.x - before.x, me.z - before.z)).toBeLessThan(2);
    expect(heightAt(0, -8)).toBe(0);
  });
  it("lets you answer a special grade's domain, and brings you home afterwards", () => {
    const mine = createOuting(READY.find((t) => t.id === "dismantle")!, 100, LEVELS[3], 5);
    empty(mine);
    Object.assign(mine.s.fighters[0], { x: -20, z: 1, energy: 100, control: 100 });
    const c = put(mine, "stillwater", -14, 1);
    go(mine, 2, () => { deathless(mine); return {}; });
    Object.assign(mine.s, { opening: { owner: 1, t: 5 } });
    c.body.opened = true;
    const seen: string[] = [];
    go(mine, 40, (t) => ({ domain: t === 0 }), (e) => { if (e.kind === "clash") seen.push(e.state); });
    expect(seen).toEqual(["start"]);
    expect(mine.s.taken).not.toBeNull();
    for (let t = 0; t < 30 * 60 && mine.s.domain; t++) { deathless(mine); c.body.hp = c.body.maxHp; venture(mine, NO_INPUT); }
    expect(mine.s.clash).toBeNull();
    expect(mine.s.taken).toBeNull();
    expect(Math.hypot(mine.s.fighters[0].x + 20, mine.s.fighters[0].z - 1)).toBeLessThan(6);
  });
  it("closes the domain when its owner dies in it", () => {
    empty(o);
    const c = put(o, "glutton", 4, 0);
    go(o, 5);
    Object.assign(o.s, { opening: { owner: 1, t: 1000 } });
    go(o, 1);
    expect(o.s.domain).not.toBeNull();
    c.body.hp = 0;
    go(o, 1);
    expect(o.s.domain).toBeNull();
    expect(o.curses.length).toBeGreaterThan(0);
    expect(heightAt(0, -8)).toBe(0);
  });

  it("ends when you fall", () => {
    o.s.fighters[0].hp = 0;
    go(o, 400);
    expect(o.s.phase).toBe("matchEnd");
    expect(CURSES[o.s.fighters[1].curse!.id]).toBeDefined();
  });
  it("is quick enough to run beside the picture", () => {
    const t = performance.now();
    go(o, 1200, () => { deathless(o); return { mx: 1 }; });
    expect((performance.now() - t) / 1200).toBeLessThan(2.5);
  });
});

describe("cars", () => {
  const taxi = CITY.things.findIndex((t) => t.model === "taxi");
  const wreck = CITY.things.findIndex((t) => t.model === "sedanwreck");
  /** Stands beside a car's west side and strikes it every so often. */
  const beat = (o: Outing, id: number, ticks: number, each?: (e: GameEvent) => void) => {
    const w = CITY.things[id].wall!;
    Object.assign(o.s.fighters[0], { x: w.x0 - 0.7, z: (w.z0 + w.z1) / 2, facing: Math.PI / 2 });
    go(o, ticks, (t) => { deathless(o); return { heavy: t % 60 === 5, aim: Math.PI / 2 }; }, each);
    return o.s.cars!.find((c) => c.id === id)!;
  };
  it("dent, lose their glass once and cry out", () => {
    const o = out();
    empty(o);
    let broke = 0;
    const car = beat(o, taxi, 260, (e) => { if (e.kind === "clang" && e.broke) broke++; });
    expect(car.dents.length).toBeGreaterThan(0);
    expect(car.hurt).toBeGreaterThan(0.3);
    expect(broke).toBe(1);
    expect(car.alarm).toBeGreaterThan(0);
    go(o, 700, () => { empty(o); return {}; });
    expect(car.alarm).toBe(0);
  });
  it("say nothing when they are already wrecks", () => {
    const o = out();
    empty(o);
    const car = beat(o, wreck, 200);
    expect(car.dents.length).toBeGreaterThan(0);
    expect(car.alarm).toBe(0);
  });
  it("wake a curse that would not have noticed", () => {
    const woken = (loud: boolean) => {
      const o = out();
      empty(o);
      Object.assign(o.s.fighters[0], { x: 1.6, z: -13 });
      // Round the corner behind the arcade: near enough to hear, too far to notice.
      const c = put(o, Object.values(CURSES).find((x) => x.grade === 1)!.id, -8, -2);
      c.wait = 9999;
      if (loud) o.s.cars!.find((x) => x.id === taxi)!.alarm = 300;
      go(o, 50, () => { deathless(o); return {}; });
      return c.mood !== "idle";
    };
    expect(woken(false)).toBe(false);
    expect(woken(true)).toBe(true);
  });
  it("play out the same way every time", () => {
    const [a, b] = [out(9), out(9)];
    for (const o of [a, b]) beat(o, taxi, 300);
    expect(JSON.stringify(a.s.cars)).toBe(JSON.stringify(b.s.cars));
  });
});
