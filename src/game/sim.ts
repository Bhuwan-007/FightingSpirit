// The fight itself: fixed 60 ticks per second, no graphics, no Math.random.
// The same inputs and seed always give the same fight.
import { castDelay, energyCost, has, isAimed, lasts, type EffectKind, type Sealable, type Technique, type Vow } from "./techniques";
import { coverBetween, createProps, heightAt, PROP_SIZE, standing, TERRACE_HEIGHT, TERRACE_Z, type Prop } from "./terrain";

export const TPS = 60;
export const ARENA_RADIUS = 12;
export const SHRUNK_RADIUS = 5;
export const MAX_HP = 100;
export const MAX_ENERGY = 100;
export const ROUND_SECONDS = 90;
export const GHOST_HP = 20;
export const DODGE_COOLDOWN = 60;
export const TECH_COOLDOWN = 6 * TPS;
/** How far each kind of blast reaches. */
export const BLAST_SIZE = { burst: 3.2, line: 9, wide: 0.9, spot: 2 };
const SHIELD_TICKS = 5 * TPS;
const MENDING = 20;
const STUN_REST = 4 * TPS;
const LAST_STAND = 30;

const DT = 1 / TPS;
const RUN = 6;
const WALK = 1.9;
export const SPRINT = 8.6;
/** Sidestepping and backing off near the opponent, eyes on them. */
export const GUARD_STEP = 3.6;
const GUARD_RANGE = 3.4;
/** Metres per second gained each second: on the ground, on guard near the opponent, and while steering in the air. */
const GRIP = 58;
const GUARD_GRIP = 130;
const AIR_GRIP = 15;
const START_ENERGY = 50;
const ENERGY_PER_TICK = 3 / TPS;
const ECHO_TICKS = 4 * TPS;
const MIN_ECHO_TICKS = TPS;
const BUFFER = 10;
const BODY = 0.9;
const PENALTY = 8;
const COUNTDOWN = 90;
const ROUND_END = 150;
/** highest edge a fighter can walk up */
const STEP = 0.35;
const REACH_UP = 1;
const GRAVITY = 26;
const SLAM_SPEED = 3;

export type Move =
  | "light" | "heavy" | "dodge" | "launch" | "air" | "chase" | "parry"
  /** getting around: "land" is the recovery after a jump, "wall" runs up a wall before kicking off it */
  | "jump" | "land" | "dive" | "vault" | "wall";
/** How techniques see a move: a launcher is a heavy attack and air attacks are light ones. */
export const family = (m: Move): Move => (m === "launch" ? "heavy" : m === "air" ? "light" : m === "dive" ? "dodge" : m);
export type Side = 0 | 1;

export interface Input {
  mx: number;
  mz: number;
  light: boolean;
  heavy: boolean;
  /** a dodge, or a chase while the opponent is flying back */
  dodge: boolean;
  parry: boolean;
  tech: boolean;
  /** jumps; next to the terrace it climbs, and in the air beside a wall it runs up and kicks off */
  jump: boolean;
  /** held to sprint */
  run: boolean;
  walk: boolean;
}
export const NO_INPUT: Input = { mx: 0, mz: 0, light: false, heavy: false, dodge: false, parry: false, tech: false, jump: false, run: false, walk: false };

interface Attack {
  windup: number;
  active: number;
  recover: number;
  damage: number;
  range: number;
  /** half-angle in radians */
  arc: number;
  push: number;
  stun: number;
  freeze: number;
  /** ticks the victim cannot be hit again, so combos end */
  grace: number;
}
const LIGHTS: Attack[] = [
  { windup: 8, active: 4, recover: 12, damage: 4, range: 2, arc: 1, push: 3.6, stun: 20, freeze: 3, grace: 0 },
  { windup: 8, active: 4, recover: 12, damage: 4, range: 2, arc: 1, push: 3.6, stun: 20, freeze: 3, grace: 0 },
  { windup: 11, active: 4, recover: 20, damage: 6, range: 2.2, arc: 1, push: 9, stun: 24, freeze: 6, grace: 40 },
];
const HEAVY: Attack = {
  windup: 26, active: 5, recover: 20, damage: 12, range: 2.7, arc: 0.8, push: 11, stun: 28, freeze: 8, grace: 44,
};
/** Sends the opponent up. Reached by pressing heavy during a light combo. */
const LAUNCH: Attack = {
  windup: 9, active: 5, recover: 24, damage: 5, range: 2.2, arc: 1.1, push: 1, stun: 20, freeze: 8, grace: 0,
};
/** Two quick hits, then a spike to the ground. The fourth is the heavy version, which blasts them away. */
const AIR: Attack[] = [
  { windup: 10, active: 4, recover: 14, damage: 3, range: 1.9, arc: 1.7, push: 0, stun: 20, freeze: 4, grace: 0 },
  { windup: 9, active: 4, recover: 14, damage: 3, range: 1.9, arc: 1.7, push: 0, stun: 20, freeze: 4, grace: 0 },
  { windup: 13, active: 4, recover: 18, damage: 6, range: 2, arc: 1.7, push: 4, stun: 28, freeze: 10, grace: 50 },
  { windup: 12, active: 4, recover: 14, damage: 6, range: 2, arc: 1.7, push: 14, stun: 28, freeze: 10, grace: 60 },
];
export const BLAST = 3;
const CHASE: Attack = {
  windup: 4, active: 28, recover: 14, damage: 5, range: 1.5, arc: Math.PI, push: 2, stun: 26, freeze: 7, grace: 0,
};
const CHASE_SPEED = 20;
const RISE = 12.5;
const FLOAT = 4.6;
const SPIKE = 20;
const PARRY_TICKS = 32;
const PARRY_OPEN = 12;
const PARRY_COOLDOWN = 50;
const PARRY_STAGGER = 36;
/** After this many hits in one string, the rest are weaker. */
const FULL_HITS = 3;
const LATE_HITS = 0.6;
const ARMOR_FROM = 8;
const DODGE_TICKS = 21;
const DODGE_SAFE = 12;
const DODGE_SPEED = 11;
/** Crouches first, then leaves the ground. */
export const JUMP_WIND = 5;
export const JUMP_RISE = 8.2;
/** Around the top of a jump gravity eases off, so there is a moment to act. */
const HANG = { below: 2.5, pull: 0.45, fall: 1.15 };
export const LAND_TICKS = 12;
/** A dive always takes the same time; its length and height are fitted to what is in the way. */
export const DIVE_FLY = 22;
export const DIVE_ROLL = 18;
const DIVE_ROOM = 0.15;
const DIVE_ROLL_SPEED = 6.5;
export const VAULT_TICKS = 26;
export const WALL_TICKS = 16;
const WALL_RISE = 2.2;
const WALL_KICK = 6.5;

