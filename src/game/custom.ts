// Techniques made by players: rules, look and lines together. Saved in the browser and shared as a code.
import { cleanLines, cleanLook, layer, type Lines, type Look } from "./look";
import { cleanPath, READY_PATHS, tidy } from "./path";
import { AFTER, countersFor, COUNTERS, describe, EFFECTS, LINKS, MAX_STEPS, REACHES, type Link, type Step, SEALABLE, TECHNIQUES, TRIGGERS, VOWS, type Counter, type EffectKind, type Part, type Reach, type Sealable, type Technique, type Trigger, type Vow } from "./techniques";

export interface Made extends Technique {
  /** has its own hand-made fire, body motion and camera work, which the creator cannot change */
  film?: boolean;
  /** draws its own invisible cuts */
  cuts?: boolean;
  look: Look; lines: Lines }

export const MAX_NAME = 28;
/** Names that belong to other people's stories. A player report handles the rest. */
const TAKEN = ["jujutsu", "gojo", "sukuna", "limitless", "malevolent shrine", "infinite void", "unlimited void", "hollow purple", "black flash", "ten shadows", "itadori", "megumi", "nobara", "mahito", "geto", "cursed speech", "boogie woogie", "ratio technique", "divergent fist"];
export const nameProblem = (name: string): string | null => {
  const n = name.toLowerCase().replace(/[^a-z]/g, " ").replace(/\s+/g, " ").trim();
  if (!name.trim()) return "give it a name";
  const hit = TAKEN.find((t) => n.includes(t));
  return hit ? `"${hit}" belongs to another story, so pick your own name` : null;
};

/** Keeps the wording and the weakness in step with the pieces. */
export function finish<T extends Technique>(t: T): T {
  const fits = countersFor(t);
  const fixed = { ...t, counter: fits.includes(t.counter) ? t.counter : fits[0] };
  return { ...fixed, ...describe(fixed) };
}

const own = <T extends string>(from: Record<T, unknown>, v: unknown): v is T => typeof v === "string" && Object.hasOwn(from, v);

/** Rebuilds a technique from untrusted data. Limits are checked separately, by validate. */
export function clean(v: unknown): Made | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  if (!Array.isArray(t.effects) || !own<Trigger>(TRIGGERS, t.trigger)) return null;
  const partsOf = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 6).flatMap((p): Part[] => {
    const kind = (p as Part | null)?.kind;
    if (!own<EffectKind>(EFFECTS, kind)) return [];
    const lim = EFFECTS[kind].power;
    const n = Math.round(Number((p as Part).power));
    const move = (p as Part).move;
    return [{ kind, ...(lim ? { power: Number.isFinite(n) ? n : lim.start } : {}), ...(kind === "seal" ? { move: own<Sealable>(SEALABLE, move) ? move : "heavy" } : {}) }];
  });
  const effects = partsOf(t.effects);
  if (!effects.length) return null;
  const bodyOf = (x: Record<string, unknown>) => {
    const reach = own<Reach>(REACHES, x.reach) ? x.reach : "burst";
    return { reach, ...(reach === "drawn" ? { path: cleanPath(x.path) } : {}), duration: Math.round(Number(x.duration)) || 5 };
  };
  const then = (Array.isArray(t.then) ? t.then : []).slice(0, MAX_STEPS - 1).flatMap((v): Step[] => {
    const x = (v ?? {}) as Record<string, unknown>;
    const parts = partsOf(x.effects);
    const after = Math.round(Number(x.after) * 10) / 10;
    return parts.length ? [{ when: own<Link>(LINKS, x.when) ? x.when : "always", after: Number.isFinite(after) ? Math.max(AFTER.min, Math.min(AFTER.max, after)) : 0.3, effects: parts, ...bodyOf(x) }] : [];
  });
  const short = (x: unknown, most: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, most) : "");
  return finish({
    id: /^my-[a-z0-9]{1,24}$/.test(String(t.id)) ? String(t.id) : newId(), name: short(t.name, MAX_NAME) || "Unnamed", type: short(t.type, 20),
    trigger: t.trigger, effects, ...bodyOf(t), ...(then.length ? { then } : {}),
    vows: Array.isArray(t.vows) ? [...new Set(t.vows.filter((x): x is Vow => own<Vow>(VOWS, x)))] : [],
    counter: own<Counter>(COUNTERS, t.counter) ? t.counter : "hit2", rule: "", beat: "", look: cleanLook(t.look), lines: cleanLines(t.lines),
  });
}

