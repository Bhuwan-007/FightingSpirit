// What lives in the open city: curses wander, notice you, hunt you, lose you, and come back somewhere else after they
// are beaten. They fight through the same Input as everyone; this file only decides where they are and what they want.
import { rng } from "./bot";
import { along, blocked, CITY, groundAt, isOpen, placeAt, Trail, type Zone } from "./city";
import { CURSES, MAULS, ofGrade, type CurseGrade, type CurseId } from "./curses";
import type { Level } from "./progress";
import { createProwler, prowl, type Prowler } from "./prowl";
import { AIM, createCars, createMatch, newCurse, NO_INPUT, release, step, TPS, type Fighter, type Input, type State } from "./sim";
import type { Technique } from "./techniques";
import { standIn } from "./terrain";

/** How many of each grade are about at once, in the whole city. */
export const ABOUT: Record<CurseGrade, number> = { 4: 88, 3: 72, 2: 52, 1: 34, 0: 26 };
/** Curses further away than this sleep: they are only a place and a kind. They wake once you are close enough. */
export const WAKES = 42;
const SLEEPS = 54;
/** From how far each grade notices you, and how far you have to get, along the streets, before it gives up. */
export const NOTICE: Record<CurseGrade, number> = { 4: 7, 3: 9, 2: 11, 1: 13, 0: 15 };
export const LEASH: Record<CurseGrade, number> = { 4: 12, 3: 16, 2: 20, 1: 24, 0: 28 };
/** Seconds without seeing you after which it gives up too, once you are some way off. */
const PATIENCE = 6;
const HIDDEN = 11;
/** Share of a sprint it hunts at: faster than your run, slower than your sprint. */
const HUNTING = 0.8;
/** A long chase wears it down to this, over so many seconds. */
const WEARY = 0.66;
const TIRES = 9;
/** Nothing appears closer to you than this. */
const UNSEEN = 16;
const CELL = 0.8;
/** How far a car alarm carries. */
const HEARD = 22;
/** Steps from you within which every curse knows the way to you. Further than any of them would follow. */
const REACH = 64;

export interface Roamer {
  body: Fighter;
  mind: Prowler;
  home: Zone;
  mood: "idle" | "hunt" | "home";
  goal: { x: number; z: number } | null;
  wait: number;
  /** ticks since it last saw you */
  lost: number;
  /** ticks it has been running after you without getting close */
  ran: number;
  hp: number;
  way: Trail | null;
  /** when it moves on to another part of the city, if nobody is near */
  leaves: number;
  /** curses that came together notice together */
  pack: number;
}
/** A curse nobody is near enough to see. */
export interface Sleeper { kind: CurseId; grade: CurseGrade; x: number; z: number; home: Zone; pack: number; hp: number }
export interface Outing {
  s: State;
  rand: () => number;
  /** those that are awake */
  curses: Roamer[];
  asleep: Sleeper[];
  /** the way to the player from everywhere */
  trail: Trail;
  /** ticks at which new curses are due */
  due: number[];
  fallen: { body: Fighter; until: number }[];
  ids: number;
  calm: number;
  /** the player has their eyes on this one: it stays the opponent */
  held: boolean;
}

const pick = <T,>(rand: () => number, all: [T, number][]): T | null => {
  let n = rand() * all.reduce((sum, [, w]) => sum + w, 0);
  for (const [t, w] of all) if ((n -= w) < 0) return t;
  return all.at(-1)?.[0] ?? null;
};
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export function createOuting(mine: Technique | null, control: number, level: Level, seed: number): Outing {
  const s = createMatch(mine, null, control, { levels: [level, level], curse: "fret" });
  standIn(CITY.walls);
  const { x, z } = CITY.start;
  Object.assign(s, { props: [], cars: createCars(), radius: 1000, others: [], phaseT: 1 });
  Object.assign(s.fighters[0], { x, z, facing: Math.PI });
  const o: Outing = { s, rand: rng(seed), curses: [], asleep: [], trail: new Trail(x, z, REACH), due: [], fallen: [], ids: 0, calm: 0, held: false };
  while (o.curses.length + o.asleep.length < Object.values(ABOUT).reduce((a, b) => a + b)) appear(o);
  stir(o);
  lead(o);
  return o;
}

