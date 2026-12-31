// The shape of the arena: a floor, a raised terrace at the back with three stairways, and props.
// Mirrored left to right so neither fighter starts with an advantage.
import { along, groundAt, type Wall } from "./city";

/** The walls of the open city, while someone is out in it. An arena has none. */
let city: Wall[] | null = null;
export const standIn = (walls: Wall[] | null) => void (city = walls);
export const inCity = () => city;

export const TERRACE_Z = -5.6;
export const TERRACE_HEIGHT = 1.2;
export const STAIR_FOOT_Z = -3.4;
export const STAIR_HALF = 1.1;
export const STAIRS = [-7.4, 0, 7.4];

export type PropKind = "pillar" | "urn" | "stone";
export interface Prop {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  r: number;
  /** stones cannot be broken */
  hp: number;
  lastHitSwing: number;
}
const SPOTS: { kind: PropKind; x: number; z: number }[] = [
  { kind: "pillar", x: 4.2, z: -2.7 },
  { kind: "pillar", x: 4, z: -8.2 },
  { kind: "urn", x: 2.6, z: 3.8 },
  { kind: "urn", x: 6.9, z: 1.4 },
  { kind: "stone", x: 7, z: 5.4 },
];
export const PROP_SIZE: Record<PropKind, { r: number; hp: number; height: number }> = {
  pillar: { r: 0.5, hp: 18, height: 2.5 },
  urn: { r: 0.45, hp: 8, height: 1.05 },
  stone: { r: 0.75, hp: Infinity, height: 1.5 },
};

export function heightAt(x: number, z: number) {
  if (city) return groundAt(x, z);
  if (z <= TERRACE_Z) return TERRACE_HEIGHT;
  if (z < STAIR_FOOT_Z && STAIRS.some((s) => Math.abs(x - s) <= STAIR_HALF)) {
    return (TERRACE_HEIGHT * (STAIR_FOOT_Z - z)) / (STAIR_FOOT_Z - TERRACE_Z);
  }
  return 0;
}

export function createProps(): Prop[] {
  return SPOTS.flatMap((s) => [-1, 1].map((m) => ({ ...s, x: s.x * m }))).map((s, id) => ({
    id, kind: s.kind, x: s.x, y: heightAt(s.x, s.z), z: s.z,
    r: PROP_SIZE[s.kind].r, hp: PROP_SIZE[s.kind].hp, lastHitSwing: -1,
  }));
}

export const standing = (p: Prop) => p.hp > 0;

/** The first standing prop between two points, if any. */
export function coverBetween(props: Prop[], a: { x: number; y: number; z: number }, b: { x: number; z: number }) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  if (city) {
    const t = along(a.x, a.z, b.x, b.z);
    // A wall counts as a stone that cannot be broken.
    if (t < 1) return { id: -1, kind: "stone", x: a.x + dx * t, y: 0, z: a.z + dz * t, r: 0.1, hp: Infinity, lastHitSwing: -1 } satisfies Prop;
  }
  return props.find((p) => {
    if (!standing(p) || Math.abs(p.y - a.y) > 1 || len < 0.0001) return false;
    const t = ((p.x - a.x) * dx + (p.z - a.z) * dz) / len;
    return t > 0 && t < 1 && Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < p.r * 0.8;
  });
}
