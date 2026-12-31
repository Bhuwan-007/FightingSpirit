// The fight itself: fixed 60 ticks per second, no graphics, no Math.random.
// The same inputs and seed always give the same fight.
import { AHEAD, HEAD, onGround } from "./path";
import { castDelay, energyCost, flightTicks, LINKS, pathOf, stages, type Link, gradeAt, GRADES, GROWTH, has, isAimed, lasts, type EffectKind, type Grade, type Sealable, type Technique, type Vow } from "./techniques";
import { CURSES, MAULS, type CurseDef, type CurseId, type Maul } from "./curses";
import { deeper, type Level, type Tally } from "./progress";
import { along as clearTo, CITY, isWreck, VEHICLES, wallsNear } from "./city";
import { coverBetween, createProps, heightAt, inCity, PROP_SIZE, standIn, standing, TERRACE_HEIGHT, TERRACE_Z, type Prop } from "./terrain";

export const TPS = 60;
export const ARENA_RADIUS = 12;
export const SHRUNK_RADIUS = 5;
/** The open city has no edge of its own, only walls. */
const BOUNDLESS = 1000;
/** How far off a curse in the city can still be aimed at. */
export const AIM = 14;
export const MAX_HP = 100;
export const MAX_ENERGY = 100;
export const ROUND_SECONDS = 90;
export const GHOST_HP = 20;
export const DODGE_COOLDOWN = 60;
export const TECH_COOLDOWN = 6 * TPS;
/** How far each kind of blast reaches. */
export const BLAST_SIZE = { burst: 3.2, line: 9, wide: 0.9, spot: 2, drawn: HEAD };
const SHIELD_TICKS = 5 * TPS;
const MENDING = 20;
const STUN_REST = 4 * TPS;
const LAST_STAND = 30;

/** Cursed energy control, learned by fighting: what each thing teaches. */
const LEARN = { hit: 2.5, heavy: 5, hurt: 1.5, parry: 10, slip: 5, flash: 20, focus: 0.18 };
/** Standing still only teaches so much; the rest has to come from the fight. */
const FOCUS_LIMIT = GRADES[2].from;
const FOCUS_SETTLE = 12;
/** A second press this many ticks before a heavy blow lands makes it a black one. More than one press spoils it. */
export const FLASH_WINDOW = 5;
const FLASH_POWER = 1.5;
/** The hand sign before a domain opens. A hit stops it. */
export const SIGN_TICKS = 32;
export const DOMAIN_COST = 80;
/** hits on its owner that bring a domain down */
export const DOMAIN_HITS = 6;
/** Two domains in one place: how long they push against each other before one of them gives way. */
export const CLASH_TICKS = 8 * TPS;
/** What decides it, as a share of all chances: each level of difference, more energy left (this much more counts in full),
    and every clean blow landed meanwhile, up to a limit. Nobody is ever quite sure of it. */
/** A trap in a chain goes off once the opponent is this close. */
const NEARBY = 3;
const CLASH = { level: 0.04, energy: 0.1, richer: 50, light: 0.02, heavy: 0.04, blows: 0.15, sure: 0.85, both: 0.1 };
/** A special grade's domain is as deep as this level's. */
const SPECIAL_DEPTH = 3;
const SHELL_COST = 8;
const BURNOUT = 10 * TPS;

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
  | "jump" | "land" | "dive" | "vault" | "wall"
  /** a curse's own blow; `combo` says which one in MAULS */
  | "maul";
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
  /** held: stands still and gathers cursed energy; inside someone's domain it is a shell against the cuts */
  focus: boolean;
  /** the hand sign that opens a domain */
  domain: boolean;
  /** curses only: which of its blows it throws */
  maul?: number;
}
export const NO_INPUT: Input = { mx: 0, mz: 0, light: false, heavy: false, dodge: false, parry: false, tech: false, jump: false, run: false, walk: false, focus: false, domain: false };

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
    : move === "air" ? AIR[combo] : move === "chase" ? CHASE : move === "maul" ? MAULS[combo] : null;
/** Whether a blow counts as a heavy one or a light one, for techniques that watch. */
const weightOf = (m: Maul): Move => (m.freeze > 5 ? "heavy" : "light");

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
  /** tells the curses of the city apart; whoever is played is 0 */
  id: number;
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
  maxHp: number;
  /** what it is, if it is not a person, and how much it has shrugged off since it last staggered */
  curse: CurseDef | null;
  worn: number;
  /** the most control this fighter can reach, and how deep their domain goes; both come from their level */
  cap: number;
  depth: number;
  tally: Tally;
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
  /** cursed energy control, 0 to 100. Kept from round to round */
  control: number;
  /** ticks spent gathering, without a break */
  focus: number;
  /** presses during the wind-up of this heavy attack, and when the last one came */
  taps: number;
  tapAt: number;
  /** has opened a domain this round */
  opened: boolean;
}

export interface OpenDomain {
  owner: Side;
  t: number;
  left: number;
  /** ticks to the next cut */
  next: number;
  /** hits its owner has taken in it */
  hits: number;
  x: number;
  z: number;
}

/** Two domains pushing against each other. Meanwhile neither rule holds. */
export interface Clash {
  /** who opened first, and who answered */
  first: Side;
  t: number;
  left: number;
  /** how far blows have moved it: more is better for side 0 */
  push: number;
  /** who has the left half of the picture */
  west: Side;
}

/** Something thrown, or on its way up out of the ground. */
export interface Shot {
  id: number;
  owner: Side;
  kind: "orb" | "burst";
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  /** ticks until it is gone, or until it comes up */
  left: number;
  /** how long that was at first; a burst that is still to be aimed has not reached it yet */
  life: number;
  atk: Maul;
  /** which curse it came from */
  who: number;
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
  /** the whole technique, and which of its steps this is */
  whole: Technique;
  step: number;
  /** how much a drawn path is stretched, whether it has been dodged, and which others it has already caught */
  scale: number;
  slipped: boolean;
  caught: number[];
}

/** A technique between two of its steps. */
export interface Chain {
  owner: Side;
  whole: Technique;
  /** the step that comes next */
  step: number;
  when: Link;
  /** its moment has come: it starts once the wait is over */
  armed: boolean;
  wait: number;
  /** ticks until its moment has passed */
  left: number;
}

export interface ActiveEffect {
  owner: Side;
  technique: Technique;
  left: number;
  grade: Grade;
  hits: number;
  banned: Move | null;
  /** the aimed part caught the opponent */
  landed: boolean;
  /** which step of the technique it came from */
  step: number;
}

export interface Ghost {
  owner: Side;
  frames: Frame[];
  i: number;
  hp: number;
  /** how much of the damage it repeats */
  share: number;
  /** last swing that hit this ghost */
  lastHitSwing: number;
  /** last recorded swing of its own that already hit */
  spentSwing: number;
}

