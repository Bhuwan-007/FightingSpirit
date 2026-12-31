// Curses: what they are, what they do, and how they think. Each is born from a feeling people leave behind.
// They fight under the same rules as everyone else, with bodies, blows and habits of their own.
import type { Technique } from "./techniques";

export type CurseGrade = 4 | 3 | 2 | 1 | 0;
export const CURSE_GRADES: { grade: CurseGrade; name: string; about: string }[] = [
  { grade: 4, name: "Grade 4", about: "Small and weak. Where everyone starts" },
  { grade: 3, name: "Grade 3", about: "Quick, with one nasty habit" },
  { grade: 2, name: "Grade 2", about: "Big enough to shrug off light hits" },
  { grade: 1, name: "Grade 1", about: "Strong, fast, and hard to stagger" },
  { grade: 0, name: "Special grade", about: "Opens a domain of its own. Come prepared" },
];
export type CurseId = "fret" | "mutter" | "latchkey" | "skitter" | "overtime" | "drizzle" | "lasttrain" | "grievance" | "stillwater" | "glutton";

/** A blow, in the same terms as a fighter's own (see Attack in sim.ts), plus what only curses do. */
export interface Maul {
  name: string;
  windup: number;
  active: number;
  recover: number;
  damage: number;
  range: number;
  arc: number;
  push: number;
  stun: number;
  freeze: number;
  grace: number;
  /** metres per second of its own rush, while the blow is live */
  rush?: number;
  /** thrown instead of struck: how many, how fast, and how far apart in radians */
  shots?: { n: number; speed: number; spread: number };
  /** comes up out of the ground where the opponent stood; several follow one another */
  burst?: { n: number; r: number; wait: number; every: number };
  /** the distances it is used at */
  near: number;
  far: number;
  /** how the body moves */
  look: "bite" | "swipe" | "slam" | "charge" | "spit" | "call";
}
const maul = (m: Partial<Maul> & Pick<Maul, "name" | "look" | "windup" | "damage" | "near" | "far">): Maul => ({
  active: 5, recover: 24, range: 2.1, arc: 1, push: 4, stun: 20, freeze: 4, grace: 12, ...m,
});
const BIG = { push: 11, stun: 28, freeze: 8, grace: 44 };

