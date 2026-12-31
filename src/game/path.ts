// Paths that players draw for an attack to fly along. Metres on the ground: x to the caster's right, z ahead of them.

export const PACES = {
  slow: { name: "Slow", mps: 10, mult: 0.85 },
  steady: { name: "Steady", mps: 16, mult: 1 },
  fast: { name: "Fast", mps: 24, mult: 1.3 },
} as const;
export type Pace = keyof typeof PACES;
export const STARTS = {
  me: { name: "From me", about: "Leaves you, and stretches to where they stand" },
  them: { name: "Around them", about: "Starts in the air around them" },
} as const;
export type Start = keyof typeof STARTS;

export interface Path {
  /** x and z in turn, evenly spaced */
  points: number[];
  from: Start;
  pace: Pace;
}

/** How far ahead the opponent stands on the drawing pad. The real distance stretches the path. */
export const AHEAD = 6;
export const MAX_PATH = 26;
export const MIN_PATH = 2;
/** The square of ground that can be drawn on: its near edge, and its width. */
export const FIELD = { me: -4, them: -8, wide: 16 } as const;
/** Someone this close to the head of the attack is caught. */
export const HEAD = 0.9;
const MOST = 48;

const round = (n: number) => Math.round(n * 100) / 100 + 0; // no minus zero, which JSON forgets
export const lengthOf = (points: number[]) => {
  let sum = 0;
  for (let i = 2; i < points.length; i += 2) sum += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  return sum;
};

/** Where the drawing is after `d` metres. */
export function walk(points: number[], d: number): { x: number; z: number } {
  let left = Math.max(0, d);
  for (let i = 2; i < points.length; i += 2) {
    const [ax, az, bx, bz] = [points[i - 2], points[i - 1], points[i], points[i + 1]];
    const n = Math.hypot(bx - ax, bz - az);
    if (left <= n && n > 0) return { x: ax + ((bx - ax) * left) / n, z: az + ((bz - az) * left) / n };
    left -= n;
  }
  return { x: points[points.length - 2], z: points[points.length - 1] };
}

/** Smooths a drawing, cuts it at the longest allowed, and spaces its points evenly. */
export function tidy(raw: number[], from: Start): number[] {
  const edge = FIELD.wide / 2;
  const inside: number[] = from === "me" ? [0, 0] : [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    inside.push(Math.max(-edge, Math.min(edge, raw[i])), Math.max(FIELD[from], Math.min(FIELD[from] + FIELD.wide, raw[i + 1])));
  }
  if (inside.length < 4) return inside;
  let points = inside;
  // Takes the shake out of a hand-drawn line. A few points are corners someone meant.
  if (points.length > 24) {
    points = points.map((n, i) => (i < 2 || i >= points.length - 2 ? n : (points[i - 2] + 2 * n + points[i + 2]) / 4));
  }
  const long = Math.min(MAX_PATH, lengthOf(points));
  const n = Math.max(2, Math.min(MOST, Math.ceil(long / 0.5) + 1));
  return Array.from({ length: n }, (_, i) => walk(points, (long * i) / (n - 1))).flatMap((p) => [round(p.x), round(p.z)]);
}

export const STRAIGHT: Path = { points: tidy([0, 9], "me"), from: "me", pace: "steady" };

/** Rebuilds a path from anything. What cannot be used becomes a straight line. */
export function cleanPath(v: unknown): Path {
  const p = (v ?? {}) as { points?: unknown; from?: unknown; pace?: unknown };
  const from: Start = p.from === "them" ? "them" : "me";
  const pace: Pace = typeof p.pace === "string" && Object.hasOwn(PACES, p.pace) ? (p.pace as Pace) : "steady";
  const raw = Array.isArray(p.points) ? p.points.slice(0, 1200).map(Number) : [];
  if (raw.length < 4 || raw.length % 2 || !raw.every(Number.isFinite)) return { ...STRAIGHT, pace };
  // One that is already tidy stays exactly as it is, however often it is saved.
  const tidied = raw.length <= MOST * 2 && lengthOf(raw) <= MAX_PATH + 0.2 && raw.every((n) => n === round(n) && Math.abs(n) <= FIELD.wide)
    && (from === "them" || (raw[0] === 0 && raw[1] === 0)) ? raw : tidy(raw, from);
  return lengthOf(tidied) < MIN_PATH ? { ...STRAIGHT, pace } : { points: tidied, from, pace };
}

/** Seconds from one end to the other. Stretching it does not change this. */
export const flightTime = (p: Path) => lengthOf(p.points) / PACES[p.pace].mps;
/** A longer path covers more ground, so it costs more. */
export const pathMult = (p: Path) => (0.9 + 0.03 * Math.max(0, lengthOf(p.points) - 6)) * PACES[p.pace].mult * (p.from === "them" ? 1.1 : 1);

export interface Laid { x: number; z: number; facing: number; scale: number }
/** From the drawing to the ground of the fight. `u` runs from 0 to 1. */
export function onGround(at: Laid, p: Path, u: number): { x: number; z: number } {
  const q = walk(p.points, lengthOf(p.points) * u);
  const [sin, cos] = [Math.sin(at.facing), Math.cos(at.facing)];
  return { x: at.x + (q.z * sin - q.x * cos) * at.scale, z: at.z + (q.z * cos + q.x * sin) * at.scale };
}

const through = (n: number, at: (u: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => at(i / n)).flat();
/** Places to begin for anyone who would rather not draw. All of them catch someone who stands still. */
export const READY_PATHS: Record<Start, [string, number[]][]> = {
  me: [
    ["Straight", [0, 9]],
    ["Curve", through(40, (u) => [Math.sin(u * Math.PI) * 3.4, u * 6.2])],
    ["Snake", through(60, (u) => [Math.sin(u * Math.PI * 6) * 1.5, u * 9])],
    ["From behind", through(50, (u) => [Math.sin(u * Math.PI) * 3.6 * (1 - u * 0.4), Math.min(1, u * 1.6) * 9.4 - Math.max(0, u - 0.62) * 9])],
    ["There and back", through(50, (u) => [Math.sin(u * Math.PI * 2) * 0.5, Math.sin(u * Math.PI) * 9])],
  ],
  them: [
    ["Spiral in", through(80, (u) => [Math.sin(u * 10) * 4.4 * (1 - u), Math.cos(u * 10) * 4.4 * (1 - u)])],
    ["Cross", [-4, -4, 4, 4, 4, -4, -4, 4]],
    ["Star", through(5, (u) => [Math.sin(u * 4 * Math.PI) * 2.7, Math.cos(u * 4 * Math.PI) * 2.7])],
  ],
};
