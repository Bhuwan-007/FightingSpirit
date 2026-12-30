// Technique data, pricing and wording. Mirrors docs/technique-rules.md.
// Players build their own from these pieces; the four at the bottom are made of the same ones.

export type Trigger = "press" | "charge" | "hits" | "repeat" | "dodge" | "last";
export type EffectKind =
  | "damage" | "push" | "pull" | "stun" | "slow" | "seal"
  | "heal" | "shield" | "haste" | "echo" | "reshape" | "rule" | "screen";
export type Vow = "rooted" | "heavy" | "blood" | "telegraph" | "weak" | "once";
export type Counter = "hit2" | "far" | "parry" | "launch" | "object" | "outplay";
/** How the effects that need to connect get to the opponent. */
export type Reach = "burst" | "line" | "spot" | "all";
export type Sealable = "heavy" | "parry" | "jump";

export interface Part {
  kind: EffectKind;
  /** damage, health, or tenths of a second of stun */
  power?: number;
  /** the move a seal takes away */
  move?: Sealable;
}

export interface Technique {
  id: string;
  name: string;
  type: string;
  trigger: Trigger;
  /** one to three, all at once */
  effects: Part[];
  reach?: Reach;
  /** seconds, for the effects that last */
  duration: number;
  vows: Vow[];
  counter: Counter;
  rule: string;
  beat: string;
}

export const BUDGET = 40;
export const MAX_PARTS = 3;
const MAX_VOW_DISCOUNT = 35;
const MAX_ENERGY = 100;

export const TRIGGERS: Record<Trigger, { name: string; when: string; mult: number }> = {
  press: { name: "Press", when: "I press the technique key", mult: 1 },
  charge: { name: "Charge", when: "I stand still and charge for 1.5s", mult: 0.8 },
  hits: { name: "Three hits", when: "I land 3 hits without being hit", mult: 0.7 },
  repeat: { name: "Pattern", when: "they use one move 3 times in a row", mult: 0.7 },
  dodge: { name: "Dodge", when: "they dodge", mult: 0.8 },
  last: { name: "Last stand", when: "I fall below 30 health, once a round", mult: 0.6 },
};

interface EffectInfo {
  name: string;
  about: string;
  /** flat, or for each point of power */
  price: number;
  /** added once: any damage also interrupts */
  base?: number;
  power?: { min: number; max: number; start: number; step: number; unit: string };
  /** lasts for the technique's duration, up to this many seconds */
  max?: number;
  /** has to connect with the opponent, who can get out of the way */
  aimed?: boolean;
}
export const EFFECTS: Record<EffectKind, EffectInfo> = {
  damage: { name: "Damage", about: "Hurts whoever it catches", price: 2, base: 8, power: { min: 5, max: 20, start: 12, step: 1, unit: "health" }, aimed: true },
  push: { name: "Blow away", about: "Throws them back, into walls if there are any", price: 10, aimed: true },
  pull: { name: "Drag in", about: "Yanks them right in front of you", price: 10, aimed: true },
  stun: { name: "Stun", about: "They can't act. Then they are safe from stuns for 4s", price: 3, power: { min: 3, max: 10, start: 5, step: 1, unit: "tenths of a second" }, aimed: true },
  slow: { name: "Slow them", about: "They move 30% slower", price: 15, max: 10, aimed: true },
  seal: { name: "Seal a move", about: "Takes one move away from them", price: 20, max: 4, aimed: true },
  heal: { name: "Heal", about: "Gives you health back, up to 20 a round", price: 2.5, power: { min: 5, max: 15, start: 10, step: 1, unit: "health" } },
  shield: { name: "Shield", about: "Soaks up damage for 5s, and counts towards the same 20 a round", price: 2.5, power: { min: 5, max: 15, start: 10, step: 1, unit: "health" } },
  haste: { name: "Speed up", about: "You move 30% faster", price: 15, max: 10 },
  echo: { name: "Ghost", about: "A ghost repeats your last 4s for half damage", price: 25 },
  reshape: { name: "Shrink the arena", about: "The edge closes in to 5 m", price: 25, max: 10 },
  rule: { name: "Forbid a move", about: "The move they used last costs them 8 health each time", price: 20, max: 10 },
  screen: { name: "Scramble the screen", about: "Their health bars, energy and timer turn to noise", price: 10, max: 5 },
};
export const REACHES: Record<Reach, { name: string; about: string; mult: number; delay: number }> = {
  burst: { name: "Around me", about: "Everything within 3.2 m of you", mult: 0.9, delay: 24 },
  line: { name: "Straight line", about: "9 m ahead, stopped by pillars", mult: 1, delay: 28 },
  spot: { name: "Under them", about: "Lands where they stood 0.7s before", mult: 1.1, delay: 42 },
  all: { name: "Everywhere", about: "The whole arena. Only a dodge at the right moment escapes it", mult: 1.4, delay: 54 },
};
export const VOWS: Record<Vow, { name: string; about: string; off: number }> = {
  rooted: { name: "Rooted", about: "I can't dodge while it lasts", off: 15 },
  heavy: { name: "Heavy", about: "I am 30% slower while it lasts", off: 10 },
  blood: { name: "Blood price", about: "Every use costs me 10 health", off: 15 },
  telegraph: { name: "Telegraph", about: "A 1s warning first, and a hit cancels it", off: 10 },
  weak: { name: "Weak hands", about: "My punches do a quarter less damage all match", off: 20 },
  once: { name: "One chance", about: "Usable once a round", off: 20 },
};
export const COUNTERS: Record<Counter, { name: string; about: string }> = {
  hit2: { name: "Two hits", about: "Hit the caster twice." },
  far: { name: "Distance", about: "Get 8 m away from the caster." },
  parry: { name: "Parry", about: "Parry the caster once." },
  launch: { name: "Launcher", about: "Knock the caster into the air." },
  object: { name: "Break it", about: "Break the ghost (20 health)." },
  outplay: { name: "Outplay", about: "Hit the caster twice with any other move." },
};
export const SEALABLE: Record<Sealable, string> = { heavy: "heavy attacks", parry: "parrying", jump: "jumping" };

