// A scripted opponent. It plays through the same Input as a person and
// reacts late on purpose, so it can be fooled.
import {
  BLAST_SIZE, NO_INPUT, attackOf, bannedMove, canChase, canOpen, canDodge, canJuggle, canParry, castOf, chainOf, effectOf, flown, headOf, gradeOf, isScrambled, sealedMove, techReady, TPS,
  type Input, type Move, type Side, type State,
} from "./sim";
import { MAULS } from "./curses";
import { flightTicks, has, isAimed, pathOf } from "./techniques";
import { STAIR_FOOT_Z, STAIRS, standing, TERRACE_Z } from "./terrain";

export type BotStyle = "rusher" | "keepaway" | "patient" | "dummy";
export const BOT_STYLES: { id: BotStyle; name: string; about: string }[] = [
  { id: "patient", name: "Patient", about: "Waits, dodges and punishes" },
  { id: "rusher", name: "Rusher", about: "Always in your face" },
  { id: "keepaway", name: "Keep-away", about: "Hits, then runs" },
];

export const TRAINING = {
  id: "dummy" as const, name: "Training", about: "Lets you practise combos and heals after. Walks up for a slow punch every few seconds so you can parry",
};

const STYLE = {
  rusher: { attack: 0.8, heavy: 0.25, dodge: 0.35, spacing: 1.4, retreat: 0.08, launch: 0.4, chase: 0.6, parry: 0.1 },
  keepaway: { attack: 0.55, heavy: 0.45, dodge: 0.55, spacing: 3.6, retreat: 0.55, launch: 0.2, chase: 0.3, parry: 0.15 },
  dummy: { attack: 0, heavy: 0, dodge: 0, spacing: 0, retreat: 0, launch: 0, chase: 0, parry: 0 },
  patient: { attack: 0.5, heavy: 0.35, dodge: 0.7, spacing: 2.8, retreat: 0.22, launch: 0.3, chase: 0.45, parry: 0.3 },
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Bot {
  style: BotStyle;
  rand: () => number;
  plan: "close" | "circle" | "back";
  planT: number;
  turn: 1 | -1;
  seenSwing: number;
  dodgeAt: number;
  parryAt: number;
  /** last swing it decided whether to follow up */
  followed: number;
  pressT: number;
  /** the cast it last decided what to do about */
  seenCast: object | null;
  leaveT: number;
  /** when to press again for a black blow, on the clock of its own swing */
  tapT: number;
}

export function createBot(style: BotStyle, seed: number): Bot {
  return { style, rand: rng(seed), plan: "circle", planT: 0, turn: 1, seenSwing: -1, dodgeAt: -1, parryAt: -1, followed: -1, pressT: 0, seenCast: null, leaveT: 0, tapT: -1 };
}

function pickAttack(bot: Bot, s: State, side: Side): Move | null {
  const me = s.fighters[side];
  const foe = s.fighters[side === 0 ? 1 : 0];
  let move: Move = bot.rand() < STYLE[bot.style].heavy ? "heavy" : "light";
  const swap = (m: Move): Move => (m === "light" ? "heavy" : "light");
  // Respects a ban most of the time, and usually notices it is becoming predictable.
  if (bannedMove(s, side) === move && bot.rand() < 0.85) move = swap(move);
  else if (foe.technique?.trigger === "repeat" && me.repeats >= 2 && me.lastMove === move && bot.rand() < 0.6) move = canDodge(s, side) && bot.rand() < 0.6 ? "dodge" : swap(move);
  return sealedMove(s, side) === move ? "light" : move;
}

/** Whether now is a good moment to press the technique key. */
function worthIt(bot: Bot, s: State, side: Side, dist: number): boolean {
  const me = s.fighters[side];
  const t = me.technique!;
  if (has(t, "echo") && !me.history.some((f) => f.move === "light" || f.move === "heavy")) return false;
  if (has(t, "echo")) return dist < 5;
  // Healing at full health is wasted, unless there is more to it.
  if (has(t, "heal") && t.effects.length === 1 && !t.then && me.hp > 80) return false;
  const near = isAimed(t) ? { burst: BLAST_SIZE.burst - 0.6, line: 7, spot: 9, all: 14, drawn: pathOf(t).from === "me" ? 8 : 12 }[t.reach ?? "burst"] : 6;
  return dist < near && (t.trigger !== "charge" || dist > 3.5 || isAimed(t)) && bot.rand() < 0.5;
}

/** Sees a technique coming and gets out of its way: a dodge as it lands, or a walk out of the area. */
function evade(bot: Bot, s: State, side: Side, out: Input): boolean {
  const c = castOf(s, side === 0 ? 1 : 0);
  if (!c || !isAimed(c.technique)) return false;
  const me = s.fighters[side];
  if (bot.seenCast !== c) {
    if (c.t < 12) return false; // takes a moment to notice
    bot.seenCast = c;
    bot.leaveT = bot.rand() < STYLE[bot.style].dodge ? c.delay - 4 - Math.floor(bot.rand() * 11) : -1;
  }
  if (bot.leaveT < 0) return false;
  if (c.technique.reach === "drawn") {
    // Follows the head with its eyes, and goes aside once it is about to arrive.
    const step = 1 / flightTicks(c.technique);
    const u = flown(c);
    for (let k = 1; k <= 14; k++) {
      const p = headOf(c, u + k * step);
      if (u + k * step < 0 || u + k * step > 1 || Math.hypot(p.x - me.x, p.z - me.z) > 1.3) continue;
      const q = headOf(c, u + (k - 1) * step);
      const [ax, az] = [p.x - q.x, p.z - q.z];
      const n = Math.hypot(ax, az) || 1;
      out.mx = (az / n) * bot.turn;
      out.mz = (-ax / n) * bot.turn;
      if (k <= 7 && canDodge(s, side)) {
        out.dodge = true;
        bot.leaveT = -1;
      }
      return true;
    }
    return false;
  }
  const reach = c.technique.reach ?? "burst";
  const at = reach === "burst" ? s.fighters[c.owner] : c;
  const dx = me.x - at.x;
  const dz = me.z - at.z;
  const d = Math.hypot(dx, dz) || 1;
  if (reach === "line") {
    out.mx = Math.cos(c.facing) * bot.turn;
    out.mz = -Math.sin(c.facing) * bot.turn;
  } else if (reach !== "all") {
    if (d > BLAST_SIZE[reach] + 0.5) return false;
    out.mx = dx / d;
    out.mz = dz / d;
  }
  if (c.t >= bot.leaveT && canDodge(s, side)) {
    out.dodge = true;
    bot.leaveT = -1;
  }
  return reach !== "all" || out.dodge;
}

/** Where to walk to reach the opponent: straight there, or by the stairs when they are above or it wants the high ground. */
export function route(s: State, side: Side, climb: boolean): { x: number; z: number } {
  const me = s.fighters[side];
  const foe = s.fighters[side === 0 ? 1 : 0];
  const above = foe.stoodAt > me.stoodAt + 0.3; // not fooled by someone in mid-air
  if (!above && !climb) return foe;
  const open = STAIRS.filter((x) => Math.hypot(x, STAIR_FOOT_Z) < s.radius);
  // Chasing takes the shortest way; fleeing takes the stairs furthest from the opponent.
  const cost = (x: number) => Math.abs(x - me.x) + Math.abs(x - foe.x) * (above ? 1 : -0.6);
  const x = open.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  const lined = Math.abs(me.x - x) < 0.7;
  return lined ? { x, z: TERRACE_Z - 0.8 } : { x, z: STAIR_FOOT_Z + 0.5 };
}

/** Bends a walking direction around any prop in the way. */
export function around(s: State, side: Side, out: Input) {
  const me = s.fighters[side];
  const len = Math.hypot(out.mx, out.mz);
  if (len < 0.1) return;
  const ux = out.mx / len;
  const uz = out.mz / len;
  for (const p of s.props) {
    if (!standing(p) || Math.abs(p.y - me.y) > 1) continue;
    const px = p.x - me.x;
    const pz = p.z - me.z;
    const ahead = px * ux + pz * uz;
    const off = px * -uz + pz * ux;
    if (ahead < 0 || ahead > p.r + 1.4 || Math.abs(off) > p.r + 0.5) continue;
    const away = off > 0 ? -1 : 1;
    out.mx += -uz * away * 1.2;
    out.mz += ux * away * 1.2;
  }
}

/** The training partner: waits, then walks up and throws one slow punch every five seconds. */
function train(s: State, side: Side, out: Input): Input {
  const me = s.fighters[side];
  const foe = s.fighters[side === 0 ? 1 : 0];
  const beat = s.tick % 300;
  const dist = Math.hypot(foe.x - me.x, foe.z - me.z);
  if (beat > 180 && dist > 1.8) {
    out.mx = (foe.x - me.x) / dist;
    out.mz = (foe.z - me.z) / dist;
    around(s, side, out);
  }
  out.heavy = beat === 0 && me.stun === 0 && dist < 3;
  return out;
}

export function think(bot: Bot, s: State, side: Side): Input {
  const out: Input = { ...NO_INPUT };
  if (s.phase !== "fight") return out;
  if (bot.style === "dummy") return train(s, side, out);
  const st = STYLE[bot.style];
  const me = s.fighters[side];
  const foe = s.fighters[side === 0 ? 1 : 0];
  const dx = foe.x - me.x;
  const dz = foe.z - me.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const level = Math.abs(foe.y - me.y) < 1;
  // Backing off means running for the terrace, unless the arena has closed in.
  const flee = bot.plan === "back" && bot.style !== "rusher" && me.y < 1 && foe.y < 1 && s.radius > 9;
  const goal = route(s, side, flee);
  const gl = Math.hypot(goal.x - me.x, goal.z - me.z) || 0.001;
  const nx = (goal.x - me.x) / gl;
  const nz = (goal.z - me.z) / gl;

  // Bots cannot misread a health bar, so a scrambled HUD slows their reading of the fight instead.
  const confused = isScrambled(s, side);
  const foeExposed = !!effectOf(s, side === 0 ? 1 : 0)?.technique.vows.includes("rooted");
  const mine = !!effectOf(s, side);

  const swing = attackOf(me.move, me.combo);
  if (swing && me.t === swing.windup + swing.active && me.hitThisSwing && canJuggle(s, side) && bot.rand() < 0.85) {
    if (foe.airHits > 0 && bot.rand() < 0.3) out.heavy = true;
    else out.light = true;
    return out;
  }
  if (canChase(s, side) && bot.followed !== me.swing) {
    bot.followed = me.swing;
    if (bot.rand() < st.chase) {
      out.dodge = true;
      return out;
    }
  }
  if (foe.chased && foe.stun > 0 && !me.move && dist < 2.2) {
    out.light = true;
    return out;
  }

  if (me.move === "heavy" && me.t === bot.tapT) out.heavy = true;
  const open = s.domain;
  // The best answer to a domain, open or about to be, is one's own.
  if ((s.opening ? s.opening.owner !== side && s.opening.t > 10 : open) && canOpen(s, side) && !me.move && me.stun === 0 && foe.move === null && bot.rand() < 0.05) {
    out.domain = true;
    return out;
  }
  if (open && !s.clash && open.owner !== side && !me.move && me.stun === 0 && dist > 2.4 && me.energy > 20 && bot.planT % 60 > 12) {
    // Out of reach of the caster, so it holds a shell instead of running into the cuts.
    if (st.dodge > 0.5 || me.hp < 30) {
      out.focus = true;
      bot.planT--;
      if (bot.planT > 0) return out;
    }
  }
  // Goes on with a chain of its own when they are close enough, and stays out of a trap it has noticed.
  if (chainOf(s, side)?.when === "again" && !me.move && me.stun === 0 && dist < 6 && bot.rand() < 0.06) {
    out.tech = true;
    return out;
  }
  if (chainOf(s, side === 0 ? 1 : 0)?.when === "near" && !me.move && me.stun === 0 && dist < 4.5 && st.dodge > 0.5 && bot.style !== "rusher") {
    out.mx = -dx / dist;
    out.mz = -dz / dist;
    return out;
  }
  if (canOpen(s, side) && !me.move && me.stun === 0 && dist > 2.2 && foe.move === null && bot.rand() < 0.03) {
    out.domain = true;
    return out;
  }
  if (!open && dist > 5 && !me.move && me.stun === 0 && bot.plan !== "close" && gradeOf(me) < 2 && !foe.move) {
    out.focus = true;
    if (--bot.planT > 0) return out;
  }

  if (--bot.planT <= 0) {
    bot.planT = 15 + Math.floor(bot.rand() * 25);
    bot.turn = bot.rand() < 0.5 ? 1 : -1;
    const r = bot.rand();
    const losing = !confused && me.hp < foe.hp - 15;
    const attack = Math.min(0.95, st.attack + (foeExposed || mine ? 0.25 : 0) + (losing ? 0.1 : 0) - (confused ? 0.1 : 0));
    bot.plan = r < attack ? "close" : r < attack + st.retreat ? "back" : "circle";
    if ((me.technique?.trigger === "press" || me.technique?.trigger === "charge") && techReady(s, side) && !(me.technique.domain && gradeOf(me) === 3 && !me.opened) && worthIt(bot, s, side, dist)) out.tech = true;
  }

  if (!me.move && me.stun === 0 && evade(bot, s, side, out)) return out;

  // Sees an attack start, then needs time to respond.
  if ((foe.move === "heavy" || foe.move === "light") && foe.swing !== bot.seenSwing && dist < 4 && level) {
    bot.seenSwing = foe.swing;
    const chance = (foe.move === "heavy" ? st.dodge : st.dodge * 0.3) * (confused ? 0.65 : 1);
    // A parry is a guess at the timing, so it is sometimes early or late.
    if (bot.rand() < st.parry * (foe.move === "heavy" ? 1 : 0.25)) bot.parryAt = s.tick + (foe.move === "heavy" ? 10 + Math.floor(bot.rand() * 18) : 2);
    else if (bot.rand() < chance) bot.dodgeAt = s.tick + (foe.move === "heavy" ? 15 + Math.floor(bot.rand() * 10) : 7);
  }
  if (foe.move === "maul" && foe.swing !== bot.seenSwing) {
    bot.seenSwing = foe.swing;
    const m = MAULS[foe.combo];
    // Judged by eye like any other blow: how long until it arrives, give or take.
    const eta = m.windup + (m.rush ? Math.max(0, dist - m.range) / m.rush * TPS : 0) + (m.shots ? dist / m.shots.speed * TPS : 0) + (m.burst ? m.burst.wait : 0);
    if (dist < m.far + 1.5) {
      if (!m.burst && bot.rand() < st.parry) bot.parryAt = s.tick + Math.max(1, Math.round(eta - 9 + bot.rand() * 10));
      else if (bot.rand() < st.dodge) bot.dodgeAt = s.tick + Math.max(1, Math.round(eta - 11 + bot.rand() * 10));
    }
  }
  if (foe.move === "chase" && foe.swing !== bot.seenSwing) {
    bot.seenSwing = foe.swing;
    if (bot.rand() < st.parry * 1.2) bot.parryAt = s.tick + Math.max(0, Math.round(dist * 3) - 6 + Math.floor(bot.rand() * 8));
  }
  if (bot.parryAt >= 0 && s.tick >= bot.parryAt) {
    bot.parryAt = -1;
    if (canParry(s, side)) {
      out.parry = true;
      return out;
    }
  }
  if (bot.dodgeAt >= 0 && s.tick >= bot.dodgeAt) {
    bot.dodgeAt = -1;
    const avoid = bannedMove(s, side) === "dodge" && bot.rand() < 0.8;
    if (canDodge(s, side) && !avoid) {
      out.dodge = true;
      out.mx = -nz * bot.turn - nx * 0.4;
      out.mz = nx * bot.turn - nz * 0.4;
      return out;
    }
  }

  if (bot.pressT > 0) bot.pressT--;
  const atk = attackOf(me.move, me.combo);
  if (me.move === "light" && atk && me.t === atk.windup + atk.active && me.combo < 2) {
    if (me.hitThisSwing && !foe.risen && bot.rand() < st.launch) out.heavy = true;
    else if (bot.rand() < (me.hitThisSwing ? 0.88 : 0.25)) out.light = true;
  } else if (!me.move && me.stun === 0 && bot.plan === "close" && level && dist < 2.1 && bot.pressT === 0) {
    const move = pickAttack(bot, s, side);
    if (move === "dodge") {
      out.dodge = true;
      out.mx = -nz * bot.turn;
      out.mz = nx * bot.turn;
      return out;
    }
    if (move === "heavy") {
      out.heavy = true;
      bot.tapT = bot.rand() < 0.12 ? 23 : -1;
    } else out.light = true;
    bot.pressT = 14 + Math.floor(bot.rand() * 22);
  }

  // Step out of the path of a ghost.
  const ghost = s.ghosts.find((g) => g.owner !== side);
  const at = ghost?.frames[ghost.i];
  if (at && Math.hypot(at.x - me.x, at.z - me.z) < 2.4 && bot.rand() < 0.7) {
    const gx = me.x - at.x;
    const gz = me.z - at.z;
    const g = Math.hypot(gx, gz) || 1;
    out.mx = gx / g;
    out.mz = gz / g;
    return out;
  }

  const gap = bot.plan === "close" ? 1.3 : st.spacing;
  const climbing = goal !== foe && (flee || bot.plan !== "back");
  const want = climbing ? 1 : bot.plan === "back" ? -1 : dist > gap + 0.3 ? 1 : dist < gap - 0.4 ? -0.6 : 0;
  const side2 = climbing ? 0 : bot.plan === "close" ? 0.15 : 0.75;
  out.mx = nx * want - nz * bot.turn * side2;
  out.mz = nz * want + nx * bot.turn * side2;
  out.run = bot.plan === "back" ? dist < 5 : want === 1 && dist > 5;
  // Turn around at the wall instead of running into it.
  if (Math.hypot(me.x, me.z) > s.radius - 1.2 && bot.plan === "back") bot.plan = "circle";
  around(s, side, out);
  return out;
}

export const secondsLeft = (s: State) => Math.max(0, Math.ceil(s.clock / TPS));