/** `who` is the curse that stands for side 1 in it. */
export type GameEvent = { who?: number } & (
  | { kind: "hit"; side: Side; x: number; y: number; z: number; damage: number; heavy: boolean; move: Move; combo: number }
  | { kind: "parry"; side: Side; x: number; y: number; z: number }
  | { kind: "slam"; side: Side; x: number; y: number; z: number; damage: number }
  | { kind: "propHit"; id: number; x: number; z: number }
  | { kind: "propBreak"; id: number; x: number; z: number }
  | { kind: "ghostHit"; x: number; z: number }
  /** a car in the street was struck; `broke` when its glass went */
  | { kind: "clang"; id: number; x: number; y: number; z: number; heavy: boolean; broke: boolean }
  | { kind: "evade"; side: Side; x: number; y: number; z: number }
  | { kind: "swing"; side: Side; move: Move; combo: number }
  | { kind: "dodge"; side: Side }
  | { kind: "cast"; side: Side; name: string; banned: Move | null; delay: number }
  /** a technique takes hold: where its aimed part came down, and whether it caught anyone */
  | { kind: "blast"; side: Side; x: number; y: number; z: number; facing: number; hit: boolean; step: number }
  /** a chain goes on: its next step has started */
  | { kind: "step"; side: Side; step: number; delay: number }
  | { kind: "cancelled"; side: Side; name: string }
  | { kind: "broken"; side: Side; name: string }
  | { kind: "penalty"; side: Side; x: number; z: number }
  /** a perfectly timed heavy blow; side is who was hit */
  | { kind: "flash"; side: Side; x: number; y: number; z: number }
  | { kind: "grade"; side: Side; grade: Grade }
  | { kind: "sign"; side: Side; name: string }
  | { kind: "domain"; side: Side; name: string; state: "open" | "over" | "broken" | "clash" }
  /** two domains meet, `side` being who answered; or one of them has swallowed the other, `side` being whose is left */
  | { kind: "clash"; side: Side; name: string; state: "start" | "won" }
  /** a cut inside a domain; side is who was cut, or whose shell took it */
  | { kind: "cut"; side: Side; x: number; y: number; z: number; shell: boolean }
  | { kind: "shot"; side: Side; id: number }
  /** a shot met something: a body, a wall, or the end of its wait */
  | { kind: "splash"; side: Side; x: number; y: number; z: number; r: number; burst: boolean; hit: boolean }
  | { kind: "fight" }
  | { kind: "roundEnd"; winner: Side | null; timeout: boolean }
  /** in the city: a curse has seen you, lost you, or been exorcised */
  | { kind: "hunt" | "lost" | "gone"; side: Side; curse: CurseId; x: number; z: number });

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
  chains: Chain[];
  effects: ActiveEffect[];
  ghosts: Ghost[];
  shots: Shot[];
  /** rounds needed to win, and ticks in a round */
  goal: number;
  length: number;
  /** the hand sign in progress, and the domain that is open */
  opening: { owner: Side; t: number } | null;
  /** the other one answering that sign with their own */
  reply: { owner: Side; t: number } | null;
  /** set while two domains fight over the place; `domain` is then the first of them */
  clash: Clash | null;
  domain: OpenDomain | null;
  props: Prop[];
  events: GameEvent[];
  roundWinner: Side | null;
  swings: number;
  /** the open city: the curses about besides the one in `fighters`, which is whichever matters most. Null in an arena */
  others: Fighter[] | null;
  /** the cars of the city, and what has been done to them */
  cars?: Car[];
  /** curses that were just beaten, still falling */
  fallen: Fighter[];
  /** one of the others is standing in for side 1 */
  aside: boolean;
  /** the middle of the closing edge */
  mid: { x: number; z: number };
  /** where both stood in the city before a domain took them, and how far it moved them */
  taken: { at: { x: number; z: number }[]; by: { x: number; z: number } } | null;
}

const other = (s: Side): Side => (s === 0 ? 1 : 0);

function newFighter(side: Side, technique: Technique | null, wins: number, control: number, from: Pick<Fighter, "curse" | "cap" | "depth" | "tally">): Fighter {
  const hp = from.curse?.hp ?? MAX_HP;
  return {
    id: side, x: side === 0 ? -4 : 4, y: 0, z: 0, vx: 0, vy: 0, vz: 0, path: null, hopped: false, kicked: false, stoodAt: 0, launched: false, juggled: false, risen: false, chased: false,
    airHits: 0, string: 0, parryCd: 0, facing: side === 0 ? Math.PI / 2 : -Math.PI / 2,
    hp, maxHp: hp, curse: from.curse, worn: 0, cap: from.cap, depth: from.depth, tally: from.tally, energy: START_ENERGY, move: null, t: 0, combo: 0, swing: 0, hitThisSwing: false,
    stun: 0, grace: 0, dodgeCd: 0, techCd: 0, buffer: null, bufferT: 0, chain: 0,
    lastMove: null, repeats: 0, history: [], technique, wins,
    charging: 0, shield: 0, shieldT: 0, mended: 0, steady: 0, uses: 0,
    control, focus: 0, taps: 0, tapAt: 0, opened: false,
  };
}

/** A curse for the open city. */
export function newCurse(kind: CurseId, id: number, x: number, z: number): Fighter {
  const curse = CURSES[kind];
  return { ...newFighter(1, curse.technique ?? null, 0, curse.technique ? 100 : 0, { curse, cap: 100, depth: 1, tally: { parry: 0, slip: 0, flash: 0 } }), id, x, z, facing: x * 7 + z };
}

export interface Terms {
  /** how far each side has come; without it, everything can be reached */
  levels?: [Level, Level];
  /** the second fighter is a curse: one round, and more time for the big ones */
  curse?: CurseId;
}
/** `control` is what both start with: 25 is enough to use a technique at once. */
export function createMatch(a: Technique | null, b: Technique | null, control = 0, terms: Terms = {}): State {
  standIn(null);
  const curse = terms.curse ? CURSES[terms.curse] : null;
  const who = (side: Side) => {
    const level = side === 1 && curse ? null : terms.levels?.[side];
    return { curse: side === 1 ? curse : null, cap: level?.cap ?? 100, depth: level?.depth || 1, tally: { parry: 0, slip: 0, flash: 0 } };
  };
  const length = (curse ? 150 : ROUND_SECONDS) * TPS;
  const theirs = curse ? curse.technique ?? null : b;
  return {
    shots: [], goal: curse ? 1 : 2, length,
    tick: 0, phase: "countdown", phaseT: COUNTDOWN, round: 1, clock: length, freeze: 0,
    radius: ARENA_RADIUS, fighters: [newFighter(0, a, 0, Math.min(control, who(0).cap), who(0)), newFighter(1, theirs, 0, curse ? (curse.technique ? 100 : 0) : Math.min(control, who(1).cap), who(1))],
    casts: [], chains: [], effects: [], ghosts: [], opening: null, reply: null, clash: null, domain: null, props: createProps(), events: [], roundWinner: null, swings: 0,
    others: null, fallen: [], aside: false, mid: { x: 0, z: 0 }, taken: null,
  };
}

function nextRound(s: State) {
  s.fighters = [
    newFighter(0, s.fighters[0].technique, s.fighters[0].wins, s.fighters[0].control, s.fighters[0]),
    newFighter(1, s.fighters[1].technique, s.fighters[1].wins, s.fighters[1].control, s.fighters[1]),
  ];
  s.phase = "countdown";
  s.phaseT = COUNTDOWN;
  s.round++;
  s.clock = s.length;
  s.shots = [];
  s.radius = ARENA_RADIUS;
  s.casts = [];
  s.chains = [];
  s.effects = [];
  s.ghosts = [];
  s.opening = s.reply = s.clash = s.domain = null;
  s.props = createProps();
  s.freeze = 0;
  s.roundWinner = null;
}

/** One of this fighter's lasting effects is running. The ones that need to connect only count once they have. */
const holds = (s: State, owner: Side, kind: EffectKind) =>
  s.effects.some((e) => e.owner === owner && has(e.technique, kind) && (e.landed || (kind !== "slow" && kind !== "seal")));