/** A spot in a zone where nobody would see something appear. */
function spot(o: Outing, zone: Zone) {
  const me = o.s.taken ? { x: o.s.taken.at[0].x, z: o.s.taken.at[0].z } : o.s.fighters[0];
  for (let i = 0; i < 30; i++) {
    const [x, z] = [zone.x0 + o.rand() * (zone.x1 - zone.x0), zone.z0 + o.rand() * (zone.z1 - zone.z0)];
    const d = far(me, { x, z });
    if (isOpen(x, z) && (d > UNSEEN * 1.6 || (d > UNSEEN && blocked(me.x, me.z, x, z)))) return { x, z };
  }
  return null;
}

/** Somewhere at random, a curse of whatever kind the city is short of. With `close`, in the parts around you. */
function appear(o: Outing, close = false) {
  const me = o.s.taken?.at[0] ?? o.s.fighters[0];
  const count = (g: CurseGrade) => o.curses.filter((c) => c.body.curse!.grade === g).length + o.asleep.filter((c) => c.grade === g).length;
  const short = ([4, 3, 2, 1, 0] as CurseGrade[]).map((g): [CurseGrade, number] => [g, Math.max(0, ABOUT[g] - count(g))]).filter(([, n]) => n > 0);
  const grade = pick(o.rand, short) ?? 4;
  for (let tries = 0; tries < 12; tries++) {
    const zone = pick(o.rand, CITY.zones.filter((z) => z.lives[grade] && (!close || tries > 8 || far(me, { x: (z.x0 + z.x1) / 2, z: (z.z0 + z.z1) / 2 }) < 85)).map((z): [Zone, number] => {
      // The big ones keep out of each other's way.
      const taken = grade <= 1 && (o.curses.some((c) => c.home === z && c.body.curse!.grade <= 1) || o.asleep.some((c) => c.home === z && c.grade <= 1));
      return [z, z.lives[grade]! * (taken ? 0.1 : 1)];
    }))!;
    const at = spot(o, zone);
    if (!at) continue;
    const pack = ++o.ids;
    // Small ones often come in twos and threes.
    const many = grade === 4 ? Math.min(1 + Math.floor(o.rand() * 3), Math.max(1, ABOUT[4] - count(4))) : 1;
    for (let i = 0; i < many; i++) {
      const kinds = ofGrade(grade);
      const [x, z] = [at.x + (i % 2 ? 1.1 : 0) * i, at.z + (i === 2 ? 1.1 : 0)];
      if (i && (!isOpen(x, z) || blocked(at.x, at.z, x, z, 0))) continue;
      const kind = kinds[Math.floor(o.rand() * kinds.length)];
      if (far(me, { x, z }) < WAKES) put(o, kind, x, z, zone, pack);
      else o.asleep.push({ kind, grade, x, z, home: zone, pack, hp: Infinity });
    }
    return;
  }
}
/** Puts one curse in the city. */
export function put(o: Outing, kind: CurseId, x: number, z: number, home = placeAt(x, z) ?? CITY.zones[0], pack = ++o.ids): Roamer {
  const body = newCurse(kind, ++o.ids, x, z);
  body.y = body.stoodAt = groundAt(x, z);
  const c: Roamer = { body, mind: createProwler(Math.floor(o.rand() * 2 ** 31)), home, mood: "idle", goal: null, wait: Math.floor(o.rand() * 120), lost: 0, ran: 0, hp: body.hp, way: null, leaves: o.s.tick + (80 + o.rand() * 110) * TPS, pack };
  o.curses.push(c);
  return c;
}

