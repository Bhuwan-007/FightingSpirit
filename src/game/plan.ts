// The drawing board of the open city: what it is made of, and the hands that put it down. The city itself is laid out in
// district.ts (the middle, by hand), landmarks.ts and blocks.ts (by rule); city.ts answers questions about it.
import type { CurseGrade } from "./curses";

/** How high the ground is: a hill with a shrine on it, and flat everywhere else. */
export const HILL = { x: 143, z: -143, top: 6, flat: 13, foot: 34 };
export function groundAt(x: number, z: number) {
  const [dx, dz] = [x - HILL.x, z - HILL.z];
  const d = dx * dx + dz * dz;
  if (d >= HILL.foot * HILL.foot) return 0;
  const t = Math.min(1, (HILL.foot - Math.sqrt(d)) / (HILL.foot - HILL.flat));
  return HILL.top * t * t * (3 - 2 * t);
}

/** Something solid: a wall or a piece of furniture. Poles and posts are drawn taller than they are, so that the camera does not mind them. */
export interface Wall { x0: number; x1: number; z0: number; z1: number; /** how high its top is */ h: number; kind: Solid; /** the ground it stands on, when that is not 0 */ y0?: number }
export type Solid =
  | "wall" | "inner" | "edge" | "shelf" | "counter" | "desk" | "bed" | "table" | "locker" | "machine" | "bench" | "vending" | "car" | "pole"
  | "bin" | "pillar" | "train" | "grave" | "post" | "tub" | "crate" | "sofa" | "thing"
  | "tree" | "fence" | "rock" | "water";
/** What stands in the streets, modelled in art/street.py. */
export type Model =
  | "sedan" | "taxi" | "kei" | "van" | "keitruck" | "truck" | "bus" | "sedanwreck" | "vanwreck" | "keiwreck"
  | "vending" | "pole" | "signal" | "rail" | "cone" | "barrier" | "bicycle" | "scooter" | "bin" | "bags" | "aircon" | "postbox" | "phone"
  | "stopsign" | "busstop" | "bench" | "crates" | "cardboard" | "plants" | "standsign" | "cafe" | "shutter" | "meters" | "manhole" | "drain" | "tyres" | "lantern";
/** Width, depth and height as it stands with its front to the south (+z). Without a height it stops nobody. */
export const SIZE: Record<Model, [w: number, d: number, h: number]> = {
  sedan: [1.8, 4.6, 1.45], taxi: [1.8, 4.6, 1.5], kei: [1.55, 3.45, 1.7], van: [1.8, 4.75, 2], keitruck: [1.55, 3.45, 1.75], truck: [2.05, 6.1, 2.95], bus: [2.4, 9.5, 3.1],
  sedanwreck: [1.95, 4.5, 1.35], vanwreck: [1.9, 4.6, 1.9], keiwreck: [1.75, 3.3, 1.55],
  vending: [1.16, 0.8, 1.85], pole: [0.3, 0.3, 2.4], signal: [0.24, 0.24, 2.4], rail: [2, 0.12, 0.85], cone: [0.36, 0.36, 0], barrier: [1.5, 0.5, 1.1], bicycle: [1.75, 0.5, 1], scooter: [1.75, 0.6, 1.2],
  bin: [1.3, 0.9, 1.1], bags: [1.3, 0.6, 0.6], aircon: [0.8, 0.3, 0], postbox: [0.48, 0.48, 1.33], phone: [0.95, 0.95, 2.25], stopsign: [0.8, 0.1, 0], busstop: [0.44, 0.44, 2.3], bench: [1.8, 0.5, 0.9],
  crates: [1, 0.45, 0.95], cardboard: [1.1, 0.5, 0.75], plants: [1.2, 0.5, 0], standsign: [0.52, 0.3, 1.3], cafe: [1.7, 0.66, 0.9], shutter: [2.7, 0.2, 0], meters: [0.5, 0.15, 0], manhole: [0.66, 0.66, 0],
  drain: [1, 0.4, 0], tyres: [1.1, 0.66, 0.65], lantern: [0.34, 0.4, 0],
};
export type Paint = [number, number, number];
export interface Thing { model: Model; x: number; y: number; z: number; /** which way the front looks: 0 is south, a quarter turn is east */ turn: number; paint: Paint; /** its lights are on */ lit: boolean; wall: Wall | null }
export const VEHICLES: Model[] = ["sedan", "taxi", "kei", "van", "keitruck", "truck", "bus", "sedanwreck", "vanwreck", "keiwreck"];
export const isWreck = (m: Model) => m.endsWith("wreck");
export interface Lamp { x: number; z: number; y: number; color: "warm" | "cold" | "sick" | "red" | "neon"; power: number; /** goes out and comes back */ sick: boolean; /** the light of something else, with no lamp of its own */ bare?: boolean }
export type Weights = Partial<Record<CurseGrade, number>>;
export interface Zone { name: string; x0: number; x1: number; z0: number; z1: number; indoors: boolean; /** 0 to 1: how dark and wrong it is */ haunt: number; lives: Weights }
export type Look = "shop" | "office" | "flats" | "school" | "hospital" | "station" | "bath";
export interface Building { name: string; look: Look; x0: number; x1: number; z0: number; z1: number; storeys: number; doors: Door[]; haunt: number; pool?: [number, number, number, number]; zone?: Zone }
export interface Door { side: "n" | "s" | "e" | "w"; at: number; wide: number }