export const attackOf = (move: Move | null, combo: number): Attack | null =>
  move === "light" ? LIGHTS[combo] : move === "heavy" ? HEAVY : move === "launch" ? LAUNCH
    : move === "air" ? AIR[combo] : move === "chase" ? CHASE : null;

interface Frame {
  x: number;
  y: number;
  z: number;
  facing: number;
  move: Move | null;
  t: number;
  combo: number;
  swing: number;
}

export interface Fighter extends Frame {
  vx: number;
  vy: number;
  vz: number;
  /** a dive or a climb in progress: where it started, where it ends, and how high it arcs */
  path: { x: number; y: number; z: number; tx: number; ty: number; tz: number; top: number } | null;
  /** in the air by choice */
  hopped: boolean;
  /** has used its one wall run of this jump */
  kicked: boolean;
  /** height this fighter last stood at */
  stoodAt: number;
  /** knocked back hard: the next wall, prop or fall hurts */
  launched: boolean;
  /** knocked upward: helpless until landing */
  juggled: boolean;
  /** what has already been used on this fighter in the current string of hits */
  risen: boolean;
  chased: boolean;
  airHits: number;
  string: number;
  parryCd: number;
  hp: number;
  energy: number;
  hitThisSwing: boolean;
  stun: number;
  grace: number;
  dodgeCd: number;
  techCd: number;
  buffer: Move | null;
  bufferT: number;
  /** hits landed since last being hit */
  chain: number;
  lastMove: Move | null;
  repeats: number;
  history: Frame[];
  technique: Technique | null;
  wins: number;
  /** standing still to charge, ticks left */
  charging: number;
  shield: number;
  shieldT: number;
  /** health given back or shielded this round */
  mended: number;
  /** ticks until a technique can stun this fighter again */
  steady: number;
  /** times the technique was used this round */
  uses: number;
}

/** A technique on its way: paid for and visible, but not yet doing anything. */
export interface Cast {
  owner: Side;
  technique: Technique;
  t: number;
  delay: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  banned: Move | null;
}

export interface ActiveEffect {
  owner: Side;
  technique: Technique;
  left: number;
  hits: number;
  banned: Move | null;
  /** the aimed part caught the opponent */
  landed: boolean;
}

export interface Ghost {
  owner: Side;
  frames: Frame[];
  i: number;
  hp: number;
  /** last swing that hit this ghost */
  lastHitSwing: number;
  /** last recorded swing of its own that already hit */
  spentSwing: number;
}

export type GameEvent =
  | { kind: "hit"; side: Side; x: number; y: number; z: number; damage: number; heavy: boolean; move: Move; combo: number }
  | { kind: "parry"; side: Side; x: number; y: number; z: number }
  | { kind: "slam"; side: Side; x: number; y: number; z: number; damage: number }
  | { kind: "propHit"; id: number; x: number; z: number }
  | { kind: "propBreak"; id: number; x: number; z: number }
  | { kind: "ghostHit"; x: number; z: number }
  | { kind: "evade"; side: Side; x: number; y: number; z: number }
  | { kind: "swing"; side: Side; move: Move; combo: number }
  | { kind: "dodge"; side: Side }
  | { kind: "cast"; side: Side; name: string; banned: Move | null; delay: number }
  /** a technique takes hold: where its aimed part came down, and whether it caught anyone */
  | { kind: "blast"; side: Side; x: number; y: number; z: number; facing: number; hit: boolean }
  | { kind: "cancelled"; side: Side; name: string }
  | { kind: "broken"; side: Side; name: string }
  | { kind: "penalty"; side: Side; x: number; z: number }
  | { kind: "fight" }
  | { kind: "roundEnd"; winner: Side | null; timeout: boolean };

export interface State {
  tick: number;
  phase: "countdown" | "fight" | "roundEnd" | "matchEnd";
  phaseT: number;
  round: number;
  /** ticks left in the round */
  clock: number;
  freeze: number;
  radius: number;
  fighters: [Fighter, Fighter];
  casts: Cast[];
  effects: ActiveEffect[];
  ghosts: Ghost[];
  props: Prop[];
  events: GameEvent[];
  roundWinner: Side | null;
  swings: number;
}

const other = (s: Side): Side => (s === 0 ? 1 : 0);

function newFighter(side: Side, technique: Technique | null, wins: number): Fighter {
  return {
    x: side === 0 ? -4 : 4, y: 0, z: 0, vx: 0, vy: 0, vz: 0, path: null, hopped: false, kicked: false, stoodAt: 0, launched: false, juggled: false, risen: false, chased: false,
    airHits: 0, string: 0, parryCd: 0, facing: side === 0 ? Math.PI / 2 : -Math.PI / 2,
    hp: MAX_HP, energy: START_ENERGY, move: null, t: 0, combo: 0, swing: 0, hitThisSwing: false,
    stun: 0, grace: 0, dodgeCd: 0, techCd: 0, buffer: null, bufferT: 0, chain: 0,
    lastMove: null, repeats: 0, history: [], technique, wins,
    charging: 0, shield: 0, shieldT: 0, mended: 0, steady: 0, uses: 0,
  };
}

export function createMatch(a: Technique | null, b: Technique | null): State {
  return {
    tick: 0, phase: "countdown", phaseT: COUNTDOWN, round: 1, clock: ROUND_SECONDS * TPS, freeze: 0,
    radius: ARENA_RADIUS, fighters: [newFighter(0, a, 0), newFighter(1, b, 0)],
    casts: [], effects: [], ghosts: [], props: createProps(), events: [], roundWinner: null, swings: 0,
  };
}

function nextRound(s: State) {
  s.fighters = [
    newFighter(0, s.fighters[0].technique, s.fighters[0].wins),
    newFighter(1, s.fighters[1].technique, s.fighters[1].wins),
  ];
  s.phase = "countdown";
  s.phaseT = COUNTDOWN;
  s.round++;
  s.clock = ROUND_SECONDS * TPS;
  s.radius = ARENA_RADIUS;
  s.casts = [];
  s.effects = [];
  s.ghosts = [];
  s.props = createProps();
  s.freeze = 0;
  s.roundWinner = null;
}

/** One of this fighter's lasting effects is running. The ones that need to connect only count once they have. */
const holds = (s: State, owner: Side, kind: EffectKind) =>
  s.effects.some((e) => e.owner === owner && has(e.technique, kind) && (e.landed || (kind !== "slow" && kind !== "seal")));
/** The move a fighter has lost for now. */
export const sealedMove = (s: State, side: Side): Sealable | null =>
  holds(s, other(side), "seal") ? effectOf(s, other(side))!.technique.effects.find((e) => e.kind === "seal")!.move ?? "heavy" : null;
