// Technique data, pricing and wording. Mirrors docs/technique-rules.md.
// Players build their own from these pieces; the four at the bottom are made of the same ones.

import { flightTime, lengthOf, MIN_PATH, pathMult, STRAIGHT, type Path } from "./path";

export type Trigger = "press" | "charge" | "hits" | "repeat" | "dodge" | "last";
export type EffectKind =
  | "damage" | "push" | "pull" | "stun" | "slow" | "seal"
  | "heal" | "shield" | "haste" | "echo" | "reshape" | "rule" | "screen";
export type Vow = "rooted" | "heavy" | "blood" | "telegraph" | "weak" | "once";
export type Counter = "hit2" | "far" | "parry" | "launch" | "object" | "outplay";
/** How the effects that need to connect get to the opponent. */
export type Reach = "burst" | "line" | "spot" | "all" | "drawn";
/** What lets the next step of a chain happen. */
export type Link = "always" | "hit" | "miss" | "dodge" | "near" | "again";
export type Sealable = "heavy" | "parry" | "jump";

export interface Part {
  kind: EffectKind;
  /** damage, health, or tenths of a second of stun */
  power?: number;
  /** the move a seal takes away */
  move?: Sealable;
}

/** One more thing a technique does after the step before it. */
export interface Step {
  when: Link;
  /** seconds between that and this step starting */
  after: number;
  effects: Part[];
  reach?: Reach;
  path?: Path;
  duration: number;
}

/** A place of the caster's own making, opened at full mastery, where their attack can no longer be avoided. */
export interface Domain {
  name: string;
  rule: string;
  seconds: number;
  /** seconds between two cuts */
  every: number;
  damage: number;
}

export interface Technique {
  /** only for hand-made techniques so far */
  domain?: Domain;
  id: string;
  name: string;
  type: string;
  trigger: Trigger;
  /** one to three, all at once */
  effects: Part[];
  reach?: Reach;
  /** the way it flies, when the player has drawn it */
  path?: Path;
  /** the steps after the first */
  then?: Step[];
  /** seconds, for the effects that last */
  duration: number;
  vows: Vow[];
  counter: Counter;
  rule: string;
  beat: string;
}

export const BUDGET = 40;
export const MAX_PARTS = 3;
export const MAX_STEPS = 3;
/** Seconds a step can wait before it starts. The shortest still leaves time to get away. */
export const AFTER = { min: 0.2, max: 2, step: 0.1 };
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