/** The city reaches this far from the middle, both ways. */
export const HALF = 185;
/** Streets lie this far apart, both ways, with one through the very middle. */
export const PITCH = 48;
export const CEILING = 3.7;
/** Half the width of the avenue (north to south) and of the cross street. */
export const AVENUE = 5;
export const STREET = 4.5;

/** Ground that is not a street or a pavement. */
export interface Ground { x0: number; x1: number; z0: number; z1: number; kind: "earth" | "plaza" | "pond" | "lot" }
/** Things that are only seen. A slab is a box; a beam goes from one point to another; a roof is a low pyramid. Big ones show from far away. */
export type Decor = { tint: Paint; glow?: number; big?: boolean } & (
  | { shape: "slab"; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
  | { shape: "beam"; a: [number, number, number]; b: [number, number, number]; r: number }
  | { shape: "roof"; x: number; y: number; z: number; w: number; d: number; h: number });

/** Everything solid, also by where it is, so that a new thing can ask what is in its way. */
export const walls: Wall[] = [];
const TILE = 8;
const near = new Map<number, Wall[]>();
/** What has to stay free: both sides of every opening. */
const steps = new Map<number, { x0: number; x1: number; z0: number; z1: number }[]>();
function tiles<T extends { x0: number; x1: number; z0: number; z1: number }>(into: Map<number, T[]>, r: { x0: number; x1: number; z0: number; z1: number }, see: (list: T[] | undefined, key: number) => boolean | void) {
  for (let j = Math.floor(r.z0 / TILE); j <= Math.floor(r.z1 / TILE); j++) for (let i = Math.floor(r.x0 / TILE); i <= Math.floor(r.x1 / TILE); i++) {
    const key = (j + 500) * 1000 + i + 500;
    if (see(into.get(key), key)) return true;
  }
  return false;
}
const file = <T extends { x0: number; x1: number; z0: number; z1: number }>(into: Map<number, T[]>, r: T) => void tiles(into, r, (list, key) => void (list ? list.push(r) : into.set(key, [r])));
export function wall(w: Wall) {
  walls.push(w);
  file(near, w);
}
/** Whether a piece of ground is free of walls and doorways. */
export function free(x0: number, x1: number, z0: number, z1: number, room = 0) {
  const r = { x0: x0 - room, x1: x1 + room, z0: z0 - room, z1: z1 + room };
  const hit = (list?: { x0: number; x1: number; z0: number; z1: number }[]) => !!list?.some((w) => w.x0 < r.x1 && w.x1 > r.x0 && w.z0 < r.z1 && w.z1 > r.z0);
  return !tiles(near, r, hit) && !tiles(steps, r, hit);
}
export const keep = (x0: number, x1: number, z0: number, z1: number) => file(steps, { x0, x1, z0, z1 });

/** The same numbers in the same order, every time. */
export function dice(n: number) {
  const throw_ = () => (n = (n * 16807) % 2147483647) / 2147483647;
  // Seeds that lie close together would begin alike.
  n = (Math.abs(n) % 9973) * 214673 + 1;
  for (let i = 0; i < 5; i++) throw_();
  return throw_;
}

/** Openings in walls, for whoever draws what is above them. */
export const gates: { along: "x" | "z"; at: number; from: number; to: number; outer: boolean }[] = [];
export const lamps: Lamp[] = [];
export const buildings: Building[] = [];
export const zones: Zone[] = [];
export function box(kind: Solid, x: number, z: number, w: number, d: number, h: number) {
  const y0 = groundAt(x, z);
  wall({ kind, x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h: h + y0, ...(y0 && { y0 }) });
}
/** The same, unless something is in the way. */
export const tryBox = (kind: Solid, x: number, z: number, w: number, d: number, h: number, room = 0.05) => free(x - w / 2, x + w / 2, z - d / 2, z + d / 2, room) && (box(kind, x, z, w, d, h), true);
export const things: Thing[] = [];
export const grounds: Ground[] = [];
export const decor: Decor[] = [];
export const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
/** Stands something in the street. A small slant is only seen; what stops people stays square. */
export function stand(model: Model, x: number, z: number, turn = SOUTH, more: { y?: number; paint?: Paint; lit?: boolean; slant?: number } = {}) {
  const [w, d, h] = SIZE[model];
  const across = Math.abs(Math.sin(turn)) > 0.7;
  const kind: Solid = VEHICLES.includes(model) ? "car" : model === "pole" || model === "signal" ? "pole" : model === "vending" || model === "bin" ? model : "thing";
  if (h) box(kind, x, z, across ? d : w, across ? w : d, h);
  things.push({ model, x, y: (more.y ?? 0) + groundAt(x, z), z, turn: turn + (more.slant ?? 0), paint: more.paint ?? [0.46, 0.46, 0.45], lit: more.lit ?? false, wall: h ? walls[walls.length - 1] : null });
}
type More = Parameters<typeof stand>[4];
/** The same, unless something is in the way. */
export function tryStand(model: Model, x: number, z: number, turn = SOUTH, more: More = {}, room = 0.12) {
  const [w, d] = SIZE[model];
  const across = Math.abs(Math.sin(turn)) > 0.7;
  const [a, b] = across ? [d / 2, w / 2] : [w / 2, d / 2];
  if (!free(x - a, x + a, z - b, z + b, room)) return false;
  stand(model, x, z, turn, more);
  return true;
}
export const glow = (x: number, z: number, color: Lamp["color"], power: number, sick = false) => void lamps.push({ x, z, y: 1 + groundAt(x, z), color, power, sick, bare: true });
export const lamp = (x: number, z: number, color: Lamp["color"], power = 1, sick = false, y = 3.3) => void lamps.push({ x, z, y: y + groundAt(x, z), color, power, sick });

/** A straight wall with gaps in it. */
function run(kind: "wall" | "inner", along: "x" | "z", at: number, from: number, to: number, gaps: [number, number][]) {
  const t = kind === "wall" ? 0.17 : 0.1;
  let a = from;
  for (const [mid, wide] of gaps) {
    gates.push({ along, at, from: mid - wide / 2, to: mid + wide / 2, outer: kind === "wall" });
    const [a, b, d] = [mid - wide / 2 - 0.1, mid + wide / 2 + 0.1, kind === "wall" ? 2 : 1.25];
    if (along === "x") keep(a, b, at - d, at + d); else keep(at - d, at + d, a, b);
  }
  for (const [mid, wide] of [...gaps, [to + 50, 100] as [number, number]].sort((p, q) => p[0] - q[0])) {
    const b = Math.min(to, mid - wide / 2);
    if (b - a > 0.05) wall(along === "x" ? { kind, x0: a, x1: b, z0: at - t, z1: at + t, h: CEILING } : { kind, x0: at - t, x1: at + t, z0: a, z1: b, h: CEILING });
    a = mid + wide / 2;
  }
}
export type Inner = ["x" | "z", at: number, from: number, to: number, ...gaps: number[]];
export function build(b: Building, inner: Inner[], lives: Weights) {
  buildings.push(b);
  const gaps = (side: Door["side"]) => b.doors.filter((d) => d.side === side).map((d): [number, number] => [d.at, d.wide]);
  run("wall", "x", b.z0, b.x0 - 0.17, b.x1 + 0.17, gaps("n"));
  run("wall", "x", b.z1, b.x0 - 0.17, b.x1 + 0.17, gaps("s"));
  run("wall", "z", b.x0, b.z0, b.z1, gaps("w"));
  run("wall", "z", b.x1, b.z0, b.z1, gaps("e"));
  for (const [along, at, from, to, ...open] of inner) run("inner", along, at, from, to, open.map((g) => [g, 2.4]));
  b.zone = { name: b.name, x0: b.x0 + 0.6, x1: b.x1 - 0.6, z0: b.z0 + 0.6, z1: b.z1 - 0.6, indoors: true, haunt: b.haunt, lives };
  zones.push(b.zone);
}
export const grid = (xs: number[], zs: number[], put: (x: number, z: number, i: number) => void) => zs.forEach((z, j) => xs.forEach((x, i) => put(x, z, i + j * xs.length)));
