// Ordinary buildings, by rule: given a plot and a purpose, this puts up the walls, cuts the doors, divides it into rooms
// and furnishes them, never in front of a door. The same numbers always give the same building.
import { build, dice, glow, lamp, SOUTH, EAST, NORTH, WEST, tryBox, tryStand, type Building, type Door, type Inner, type Lamp, type Look, type Solid, type Weights } from "./plan";

export type Use = "store" | "eat" | "arcade" | "office" | "flats" | "ward" | "depot" | "bath";
export type Side = Door["side"];
export interface Plot { x0: number; x1: number; z0: number; z1: number }
export interface House { name: string; use: Use; storeys: number; haunt?: number; lives?: Weights; /** the sides that get a door; the first has the sign */ sides: Side[]; wide?: number; /** every lamp in it is out but one */ dead?: boolean; look?: Look; seed: number }

const LOOK: Record<Use, Look> = { store: "shop", eat: "shop", arcade: "shop", office: "office", flats: "flats", ward: "hospital", depot: "station", bath: "bath" };
const LIVES: Record<Use, Weights> = { store: { 4: 5, 3: 3 }, eat: { 4: 4, 3: 4 }, arcade: { 3: 5, 4: 2, 2: 1 }, office: { 2: 6, 3: 2 }, flats: { 2: 5, 3: 3, 1: 1 }, ward: { 2: 4, 1: 2, 3: 2 }, depot: { 2: 3, 3: 3, 1: 2 }, bath: { 2: 4, 1: 2 } };
const HAUNTED: Weights = { 0: 3, 1: 4, 2: 2 };
const GLOW: Record<Use, [Lamp["color"], number]> = { store: ["cold", 1.1], eat: ["warm", 1.1], arcade: ["neon", 1], office: ["cold", 0.9], flats: ["warm", 0.75], ward: ["sick", 0.75], depot: ["sick", 0.75], bath: ["sick", 0.75] };