let made = 0;
export const newId = () => `my-${Date.now().toString(36)}${(made++).toString(36)}`;

export const toCode = (t: Made) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ ...t, id: undefined, rule: undefined, beat: undefined }))));
export function fromCode(code: string): Made | null {
  if (code.length > 60_000) return null;
  try {
    return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.trim()), (c) => c.charCodeAt(0)))));
  } catch {
    return null;
  }
}

const NONE: Lines = { cast: "", finish: "", voice: "calm" };
const make = (id: string, name: string, type: string, rules: Pick<Technique, "trigger" | "effects"> & Partial<Technique>, look: Look, lines: Partial<Lines>): Made =>
  finish({ id, name, type, reach: "burst", duration: 5, vows: [], counter: "hit2", rule: "", beat: "", ...rules, look, lines: { ...NONE, ...lines } });

/** Ready to play, and to take apart as a starting point. */
export const EXAMPLES: Made[] = [
  // A trial of the feel, after Sukuna in Jujutsu Kaisen. Private use only: it needs its own name and idea before this game is published.
  { ...make("dismantle", "Dismantle", "Trial: after Sukuna", { trigger: "press", effects: [{ kind: "damage", power: 16 }], reach: "line", vows: ["weak"] }, {
    world: null, layers: [layer({ shape: "slash", at: "target", when: "land", count: 5, spread: 0.8, size: 2.6, height: 1.1, time: 0.35, color: "#ffffff", shade: "#7a0f2b" })],
  }, { cast: "", finish: "Know your place.", voice: "cold" }), cuts: true,
    domain: { name: "Malevolent Shrine", rule: "Every 0.75s a cut lands on whoever is inside, wherever they stand.", seconds: 8, every: 0.75, damage: 5 } },
  { ...make("cinder-script", "Cinder Script", "Fire", { trigger: "press", effects: [{ kind: "damage", power: 16 }, { kind: "push" }], reach: "line", vows: ["once"] }, {
    world: null, layers: [
      layer({ shape: "flame", motion: "swirl", count: 14, spread: 1.4, size: 0.5, height: 1.2, time: 0.45, color: "#ff9b3d", shade: "#d8342c", glow: true }),
      layer({ shape: "flame", at: "path", when: "land", motion: "erupt", count: 24, spread: 0.7, size: 2, time: 0.9, color: "#ffb347", shade: "#d8342c", glow: true }),
    ],
  }, { cast: "", finish: "That was the last page.", voice: "calm" }), film: true },
  make("last-candle", "Last Candle", "Fire", { trigger: "last", effects: [{ kind: "damage", power: 15 }, { kind: "shield", power: 10 }, { kind: "haste" }], duration: 10, vows: ["telegraph", "blood"] }, {
    world: null, layers: [
      layer({ shape: "flame", motion: "gather", count: 14, spread: 3.2, size: 0.7, height: 0.6, time: 1.3, color: "#ff9b3d", shade: "#d8342c", glow: true }),
      layer({ shape: "ring", when: "land", lie: "ground", count: 1, size: 3, spread: 5, time: 0.6, color: "#ffd35c", shade: "#e0492f", glow: true }),
      layer({ shape: "flame", when: "land", motion: "erupt", count: 22, spread: 3.2, size: 1.7, time: 0.9, color: "#ffb347", shade: "#d8342c", glow: true }),
      layer({ shape: "flame", when: "during", motion: "swirl", count: 9, spread: 0.7, size: 0.4, height: 2, time: 1.1, color: "#ffb347", shade: "#d8342c", glow: true }),
    ],
  }, { cast: "One candle left. That is plenty.", finish: "You should have blown it out.", voice: "calm" }),
  make("drowned-bell", "Drowned Bell", "Water", { trigger: "charge", effects: [{ kind: "damage", power: 8 }, { kind: "slow" }], reach: "all", duration: 5, vows: ["rooted"] }, {
    world: { sky: "#06283d", glow: "#2fa5b8", floor: "#0b3a52", mark: 0 }, layers: [
      layer({ shape: "bell", motion: "fall", count: 1, size: 3, height: 5, time: 1.6, color: "#4fb8b0", shade: "#1e5f6b" }),
      layer({ shape: "ring", at: "me", when: "land", lie: "ground", count: 1, size: 5, spread: 12, time: 1.2, color: "#9ff0ff", shade: "#2f87b8", glow: true }),
      layer({ shape: "drop", at: "arena", when: "during", motion: "rise", count: 40, spread: 11, size: 0.35, height: 4, time: 2.6, color: "#8fe4ff", shade: "#2f87b8" }),
    ],
  }, { cast: "Listen. The sea is ringing.", finish: "Sink quietly.", voice: "whisper" }),
  make("red-interest", "Red Interest", "Blood", { trigger: "press", effects: [{ kind: "damage", power: 14 }, { kind: "push" }], reach: "line", vows: ["blood"] }, {
    world: null, layers: [
      layer({ shape: "drop", motion: "gather", count: 16, spread: 1.6, size: 0.3, height: 1.3, time: 0.4, color: "#e02846", shade: "#7a0f2b" }),
      layer({ shape: "spike", at: "path", motion: "shoot", count: 5, spread: 0.9, size: 1.6, height: 1.2, delay: 0.25, time: 0.4, color: "#e02846", shade: "#7a0f2b", glow: true }),
      layer({ shape: "slash", at: "target", when: "land", count: 3, spread: 0.8, size: 2.4, height: 1.1, time: 0.4, color: "#ff5a6e", shade: "#7a0f2b", glow: true }),
    ],
  }, { cast: "", finish: "Paid in full.", voice: "cold" }),
  make("marionette-hour", "Marionette Hour", "Manipulation", { trigger: "repeat", effects: [{ kind: "damage", power: 8 }, { kind: "pull" }, { kind: "stun", power: 5 }], reach: "spot" }, {
    world: null, layers: [
      layer({ shape: "hand", at: "foe", motion: "fall", count: 1, size: 2.6, height: 4.4, time: 0.8, color: "#e9dfff", shade: "#7d62b8" }),
      layer({ shape: "chain", at: "target", when: "land", motion: "fall", count: 9, spread: 1.1, size: 1.6, height: 3, time: 0.9, color: "#c9b2ff", shade: "#5b3f9c", glow: true }),
    ],
  }, { cast: "Again? I know that step by heart.", finish: "The strings were always there.", voice: "calm" }),
  make("quiet-kingdom", "Quiet Kingdom", "Sound", { trigger: "press", effects: [{ kind: "slow" }, { kind: "seal", move: "parry" }], duration: 4, vows: ["heavy"], counter: "launch" }, {
    world: null, layers: [
      layer({ shape: "word", word: "HUSH", lie: "ground", count: 1, size: 5, spread: 0, time: 0.9, color: "#f4f0ff", shade: "#5e6b9c" }),
      layer({ shape: "ring", when: "land", motion: "gather", lie: "ground", count: 1, size: 3, spread: 3, time: 0.6, color: "#aebcff", shade: "#4a5a9c", glow: true }),
      layer({ shape: "feather", when: "during", at: "foe", motion: "fall", count: 10, spread: 1.4, size: 0.45, height: 2.6, time: 1.8, color: "#ffffff", shade: "#8b97c9" }),
    ],
  }, { cast: "", finish: "Shh.", voice: "whisper" }),
  make("no-room-left", "No Room Left", "Space", { trigger: "hits", effects: [{ kind: "reshape" }, { kind: "slow" }], reach: "all", duration: 10, vows: ["rooted", "blood"] }, {
    world: { sky: "#140a24", glow: "#c2305c", floor: "#1c0f2e", mark: 0 }, layers: [
      layer({ shape: "eye", at: "me", motion: "burst", count: 1, size: 3.4, height: 2.6, time: 1, color: "#ffd9e2", shade: "#c2305c", glow: true }),
      layer({ shape: "shard", at: "arena", when: "during", motion: "orbit", lie: "upright", count: 18, spread: 6.4, size: 1.6, height: 1.6, time: 3, spin: 0.05, color: "#6b3a8f", shade: "#2a1440" }),
      layer({ shape: "eye", at: "arena", when: "during", motion: "orbit", lie: "upright", count: 6, spread: 7.4, size: 2.2, height: 3.8, time: 3, spin: -0.04, color: "#ffd9e2", shade: "#c2305c" }),
    ],
  }, { cast: "Every wall here belongs to me.", finish: "There was no room for two.", voice: "cold" }),
  // Three that are built from steps and drawn paths.
  make("red-thread", "Red Thread", "Fate", {
    trigger: "press", effects: [{ kind: "pull" }], reach: "drawn",
    // Swings wide to the right and comes back in from the side.
    path: { points: tidy(READY_PATHS.me[1][1], "me"), from: "me", pace: "steady" },
    then: [{ when: "hit", after: 0.2, effects: [{ kind: "damage", power: 12 }], reach: "burst", duration: 5 }],
  }, {
    world: null, layers: [
      layer({ shape: "chain", at: "path", step: 1, motion: "still", count: 40, spread: 0, size: 0.42, height: 1, time: 0.9, color: "#ff3d5e", shade: "#7a0f2b", glow: true }),
      layer({ shape: "spike", step: 1, motion: "shoot", count: 5, spread: 0.7, size: 0.7, height: 1, time: 0.7, color: "#ff8a9d", shade: "#c21d40", glow: true }),
      layer({ shape: "slash", at: "target", step: 2, when: "land", count: 7, spread: 1.6, size: 2.6, height: 1.1, time: 0.45, color: "#ff3d5e", shade: "#7a0f2b", glow: true }),
      layer({ shape: "ring", at: "target", step: 2, when: "land", lie: "ground", count: 1, size: 2, spread: 5, time: 0.5, color: "#ff8a9d", shade: "#c21d40" }),
    ],
  }, { cast: "We were always going to meet.", finish: "The thread does not break.", voice: "calm" }),
  make("moth-lantern", "Moth Lantern", "Light", {
    trigger: "press", effects: [{ kind: "damage", power: 5 }], reach: "drawn", vows: ["heavy"], duration: 4,
    path: { points: tidy(READY_PATHS.them[0][1], "them"), from: "them", pace: "steady" },
    then: [{ when: "miss", after: 0.3, effects: [{ kind: "slow" }], reach: "spot", duration: 3 }],
  }, {
    world: null, layers: [
      layer({ shape: "petal", step: 1, motion: "shoot", count: 9, spread: 1, size: 0.5, height: 1.1, time: 0.8, spin: 0.8, color: "#ffe9a8", shade: "#c98a2b", glow: true }),
      layer({ shape: "orb", at: "path", step: 1, motion: "rise", count: 30, spread: 0.3, size: 0.2, height: 1.6, time: 0.9, color: "#fff3c9", shade: "#e0a63a", glow: true }),
      layer({ shape: "petal", at: "target", step: 2, motion: "fall", count: 18, spread: 1.6, size: 0.4, height: 3, time: 1, color: "#d9cfff", shade: "#6f5bb0" }),
      layer({ shape: "eye", at: "target", step: 2, when: "land", lie: "ground", count: 1, size: 3.2, spread: 1, time: 0.8, color: "#ffe9a8", shade: "#7d62b8", glow: true }),
    ],
  }, { cast: "Come to the light.", finish: "They always circle back.", voice: "whisper" }),
  make("second-page", "Second Page", "Ink", {
    trigger: "press", effects: [{ kind: "push" }], reach: "burst", vows: ["telegraph"],
    then: [
      { when: "again", after: 0.2, effects: [{ kind: "damage", power: 5 }], reach: "drawn", duration: 5, path: { points: tidy(READY_PATHS.me[2][1], "me"), from: "me", pace: "fast" } },
    ],
  }, {
    world: null, layers: [
      layer({ shape: "word", word: "ONE", step: 1, lie: "ground", count: 1, size: 3.4, spread: 0, time: 1.2, color: "#f4f0ff", shade: "#39324f" }),
      layer({ shape: "smoke", step: 1, when: "land", count: 16, spread: 3.2, size: 1.1, time: 0.6, color: "#4a4066", shade: "#15101f" }),
      layer({ shape: "smoke", at: "path", step: 2, motion: "still", count: 30, spread: 0.25, size: 0.9, height: 0.7, time: 0.7, color: "#3a2f52", shade: "#120c1e" }),
      layer({ shape: "word", word: "TWO", at: "target", step: 2, when: "land", count: 1, size: 2.4, height: 1.4, time: 0.8, color: "#f4f0ff", shade: "#39324f" }),
    ],
  }, { cast: "", finish: "The end.", voice: "cold" }),
];