/** Those near you wake up, and those you leave behind go back to sleep where they stand. */
function rouse(o: Outing) {
  const me = o.s.fighters[0];
  for (let i = o.asleep.length - 1; i >= 0; i--) {
    const c = o.asleep[i];
    if (far(me, c) >= WAKES) continue;
    o.asleep.splice(i, 1);
    const { body } = put(o, c.kind, c.x, c.z, c.home, c.pack);
    body.hp = Math.min(body.maxHp, c.hp);
  }
  for (let i = o.curses.length - 1; i >= 0; i--) {
    const { body, home, pack, mood } = o.curses[i];
    if (mood === "hunt" || body === o.s.fighters[1] || far(me, body) < SLEEPS) continue;
    o.curses.splice(i, 1);
    o.asleep.push({ kind: body.curse!.id, grade: body.curse!.grade, x: body.x, z: body.z, home, pack, hp: body.hp });
  }
}

/** Whoever matters most to the player becomes the opponent; everyone else is one of the others. */
function lead(o: Outing) {
  const { s } = o;
  const me = s.fighters[0];
  const now = o.curses.find((c) => c.body === s.fighters[1]);
  // Whoever has something open, or is being thrown about, stays.
  const stuck = now && (s.domain || s.opening || now.body.juggled || now.body.launched || (o.held && far(me, now.body) < AIM));
  if (!stuck) {
    const cost = (c: Roamer) => far(me, c.body) - (c.mood === "hunt" ? 3 : 0) - (c === now ? 1.6 : 0) + (blocked(me.x, me.z, c.body.x, c.body.z) ? 8 : 0);
    const next = o.curses.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    s.fighters[1] = next.body;
  }
  s.others = o.curses.filter((c) => c.body !== s.fighters[1]).map((c) => c.body);
}

function notice(o: Outing, c: Roamer) {
  if (c.mood === "hunt") return;
  const { body } = c;
  for (const x of o.curses) if (x === c || (x.pack === c.pack && far(x.body, body) < 10)) Object.assign(x, { mood: "hunt", lost: 0, ran: 0, goal: null, way: null });
  o.s.events.push({ kind: "hunt", side: 1, curse: body.curse!.id, x: body.x, z: body.z, who: body.id });
}

const towards = (way: { x: number; z: number } | null, much: number, more: Partial<Input> = {}): Input =>
  way ? { ...NO_INPUT, mx: way.x * much, mz: way.z * much, ...more } : { ...NO_INPUT };