export const castOf = (s: State, owner: Side) => s.casts.find((c) => c.owner === owner);
export const effectOf = (s: State, owner: Side) => s.effects.find((e) => e.owner === owner);
export const bannedMove = (s: State, side: Side): Move | null =>
  s.effects.find((e) => e.owner !== side && e.banned)?.banned ?? null;
export const isScrambled = (s: State, side: Side) =>
  holds(s, side === 0 ? 1 : 0, "screen");
const hasVow = (s: State, side: Side, vow: Vow) =>
  s.effects.some((e) => e.owner === side && e.technique.vows.includes(vow));
export const canDodge = (s: State, side: Side) =>
  s.fighters[side].dodgeCd === 0 && !hasVow(s, side, "rooted");
export const canParry = (s: State, side: Side) => s.fighters[side].parryCd === 0 && sealedMove(s, side) !== "parry";
const airborne = (f: Fighter) => f.y > heightAt(f.x, f.z) + 0.05;
/** Nothing in progress that an action would have to wait for. */
const free = (f: Fighter) => !f.move || f.move === "land" || (f.move === "jump" && f.t > JUMP_WIND);
const gapTo = (a: Fighter, b: Fighter) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
/** The opponent is flying back and can be run down, once per string of hits. */
export const canChase = (s: State, side: Side) => {
  const foe = s.fighters[other(side)];
  return foe.launched && foe.stun > 0 && !foe.chased && canDodge(s, side) && gapTo(s.fighters[side], foe) > 1.6;
};
/** The opponent is in the air and close enough to leap after. */
export const canJuggle = (s: State, side: Side) => {
  const foe = s.fighters[other(side)];
  return foe.juggled && foe.y > heightAt(foe.x, foe.z) + 0.5 && gapTo(s.fighters[side], foe) < 5;
};
export const techReady = (s: State, side: Side) => {
  const f = s.fighters[side];
  return !!f.technique && f.techCd === 0 && f.energy >= energyCost(f.technique) &&
    !effectOf(s, side) && !castOf(s, side) && !s.ghosts.some((g) => g.owner === side) &&
    (f.uses === 0 || (f.technique.trigger !== "last" && !f.technique.vows.includes("once"))) &&
    (!has(f.technique, "echo") || f.history.length >= MIN_ECHO_TICKS);
};

/** Pays for and starts the technique. Returns false if it cannot fire. */
function fire(s: State, side: Side, banned: Move | null = null): boolean {
  const f = s.fighters[side];
  const t = f.technique;
  if (!t || !techReady(s, side)) return false;
  const foe = s.fighters[other(side)];
  const move = has(t, "rule") ? banned ?? foe.lastMove ?? "light" : null;
  f.energy -= energyCost(t);
  f.techCd = TECH_COOLDOWN;
  f.uses++;
  // A price in blood never takes the last of it.
  if (t.vows.includes("blood")) f.hp = Math.max(1, f.hp - 10);
  const delay = castDelay(t);
  if (t.trigger === "charge") f.charging = 90;
  s.events.push({ kind: "cast", side, name: t.name, banned: move, delay });
  const at = t.reach === "spot" ? foe : f;
  const cast: Cast = { owner: side, technique: t, t: 0, delay, x: at.x, y: at.y, z: at.z, facing: Math.atan2(foe.x - f.x, foe.z - f.z), banned: move };
  if (delay === 0) takeHold(s, cast);
  else s.casts.push(cast);
  return true;
}

/** Health lost to anything goes through the shield first. */
function hurt(v: Fighter, damage: number) {
  const soaked = Math.min(v.shield, damage);
  v.shield -= soaked;
  v.hp = Math.max(0, v.hp - (damage - soaked));
}

/** Whether an aimed technique comes down on the opponent. */
function catches(s: State, c: Cast, foe: Fighter): boolean {
  if (isUntouchable(foe)) return false;
  const reach = c.technique.reach ?? "burst";
  if (reach === "all") return true;
  if (Math.abs(foe.y - c.y) > 1.6) return false;
  const dx = foe.x - c.x;
  const dz = foe.z - c.z;
  if (reach !== "line") return Math.hypot(dx, dz) <= BLAST_SIZE[reach];
  const ahead = dx * Math.sin(c.facing) + dz * Math.cos(c.facing);
  const off = Math.abs(dx * Math.cos(c.facing) - dz * Math.sin(c.facing));
  return ahead > -0.5 && ahead <= BLAST_SIZE.line && off <= BLAST_SIZE.wide && !coverBetween(s.props, c, foe);
}

/** The aimed parts reach the opponent. */
function blast(s: State, c: Cast) {
  const by = s.fighters[c.owner];
  const victim = other(c.owner);
  const v = s.fighters[victim];
  const parts = c.technique.effects;
  const power = (kind: EffectKind) => parts.find((p) => p.kind === kind)?.power ?? 0;
  const damage = power("damage");
  if (damage) hurt(v, damage);
  v.chain = 0;
  const [dx, dz] = [v.x - by.x, v.z - by.z];
  const gap = Math.hypot(dx, dz) || 1;
  const push = has(c.technique, "push") ? 13 : has(c.technique, "pull") ? -Math.min(42, Math.max(0, gap - 1.3) * 8.5) : damage ? 3 : 0;
  const stun = has(c.technique, "stun") && v.steady === 0 ? power("stun") * 6 : 0;
  if (damage || push || stun) {
    v.move = null;
    v.path = null;
    v.hopped = false;
    v.charging = 0;
    v.stun = Math.max(stun, damage || push ? 24 : 0);
    v.vx = (dx / gap) * push;
    v.vz = (dz / gap) * push;
    v.launched = push > 5;
    if (push > 5) v.grace = Math.max(v.grace, 30);
  }
  if (stun) v.steady = stun + STUN_REST;
  s.freeze = Math.max(s.freeze, 8);
  if (damage || push || stun) s.events.push({ kind: "hit", side: victim, x: v.x, y: v.y, z: v.z, damage, heavy: true, move: "heavy", combo: 0 });
  if (damage) weaken(s, victim, null);
}

