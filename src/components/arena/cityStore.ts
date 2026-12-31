// Keeps the pieces of the open city that are ready, and asks for those that will be needed next.
import * as THREE from "three";
import { CITY, PITCH } from "@/game/city";
import { CHUNKS, chunkAt, make, TEXELS, TILE, WINDOW, type Built, type Order, type Skin } from "./cityShapes";

export interface Piece { skin: Skin; room?: number; g: THREE.BufferGeometry }
/** How far the inside of a chunk and the light are worked out ahead. */
const AHEAD = 62;
const SIDE = WINDOW * TEXELS;

const shells = new Map<number, Piece[]>();
const insides = new Map<number, Piece[]>();
const asked = new Set<string>();
const tiles = new Map<string, { steady: Uint16Array; sick: Uint16Array }>();
let worker: Worker | null = null;
/** Set where there is no worker, and the picture has to do the work itself. */
let alone = false;
/** What the worker has been given; the rest waits, so that whatever is nearest by then can go first. */
const busy = new Set<string>();
let where = { x: CITY.start.x, z: CITY.start.z };
const pending = new Map<string, Order>();
let done: () => void = () => {};
/** Settles once the streets around the start are there. */
const built = new Promise<void>((yes) => (done = yes));
/** Goes up whenever something new is ready. */
let version = 0;

