// The shapes and the light of the open city, worked out piece by piece away from the picture (see city.worker.ts). The city
// is cut into chunks of one block each. A chunk has a shell, seen from far away, and an inside: rooms, furniture, small things.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CEILING, CITY, groundAt, HALF, PITCH, type Building, type Lamp, type Look, type Wall } from "@/game/city";

export const LOOKS: Look[] = ["shop", "office", "flats", "school", "hospital", "station", "bath"];
export const STOREY = 3.2;
const DOOR = 2.7;
const rng = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
export const COLOURS: Record<Lamp["color"], [number, number, number]> = { warm: [1.25, 0.66, 0.27], cold: [0.72, 0.95, 1.1], sick: [0.62, 1.0, 0.6], red: [1.35, 0.16, 0.12], neon: [1.15, 0.25, 1.1] };
export const ownOf = (n: number) => ((n * 0.37) % 1) + 0.001;

// ---- Shapes.
type Tint = [number, number, number];
export function dress(g: THREE.BufferGeometry, look: number, tint: Tint = [0, 0, 0]) {
  const o = g.index ? g.toNonIndexed() : g;
  o.deleteAttribute("uv");
  const n = o.attributes.position.count;
  o.setAttribute("aLook", new THREE.BufferAttribute(new Float32Array(n).fill(look), 1));
  o.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => tint[i % 3]), 3));
  return o;
}
const cube = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const flat = (x0: number, x1: number, z0: number, z1: number, y: number, up = true) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(up ? -Math.PI / 2 : Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
export const join = (g: THREE.BufferGeometry[]) => (g.length ? mergeGeometries(g) : null);

/** A piece of furniture, from boxes and drums. Parts that shine have a look above 0. */
function piece(w: Wall, i: number): THREE.BufferGeometry[] {
  const [x, z, W, D] = [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2, w.x1 - w.x0, w.z1 - w.z0];
  const out: THREE.BufferGeometry[] = [];
  const r = rng(i * 131 + 7);
  /** centre and size as shares of the footprint, height in metres */
  const put = (t: Tint, u: number, v: number, wide: number, deep: number, y0: number, y1: number, glow = 0) => void out.push(dress(cube(x + (u - wide / 2) * W, x + (u + wide / 2) * W, y0, y1, z + (v - deep / 2) * D, z + (v + deep / 2) * D), glow, t));
  const drum = (t: Tint, px: number, pz: number, a: number, b: number, y0: number, y1: number, glow = 0) => void out.push(dress(new THREE.CylinderGeometry(a, b, y1 - y0, 10).translate(px, (y0 + y1) / 2, pz), glow, t));
  const legs = (t: Tint, h: number, k = 0.88) => { for (const a of [-1, 1]) for (const b of [-1, 1]) put(t, (a * k) / 2, (b * k) / 2, 0.05 / W, 0.05 / D, 0, h); };
  const long = W > D;
  if (w.kind === "shelf") {
    const goods: Tint[] = [[0.55, 0.16, 0.14], [0.62, 0.5, 0.18], [0.2, 0.36, 0.5], [0.5, 0.52, 0.5], [0.28, 0.45, 0.25]];
    put([0.18, 0.18, 0.21], 0, 0, long ? 1 : 0.14, long ? 0.14 : 1, 0, w.h);
    for (let y = 0.12; y < w.h - 0.2; y += 0.42) {
      put([0.36, 0.36, 0.4], 0, 0, 1, 1, y, y + 0.04);
      const n = Math.floor((long ? W : D) / 0.3);
      for (let k = 0; k < n; k++) for (const s of [-1, 1]) if (r() > 0.25) { const a = (k + 0.5) / n - 0.5; const t = goods[Math.floor(r() * 5)]; const h = 0.14 + r() * 0.17; if (long) put(t, a, s * 0.3, 0.7 / n, 0.26, y + 0.04, y + 0.04 + h); else put(t, s * 0.3, a, 0.26, 0.7 / n, y + 0.04, y + 0.04 + h); }
    }
  } else if (w.kind === "counter") {
    put([0.24, 0.15, 0.11], 0, 0, 0.94, 0.86, 0, w.h - 0.07);
    put([0.42, 0.33, 0.26], 0, 0, 1, 1, w.h - 0.07, w.h);
    put([0.12, 0.12, 0.15], long ? 0.3 : 0, long ? 0 : 0.3, 0.4 / W, 0.35 / D, w.h, w.h + 0.3);
    if (r() < 0.6) for (let k = 0; k < 4; k++) drum([0.5, 0.42, 0.3], x + (r() - 0.5) * W * 0.6, z + (r() - 0.5) * D * 0.5, 0.05, 0.05, w.h, w.h + 0.22);
  } else if (w.kind === "desk") {
    put([0.45, 0.35, 0.24], 0, 0, 1, 1, w.h - 0.05, w.h);
    legs([0.2, 0.2, 0.23], w.h - 0.05);
    if (W > 1.2) { put([0.07, 0.07, 0.09], 0, -0.2, 0.36, 0.06, w.h + 0.08, w.h + 0.45); put(r() < 0.45 ? [0.35, 0.65, 0.8] : [0.02, 0.02, 0.04], 0, -0.155, 0.32, 0.02, w.h + 0.11, w.h + 0.42, r() < 0.45 ? 0.9 : 0); put([0.16, 0.17, 0.22], 0, 0.95, 0.32, 0.5, 0.42, 0.5); put([0.16, 0.17, 0.22], 0, 1.2, 0.32, 0.08, 0.5, 1.0); }
    else { put([0.4, 0.29, 0.19], 0, 0.95, 0.45, 0.6, 0.4, 0.44); put([0.4, 0.29, 0.19], 0, 1.25, 0.45, 0.06, 0.44, 0.82); }
  } else if (w.kind === "bed") {
    put([0.36, 0.38, 0.4], 0, 0, 1, 1, 0.3, 0.38); legs([0.3, 0.32, 0.34], 0.3, 0.92);
    put([0.56, 0.57, 0.54], 0, 0, 0.92, 0.96, 0.38, 0.56); put([0.62, 0.62, 0.6], long ? -0.38 : 0, long ? 0 : -0.38, long ? 0.18 : 0.7, long ? 0.7 : 0.18, 0.56, 0.68);
    put(i % 3 ? [0.32, 0.42, 0.42] : [0.3, 0.09, 0.09], long ? 0.12 : 0, long ? 0 : 0.12, long ? 0.6 : 0.98, long ? 0.98 : 0.6, 0.54, 0.62);
    put([0.34, 0.36, 0.38], long ? -0.49 : 0, long ? 0 : -0.49, long ? 0.02 : 1, long ? 1 : 0.02, 0.3, 1.0);
  } else if (w.kind === "table") { put([0.34, 0.21, 0.14], 0, 0, 1, 1, w.h - 0.06, w.h); legs([0.25, 0.15, 0.1], w.h - 0.06); drum([0.55, 0.55, 0.52], x, z, 0.09, 0.07, w.h, w.h + 0.1); }
  else if (w.kind === "locker") { const n = Math.max(1, Math.round((long ? W : D) / 0.45)); put([0.27, 0.33, 0.36], 0, 0, 1, 1, 0, w.h); for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const a = (k + 0.5) / n - 0.5; if (long) put([0.34, 0.41, 0.44], a, s * 0.5, 0.86 / n, 0.05, 0.08, w.h - 0.08); else put([0.34, 0.41, 0.44], s * 0.5, a, 0.05, 0.86 / n, 0.08, w.h - 0.08); } }
  else if (w.kind === "machine") { const t: Tint = i % 2 ? [0.85, 0.2, 0.75] : [0.2, 0.75, 0.95]; put([0.11, 0.09, 0.17], 0, 0, 1, 1, 0, 0.95); put([0.11, 0.09, 0.17], 0, -0.25, 1, 0.5, 0.95, w.h); put(t, 0, 0.02, 0.76, 0.05, 1.05, 1.5, 1.0); put(t, 0, 0.02, 0.9, 0.06, w.h - 0.2, w.h - 0.05, 1.3); drum([0.5, 0.08, 0.1], x - 0.2, z + 0.25, 0.03, 0.03, 0.95, 1.1); }
  else if (w.kind === "bench" || w.kind === "sofa") { const t: Tint = w.kind === "sofa" ? [0.25, 0.13, 0.13] : [0.33, 0.24, 0.17]; put(t, 0, 0, 1, 1, w.kind === "sofa" ? 0 : 0.36, 0.46); if (w.kind === "bench") legs([0.16, 0.16, 0.18], 0.36); put(t, long ? 0 : -0.44, long ? -0.44 : 0, long ? 1 : 0.12, long ? 0.12 : 1, 0.46, 0.86); }
  else if (w.kind === "pillar") { put([0.42, 0.44, 0.43], 0, 0, 1, 1, 0, w.h); put([0.42, 0.3, 0.1], 0, 0, 1.04, 1.04, 0.5, 0.75); }
  else if (w.kind === "train") {
    put([0.38, 0.40, 0.41], 0, 0, 1, 1, 0.45, w.h); put([0.08, 0.08, 0.1], 0, 0, 0.98, 0.8, 0, 0.45); put([0.2, 0.36, 0.24], 0, 0, 1.002, 1.02, 0.95, 1.2);
    for (let k = 0; k < 12; k++) put(k === 7 ? [0.5, 0.65, 0.5] : [0.03, 0.04, 0.05], (k + 0.5) / 12 - 0.5, 0, 0.055, 1.02, 1.5, 2.4, k === 7 ? 0.7 : 0);
  } else if (w.kind === "grave") { const t: Tint = [0.34, 0.345, 0.38]; put(t, 0, 0, 1.25, 1.35, 0, 0.18); put(t, 0, 0, 0.9, 0.95, 0.18, 0.42); out.push(dress(cube(-W * 0.3, W * 0.3, 0.42, w.h, -D * 0.3, D * 0.3).rotateZ((r() - 0.5) * 0.12).rotateY((r() - 0.5) * 0.3).translate(x, 0, z), 0, t)); }
  else if (w.kind === "post") { drum([0.44, 0.06, 0.06], x, z, 0.2, 0.25, 0, 4.4); }
  else if (w.kind === "tub") put([0.4, 0.42, 0.42], 0, 0, 1, 1, 0, w.h);
  else if (w.kind === "crate") { put([0.31, 0.2, 0.13], 0, 0, 1, 1, 0, w.h); for (const y of [0.1, w.h - 0.22]) put([0.42, 0.29, 0.19], 0, 0, 1.03, 1.03, y, y + 0.12); }
  else if (w.kind === "tree") {
    // A trunk that leans a little, and a crown of soft lumps, darker below.
    const [tall, lean] = [4.6 + r() * 2.6, (r() - 0.5) * 0.5];
    out.push(dress(new THREE.CylinderGeometry(0.1, 0.2, tall * 0.7, 7).translate(x + lean * 0.3, tall * 0.35, z), 0, [0.13, 0.085, 0.07]));
    const leaf: Tint = r() < 0.16 ? [0.30, 0.10, 0.06] : [0.06 + r() * 0.03, 0.12 + r() * 0.05, 0.075];
    for (let k = 0; k < 6; k++) {
      const [a, up] = [k * 2.4 + r(), k / 5];
      const [wide, size] = [(1 - up) * 1.15, 1.25 - up * 0.45 + r() * 0.25];
      const g = new THREE.IcosahedronGeometry(size, 1);
      const p = g.attributes.position;
      for (let q = 0; q < p.count; q++) { const s = 1 + 0.18 * Math.sin(p.getX(q) * 5.1 + k) * Math.cos(p.getZ(q) * 4.3 + p.getY(q) * 3.7); p.setXYZ(q, p.getX(q) * s, p.getY(q) * s * 0.78, p.getZ(q) * s); }
      const shade = 0.55 + up * 0.75;
      out.push(dress(g.translate(x + lean + Math.sin(a) * wide, tall * 0.62 + up * tall * 0.42, z + Math.cos(a) * wide), 0, [leaf[0] * shade, leaf[1] * shade, leaf[2] * shade]));
    }
  } else if (w.kind === "rock") {
    const g = new THREE.DodecahedronGeometry(0.62, 0);
    out.push(dress(g.rotateY(r() * 6).rotateX(r()).scale(W, w.h * 1.15, D).translate(x, w.h * 0.42, z), 0, [0.22, 0.225, 0.24]));
  }
  return out;
}