/** `window`: seconds it waits for its moment before the chain is over. */
export const LINKS: Record<Link, { name: string; when: string; about: string; mult: number; window?: number }> = {
  always: { name: "Every time", when: "Then", about: "Whatever happened before", mult: 1 },
  hit: { name: "If it hits", when: "If that hits", about: "Only when the step before caught them", mult: 0.8 },
  miss: { name: "If it misses", when: "If that misses", about: "Only when they got away from the step before", mult: 0.8 },
  dodge: { name: "If they dodge", when: "If they dodge in the next 3s", about: "Waits 3s for a dodge", mult: 0.8, window: 3 },
  near: { name: "If they come close", when: "If they come within 3 m in the next 4s", about: "A trap that waits 4s", mult: 0.85, window: 4 },
  again: { name: "On another press", when: "On another press in the next 3s", about: "You choose the moment, within 3s", mult: 1.1, window: 3 },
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
  drawn: { name: "Along my path", about: "Flies the way you draw it. Walls and pillars stop it", mult: 1, delay: 24 },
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

const split = new WeakMap<Technique, Technique[]>();
/** The steps of a technique, each as a small technique of its own. */
export function stages(t: Technique): Technique[] {
  if (!t.then?.length) return [t];
  let all = split.get(t);
  if (!all) {
    all = [{ ...t, then: undefined }, ...t.then.map((x): Technique => ({
      ...t, then: undefined, domain: undefined, trigger: "press", vows: t.vows.filter((v) => v !== "telegraph"),
      effects: x.effects, reach: x.reach, path: x.path, duration: x.duration,
    }))];
    split.set(t, all);
  }
  return all;
}
export const pathOf = (t: Technique): Path => t.path ?? STRAIGHT;
/** Ticks the head of a drawn attack is on its way. */
export const flightTicks = (t: Technique) => Math.ceil(flightTime(pathOf(t)) * 60);

/** These look at one step: the first, or the one they are given. */
export const has = (t: Technique, kind: EffectKind) => t.effects.some((e) => e.kind === kind);
export const isAimed = (t: Technique) => t.effects.some((e) => EFFECTS[e.kind].aimed);
/** Any of its steps. */
export const lasts = (t: Technique): boolean => stages(t).some((x) => x.effects.some((e) => EFFECTS[e.kind].max));
export const stepLasts = (t: Technique) => t.effects.some((e) => EFFECTS[e.kind].max);
/** The longest it may last: the strictest of its effects decides. */
export const longest = (t: Technique) => Math.min(...t.effects.map((e) => EFFECTS[e.kind].max ?? 10));
/** Ticks between using it and it taking hold. */
export const castDelay = (t: Technique) =>
  (isAimed(t) ? REACHES[t.reach ?? "burst"].delay + (t.reach === "drawn" ? flightTicks(t) + (pathOf(t).from === "them" ? 12 : 0) : 0) : 0) + (t.vows.includes("telegraph") ? 60 : 0) + (t.trigger === "charge" ? 90 : 0);

/** How well someone controls their cursed energy. Below the first grade the technique stays shut. */
export const GRADES = [
  { name: "Raw", from: 0 },
  { name: "Awake", from: 25 },
  { name: "Refined", from: 60 },
  { name: "Mastered", from: 100 },
] as const;
export type Grade = 0 | 1 | 2 | 3;
export const gradeAt = (control: number): Grade => (control >= GRADES[3].from ? 3 : control >= GRADES[2].from ? 2 : control >= GRADES[1].from ? 1 : 0);
/** What each grade does to a technique: strength, how long it lasts, what it costs, and a ghost's share of the damage. */
export const GROWTH = [
  { power: 1, time: 1, cost: 1, echo: 0.5, edge: 5 },
  { power: 1, time: 1, cost: 1, echo: 0.5, edge: 5 },
  { power: 1.15, time: 1.2, cost: 0.9, echo: 0.6, edge: 4.5 },
  { power: 1.3, time: 1.4, cost: 0.8, echo: 0.7, edge: 4 },
];
/** What mastery changes about this technique in particular. */
export function growthOf(t: Technique): string {
  const any = (...kinds: EffectKind[]) => stages(t).some((x) => x.effects.some((e) => kinds.includes(e.kind)));
  const parts = [
    ...(any("damage") ? ["hits harder"] : []),
    ...(any("stun") ? ["stuns longer"] : []),
    ...(any("heal", "shield") ? ["gives back more"] : []),
    ...(any("echo") ? ["the ghost hits harder"] : []),
    ...(any("reshape") ? ["the edge closes tighter"] : []),
    ...(lasts(t) ? ["lasts longer"] : []),
    "costs less",
  ];
  return `With control it ${list(parts)}.${t.domain ? ` Mastered, it opens a domain: ${t.domain.name}.` : ""}`;
}

const timeMult = (s: number) => (s <= 3 ? 0.7 : s <= 5 ? 1 : 1.5);

function partPrice(p: Part, t: Technique) {
  const e = EFFECTS[p.kind];
  return (e.price * (e.power ? p.power ?? e.power.start : 1) + (e.base ?? 0)) * (e.max ? timeMult(t.duration) : 1) * (e.aimed ? (t.reach === "drawn" ? pathMult(pathOf(t)) : REACHES[t.reach ?? "burst"].mult) : 1);
}

const stepPrice = (t: Technique) => t.effects.reduce((sum, p) => sum + partPrice(p, t), 0);

/** Energy spent each time the technique fires (vows do not reduce it). */
export const energyCost = (t: Technique): number => Math.round(stages(t).reduce((all, x, i) => all + stepPrice(x) * (i ? LINKS[t.then![i - 1].when].mult : 1), 0) * TRIGGERS[t.trigger].mult);

/** Price against the build budget, after vows. */
export function buildPrice(t: Technique): number {
  const off = Math.min(MAX_VOW_DISCOUNT, t.vows.reduce((sum, v) => sum + VOWS[v].off, 0));
  return Math.round(energyCost(t) * (1 - off / 100));
}

/** Why a vow cannot be taken, or null if it can. */
export function vowProblem(t: Technique, v: Vow): string | null {
  if ((v === "rooted" || v === "heavy") && !stages(t).some((x) => stepLasts(x) && x.duration >= 3)) return "needs an effect that lasts 3s or more";
  if (v === "telegraph" && t.trigger === "charge") return "a charge is already a warning";
  if (v === "weak" && t.trigger === "hits") return "not with Three hits";
  if (v === "once" && t.trigger === "last") return "Last stand is already once a round";
  return null;
}

/** The weaknesses that make sense for a technique. */
export function countersFor(t: Technique): Counter[] {
  if (!lasts(t)) return stages(t).some((x) => has(x, "echo")) ? ["object"] : ["hit2"];
  return [...(stages(t).some((x) => has(x, "rule")) ? ["outplay" as const] : []), "hit2", "far", "parry", "launch"];
}

export function validate(t: Technique): string[] {
  const errors: string[] = [];
  const all = stages(t);
  if (all.length > MAX_STEPS) errors.push(`no more than ${MAX_STEPS} steps`);
  const single = new Set<EffectKind>();
  all.forEach((x, i) => {
    const say = (what: string) => errors.push(all.length > 1 ? `step ${i + 1}: ${what}` : what);
    if (x.effects.length === 0) say("pick at least one effect");
    if (x.effects.length > MAX_PARTS) say(`no more than ${MAX_PARTS} effects`);
    if (new Set(x.effects.map((e) => e.kind)).size !== x.effects.length) say("an effect is listed twice");
    for (const p of x.effects) {
      const lim = EFFECTS[p.kind].power;
      if (lim && !((p.power ?? lim.start) >= lim.min && (p.power ?? lim.start) <= lim.max)) say(`${EFFECTS[p.kind].name.toLowerCase()} is outside its limit`);
      // Blows may come back in a later step. What lasts would only pile up on itself.
      if (EFFECTS[p.kind].max || p.kind === "echo") {
        if (i && single.has(p.kind)) say(`${EFFECTS[p.kind].name.toLowerCase()} is already in an earlier step`);
        single.add(p.kind);
      }
    }
    if (x.effects.length && stepLasts(x) && !(x.duration > 0 && x.duration <= longest(x))) say(`it can last ${longest(x)}s at most`);
    if (x.reach === "drawn" && lengthOf(pathOf(x).points) < MIN_PATH) say("draw a longer path");
    if (!i) return;
    const link = t.then![i - 1];
    if (!(link.after >= AFTER.min && link.after <= AFTER.max)) say(`it can wait ${AFTER.min} to ${AFTER.max}s`);
    if ((link.when === "hit" || link.when === "miss") && !isAimed(all[i - 1])) say("the step before has nothing that can hit or miss");
  });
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
  const all = stages(t);
  /** What one step does, and where. */
  const act = (x: Technique) => {
    const where = isAimed(x) ? { burst: "around the caster", line: "in a straight line", spot: "where the opponent stood", all: "across the whole arena", drawn: pathOf(x).from === "me" ? "along a drawn path" : "along a path drawn around them" }[x.reach ?? "burst"] : "";
    const aimed = x.effects.filter((p) => EFFECTS[p.kind].aimed).map(say);
    const rest = x.effects.filter((p) => !EFFECTS[p.kind].aimed).map(say);
    return `it ${list(aimed.length ? aimed : rest)}${where ? ` ${where}` : ""}${aimed.length && rest.length ? `. It also ${list(rest)}` : ""}${all.length > 1 && stepLasts(x) ? ` for ${x.duration}s` : ""}`;
  };
  const when = { press: "On a press", charge: "After a 1.5s charge", hits: "After 3 clean hits", repeat: "When the opponent repeats a move 3 times", dodge: "When the opponent dodges", last: "Once below 30 health" }[t.trigger];
  const vows = t.vows.map((v) => ({ rooted: "can't dodge meanwhile", heavy: "is slower meanwhile", blood: "pays 10 health", telegraph: "gives a 1s warning", weak: "punches a quarter weaker", once: "has one use a round" })[v]);
  const beat = [
    isAimed(t) ? { burst: "Step out of the ring before it lands.", line: "Step off the line, or stand behind a pillar.", spot: "Keep moving, so it lands behind you.", all: "Dodge at the moment it lands.", drawn: "Learn its path and step out of the way, or put a pillar in it." }[t.reach ?? "burst"] : "",
    ...(t.then ?? []).map((x) => ({ always: "", hit: "", miss: "", dodge: "Save your dodge: it is waiting for one.", near: "Keep 3 m away while it waits.", again: "" })[x.when]).filter((x, i, a) => a.indexOf(x) === i),
    all.length > 1 ? "A hit between its steps breaks the chain." : "",
    t.trigger === "charge" || t.vows.includes("telegraph") ? "Any hit before it lands cancels it." : "",
    all.some((x) => has(x, "echo")) && t.counter !== "object" ? "Break the ghost (20 health)." : "",
    lasts(t) || t.counter === "object" ? `To end it: ${COUNTERS[t.counter].about.charAt(0).toLowerCase()}${COUNTERS[t.counter].about.slice(1)}` : "",
    all.length === 1 && !isAimed(t) && !lasts(t) && !has(t, "echo") ? "Stop the trigger: once it fires there is no undoing it." : "",
  ];
  return {
    rule: `${when}, ${act(all[0])}.${all.slice(1).map((x, i) => ` ${LINKS[t.then![i].when].when}, ${act(x)}.`).join("")}${all.length === 1 && lasts(t) ? ` It lasts ${t.duration}s.` : ""}${vows.length ? ` The caster ${list(vows)}.` : ""}`,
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
