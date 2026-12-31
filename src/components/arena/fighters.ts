// What sets each fighter apart on screen. The fight rules are the same for everyone.

export interface Gait {
  /** metres covered by one cycle of the clip, and its length in ticks */
  far: number;
  ticks: number;
  /** share of the cycle each foot is on the ground, starting with the left at 0 and the right at a half */
  duty: number;
  /** the speed at which the steps are exactly as long as in the clip */
  speed: number;
}
export type GaitName = "Walk" | "Run" | "RunIn" | "Sprint" | "StepF" | "StepS";

/** Stance, heavy attack and cast. */
export interface Style {
  idle: string;
  heavy: string;
  cast: string;
}

export interface FighterDef {
  name: string;
  about: string;
  url: string;
  /** Must match the clips in art/animate_<fighter>.py. */
  gaits: Record<GaitName, Gait>;
  /** how the owner of a technique carries themselves; "" is for everyone else */
  styles: Record<string, Style>;
  /** a roll over the shoulder, a turn on one foot that keeps the opponent in view, or straight through behind the shoulder */
  dodge: "roll" | "spin" | "ram";
  /** carries a staff in the right hand: metres from the hand to its butt, and to where its head starts and ends */
  staff: { butt: number; neck: number; tip: number } | null;
  /** the staff ends in a brush that paints */
  paints: boolean;
  /** colours of the eyes, which burn when energy rises */
  iris: string[];
  /** other clothes for the same body */
  outfits?: { id: string; name: string; url: string; ember: Record<string, [string, string]> }[];
  /** steps raise dust */
  heavy: boolean;
  /** what the bot wears: lit colour -> [lit, shadow] */
  ember: Record<string, [string, string]>;
}

const STEPS = {
  StepF: { far: 1.117, ticks: 24, duty: 0.55, speed: 2.4 },
  StepS: { far: 0.957, ticks: 24, duty: 0.55, speed: 2.2 },
};

const QUILL_ROBE_EMBER: Record<string, [string, string]> = {
  "#efe7d8": ["#46548a", "#28305a"], // coat
  "#b3a5b0": ["#28305a", "#28305a"], // folds
  "#a3949f": ["#28305a", "#28305a"],
  "#d2412f": ["#f0913f", "#a64a24"], // lining
  "#e6dfe0": ["#33304a", "#1b1a2e"], // hair
  "#ffffff": ["#7d86b8", "#7d86b8"], // hair shine
  "#d9a648": ["#a9b8d8", "#56628c"], // metal
  "#d8cdbf": ["#8791b4", "#525c86"], // wraps
  "#cf3f2c": ["#e08a2c", "#e08a2c"], // eyes
  "#8b2030": ["#8a4415", "#8a4415"],
  "#5a1626": ["#4a2010", "#4a2010"],
};
const QUILL_STREET_EMBER: Record<string, [string, string]> = {
  "#26242f": ["#3d2a2c", "#1d1216"], // coat
  "#7c1626": ["#c98a35", "#7a4a1c"], // lining
  "#e6dfe0": ["#33304a", "#1b1a2e"], // hair
  "#ffffff": ["#7d86b8", "#7d86b8"], // hair shine
  "#cf3f2c": ["#e08a2c", "#e08a2c"], // eyes
  "#8b2030": ["#8a4415", "#8a4415"],
  "#5a1626": ["#4a2010", "#4a2010"],
};