/** The four first techniques, with a look of their own. */
const FIRST: Record<string, [Look, Partial<Lines>]> = {
  "closing-world": [{ world: null, layers: [
    layer({ shape: "ring", at: "arena", motion: "gather", lie: "ground", count: 1, size: 9, spread: 5, time: 1.1, color: "#c9a2ff", shade: "#5a3bb0", glow: true }),
    layer({ shape: "shard", at: "arena", motion: "gather", lie: "upright", count: 24, spread: 11, size: 1.2, height: 1.2, time: 1.1, color: "#b48cff", shade: "#4a2f92" }),
  ] }, { finish: "Small world." }],
  "yesterdays-body": [{ world: null, layers: [
    layer({ shape: "ring", motion: "gather", lie: "ground", count: 1, size: 2, spread: 3, time: 0.8, spin: -0.6, color: "#a8fff0", shade: "#2fa08f", glow: true }),
    layer({ shape: "petal", motion: "swirl", count: 14, spread: 1.4, size: 0.3, height: 2.4, time: 1.1, spin: -1, color: "#d6fff7", shade: "#4fb8a8" }),
  ] }, { finish: "I have been here before." }],
  "guilty-step": [{ world: null, layers: [
    layer({ shape: "word", word: "GUILTY", at: "foe", motion: "fall", count: 1, size: 2.6, height: 3.6, time: 0.9, color: "#ff4d6d", shade: "#7a1030" }),
    layer({ shape: "chain", at: "foe", motion: "orbit", count: 8, spread: 1, size: 0.6, height: 0.9, time: 1.4, spin: 0.6, color: "#ffc2cd", shade: "#a02848" }),
  ] }, { finish: "Case closed." }],
  "broken-hud": [{ world: null, layers: [
    layer({ shape: "shard", at: "foe", count: 20, spread: 2.4, size: 0.4, height: 1.4, time: 0.7, color: "#7de3ff", shade: "#d43fb0", glow: true }),
    layer({ shape: "word", word: "ERR", at: "foe", motion: "rise", count: 7, spread: 1.1, size: 0.6, height: 3, time: 1.2, color: "#ff6ad5", shade: "#3a1f6b" }),
  ] }, { finish: "Have you tried turning it off?" }],
};

export const READY: Made[] = [...TECHNIQUES.map((t) => ({ ...t, look: FIRST[t.id][0], lines: { ...NONE, ...FIRST[t.id][1] } })), ...EXAMPLES];

/** A new technique to start from, already within the rules. */
export const blank = (): Made => make(newId(), "", "", { trigger: "press", effects: [{ kind: "damage", power: 8 }], reach: "spot" }, { world: null, layers: [layer({ shape: "ring", at: "target", when: "land", lie: "ground", count: 1, size: 2.4, spread: 4 }), layer({ at: "target", when: "land" })] }, {});