// ---- Chunks.
export const CHUNKS = 8;
export const chunkAt = (v: number) => Math.max(0, Math.min(CHUNKS - 1, Math.floor(v / PITCH + CHUNKS / 2)));
export type Skin = "road" | "floor" | "room" | "front" | "ceiling" | "thing" | "mass" | "bulb" | "roof" | "water";
/** One shape and what it is painted with. `room` says in which building it is, for those only seen through its doors. */
export interface Part { skin: Skin; room?: number; g: THREE.BufferGeometry }

type Box = { x0: number; x1: number; z0: number; z1: number };
const middle = (w: Box): [number, number] => [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2];
const key = (x: number, z: number) => chunkAt(z) * CHUNKS + chunkAt(x);
/** What belongs to which building and which chunk, sorted once. */
let sorted: ReturnType<typeof sort> | null = null;
function sort() {
  const lists = <T,>(n: number) => Array.from({ length: n }, () => [] as T[]);
  const [walls, gates] = [lists<number>(CITY.buildings.length), lists<number>(CITY.buildings.length)];
  const [loose, homes, lamps, decor, things] = [lists<number>(64), lists<number>(64), lists<number>(64), lists<number>(64), new Set(CITY.things.map((t) => t.wall))];
  const nearby = lists<number>(64);
  CITY.buildings.forEach((b, i) => {
    homes[key(...middle(b))].push(i);
    for (let j = chunkAt(b.z0 - 1); j <= chunkAt(b.z1 + 1); j++) for (let k = chunkAt(b.x0 - 1); k <= chunkAt(b.x1 + 1); k++) nearby[j * CHUNKS + k].push(i);
  });
  const home = (w: Box) => { const [x, z] = middle(w); return nearby[key(x, z)].find((i) => { const b = CITY.buildings[i]; return x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3; }); };
  CITY.walls.forEach((w, i) => {
    // What was modelled is drawn by Street.
    if (things.has(w) || w.kind === "edge" || w.kind === "water") return;
    const b = home(w);
    if (b === undefined) loose[key(...middle(w))].push(i); else walls[b].push(i);
  });
  const rect = (g: (typeof CITY.gates)[number]) => { const t = g.outer ? 0.17 : 0.1; return g.along === "x" ? { x0: g.from, x1: g.to, z0: g.at - t, z1: g.at + t } : { x0: g.at - t, x1: g.at + t, z0: g.from, z1: g.to }; };
  CITY.gates.forEach((g, i) => { const b = home(rect(g)); if (b !== undefined) gates[b].push(i); });
  CITY.lamps.forEach((l, i) => lamps[key(l.x, l.z)].push(i));
  CITY.decor.forEach((d, i) => decor[d.shape === "slab" ? key(...middle(d)) : d.shape === "beam" ? key((d.a[0] + d.b[0]) / 2, (d.a[2] + d.b[2]) / 2) : key(d.x, d.z)].push(i));
  const poles = CITY.walls.filter((w) => w.kind === "pole").map(middle);
  return { walls, gates, loose, homes, lamps, decor, rect, poles };
}
const known = () => (sorted ??= sort());

