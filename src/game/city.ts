// The open city: 370 metres of streets, buildings that can be entered, and what haunts them. The rules and the picture both
// read this, so a wall that can be seen is always a wall that stops you. Everything is on one floor; the storeys above are only
// drawn. It is laid out in district.ts, landmarks.ts and blocks.ts; this file answers questions about it.
import { layBlocks } from "./blocks";
import { layDistrict } from "./district";
import { layLandmarks } from "./landmarks";
import { box, buildings, decor, gates, grounds, HALF, lamps, things, walls, zones, type Wall } from "./plan";

export * from "./plan";

layDistrict();
layLandmarks();
layBlocks();
// The veil comes down here.
for (const s of [-1, 1]) { box("edge", s * (HALF + 0.5), 0, 1, HALF * 2 + 2, 30); box("edge", 0, s * (HALF + 0.5), HALF * 2 + 2, 1, 30); }

/** Which walls are close to a spot, so that nobody has to look at all of them. */
const BLOCK = 4;
const M = Math.ceil((HALF * 2 + 8) / BLOCK);
const blocks: Wall[][] = Array.from({ length: M * M }, () => []);
const block = (v: number) => Math.max(0, Math.min(M - 1, Math.floor((v + HALF + 4) / BLOCK)));
for (const w of walls) for (let j = block(w.z0 - 1.2); j <= block(w.z1 + 1.2); j++) for (let i = block(w.x0 - 1.2); i <= block(w.x1 + 1.2); i++) blocks[j * M + i].push(w);
/** Every wall within about a metre of a spot. */
export const wallsNear = (x: number, z: number) => blocks[block(z) * M + block(x)];

export const CITY = { walls, things, gates, lamps, buildings, zones, grounds, decor, start: { x: 0, z: 3 } };

