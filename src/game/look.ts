// What a technique looks like and what its owner says. Never changes what it does.
// A look is a stack of layers in any order; every layer is one drawing, moved and coloured freely.

export const SHAPES = {
  ring: "Ring", star: "Star", spike: "Spike", shard: "Shard", orb: "Orb", flame: "Flame", bolt: "Lightning", slash: "Slash",
  petal: "Petal", feather: "Feather", smoke: "Smoke", drop: "Drop", chain: "Chain", eye: "Eye", hand: "Hand", bell: "Bell",
  word: "Your word", drawing: "Your drawing",
} as const;
export type Shape = keyof typeof SHAPES;

export const PLACES = { me: "On me", foe: "On them", target: "Where it lands", path: "Along the way it goes", arena: "All over the arena" } as const;
export type Place = keyof typeof PLACES;

export const MOTIONS = {
  burst: "Burst outwards", gather: "Rush inwards", rise: "Rise", fall: "Rain down", orbit: "Circle around", swirl: "Spiral up",
  shoot: "Fly at them", erupt: "Grow from the ground", still: "Hold still",
} as const;
export type Motion = keyof typeof MOTIONS;

export const MOMENTS = { start: "As I use it", land: "When it lands", during: "While it lasts" } as const;
export type Moment = keyof typeof MOMENTS;

export const LIES = { camera: "Faces the screen", ground: "Flat on the ground", upright: "Stands upright" } as const;
export type Lie = keyof typeof LIES;

/** Pen strokes, each a flat list of x, y from 0 to 100. */
export type Drawing = number[][];

export interface Layer {
  shape: Shape;
  word?: string;
  drawing?: Drawing;
  at: Place;
  motion: Motion;
  when: Moment;
  lie: Lie;
  color: string;
  shade: string;
  /** bright middle instead of dark ink lines */
  glow: boolean;
  count: number;
  /** metres */
  size: number;
  spread: number;
  height: number;
  /** seconds */
  delay: number;
  time: number;
  /** turns a second */
  spin: number;
  /** which step of a chain it belongs to, from 1; without it, every step */
  step?: number;
}

export interface World {
  sky: string;
  glow: string;
  floor: string;
  /** which layer's drawing is repeated across the sky, or -1 */
  mark: number;
}

export const VOICES = { calm: "Calm", shout: "Shouting", whisper: "Whispering", cold: "Cold" } as const;
export type Voice = keyof typeof VOICES;

export interface Look {
  layers: Layer[];
  /** replaces the world around the arena, like a domain */
  world: World | null;
}
export interface Lines {
  /** said in a close-up when the technique is used; empty for no close-up */
  cast: string;
  /** said by the winner after the last hit of a round */
  finish: string;
  voice: Voice;
}

export const MAX_LAYERS = 8;
export const MAX_LINE = 80;
export const MAX_WORD = 12;
/** min, max and step of everything that is a number */
export const RANGE = {
  count: [1, 48, 1], size: [0.2, 6, 0.1], spread: [0, 12, 0.1], height: [0, 5, 0.1], delay: [0, 2, 0.05], time: [0.2, 4, 0.05], spin: [-3, 3, 0.1],
} as const;
export type Dial = keyof typeof RANGE;

export const layer = (over: Partial<Layer> = {}): Layer => ({
  shape: "star", at: "me", motion: "burst", when: "start", lie: "camera", color: "#ffd35c", shade: "#e0672f", glow: false,
  count: 12, size: 0.6, spread: 2, height: 1, delay: 0, time: 0.8, spin: 0, ...over,
});

const pick = <T extends string>(from: Record<T, unknown>, v: unknown, or: T): T => (typeof v === "string" && Object.hasOwn(from, v) ? (v as T) : or);
const color = (v: unknown, or: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : or);
const text = (v: unknown, most: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").slice(0, most) : "");

function cleanDrawing(v: unknown): Drawing {
  if (!Array.isArray(v)) return [];
  let left = 1200;
  return v.slice(0, 60).flatMap((s) => {
    if (!Array.isArray(s) || left <= 0) return [];
    const points = s.slice(0, left - (left % 2)).map((n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0))));
    if (points.length % 2) points.pop();
    left -= points.length;
    return points.length >= 2 ? [points] : [];
  });
}