/** What one curse does next. `may` is whether it is its turn to strike. */
function want(o: Outing, c: Roamer, may: boolean, quiet: boolean): Input {
  const { s } = o;
  const me = s.fighters[0];
  const { body } = c;
  const def = body.curse!;
  const gap = far(me, body);
  if (body.hp < c.hp && gap < 24) notice(o, c);
  c.hp = body.hp;
  if (me.hp <= 0 || body.hp <= 0) return { ...NO_INPUT };

  if (c.mood !== "hunt") {
    // Walking softly gets you twice as close.
    const senses = NOTICE[def.grade] * (quiet ? 0.5 : 1);
    if ((s.tick + body.id) % 6 === 0 && gap < senses && (gap < 2.2 || !blocked(me.x, me.z, body.x, body.z))) notice(o, c);
  }
  if (c.mood === "hunt") {
    const sees = !blocked(me.x, me.z, body.x, body.z);
    c.lost = sees ? 0 : c.lost + 1;
    const steps = o.trail.stepsAt(body.x, body.z);
    // Further away than the trail reaches is too far for all of them.
    const path = steps < 0 ? Infinity : Math.max(gap, steps * CELL);
    if (path > LEASH[def.grade] || (c.lost > PATIENCE * TPS && path > HIDDEN)) {
      c.mood = "home";
      c.way = null;
      body.opened = false;
      s.events.push({ kind: "lost", side: 1, curse: def.id, x: body.x, z: body.z, who: body.id });
      return { ...NO_INPUT };
    }
    c.ran = gap > 5 ? c.ran + 1 : Math.max(0, c.ran - 3);
    const pace = HUNTING + (WEARY - HUNTING) * Math.min(1, c.ran / (TIRES * TPS));
    const clear = sees && along(body.x, body.z, me.x, me.z, 0, 0.4) >= 1;
    if (!sees || gap > 9 || (!clear && gap > 2.4)) return towards(o.trail.from(body.x, body.z), pace, { run: true });
    const out = prowl(c.mind, s, 1);
    // They do not all strike at once.
    if (!may) out.maul = undefined;
    if (!may) out.domain = false;
    // Strides after someone who is getting away.
    const way = [me.x - body.x, me.z - body.z];
    if (gap > def.spacing + 1.5 && out.mx * way[0] + out.mz * way[1] > 0) return { ...out, mx: out.mx * pace, mz: out.mz * pace, run: true };
    return out;
  }
  body.hp = c.hp = Math.min(body.maxHp, body.hp + 0.25);
  if (c.mood === "home") {
    const { home } = c;
    if (body.x > home.x0 && body.x < home.x1 && body.z > home.z0 && body.z < home.z1) {
      c.mood = "idle";
      c.way = null;
    } else {
      if (!c.way) {
        const at = Array.from({ length: 20 }, () => ({ x: home.x0 + o.rand() * (home.x1 - home.x0), z: home.z0 + o.rand() * (home.z1 - home.z0) })).find((p) => isOpen(p.x, p.z));
        c.way = new Trail(at?.x ?? (home.x0 + home.x1) / 2, at?.z ?? (home.z0 + home.z1) / 2, 140);
      }
      const back = c.way.from(body.x, body.z);
      // Drawn too far from where it lived: it stays here from now on.
      if (!back) Object.assign(c, { home: placeAt(body.x, body.z) ?? home, mood: "idle", way: null });
      return towards(back, 0.75);
    }
  }
  if (c.goal) {
    const d = far(c.goal, body);
    if (d < 0.5 || --c.wait < 0) {
      c.goal = null;
      c.wait = 60 + Math.floor(o.rand() * 260);
    } else return towards({ x: (c.goal.x - body.x) / d, z: (c.goal.z - body.z) / d }, 1, { walk: true });
  } else if (--c.wait < 0) {
    const a = o.rand() * Math.PI * 2;
    const d = 2 + o.rand() * 6;
    const p = { x: body.x + Math.sin(a) * d, z: body.z + Math.cos(a) * d };
    const { home } = c;
    if (p.x > home.x0 && p.x < home.x1 && p.z > home.z0 && p.z < home.z1 && isOpen(p.x, p.z) && along(body.x, body.z, p.x, p.z, 0, 0.45) >= 1) {
      c.goal = p;
      c.wait = 600;
    }
  }
  return { ...NO_INPUT };
}

/** Wakes whichever sleeper is nearest. */
function stir(o: Outing) {
  const me = o.s.taken?.at[0] ?? o.s.fighters[0];
  while (!o.asleep.length && !o.curses.length) appear(o);
  if (o.curses.length) return;
  const c = o.asleep.reduce((a, b) => (far(me, b) < far(me, a) ? b : a));
  o.asleep.splice(o.asleep.indexOf(c), 1);
  put(o, c.kind, c.x, c.z, c.home, c.pack);
}

