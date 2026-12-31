// How far someone has come with their cursed energy, over all their matches. The level sets how high their
// control can climb within one match; what is earned there depends on how they fought.
import type { CurseGrade } from "./curses";

export interface Level {
  name: string;
  from: number;
  /** the most control that can be reached in a match */
  cap: number;
  /** how deep their domain goes: 0 is none */
  depth: number;
  opens: string;
}
const DEEPEST = 10;
export const LEVELS: Level[] = [
  { name: "Raw", from: 0, cap: 24, depth: 0, opens: "Fists, focus and Black Impact. Blows hit up to 10% harder as control rises" },
  { name: "Awake", from: 100, cap: 59, depth: 0, opens: "Your technique" },
  { name: "Refined", from: 250, cap: 99, depth: 0, opens: "A stronger, cheaper technique" },
  { name: "Mastered", from: 600, cap: 100, depth: 1, opens: "Your technique at full strength, and your domain" },
  ...Array.from({ length: DEEPEST - 1 }, (_, i) => ({ name: `Domain ${i + 2}`, from: 900 + i * 300, cap: 100, depth: i + 2, opens: "A longer, deadlier domain" })),
];
export const levelAt = (points: number) => LEVELS.findLastIndex((l) => points >= l.from);
/** Everything open, as in training. */
export const FULL: Level = { ...LEVELS[3], name: "Everything unlocked" };
/** Longer and stronger by a quarter each at the deepest. */
export const deeper = (depth: number) => 1 + (0.25 * (Math.max(1, Math.min(DEEPEST, depth)) - 1)) / (DEEPEST - 1);

/** What someone did well in a match. */
export interface Tally { parry: number; slip: number; flash: number }
export const NO_TALLY: Tally = { parry: 0, slip: 0, flash: 0 };

const MATCH = { finish: 8, win: 6, skill: 10 };
const HUNT: Record<CurseGrade, number> = { 4: 5, 3: 8, 2: 13, 1: 20, 0: 32 };
/** The level each grade of curse is a fair fight for. */
export const FAIR: Record<CurseGrade, number> = { 4: 0, 3: 1, 2: 2, 1: 3, 0: 5 };

export interface Gain { points: number; lines: { text: string; points: number }[]; factor: number; why: string }

/** Points for one match. Nothing is ever taken away. */
export function earn(level: number, won: boolean, t: Tally, curse: CurseGrade | null): Gain {
  const lines: Gain["lines"] = [];
  const add = (text: string, points: number) => { if (points > 0) lines.push({ text, points }); };
  const base = curse === null ? MATCH.finish + (won ? MATCH.win : 0) : won ? HUNT[curse] : Math.ceil(HUNT[curse] / 4);
  if (curse === null) {
    add("Finished the match", MATCH.finish);
    if (won) add("Won it", MATCH.win);
  } else add(won ? "Curse exorcised" : "Faced a curse", base);
  const raw = t.parry + t.slip + t.flash * 2;
  // A weak opponent cannot be milked for skill.
  const skill = Math.min(MATCH.skill, curse === null ? MATCH.skill : Math.ceil(base * 0.75), raw);
  add(`Skill: ${[[t.parry, "parried"], [t.slip, "dodged"], [t.flash, "Black Impact"]].filter(([n]) => n).map(([n, k]) => `${n} ${k}`).join(", ")}`, skill);
  const gap = curse === null ? 0 : FAIR[curse] - level;
  const [factor, why] = curse === null ? (level > 0 ? [0.5, "Bots teach half once your technique is open"] : [1, ""])
    : gap > 0 ? [1.5, "Stronger than you"] : gap < -1 ? [0.5, "Much weaker than you"] : [1, ""];
  return { points: Math.max(1, Math.round((base + skill) * (factor as number))), lines, factor: factor as number, why: why as string };
}