/** The wait is over: everything in the technique happens at once. */
function takeHold(s: State, c: Cast) {
  const f = s.fighters[c.owner];
  const t = c.technique;
  if (t.reach !== "spot" && t.reach !== "line") Object.assign(c, { x: f.x, y: f.y, z: f.z });
  let landed = false;
  if (isAimed(t)) {
    const foe = s.fighters[other(c.owner)];
    landed = catches(s, c, foe);
    s.events.push({ kind: "blast", side: c.owner, x: c.x, y: c.y, z: c.z, facing: c.facing, hit: landed });
    if (landed) blast(s, c);
    else if (isUntouchable(foe)) s.events.push({ kind: "evade", side: other(c.owner), x: foe.x, y: foe.y, z: foe.z });
  } else if (c.delay > 0) s.events.push({ kind: "blast", side: c.owner, x: f.x, y: f.y, z: f.z, facing: f.facing, hit: false });
  for (const p of t.effects) {
    if (p.kind === "heal" || p.kind === "shield") {
      const n = Math.min(p.power ?? 0, MENDING - f.mended);
      f.mended += n;
      if (p.kind === "heal") f.hp = Math.min(MAX_HP, f.hp + n);
      else {
        f.shield = n;
        f.shieldT = SHIELD_TICKS;
      }
    } else if (p.kind === "echo" && f.history.length >= MIN_ECHO_TICKS) {
      s.ghosts.push({ owner: c.owner, frames: f.history.slice(), i: 0, hp: GHOST_HP, lastHitSwing: -1, spentSwing: -1 });
    }
  }
  // With nothing left to run on after a miss, it is simply over.
  if (lasts(t) && (landed || t.effects.some((p) => ["haste", "reshape", "rule", "screen"].includes(p.kind)))) {
    s.effects.push({ owner: c.owner, technique: t, left: t.duration * TPS, hits: 0, banned: c.banned, landed });
  }
}

function breakEffect(s: State, e: ActiveEffect) {
  if (e.left <= 0) return;
  e.left = 0;
  s.events.push({ kind: "broken", side: e.owner, name: e.technique.name });
}

/** Being hit stops a technique that is still coming, and can end one that is running. */
function weaken(s: State, victim: Side, by: Move | null) {
  const f = s.fighters[victim];
  s.casts = s.casts.filter((c) => {
    if (c.owner !== victim || !(c.technique.trigger === "charge" || c.technique.vows.includes("telegraph"))) return true;
    f.charging = 0;
    s.events.push({ kind: "cancelled", side: victim, name: c.technique.name });
    return false;
  });
  for (const e of s.effects) {
    if (e.owner !== victim) continue;
    const c = e.technique.counter;
    if (c === "launch" && by === "launch") breakEffect(s, e);
    if (c !== "hit2" && c !== "outplay") continue;
    if (c === "outplay" && by && family(by) === e.banned) continue;
    if (++e.hits >= 2) breakEffect(s, e);
  }
}

function noteMove(s: State, side: Side, made: Move) {
  const move = family(made);
  const f = s.fighters[side];
  if (bannedMove(s, side) === move) {
    // A penalty can hurt but never finishes a round by itself.
    f.hp = Math.max(1, f.hp - PENALTY);
    s.events.push({ kind: "penalty", side, x: f.x, z: f.z });
  }
  f.repeats = f.lastMove === move ? f.repeats + 1 : 1;
  f.lastMove = move;
  const foe = other(side);
  if (f.repeats >= 3 && s.fighters[foe].technique?.trigger === "repeat" && fire(s, foe, move)) f.repeats = 0;
}

/** Moves the speed toward what is wanted, no faster than the feet can grip. */
function steer(f: Fighter, vx: number, vz: number, grip: number) {
  const dx = vx - f.vx;
  const dz = vz - f.vz;
  const k = Math.min(1, (grip * DT) / (Math.hypot(dx, dz) || 1));
  f.vx += dx * k;
  f.vz += dz * k;
}

const along = (p: NonNullable<Fighter["path"]>, u: number) => ({
  x: p.x + (p.tx - p.x) * u, z: p.z + (p.tz - p.z) * u, y: p.y + (p.ty - p.y) * u + 4 * p.top * u * (1 - u),
});

/** A dive instead of a roll: from the air, from a sprint, over an urn, or off the terrace. Null if there is no clear way. */
function divePath(s: State, f: Fighter, dx: number, dz: number, sprinting: boolean): Fighter["path"] {
  const up = airborne(f);
  let far = up ? 2.8 : sprinting ? 4 : 0;
  let top = up ? 0.12 : 0.5;
  for (const p of s.props) {
    if (!standing(p) || p.kind !== "urn" || Math.abs(p.y - f.y) > 1) continue;
    const ahead = (p.x - f.x) * dx + (p.z - f.z) * dz;
    if (ahead < 0.4 || ahead > 2 || Math.abs((p.x - f.x) * dz - (p.z - f.z) * dx) > p.r + 0.2) continue;
    // High enough at its near and far edge, not just over the middle.
    far = Math.max(far, ahead + Math.max(1.1, ahead));
    const near = Math.max(0.01, ahead - p.r - DIVE_ROOM) / far;
    const past = Math.min(0.99, (ahead + p.r + DIVE_ROOM) / far);
    top = Math.max(top, (PROP_SIZE.urn.height + 0.1) / (4 * Math.min(near * (1 - near), past * (1 - past))));
  }
  if (top > 2.2) return null;
  const edge = dz > 0.3 ? (TERRACE_Z - f.z) / dz : Infinity;
  if (edge > 0 && edge < 2 && heightAt(f.x + dx * (edge + 0.1), f.z + dz * (edge + 0.1)) < f.y - 0.8) far = Math.max(far, edge + 1.7);
  if (!far) return null;
  const end = { x: f.x + dx * far, z: f.z + dz * far };
  confine(s, end);
  const path = { x: f.x, y: f.y, z: f.z, tx: end.x, ty: heightAt(end.x, end.z), tz: end.z, top };
  if (path.ty - f.y > STEP || Math.hypot(end.x - f.x, end.z - f.z) < 1.6) return null;
  for (let i = 1; i <= 20; i++) {
    const at = along(path, i / 20);
    if (i < 20 && heightAt(at.x, at.z) > at.y + 0.02) return null;
    if (s.props.some((p) => standing(p) && at.y > p.y - 1 && at.y < p.y + PROP_SIZE[p.kind].height && Math.hypot(at.x - p.x, at.z - p.z) < p.r + DIVE_ROOM)) return null;
  }
  return path;
}

/** The way up when pushing against the terrace: hands on the rail, over the top. */
function climbPath(f: Fighter, input: Input): Fighter["path"] {
  const len = Math.hypot(input.mx, input.mz);
  if (len < 0.1 || input.mz / len > -0.5 || f.y > TERRACE_HEIGHT - 0.1) return null;
  if (f.z <= TERRACE_Z || f.z > TERRACE_Z + 0.75 || heightAt(f.x, f.z) > 0 || heightAt(f.x, TERRACE_Z + 0.02) > 0) return null;
  return { x: f.x, y: f.y, z: f.z, tx: f.x + (input.mx / len) * 0.5, ty: TERRACE_HEIGHT, tz: TERRACE_Z - 0.8, top: 0 };
}