function ornament(d: (typeof CITY.decor)[number]) {
  if (d.shape === "slab") return dress(cube(d.x0, d.x1, d.y0, d.y1, d.z0, d.z1), d.glow ?? 0, d.tint);
  if (d.shape === "roof") return dress(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).scale(d.w, d.h, d.d).translate(d.x, d.y + d.h / 2, d.z), d.glow ?? 0, d.tint);
  const [a, b] = [new THREE.Vector3(...d.a), new THREE.Vector3(...d.b)];
  const way = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(d.r, d.r, way.length(), d.r > 1 ? 32 : 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  return dress(g.translate(...a.add(b).multiplyScalar(0.5).toArray()), d.glow ?? 0, d.tint);
}

/** The two faces of an outside wall: one for the street, one for the room. */
function faces(b: Building, w: Box, y0: number, y1: number, along: "x" | "z") {
  const [mx, mz] = middle(w);
  const low = along === "x" ? mz < (b.z0 + b.z1) / 2 : mx < (b.x0 + b.x1) / 2;
  const out: [number, number, number, number] = along === "x" ? [w.x0, w.x1, low ? w.z0 : mz, low ? mz : w.z1] : [low ? w.x0 : mx, low ? mx : w.x1, w.z0, w.z1];
  const back: [number, number, number, number] = along === "x" ? [w.x0, w.x1, low ? mz : w.z0, low ? w.z1 : mz] : [low ? mx : w.x0, low ? w.x1 : mx, w.z0, w.z1];
  return { out: cube(out[0], out[1], y0, y1, out[2], out[3]), back: cube(back[0], back[1], y0, y1, back[2], back[3]) };
}
/** No two houses are painted alike. */
const coat = (i: number): Tint => { const r = rng(i * 577 + 3); const k = 0.78 + r() * 0.42; return i < 9 ? [1, 1, 1] : [k * (0.9 + r() * 0.24), k * (0.92 + r() * 0.12), k * (0.88 + r() * 0.26)]; };