export const has = (t: Technique, kind: EffectKind) => t.effects.some((e) => e.kind === kind);
export const isAimed = (t: Technique) => t.effects.some((e) => EFFECTS[e.kind].aimed);
export const lasts = (t: Technique) => t.effects.some((e) => EFFECTS[e.kind].max);
/** The longest it may last: the strictest of its effects decides. */
export const longest = (t: Technique) => Math.min(...t.effects.map((e) => EFFECTS[e.kind].max ?? 10));
/** Ticks between using it and it taking hold. */
export const castDelay = (t: Technique) =>
  (isAimed(t) ? REACHES[t.reach ?? "burst"].delay : 0) + (t.vows.includes("telegraph") ? 60 : 0) + (t.trigger === "charge" ? 90 : 0);

const timeMult = (s: number) => (s <= 3 ? 0.7 : s <= 5 ? 1 : 1.5);

function partPrice(p: Part, t: Technique) {
  const e = EFFECTS[p.kind];
  return (e.price * (e.power ? p.power ?? e.power.start : 1) + (e.base ?? 0)) * (e.max ? timeMult(t.duration) : 1) * (e.aimed ? REACHES[t.reach ?? "burst"].mult : 1);
}

/** Energy spent each time the technique fires (vows do not reduce it). */
export const energyCost = (t: Technique): number => Math.round(t.effects.reduce((sum, p) => sum + partPrice(p, t), 0) * TRIGGERS[t.trigger].mult);

/** Price against the build budget, after vows. */
export function buildPrice(t: Technique): number {
  const off = Math.min(MAX_VOW_DISCOUNT, t.vows.reduce((sum, v) => sum + VOWS[v].off, 0));
  return Math.round(energyCost(t) * (1 - off / 100));
}

/** Why a vow cannot be taken, or null if it can. */
export function vowProblem(t: Technique, v: Vow): string | null {
  if ((v === "rooted" || v === "heavy") && (!lasts(t) || t.duration < 3)) return "needs an effect that lasts 3s or more";
  if (v === "telegraph" && t.trigger === "charge") return "a charge is already a warning";
  if (v === "weak" && t.trigger === "hits") return "not with Three hits";
  if (v === "once" && t.trigger === "last") return "Last stand is already once a round";
  return null;
}

/** The weaknesses that make sense for a technique. */
export function countersFor(t: Technique): Counter[] {
  if (!lasts(t)) return has(t, "echo") ? ["object"] : ["hit2"];
  return [...(has(t, "rule") ? ["outplay" as const] : []), "hit2", "far", "parry", "launch"];
}

export function validate(t: Technique): string[] {
  const errors: string[] = [];
  if (t.effects.length === 0) errors.push("pick at least one effect");
  if (t.effects.length > MAX_PARTS) errors.push(`no more than ${MAX_PARTS} effects`);
  if (new Set(t.effects.map((e) => e.kind)).size !== t.effects.length) errors.push("an effect is listed twice");
  for (const p of t.effects) {
    const lim = EFFECTS[p.kind].power;
    if (lim && !((p.power ?? lim.start) >= lim.min && (p.power ?? lim.start) <= lim.max)) errors.push(`${EFFECTS[p.kind].name.toLowerCase()} is outside its limit`);
  }
  if (lasts(t) && !(t.duration > 0 && t.duration <= longest(t))) errors.push(`it can last ${longest(t)}s at most`);
  if (new Set(t.vows).size !== t.vows.length) errors.push("a vow is listed twice");
  for (const v of t.vows) {
    const why = vowProblem(t, v);
    if (why) errors.push(`${VOWS[v].name}: ${why}`);
  }
  if (t.effects.length > 0 && !countersFor(t).includes(t.counter)) errors.push("that weakness doesn't fit these effects");
  if (buildPrice(t) > BUDGET) errors.push(`${buildPrice(t) - BUDGET} over budget`);
  else if (energyCost(t) > MAX_ENERGY) errors.push(`needs ${energyCost(t)} energy, and you can only hold ${MAX_ENERGY}`);
  return errors;
}