export function raise(p: Plot, h: House): Building {
  const r = dice(h.seed * 7919 + 13);
  const [W, D] = [p.x1 - p.x0, p.z1 - p.z0];
  // Everything below is written along the long side (u) and across it (v).
  const lie = W >= D;
  const [L, S] = lie ? [W, D] : [D, W];
  const at = (u: number, v: number): [number, number] => (lie ? [p.x0 + u, p.z0 + v] : [p.x0 + v, p.z0 + u]);
  const put = (kind: Solid, u: number, v: number, w: number, d: number, tall: number, room = 0.05) => {
    if (u - w / 2 < 0.2 || u + w / 2 > L - 0.2 || v - d / 2 < 0.2 || v + d / 2 > S - 0.2) return false;
    return tryBox(kind, ...at(u, v), lie ? w : d, lie ? d : w, tall, room);
  };
  /** A wall inside: along the building at some v, or across it at some u. */
  const inner: Inner[] = [];
  const lines: { along: number[]; across: number[] } = { along: [], across: [] };
  const split = (way: "along" | "across", where: number, from: number, to: number, ...gaps: number[]) => {
    const [o, [a, b]] = [way === "along" ? (lie ? p.z0 : p.x0) : lie ? p.x0 : p.z0, way === "along" ? [lie ? p.x0 : p.z0, 0] : [lie ? p.z0 : p.x0, 0]];
    inner.push([(way === "along") === lie ? "x" : "z", o + where, a + b + from, a + b + to, ...gaps.map((g) => a + b + g)]);
    if (way === "along") lines.along.push(where);
    else if (from < 0.1 || to > S - 0.1) lines.across.push(where);
  };

  const n = Math.max(2, Math.round(L / (h.use === "ward" ? 7 : 5.6)));
  const mids = Array.from({ length: n }, (_, i) => (L * (i + 0.5)) / n);
  const hall = S >= 24 ? 2 : 1.45;
  const deep = S >= 12;
  if (h.use === "flats" || h.use === "ward") {
    if (deep) {
      // A corridor down the middle, with rooms on both sides.
      split("along", S / 2 - hall, 0, L, ...mids);
      split("along", S / 2 + hall, 0, L, ...mids);
      for (let i = 1; i < n; i++) { split("across", (L * i) / n, 0, S / 2 - hall); split("across", (L * i) / n, S / 2 + hall, S); }
    } else {
      split("along", 2.9, 0, L, ...mids);
      for (let i = 1; i < n; i++) split("across", (L * i) / n, 2.9, S);
    }
  } else if (h.use === "office" && L >= 13) split("across", L * 0.36, 0, S, S > 11 ? S * 0.25 : S / 2, ...(S > 11 ? [S * 0.75] : []));
  else if (h.use === "bath") split("across", L * 0.4, 0, S, S / 2);

  const doors: Door[] = [];
  const wide = h.wide ?? 2.4;
  for (const side of h.sides) {
    const onLong = (side === "n" || side === "s") === lie;
    const [long, walls] = [onLong ? L : S, onLong ? lines.across : lines.along];
    const good: number[] = [];
    for (let v = wide / 2 + 0.9; v <= long - wide / 2 - 0.9; v += 0.25) if (walls.every((w) => Math.abs(v - w) >= wide / 2 + 0.14)) good.push(v);
    // Into the corridor, where there is one.
    const best = !onLong && (h.use === "flats" || h.use === "ward") ? (deep ? S / 2 : 1.5) : good[Math.floor(r() * good.length)] ?? long / 2;
    doors.push({ side, at: (side === "n" || side === "s" ? p.x0 : p.z0) + best, wide });
  }
  const haunt = h.haunt ?? 0.1 + r() * 0.35;
  const b: Building = { name: h.name, look: h.look ?? LOOK[h.use], ...p, storeys: h.storeys, haunt, doors };
  build(b, inner, h.lives ?? (haunt > 0.65 ? HAUNTED : LIVES[h.use]));

  if (h.use === "store") {
    put("counter", r() < 0.5 ? 2.6 : L - 2.6, 1.9, 3, 0.8, 1.05);
    put("shelf", L / 2, S - 0.55, L * 0.7, 0.6, 2.1);
    for (let u = 2.6; u < L - 1.6; u += 2.7) for (let v = 4.6; v < S - 3; v += 4.8) put("shelf", u, Math.min(v, S - 3.6), 0.8, Math.min(3.4, S - 5.6), 1.8, 0.3);
  } else if (h.use === "eat") {
    if (put("counter", L * 0.5, S - 2.5, L * 0.55, 0.8, 1.05)) put("shelf", L * 0.5, S - 0.5, L * 0.6, 0.5, 2.1);
    for (let u = 2.2; u < L - 1.4; u += 3) for (let v = 2.2; v < S - 4.6; v += 3) if (r() > 0.15) put("table", u, v, 1.4, 1.1, 0.8, 0.4);
  } else if (h.use === "arcade") {
    for (let u = 1.5; u < L - 1; u += 2.1) for (let v = 1.6; v < S - 1; v += 3.6) if (r() > 0.15) put("machine", u, v, 0.95, 0.95, 1.75, 0.2);
  } else if (h.use === "office") {
    const from = L >= 13 ? L * 0.36 : 0;
    for (let u = from + 1.9; u < L - 1.2; u += 2.6) for (let v = 1.8; v < S - 1.5; v += 3) if (r() > 0.12) put("desk", u, v, 1.4, 0.75, 0.78, 0.35);
    if (from) { put("counter", from * 0.55, S / 2, 0.8, 2.8, 1.05, 0.3); put("sofa", from * 0.5, 0.75, 2.2, 0.85, 0.8); put("locker", 0.55, S - 2.4, 0.5, 2.2, 1.9); }
  } else if (h.use === "flats" || h.use === "ward") {
    for (const [i, u] of mids.entries()) for (const [v0, v1] of deep ? [[0, S / 2 - hall], [S / 2 + hall, S]] : [[2.9, S]]) {
      const [w, far, out] = [L / n, v0 < 1 ? v0 + 1.35 : v1 - 1.35, v0 < 1 ? 1 : -1];
      const left = u - w / 2 + 0.85;
      if (h.use === "ward") for (let k = 0; k * 3.3 < v1 - v0 - 3; k++) for (const x of [left, u + w / 2 - 0.85]) { if (r() > 0.18) put("bed", x, far + out * k * 3.3, 1, 2, 0.75, 0.1); }
      else {
        put("bed", r() < 0.5 ? left : u + w / 2 - 0.85, far, 1, 2, 0.6);
        if (r() < 0.75) put("table", u + (r() - 0.5) * 1.2, far + out * 1.6, 1.1, 0.8, 0.45, 0.3);
        if (r() < 0.6) put(r() < 0.5 ? "sofa" : "locker", i % 2 ? left : u + w / 2 - 0.7, far + out * 2.9, 0.7, 1.8, r() < 0.5 ? 0.8 : 1.9);
      }
    }
  } else if (h.use === "depot") {
    for (let u = 6; u < L - 3; u += 8) for (let v = 6; v < S - 3; v += 8) put("pillar", u, v, 0.6, 0.6, 3.7, 0.3);
    for (let u = 2.2; u < L - 1.6; u += 3.4) for (let v = 2; v < S - 1.6; v += 3.4) if (r() < 0.52) put("crate", u, v, 1.4 + r() * 0.9, 1.4 + r() * 0.9, 1.1 + r() * 1.3, 0.45);
  } else {
    put("tub", L * 0.72, S / 2, L * 0.36, S * 0.4, 0.5, 0.2);
    put("locker", 0.55, S / 2, 0.55, 3, 1.9);
    put("bench", L * 0.2, S / 2, 0.7, 2, 0.5, 0.3);
  }

  const [color, power] = haunt > 0.65 && r() < 0.6 ? (["sick", 0.7] as const) : GLOW[h.use];
  const [nu, nv] = [Math.max(1, Math.round(L / 8.5)), Math.max(1, Math.round(S / 8.5))];
  const one = Math.floor(r() * nu * nv);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    if (h.dead && i + j * nu !== one) continue;
    const [x, z] = at((L * (i + 0.5)) / nu, (S * (j + 0.5)) / nv);
    lamp(x, z, color, power, h.dead || r() < 0.12 + haunt * 0.35);
  }
  dressWalls(b, r);
  return b;
}