/** Rebuilds a look from anything, such as a code pasted by another player. */
export function cleanLook(v: unknown): Look {
  const raw = (v ?? {}) as { layers?: unknown; world?: unknown };
  const base = layer();
  const layers = (Array.isArray(raw.layers) ? raw.layers : []).slice(0, MAX_LAYERS).map((x): Layer => {
    const l = (x ?? {}) as Record<string, unknown>;
    const num = (k: Dial) => {
      const n = Number(l[k]);
      return Number.isFinite(n) ? Math.max(RANGE[k][0], Math.min(RANGE[k][1], n)) : base[k];
    };
    return {
      shape: pick(SHAPES, l.shape, base.shape), at: pick(PLACES, l.at, base.at), motion: pick(MOTIONS, l.motion, base.motion), when: pick(MOMENTS, l.when, base.when), lie: pick(LIES, l.lie, base.lie),
      color: color(l.color, base.color), shade: color(l.shade, base.shade), glow: l.glow === true,
      count: Math.round(num("count")), size: num("size"), spread: num("spread"), height: num("height"), delay: num("delay"), time: num("time"), spin: num("spin"),
      ...([1, 2, 3].includes(Number(l.step)) ? { step: Number(l.step) } : {}),
      ...(l.word ? { word: text(l.word, MAX_WORD) } : {}), ...(l.drawing ? { drawing: cleanDrawing(l.drawing) } : {}),
    };
  });
  const w = raw.world as Record<string, unknown> | null | undefined;
  const mark = Number(w?.mark);
  return {
    layers,
    world: w ? { sky: color(w.sky, "#1a0d2e"), glow: color(w.glow, "#c22f52"), floor: color(w.floor, "#120a1e"), mark: Number.isInteger(mark) && mark >= 0 && mark < layers.length ? mark : -1 } : null,
  };
}
export function cleanLines(v: unknown): Lines {
  const l = (v ?? {}) as Record<string, unknown>;
  return { cast: text(l.cast, MAX_LINE).trim(), finish: text(l.finish, MAX_LINE).trim(), voice: pick(VOICES, l.voice, "calm") };
}