/** The direction out of a wall within reach of the feet: a pillar, a rock, or the edge Closing World draws. */
function wallNear(s: State, f: Fighter): [number, number] | null {
  for (const p of s.props) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (standing(p) && p.kind !== "urn" && d > 0.01 && d < p.r + 0.95 && f.y > p.y - 0.2 && f.y < p.y + PROP_SIZE[p.kind].height - 0.7) return [(f.x - p.x) / d, (f.z - p.z) / d];
  }
  const d = Math.hypot(f.x, f.z);
  return s.radius < ARENA_RADIUS - 0.5 && d > s.radius - BODY / 2 - 0.5 ? [-f.x / d, -f.z / d] : null;
}

function begin(s: State, side: Side, move: Move, combo: number, input: Input) {
  const f = s.fighters[side];
  const foe = s.fighters[other(side)];
  f.move = move;
  f.t = 0;
  f.combo = combo;
  f.swing = ++s.swings;
  f.hitThisSwing = false;
  f.buffer = null;
  if (move === "jump" || move === "vault" || move === "wall") return;
  if (move === "dodge") {
    const len = Math.hypot(input.mx, input.mz);
    const dx = len > 0.1 ? input.mx / len : -Math.sin(f.facing);
    const dz = len > 0.1 ? input.mz / len : -Math.cos(f.facing);
    f.vx = dx * DODGE_SPEED;
    f.vz = dz * DODGE_SPEED;
    f.dodgeCd = DODGE_COOLDOWN;
    f.path = divePath(s, f, dx, dz, input.run);
    if (f.path) {
      f.move = "dive";
      f.facing = Math.atan2(dx, dz);
    }
    s.events.push({ kind: "dodge", side });
    if (foe.technique?.trigger === "dodge") fire(s, other(side));
  } else if (move === "parry") {
    f.facing = Math.atan2(foe.x - f.x, foe.z - f.z);
    f.vx = f.vz = 0;
    f.parryCd = PARRY_COOLDOWN;
    return;
  } else {
    // Attacks turn toward a nearby opponent, otherwise go where the fighter faces.
    const dx = foe.x - f.x;
    const dz = foe.z - f.z;
    if (Math.hypot(dx, dz) < 4.5 || move === "chase") f.facing = Math.atan2(dx, dz);
    s.events.push({ kind: "swing", side, move, combo });
  }
  if (move === "chase") {
    f.dodgeCd = DODGE_COOLDOWN;
    return;
  }
  // A full basic combo counts as one move, and so does a full air combo.
  if ((move !== "light" && move !== "air") || combo === 0) noteMove(s, side, move);
}

const LENGTH: Partial<Record<Move, number>> = {
  parry: PARRY_TICKS, dodge: DODGE_TICKS, jump: Infinity, land: LAND_TICKS, dive: DIVE_FLY + DIVE_ROLL, vault: VAULT_TICKS, wall: WALL_TICKS,
};

function act(s: State, side: Side, input: Input) {
  const f = s.fighters[side];
  const foe = s.fighters[other(side)];
  if (f.stun > 0) {
    // The one way out while flying back: read the chase and parry it.
    if (f.buffer === "parry" && canParry(s, side) && f.launched && foe.move === "chase") {
      f.stun = 0;
      f.launched = false;
      return begin(s, side, "parry", 0, input);
    }
    const up = airborne(f);
    if (!f.juggled && !(up && f.launched)) f.stun--;
    const drag = up ? 0.985 : f.launched ? 0.94 : 0.86;
    f.vx *= drag;
    f.vz *= drag;
    return;
  }
  if (f.charging > 0) {
    f.charging--;
    f.vx = f.vz = 0;
    f.facing = Math.atan2(foe.x - f.x, foe.z - f.z);
    return;
  }
  const atk = attackOf(f.move, f.combo);
  if (f.move) {
    f.t++;
    const total = atk ? atk.windup + atk.active + atk.recover : LENGTH[f.move] ?? DODGE_TICKS;
    if (f.t >= total) {
      // Kicks off the wall into a second jump, turning over backwards.
      if (f.move === "wall") {
        f.move = "jump";
        f.t = JUMP_WIND + 1;
        f.combo = 1;
        f.vx = -Math.sin(f.facing) * WALL_KICK;
        f.vz = -Math.cos(f.facing) * WALL_KICK;
        f.vy = JUMP_RISE * 0.9;
      } else f.move = null;
    }
  }
  const up = airborne(f);
  const recovering = !!atk && f.t >= atk.windup + atk.active;
  const sealed = sealedMove(s, side);
  if (sealed && f.buffer === sealed) f.buffer = null;

  if (f.buffer === "dodge" && canChase(s, side) && (free(f) || recovering)) return begin(s, side, "chase", 0, input);
  if (f.buffer === "parry" && canParry(s, side) && free(f) && !up) return begin(s, side, "parry", 0, input);
  if (f.buffer === "dodge" && canDodge(s, side) && (free(f) || recovering)) return begin(s, side, "dodge", 0, input);
  if ((f.buffer === "light" || f.buffer === "heavy") && canJuggle(s, side) && (free(f) || recovering)) {
    return begin(s, side, "air", f.buffer === "heavy" ? BLAST : Math.min(foe.airHits, 2), input);
  }
  if (f.buffer === "heavy" && f.move === "light" && recovering && f.combo < 2 && !foe.risen) return begin(s, side, "launch", 0, input);
  if (f.buffer === "light" && f.move === "light" && recovering && f.combo < 2) return begin(s, side, "light", f.combo + 1, input);
  // A quick attack works in the air too; a heavy one waits for the ground.
  if ((f.buffer === "light" || (f.buffer === "heavy" && !up)) && free(f)) return begin(s, side, f.buffer, 0, input);

  if (input.tech && (f.technique?.trigger === "press" || (f.technique?.trigger === "charge" && !up)) && free(f) && fire(s, side) && f.charging > 0) return;

  if (free(f) && (f.buffer === "jump" || (up ? f.hopped : input.run)) && Math.abs(f.vy) < 9) {
    const path = climbPath(f, input);
    if (path) {
      begin(s, side, "vault", 0, input);
      f.path = path;
      f.facing = Math.PI;
      return;
    }
  }
  if (f.buffer === "jump" && free(f)) {
    if (!up) return begin(s, side, "jump", 0, input);
    const out = f.hopped && !f.kicked ? wallNear(s, f) : null;
    if (out) {
      begin(s, side, "wall", 0, input);
      f.kicked = true;
      f.facing = Math.atan2(-out[0], -out[1]);
      f.vx = f.vz = 0;
      return;
    }
  }
  if (f.move === "jump" && f.t === JUMP_WIND) {
    f.vy = JUMP_RISE;
    f.hopped = true;
    f.kicked = false;
  }
  if (f.move === "wall") {
    // Pressed against it, so the soles meet the surface.
    f.vx = Math.sin(f.facing) * 4;
    f.vz = Math.cos(f.facing) * 4;
    f.vy = WALL_RISE;
    return;
  }
  if (f.move === "vault") return;
  if (f.move === "dive") {
    if (f.t > DIVE_FLY) {
      f.vx = Math.sin(f.facing) * DIVE_ROLL_SPEED;
      f.vz = Math.cos(f.facing) * DIVE_ROLL_SPEED;
    }
    return;
  }

  if (f.move === "dodge") return;
  if (f.move === "parry") {
    f.vx = f.vz = 0;
    return;
  }
  if (f.move && homing(f)) return home(f, foe);
  if (f.move && atk) {
    if (f.move === "air" || f.move === "chase") {
      f.vx *= 0.9;
      f.vz *= 0.9;
      return;
    }
    if (up) return; // carried by the jump
    // Step into the swing, stopping short of the opponent.
    const far = Math.hypot(foe.x - f.x, foe.z - f.z) > 1.3;
    const speed = f.t < atk.windup + atk.active && far ? (f.move === "heavy" ? 2.5 : 4) : 0;
    f.vx = Math.sin(f.facing) * speed;
    f.vz = Math.cos(f.facing) * speed;
    return;
  }
  const len = Math.hypot(input.mx, input.mz);
  const [fx, fz] = [foe.x - f.x, foe.z - f.z];
  const gap = Math.hypot(fx, fz);
  // Near the opponent you keep facing them, unless you sprint. Going straight in is still at full speed.
  const guard = !input.run && gap < GUARD_RANGE && gap > 0.05 && Math.abs(foe.y - f.y) < 1;
  const toward = guard && len > 0.1 && (input.mx * fx + input.mz * fz) / (len * gap) > 0.7;
  const weight = (hasVow(s, side, "heavy") ? 0.7 : 1) * (holds(s, other(side), "slow") ? 0.7 : 1) * (holds(s, side, "haste") ? 1.3 : 1) * (f.move === "land" || (f.move === "jump" && !up) ? 0.55 : 1);
  const speed = (input.run ? SPRINT : input.walk ? WALK : guard && !toward ? GUARD_STEP : RUN) * weight;
  const k = len > 1 ? 1 / len : 1;
  if (up) {
    // Momentum carries on in the air; the keys only bend it.
    if (len > 0.1) steer(f, input.mx * k * Math.max(speed, Math.hypot(f.vx, f.vz)), input.mz * k * Math.max(speed, Math.hypot(f.vx, f.vz)), AIR_GRIP);
  } else steer(f, input.mx * k * speed, input.mz * k * speed, guard ? GUARD_GRIP : GRIP);
  if (f.move === "jump" && f.combo === 1) return; // still turning over
  if (guard) f.facing = Math.atan2(fx, fz);
  else if (len > 0.1) f.facing = Math.atan2(input.mx, input.mz);
}