const list = (all: string[]) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);

/** Puts the pieces into words, so nobody has to explain their own technique. */
export function describe(t: Technique): { rule: string; beat: string } {
  const say = (p: Part) => {
    const n = p.power ?? EFFECTS[p.kind].power?.start ?? 0;
    return {
      damage: `deals ${n} damage`, push: "blows them away", pull: "drags them in", stun: `stuns for ${n / 10}s`, slow: "slows them", seal: `seals their ${{ heavy: "heavy attack", parry: "parry", jump: "jump" }[p.move ?? "heavy"]}`,
      heal: `heals the caster for ${n}`, shield: `shields the caster for ${n}`, haste: "speeds the caster up", echo: "releases a ghost that repeats the caster's last 4s", reshape: "shrinks the arena", rule: "makes their last move cost 8 health", screen: "scrambles their screen",
    }[p.kind];
  };
  const when = { press: "On a press", charge: "After a 1.5s charge", hits: "After 3 clean hits", repeat: "When the opponent repeats a move 3 times", dodge: "When the opponent dodges", last: "Once below 30 health" }[t.trigger];
  const where = isAimed(t) ? { burst: "around the caster", line: "in a straight line", spot: "where the opponent stood", all: "across the whole arena" }[t.reach ?? "burst"] : "";
  const aimed = t.effects.filter((p) => EFFECTS[p.kind].aimed).map(say);
  const rest = t.effects.filter((p) => !EFFECTS[p.kind].aimed).map(say);
  const vows = t.vows.map((v) => ({ rooted: "can't dodge meanwhile", heavy: "is slower meanwhile", blood: "pays 10 health", telegraph: "gives a 1s warning", weak: "punches a quarter weaker", once: "has one use a round" })[v]);
  const beat = [
    isAimed(t) ? { burst: "Step out of the ring before it lands.", line: "Step off the line, or stand behind a pillar.", spot: "Keep moving, so it lands behind you.", all: "Dodge at the moment it lands." }[t.reach ?? "burst"] : "",
    t.trigger === "charge" || t.vows.includes("telegraph") ? "Any hit before it lands cancels it." : "",
    has(t, "echo") && t.counter !== "object" ? "Break the ghost (20 health)." : "",
    lasts(t) || t.counter === "object" ? `To end it: ${COUNTERS[t.counter].about.charAt(0).toLowerCase()}${COUNTERS[t.counter].about.slice(1)}` : "",
    !isAimed(t) && !lasts(t) && !has(t, "echo") ? "Stop the trigger: once it fires there is no undoing it." : "",
  ];
  return {
    rule: `${when}, it ${list(aimed.length ? aimed : rest)}${where ? ` ${where}` : ""}${aimed.length && rest.length ? `. It also ${list(rest)}` : ""}.${lasts(t) ? ` It lasts ${t.duration}s.` : ""}${vows.length ? ` The caster ${list(vows)}.` : ""}`,
    beat: beat.filter(Boolean).join(" "),
  };
}

export const TECHNIQUES: Technique[] = [
  {
    id: "closing-world",
    name: "Closing World",
    type: "Space",
    trigger: "hits",
    effects: [{ kind: "reshape" }],
    duration: 10,
    vows: ["rooted"],
    counter: "hit2",
    rule: "Land 3 hits without being hit and the arena shrinks for 10s. While it lasts, the caster can't dodge.",
    beat: "Hit the caster twice.",
  },
  {
    id: "yesterdays-body",
    name: "Yesterday's Body",
    type: "Time",
    trigger: "press",
    effects: [{ kind: "echo" }],
    duration: 4,
    vows: [],
    counter: "object",
    rule: "Press to release a ghost that repeats the caster's last 4s. Its hits deal half damage.",
    beat: "Break the ghost (20 health) or leave the path it is repeating.",
  },
  {
    id: "guilty-step",
    name: "Guilty Step",
    type: "Psychology",
    trigger: "repeat",
    effects: [{ kind: "rule" }],
    duration: 10,
    vows: [],
    counter: "outplay",
    rule: "When the opponent uses one move 3 times in a row, that move costs them 8 health for 10s.",
    beat: "Mix your moves. To end it, hit the caster twice with any other move.",
  },
  {
    id: "broken-hud",
    name: "Broken HUD",
    type: "Fourth wall",
    trigger: "press",
    effects: [{ kind: "screen" }],
    duration: 5,
    vows: [],
    counter: "hit2",
    rule: "Press to scramble the opponent's health bars, energy and timer for 5s.",
    beat: "Hit the caster twice, and watch the fight instead of the bars.",
  },
];

export const techniqueById = (id: string | null): Technique | null =>
  TECHNIQUES.find((t) => t.id === id) ?? null;