const tallest = (w: Wall) => w.kind === "tree" || w.kind === "post";
/** A piece, standing on whatever ground there is. */
function raised(n: number) {
  const w = CITY.walls[n];
  const up = w.y0 ?? 0;
  return piece(up ? { ...w, h: w.h - up } : w, n).map((g) => (up ? g.translate(0, up, 0) : g));
}
/** What can be seen of a chunk from far away. */
export function shell(c: number): Part[] {
  const s = known();
  const [front, roof, mass, road]: THREE.BufferGeometry[][] = [[], [], [], []];
  for (const i of s.homes[c]) {
    const b = CITY.buildings[i];
    const [look, tint] = [LOOKS.indexOf(b.look), coat(i)];
    for (const n of s.walls[i]) { const w = CITY.walls[n]; if (w.kind === "wall") front.push(dress(faces(b, w, 0, CEILING, w.x1 - w.x0 > w.z1 - w.z0 ? "x" : "z").out, look, tint)); }
    for (const n of s.gates[i]) { const g = CITY.gates[n]; if (g.outer) front.push(dress(faces(b, s.rect(g), DOOR, CEILING, g.along).out, look, tint)); }
    const top = CEILING + (b.storeys - 1) * STOREY;
    if (b.storeys > 1) for (const [x0, x1, z0, z1] of [[b.x0 - 0.17, b.x1 + 0.17, b.z0 - 0.17, b.z0], [b.x0 - 0.17, b.x1 + 0.17, b.z1, b.z1 + 0.17], [b.x0 - 0.17, b.x0, b.z0, b.z1], [b.x1, b.x1 + 0.17, b.z0, b.z1]]) front.push(dress(cube(x0, x1, CEILING, top, z0, z1), look, tint));
    roof.push(dress(cube(b.x0 - 0.45, b.x1 + 0.45, top, top + 0.35, b.z0 - 0.45, b.z1 + 0.45), 0));
    // Tanks, sheds and aerials.
    const r = rng(i * 91 + 5);
    if (i >= 9) for (let k = 0; k < 1 + r() * 3; k++) {
      const [w, d, h] = [1 + r() * 2.2, 1 + r() * 2, 0.8 + r() * 1.8];
      const [x, z] = [b.x0 + 1.5 + r() * Math.max(0.1, b.x1 - b.x0 - 4.5), b.z0 + 1.5 + r() * Math.max(0.1, b.z1 - b.z0 - 4.5)];
      if (r() < 0.3) roof.push(dress(new THREE.CylinderGeometry(0.9, 0.9, 1.7, 10).translate(x + 1, top + 1.7, z + 1), 0)); else roof.push(dress(cube(x, x + w, top + 0.3, top + 0.3 + h, z, z + d), 0));
      if (r() < 0.4) roof.push(dress(cube(x, x + 0.06, top, top + 3.6, z, z + 0.06), 0), dress(cube(x - 0.6, x + 0.66, top + 3.1, top + 3.14, z, z + 0.05), 0));
    }
  }
  for (const n of s.decor[c]) if (CITY.decor[n].big) mass.push(ornament(CITY.decor[n]));
  // Trees and gate posts are part of how a place looks from the next street.
  for (const n of s.loose[c]) if (tallest(CITY.walls[n])) mass.push(...raised(n));
  // The ground, and what lies on it. The river has none.
  const [i, j] = [c % CHUNKS, Math.floor(c / CHUNKS)];
  const [x0, x1, z0, z1] = [i ? (i - 4) * PITCH : -HALF - 30, i < 7 ? (i - 3) * PITCH : HALF + 30, j ? (j - 4) * PITCH : -HALF - 30, j < 7 ? (j - 3) * PITCH : HALF + 30];
  const parts: Part[] = [];
  const river = CITY.walls.filter((w) => w.kind === "water" && w.z0 === 112);
  if (j === 6) {
    road.push(dress(flat(x0, x1, z0, 112, 0), 0), dress(flat(x0, x1, 128, z1, 0), 0));
    for (const w of river) {
      const [a, b] = [Math.max(x0, w.x0), Math.min(x1, w.x1)];
      if (a >= b) continue;
      mass.push(dress(cube(a, b, -3, 0.12, 111.75, 112.05), 0, [0.25, 0.25, 0.28]), dress(cube(a, b, -3, 0.12, 127.95, 128.25), 0, [0.25, 0.25, 0.28]));
      parts.push({ skin: "water", g: dress(flat(a, b, 112, 128, -1.9), 0) });
      // A railing along both sides, and the flanks of the bridges.
      for (const z of [111.9, 128.1]) { for (const y of [0.55, 1.02]) mass.push(dress(cube(a, b, y, y + 0.05, z - 0.025, z + 0.025), 0, [0.34, 0.36, 0.38])); for (let x = Math.ceil(a / 1.6) * 1.6; x < b; x += 1.6) mass.push(dress(cube(x - 0.03, x + 0.03, 0.1, 1.05, z - 0.03, z + 0.03), 0, [0.34, 0.36, 0.38])); }
      for (const x of [w.x0, w.x1]) if (x > x0 && x < x1) mass.push(dress(cube(x - 0.15, x + 0.15, -0.9, 0.95, 112, 128), 0, [0.27, 0.27, 0.3]));
    }
    // Bridges: whatever lies between two stretches of water.
    river.slice(1).forEach((w, k) => { const [a, b] = [Math.max(x0, river[k].x1), Math.min(x1, w.x0)]; if (a < b) road.push(dress(flat(a, b, 112, 128, 0), 0)); });
  } else road.push(dress(flat(x0, x1, z0, z1, 0), 0));
  for (const g of CITY.grounds) {
    if (key(...middle(g)) !== c) continue;
    if (g.kind === "pond") parts.push({ skin: "water", g: dress(flat(g.x0, g.x1, g.z0, g.z1, 0.03), 0) });
    else road.push(dress(flat(g.x0, g.x1, g.z0, g.z1, 0.01), { earth: 1, plaza: 2, lot: 3 }[g.kind]));
  }
  // The hill.
  if (x1 > 101.5 && z0 < -101.5) {
    const [a, b, d, e] = [Math.max(x0, 101.5), Math.min(x1, HALF + 30), Math.max(z0, -HALF - 30), Math.min(z1, -101.5)];
    const [nx, nz] = [Math.round((b - a) / 1.2), Math.round((e - d) / 1.2)];
    const g = new THREE.PlaneGeometry(b - a, e - d, nx, nz).rotateX(-Math.PI / 2).translate((a + b) / 2, 0.012, (d + e) / 2);
    const p = g.attributes.position;
    for (let q = 0; q < p.count; q++) p.setY(q, p.getY(q) + groundAt(p.getX(q), p.getZ(q)));
    g.computeVertexNormals();
    road.push(dress(g, 4));
  }
  const add = (skin: Skin, list: THREE.BufferGeometry[]) => { const g = join(list); if (g) parts.push({ skin, g }); };
  add("front", front);
  add("roof", roof);
  add("mass", mass);
  add("road", road);
  return parts;
}

