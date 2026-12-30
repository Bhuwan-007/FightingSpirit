// Bot fights that show whether a new technique is too strong. Runs in a worker in the browser.
import { BOT_STYLES, createBot, think } from "./bot";
import { createMatch, step, TPS } from "./sim";
import { TECHNIQUES, type Technique } from "./techniques";

export const TRIAL_FIGHTS = 240;
/** Above this a technique cannot be ranked. */
export const TOO_STRONG = 0.65;
export const WEAK = 0.35;

/** One best-of-three against the starter techniques in turn. True if the technique won. */
export function trialFight(t: Technique, i: number): boolean {
  const s = createMatch(t, TECHNIQUES[i % TECHNIQUES.length]);
  const seed = i * 7919 + 13;
  const bots = [createBot(BOT_STYLES[i % 3].id, seed), createBot(BOT_STYLES[Math.floor(i / 3) % 3].id, seed ^ 0x5bd1e995)];
  while (s.phase !== "matchEnd" && s.tick < 60 * TPS * 20) step(s, [think(bots[0], s, 0), think(bots[1], s, 1)]);
  return s.fighters[0].wins > s.fighters[1].wins;
}
