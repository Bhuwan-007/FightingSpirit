// Grows a creature: soft shapes melt into one skin over a set of bones, and teeth, eyes and hair are set into it.
// Everything ends up in a single skinned mesh, in the pose and place it was described in: feet on the ground, facing +z.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type P = [x: number, y: number, z: number];
export interface Lump {
  a: P;
  /** a second end makes it a limb */
  b?: P;
  r: number;
  r2?: number;
  /** stretches a round one */
  s?: P;
  bone: string;
  bone2?: string;
  tint: string;
  shade: string;
  /** taken away instead of added */
  cut?: boolean;
  /** how far it melts into its neighbours, in metres */
  melt?: number;
}
export interface Bone { name: string; parent: string | null; at: P }
export interface Part { g: THREE.BufferGeometry; bones: string[]; tint: string; shade: string; glow?: number }

const flip = ([x, y, z]: P): P => [-x, y, z];
const swap = (n: string) => (n.endsWith("L") ? n.slice(0, -1) + "R" : n);
/** The same again on the other side of the body. */
export const both = (l: Lump): Lump[] => [l, { ...l, a: flip(l.a), b: l.b && flip(l.b), bone: swap(l.bone), bone2: l.bone2 && swap(l.bone2) }];
export const pair = (b: Bone): Bone[] => [b, { name: swap(b.name), parent: b.parent && swap(b.parent), at: flip(b.at) }];
export const V = (p: P) => new THREE.Vector3(...p);