export const FIGHTERS = {
  rewind: {
    name: "Rewind",
    about: "Brawler with a clockwork gauntlet. Runs hard, rolls through danger.",
    url: "/models/rewind.glb",
    gaits: {
      Walk: { far: 1.433, ticks: 36, duty: 0.6, speed: 1.9 },
      Run: { far: 3.333, ticks: 36, duty: 0.3, speed: 6 },
      RunIn: { far: 3.333, ticks: 36, duty: 0.3, speed: 6 },
      Sprint: { far: 4.308, ticks: 36, duty: 0.26, speed: 8.6 },
      ...STEPS,
    },
    styles: {
      "": { idle: "Idle", heavy: "HeavyEcho", cast: "CastEcho" },
      "closing-world": { idle: "IdleWorld", heavy: "HeavyWorld", cast: "CastWorld" },
      "guilty-step": { idle: "IdleGuilt", heavy: "HeavyGuilt", cast: "CastGuilt" },
      "broken-hud": { idle: "IdleHud", heavy: "HeavyHud", cast: "CastHud" },
    },
    dodge: "roll",
    iris: ["#18a99b", "#8ff5e2"],
    staff: null,
    paints: false,
    heavy: false,
    ember: {
      "#12696b": ["#a63a2b", "#6e2730"], // coat
      "#0a3a48": ["#5f2029", "#5f2029"], // folds
      "#22b3a2": ["#f0913f", "#a64a24"], // lining
      "#d49a3c": ["#93a4c8", "#4a5680"], // trim
      "#1fa396": ["#ffab47", "#b8622a"], // hair tips
      "#46203f": ["#2b3150", "#161a30"], // hair
      "#7a4069": ["#59648f", "#59648f"], // hair shine
      "#8ff5e2": ["#ffc078", "#ffc078"], // clock
      "#18a99b": ["#e08a2c", "#e08a2c"], // eyes
      "#0c6672": ["#8a4415", "#8a4415"],
      "#0b3f4c": ["#4a2010", "#4a2010"],
      "#d8fff6": ["#ffe9c8", "#ffe9c8"],
      "#35182f": ["#161a30", "#161a30"], // brows
    },
  },
  quill: {
    name: "Quill",
    about: "Calligrapher with ink-black hands. Glides on level steps, turns on one foot and paints where they go.",
    url: "/models/quill-street.glb",
    gaits: {
      Walk: { far: 1.483, ticks: 36, duty: 0.58, speed: 1.9 },
      Run: { far: 4.909, ticks: 48, duty: 0.22, speed: 6 },
      RunIn: { far: 4.909, ticks: 48, duty: 0.22, speed: 6 },
      Sprint: { far: 6.111, ticks: 48, duty: 0.18, speed: 8.6 },
      ...STEPS,
    },
    styles: { "": { idle: "Idle", heavy: "Heavy", cast: "Cast" } },
    dodge: "spin",
    iris: ["#cf3f2c", "#ffab62"],
    staff: { butt: 1.02, neck: 0.84, tip: 1.2 },
    paints: true,
    heavy: false,
    outfits: [
      { id: "street", name: "Black coat", url: "/models/quill-street.glb", ember: QUILL_STREET_EMBER },
      { id: "robe", name: "Ink robe", url: "/models/quill.glb", ember: QUILL_ROBE_EMBER },
    ],
    ember: QUILL_STREET_EMBER,
  },
  toll: {
    name: "Toll",
    about: "Bell-ringer with a temple bell on a pole. Heavy steps, and goes straight through instead of round.",
    url: "/models/toll.glb",
    gaits: {
      Walk: { far: 1.577, ticks: 36, duty: 0.63, speed: 1.9 },
      Run: { far: 3.36, ticks: 36, duty: 0.36, speed: 6 },
      RunIn: { far: 3.36, ticks: 36, duty: 0.36, speed: 6 },
      Sprint: { far: 4.629, ticks: 36, duty: 0.28, speed: 8.6 },
      StepF: { far: 1.206, ticks: 24, duty: 0.55, speed: 2.4 },
      StepS: { far: 1.034, ticks: 24, duty: 0.55, speed: 2.2 },
    },
    styles: { "": { idle: "Idle", heavy: "Heavy", cast: "Cast" } },
    dodge: "ram",
    iris: ["#e6a92f", "#ffe58a"],
    staff: { butt: 0.43, neck: 0.9, tip: 1.15 },
    paints: false,
    heavy: true,
    ember: {
      "#3a4288": ["#8c4030", "#571f2a"], // robe
      "#1c1f45": ["#571f2a", "#571f2a"], // folds
      "#12122a": ["#24141c", "#24141c"],
      "#2a2d55": ["#4a2c34", "#2a1820"], // trousers
      "#c4b4ea": ["#e2c285", "#a87f52"], // trim
      "#8a77b8": ["#a87f52", "#74543f"], // lining
      "#8d79c4": ["#b5562e", "#74311f"], // hair tips
      "#f1e9ff": ["#fff0cc", "#fff0cc"], // hair shine
      "#c23a4c": ["#3f4a6e", "#242a46"], // ropes
      "#c98f3a": ["#62a08c", "#2f5d5c"], // bell, gone green
      "#d49a3c": ["#7bb8a0", "#38696a"],
      "#8a5a2c": ["#4c7f73", "#2a4f50"],
    },
  },
} satisfies Record<string, FighterDef>;

/** The fighter in one of their outfits. */
export const dressed = (id: FighterId, outfit?: string): FighterDef => {
  const def: FighterDef = FIGHTERS[id];
  const o = def.outfits?.find((x) => x.id === outfit);
  return o ? { ...def, url: o.url, ember: o.ember } : def;
};
export type FighterId = keyof typeof FIGHTERS;
export const FIGHTER_IDS = Object.keys(FIGHTERS) as FighterId[];