/** The most particular place that holds a spot. */
export const placeAt = (x: number, z: number) => {
  const b = buildings.find((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
  return b ? b.zone! : zones.find((o) => !o.indoors && x > o.x0 - 2.5 && x < o.x1 + 2.5 && z > o.z0 - 2.5 && z < o.z1 + 2.5) ?? null;
};

/** Whether anything taller than `over` stands between two points. */
export function blocked(x0: number, z0: number, x1: number, z1: number, over = 1.3) {
  return along(x0, z0, x1, z1, over) < 1;
}
/** How tall something is for whoever looks or walks past it. Water stops feet, not eyes. */
const tall = (w: Wall) => (w.kind === "water" ? 0.6 : w.h - (w.y0 ?? 0));
const passed = new Int32Array(walls.length);
const number = new Map(walls.map((w, i) => [w, i]));
const order = blocks.map((list) => Int32Array.from(list, (w) => number.get(w)!));
let round = 0;
/** How far along a straight line the first wall is, as a share of the line; 1 if there is none. */
export function along(x0: number, z0: number, x1: number, z1: number, over = 1.3, room = 0) {
  const [dx, dz] = [x1 - x0, z1 - z0];
  let first = 1;
  round++;
  // Column by column of blocks, only those the line goes through. Blocks know of walls up to 1.2 metres beyond them.
  const [i0, i1] = [block(Math.min(x0, x1)), block(Math.max(x0, x1))];
  for (let i = i0; i <= i1; i++) {
    let [t0, t1] = [0, 1];
    if (i1 > i0) {
      const [p, q] = [i === i0 ? -Infinity : i * BLOCK - HALF - 4, i === i1 ? Infinity : (i + 1) * BLOCK - HALF - 4];
      const [a, b] = [(p - x0) / dx, (q - x0) / dx];
      t0 = Math.max(0, Math.min(a, b));
      t1 = Math.min(1, Math.max(a, b));
    }
    const [za, zb] = [z0 + dz * t0, z0 + dz * t1];
    for (let j = block(Math.min(za, zb)); j <= block(Math.max(za, zb)); j++) for (const n of order[j * M + i]) {
      if (passed[n] === round) continue;
      passed[n] = round;
      const w = walls[n];
      if (tall(w) < over) continue;
      let [a, b] = [0, first];
      if (Math.abs(dx) < 1e-9) { if (x0 < w.x0 - room || x0 > w.x1 + room) continue; }
      else {
        const [t, u] = [(w.x0 - room - x0) / dx, (w.x1 + room - x0) / dx];
        a = Math.max(a, Math.min(t, u));
        b = Math.min(b, Math.max(t, u));
      }
      if (Math.abs(dz) < 1e-9) { if (z0 < w.z0 - room || z0 > w.z1 + room) continue; }
      else {
        const [t, u] = [(w.z0 - room - z0) / dz, (w.z1 + room - z0) / dz];
        a = Math.max(a, Math.min(t, u));
        b = Math.min(b, Math.max(t, u));
      }
      if (a <= b) first = a;
    }
  }
  return first;
}

// ---- Finding the way: a grid of open squares, and how many steps each is from a goal.
const CELL = 0.8;
const N = Math.round((HALF * 2) / CELL);
const open = new Uint8Array(N * N);
const mid = (i: number) => -HALF + (i + 0.5) * CELL;
const cell = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
open.fill(1);
for (const w of walls) for (let j = cell(w.z0 - 0.5); j <= cell(w.z1 + 0.5); j++) for (let i = cell(w.x0 - 0.5); i <= cell(w.x1 + 0.5); i++) {
  const [x, z] = [mid(i), mid(j)];
  if (Math.hypot(x - Math.max(w.x0, Math.min(w.x1, x)), z - Math.max(w.z0, Math.min(w.z1, z))) < 0.5) open[j * N + i] = 0;
}
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** The nearest open square to a place, for whoever stands pressed against a wall. */
function openNear(x: number, z: number) {
  const [i, j] = [cell(x), cell(z)];
  for (let r = 0; r < 5; r++) {
    let best = -1, near = Infinity;
    for (let b = Math.max(0, j - r); b <= Math.min(N - 1, j + r); b++) for (let a = Math.max(0, i - r); a <= Math.min(N - 1, i + r); a++) {
      const d = Math.hypot(mid(a) - x, mid(b) - z);
      if (open[b * N + a] && d < near) [best, near] = [b * N + a, d];
    }
    if (best >= 0) return best;
  }
  return -1;
}
export const isOpen = (x: number, z: number) => Math.abs(x) < HALF && Math.abs(z) < HALF && open[cell(z) * N + cell(x)] === 1;

const queue = new Int32Array(N * N);
/** Steps from every square to one place; -1 where nothing leads there, or where it is further than anyone asked. */
export class Trail {
  readonly steps = new Int16Array(N * N);
  constructor(x: number, z: number, readonly reach = Infinity) { this.aim(x, z); }
  aim(x: number, z: number) {
    this.steps.fill(-1);
    const from = openNear(x, z);
    if (from < 0) return;
    let [head, tail] = [0, 0];
    this.steps[from] = 0;
    queue[tail++] = from;
    while (head < tail) {
      const c = queue[head++];
      if (this.steps[c] >= this.reach) break;
      const [i, j] = [c % N, Math.floor(c / N)];
      for (let k = 0; k < 4; k++) {
        const [a, b] = [i + AROUND[k][0], j + AROUND[k][1]];
        const n = b * N + a;
        if (a < 0 || b < 0 || a >= N || b >= N || !open[n] || this.steps[n] >= 0) continue;
        this.steps[n] = this.steps[c] + 1;
        queue[tail++] = n;
      }
    }
  }
  /** How many squares away the goal is from here; -1 if it cannot be reached. */
  stepsAt(x: number, z: number) {
    const at = openNear(x, z);
    return at < 0 ? -1 : this.steps[at];
  }
  /** Which way to walk from here, or null when there is no way. */
  from(x: number, z: number): { x: number; z: number } | null {
    let at = openNear(x, z);
    if (at < 0 || this.steps[at] < 0) return null;
    // Looks a few squares ahead and heads for the last one in a clear line, so the path has no needless corners.
    let [tx, tz] = [mid(at % N), mid(Math.floor(at / N))];
    for (let n = 0; n < 7 && this.steps[at] > 0; n++) {
      const [i, j] = [at % N, Math.floor(at / N)];
      let next = -1;
      for (const [a, b] of AROUND) {
        const m = (j + b) * N + i + a;
        if (i + a < 0 || j + b < 0 || i + a >= N || j + b >= N || !open[m] || (a && b && (!open[j * N + i + a] || !open[(j + b) * N + i]))) continue;
        if (this.steps[m] < this.steps[next < 0 ? at : next]) next = m;
      }
      if (next < 0) break;
      const [nx, nz] = [mid(next % N), mid(Math.floor(next / N))];
      if (n > 0 && along(x, z, nx, nz, 0, 0.42) < 1) break;
      [at, tx, tz] = [next, nx, nz];
    }
    const d = Math.hypot(tx - x, tz - z);
    return d < 0.01 ? { x: 0, z: 0 } : { x: (tx - x) / d, z: (tz - z) / d };
  }
}

// Whatever cannot be walked to from the start is not open: no curse should wait in a sealed corner.
const everywhere = new Trail(CITY.start.x, CITY.start.z);
for (let i = 0; i < open.length; i++) if (everywhere.steps[i] < 0) open[i] = 0;
/** How far the whole city is from the start, in steps. */
export const walk = everywhere;