/** Leaping after a juggled opponent, or running down one who is flying back. Gravity waits. */
const homing = (f: Fighter) =>
  !f.hitThisSwing && ((f.move === "air" && f.t < AIR[f.combo].windup) || (f.move === "chase" && f.t < CHASE.windup + CHASE.active));

function home(f: Fighter, foe: Fighter) {
  const dx = foe.x - f.x;
  const dz = foe.z - f.z;
  const flat = Math.hypot(dx, dz);
  f.facing = flat > 0.05 ? Math.atan2(dx, dz) : f.facing;
  // Ends one body's width away, on the side it came from.
  const k = flat > 0.05 ? Math.max(0, flat - 1) / flat : 0;
  const to = [dx * k, foe.y - f.y, dz * k];
  const left = Math.hypot(to[0], to[1], to[2]);
  const time = f.move === "air" ? Math.max(1, AIR[f.combo].windup - f.t) * DT : DT;
  const speed = Math.min(f.move === "air" ? 24 : f.t < CHASE.windup ? 3 : CHASE_SPEED, left / time);
  const n = left > 0.001 ? speed / left : 0;
  f.vx = to[0] * n;
  f.vy = to[1] * n;
  f.vz = to[2] * n;
}

function confine(s: State, p: { x: number; z: number }) {
  const max = s.radius - BODY / 2;
  const d = Math.hypot(p.x, p.z);
  if (d > max) {
    p.x *= max / d;
    p.z *= max / d;
  }
}

function breakProp(s: State, p: Prop) {
  p.hp = 0;
  s.events.push({ kind: "propBreak", id: p.id, x: p.x, z: p.z });
}

/** Moves a fighter, stopping at ledges and props. Returns what it ran into. */
function shift(s: State, f: Fighter, dx: number, dz: number): Prop | "ledge" | null {
  let met: Prop | "ledge" | null = null;
  if (dx && heightAt(f.x + dx + Math.sign(dx) * 0.35, f.z) > f.y + STEP) met = "ledge";
  else f.x += dx;
  if (dz && heightAt(f.x, f.z + dz + Math.sign(dz) * 0.35) > f.y + STEP) met = "ledge";
  else f.z += dz;
  for (const p of s.props) {
    if (!standing(p) || f.y < p.y - 1 || f.y > p.y + PROP_SIZE[p.kind].height) continue;
    const px = f.x - p.x;
    const pz = f.z - p.z;
    const d = Math.hypot(px, pz);
    const min = p.r + 0.4;
    if (d >= min) continue;
    f.x = p.x + (d > 0.001 ? px / d : 1) * min;
    f.z = p.z + (d > 0.001 ? pz / d : 0) * min;
    met = p;
  }
  return met;
}

function slam(s: State, side: Side, damage: number) {
  const f = s.fighters[side];
  hurt(f, damage);
  f.stun = Math.max(f.stun, 26);
  f.vx = f.vz = 0;
  f.launched = f.juggled = false;
  s.freeze = Math.max(s.freeze, 6);
  s.events.push({ kind: "slam", side, x: f.x, y: f.y, z: f.z, damage });
}

const ease = (u: number) => u * u * (3 - 2 * u);

/** One tick of a dive or a climb. The end is fixed when it starts, so hands and feet meet what they aim for. */
function glide(f: Fighter, p: NonNullable<Fighter["path"]>) {
  const from = { x: f.x, z: f.z };
  if (f.move === "dive") Object.assign(f, along(p, Math.min(1, f.t / DIVE_FLY)));
  else {
    const u = Math.min(1, f.t / VAULT_TICKS);
    const over = ease(Math.max(0, (u - 0.32) / 0.68));
    f.x = p.x + (p.tx - p.x) * over;
    f.z = p.z + (p.tz - p.z) * over;
    f.y = p.y + (p.ty - p.y) * ease(Math.min(1, u / 0.66)) + 0.12 * Math.sin(Math.PI * u);
  }
  f.y = Math.max(f.y, heightAt(f.x, f.z));
  f.vx = (f.x - from.x) / DT;
  f.vz = (f.z - from.z) / DT;
  f.vy = 0;
  if (f.t < (f.move === "dive" ? DIVE_FLY : VAULT_TICKS - 1)) return;
  f.path = null;
  f.hopped = false;
  f.y = f.stoodAt = heightAt(f.x, f.z);
  if (f.move === "vault") f.vx = f.vz = 0;
}