/** Every blow of every curse. A fighter's `combo` holds the place in this list while one is being thrown. */
export const MAULS: Maul[] = [
  /* 0 fret */ maul({ name: "Bite", look: "bite", windup: 26, damage: 5, rush: 7, active: 9, range: 1.5, near: 0, far: 2.8, recover: 34 }),
  /* 1 mutter */ maul({ name: "Spit", look: "spit", windup: 34, damage: 5, shots: { n: 1, speed: 8, spread: 0 }, near: 2, far: 12, recover: 36 }),
  /* 2 */ maul({ name: "Snap", look: "bite", windup: 24, damage: 4, near: 0, far: 1.9, range: 1.7, recover: 32 }),
  /* 3 latchkey */ maul({ name: "Rake", look: "swipe", windup: 20, damage: 8, near: 0, far: 2.6, range: 2.7, arc: 1.2 }),
  /* 4 */ maul({ name: "Reach", look: "swipe", windup: 30, damage: 11, near: 2, far: 4.6, range: 2.9, arc: 0.7, rush: 9, active: 9, ...BIG, recover: 32 }),
  /* 5 skitter */ maul({ name: "Nip", look: "bite", windup: 15, damage: 6, near: 0, far: 1.9, range: 1.8, recover: 20 }),
  /* 6 */ maul({ name: "Pounce", look: "charge", windup: 26, damage: 11, near: 3, far: 7, range: 1.6, arc: 1.2, rush: 15, active: 20, ...BIG, recover: 34 }),
  /* 7 overtime */ maul({ name: "Backhand", look: "swipe", windup: 24, damage: 11, near: 0, far: 2.6, range: 2.8, arc: 1.3 }),
  /* 8 */ maul({ name: "Desk slam", look: "slam", windup: 40, damage: 17, near: 0, far: 3, range: 3.3, arc: Math.PI, ...BIG, recover: 40 }),
  /* 9 */ maul({ name: "Barge", look: "charge", windup: 34, damage: 13, near: 4, far: 10, range: 1.9, arc: 1.2, rush: 11, active: 34, ...BIG, recover: 40 }),
  /* 10 drizzle */ maul({ name: "Rain", look: "spit", windup: 30, damage: 7, shots: { n: 3, speed: 9, spread: 0.28 }, near: 2.5, far: 12, recover: 34 }),
  /* 11 */ maul({ name: "Puddle", look: "call", windup: 28, damage: 12, burst: { n: 1, r: 1.5, wait: 34, every: 0 }, near: 0, far: 12, ...BIG, recover: 34 }),
  /* 12 lasttrain */ maul({ name: "Doors closing", look: "bite", windup: 18, damage: 9, near: 0, far: 2.8, range: 2.7, rush: 6, active: 6, recover: 24 }),
  /* 13 */ maul({ name: "Express", look: "charge", windup: 34, damage: 14, near: 3.5, far: 14, range: 2, arc: 1.3, rush: 17, active: 40, ...BIG, recover: 36 }),
  /* 14 */ maul({ name: "Tail", look: "slam", windup: 26, damage: 10, near: 0, far: 3.2, range: 3.6, arc: Math.PI, ...BIG, recover: 34 }),
  /* 15 grievance */ maul({ name: "First point", look: "swipe", windup: 15, damage: 7, near: 0, far: 2.8, range: 2.8, recover: 14, arc: 1.2, grace: 0 }),
  /* 16 */ maul({ name: "Second point", look: "swipe", windup: 14, damage: 9, near: 0, far: 3.2, range: 2.9, arc: 1.2, rush: 4, recover: 22, ...BIG }),
  /* 17 */ maul({ name: "Verdict", look: "slam", windup: 34, damage: 15, near: 1, far: 5.5, range: 3.1, arc: 1.4, rush: 10, active: 12, ...BIG, recover: 38 }),
  /* 18 stillwater */ maul({ name: "Trailing hand", look: "swipe", windup: 15, damage: 7, near: 0, far: 3.2, range: 3.1, arc: 1.3, recover: 20, rush: 5 }),
  /* 19 */ maul({ name: "Undertow", look: "call", windup: 24, damage: 9, burst: { n: 3, r: 1.5, wait: 32, every: 18 }, near: 2.5, far: 14, ...BIG, recover: 24 }),
  /* 20 */ maul({ name: "Drops", look: "spit", windup: 20, damage: 5, shots: { n: 5, speed: 11, spread: 0.24 }, near: 4, far: 14, recover: 24 }),
  /* 21 glutton */ maul({ name: "Grab", look: "swipe", windup: 20, damage: 8, near: 0, far: 3.2, range: 3.2, arc: 1.3, recover: 22 }),
  /* 22 */ maul({ name: "Belly flop", look: "slam", windup: 36, damage: 14, near: 0, far: 4.6, range: 4, arc: Math.PI, rush: 5, active: 6, ...BIG, recover: 40 }),
  /* 23 */ maul({ name: "Swallow", look: "charge", windup: 30, damage: 11, near: 4, far: 14, range: 2.3, arc: 1.3, rush: 14, active: 36, ...BIG, recover: 34 }),
];

export interface CurseDef {
  id: CurseId;
  name: string;
  grade: CurseGrade;
  /** the feeling it grew out of */
  born: string;
  /** how to beat it */
  tip: string;
  hp: number;
  /** share of a fighter's running speed */
  speed: number;
  /** radius of the body, and height of the head, in metres */
  r: number;
  tall: number;
  /** share of a blow's push that moves it; below a half it cannot be thrown or launched */
  give: number;
  /** strength of blow it shrugs off before it staggers: a light one counts 1, a heavy one 3 */
  poise: number;
  mauls: number[];
  /** metres it likes to keep, and how eager it is, 0 to 1 */
  spacing: number;
  eager: number;
  /** chance of hopping away from a blow it sees coming */
  slip: number;
  /** below half health it speeds up */
  rage?: number;
  technique?: Technique;
}

const domain = (id: string, name: string, title: string, rule: string, seconds: number, every: number, damage: number): Technique => ({
  // Only its domain is ever used: nothing in the list has any effect by itself.
  id, name, type: "Curse", trigger: "press", effects: [{ kind: "damage", power: 5 }], reach: "burst", duration: 5, vows: [], counter: "hit2",
  rule, beat: "", domain: { name: title, rule, seconds, every, damage },
});