const texture = (data: Uint16Array<ArrayBuffer>) => {
  const t = new THREE.DataTexture(data, SIDE, SIDE, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
};
const steady = new Uint16Array(SIDE * SIDE * 4), sick = new Uint16Array(SIDE * SIDE * 4);
export const maps = { steady: texture(steady), sick: texture(sick) };
/** Which tile each square of the window shows now. */
const shown: (string | null)[] = Array.from({ length: WINDOW * WINDOW }, () => null);

const nameOf = (o: Order | Built) => (o.kind === "light" ? `light ${o.x} ${o.z}` : `${o.kind} ${o.at}`);
function ask(o: Order) {
  const name = nameOf(o);
  if (asked.has(name)) return;
  asked.add(name);
  pending.set(name, o);
}
function take(b: Built) {
  pending.delete(nameOf(b));
  busy.delete(nameOf(b));
  version++;
  if (b.kind === "light") { tiles.set(`${b.x} ${b.z}`, { steady: b.steady, sick: b.sick }); return; }
  const list = b.parts.map(({ skin, room, parts }): Piece => {
    const g = new THREE.BufferGeometry();
    for (const [k, { array, size }] of Object.entries(parts)) g.setAttribute(k, new THREE.BufferAttribute(array, size));
    g.computeBoundingSphere();
    return { skin, room, g };
  });
  (b.kind === "shell" ? shells : insides).set(b.at, list);
  if (near(CITY.start.x, CITY.start.z)) done();
}

/** Whether everything someone at this spot could see close by is there. */
const near = (x: number, z: number) => [x, x + 20, x - 20].every((a) => [z, z + 20, z - 20].every((b) => { const c = chunkAt(b) * CHUNKS + chunkAt(a); return insides.has(c) && shells.has(c); }));
/** Starts building, at the place where everyone starts. The promise settles when one can walk about there. */
export function prepare() {
  if (worker || typeof Worker === "undefined") return built;
  worker = new Worker(new URL("./city.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<Built>) => { take(data); hand(); };
  worker.onerror = () => {
    if (alone) return;
    alone = true;
    worker?.terminate();
    busy.clear();
    const some = () => { const o = next(); if (o) take(make(o)); setTimeout(some, o ? 0 : 100); };
    some();
  };
  need(CITY.start.x, CITY.start.z);
  return built;
}

const gapTo = (c: number, x: number, z: number) => {
  const [i, j] = [c % CHUNKS, Math.floor(c / CHUNKS)];
  const [x0, z0] = [(i - 4) * PITCH, (j - 4) * PITCH];
  return Math.hypot(Math.max(x0 - x, 0, x - x0 - PITCH), Math.max(z0 - z, 0, z - z0 - PITCH));
};
/** How soon an order is wanted: by distance, and what is close by before the skyline. */
const urgency = (o: Order) => (o.kind === "light" ? Math.max(0, Math.hypot((o.x + 0.5) * TILE - where.x, (o.z + 0.5) * TILE - where.z) - TILE * 0.7) : gapTo(o.at, where.x, where.z) + (o.kind === "shell" ? 0 : 1));
function next() {
  let best: Order | null = null, least = Infinity;
  for (const [name, o] of pending) { const u = urgency(o); if (u < least && !busy.has(name)) [best, least] = [o, u]; }
  return best;
}
function hand() {
  while (!alone && busy.size < 2) {
    const o = next();
    if (!o) return;
    busy.add(nameOf(o));
    worker!.postMessage(o);
  }
}
/** The first tile of the window around a spot. */
const first = (v: number) => Math.round(v / TILE) - WINDOW / 2;
/** Asks for everything around a spot that is not there yet, the nearest first, and lets go of what was left behind. */
export function need(x: number, z: number) {
  where = { x, z };
  const all = Array.from({ length: CHUNKS * CHUNKS }, (_, c) => ({ c, d: gapTo(c, x, z) })).sort((a, b) => a.d - b.d);
  for (let j = 0; j < WINDOW; j++) for (let i = 0; i < WINDOW; i++) {
    // From the middle outwards.
    const [a, b] = [i, j].map((v) => (v % 2 ? WINDOW / 2 + (v - 1) / 2 : WINDOW / 2 - 1 - v / 2));
    ask({ kind: "light", x: first(x) + a, z: first(z) + b });
  }
  for (const { c, d } of all) if (d < AHEAD) { ask({ kind: "shell", at: c }); ask({ kind: "detail", at: c }); }
  // The rest of the city can be seen from afar, so it comes too, in its own time.
  for (const { c } of all) ask({ kind: "shell", at: c });
  for (const [c, list] of insides) if (gapTo(c, x, z) > AHEAD + 40) {
    list.forEach((p) => p.g.dispose());
    insides.delete(c);
    asked.delete(`detail ${c}`);
    version++;
  }
  hand();
  const [cx, cz] = [first(x), first(z)];
  for (const name of tiles.keys()) {
    const [a, b] = name.split(" ").map(Number);
    if (a < cx - 3 || a > cx + WINDOW + 2 || b < cz - 3 || b > cz + WINDOW + 2) { tiles.delete(name); asked.delete(`light ${name}`); }
  }
  return paint(cx, cz);
}
const wrap = (v: number) => ((v % WINDOW) + WINDOW) % WINDOW;
/** Puts tiles that are ready into the window: all of them at first, then one at a time, sending only what changed. */
function paint(cx: number, cz: number) {
  const first = shown.every((x) => x === null);
  let fresh = false;
  for (let b = cz; b < cz + WINDOW; b++) for (let a = cx; a < cx + WINDOW; a++) {
    const [i, j] = [wrap(a), wrap(b)];
    const slot = j * WINDOW + i;
    const name = `${a} ${b}`;
    if (shown[slot] === name) continue;
    const t = tiles.get(name);
    // Until it comes, that part is dark rather than lit by somewhere else.
    if (!t && shown[slot] === null) continue;
    if (fresh && !first) continue;
    for (let row = 0; row < TEXELS; row++) {
      const to = ((j * TEXELS + row) * SIDE + i * TEXELS) * 4;
      for (const [into, from] of [[steady, t?.steady], [sick, t?.sick]] as const) {
        if (from) into.set(from.subarray(row * TEXELS * 4, (row + 1) * TEXELS * 4), to);
        else into.fill(0, to, to + TEXELS * 4);
      }
      for (const m of [maps.steady, maps.sick]) m.addUpdateRange(to, TEXELS * 4);
    }
    shown[slot] = t ? name : null;
    fresh = true;
  }
  if (fresh) maps.steady.needsUpdate = maps.sick.needsUpdate = true;
}

export const store = {
  shells, insides,
  get version() { return version; },
};
/** The light at a spot: colour and how closed in it is. */
export function lightAt(x: number, z: number): [number, number, number, number] {
  const texel = (v: number) => Math.floor(((((v / TILE) % WINDOW) + WINDOW) % WINDOW) * TEXELS) % SIDE;
  const k = (texel(z) * SIDE + texel(x)) * 4;
  const of = (d: Uint16Array, q: number) => THREE.DataUtils.fromHalfFloat(d[k + q]);
  return [0, 1, 2].map((q) => of(steady, q) + of(sick, q) * 0.6).concat(of(steady, 3)) as [number, number, number, number];
}