function travel(s: State, side: Side) {
  const f = s.fighters[side];
  if (f.path) return glide(f, f.path);
  const met = shift(s, f, f.vx * DT, f.vz * DT);
  if (met && f.launched && Math.hypot(f.vx, f.vz) > SLAM_SPEED) {
    const breaks = met !== "ledge" && met.kind !== "stone";
    if (breaks) breakProp(s, met);
    slam(s, side, breaks ? 6 : 4);
  }
}

function settle(s: State, side: Side) {
  const f = s.fighters[side];
  if (f.path) return;
  const ground = heightAt(f.x, f.z);
  if (f.vy === 0 && Math.abs(f.y - ground) <= STEP) f.y = ground;
  else {
    const pull = !f.hopped ? 1 : Math.abs(f.vy) < HANG.below ? HANG.pull : f.vy < 0 ? HANG.fall : 1;
    if (!homing(f) && f.move !== "wall") f.vy -= GRAVITY * pull * DT;
    f.y += f.vy * DT;
  }
  if (f.y > ground) return;
  const drop = f.stoodAt - ground;
  const hard = f.vy < -16;
  // Knees take the weight. Any action cuts it short.
  if (f.stun === 0 && (f.move === "jump" ? f.hopped : !f.move && f.vy < -4)) {
    f.move = "land";
    f.t = 0;
  }
  f.hopped = false;
  if (f.juggled) {
    f.juggled = false;
    f.stun = 16;
    f.grace = Math.max(f.grace, 34);
  }
  f.y = f.stoodAt = ground;
  f.vy = 0;
  if (f.launched && (hard || drop > 0.8)) slam(s, side, hard ? 3 : 4);
  if (f.stun === 0) f.launched = false;
}

function reaches(from: Frame, atk: Attack, to: { x: number; y: number; z: number }) {
  if (Math.abs(to.y - from.y) > REACH_UP) return false;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.hypot(dx, dz) > atk.range) return false;
  let a = Math.atan2(dx, dz) - from.facing;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  return Math.abs(a) <= atk.arc;
}
const striking = (f: Frame, atk: Attack) => f.t >= atk.windup && f.t < atk.windup + atk.active;
/** The safe first part of a roll or a dive. */
const slipping = (f: Fighter) => (f.move === "dodge" || f.move === "dive") && f.t < DODGE_SAFE;
export const isUntouchable = (f: Fighter) => f.grace > 0 || slipping(f);

const parrying = (f: Fighter) => f.move === "parry" && f.t < PARRY_OPEN;

interface PendingHit { by: Side; move: Move; combo: number; atk: Attack; facing: number; ghost: Ghost | null }

/** The vertical half of a hit: launching, keeping someone up, spiking them down, or blasting them away. */
function lift(a: Fighter, v: Fighter, move: Move, combo: number) {
  if (move === "launch") {
    v.vy = RISE;
    v.juggled = v.risen = true;
  } else if (move === "air") {
    v.airHits++;
    const last = combo >= 2;
    v.juggled = !last;
    v.launched = last;
    v.vy = combo === 2 ? -SPIKE : FLOAT;
    a.vy = FLOAT;
  } else if (move === "chase") {
    v.chased = true;
    if (airborne(v)) {
      v.juggled = true;
      v.vy = a.vy = FLOAT + 1;
    }
    // Free to carry on straight away.
    a.move = null;
  }
}

function land(s: State, h: PendingHit) {
  const victim = other(h.by);
  const v = s.fighters[victim];
  const a = s.fighters[h.by];
  if (parrying(v)) {
    // Turned aside: the parrier is free at once, and a real attacker is left wide open.
    v.move = null;
    v.parryCd = 0;
    v.energy = Math.min(MAX_ENERGY, v.energy + 10);
    if (!h.ghost) {
      a.move = null;
      a.stun = PARRY_STAGGER;
      a.grace = 0;
      a.chain = 0;
      a.vx = -Math.sin(h.facing) * 4;
      a.vz = -Math.cos(h.facing) * 4;
    }
    s.freeze = Math.max(s.freeze, 12);
    s.events.push({ kind: "parry", side: victim, x: v.x, y: v.y, z: v.z });
    if (!h.ghost) for (const e of s.effects) if (e.owner === h.by && e.technique.counter === "parry") breakEffect(s, e);
    return;
  }
  if (!h.ghost) v.string++;
  const full = h.ghost ? h.atk.damage / 2 : v.string > FULL_HITS ? Math.round(h.atk.damage * LATE_HITS) : h.atk.damage;
  const damage = !h.ghost && a.technique?.vows.includes("weak") ? full * 0.75 : full;
  hurt(v, damage);
  v.chain = 0;
  // A heavy swing pushes through jabs, but not through a finisher or another heavy.
  const armored = v.move === "heavy" && v.t >= ARMOR_FROM && h.atk.grace === 0;
  if (!armored) {
    v.move = null;
    v.path = null;
    v.hopped = false;
    v.stun = h.ghost ? 12 : h.atk.stun;
    v.grace = h.atk.grace;
    v.vx = Math.sin(h.facing) * h.atk.push;
    v.vz = Math.cos(h.facing) * h.atk.push;
    v.launched = h.atk.push > 5;
    if (!h.ghost) lift(a, v, h.move, h.combo);
  }
  s.freeze = Math.max(s.freeze, h.atk.freeze);
  s.events.push({ kind: "hit", side: victim, x: v.x, y: v.y, z: v.z, damage, heavy: h.atk.freeze > 5, move: h.move, combo: h.combo });

  if (!armored) v.charging = 0;
  weaken(s, victim, h.move);
  if (!h.ghost) {
    a.chain++;
    if (a.chain >= 3 && a.technique?.trigger === "hits" && fire(s, h.by)) a.chain = 0;
  }
}