/** What can only be seen from close by. */
export function detail(c: number): Part[] {
  const s = known();
  const parts: Part[] = [];
  const add = (skin: Skin, list: THREE.BufferGeometry[], room?: number) => { const g = join(list); if (g) parts.push({ skin, g, room }); };
  for (const i of s.homes[c]) {
    const b = CITY.buildings[i];
    const look = LOOKS.indexOf(b.look);
    const [room, things]: THREE.BufferGeometry[][] = [[], []];
    for (const n of s.walls[i]) {
      const w = CITY.walls[n];
      if (w.kind === "wall") room.push(dress(faces(b, w, 0, CEILING, w.x1 - w.x0 > w.z1 - w.z0 ? "x" : "z").back, look, [0, 1, 0]));
      else if (w.kind === "inner") room.push(dress(cube(w.x0, w.x1, 0, CEILING, w.z0, w.z1), look));
      else things.push(...piece(w, n));
    }
    for (const n of s.gates[i]) {
      const g = CITY.gates[n];
      const w = s.rect(g);
      room.push(g.outer ? dress(faces(b, w, DOOR, CEILING, g.along).back, look) : dress(cube(w.x0, w.x1, DOOR, CEILING, w.z0, w.z1), look));
      // Frames round every opening.
      for (const at of [g.from, g.to]) things.push(dress(g.along === "x" ? cube(at - 0.07, at + 0.07, 0, DOOR + 0.07, w.z0 - 0.05, w.z1 + 0.05) : cube(w.x0 - 0.05, w.x1 + 0.05, 0, DOOR + 0.07, at - 0.07, at + 0.07), 0, [0.12, 0.09, 0.09]));
    }
    add("room", room, i);
    add("thing", things, i);
    add("floor", [dress(flat(b.x0, b.x1, b.z0, b.z1, 0.022), look)], i);
    add("ceiling", [dress(flat(b.x0, b.x1, b.z0, b.z1, CEILING, false), look)], i);
  }
  const loose: THREE.BufferGeometry[] = [];
  for (const n of s.loose[c]) if (!tallest(CITY.walls[n])) loose.push(...raised(n));
  for (const n of s.decor[c]) if (!CITY.decor[n].big) loose.push(ornament(CITY.decor[n]));
  // Wires from pole to pole, along the streets.
  for (const [x, z] of s.poles) {
    if (key(x, z) !== c) continue;
    for (const [u, v] of s.poles) {
      const d = Math.hypot(u - x, v - z);
      if (d < 4 || d > 27 || u < x || (u === x && v <= z)) continue;
      for (const [k, h] of [[-0.7, 7.75], [0.7, 7.75], [0, 6.9]]) loose.push(dress(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x + k, h, z), new THREE.Vector3((x + u) / 2 + k, h - d * 0.07, (z + v) / 2), new THREE.Vector3(u + k, h, v)), 10, 0.022, 3), 0, [0.03, 0.03, 0.04]));
    }
  }
  const bulbs: THREE.BufferGeometry[] = [];
  for (const n of s.lamps[c]) {
    const l = CITY.lamps[n];
    if (l.bare) continue;
    const own = l.sick ? ownOf(n) : -1;
    const t = COLOURS[l.color];
    const up = l.y - groundAt(l.x, l.z);
    if (CITY.buildings.some((b) => l.x > b.x0 && l.x < b.x1 && l.z > b.z0 && l.z < b.z1)) {
      const long = n % 2 ? [0.12, 0.75] : [0.75, 0.12];
      bulbs.push(dress(cube(l.x - long[0], l.x + long[0], CEILING - 0.12, CEILING - 0.05, l.z - long[1], l.z + long[1]), own, t));
    } else if (up > 4) bulbs.push(dress(cube(l.x - 0.28, l.x + 0.28, l.y + 0.1, l.y + 0.2, l.z - 0.1, l.z + 0.1), own, t));
    else {
      // Paper lanterns, and small lights on posts.
      bulbs.push(dress(new THREE.SphereGeometry(0.16, 10, 8).scale(1, 1.35, 1).translate(l.x, l.y, l.z), own, t));
      if (up < 2) loose.push(dress(new THREE.CylinderGeometry(0.1, 0.16, up - 0.2, 6).translate(l.x, l.y - up / 2 - 0.1, l.z), 0, [0.3, 0.3, 0.34]));
    }
  }
  add("thing", loose);
  add("bulb", bulbs);
  return parts;
}