/** The move a fighter has lost for now. */
export const sealedMove = (s: State, side: Side): Sealable | null =>
  holds(s, other(side), "seal") ? s.effects.flatMap((e) => (e.owner === other(side) && e.landed ? e.technique.effects : [])).find((e) => e.kind === "seal")?.move ?? "heavy" : null;
export const castOf = (s: State, owner: Side) => s.casts.find((c) => c.owner === owner);
export const chainOf = (s: State, owner: Side) => s.chains.find((c) => c.owner === owner);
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
export const gradeOf = (f: Fighter) => gradeAt(f.control);
/** What the technique costs this fighter now. */
export const costOf = (f: Fighter) => (f.technique ? Math.round(energyCost(f.technique) * GROWTH[gradeOf(f)].cost) : 0);
export const canOpen = (s: State, side: Side) => {
  const f = s.fighters[side];
  // In the city there has to be someone close enough to take along.
  if (s.others && !s.domain && gapTo(s.fighters[0], s.fighters[1]) > AIM) return false;
  return !!f.technique?.domain && gradeOf(f) === 3 && f.energy >= DOMAIN_COST && !f.opened && s.opening?.owner !== side && !s.reply && !s.clash && !(s.domain && s.opening) && s.domain?.owner !== side && !castOf(s, side);
};
/** The hand sign this fighter is making, if any. */
export const signOf = (s: State, side: Side) => (s.opening?.owner === side ? s.opening : s.reply?.owner === side ? s.reply : null);
/** The chance, 0 to 1, that side 0's domain swallows the other, if the two never broke each other. */
export function clashOdds(s: State) {
  const [a, b] = s.fighters;
  const deep = (f: Fighter) => (f.curse ? SPECIAL_DEPTH : f.depth);
  const richer = Math.max(-1, Math.min(1, (a.energy - b.energy) / CLASH.richer));
  const p = 0.5 + CLASH.level * (deep(a) - deep(b)) + CLASH.energy * richer + (s.clash?.push ?? 0);
  return Math.max(1 - CLASH.sure, Math.min(CLASH.sure, p));
}
/** Holding a shell of cursed energy against someone's domain. */
export const shelled = (s: State, side: Side) => {
  const f = s.fighters[side];
  return !s.clash && s.domain?.owner === other(side) && f.focus > 0 && f.energy >= SHELL_COST;
};
function learn(s: State, side: Side, much: number, most = 100) {
  const f = s.fighters[side];
  const was = gradeOf(f);
  f.control = Math.max(f.control, Math.min(most, f.cap, f.control + much));
  const now = gradeOf(f);
  if (now > was) s.events.push({ kind: "grade", side, grade: now });
}
export const techReady = (s: State, side: Side) => {
  const f = s.fighters[side];
  return !!f.technique && gradeOf(f) > 0 && !signOf(s, side) && f.techCd === 0 && f.energy >= costOf(f) &&
    !effectOf(s, side) && !castOf(s, side) && !chainOf(s, side) && !s.ghosts.some((g) => g.owner === side) &&
    (f.uses === 0 || (f.technique.trigger !== "last" && !f.technique.vows.includes("once"))) &&
    (!has(f.technique, "echo") || f.history.length >= MIN_ECHO_TICKS);
};

/** Pays for and starts the technique. Returns false if it cannot fire. */
function fire(s: State, side: Side, banned: Move | null = null): boolean {
  const f = s.fighters[side];
  const t = f.technique;
  if (!t || !techReady(s, side)) return false;
  f.energy -= costOf(f);
  f.techCd = TECH_COOLDOWN;
  f.uses++;
  // A price in blood never takes the last of it.
  if (t.vows.includes("blood")) f.hp = Math.max(1, f.hp - 10);
  if (t.trigger === "charge") f.charging = 90;
  send(s, side, t, 0, banned);
  return true;
}

/** Starts one step of a technique. */
function send(s: State, side: Side, whole: Technique, step: number, banned: Move | null = null) {
  const f = s.fighters[side];
  const foe = s.fighters[other(side)];
  const t = stages(whole)[step];
  const move = has(t, "rule") ? banned ?? foe.lastMove ?? "light" : null;
  const delay = castDelay(t);
  s.events.push(step ? { kind: "step", side, step, delay } : { kind: "cast", side, name: t.name, banned: move, delay });
  // Out in the city there may be nobody to aim at.
  const alone = !!s.others && gapTo(f, foe) > AIM;
  const drawn = t.reach === "drawn" ? pathOf(t) : null;
  const gap = alone ? AHEAD : Math.hypot(foe.x - f.x, foe.z - f.z);
  const at = t.reach !== "spot" && drawn?.from !== "them" ? f : alone ? { x: f.x + Math.sin(f.facing) * 5, y: f.y, z: f.z + Math.cos(f.facing) * 5 } : foe;
  const cast: Cast = { owner: side, technique: t, t: 0, delay, x: at.x, y: at.y, z: at.z, facing: alone ? f.facing : Math.atan2(foe.x - f.x, foe.z - f.z), banned: move,
    whole, step, scale: drawn?.from === "me" ? Math.max(0.6, Math.min(1.6, gap / AHEAD)) : 1, slipped: false, caught: [],
  };
  if (delay === 0) takeHold(s, cast);
  else s.casts.push(cast);
}

/** 0 to 1: how far along its path the head of a drawn attack is. Below 0 it has not left yet. */
export const flown = (c: Cast, alpha = 0) => (c.t + alpha - c.delay + flightTicks(c.technique)) / flightTicks(c.technique);
/** The head of a drawn attack, on the ground. */
export function headOf(c: Cast, u: number) {
  const p = onGround(c, pathOf(c.technique), Math.max(0, Math.min(1, u)));
  return { ...p, y: heightAt(p.x, p.z) };
}
/** Moves the head along. True once it has struck the opponent, or something in its way. */
function fly(s: State, c: Cast): "hit" | "wall" | null {
  const u = flown(c);
  if (u < 0) return null;
  const [from, to] = [headOf(c, u - 1 / flightTicks(c.technique)), headOf(c, u)];
  const touches = (f: Fighter) => Math.hypot(f.x - to.x, f.z - to.z) <= HEAD && Math.abs(f.y - to.y) <= 1.6;
  if (c.owner === 0 && !s.domain) for (const o of s.others ?? []) aside(s, o, () => {
    if (!touches(o) || c.caught.includes(o.id)) return;
    c.caught.push(o.id);
    blast(s, c);
  });
  const foe = s.fighters[other(c.owner)];
  if (touches(foe)) {
    if (!isUntouchable(foe)) return "hit";
    if (!c.slipped) s.events.push({ kind: "evade", side: other(c.owner), x: foe.x, y: foe.y, z: foe.z });
    c.slipped = true;
  }
  return u > 0 && coverBetween(s.props, from, to) ? "wall" : null;
}