function strikes(s: State) {
  const hits: PendingHit[] = [];
  for (const by of [0, 1] as Side[]) {
    const f = s.fighters[by];
    const foe = s.fighters[other(by)];
    const atk = attackOf(f.move, f.combo);
    if (f.move && atk && striking(f, atk) && !f.hitThisSwing) {
      // Props are hit first, so a blow that breaks cover carries on to whoever hid behind it.
      for (const p of s.props) {
        if (!standing(p) || p.lastHitSwing === f.swing || !reaches(f, { ...atk, range: atk.range + p.r * 0.5 }, p)) continue;
        p.lastHitSwing = f.swing;
        p.hp -= atk.damage;
        if (standing(p)) s.events.push({ kind: "propHit", id: p.id, x: p.x, z: p.z });
        else breakProp(s, p);
      }
      if (reaches(f, atk, foe) && !coverBetween(s.props, f, foe)) {
        f.hitThisSwing = true;
        // Being knocked back protects from everything except a chase.
        const safe = f.move === "chase" ? slipping(foe) : isUntouchable(foe);
        if (safe) s.events.push({ kind: "evade", side: other(by), x: foe.x, y: foe.y, z: foe.z });
        else hits.push({ by, move: f.move, combo: f.combo, atk, facing: f.facing, ghost: null });
      }
      for (const g of s.ghosts) {
        if (g.owner === by || g.lastHitSwing === f.swing) continue;
        const at = g.frames[g.i];
        if (at && reaches(f, atk, at)) {
          g.lastHitSwing = f.swing;
          g.hp -= atk.damage;
          s.events.push({ kind: "ghostHit", x: at.x, z: at.z });
        }
      }
    }
  }
  for (const g of s.ghosts) {
    const at = g.frames[g.i];
    const atk = at && attackOf(at.move, at.combo);
    // The first 0.3s are harmless so the ghost can always be seen first.
    if (!at || !at.move || !atk || g.i < 18 || !striking(at, atk)) continue;
    const foe = s.fighters[other(g.owner)];
    if (g.spentSwing !== at.swing && reaches(at, atk, foe) && !coverBetween(s.props, at, foe) && !isUntouchable(foe)) {
      g.spentSwing = at.swing;
      hits.push({ by: g.owner, move: at.move, combo: at.combo, atk, facing: at.facing, ghost: g });
    }
  }
  // Applied together so neither side gets priority.
  for (const h of hits) land(s, h);
}

function endRound(s: State, timeout: boolean) {
  const [a, b] = s.fighters;
  s.roundWinner = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
  if (s.roundWinner !== null) s.fighters[s.roundWinner].wins++;
  s.phase = "roundEnd";
  s.phaseT = ROUND_END;
  s.events.push({ kind: "roundEnd", winner: s.roundWinner, timeout });
}

export function step(s: State, inputs: [Input, Input]) {
  s.events = [];
  s.tick++;
  if (s.phase === "matchEnd") return;
  if (s.phase === "countdown") {
    if (--s.phaseT <= 0) {
      s.phase = "fight";
      s.events.push({ kind: "fight" });
    }
    return;
  }
  if (s.phase === "roundEnd") {
    if (--s.phaseT > 0) return;
    if (s.fighters.some((f) => f.wins >= 2)) s.phase = "matchEnd";
    else nextRound(s);
    return;
  }

  for (const side of [0, 1] as Side[]) {
    const f = s.fighters[side];
    const i = inputs[side];
    const pressed: Move | null = i.parry ? "parry" : i.dodge ? "dodge" : i.heavy ? "heavy" : i.light ? "light" : i.jump ? "jump" : null;
    if (pressed) {
      f.buffer = pressed;
      f.bufferT = BUFFER;
    } else if (f.bufferT > 0 && --f.bufferT === 0) f.buffer = null;
  }
  if (s.freeze > 0) {
    s.freeze--;
    return;
  }

  // Alternate who acts first so neither side gains from the order.
  const order: Side[] = s.tick % 2 ? [0, 1] : [1, 0];
  for (const side of order) act(s, side, inputs[side]);

  const target = (holds(s, 0, "reshape") || holds(s, 1, "reshape")) ? SHRUNK_RADIUS : ARENA_RADIUS;
  const change = 4 * DT;
  s.radius += Math.max(-change, Math.min(change, target - s.radius));

  const [a, b] = s.fighters;
  for (const side of order) travel(s, side);
  for (const f of s.fighters) {
    if (f.grace > 0) f.grace--;
    if (f.dodgeCd > 0) f.dodgeCd--;
    if (f.techCd > 0) f.techCd--;
    if (f.parryCd > 0) f.parryCd--;
    if (f.steady > 0) f.steady--;
    if (f.shieldT > 0 && --f.shieldT === 0) f.shield = 0;
    if (f.stun === 0 && f.grace === 0) {
      // Back in control: the next string starts fresh.
      f.string = f.airHits = 0;
      f.risen = f.chased = false;
    }
    f.energy = Math.min(MAX_ENERGY, f.energy + ENERGY_PER_TICK);
  }
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  if (d < BODY && Math.abs(a.y - b.y) < 1 && [a, b].every((f) => !["dodge", "chase", "air", "dive", "vault", "wall"].includes(f.move ?? ""))) {
    const nx = d > 0.001 ? dx / d : 1;
    const nz = d > 0.001 ? dz / d : 0;
    const p = (BODY - d) / 2;
    shift(s, a, -nx * p, -nz * p);
    shift(s, b, nx * p, nz * p);
  }
  for (const side of order) {
    const f = s.fighters[side];
    confine(s, f);
    settle(s, side);
    if (!f.path) shift(s, f, 0, 0); // landing on top of a prop slides off it
    confine(s, f);
    f.history.push({ x: f.x, y: f.y, z: f.z, facing: f.facing, move: f.move, t: f.t, combo: f.combo, swing: f.swing });
    if (f.history.length > ECHO_TICKS) f.history.shift();
  }

  strikes(s);

  for (const c of s.casts) if (++c.t >= c.delay && s.casts.includes(c)) takeHold(s, c);
  s.casts = s.casts.filter((c) => c.t < c.delay);
  for (const side of order) {
    const f = s.fighters[side];
    if (f.technique?.trigger === "last" && f.hp > 0 && f.hp < LAST_STAND) fire(s, side);
  }
  for (const e of s.effects) if (e.technique.counter === "far" && Math.hypot(b.x - a.x, b.z - a.z) > 8) breakEffect(s, e);

  for (const g of s.ghosts) {
    g.i++;
    if (g.hp <= 0) {
      s.events.push({ kind: "broken", side: g.owner, name: s.fighters[g.owner].technique?.name ?? "Ghost" });
    }
  }
  s.ghosts = s.ghosts.filter((g) => g.hp > 0 && g.i < g.frames.length);
  for (const e of s.effects) e.left--;
  s.effects = s.effects.filter((e) => e.left > 0);

  s.clock--;
  if (a.hp <= 0 || b.hp <= 0) endRound(s, false);
  else if (s.clock <= 0) endRound(s, true);
}