export const CURSES: Record<CurseId, CurseDef> = {
  fret: { id: "fret", name: "Fret", grade: 4, born: "Worry the night before an exam", tip: "It backs up before it bites. Step aside, then hit it.", hp: 36, speed: 0.55, r: 0.45, tall: 0.95, give: 1.1, poise: 0, mauls: [0], spacing: 2.2, eager: 0.6, slip: 0 },
  mutter: { id: "mutter", name: "Mutter", grade: 4, born: "Gossip that stops when you walk in", tip: "Its spit flies slowly. Walk around it and get close.", hp: 32, speed: 0.45, r: 0.42, tall: 1.5, give: 1.2, poise: 0, mauls: [1, 2], spacing: 5, eager: 0.6, slip: 0 },
  latchkey: { id: "latchkey", name: "Latchkey", grade: 3, born: "Coming home to an empty house", tip: "Long arms, slow to pull back. Get inside them.", hp: 80, speed: 0.7, r: 0.45, tall: 2.1, give: 1, poise: 0, mauls: [3, 4], spacing: 3, eager: 0.8, slip: 0.1 },
  skitter: { id: "skitter", name: "Skitter", grade: 3, born: "Something moving behind the fridge", tip: "Parry or dodge the pounce. It lies open afterwards.", hp: 72, speed: 1, r: 0.55, tall: 0.8, give: 1.1, poise: 0, mauls: [5, 6], spacing: 4.4, eager: 0.8, slip: 0.2 },
  overtime: { id: "overtime", name: "Overtime", grade: 2, born: "The last lit window in the office", tip: "Light hits do not stop it. Use heavies, and leave when both arms go up.", hp: 125, speed: 0.7, r: 0.75, tall: 2.4, give: 0.4, poise: 3, mauls: [7, 8, 9], spacing: 2.2, eager: 0.8, slip: 0 },
  drizzle: { id: "drizzle", name: "Drizzle", grade: 2, born: "Umbrellas left behind on trains", tip: "Never stand still. The puddle comes up where you were.", hp: 108, speed: 0.6, r: 0.6, tall: 2.3, give: 0.8, poise: 2, mauls: [10, 11], spacing: 6, eager: 0.8, slip: 0.2 },
  lasttrain: { id: "lasttrain", name: "Last Train", grade: 1, born: "A platform at midnight", tip: "Put a wall between you and the charge. It has to stop to turn.", hp: 150, speed: 0.95, r: 0.7, tall: 1.9, give: 0.3, poise: 4, mauls: [12, 13, 14], spacing: 5.5, eager: 0.75, slip: 0 },
  grievance: { id: "grievance", name: "Grievance", grade: 1, born: "Things that should have been said", tip: "It never throws just one. Parry the first, or wait for the slam.", hp: 142, speed: 0.95, r: 0.6, tall: 2.5, give: 0.5, poise: 3, mauls: [15, 16, 17], spacing: 2.4, eager: 0.85, slip: 0.15 },
  stillwater: { id: "stillwater", name: "Stillwater", grade: 0, born: "Everyone the river kept", tip: "Hit it during the hand sign to stop its domain. Inside, hold V, or hit it six times.", hp: 135, speed: 1, r: 0.55, tall: 2.6, give: 0.6, poise: 3, mauls: [18, 19, 20], spacing: 4.2, eager: 0.75, slip: 0.25, rage: 1.15, technique: domain("stillwater", "Stillwater", "Bed of the River", "Everyone who stands here is already under water", 9, 0.9, 5) },
  glutton: { id: "glutton", name: "Glutton", grade: 0, born: "Hunger in a year without harvest", tip: "Slow to turn. Go around it, and save your energy for the domain.", hp: 170, speed: 0.85, r: 0.95, tall: 2.5, give: 0.2, poise: 6, mauls: [21, 22, 23], spacing: 2.6, eager: 0.72, slip: 0, rage: 1.25, technique: domain("glutton", "Glutton", "The Empty Table", "Whatever sits down here is eaten", 8, 0.8, 5) },
};
export const CURSE_IDS = Object.keys(CURSES) as CurseId[];
export const ofGrade = (g: CurseGrade) => CURSE_IDS.filter((id) => CURSES[id].grade === g);
export const gradeName = (g: CurseGrade) => CURSE_GRADES.find((x) => x.grade === g)!.name;