// ---- Light. It is worked out once, with the walls in its way, in tiles; only the tiles round the player are kept in the picture.
export const TILE = 22;
/** Tiles across the picture's window, and texels across a tile. */
export const WINDOW = 6;
export const TEXELS = 96;
const REACH = 10;
/** Whether a wall stands between a lamp and a spot. */
function shaded(walls: Wall[], x0: number, z0: number, x1: number, z1: number) {
  const [dx, dz] = [x1 - x0 || 1e-9, z1 - z0 || 1e-9];
  for (const w of walls) {
    const [a, b, c, d] = [(w.x0 - x0) / dx, (w.x1 - x0) / dx, (w.z0 - z0) / dz, (w.z1 - z0) / dz];
    if (Math.max(Math.min(a, b), Math.min(c, d), 0) < Math.min(Math.max(a, b), Math.max(c, d), 0.98)) return true;
  }
  return false;
}
let opaque: Wall[] | null = null;
export function glowTile(tx: number, tz: number) {
  const [X, Z, step] = [tx * TILE, tz * TILE, TILE / TEXELS];
  const [steady, sick] = [new Float32Array(TEXELS * TEXELS * 4), new Float32Array(TEXELS * TEXELS * 4)];
  opaque ??= CITY.walls.filter((w) => w.h - (w.y0 ?? 0) > 1.7 && !["pole", "tree", "water", "edge", "post"].includes(w.kind));
  const within = (w: Box, room: number) => w.x0 < X + TILE + room && w.x1 > X - room && w.z0 < Z + TILE + room && w.z1 > Z - room;
  const [walls, homes] = [opaque.filter((w) => within(w, REACH * 2)), CITY.buildings.filter((b) => within(b, 0))];
  for (let j = 0; j < TEXELS; j++) for (let i = 0; i < TEXELS; i++) {
    const [x, z] = [X + (i + 0.5) * step, Z + (j + 0.5) * step];
    const b = homes.find((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1);
    // How closed in it is here, and how wrong: 0 is a street, 1 to 2 a room.
    steady[(j * TEXELS + i) * 4 + 3] = b ? 1 + b.haunt : 0;
  }
  CITY.lamps.forEach((l, n) => {
    if (l.x < X - REACH || l.x > X + TILE + REACH || l.z < Z - REACH || l.z > Z + TILE + REACH) return;
    const near = walls.filter((w) => w.x0 < l.x + REACH && w.x1 > l.x - REACH && w.z0 < l.z + REACH && w.z1 > l.z - REACH && !(l.x > w.x0 && l.x < w.x1 && l.z > w.z0 && l.z < w.z1));
    const into = l.sick ? sick : steady;
    const from = (v: number) => Math.max(0, Math.floor((v - REACH) / step)), to = (v: number) => Math.min(TEXELS - 1, Math.ceil((v + REACH) / step));
    const c = COLOURS[l.color];
    for (let j = from(l.z - Z); j <= to(l.z - Z); j++) for (let i = from(l.x - X); i <= to(l.x - X); i++) {
      const [x, z] = [X + (i + 0.5) * step, Z + (j + 0.5) * step];
      const d = Math.hypot(x - l.x, z - l.z);
      if (d > REACH) continue;
      const much = (l.power * 1.15 * (1 - d / REACH) ** 1.3) / (1 + d * d * 0.085);
      if (much < 0.006 || shaded(near, l.x, l.z, x, z)) continue;
      const k = (j * TEXELS + i) * 4;
      for (let q = 0; q < 3; q++) into[k + q] += c[q] * much;
      if (l.sick) into[k + 3] = ownOf(n);
    }
  });
  const half = (data: Float32Array) => Uint16Array.from(data, (v) => THREE.DataUtils.toHalfFloat(v));
  return { steady: half(steady), sick: half(sick) };
}

// ---- Orders.
export type Order = { kind: "shell" | "detail"; at: number } | { kind: "light"; x: number; z: number };
export interface Packed { skin: Skin; room?: number; parts: Record<string, { array: Float32Array; size: number }> }
export type Built = { kind: "shell" | "detail"; at: number; parts: Packed[] } | { kind: "light"; x: number; z: number; steady: Uint16Array; sick: Uint16Array };
export function make(o: Order): Built {
  if (o.kind === "light") return { ...o, ...glowTile(o.x, o.z) };
  const parts = (o.kind === "shell" ? shell : detail)(o.at).map(({ skin, room, g }): Packed => ({
    skin, room, parts: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, { array: a.array as Float32Array, size: a.itemSize }])),
  }));
  return { ...o, parts };
}