/** One tick of an outing. */
export function venture(o: Outing, mine: Input) {
  const { s } = o;
  const me = s.fighters[0];
  // Everyone stops while a domain is open; only its two are awake.
  if (s.phase === "fight" && !s.domain && s.tick % 8 === 0) o.trail.aim(me.x, me.z);
  const early = (s.events = []) as State["events"];
  // One of them strikes at a time; a second may join when the first is small.
  const busy = o.curses.filter((c) => c.body.move === "maul");
  const room = busy.length === 0 || (busy.length === 1 && busy[0].body.curse!.grade >= 3 && s.tick % 40 === 0);
  let given = !room;
  const plan = new Map<Fighter, Input>();
  if (s.phase === "fight") {
    const target = s.fighters[1];
    for (const c of o.curses) {
      if (s.domain && c.body !== target) continue;
      s.fighters[1] = c.body; // so that its own eyes are used
      const out = s.domain ? prowl(c.mind, s, 1) : want(o, c, c.body.move === "maul" || !given, !!mine.walk && !mine.run);
      if (s.domain) c.hp = c.body.hp;
      if (out.domain && c.body !== target) out.domain = false;
      if (out.maul !== undefined && MAULS[out.maul]) given = true;
      plan.set(c.body, out);
    }
    s.fighters[1] = target;
  }
  const seen = early.slice();
  step(s, [mine, plan.get(s.fighters[1]) ?? NO_INPUT], (s.others ?? []).map((b) => plan.get(b) ?? NO_INPUT));
  s.events.unshift(...seen);
  if (s.phase !== "fight") return;

  for (const c of o.curses.filter((x) => x.body.hp <= 0)) {
    if (c.body === s.fighters[1]) release(s);
    s.shots = s.shots.filter((x) => x.who !== c.body.id);
    o.curses.splice(o.curses.indexOf(c), 1);
    c.body.move = null;
    o.fallen.push({ body: c.body, until: s.tick + 130 });
    s.events.push({ kind: "gone", side: 1, curse: c.body.curse!.id, x: c.body.x, z: c.body.z, who: c.body.id });
    o.due.push(s.tick + Math.round((6 + o.rand() * 18) * TPS));
    me.hp = Math.min(me.maxHp, me.hp + 8);
  }
  // A crying car wakes whatever is close enough to come.
  if (!s.domain) for (const car of s.cars ?? []) if (car.alarm > 0 && --car.alarm % 45 === 0) {
    const { x, z } = CITY.things[car.id];
    for (const c of o.curses) if (c.mood === "idle" && far(c.body, { x, z }) < HEARD) {
      const steps = o.trail.stepsAt(c.body.x, c.body.z);
      if (steps >= 0 && steps * CELL < LEASH[c.body.curse!.grade] * 0.9) notice(o, c);
    }
  }
  o.fallen = o.fallen.filter((x) => x.until > s.tick);
  s.fallen = o.fallen.map((x) => x.body);

  if (!s.domain) {
    // They come back, somewhere else, as something else.
    for (const t of o.due.filter((x) => x <= s.tick)) {
      o.due.splice(o.due.indexOf(t), 1);
      // Half of them turn up in the streets around you, so that no part of the city is ever emptied.
      appear(o, o.rand() < 0.5);
    }
    if (s.tick % 15 === 0) rouse(o);
    // And the ones nobody bothers do not stay in one place for ever.
    if (s.tick % 600 === 0 && o.asleep.length) {
      o.asleep.splice(Math.floor(o.rand() * o.asleep.length), 1);
      appear(o);
    }
    if (s.tick % 60 === 0) for (const c of o.curses) {
      if (s.tick < c.leaves || c.mood !== "idle" || c.body === s.fighters[1] || far(me, c.body) < 26) continue;
      o.curses.splice(o.curses.indexOf(c), 1);
      appear(o);
      break;
    }
  }
  // Someone always has to be the opponent, even in an empty street.
  if (!o.curses.length) stir(o);
  lead(o);

  const hunted = o.curses.some((c) => c.mood === "hunt");
  o.calm = hunted || me.stun > 0 ? 0 : o.calm + 1;
  if (o.calm > 3 * TPS) me.hp = Math.min(me.maxHp, me.hp + 5 / TPS);
  // Out of danger, everything can be used again.
  if (o.calm === 6 * TPS) Object.assign(me, { opened: false, uses: 0, mended: 0 });
}

/** How wrong the air is here, 0 to 1: the nearer and the stronger the curse, the darker. */
export function dread(o: Outing) {
  const me = o.s.taken?.at[0] ?? o.s.fighters[0];
  const WEIGHT: Record<CurseGrade, number> = { 4: 0, 3: 0.12, 2: 0.4, 1: 0.75, 0: 1 };
  return Math.max(0, ...o.curses.map((c) => WEIGHT[c.body.curse!.grade] * Math.max(0, 1 - far(me, c.body) / 26)));
}
export const nameOf = (id: CurseId) => CURSES[id].name;