/** What hangs on the outside of a building, away from its doors. */
function dressWalls(b: Building, r: () => number) {
  const clear = (side: Side, at: number, half: number) => b.doors.every((d) => d.side !== side || Math.abs(d.at - at) > d.wide / 2 + half + 0.3);
  const spot = (side: Side, at: number, off: number): [number, number, number] =>
    side === "n" ? [at, b.z0 - off, NORTH] : side === "s" ? [at, b.z1 + off, SOUTH] : side === "e" ? [b.x1 + off, at, EAST] : [b.x0 - off, at, WEST];
  for (const side of ["n", "s", "e", "w"] as const) {
    const [a, c] = side === "n" || side === "s" ? [b.x0, b.x1] : [b.z0, b.z1];
    const front = b.doors[0].side === side;
    for (let u = a + 3; u < c - 1.5; u += 3) {
      if (r() > (front ? 0.12 : 0.28)) continue;
      const high = b.storeys > 1 && r() < 0.6 ? 3.95 + 3.2 * Math.floor(r() * Math.min(2, b.storeys - 1)) : 1.3;
      if (high > 2 || clear(side, u, 0.5)) { const [x, z, turn] = spot(side, u, 0.33); tryStand("aircon", x, z, turn, { y: high }, -0.2); }
    }
    if (!front && r() < 0.35 && clear(side, a + 1.4, 0.4)) { const [x, z, turn] = spot(side, a + 1.4, 0.2); tryStand("meters", x, z, turn, { y: 1.1 }, -0.2); }
  }
  const [d] = b.doors;
  if (b.look !== "shop") return;
  // A shop shows it is one.
  if (r() < 0.4) for (const s of [-1, 1]) { const [x, z, turn] = spot(d.side, d.at + s * (d.wide / 2 + 0.45), 0.17); tryStand("lantern", x, z, turn, { y: 1.95 }, -0.2); if (s > 0) glow(x + Math.sin(turn), z + Math.cos(turn), "red", 0.5); }
  if (r() < 0.4) { const [x, z] = spot(d.side, d.at + d.wide / 2 + 1.1, 1.1); if (tryStand("standsign", x, z, d.side === "e" || d.side === "w" ? SOUTH : EAST)) glow(x, z, "warm", 0.5); }
  if (r() < 0.3) { const [x, z, turn] = spot(d.side, d.at - d.wide / 2 - 1.3, 0.5); tryStand("plants", x, z, turn); }
}