/** After one step: gets the next one ready, if this is how it was meant to go. */
function follow(s: State, c: Cast, landed: boolean) {
  const next = c.whole.then?.[c.step];
  if (!next || (next.when === "hit" && !landed) || (next.when === "miss" && landed)) return;
  const waits = LINKS[next.when].window;
  s.chains.push({ owner: c.owner, whole: c.whole, step: c.step + 1, when: next.when, armed: !waits, wait: waits ? 0 : Math.round(next.after * TPS), left: (waits ?? 0) * TPS });
}
/** What a waiting chain was waiting for has happened. */
function arm(s: State, owner: Side, when: Link) {
  const c = chainOf(s, owner);
  if (!c || c.armed || c.when !== when) return false;
  c.armed = true;
  c.wait = Math.round(c.whole.then![c.step - 1].after * TPS);
  return true;
}
function runChains(s: State) {
  const [a, b] = s.fighters;
  if (gapTo(a, b) < NEARBY) for (const side of [0, 1] as Side[]) arm(s, side, "near");
  for (const c of [...s.chains]) {
    if (c.armed ? c.wait-- > 0 : c.left-- > 0) continue;
    s.chains = s.chains.filter((x) => x !== c);
    if (c.armed && s.fighters[c.owner].hp > 0) send(s, c.owner, c.whole, c.step);
  }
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
  if (reach === "all") return !s.others || Math.hypot(foe.x - c.x, foe.z - c.z) < AIM;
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
  const grown = GROWTH[gradeOf(by)].power;
  const power = (kind: EffectKind) => Math.round((parts.find((p) => p.kind === kind)?.power ?? 0) * grown);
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
function takeHold(s: State, c: Cast, struck = false) {
  const f = s.fighters[c.owner];
  const t = c.technique;
  const grade = gradeOf(f);
  const grown = GROWTH[grade];
  const drawn = t.reach === "drawn" && isAimed(t);
  const head = drawn ? headOf(c, flown(c)) : c;
  if (t.reach !== "spot" && t.reach !== "line" && !drawn) Object.assign(c, { x: f.x, y: f.y, z: f.z });
  let landed = false;
  if (isAimed(t)) {
    const foe = s.fighters[other(c.owner)];
    landed = drawn ? struck : catches(s, c, foe);
    s.events.push({ kind: "blast", side: c.owner, x: head.x, y: head.y, z: head.z, facing: c.facing, hit: landed, step: c.step });
    if (landed) blast(s, c);
    // It does not care how many of them there are.
    if (drawn) { /* it has met everyone on its way already */ }
    else if (c.owner === 0 && !s.domain) for (const o of s.others ?? []) aside(s, o, () => { if (catches(s, c, o)) blast(s, c); });
    else if (isUntouchable(foe)) s.events.push({ kind: "evade", side: other(c.owner), x: foe.x, y: foe.y, z: foe.z });
  } else if (c.delay > 0) s.events.push({ kind: "blast", side: c.owner, x: f.x, y: f.y, z: f.z, facing: f.facing, hit: false, step: c.step });
  for (const p of t.effects) {
    if (p.kind === "heal" || p.kind === "shield") {
      const n = Math.min(Math.round((p.power ?? 0) * grown.power), MENDING - f.mended);
      f.mended += n;
      if (p.kind === "heal") f.hp = Math.min(MAX_HP, f.hp + n);
      else {
        f.shield = n;
        f.shieldT = SHIELD_TICKS;
      }
    } else if (p.kind === "echo" && f.history.length >= MIN_ECHO_TICKS) {
      s.ghosts.push({ owner: c.owner, frames: f.history.slice(), i: 0, hp: GHOST_HP, share: grown.echo, lastHitSwing: -1, spentSwing: -1 });
    }
  }
  // With nothing left to run on after a miss, it is simply over.
  if (lasts(t) && (landed || t.effects.some((p) => ["haste", "reshape", "rule", "screen"].includes(p.kind)))) {
    s.effects.push({ owner: c.owner, technique: t, left: Math.round(t.duration * TPS * grown.time), grade, hits: 0, banned: c.banned, landed, step: c.step });
  }
  follow(s, c, landed);
}

function breakEffect(s: State, e: ActiveEffect) {
  if (e.left <= 0) return;
  e.left = 0;
  s.events.push({ kind: "broken", side: e.owner, name: e.technique.name });
}

/** Lets another curse be the opponent for a moment. */
function aside(s: State, o: Fighter, run: () => void) {
  const [lead, from] = [s.fighters[1], s.events.length];
  s.fighters[1] = o;
  s.aside = true;
  run();
  s.aside = false;
  s.fighters[1] = lead;
  for (let i = from; i < s.events.length; i++) s.events[i].who ??= o.id;
}

/** A domain has its own ground. In the city it lifts both of them out of the street, and puts them back afterwards. */
function take(s: State) {
  if (!s.others) return;
  const [a, b] = s.fighters;
  const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
  const near = Math.min(1, 8 / (Math.hypot(a.x - b.x, a.z - b.z) || 1));
  s.taken = { at: s.fighters.map((f) => ({ x: f.x, z: f.z })), by: { x: -x, z: 2 - z } };
  standIn(null);
  for (const f of s.fighters) Object.assign(f, { x: (f.x - x) * near, z: (f.z - z) * near + 2, y: 0, vy: 0, path: null, stoodAt: 0 });
  s.shots = [];
  s.radius = ARENA_RADIUS;
  s.mid = { x: 0, z: 0 };
}
function giveBack(s: State) {
  if (!s.taken) return;
  standIn(CITY.walls);
  s.fighters.forEach((f, i) => Object.assign(f, s.taken!.at[i], { y: heightAt(s.taken!.at[i].x, s.taken!.at[i].z), vx: 0, vy: 0, vz: 0, path: null, stoodAt: 0, juggled: false }));
  s.taken = null;
  s.shots = [];
  s.radius = BOUNDLESS;
}
/** The owner of whatever was opened is gone. */
export function release(s: State) {
  if (s.opening?.owner === 1) [s.opening, s.reply] = [s.reply, null];
  if (s.reply?.owner === 1) s.reply = null;
  if (s.domain) closeDomain(s, "over");
}

function closeDomain(s: State, state: "over" | "broken" | "clash") {
  const d = s.domain;
  if (!d) return;
  if (s.clash) burn(s.fighters[other(d.owner)]);
  s.domain = s.clash = null;
  giveBack(s);
  burn(s.fighters[d.owner]);
  s.events.push({ kind: "domain", side: d.owner, name: nameOf(s, d.owner), state });
}
const nameOf = (s: State, side: Side) => s.fighters[side].technique?.domain?.name ?? "";
/** A domain that has ended burns its owner out, and mastery has to be found again. */
function burn(f: Fighter) {
  f.techCd = BURNOUT;
  f.control = Math.min(f.control, GRADES[2].from);
}
function openUp(s: State, owner: Side) {
  const f = s.fighters[owner];
  const d = f.technique!.domain!;
  s.domain = { owner, t: 0, left: Math.round(d.seconds * TPS * deeper(f.depth)), next: d.every * TPS, hits: 0, x: f.x, z: f.z };
}

/** Two places fight over one piece of ground. It throws both of their owners apart, face to face across the border. */
function collide(s: State, answer: Side) {
  const [a, b] = s.fighters;
  const west: Side = a.x <= b.x ? 0 : 1;
  s.clash = { first: other(answer), t: 0, left: CLASH_TICKS, push: 0, west };
  s.shots = [];
  s.fighters.forEach((f, i) => {
    const way = i === west ? -1 : 1;
    Object.assign(f, { x: way * 3, y: heightAt(way * 3, 2), z: 2, vx: 0, vy: 0, vz: 0, facing: (-way * Math.PI) / 2, move: null, buffer: null, charging: 0, stun: 0, focus: 0, path: null, juggled: false, launched: false });
    f.stoodAt = f.y;
  });
  s.events.push({ kind: "clash", side: answer, name: nameOf(s, answer), state: "start" });
}

/** A number from 0 to 1 that nobody can foresee, but that is the same whenever the same fight is played again. */
function fate(s: State) {
  const [a, b] = s.fighters;
  let n = s.tick * 7919 + s.swings * 104729 + s.round * 31;
  for (const v of [a.x, a.z, b.x, b.z, a.hp, b.hp, a.energy, b.energy]) n = Math.imul(n ^ Math.round(v * 1000), 2654435761) ^ (n >>> 13);
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}

/** One of them gives way. If it was close, neither place survives. */
function settleClash(s: State) {
  const odds = clashOdds(s);
  const both = CLASH.both * (1 - Math.abs(odds - 0.5) / (CLASH.sure - 0.5));
  const roll = fate(s);
  if (Math.abs(roll - odds) < both) return closeDomain(s, "clash");
  const winner: Side = roll < odds ? 0 : 1;
  const { first } = s.clash!;
  s.clash = null;
  burn(s.fighters[other(winner)]);
  // The first one goes on where it was interrupted; the answer has all of its time before it.
  if (winner === first) Object.assign(s.domain!, { t: 0, next: s.fighters[winner].technique!.domain!.every * TPS, hits: 0 });
  else openUp(s, winner);
  s.events.push({ kind: "clash", side: winner, name: nameOf(s, winner), state: "won" });
}

/** The sign is made, and then nothing its owner aims at the other one can miss. */
function runDomain(s: State) {
  if (s.reply) s.reply.t++;
  if (s.opening && ++s.opening.t >= SIGN_TICKS) {
    const { owner } = s.opening;
    const answered = !!s.reply;
    s.opening = s.reply = null;
    if (s.domain) collide(s, owner);
    else {
      take(s);
      openUp(s, owner);
      if (answered) collide(s, other(owner));
      else s.events.push({ kind: "domain", side: owner, name: nameOf(s, owner), state: "open" });
    }
    return;
  }
  if (s.clash) {
    s.clash.t++;
    if (--s.clash.left <= 0) settleClash(s);
    return;
  }
  const open = s.domain;
  if (!open) return;
  open.t++;
  const d = s.fighters[open.owner].technique!.domain!;
  const victim = other(open.owner);
  const v = s.fighters[victim];
  if (--open.next <= 0) {
    open.next = d.every * TPS;
    const shell = shelled(s, victim);
    if (shell) v.energy -= SHELL_COST;
    else hurt(v, d.damage * deeper(s.fighters[open.owner].depth));
    s.events.push({ kind: "cut", side: victim, x: v.x, y: v.y, z: v.z, shell });
  }
  if (--open.left <= 0) closeDomain(s, "over");
}

/** Being hit stops a technique that is still coming, and can end one that is running. */
function weaken(s: State, victim: Side, by: Move | null) {
  const f = s.fighters[victim];
  if (s.aside && victim === 1) return; // whatever is open belongs to another curse
  if (signOf(s, victim)) {
    // If both were at it, the other one goes on alone.
    if (s.opening?.owner === victim) s.opening = s.reply;
    s.reply = null;
    f.charging = 0;
    s.events.push({ kind: "cancelled", side: victim, name: f.technique?.domain?.name ?? "" });
  }
  if (s.clash) {
    const much = by === "light" || by === "air" || by === null ? CLASH.light : CLASH.heavy;
    s.clash.push = Math.max(-CLASH.blows, Math.min(CLASH.blows, s.clash.push + (victim === 1 ? much : -much)));
  } else if (s.domain?.owner === victim && ++s.domain.hits >= DOMAIN_HITS) closeDomain(s, "broken");
  if (chainOf(s, victim)) {
    s.chains = s.chains.filter((c) => c.owner !== victim);
    s.events.push({ kind: "cancelled", side: victim, name: f.technique?.name ?? "" });
  }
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
  if (inCity()) {
    // Lands short of a wall.
    const t = clearTo(f.x, f.z, end.x, end.z, 0.3, 0.45);
    end.x = f.x + (end.x - f.x) * t;
    end.z = f.z + (end.z - f.z) * t;
  }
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
  if (inCity() || len < 0.1 || input.mz / len > -0.5 || f.y > TERRACE_HEIGHT - 0.1) return null;
  if (f.z <= TERRACE_Z || f.z > TERRACE_Z + 0.75 || heightAt(f.x, f.z) > 0 || heightAt(f.x, TERRACE_Z + 0.02) > 0) return null;
  return { x: f.x, y: f.y, z: f.z, tx: f.x + (input.mx / len) * 0.5, ty: TERRACE_HEIGHT, tz: TERRACE_Z - 0.8, top: 0 };
}

/** The direction out of a wall within reach of the feet: a pillar, a rock, or the edge Closing World draws. */
function wallNear(s: State, f: Fighter): [number, number] | null {
  for (const p of s.props) {
    const d = Math.hypot(f.x - p.x, f.z - p.z);
    if (standing(p) && p.kind !== "urn" && d > 0.01 && d < p.r + 0.95 && f.y > p.y - 0.2 && f.y < p.y + PROP_SIZE[p.kind].height - 0.7) return [(f.x - p.x) / d, (f.z - p.z) / d];
  }
  if (inCity()) for (const w of wallsNear(f.x, f.z)) {
    if (w.h < f.y + 1.5 || w.kind === "water") continue;
    const dx = f.x - Math.max(w.x0, Math.min(w.x1, f.x));
    const dz = f.z - Math.max(w.z0, Math.min(w.z1, f.z));
    const gap = Math.hypot(dx, dz);
    if (gap > 0.01 && gap < 0.9) return [dx / gap, dz / gap];
  }
  if (s.others) return null;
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
  f.taps = f.focus = 0;
  if (move === "jump" || move === "vault" || move === "wall") return;
  if (move === "maul") {
    f.facing = Math.atan2(foe.x - f.x, foe.z - f.z);
    s.events.push({ kind: "swing", side, move, combo });
    noteMove(s, side, weightOf(MAULS[combo]));
    return;
  }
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
    if (!arm(s, other(side), "dodge") && foe.technique?.trigger === "dodge") fire(s, other(side));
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

  if (input.domain && free(f) && !up && canOpen(s, side)) {
    f.energy -= DOMAIN_COST;
    f.opened = true;
    f.charging = SIGN_TICKS + 1;
    f.move = null;
    f.focus = 0;
    if (s.opening) s.reply = { owner: side, t: 0 };
    else s.opening = { owner: side, t: 0 };
    s.events.push({ kind: "sign", side, name: f.technique!.domain!.name });
    return;
  }
  // Nothing but breathing: control and energy come faster, and a hit is easy to land on you.
  if (input.focus && !f.move && !up && !f.buffer) {
    f.vx = f.vz = 0;
    f.facing = Math.atan2(foe.x - f.x, foe.z - f.z);
    if (++f.focus > FOCUS_SETTLE && (s.clash || s.domain?.owner !== other(side))) {
      learn(s, side, LEARN.focus, FOCUS_LIMIT);
      f.energy = Math.min(MAX_ENERGY, f.energy + 2 * ENERGY_PER_TICK);
    }
    return;
  }
  f.focus = 0;
  if (input.maul !== undefined && f.curse && free(f) && !up && sealed !== weightOf(MAULS[input.maul])) return begin(s, side, "maul", input.maul, input);

  if (input.tech && free(f) && arm(s, side, "again")) return;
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
  if (f.move === "maul") {
    const m = MAULS[f.combo];
    const live = f.t >= m.windup && f.t < m.windup + m.active;
    // Follows them with its eyes for the first part, then it is committed.
    if (f.t < m.windup * 0.6) f.facing = Math.atan2(foe.x - f.x, foe.z - f.z);
    if (f.t === m.windup && (m.shots || m.burst)) hurl(s, side, m);
    const near = Math.hypot(foe.x - f.x, foe.z - f.z) < f.curse!.r + 0.7;
    const speed = live && !(near && !f.hitThisSwing && m.look !== "charge") ? (m.rush ?? 0) : 0;
    f.vx = Math.sin(f.facing) * speed;
    f.vz = Math.cos(f.facing) * speed;
    return;
  }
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
  const angry = f.curse?.rage && f.hp < f.maxHp / 2 ? f.curse.rage : 1;
  const weight = (f.curse ? f.curse.speed * angry : 1) * (hasVow(s, side, "heavy") ? 0.7 : 1) * (holds(s, other(side), "slow") ? 0.7 : 1) * (holds(s, side, "haste") ? 1.3 : 1) * (f.move === "land" || (f.move === "jump" && !up) ? 0.55 : 1);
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
  const [x, z] = [p.x - s.mid.x, p.z - s.mid.z];
  const d = Math.hypot(x, z);
  // Whoever was outside when a ring closed stays outside.
  if (d > max && (!s.others || s.domain || d < max + 2)) {
    p.x = s.mid.x + (x * max) / d;
    p.z = s.mid.z + (z * max) / d;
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
  if (inCity()) {
    const r = Math.min(0.5, f.curse?.r ?? 0.4);
    for (const w of wallsNear(f.x, f.z)) {
      if (f.y > w.h) continue;
      const nx = Math.max(w.x0, Math.min(w.x1, f.x));
      const nz = Math.max(w.z0, Math.min(w.z1, f.z));
      const [px, pz] = [f.x - nx, f.z - nz];
      const d = Math.hypot(px, pz);
      if (d >= r) continue;
      if (d > 0.001) {
        f.x = nx + (px / d) * r;
        f.z = nz + (pz / d) * r;
      } else {
        // Came down on top of it: out by the nearest side.
        const out = [f.x - w.x0, w.x1 - f.x, f.z - w.z0, w.z1 - f.z];
        const k = out.indexOf(Math.min(...out));
        if (k < 2) f.x = k ? w.x1 + r : w.x0 - r;
        else f.z = k > 2 ? w.z1 + r : w.z0 - r;
      }
      met = "ledge";
    }
  }
  return met;
}

/** A car someone left in the street. It never breaks apart, but it shows what hit it, and it may cry out. */
export interface Car { /** its place in CITY.things */ id: number; hurt: number; /** ticks it goes on crying for */ alarm: number; wreck: boolean; lastHitSwing: number; dents: { x: number; y: number; z: number; deep: number }[] }
export const createCars = (): Car[] => CITY.things.flatMap((t, id) => (VEHICLES.includes(t.model) ? [{ id, hurt: 0, alarm: 0, wreck: isWreck(t.model), lastHitSwing: -1, dents: [] }] : []));
const ALARM = 9 * TPS;
/** The point of a car nearest to a spot. */
const sideOf = (c: Car, x: number, z: number) => {
  const w = CITY.things[c.id].wall!;
  return { x: Math.max(w.x0, Math.min(w.x1, x)), z: Math.max(w.z0, Math.min(w.z1, z)) };
};
function dent(s: State, c: Car, x: number, y: number, z: number, damage: number) {
  const was = c.hurt;
  c.hurt = Math.min(1, c.hurt + damage / 45);
  const deep = Math.min(0.3, 0.05 + damage * 0.012);
  const near = c.dents.find((d) => Math.hypot(d.x - x, d.z - z) < 0.6);
  if (near) near.deep = Math.min(0.36, near.deep + deep * 0.5);
  else if (c.dents.length < 3) c.dents.push({ x, y, z, deep });
  else Object.assign(c.dents.reduce((a, b) => (b.deep < a.deep ? b : a)), { x, y, z, deep });
  if (!c.wreck && damage >= 8 && c.alarm <= 0) c.alarm = ALARM;
  s.events.push({ kind: "clang", id: c.id, x, y, z, heavy: damage >= 10, broke: !c.wreck && was < 0.3 && c.hurt >= 0.3 });
}
/** Dents whatever car is at a spot. */
function crash(s: State, x: number, y: number, z: number, damage: number) {
  if (!inCity()) return;
  for (const c of s.cars ?? []) {
    const at = sideOf(c, x, z);
    if (Math.hypot(at.x - x, at.z - z) < 0.75) return dent(s, c, at.x, y, at.z, damage);
  }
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
    if (!breaks) crash(s, f.x, f.y + 0.7, f.z, 16);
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

interface PendingHit { by: Side; move: Move; combo: number; atk: Attack; facing: number; ghost: Ghost | null; /** thrown, so parrying it does nothing to whoever threw it */ far?: boolean }

/** What a curse throws, or calls up out of the ground. */
function hurl(s: State, side: Side, m: Maul) {
  const f = s.fighters[side];
  const foe = s.fighters[other(side)];
  const add = (shot: Omit<Shot, "id" | "owner" | "atk" | "who">) => {
    const id = ++s.swings;
    s.shots.push({ id, owner: side, who: f.id, atk: m, ...shot });
    s.events.push({ kind: "shot", side, id });
  };
  if (m.shots) for (let i = 0; i < m.shots.n; i++) {
    const a = f.facing + (i - (m.shots.n - 1) / 2) * m.shots.spread;
    const reach = f.curse!.r + 0.3;
    add({ kind: "orb", x: f.x + Math.sin(a) * reach, y: f.y, z: f.z + Math.cos(a) * reach, vx: Math.sin(a) * m.shots.speed, vz: Math.cos(a) * m.shots.speed, r: 0.55, left: 130, life: 130 });
  }
  // Later ones wait their turn, and are aimed when it comes.
  if (m.burst) for (let i = 0; i < m.burst.n; i++) add({ kind: "burst", x: foe.x, y: heightAt(foe.x, foe.z), z: foe.z, vx: 0, vz: 0, r: m.burst.r, left: m.burst.wait + i * m.burst.every, life: m.burst.wait });
}

function flyShots(s: State): PendingHit[] {
  const hits: PendingHit[] = [];
  for (const o of s.shots) {
    const victim = other(o.owner);
    const v = s.fighters[victim];
    o.left--;
    if (o.kind === "burst") {
      if (o.left >= o.life) Object.assign(o, { x: v.x, y: heightAt(v.x, v.z), z: v.z });
      if (o.left > 0) continue;
      const hit = Math.hypot(v.x - o.x, v.z - o.z) < o.r + 0.2 && v.y - o.y < 1.2 && v.y - o.y > -1;
      s.events.push({ kind: "splash", side: o.owner, x: o.x, y: o.y, z: o.z, r: o.r, burst: true, hit, who: o.who });
      if (hit) strike(o, v, victim);
      continue;
    }
    const was = { x: o.x, y: o.y, z: o.z };
    o.x += o.vx * DT;
    o.z += o.vz * DT;
    const reached = Math.hypot(v.x - o.x, v.z - o.z) < o.r + 0.15 && Math.abs(v.y - o.y) < 1.2;
    // Rolling through one is a slip; it flies on.
    if (reached && isUntouchable(v)) {
      if (slipping(v) && o.life > 0) {
        o.life = 0;
        slip(s, victim);
        s.events.push({ kind: "evade", side: victim, x: v.x, y: v.y, z: v.z });
      }
      continue;
    }
    const wall = coverBetween(s.props, was, { x: o.x + o.vx * DT * 2, z: o.z + o.vz * DT * 2 });
    if (wall && wall.kind !== "stone") {
      wall.hp -= 6;
      if (standing(wall)) s.events.push({ kind: "propHit", id: wall.id, x: wall.x, z: wall.z });
      else breakProp(s, wall);
    }
    if (!reached && !wall && Math.hypot(o.x - s.mid.x, o.z - s.mid.z) < s.radius && heightAt(o.x, o.z) < o.y + 0.9) continue;
    o.left = 0;
    s.events.push({ kind: "splash", side: o.owner, x: o.x, y: o.y + 1, z: o.z, r: o.r, burst: false, hit: reached, who: o.who });
    if (wall && !reached) crash(s, wall.x, o.y + 0.8, wall.z, 9);
    if (reached) strike(o, v, victim);
  }
  s.shots = s.shots.filter((o) => o.left > 0);
  return hits;
  function strike(o: Shot, v: Fighter, victim: Side) {
    if (isUntouchable(v)) {
      if (slipping(v)) slip(s, victim);
      s.events.push({ kind: "evade", side: victim, x: v.x, y: v.y, z: v.z });
    } else hits.push({ by: o.owner, move: "maul", combo: MAULS.indexOf(o.atk), atk: o.atk, facing: o.kind === "orb" ? Math.atan2(o.vx, o.vz) : Math.atan2(v.x - s.fighters[o.owner].x, v.z - s.fighters[o.owner].z), ghost: null, far: true });
  }
}
function slip(s: State, side: Side) {
  s.fighters[side].tally.slip++;
  learn(s, side, LEARN.slip);
}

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

/** With no technique yet, all of the energy goes into the blows. */
const fury = (f: Fighter) => (f.curse || f.cap >= GRADES[1].from ? 1 : 1 + (0.1 * f.control) / f.cap);

function land(s: State, h: PendingHit) {
  const victim = other(h.by);
  const v = s.fighters[victim];
  const a = s.fighters[h.by];
  if (parrying(v)) {
    // Turned aside: the parrier is free at once, and a real attacker is left wide open.
    v.move = null;
    v.parryCd = 0;
    learn(s, victim, LEARN.parry);
    v.tally.parry++;
    v.energy = Math.min(MAX_ENERGY, v.energy + 10);
    if (!h.ghost && !h.far) {
      a.move = null;
      a.worn = 0;
      a.stun = PARRY_STAGGER;
      a.grace = 0;
      a.chain = 0;
      a.vx = -Math.sin(h.facing) * 4;
      a.vz = -Math.cos(h.facing) * 4;
    }
    s.freeze = Math.max(s.freeze, 12);
    s.events.push({ kind: "parry", side: victim, x: v.x, y: v.y, z: v.z });
    if (!h.ghost && !h.far) for (const e of s.effects) if (e.owner === h.by && e.technique.counter === "parry") breakEffect(s, e);
    return;
  }
  if (!h.ghost) v.string++;
  const full = h.ghost ? h.atk.damage * h.ghost.share : v.string > FULL_HITS ? Math.round(h.atk.damage * LATE_HITS) : h.atk.damage;
  const flash = !h.ghost && h.move === "heavy" && a.taps === 1 && HEAVY.windup - a.tapAt <= FLASH_WINDOW;
  const damage = (!h.ghost && a.technique?.vows.includes("weak") ? full * 0.75 : full) * (flash ? FLASH_POWER : 1) * (h.ghost ? 1 : fury(a));
  hurt(v, damage);
  if (!h.ghost) {
    learn(s, h.by, flash ? LEARN.flash : h.atk.grace > 0 || h.move === "launch" ? LEARN.heavy : LEARN.hit);
    learn(s, victim, LEARN.hurt);
  }
  v.focus = 0;
  v.chain = 0;
  // A heavy swing pushes through jabs, but not through a finisher or another heavy.
  // The bigger curses take a few blows before they give way, and then it starts again.
  const tough = v.curse && v.stun === 0 && !flash && (v.worn += h.atk.freeze > 5 ? 3 : 1) <= v.curse.poise;
  const armored = tough || (v.move === "heavy" && v.t >= ARMOR_FROM && h.atk.grace === 0);
  if (!armored) {
    v.worn = 0;
    v.move = null;
    v.path = null;
    v.hopped = false;
    v.stun = h.ghost ? 12 : h.atk.stun;
    v.grace = h.atk.grace;
    const push = h.atk.push * (v.curse?.give ?? 1);
    v.vx = Math.sin(h.facing) * push;
    v.vz = Math.cos(h.facing) * push;
    v.launched = push > 5;
    const heavy = !!v.curse && v.curse.give < 0.5;
    if (!h.ghost && !heavy) lift(a, v, h.move, h.combo);
  }
  s.freeze = Math.max(s.freeze, flash ? 18 : h.atk.freeze);
  if (flash) {
    a.energy = Math.min(MAX_ENERGY, a.energy + 20);
    a.tally.flash++;
    s.events.push({ kind: "flash", side: victim, x: v.x, y: v.y, z: v.z });
  }
  s.events.push({ kind: "hit", side: victim, x: v.x, y: v.y, z: v.z, damage, heavy: h.atk.freeze > 5, move: h.move, combo: h.combo });

  if (!armored) v.charging = 0;
  weaken(s, victim, h.move);
  if (!h.ghost) {
    a.chain++;
    if (a.chain >= 3 && a.technique?.trigger === "hits" && fire(s, h.by)) a.chain = 0;
  }
}

/** The blow one side is in the middle of, if it lands now. */
function swing(s: State, by: Side, hits: PendingHit[]) {
  {
    const f = s.fighters[by];
    const foe = s.fighters[other(by)];
    const atk = attackOf(f.move, f.combo);
    const thrown = f.move === "maul" && (MAULS[f.combo].shots || MAULS[f.combo].burst);
    if (f.move && atk && !thrown && striking(f, atk) && !f.hitThisSwing) {
      // Props are hit first, so a blow that breaks cover carries on to whoever hid behind it.
      for (const p of s.props) {
        if (!standing(p) || p.lastHitSwing === f.swing || !reaches(f, { ...atk, range: atk.range + p.r * 0.5 }, p)) continue;
        p.lastHitSwing = f.swing;
        p.hp -= atk.damage;
        if (standing(p)) s.events.push({ kind: "propHit", id: p.id, x: p.x, z: p.z });
        else breakProp(s, p);
      }
      if (inCity()) for (const c of s.cars ?? []) {
        const at = sideOf(c, f.x, f.z);
        if (c.lastHitSwing === f.swing || !reaches(f, atk, { ...at, y: f.y })) continue;
        c.lastHitSwing = f.swing;
        dent(s, c, at.x, f.y + (f.move === "light" ? 1.15 : 0.8), at.z, atk.damage);
      }
      // A big body is easier to reach.
      const wide = foe.curse ? Math.max(0, foe.curse.r - BODY / 2) : 0;
      if (reaches(f, wide ? { ...atk, range: atk.range + wide } : atk, foe) && !coverBetween(s.props, f, foe)) {
        f.hitThisSwing = true;
        // Being knocked back protects from everything except a chase.
        const safe = f.move === "chase" ? slipping(foe) : isUntouchable(foe);
        if (safe) {
          s.events.push({ kind: "evade", side: other(by), x: foe.x, y: foe.y, z: foe.z });
          if (slipping(foe)) slip(s, other(by));
        } else hits.push({ by, move: f.move, combo: f.combo, atk, facing: f.facing, ghost: null });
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
}

function strikes(s: State) {
  const hits: PendingHit[] = [];
  const me = s.fighters[0];
  const spent = me.hitThisSwing;
  swing(s, 0, hits);
  swing(s, 1, hits);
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
  hits.push(...flyShots(s));
  // Applied together so neither side gets priority.
  for (const h of hits) land(s, h);
  if (s.domain) return;
  // One swing goes through everyone in its way, and each of them can hit back.
  let struck = me.hitThisSwing;
  for (const o of s.others ?? []) aside(s, o, () => {
    const more: PendingHit[] = [];
    me.hitThisSwing = spent;
    swing(s, 0, more);
    struck ||= me.hitThisSwing;
    swing(s, 1, more);
    for (const h of more) land(s, h);
  });
  me.hitThisSwing = struck;
}

function endRound(s: State, timeout: boolean) {
  const [a, b] = s.fighters;
  const [ha, hb] = [a.hp / a.maxHp, b.hp / b.maxHp];
  // A curse that is still there when the time is up has won.
  s.roundWinner = b.curse ? (b.hp <= 0 && a.hp > 0 ? 0 : 1) : ha === hb ? null : ha > hb ? 0 : 1;
  if (s.roundWinner !== null) s.fighters[s.roundWinner].wins++;
  s.phase = "roundEnd";
  s.phaseT = ROUND_END;
  for (const f of s.fighters) f.move = null;
  s.shots = [];
  s.events.push({ kind: "roundEnd", winner: s.roundWinner, timeout });
}

/** The round is decided, but whoever was flying still has to come down. */
function comeToRest(s: State, side: Side) {
  const f = s.fighters[side];
  if (f.path) return;
  const hp = f.hp;
  if (f.y <= heightAt(f.x, f.z) && f.vy <= 0) {
    const grip = f.hp > 0 ? 0 : 0.9; // a beaten body slides, the winner stands
    f.vx *= grip;
    f.vz *= grip;
  }
  travel(s, side);
  confine(s, f);
  settle(s, side);
  if (!f.path) shift(s, f, 0, 0);
  confine(s, f);
  f.hp = hp; // walls no longer hurt
}

/** `rest` is what the other curses of the city do, in the order of `others`. */
export function step(s: State, inputs: [Input, Input], rest: Input[] = []) {
  s.events = [];
  tick(s, inputs, rest);
  for (const e of s.events) e.who ??= s.fighters[1].id;
}

function heed(f: Fighter, i: Input) {
  const pressed: Move | null = i.parry ? "parry" : i.dodge ? "dodge" : i.heavy ? "heavy" : i.light ? "light" : i.jump ? "jump" : null;
  if (i.heavy && f.move === "heavy" && f.t < HEAVY.windup) {
    f.taps++;
    f.tapAt = f.t;
  }
  if (pressed) {
    f.buffer = pressed;
    f.bufferT = BUFFER;
  } else if (f.bufferT > 0 && --f.bufferT === 0) f.buffer = null;
}

function age(f: Fighter) {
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

/** Two bodies cannot stand in one place. */
function part(s: State, a: Fighter, b: Fighter) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const room = BODY + (b.curse ? Math.max(0, b.curse.r - BODY / 2) : 0) + (a.curse ? Math.max(0, a.curse.r - BODY / 2) : 0);
  if (d >= room || Math.abs(a.y - b.y) >= 1 || [a, b].some((f) => ["dodge", "chase", "air", "dive", "vault", "wall"].includes(f.move ?? ""))) return;
  const nx = d > 0.001 ? dx / d : 1;
  const nz = d > 0.001 ? dz / d : 0;
  const p = (room - d) / 2;
  shift(s, a, -nx * p, -nz * p);
  shift(s, b, nx * p, nz * p);
}

function tick(s: State, inputs: [Input, Input], rest: Input[]) {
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
    if (s.freeze > 0) s.freeze--;
    else for (const side of [0, 1] as Side[]) comeToRest(s, side);
    if (--s.phaseT > 0) return;
    if (s.fighters.some((f) => f.wins >= s.goal)) s.phase = "matchEnd";
    else nextRound(s);
    return;
  }

  // While a domain is open, only the two in it are awake.
  const others = s.domain ? [] : s.others ?? [];
  for (const side of [0, 1] as Side[]) heed(s.fighters[side], inputs[side]);
  others.forEach((o, i) => heed(o, rest[i] ?? NO_INPUT));
  if (s.freeze > 0) {
    s.freeze--;
    return;
  }

  // Alternate who acts first so neither side gains from the order.
  const order: Side[] = s.tick % 2 ? [0, 1] : [1, 0];
  for (const side of order) act(s, side, inputs[side]);

  others.forEach((o, i) => aside(s, o, () => act(s, 1, rest[i] ?? NO_INPUT)));

  const walled = s.effects.filter((e) => has(e.technique, "reshape"));
  const closing = walled.map((e) => GROWTH[e.grade].edge);
  if (s.others && !s.domain) {
    // Out in the city the ring is drawn around whoever closes it.
    if (!closing.length) s.radius = BOUNDLESS;
    else if (s.radius > ARENA_RADIUS) {
      s.radius = ARENA_RADIUS;
      s.mid = { x: s.fighters[walled[0].owner].x, z: s.fighters[walled[0].owner].z };
    }
  }
  if (s.radius < BOUNDLESS) {
    const target = Math.min(ARENA_RADIUS, ...closing);
    const change = 4 * DT;
    s.radius += Math.max(-change, Math.min(change, target - s.radius));
  }

  const [a, b] = s.fighters;
  for (const side of order) travel(s, side);
  for (const o of others) aside(s, o, () => travel(s, 1));
  for (const f of [...s.fighters, ...others]) age(f);
  part(s, a, b);
  others.forEach((o, i) => {
    part(s, a, o);
    part(s, b, o);
    for (let k = 0; k < i; k++) part(s, others[k], o);
  });
  for (const side of order) {
    const f = s.fighters[side];
    confine(s, f);
    settle(s, side);
    if (!f.path) shift(s, f, 0, 0); // landing on top of a prop slides off it
    confine(s, f);
    f.history.push({ x: f.x, y: f.y, z: f.z, facing: f.facing, move: f.move, t: f.t, combo: f.combo, swing: f.swing });
    if (f.history.length > ECHO_TICKS) f.history.shift();
  }

  for (const o of others) aside(s, o, () => {
    confine(s, o);
    settle(s, 1);
    if (!o.path) shift(s, o, 0, 0);
    confine(s, o);
  });
  for (const o of s.fallen) aside(s, o, () => comeToRest(s, 1));

  strikes(s);

  for (const c of s.casts) {
    if (!s.casts.includes(c)) continue;
    c.t++;
    const met = c.technique.reach === "drawn" && isAimed(c.technique) ? fly(s, c) : null;
    if (!met && c.t < c.delay) continue;
    takeHold(s, c, met === "hit");
    c.delay = 0;
  }
  s.casts = s.casts.filter((c) => c.delay > 0);
  runChains(s);
  for (const side of order) {
    const f = s.fighters[side];
    if (f.technique?.trigger === "last" && f.hp > 0 && f.hp < LAST_STAND) fire(s, side);
  }
  runDomain(s);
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

  if (s.others) {
    // Nobody wins a city. It goes on until you fall; whoever keeps the curses clears the beaten ones away.
    if (a.hp <= 0) endRound(s, false);
    return;
  }
  s.clock--;
  if (a.hp <= 0 || b.hp <= 0) endRound(s, false);
  else if (s.clock <= 0) endRound(s, true);
}