/** Many times quicker than Math.hypot, and this runs millions of times. */
const long = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
function distance(l: Lump, x: number, y: number, z: number): [d: number, t: number] {
  const [px, py, pz] = [x - l.a[0], y - l.a[1], z - l.a[2]];
  if (l.b) {
    const [bx, by, bz] = [l.b[0] - l.a[0], l.b[1] - l.a[1], l.b[2] - l.a[2]];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    return [long(px - bx * t, py - by * t, pz - bz * t) - (l.r + ((l.r2 ?? l.r) - l.r) * t), t];
  }
  if (!l.s) return [long(px, py, pz) - l.r, 0];
  const [sx, sy, sz] = [l.r * l.s[0], l.r * l.s[1], l.r * l.s[2]];
  const k0 = long(px / sx, py / sy, pz / sz);
  const k1 = long(px / (sx * sx), py / (sy * sy), pz / (sz * sz));
  return [k1 < 1e-6 ? -Math.min(sx, sy, sz) : (k0 * (k0 - 1)) / k1, 0];
}
/** The same without the share along it, and without making anything new. */
function off(l: Lump, x: number, y: number, z: number) {
  const px = x - l.a[0], py = y - l.a[1], pz = z - l.a[2];
  if (l.b) {
    const bx = l.b[0] - l.a[0], by = l.b[1] - l.a[1], bz = l.b[2] - l.a[2];
    const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
    return long(px - bx * t, py - by * t, pz - bz * t) - (l.r + ((l.r2 ?? l.r) - l.r) * t);
  }
  if (!l.s) return long(px, py, pz) - l.r;
  const sx = l.r * l.s[0], sy = l.r * l.s[1], sz = l.r * l.s[2];
  const k0 = long(px / sx, py / sy, pz / sz);
  const k1 = long(px / (sx * sx), py / (sy * sy), pz / (sz * sz));
  return k1 < 1e-6 ? -Math.min(sx, sy, sz) : (k0 * (k0 - 1)) / k1;
}
function field(lumps: Lump[], x: number, y: number, z: number) {
  let d = 9;
  for (const l of lumps) {
    const k = l.melt ?? 0.06;
    let e = off(l, x, y, z);
    if (l.cut) e = -e;
    if (l.cut ? e < d - k : e > d + k) continue;
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = l.cut ? Math.max(d, e) + h * h * k * 0.25 : Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
}

/** Walks a grid and lays one point in every cell the surface passes through. */
function skinOf(lumps: Lump[], bones: Map<string, number>, cell: number) {
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const l of lumps) if (!l.cut) for (const p of [l.a, l.b ?? l.a]) for (let i = 0; i < 3; i++) {
    const r = Math.max(l.r, l.r2 ?? 0) * (l.s?.[i] ?? 1) + cell * 2;
    lo[i] = Math.min(lo[i], p[i] - r);
    hi[i] = Math.max(hi[i], p[i] + r);
  }
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1);
  const value = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // In blocks: one that lies well clear of the surface is all inside or all outside, and needs only one look.
  const B = 4;
  const clear = cell * B * 0.87 * 1.7;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const m = (B - 1) / 2;
    const whole = field(lumps, lo[0] + (i + m) * cell, lo[1] + (j + m) * cell, lo[2] + (k + m) * cell);
    const skip = Math.abs(whole) > clear;
    // Lumps far beyond the nearest one cannot reach into this block.
    const some = skip ? lumps : lumps.filter((l) => l.cut || off(l, lo[0] + (i + m) * cell, lo[1] + (j + m) * cell, lo[2] + (k + m) * cell) < whole + 2 * clear + 0.2);
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) value[id(a, b, c)] = skip ? whole : field(some, lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
  }
  const at: number[] = [];
  const index: number[] = [];
  const spot = new Int32Array(value.length).fill(-1);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, x = 0, y = 0, z = 0;
    const edge = (a: number, b: number, ax: number, ay: number, az: number, dx: number, dy: number, dz: number) => {
      if (value[a] < 0 === value[b] < 0) return;
      const t = value[a] / (value[a] - value[b]);
      x += ax + dx * t; y += ay + dy * t; z += az + dz * t; n++;
    };
    for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) {
      edge(id(i, j + u, k + v), id(i + 1, j + u, k + v), 0, u, v, 1, 0, 0);
      edge(id(i + u, j, k + v), id(i + u, j + 1, k + v), u, 0, v, 0, 1, 0);
      edge(id(i + u, j + v, k), id(i + u, j + v, k + 1), u, v, 0, 0, 0, 1);
    }
    if (!n) continue;
    spot[id(i, j, k)] = at.length / 3;
    at.push(lo[0] + (i + x / n) * cell, lo[1] + (j + y / n) * cell, lo[2] + (k + z / n) * cell);
  }
  const quad = (inside: boolean, a: number, b: number, c: number, d: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (inside) index.push(a, b, c, a, c, d);
    else index.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = value[id(i, j, k)] < 0;
    if (v !== value[id(i + 1, j, k)] < 0) quad(v, spot[id(i, j - 1, k - 1)], spot[id(i, j, k - 1)], spot[id(i, j, k)], spot[id(i, j - 1, k)]);
    if (v !== value[id(i, j + 1, k)] < 0) quad(v, spot[id(i - 1, j, k - 1)], spot[id(i - 1, j, k)], spot[id(i, j, k)], spot[id(i, j, k - 1)]);
    if (v !== value[id(i, j, k + 1)] < 0) quad(v, spot[id(i - 1, j - 1, k)], spot[id(i, j - 1, k)], spot[id(i, j, k)], spot[id(i - 1, j, k)]);
  }
  const n = at.length / 3;
  const out = blank(n);
  const colors = lumps.map((l) => [new THREE.Color(l.tint), new THREE.Color(l.shade)]);
  const e = cell * 0.5;
  const sum = new Map<number, number>();
  for (let v = 0; v < n; v++) {
    let [x, y, z] = [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]];
    const slope = () => {
      const d = field(lumps, x, y, z);
      const g = [field(lumps, x + e, y, z) - d, field(lumps, x, y + e, z) - d, field(lumps, x, y, z + e) - d];
      const m = Math.hypot(g[0], g[1], g[2]) || 1;
      return [d, g[0] / m, g[1] / m, g[2] / m];
    };
    const [d, gx, gy, gz] = slope();
    const pull = Math.max(-cell, Math.min(cell, d)) * 0.8;
    x -= gx * pull; y -= gy * pull; z -= gz * pull;
    const [, ux, uy, uz] = slope();
    out.position.set([x, y, z], v * 3);
    out.normal.set([ux, uy, uz], v * 3);
    // Whatever shape is nearest lends its colour and its bone, blending where they meet.
    const near = lumps.map((l) => { const [q, t] = distance(l, x, y, z); return [Math.max(0, l.cut ? Math.abs(q) - cell * 0.4 : q), t, l.cut && Math.abs(q) < cell * 0.6 ? 1 : 0]; });
    const hollow = near.some((q) => q[2]);
    const best = Math.min(...near.map((q) => q[0]));
    let whole = 0;
    const c = [0, 0, 0, 0, 0, 0];
    sum.clear();
    lumps.forEach((l, i) => {
      const [q, t] = near[i];
      // Whatever has been hollowed out shows the colour of the hollow.
      const w = hollow && !near[i][2] ? 0 : Math.exp(-(q - best) / 0.014);
      if (w > 0.01) {
        whole += w;
        colors[i].forEach((o, j) => { c[j * 3] += o.r * w; c[j * 3 + 1] += o.g * w; c[j * 3 + 2] += o.b * w; });
      }
      const b = Math.exp(-(q - best) / 0.045);
      if (l.cut || b < 0.02) return;
      const u = l.bone2 ? THREE.MathUtils.smoothstep(t, 0.55, 1) : 0;
      const [one, two] = [bones.get(l.bone)!, bones.get(l.bone2 ?? l.bone)!];
      sum.set(one, (sum.get(one) ?? 0) + b * (1 - u));
      if (u) sum.set(two, (sum.get(two) ?? 0) + b * u);
    });
    out.tint.set(c.slice(0, 3).map((q) => q / whole), v * 3);
    out.shade.set(c.slice(3).map((q) => q / whole), v * 3);
    const top = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const all = top.reduce((q, [, w]) => q + w, 0);
    top.forEach(([b, w], i) => { out.skinIndex[v * 4 + i] = b; out.skinWeight[v * 4 + i] = w / all; });
  }
  return pack(out, index);
}

