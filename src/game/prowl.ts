// How a curse thinks: it circles at the distance it likes, picks a blow that suits the gap, and has to breathe afterwards.
// Like the bots, it plays through the same Input as a person.
import { around, rng, route } from "./bot";
import { MAULS } from "./curses";
import { canDodge, canOpen, NO_INPUT, type Input, type Side, type State } from "./sim";

export interface Prowler {
  rand: () => number;
  turn: 1 | -1;
  turnT: number;
  /** ticks until it may strike again */
  breath: number;
  /** what it has made up its mind to do, and how much longer it will try */
  next: number;
  nextT: number;
  last: number;
  seen: number;
  hopAt: number;
}
export const createProwler = (seed: number): Prowler => ({ rand: rng(seed), turn: 1, turnT: 0, breath: 50, next: -1, nextT: 0, last: -1, seen: -1, hopAt: -1 });

export function prowl(p: Prowler, s: State, side: Side): Input {
  const out: Input = { ...NO_INPUT };
  const me = s.fighters[side];
  const foe = s.fighters[side === 0 ? 1 : 0];
  const def = me.curse;
  if (s.phase !== "fight" || !def) return out;
  const dx = foe.x - me.x;
  const dz = foe.z - me.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const angry = def.rage !== undefined && me.hp < me.maxHp / 2;
  const eager = Math.min(1, def.eager + (angry ? 0.1 : 0));
  if (--p.turnT <= 0) {
    p.turnT = 40 + Math.floor(p.rand() * 70);
    p.turn = p.rand() < 0.5 ? 1 : -1;
  }
  if (me.move === "maul") {
    p.breath = Math.round((28 + p.rand() * 60) * (1.5 - eager));
    // The angry ones follow one blow with the next.
    if (def.eager > 0.8 && p.last !== me.swing) {
      p.last = me.swing;
      const i = def.mauls.indexOf(me.combo);
      if (i === 0 && p.rand() < 0.75) p.next = def.mauls[1];
      else p.next = -1;
      p.nextT = 40;
    }
    return out;
  }
  if (me.stun > 0 || me.charging > 0) {
    p.next = -1;
    p.breath = Math.max(p.breath, 8);
    return out;
  }
  if (p.breath > 0) p.breath--;

  if (foe.swing !== p.seen && (foe.move === "heavy" || foe.move === "light") && dist < 3.2) {
    p.seen = foe.swing;
    if (p.rand() < def.slip * (foe.move === "heavy" ? 1 : 0.5)) p.hopAt = s.tick + (foe.move === "heavy" ? 18 : 6);
  }
  if (p.hopAt >= 0 && s.tick >= p.hopAt) {
    p.hopAt = -1;
    if (canDodge(s, side)) return { ...out, dodge: true, mx: -dx / dist - (dz / dist) * p.turn, mz: -dz / dist + (dx / dist) * p.turn };
  }
  // Someone else's domain is an insult, and gets an answer.
  if ((s.opening ? s.opening.owner !== side && s.opening.t > 10 : s.domain) && canOpen(s, side) && !foe.move && p.rand() < 0.05) return { ...out, domain: true };
  if (canOpen(s, side) && me.hp < me.maxHp * 0.7 && dist > 2.6 && !foe.move && p.rand() < 0.04) return { ...out, domain: true };

  const fits = (i: number) => dist >= MAULS[i].near && dist <= MAULS[i].far + def.r * 0.5;
  const level = Math.abs(foe.y - me.y) < 1;
  if (p.next >= 0 && --p.nextT > 0) {
    if (fits(p.next) && level) {
      out.maul = p.next;
      return out;
    }
  } else p.next = -1;
  if (p.breath === 0 && level && p.next < 0) {
    const able = def.mauls.filter(fits);
    if (able.length && p.rand() < 0.2 + eager * 0.3) {
      out.maul = able[Math.floor(p.rand() * able.length)];
      return out;
    }
    // Nothing fits from here: closes in for one that does.
    if (!able.length) {
      p.next = def.mauls[0];
      p.nextT = 90;
    }
  }

  const goal = route(s, side, false);
  const gl = Math.hypot(goal.x - me.x, goal.z - me.z) || 0.001;
  const [nx, nz] = [(goal.x - me.x) / gl, (goal.z - me.z) / gl];
  const gap = p.next >= 0 ? MAULS[p.next].far * 0.8 : def.spacing;
  const want = goal !== foe ? 1 : dist > gap + 0.4 ? 1 : dist < gap - 0.7 ? -0.7 : 0;
  const sway = goal !== foe || p.next >= 0 ? 0 : 0.6;
  out.mx = nx * want - nz * p.turn * sway;
  out.mz = nz * want + nx * p.turn * sway;
  around(s, side, out);
  return out;
}