/** Repeatable randomness: the same piece of the same layer always lands in the same place. */
const seed = (i: number, salt: number) => {
  const n = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
/** Pieces that look right at any angle. The rest stay the right way up. */
const TUMBLES = new Set<Shape>(["star", "shard", "petal", "feather", "smoke", "slash"]);
/** Pieces that point the way they fly. */
export const POINTS = new Set<Shape>(["spike", "shard", "bolt", "drop", "feather", "slash", "petal"]);
const smooth = (u: number) => u * u * (3 - 2 * u);

/** `way`: the ground a drawn attack covers, 0 to 1, after how many seconds it sets off, and how long it takes. */
export interface Scene { me: Spot; foe: Spot; target: Spot; way?: { at: (u: number) => Spot; from: number; run: number; /** how far it got, once it has struck something */ until?: number } | null }
export interface Spot { x: number; y: number; z: number }
export interface Placed extends Spot { size: number; alpha: number; roll: number; /** radians it faces, for upright pieces */ turn: number }

/** Where piece i of a layer is, `age` seconds after its moment. Null before it starts and after it ends. */
export function place(l: Layer, i: number, age: number, at: Scene, loops: boolean): Placed | null {
  // Pieces that rain, rise or loop come one after another; the rest move as one.
  const stream = loops && l.motion !== "still" && l.motion !== "orbit" ? i / l.count : l.motion === "rise" || l.motion === "fall" || l.motion === "shoot" ? seed(i, 5) * 0.35 : 0;
  const way = loops ? null : at.way;
  // On a drawn path, what lies along it appears as the attack comes by, and what flies follows it round every bend.
  if (way && l.at === "path" && l.motion !== "shoot") {
    if ((i + 0.5) / l.count > (way.until ?? 1)) return null;
    age -= way.from + (way.run * (i + 0.5)) / l.count;
  }
  if (way && l.motion === "shoot") {
    const late = l.count === 1 ? 0 : (i / l.count) * 0.22;
    const k = (age - l.delay - way.from) / way.run - late;
    if (age < l.delay || k >= (way.until ?? 1)) return null;
    const c = way.at(Math.max(0, k)), n = way.at(Math.min(1, Math.max(0, k) + 0.02));
    const wide = l.count === 1 ? 0 : l.spread * 0.5 * (seed(i, 2) - 0.5);
    const turn = Math.atan2(n.x - c.x, n.z - c.z);
    return {
      x: c.x + Math.cos(turn) * wide, z: c.z - Math.sin(turn) * wide, turn, roll: (l.count > 1 && TUMBLES.has(l.shape) ? seed(i, 4) * 6.28 : 0) + age * l.spin * 6.28,
      y: l.lie === "ground" ? c.y + 0.07 + (i % 6) * 0.004 : c.y + l.height + (l.count === 1 ? 0 : (seed(i, 6) - 0.5) * l.spread * 0.4),
      size: l.size * (l.count === 1 ? 1 : 1 - late * 2.2) * (k < 0 ? Math.min(1, (age - l.delay) / Math.max(0.05, way.from - l.delay)) : 1), alpha: Math.min(1, (1 - k) * 10),
    };
  }
  let u = (age - l.delay) / l.time - (loops ? 0 : stream);
  if (u < 0) return null;
  if (loops) u = l.motion === "still" || l.motion === "orbit" ? u : (u + stream) % 1;
  else if ((u /= 1 - stream) >= 1) return null;
  const steady = loops && (l.motion === "still" || l.motion === "orbit");
  const shown = steady ? Math.min(1, u * 4) : 1;
  const c = way && l.at === "path" ? way.at((i + 0.5) / l.count) : l.at === "me" ? at.me : l.at === "foe" ? at.foe : l.at === "arena" ? { x: 0, y: 0, z: 0 } : l.at === "target" ? at.target
    : { x: (at.me.x + at.target.x) / 2, y: (at.me.y + at.target.y) / 2, z: (at.me.z + at.target.z) / 2 };
  const a = (i / l.count) * Math.PI * 2 + (l.count > 1 ? seed(i, 1) * 0.5 : 0);
  // A lone piece belongs in the middle; many fill the area evenly.
  const r = l.count === 1 ? 0 : l.spread * Math.sqrt(0.12 + 0.88 * seed(i, 2));
  const out = 1 - (1 - u) ** 3;
  const p: Placed = { x: c.x, y: c.y + l.height, z: c.z, size: l.size * (0.75 + 0.5 * (l.count === 1 ? 0.5 : seed(i, 3))), alpha: shown, roll: (l.count === 1 || !TUMBLES.has(l.shape) ? 0 : seed(i, 4) * 6.28) + age * l.spin * 6.28, turn: a };
  const ring = (d: number, angle = a) => {
    p.x += Math.sin(angle) * d;
    p.z += Math.cos(angle) * d;
  };
  const fade = Math.min(1, u * 8, (1 - u) * 3);
  if (l.motion === "burst") {
    if (l.count === 1) p.size *= 0.15 + 0.85 * out + l.spread * 0.25 * out;
    else ring(l.spread * out * (0.6 + 0.4 * seed(i, 2)));
    p.y += l.lie === "ground" || l.count === 1 ? 0 : (seed(i, 6) - 0.35) * l.spread * 0.6 * out;
    p.alpha = Math.min(1, (1 - u) * 2.4);
    if (l.count > 1 && l.lie === "ground") p.roll = a;
  } else if (l.motion === "gather") {
    if (l.count === 1) p.size *= 1 + (1 - smooth(u)) * (1 + l.spread * 0.4);
    else ring(l.spread * (1 - u * u));
    p.alpha = Math.min(1, u * 4, (1 - u) * 6);
  } else if (l.motion === "rise") {
    ring(r);
    p.y = c.y + l.height * u;
    p.alpha = fade;
  } else if (l.motion === "fall") {
    ring(r);
    p.y = c.y + Math.max(l.height, 1) * (1 - u * u);
    p.alpha = Math.min(1, u * 8, (1 - u) * 5);
  } else if (l.motion === "orbit") {
    ring(l.count === 1 ? l.spread : l.spread, (i / l.count) * Math.PI * 2 + age * (l.spin || 0.5) * 6.28);
    p.turn = (i / l.count) * Math.PI * 2 + age * (l.spin || 0.5) * 6.28;
    p.roll = 0;
    if (!steady) p.alpha = fade;
  } else if (l.motion === "swirl") {
    const w = a + u * 7 * (l.spin < 0 ? -1 : 1);
    ring(l.spread * (0.35 + 0.65 * u), w);
    p.turn = w;
    p.y = c.y + l.height * u;
    p.alpha = fade;
  } else if (l.motion === "shoot") {
    const k = u * u * (1.6 - 0.6 * u);
    const wide = l.count === 1 ? 0 : l.spread * (1 - k) * (seed(i, 2) - 0.5);
    const d = Math.hypot(at.target.x - at.me.x, at.target.z - at.me.z) || 1;
    p.x = at.me.x + (at.target.x - at.me.x) * k + ((at.target.z - at.me.z) / d) * wide;
    p.z = at.me.z + (at.target.z - at.me.z) * k - ((at.target.x - at.me.x) / d) * wide;
    p.y = at.me.y + (at.target.y - at.me.y) * k + l.height + (l.count === 1 ? 0 : (seed(i, 6) - 0.5) * l.spread * 0.4 * (1 - k));
    p.turn = Math.atan2(at.target.x - at.me.x, at.target.z - at.me.z);
    p.alpha = Math.min(1, u * 10, (1 - u) * 10);
  } else if (l.motion === "erupt") {
    ring(r);
    const up = Math.min(1, u * 5);
    p.y = c.y + p.size * (0.5 * up * (2 - up) - (u > 0.8 ? (u - 0.8) * 5 : 0));
    p.size *= 0.3 + 0.7 * up;
    p.roll = 0;
    p.alpha = Math.min(1, (1 - u) * 5);
  } else {
    if (l.count > 1) ring(r);
    if (!steady) p.alpha = fade;
  }
  if (l.lie === "ground") p.y = c.y + 0.07 + (i % 6) * 0.004;
  return p;
}

/** Seconds until the last piece of a layer is gone. */
export const ends = (l: Layer) => l.delay + l.time;