const blank = (n: number) => ({
  position: new Float32Array(n * 3), normal: new Float32Array(n * 3), tint: new Float32Array(n * 3), shade: new Float32Array(n * 3),
  glow: new Float32Array(n), mood: new Float32Array(n).fill(-1), skinIndex: new Uint16Array(n * 4), skinWeight: new Float32Array(n * 4),
});
function pack(o: ReturnType<typeof blank>, index: ArrayLike<number>) {
  const g = new THREE.BufferGeometry();
  for (const [k, size] of [["position", 3], ["normal", 3], ["tint", 3], ["shade", 3], ["glow", 1], ["mood", 1], ["skinIndex", 4], ["skinWeight", 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(o[k], size));
  return g.setIndex(Array.from(index));
}

/** Hard pieces follow one bone; long ones bend over several, by the `along` their maker left on them. */
function setIn(p: Part, bones: Map<string, number>) {
  const n = p.g.attributes.position.count;
  const o = blank(n);
  o.position.set(p.g.attributes.position.array);
  o.normal.set(p.g.attributes.normal.array);
  const [t, s] = [new THREE.Color(p.tint), new THREE.Color(p.shade)];
  const along = p.g.attributes.along;
  const last = p.bones.length - 1;
  for (let i = 0; i < n; i++) {
    t.toArray(o.tint, i * 3);
    s.toArray(o.shade, i * 3);
    o.glow[i] = p.glow ?? 0;
    const at = along && last ? along.getX(i) * last : 0;
    const k = Math.min(last, Math.floor(at));
    o.skinIndex.set([bones.get(p.bones[k])!, bones.get(p.bones[Math.min(last, k + 1)])!], i * 4);
    o.skinWeight.set([1 - (at - k), at - k], i * 4);
  }
  const index = p.g.index ? p.g.index.array : Array.from({ length: n }, (_, i) => i);
  return pack(o, index);
}

export function grow(bones: Bone[], lumps: Lump[], parts: Part[], cell: number) {
  const ids = new Map(bones.map((b, i) => [b.name, i]));
  return mergeGeometries([skinOf(lumps, ids, cell), ...parts.map((p) => setIn(p, ids))]);
}

/** A tube through some points that can narrow and flatten: hair, claws, ribbons, horns. */
export function strand(points: P[], thick: (t: number) => number, flat = 1, along = 14, round = 6) {
  const path = new THREE.CatmullRomCurve3(points.map(V));
  const g = new THREE.TubeGeometry(path, along, 1, round);
  const frames = path.computeFrenetFrames(along);
  const at = g.attributes.position;
  const t = new Float32Array(at.count);
  const [c, p] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i <= along; i++) {
    path.getPointAt(i / along, c);
    const r = thick(i / along);
    for (let j = 0; j <= round; j++) {
      const k = i * (round + 1) + j;
      const a = (j / round) * Math.PI * 2;
      p.copy(c).addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r * flat);
      at.setXYZ(k, p.x, p.y, p.z);
      t[k] = i / along;
    }
  }
  g.computeVertexNormals();
  g.deleteAttribute("uv");
  g.setAttribute("along", new THREE.BufferAttribute(t, 1));
  return g;
}
const up = new THREE.Vector3(0, 1, 0);
/** A tooth or claw, from its root towards where it points. */
export function spike(at: P, way: P, long: number, wide: number, sides = 5) {
  const g = new THREE.ConeGeometry(wide, long, sides).translate(0, long * 0.4, 0);
  g.deleteAttribute("uv");
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, V(way).normalize())).translate(...at);
}
export const ball = (at: P, r: number, s: P = [1, 1, 1], n = 14) => {
  const g = new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(...s).translate(...at);
  g.deleteAttribute("uv");
  return g;
};
/** An eyeball: white, ring and slit, looking along `way`. */
export function eye(at: P, r: number, way: P, bone: string, iris: string, o: { white?: string; slit?: number; glow?: number; ring?: number } = {}): Part[] {
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), V(way).normalize());
  const cap = (k: number, wide: number, sx = 1) => {
    const g = new THREE.SphereGeometry(r * k, 18, 6, 0, Math.PI * 2, 0, wide).rotateX(Math.PI / 2).scale(sx, 1, 1);
    g.deleteAttribute("uv");
    return g.applyQuaternion(turn).translate(...at);
  };
  const white = o.white ?? "#e9e2cf";
  return [
    { g: ball(at, r, [1, 1, 1], 18), bones: [bone], tint: white, shade: "#9c8f86" },
    { g: cap(1.025, o.ring ?? 0.62), bones: [bone], tint: iris, shade: iris, glow: o.glow ?? 1 },
    { g: cap(1.05, (o.ring ?? 0.62) * 0.55, o.slit ?? 1), bones: [bone], tint: "#050306", shade: "#050306" },
  ];
}
