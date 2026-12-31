// What each curse looks like: its bones, the shapes that melt into its body, and what is set into the skin.
import type { CurseId } from "@/game/curses";
import { ball, both, eye, pair, spike, strand, type Bone, type Lump, type P, type Part } from "./flesh";

export interface Leg { hip: string; knee: string; foot: string; group: 0 | 1; /** which way the knee points */ pole: P }
export interface Creature {
  bones: Bone[];
  lumps: Lump[];
  parts: Part[];
  legs: Leg[];
  /** shoulder, elbow, hand; left ones first */
  arms: { bones: [string, string, string]; side: 1 | -1; pole: P }[];
  /** loose ends that trail behind and sway */
  chains: { bones: string[]; sway: number; drag: number }[];
  /** bones that turn by themselves, looking about */
  eyes: string[];
  /** how far the jaw drops, in radians */
  gape: number;
  /** no feet: it drifts this high, and bobs */
  float?: number;
  energy: string;
  cell: number;
}

const bone = (name: string, parent: string | null, x: number, y: number, z: number): Bone => ({ name, parent, at: [x, y, z] });
const TEETH = { tint: "#e8dcc0", shade: "#a08a72" };
const GUM = { tint: "#5c1524", shade: "#2c0812" };
const HOLE = { tint: "#16060c", shade: "#0a0306" };

/** Teeth along the edge of a mouth: half an oval, `down` for the upper row. */
function row(n: number, at: P, wide: number, deep: number, long: number, bone: string, down: boolean, curve = 0, uneven = 0.4): Part[] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5) / n) * Math.PI;
    const k = 1 - uneven * Math.abs(Math.sin(i * 12.9898 + n * 3.1));
    const p: P = [at[0] + Math.cos(a) * wide, at[1] + curve * (1 - Math.sin(a)), at[2] + Math.sin(a) * deep];
    return { g: spike(p, [0, down ? -1 : 1, 0.12], long * k, long * 0.2 + 0.008), bones: [bone], ...TEETH };
  });
}
/** Fingers fanning out from a hand. */
function fingers(at: P, way: P, n: number, long: number, thick: number, bone: string, tint: string, shade: string, spread = 0.5): Part[] {
  const across: P = Math.abs(way[1]) > 0.8 ? [1, 0, 0] : [way[2], 0, -way[0]];
  return Array.from({ length: n }, (_, i) => {
    const u = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2;
    const k = long * (1 - 0.22 * Math.abs(u - 0.1));
    const go = (d: number, bend: number): P => [at[0] + (way[0] + across[0] * u * spread) * d, at[1] + (way[1] + across[1] * u * spread) * d - bend, at[2] + (way[2] + across[2] * u * spread) * d + (Math.abs(way[1]) > 0.8 ? bend : 0)];
    return { g: strand([at, go(k * 0.45, -k * 0.08), go(k, k * 0.2)], (t) => thick * (1 - 0.75 * t), 1, 6, 5), bones: [bone], tint, shade };
  });
}
const mirror = (parts: Part[]): Part[] => [...parts, ...parts.map((p) => {
  const g = p.g.clone().scale(-1, 1, 1);
  // Turned inside out by the mirror: put the faces back.
  const i = g.index!;
  for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
  return { ...p, g, bones: p.bones.map((b) => (b.endsWith("L") ? b.slice(0, -1) + "R" : b)) };
})];
const pairs = (...b: Bone[]) => b.flatMap(pair);
const twice = (...l: Lump[]) => l.flatMap(both);
const leg = (group: 0 | 1, n = "", pole: P = [0, 0, 1]): Leg[] => [
  { hip: `Leg${n}L`, knee: `Shin${n}L`, foot: `Foot${n}L`, group, pole }, { hip: `Leg${n}R`, knee: `Shin${n}R`, foot: `Foot${n}R`, group: group ? 0 : 1, pole: [-pole[0], pole[1], pole[2]] },
];
const arm = (n = "", pole: P = [1, -0.4, -0.6]): Creature["arms"] => [
  { bones: [`Arm${n}L`, `Fore${n}L`, `Hand${n}L`], side: 1, pole }, { bones: [`Arm${n}R`, `Fore${n}R`, `Hand${n}R`], side: -1, pole: [-pole[0], pole[1], pole[2]] },
];
const chain = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i}`);
/** Bones down a line of points. */
const chainBones = (name: string, parent: string, pts: P[]): Bone[] => pts.map((p, i) => bone(`${name}${i}`, i ? `${name}${i - 1}` : parent, ...p));

const MAKE: Record<CurseId, () => Creature> = {
  fret() {
    const [t, s] = ["#8d7f96", "#4a3f59"];
    const skin = { tint: t, shade: s };
    return {
      bones: [bone("Body", null, 0, 0.48, 0), bone("Head", "Body", 0, 0.66, 0), bone("Jaw", "Head", 0, 0.66, 0.02), bone("EyeA", "Head", 0, 0.93, 0.24), bone("EyeB", "Head", 0.24, 1.06, 0.1),
        ...pairs(bone("ArmL", "Body", 0.17, 0.56, 0.08), bone("ForeL", "ArmL", 0.31, 0.45, 0.18), bone("HandL", "ForeL", 0.12, 0.56, 0.4), bone("LegL", "Body", 0.12, 0.42, -0.04), bone("ShinL", "LegL", 0.21, 0.26, 0.1), bone("FootL", "ShinL", 0.17, 0.05, 0))],
      lumps: [
        { a: [0, 0.48, -0.03], r: 0.2, s: [1, 1, 1.05], bone: "Body", ...skin }, { a: [0, 0.88, 0], r: 0.33, s: [1.05, 0.95, 1], bone: "Head", ...skin },
        { a: [0, 0.98, -0.2], r: 0.17, bone: "Head", tint: "#9d8a9c", shade: s }, { a: [0.2, 1.02, 0.02], r: 0.13, bone: "Head", ...skin },
        { a: [0, 0.62, 0.12], r: 0.26, s: [1, 0.5, 0.95], bone: "Jaw", ...skin, melt: 0.03 }, { a: [0, 0.695, 0.26], r: 0.22, s: [1.05, 0.2, 0.8], bone: "Head", cut: true, ...HOLE, melt: 0.02 },
        ...twice({ a: [0.15, 0.55, 0.06], b: [0.31, 0.45, 0.18], r: 0.055, r2: 0.04, bone: "ArmL", bone2: "ForeL", ...skin }, { a: [0.31, 0.45, 0.18], b: [0.12, 0.56, 0.38], r: 0.04, r2: 0.05, bone: "ForeL", bone2: "HandL", ...skin },
          { a: [0.11, 0.42, -0.04], b: [0.21, 0.26, 0.1], r: 0.08, r2: 0.05, bone: "LegL", bone2: "ShinL", ...skin }, { a: [0.21, 0.26, 0.1], b: [0.17, 0.05, 0], r: 0.045, r2: 0.045, bone: "ShinL", bone2: "FootL", ...skin }, { a: [0.17, 0.045, 0.02], b: [0.19, 0.035, 0.17], r: 0.05, r2: 0.035, bone: "FootL", ...skin }),
      ],
      parts: [...eye([0, 0.93, 0.24], 0.165, [0, 0, 1], "EyeA", "#d9b13b", { slit: 0.8, ring: 0.5 }), ...eye([0.24, 1.06, 0.1], 0.07, [0.6, 0.3, 1], "EyeB", "#d9b13b"),
        ...row(9, [0, 0.735, 0.1], 0.2, 0.2, 0.075, "Head", true), ...row(8, [0, 0.66, 0.1], 0.19, 0.2, 0.07, "Jaw", false),
        ...mirror(fingers([0.11, 0.57, 0.39], [-0.35, 0.35, 0.8], 4, 0.13, 0.018, "HandL", t, s)),
        ...[-0.12, 0, 0.1].map((x, i) => ({ g: strand([[x, 1.16, -0.08], [x * 1.4, 1.3, -0.16], [x * 2.2, 1.3 + i * 0.03, -0.3]], (u) => 0.016 * (1 - u) + 0.003), bones: ["Head"], tint: "#241a2c", shade: "#120c18" }))],
      legs: leg(0), arms: arm(), chains: [], eyes: ["EyeA", "EyeB"], gape: 0.6, energy: "#8a5cff", cell: 0.022,
    };
  },
  mutter() {
    const skin = { tint: "#b09a86", shade: "#5c4344" };
    const shawl = { tint: "#54404f", shade: "#241a2a" };
    // Three heads out of one shawl, always leaning in to one another. None of them has eyes; all of them have ears.
    const heads: [name: string, neck: string, at: P, r: number, turn: number][] = [["Head", "Neck", [0, 1.2, 0.16], 0.19, 0], ["HeadBL", "NeckBL", [0.33, 1.0, 0.1], 0.165, 0.5], ["HeadBR", "NeckBR", [-0.34, 0.92, 0.14], 0.155, -0.55]];
    const rags = Array.from({ length: 11 }, (_, i) => (i / 11) * Math.PI * 2);
    return {
      bones: [bone("Body", null, 0, 0.35, 0), bone("Chest", "Body", 0, 0.65, -0.04), bone("Neck", "Chest", 0, 0.85, 0), bone("Head", "Neck", 0, 1.12, 0.1), bone("Jaw", "Head", 0, 1.13, 0.14), ...pairs(bone("NeckBL", "Chest", 0.16, 0.74, 0)), bone("HeadBL", "NeckBL", 0.3, 0.94, 0.06), bone("HeadBR", "NeckBR", -0.31, 0.86, 0.1),
        ...pairs(bone("ArmL", "Chest", 0.2, 0.7, 0.05), bone("ForeL", "ArmL", 0.38, 0.5, 0.16), bone("HandL", "ForeL", 0.16, 0.62, 0.4)), ...rags.flatMap((a, i) => chainBones(`Rag${i}x`, "Body", [[Math.sin(a) * 0.24, 0.42, Math.cos(a) * 0.22], [Math.sin(a) * 0.36, 0.2, Math.cos(a) * 0.34], [Math.sin(a) * 0.46, 0.03, Math.cos(a) * 0.44]]))],
      lumps: [
        { a: [0, 0.24, 0], r: 0.36, s: [1.05, 0.7, 1], bone: "Body", ...shawl, melt: 0.12 }, { a: [0, 0.35, -0.02], b: [0, 0.7, -0.05], r: 0.28, r2: 0.22, bone: "Body", bone2: "Chest", ...shawl, melt: 0.12 }, { a: [0, 0.76, -0.06], r: 0.2, s: [1.5, 0.75, 0.95], bone: "Chest", ...shawl, melt: 0.1 },
        ...heads.flatMap(([h, n, [x, y, z], r, t]): Lump[] => [
          { a: [x * 0.4, 0.74, 0], b: [x * 0.92, y - r * 0.8, z - 0.06], r: 0.075, r2: 0.06, bone: n, bone2: h, ...skin }, { a: [x, y, z], r, s: [0.9, 1.08, 1], bone: h, ...skin }, { a: [x + Math.sin(t) * r * 0.3, y - r * 0.55, z + Math.cos(t) * r * 0.35], r: r * 0.68, s: [1, 0.7, 1], bone: h === "Head" ? "Jaw" : h, ...skin, melt: 0.03 },
          { a: [x + Math.sin(t) * r * 0.95, y - r * 0.2, z + Math.cos(t) * r * 0.95], r: r * 0.68, s: [0.95, 0.42, 0.8], bone: h, cut: true, ...HOLE, melt: 0.015 },
          ...[-1, 1].map((o): Lump => ({ a: [x + o * r * 0.92, y + r * 0.1, z - 0.02], r: r * 0.42, s: [0.35, 1.15, 0.8], bone: h, ...skin, melt: 0.02 })),
        ]),
        ...twice({ a: [0.2, 0.7, 0.03], b: [0.38, 0.5, 0.16], r: 0.075, r2: 0.045, bone: "ArmL", bone2: "ForeL", ...shawl }, { a: [0.38, 0.5, 0.16], b: [0.16, 0.62, 0.4], r: 0.036, r2: 0.034, bone: "ForeL", bone2: "HandL", ...skin }),
      ],
      parts: [
        ...heads.flatMap(([h, , [x, y, z], r, t]): Part[] => { const at: P = [x + Math.sin(t) * r * 0.35, y + r * 0.08, z + Math.cos(t) * r * 0.35]; return [...row(9, at, r * 0.55, r * 0.5, r * 0.34, h, true, 0, 0.3), ...row(8, [at[0], y - r * 0.5, at[2]], r * 0.52, r * 0.48, r * 0.32, h === "Head" ? "Jaw" : h, false, 0, 0.3),
          ...[-0.5, 0, 0.5].map((o) => ({ g: strand([[x + o * r, y + r * 0.95, z], [x + o * r * 1.6, y + r * 1.5, z - r * 0.4], [x + o * r * 2.4, y + r * 1.1, z - r * 1.1]], (u) => 0.013 * (1 - u) + 0.003), bones: [h], tint: "#2c1e28", shade: "#140c14" }))]; }),
        ...rags.map((a, i) => ({ g: strand([[Math.sin(a) * 0.23, 0.44, Math.cos(a) * 0.21], [Math.sin(a) * 0.37, 0.2, Math.cos(a) * 0.35], [Math.sin(a) * 0.52, 0.015, Math.cos(a) * 0.5]], (t) => 0.13 * (1 - t ** 3) + 0.004, 0.3, 10, 6), bones: chain(`Rag${i}x`, 3), ...(i % 3 ? shawl : { tint: "#74505c", shade: "#321f30" }) })),
        ...mirror(fingers([0.15, 0.63, 0.42], [-0.3, 0.55, 0.6], 4, 0.17, 0.014, "HandL", skin.tint, skin.shade, 0.5))],
      legs: [], arms: arm(), chains: rags.map((_, i) => ({ bones: chain(`Rag${i}x`, 3), sway: 0.05, drag: 0.05 })), eyes: [], gape: 0.55, float: 0, energy: "#c06bff", cell: 0.023,
    };
  },
  latchkey() {
    const skin = { tint: "#9fb0bd", shade: "#4b5a70" };
    const cloth = { tint: "#39465e", shade: "#1b2335" };
    return {
      bones: [bone("Body", null, 0, 0.98, 0), bone("Chest", "Body", 0, 1.36, 0), bone("Neck", "Chest", 0, 1.6, 0.05), bone("Head", "Neck", 0, 1.76, 0.12), bone("Jaw", "Head", 0, 1.72, 0.12), ...chainBones("Key", "Chest", [[0, 1.36, 0.2], [0, 1.18, 0.24], [0, 1.02, 0.25]]),
        ...pairs(bone("ArmL", "Chest", 0.23, 1.5, 0), bone("ForeL", "ArmL", 0.36, 0.98, -0.02), bone("HandL", "ForeL", 0.34, 0.42, 0.14), bone("LegL", "Body", 0.11, 0.94, 0), bone("ShinL", "LegL", 0.15, 0.52, 0.08), bone("FootL", "ShinL", 0.14, 0.07, -0.02))],
      lumps: [
        { a: [0, 0.96, 0], b: [0, 1.3, -0.02], r: 0.15, r2: 0.17, bone: "Body", bone2: "Chest", ...cloth }, { a: [0, 1.42, -0.01], r: 0.2, s: [1.15, 0.9, 0.8], bone: "Chest", ...cloth }, { a: [0, 1.55, 0.02], b: [0, 1.74, 0.1], r: 0.065, r2: 0.07, bone: "Neck", bone2: "Head", ...skin },
        { a: [0, 1.88, 0.14], r: 0.2, s: [0.92, 1.12, 0.98], bone: "Head", ...skin }, { a: [0, 1.7, 0.18], r: 0.11, s: [1, 0.7, 1], bone: "Jaw", ...skin },
        // A keyhole all the way through its face.
        { a: [0, 1.94, 0.31], r: 0.095, bone: "Head", cut: true, ...HOLE, melt: 0.012 }, { a: [0, 1.9, 0.32], b: [0, 1.74, 0.32], r: 0.045, r2: 0.085, bone: "Head", cut: true, ...HOLE, melt: 0.012 },
        { a: [0, 0.96, 0], b: [0, 0.7, 0], r: 0.19, r2: 0.25, bone: "Body", ...cloth, melt: 0.04 }, { a: [0, 0.56, 0], r: 0.24, s: [1.1, 0.5, 1.1], bone: "Body", cut: true, ...HOLE, melt: 0.02 },
        ...twice({ a: [0.2, 1.5, 0], b: [0.36, 0.98, -0.02], r: 0.075, r2: 0.045, bone: "ArmL", bone2: "ForeL", ...cloth }, { a: [0.36, 0.98, -0.02], b: [0.34, 0.42, 0.14], r: 0.045, r2: 0.04, bone: "ForeL", bone2: "HandL", ...skin }, { a: [0.34, 0.4, 0.15], r: 0.07, s: [0.6, 1.1, 1], bone: "HandL", ...skin },
          { a: [0.1, 0.94, 0], b: [0.15, 0.52, 0.08], r: 0.075, r2: 0.05, bone: "LegL", bone2: "ShinL", ...skin }, { a: [0.15, 0.52, 0.08], b: [0.14, 0.09, -0.02], r: 0.05, r2: 0.038, bone: "ShinL", bone2: "FootL", ...skin }, { a: [0.14, 0.06, -0.02], b: [0.15, 0.045, 0.16], r: 0.055, r2: 0.045, bone: "FootL", tint: "#6b2f36", shade: "#35151d" }),
      ],
      parts: [{ g: ball([0, 1.93, 0.2], 0.03), bones: ["Head"], tint: "#ffe9a0", shade: "#ffe9a0", glow: 1 },
        ...mirror(fingers([0.34, 0.37, 0.17], [0, -1, 0.1], 5, 0.4, 0.022, "HandL", skin.tint, skin.shade, 0.28)),
        // The key on its string.
        { g: strand([[-0.14, 1.56, 0.08], [0, 1.3, 0.22], [0, 1.12, 0.25]], () => 0.008), bones: ["Key0", "Key1", "Key2"], tint: "#7a2a2a", shade: "#3a1414" },
        { g: ball([0, 1.07, 0.26], 0.05, [1, 1, 0.25]), bones: ["Key2"], tint: "#d8b45a", shade: "#7a5a26" }, { g: strand([[0, 1.03, 0.26], [0, 0.94, 0.26], [0, 0.86, 0.26]], () => 0.014), bones: ["Key2"], tint: "#d8b45a", shade: "#7a5a26" }, { g: ball([0.03, 0.88, 0.26], 0.026, [1.4, 0.6, 0.6]), bones: ["Key2"], tint: "#d8b45a", shade: "#7a5a26" },
        // Bowl-cut hair, straight as rain.
        ...Array.from({ length: 21 }, (_, i) => { const a = Math.PI * (0.02 + (i / 20) * 1.96) + Math.PI / 2; const [c, z] = [Math.cos(a), Math.sin(a)]; return { g: strand([[c * 0.04, 2.12, 0.1 + z * 0.04], [c * 0.19, 2.03, 0.14 + z * 0.2], [c * 0.215, 1.86 + (z > 0.5 ? 0.13 : 0), 0.13 + z * 0.22]], (t) => 0.042 * (1 - 0.6 * t), 0.5, 8, 5), bones: ["Head"], tint: "#171a26", shade: "#0a0b12" }; })],
      legs: leg(0), arms: arm(), chains: [{ bones: chain("Key", 3), sway: 0.08, drag: 0.09 }], eyes: [], gape: 0.5, energy: "#5c8cff", cell: 0.025,
    };
  },
  skitter() {
    const skin = { tint: "#74443c", shade: "#33181c" };
    const pale = { tint: "#c59c86", shade: "#6d4541" };
    const legs = [["A", 0.42, 0.62, 0.7], ["B", 0.02, 0.8, 0.02], ["C", -0.38, 0.66, -0.68]] as const;
    return {
      bones: [bone("Body", null, 0, 0.52, -0.05), bone("Head", "Body", 0, 0.56, 0.38), bone("Jaw", "Head", 0, 0.52, 0.36), bone("EyeA", "Head", 0.1, 0.78, 0.58), bone("EyeB", "Head", -0.12, 0.74, 0.6), ...chainBones("Tail", "Body", [[0, 0.58, -0.5], [0, 0.72, -0.72], [0, 0.94, -0.82]]),
        ...legs.flatMap(([n, z, x, fz]) => pairs(bone(`Leg${n}L`, "Body", 0.2, 0.52, z * 0.7), bone(`Shin${n}L`, `Leg${n}L`, x * 0.8, 0.86, (z * 0.7 + fz) / 2), bone(`Foot${n}L`, `Shin${n}L`, x, 0.07, fz)))],
      lumps: [
        { a: [0, 0.54, 0.12], b: [0, 0.6, -0.42], r: 0.25, r2: 0.3, bone: "Body", ...skin, melt: 0.1 }, { a: [0, 0.62, 0.42], r: 0.27, s: [1.1, 0.8, 1], bone: "Head", ...skin }, { a: [0, 0.44, 0.44], r: 0.24, s: [1.1, 0.42, 1.05], bone: "Jaw", ...skin, melt: 0.03 }, { a: [0, 0.515, 0.58], r: 0.25, s: [1.05, 0.2, 0.9], bone: "Head", cut: true, ...HOLE, melt: 0.02 },
        ...[0, 1, 2, 3].map((i): Lump => ({ a: [0, 0.82 - i * 0.015, 0.05 - i * 0.18], r: 0.075, s: [0.7, 1, 1], bone: "Body", ...pale })),
        { a: [0, 0.6, -0.48], b: [0, 0.94, -0.82], r: 0.13, r2: 0.035, bone: "Tail0", bone2: "Tail2", ...skin },
        ...legs.flatMap(([n, z, x, fz]) => twice({ a: [0.18, 0.52, z * 0.7], b: [x * 0.8, 0.86, (z * 0.7 + fz) / 2], r: 0.08, r2: 0.05, bone: `Leg${n}L`, bone2: `Shin${n}L`, ...skin }, { a: [x * 0.8, 0.86, (z * 0.7 + fz) / 2], b: [x, 0.09, fz], r: 0.05, r2: 0.04, bone: `Shin${n}L`, bone2: `Foot${n}L`, ...pale }, { a: [x, 0.06, fz], r: 0.065, s: [1, 0.6, 1.1], bone: `Foot${n}L`, ...pale })),
      ],
      parts: [...eye([0.1, 0.78, 0.58], 0.085, [0.2, 0.3, 1], "EyeA", "#ff5a2a", { slit: 0.5 }), ...eye([-0.12, 0.74, 0.6], 0.065, [-0.3, 0.2, 1], "EyeB", "#ff5a2a", { slit: 0.5 }),
        ...([[0.22, 0.72, 0.52, 0.035], [-0.24, 0.7, 0.5, 0.04], [0, 0.8, 0.52, 0.045], [-0.03, 0.7, 0.68, 0.03], [0.2, 0.62, 0.62, 0.028], [-0.17, 0.8, 0.47, 0.03]] as const).map(([x, y, z, r]) => ({ g: ball([x, y, z], r, [1, 1, 1], 8), bones: ["Head"], tint: "#ff5a2a", shade: "#7a1608", glow: 0.8 })),
        ...row(13, [0, 0.555, 0.46], 0.24, 0.24, 0.1, "Head", true), ...row(12, [0, 0.47, 0.45], 0.23, 0.23, 0.09, "Jaw", false),
        ...mirror(legs.flatMap(([n, , x, fz]) => fingers([x, 0.07, fz], [0.35, -0.1, 0.9], 4, 0.19, 0.024, `Foot${n}L`, pale.tint, pale.shade, 0.75))),
        { g: spike([0, 0.96, -0.82], [0, 0.9, 0.35], 0.22, 0.035), bones: ["Tail2"], ...TEETH }],
      legs: legs.flatMap(([n], i) => leg((i % 2) as 0 | 1, n, [0.5, 1, 0])), arms: [], chains: [{ bones: chain("Tail", 3), sway: 0.18, drag: 0.04 }], eyes: ["EyeA", "EyeB"], gape: 0.7, energy: "#ff4a2a", cell: 0.027,
    };
  },
  overtime() {
    const skin = { tint: "#8493a0", shade: "#3d4759" };
    const shirt = { tint: "#c9ced0", shade: "#6d7685" };
    const suit = { tint: "#2f3543", shade: "#161a26" };
    return {
      bones: [bone("Body", null, 0, 0.95, 0), bone("Chest", "Body", 0, 1.45, 0.02), bone("Head", "Chest", 0, 1.35, 0.2), bone("Jaw", "Head", 0, 1.2, 0.2), bone("Knob", "Chest", 0, 2.1, 0.22), ...chainBones("Tie", "Chest", [[0, 1.98, 0.42], [0.02, 1.72, 0.62], [0.03, 1.4, 0.72], [0.03, 1.1, 0.7]]),
        ...pairs(bone("EyeL", "Chest", 0.24, 1.62, 0.5), bone("ArmL", "Chest", 0.62, 1.86, 0), bone("ForeL", "ArmL", 0.95, 1.22, 0), bone("HandL", "ForeL", 0.86, 0.55, 0.26), bone("LegL", "Body", 0.27, 0.85, 0), bone("ShinL", "LegL", 0.35, 0.46, 0.12), bone("FootL", "ShinL", 0.34, 0.09, 0))],
      lumps: [
        { a: [0, 0.98, 0], r: 0.45, s: [1.05, 0.8, 0.95], bone: "Body", ...suit, melt: 0.1 }, { a: [0, 1.5, 0.04], r: 0.6, s: [1.12, 0.98, 0.88], bone: "Chest", ...shirt, melt: 0.12 },
        // A small bald head sunk between the shoulders, with nothing on it.
        { a: [0, 2.13, 0.2], r: 0.17, s: [0.95, 1.05, 1], bone: "Knob", ...skin, melt: 0.09 }, { a: [0, 1.95, 0.1], r: 0.26, s: [1.6, 0.6, 1], bone: "Chest", ...skin, melt: 0.12 },
        // The face is on its belly.
        { a: [0, 1.17, 0.36], r: 0.32, s: [1.15, 0.42, 0.72], bone: "Jaw", ...skin, melt: 0.05 }, { a: [0, 1.62, 0.4], r: 0.3, s: [1.45, 0.75, 0.6], bone: "Chest", ...skin, melt: 0.1 }, { a: [0, 1.32, 0.62], r: 0.33, s: [1.1, 0.27, 0.8], bone: "Chest", cut: true, ...HOLE, melt: 0.03 },
        ...twice({ a: [0.24, 1.62, 0.6], r: 0.13, bone: "Chest", cut: true, ...HOLE, melt: 0.03 }, { a: [0.55, 1.86, 0], r: 0.29, s: [1.1, 1, 1], bone: "ArmL", ...suit, melt: 0.1 }, { a: [0.64, 1.84, 0], b: [0.95, 1.22, 0], r: 0.24, r2: 0.18, bone: "ArmL", bone2: "ForeL", ...suit }, { a: [0.95, 1.2, 0], b: [0.86, 0.62, 0.25], r: 0.17, r2: 0.2, bone: "ForeL", bone2: "HandL", ...skin }, { a: [0.86, 0.5, 0.27], r: 0.22, s: [0.85, 1, 1], bone: "HandL", ...skin },
          { a: [0.27, 0.85, 0], b: [0.35, 0.46, 0.12], r: 0.24, r2: 0.18, bone: "LegL", bone2: "ShinL", ...suit }, { a: [0.35, 0.46, 0.12], b: [0.34, 0.12, 0], r: 0.17, r2: 0.13, bone: "ShinL", bone2: "FootL", ...suit }, { a: [0.34, 0.09, 0], b: [0.37, 0.07, 0.26], r: 0.11, r2: 0.09, bone: "FootL", tint: "#1a1a20", shade: "#0a0a0e" }),
      ],
      parts: [...mirror(eye([0.24, 1.62, 0.5], 0.115, [0.1, 0, 1], "EyeL", "#9fe6ff", { white: "#cfe9ee", ring: 0.7, glow: 1.2 })),
        ...row(11, [0, 1.4, 0.36], 0.33, 0.24, 0.14, "Chest", true, 0.03, 0.25), ...row(10, [0, 1.24, 0.36], 0.32, 0.23, 0.13, "Jaw", false, 0.02, 0.25),
        { g: strand([[0, 1.98, 0.42], [0.02, 1.72, 0.66], [0.04, 1.4, 0.76], [0.03, 1.0, 0.72]], (t) => (t < 0.08 ? 0.06 : 0.04 + 0.075 * t) * (t > 0.93 ? (1 - t) / 0.07 + 0.1 : 1), 0.22, 18, 6), bones: chain("Tie", 4), tint: "#a01c2c", shade: "#4d0a18" },
        ...mirror(fingers([0.86, 0.36, 0.3], [0, -1, 0.15], 4, 0.34, 0.085, "HandL", skin.tint, skin.shade, 0.5)),
        ...[0, 1, 2, 3, 4, 5].map((i) => ({ g: strand([[(i - 2.5) * 0.05, 2.28, 0.2], [(i - 2.5) * 0.07, 2.31, 0.12], [(i - 2.5) * 0.08, 2.2, 0.02]], () => 0.007), bones: ["Knob"], tint: "#20232c", shade: "#0c0d12" }))],
      legs: leg(0), arms: arm(), chains: [{ bones: chain("Tie", 4), sway: 0.06, drag: 0.05 }], eyes: ["EyeL", "EyeR"], gape: 0.5, energy: "#7ab8ff", cell: 0.038,
    };
  },
  drizzle() {
    const skin = { tint: "#6f8b92", shade: "#2f4654" };
    const hood = { tint: "#3b2f4d", shade: "#191426" };
    const N = 8;
    const ribs = Array.from({ length: N }, (_, i) => (i / N) * Math.PI * 2 + 0.2);
    return {
      bones: [bone("Body", null, 0, 1.1, 0), bone("Chest", "Body", 0, 1.5, 0), bone("Head", "Chest", 0, 1.85, 0.04), bone("Jaw", "Head", 0, 1.72, 0.06), bone("EyeA", "Head", 0, 1.86, 0.18), ...ribs.flatMap((a, i) => chainBones(`Rag${i}x`, "Body", [[Math.sin(a) * 0.13, 0.95, Math.cos(a) * 0.13], [Math.sin(a) * 0.2, 0.55, Math.cos(a) * 0.2], [Math.sin(a) * 0.3, 0.12, Math.cos(a) * 0.3]])),
        ...pairs(bone("ArmL", "Chest", 0.15, 1.52, 0.04), bone("ForeL", "ArmL", 0.36, 1.2, 0.1), bone("HandL", "ForeL", 0.3, 0.95, 0.34))],
      lumps: [
        // An umbrella of skin, ribs and all, open over it.
        { a: [0, 2.1, 0], r: 0.75, s: [1, 0.42, 1], bone: "Head", ...hood, melt: 0.03 }, { a: [0, 1.96, 0], r: 0.77, s: [1, 0.4, 1], bone: "Head", cut: true, tint: "#7a2436", shade: "#36101c", melt: 0.02 },
        { a: [0, 0.95, 0], b: [0, 1.5, 0], r: 0.15, r2: 0.13, bone: "Body", bone2: "Chest", ...skin }, { a: [0, 1.5, 0], b: [0, 1.8, 0.03], r: 0.1, r2: 0.08, bone: "Chest", bone2: "Head", ...skin }, { a: [0, 1.86, 0.05], r: 0.19, s: [1, 0.95, 0.95], bone: "Head", ...skin }, { a: [0, 1.7, 0.09], r: 0.12, s: [1, 0.55, 0.9], bone: "Jaw", ...skin },
        ...twice({ a: [0.12, 1.52, 0.04], b: [0.36, 1.2, 0.1], r: 0.05, r2: 0.032, bone: "ArmL", bone2: "ForeL", ...skin }, { a: [0.36, 1.2, 0.1], b: [0.3, 0.95, 0.34], r: 0.032, r2: 0.035, bone: "ForeL", bone2: "HandL", ...skin }),
      ],
      parts: [...eye([0, 1.86, 0.18], 0.115, [0, -0.05, 1], "EyeA", "#59e0d0", { slit: 0.45, ring: 0.75 }), { g: spike([0, 2.4, 0], [0, 1, 0], 0.3, 0.035), bones: ["Head"], ...TEETH },
        ...ribs.flatMap((a, i): Part[] => {
          const [x, z] = [Math.sin(a), Math.cos(a)];
          return [
            { g: strand([[x * 0.05, 2.42, z * 0.05], [x * 0.5, 2.34, z * 0.5], [x * 0.8, 2.08, z * 0.8]], (t) => 0.022 * (1 - 0.5 * t), 1, 10, 5), bones: ["Head"], tint: "#c9b79a", shade: "#6b5a50" },
            { g: spike([x * 0.8, 2.08, z * 0.8], [x * 0.5, -1, z * 0.5], 0.16, 0.02), bones: ["Head"], ...TEETH },
            { g: strand([[x * 0.12, 1.02, z * 0.12], [x * 0.2, 0.55, z * 0.2], [x * 0.3, 0.08, z * 0.3]], (t) => 0.085 * (1 - t) ** 0.7 + 0.006, 0.4, 12, 6), bones: chain(`Rag${i}x`, 3), ...(i % 2 ? hood : skin) },
          ];
        }), ...row(8, [0, 1.755, 0.1], 0.1, 0.12, 0.05, "Head", true), ...row(7, [0, 1.725, 0.1], 0.09, 0.11, 0.045, "Jaw", false),
        ...mirror(fingers([0.3, 0.93, 0.36], [0, -0.6, 0.6], 4, 0.24, 0.015, "HandL", skin.tint, skin.shade, 0.6))],
      legs: [], arms: arm(), chains: ribs.map((_, i) => ({ bones: chain(`Rag${i}x`, 3), sway: 0.14, drag: 0.09 })), eyes: ["EyeA"], gape: 0.45, float: 0.12, energy: "#3fd0c0", cell: 0.03,
    };
  },
  lasttrain() {
    const steel = { tint: "#59656b", shade: "#262f38" };
    const flesh = { tint: "#8f5a55", shade: "#45242a" };
    const legs = [["A", 0.55, 0.95], ["B", -0.2, -0.15], ["C", -0.95, -1.2]] as const;
    return {
      bones: [bone("Body", null, 0, 1.05, -0.1), bone("Chest", "Body", 0, 1.1, 0.45), bone("Head", "Chest", 0, 1.15, 0.85), bone("Hind", "Body", 0, 1.05, -0.75), ...pairs(bone("DoorL", "Head", 0.33, 1.1, 0.95)), ...chainBones("Tail", "Hind", [[0, 1.05, -1.25], [0, 1.1, -1.7], [0, 1.2, -2.1], [0, 1.3, -2.45]]),
        ...legs.flatMap(([n, z, fz]) => pairs(bone(`Leg${n}L`, n === "A" ? "Chest" : n === "B" ? "Body" : "Hind", 0.32, 0.95, z), bone(`Shin${n}L`, `Leg${n}L`, 0.78, 1.0, (z + fz) / 2), bone(`Foot${n}L`, `Shin${n}L`, 0.72, 0.09, fz)))],
      lumps: [
        ...([["Chest", 0.55, 0.52], ["Body", -0.1, 0.5], ["Hind", -0.8, 0.44]] as const).map(([b, z, r]): Lump => ({ a: [0, 1.12, z], r, s: [0.86, 1, 1], bone: b, ...steel, melt: 0.12 })),
        ...([[0.24, "Body"], [-0.44, "Hind"]] as const).map(([z, b]): Lump => ({ a: [0, 1.1, z], r: 0.42, s: [0.9, 1, 0.3], bone: b, ...flesh, melt: 0.07 })),
        { a: [0, 1.18, 0.95], r: 0.5, s: [0.88, 1.05, 0.72], bone: "Head", ...steel, melt: 0.08 }, { a: [0, 0.78, 0.6], b: [0, 0.8, -1], r: 0.24, r2: 0.18, bone: "Body", ...flesh, melt: 0.1 },
        // It opens down the middle, like doors.
        { a: [0, 1.08, 1.3], r: 0.36, s: [0.42, 1, 0.9], bone: "Head", cut: true, ...GUM, melt: 0.03 }, ...twice({ a: [0.21, 1.08, 1.17], r: 0.3, s: [0.45, 1.06, 0.55], bone: "DoorL", ...flesh, melt: 0.03 }, { a: [0.25, 1.5, 1.2], r: 0.13, bone: "Head", ...steel, melt: 0.05 }),
        { a: [0, 1.05, -1.1], b: [0, 1.1, -1.75], r: 0.3, r2: 0.16, bone: "Tail0", bone2: "Tail1", ...steel }, { a: [0, 1.1, -1.75], b: [0, 1.3, -2.45], r: 0.15, r2: 0.05, bone: "Tail2", bone2: "Tail3", ...flesh },
        ...legs.flatMap(([n, z, fz]) => twice({ a: [0.28, 0.95, z], b: [0.78, 1.0, (z + fz) / 2], r: 0.15, r2: 0.1, bone: `Leg${n}L`, bone2: `Shin${n}L`, ...flesh }, { a: [0.78, 1.0, (z + fz) / 2], b: [0.72, 0.12, fz], r: 0.1, r2: 0.075, bone: `Shin${n}L`, bone2: `Foot${n}L`, ...steel }, { a: [0.72, 0.08, fz], r: 0.12, s: [1, 0.6, 1.2], bone: `Foot${n}L`, ...steel })),
      ],
      parts: [
        // Two lamps for eyes, and lit windows with nobody in them.
        ...mirror([{ g: ball([0.25, 1.5, 1.27], 0.1, [1, 1, 0.7]), bones: ["Head"], tint: "#fff1c0", shade: "#fff1c0", glow: 1.4 }, ...([["Chest", 0.66, 0.435], ["Chest", 0.4, 0.44], ["Body", 0.04, 0.43], ["Body", -0.24, 0.425], ["Hind", -0.68, 0.375], ["Hind", -0.94, 0.36]] as const).map(([b, z, x]) => ({ g: ball([x - 0.02, 1.26, z], 0.1, [0.35, 1, 0.95], 4).rotateY(0), bones: [b], tint: "#ffd58a", shade: "#ffd58a", glow: 0.75 })),
          ...Array.from({ length: 8 }, (_, i) => ({ g: spike([0.13, 0.82 + i * 0.075, 1.3 - Math.abs(i - 3.5) * 0.022], [-1, 0, 0.15], 0.17 - Math.abs(i - 3.5) * 0.015, 0.03), bones: ["DoorL"], ...TEETH })),
          ...legs.flatMap(([n, , fz]) => fingers([0.72, 0.08, fz + 0.05], [0.15, -0.05, 1], 3, 0.24, 0.04, `Foot${n}L`, "#2a2f36", "#12151b", 0.6))]),
        ...Array.from({ length: 9 }, (_, i) => ({ g: spike([0, 1.62 - Math.abs(i - 2) * 0.028, 0.75 - i * 0.22], [0, 1, -0.5], 0.26 - i * 0.012, 0.04), bones: [i < 3 ? "Chest" : i < 6 ? "Body" : "Hind"], tint: "#2b3238", shade: "#12161b" })),
        { g: ball([0, 1.7, 1.12], 0.06, [2.4, 0.7, 0.5], 8), bones: ["Head"], tint: "#ff4a30", shade: "#ff4a30", glow: 1 }],
      legs: legs.flatMap(([n], i) => leg((i % 2) as 0 | 1, n, [0.8, 1, 0])), arms: [], chains: [{ bones: chain("Tail", 4), sway: 0.14, drag: 0.035 }], eyes: [], gape: 0.55, energy: "#ffb14a", cell: 0.042,
    };
  },
  grievance() {
    const skin = { tint: "#b5a9a3", shade: "#5f4f58" };
    const cloth = { tint: "#6a2434", shade: "#2c0c1a" };
    const black = { tint: "#120f16", shade: "#07060a" };
    const mouths: P[] = [[0, 2.24, 0.21], [0.02, 2.37, 0.19], [-0.02, 2.11, 0.2]];
    const strands = Array.from({ length: 9 }, (_, i) => Math.PI * (0.55 + (i / 8) * 0.9));
    return {
      bones: [bone("Body", null, 0, 1.15, 0), bone("Chest", "Body", 0, 1.6, 0), bone("Neck", "Chest", 0, 1.92, 0.03), bone("Head", "Neck", 0, 2.12, 0.06), bone("Jaw", "Head", 0, 2.12, 0.06), ...[0, 1, 2].flatMap((k) => { const x = (k - 1) * 0.17; return chainBones(`Hair${k}x`, "Head", [[x, 2.36, -0.12], [x * 1.3, 1.9, -0.28], [x * 1.6, 1.45, -0.33], [x * 1.9, 1.0, -0.34]]); }),
        ...chainBones("Hem", "Body", [[0, 1.0, 0], [0, 0.7, -0.05], [0, 0.4, -0.12]]),
        ...pairs(bone("ArmL", "Chest", 0.25, 1.78, 0), bone("ForeL", "ArmL", 0.62, 1.5, 0), bone("HandL", "ForeL", 0.58, 1.12, 0.36), bone("ArmBL", "Chest", 0.2, 1.52, 0), bone("ForeBL", "ArmBL", 0.52, 1.12, -0.06), bone("HandBL", "ForeBL", 0.38, 0.8, 0.3), bone("LegL", "Body", 0.12, 1.08, 0), bone("ShinL", "LegL", 0.17, 0.6, 0.1), bone("FootL", "ShinL", 0.16, 0.08, -0.02))],
      lumps: [
        { a: [0, 1.1, 0], b: [0, 1.5, 0], r: 0.16, r2: 0.18, bone: "Body", bone2: "Chest", ...cloth }, { a: [0, 1.68, 0], r: 0.23, s: [1.2, 0.95, 0.75], bone: "Chest", ...cloth }, { a: [0, 1.85, 0.01], b: [0, 2.1, 0.05], r: 0.065, r2: 0.07, bone: "Neck", bone2: "Head", ...skin }, { a: [0, 2.26, 0.07], r: 0.19, s: [0.85, 1.25, 0.95], bone: "Head", ...skin }, { a: [0, 2.08, 0.11], r: 0.1, s: [1, 0.7, 1], bone: "Jaw", ...skin },
        { a: [0, 1.05, 0], b: [0, 0.45, -0.04], r: 0.22, r2: 0.36, bone: "Hem0", bone2: "Hem2", ...cloth, melt: 0.05 }, { a: [0, 0.26, -0.03], r: 0.36, s: [1.05, 0.75, 1.05], bone: "Hem2", cut: true, ...HOLE, melt: 0.02 },
        ...twice({ a: [0.22, 1.78, 0], b: [0.62, 1.5, 0], r: 0.09, r2: 0.055, bone: "ArmL", bone2: "ForeL", ...cloth }, { a: [0.62, 1.5, 0], b: [0.58, 1.12, 0.36], r: 0.052, r2: 0.045, bone: "ForeL", bone2: "HandL", ...skin }, { a: [0.17, 1.52, 0], b: [0.52, 1.12, -0.06], r: 0.08, r2: 0.05, bone: "ArmBL", bone2: "ForeBL", ...cloth }, { a: [0.52, 1.12, -0.06], b: [0.38, 0.8, 0.3], r: 0.048, r2: 0.042, bone: "ForeBL", bone2: "HandBL", ...skin }, { a: [0.58, 1.09, 0.39], r: 0.062, bone: "HandL", ...skin }, { a: [0.38, 0.77, 0.33], r: 0.058, bone: "HandBL", ...skin },
          { a: [0.09, 1.0, 0], b: [0.17, 0.6, 0.1], r: 0.06, r2: 0.05, bone: "LegL", bone2: "ShinL", ...skin }, { a: [0.17, 0.6, 0.1], b: [0.16, 0.1, -0.02], r: 0.058, r2: 0.042, bone: "ShinL", bone2: "FootL", ...skin }, { a: [0.16, 0.06, -0.02], b: [0.17, 0.045, 0.18], r: 0.055, r2: 0.04, bone: "FootL", ...skin }),
      ],
      parts: [
        // Three mouths, sewn shut. The thread shows red.
        ...mouths.flatMap(([x, y, z], k): Part[] => [{ g: strand([[x - 0.11, y + 0.012, z - 0.045], [x, y - 0.012, z + 0.032], [x + 0.11, y + 0.012, z - 0.045]], (t) => 0.006 + 0.02 * Math.sin(t * Math.PI)), bones: [k === 2 ? "Jaw" : "Head"], ...HOLE }, ...[-0.075, -0.035, 0.005, 0.045, 0.085].map((o) => ({ g: strand([[x + o - 0.012, y + 0.035, z + 0.02 - o * o * 6], [x + o, y, z + 0.052 - o * o * 6], [x + o + 0.012, y - 0.035, z + 0.02 - o * o * 6]], () => 0.0055, 1, 4, 4), bones: [k === 2 ? "Jaw" : "Head"], tint: "#ff3040", shade: "#ff3040", glow: 0.7 }))]),
        ...strands.map((a, i) => { const [x, z] = [Math.cos(a - Math.PI / 2 - 0.0) * 0.2, -Math.abs(Math.sin(a)) * 0.05]; const k = i < 3 ? 2 : i < 6 ? 1 : 0; const sx = -x; return { g: strand([[sx * 0.3, 2.5, 0.08], [sx * 1.05, 2.34, 0.02 + z], [sx * 1.5, 1.85, -0.2], [sx * 1.7, 1.35, -0.3], [sx * 2.1, 0.8 + (i % 3) * 0.12, -0.34]], (t) => 0.075 * (1 - t) ** 0.6 + 0.008, 0.6, 18, 6), bones: ["Head", ...chain(`Hair${k}x`, 4)], ...black }; }),
        ...mirror([0, 1].map((i) => ({ g: strand([[0.04, 2.51, 0.1], [0.16, 2.42 - i * 0.02, 0.19 - i * 0.06], [0.2, 2.15, 0.17 - i * 0.05], [0.21, 1.75 + i * 0.1, 0.17]], (t) => 0.045 * (1 - t) + 0.006, 0.5, 14, 5), bones: ["Head"], ...black }))),
        ...mirror([...fingers([0.58, 1.06, 0.42], [0, -0.5, 0.75], 4, 0.27, 0.018, "HandL", skin.tint, skin.shade), ...fingers([0.38, 0.75, 0.36], [0, -0.6, 0.65], 4, 0.25, 0.016, "HandBL", skin.tint, skin.shade)]),
        // An old sash with a paper tag for everything it never said.
        { g: strand([[-0.2, 1.24, 0], [0, 1.2, 0.2], [0.2, 1.24, 0]], () => 0.05, 0.35), bones: ["Body"], tint: "#d8c9a4", shade: "#7a6a58" }],
      legs: leg(0), arms: [...arm(), ...arm("B")], chains: [...[0, 1, 2].map((k) => ({ bones: chain(`Hair${k}x`, 4), sway: 0.09, drag: 0.055 })), { bones: chain("Hem", 3), sway: 0.05, drag: 0.05 }], eyes: [], gape: 0.6, energy: "#ff2a4a", cell: 0.03,
    };
  },
  stillwater() {
    const skin = { tint: "#c4d6d6", shade: "#5c7b88" };
    const robe = { tint: "#d5dde0", shade: "#66808f" };
    const deep = { tint: "#23414f", shade: "#0c1d28" };
    const black = { tint: "#0c1318", shade: "#04070a" };
    const N = 9;
    const hem = Array.from({ length: N }, (_, i) => (i / N) * Math.PI * 2);
    const hair = Array.from({ length: 17 }, (_, i) => -2.72 + (i / 16) * 5.44);
    const sector = (a: number) => (a < -1.6 ? 0 : a < 0 ? 1 : a < 1.6 ? 2 : 3);
    const root = [[-0.09, -0.12], [-0.15, 0.09], [0.15, 0.09], [0.09, -0.12]];
    return {
      bones: [bone("Body", null, 0, 1.3, 0), bone("Chest", "Body", 0, 1.72, 0), bone("Neck", "Chest", 0, 2.02, 0.03), bone("Head", "Neck", 0, 2.2, 0.06), bone("Jaw", "Head", 0, 2.16, 0.06), bone("EyeA", "Head", 0.055, 2.29, 0.2),
        ...root.flatMap(([x, z], k) => chainBones(`Hair${k}x`, "Head", [[x, 2.3, z], [x * 1.6, 1.85, z * 1.5], [x * 2, 1.4, z * 1.9], [x * 2.2, 0.95, z * 2.2]])),
        ...hem.flatMap((a, i) => chainBones(`Hem${i}x`, "Body", [[Math.sin(a) * 0.17, 1.15, Math.cos(a) * 0.15], [Math.sin(a) * 0.3, 0.7, Math.cos(a) * 0.28], [Math.sin(a) * 0.48, 0.25, Math.cos(a) * 0.46]])),
        ...pairs(bone("ArmL", "Chest", 0.21, 1.86, 0), bone("ForeL", "ArmL", 0.42, 1.5, 0.02), bone("HandL", "ForeL", 0.36, 1.24, 0.34)),
        ...pairs(bone("Sleeve0L", "ForeL", 0.4, 1.4, 0.15), bone("Sleeve1L", "Sleeve0L", 0.42, 1.05, 0.16), bone("Sleeve2L", "Sleeve1L", 0.44, 0.72, 0.14))],
      lumps: [
        { a: [0, 1.2, 0], b: [0, 1.65, 0], r: 0.16, r2: 0.17, bone: "Body", bone2: "Chest", ...robe }, { a: [0, 1.78, 0], r: 0.2, s: [1.15, 0.85, 0.75], bone: "Chest", ...robe }, { a: [0, 1.92, 0.01], b: [0, 2.16, 0.05], r: 0.058, r2: 0.06, bone: "Neck", bone2: "Head", ...skin }, { a: [0, 2.28, 0.07], r: 0.155, s: [0.9, 1.2, 0.98], bone: "Head", ...skin }, { a: [0, 2.14, 0.1], r: 0.08, s: [1, 0.75, 1], bone: "Jaw", ...skin },
        { a: [0, 1.2, 0], b: [0, 0.75, 0], r: 0.18, r2: 0.3, bone: "Body", ...robe, melt: 0.05 }, { a: [0, 0.5, 0], r: 0.34, s: [1, 0.7, 1], bone: "Body", cut: true, ...deep, melt: 0.03 }, { a: [0, 1.26, 0], r: 0.185, s: [1, 0.42, 0.98], bone: "Body", ...deep, melt: 0.02 },
        ...twice({ a: [0.18, 1.86, 0], b: [0.42, 1.5, 0.02], r: 0.085, r2: 0.09, bone: "ArmL", bone2: "ForeL", ...robe }, { a: [0.42, 1.5, 0.02], b: [0.39, 1.36, 0.18], r: 0.09, r2: 0.12, bone: "ForeL", ...robe }, { a: [0.41, 1.46, 0.08], b: [0.36, 1.24, 0.34], r: 0.036, r2: 0.034, bone: "ForeL", bone2: "HandL", ...skin }),
      ],
      parts: [...eye([0.055, 2.29, 0.2], 0.058, [0.1, 0, 1], "EyeA", "#4ff0ff", { glow: 1.6, slit: 0.6, white: "#dff6f6" }),
        // Wet hair over everything but that eye.
        ...hair.filter((a) => Math.abs(a - 0.3) > 0.36).map((a, i) => { const [x, z] = [Math.sin(a), Math.cos(a)]; const open = Math.abs(a - 0.3) < 0.75; const w = open ? 1.45 : 1; return { g: strand([[x * 0.02, 2.475, 0.05 + z * 0.02], [x * 0.155 * w, 2.38, 0.06 + z * 0.17], [x * 0.21 * w, 2.05, 0.05 + z * 0.215], [x * 0.27, 1.55, 0.03 + z * 0.26], [x * 0.31, 0.85 + ((i * 5) % 7) * 0.09, z * 0.32]], (t) => (open ? 0.04 : 0.052) * (1 - t) ** 0.5 + 0.006, 0.55, 18, 6), bones: ["Head", ...chain(`Hair${sector(a)}x`, 4)], ...black }; }),
        ...hem.flatMap((a, i): Part[] => { const at = (o: number, k: number, y: number): P => [Math.sin(a + o) * k, y, Math.cos(a + o) * k]; return [{ g: strand([at(0, 0.17, 1.12), at(0, 0.3, 0.7), at(0.1, 0.44, 0.3), at(0.16, 0.56, 0.02 + (i % 3) * 0.05)], (t) => 0.13 * (0.75 + 0.5 * t) * (1 - t ** 5), 0.22, 16, 6), bones: chain(`Hem${i}x`, 3), ...(i % 3 ? robe : deep) }, { g: strand([at(0.35, 0.16, 1.1), at(0.35, 0.27, 0.7), at(0.42, 0.38, 0.34), at(0.5, 0.42, 0.1)], (t) => 0.1 * (1 - t ** 4), 0.22, 14, 6), bones: chain(`Hem${i}x`, 3), ...deep }]; }),
        ...mirror([{ g: strand([[0.4, 1.42, 0.12], [0.42, 1.05, 0.16], [0.44, 0.62, 0.14]], (t) => 0.115 * (0.8 + 0.6 * t) * (1 - t ** 6), 0.3, 14, 6), bones: ["Sleeve0L", "Sleeve1L", "Sleeve2L"], ...robe }, ...fingers([0.36, 1.22, 0.36], [0, -0.35, 0.85], 5, 0.26, 0.014, "HandL", skin.tint, skin.shade, 0.45)]),
        // Hands that hold on to its hem.
        ...[0.5, 2.3, 4.1].flatMap((a, i): Part[] => { const p = (k: number, y: number): P => [Math.sin(a) * k, y, Math.cos(a) * k]; return [{ g: strand([p(0.74, -0.5), p(0.7, 0.2), p(0.5, 0.52 + i * 0.05)], (t) => 0.045 * (1 - 0.35 * t)), bones: [`Hem${Math.round((a / 6.283) * N) % N}x1`], ...skin }, ...fingers(p(0.5, 0.52 + i * 0.05), [-Math.sin(a) * 0.7, 0.7, -Math.cos(a) * 0.7], 4, 0.16, 0.014, `Hem${Math.round((a / 6.283) * N) % N}x1`, skin.tint, skin.shade, 0.6)]; })],
      legs: [], arms: arm(), chains: [...[0, 1, 2, 3].map((k) => ({ bones: chain(`Hair${k}x`, 4), sway: 0.07, drag: 0.05 })), ...hem.map((_, i) => ({ bones: chain(`Hem${i}x`, 3), sway: 0.11, drag: 0.08 })), ...["L", "R"].map((s) => ({ bones: [0, 1, 2].map((i) => `Sleeve${i}${s}`), sway: 0.08, drag: 0.06 }))], eyes: ["EyeA"], gape: 0.7, float: 0.1, energy: "#38d6ff", cell: 0.028,
    };
  },
  glutton() {
    const skin = { tint: "#a8604a", shade: "#4f2228" };
    const belly = { tint: "#c98f66", shade: "#6d3a34" };
    const boneC = { tint: "#d9cba8", shade: "#7d6a58" };
    return {
      bones: [bone("Body", null, 0, 0.95, 0), bone("Chest", "Body", 0, 1.4, -0.02), bone("Head", "Chest", 0, 2.12, 0.28), bone("Jaw", "Body", 0, 0.95, 0.15), ...pairs(bone("EyeL", "Head", 0.09, 2.26, 0.5)),
        ...pairs(bone("ArmL", "Chest", 0.78, 1.78, 0), bone("ForeL", "ArmL", 1.2, 1.2, 0.05), bone("HandL", "ForeL", 1.02, 0.52, 0.4), bone("LegL", "Body", 0.42, 0.72, 0), bone("ShinL", "LegL", 0.58, 0.42, 0.15), bone("FootL", "ShinL", 0.52, 0.1, 0)), ...[-1, 1].flatMap((k) => chainBones(k < 0 ? "BeadA" : "BeadB", "Chest", [[k * 0.3, 1.86, 0.5], [k * 0.26, 1.62, 0.66], [k * 0.2, 1.42, 0.76]]))],
      lumps: [
        { a: [0, 1.05, 0], r: 0.86, s: [1.06, 0.86, 0.95], bone: "Body", ...belly, melt: 0.15 }, { a: [0, 1.6, -0.08], r: 0.68, s: [1.25, 0.72, 0.88], bone: "Chest", ...skin, melt: 0.18 }, { a: [0, 0.55, 0.3], r: 0.52, s: [1.2, 0.62, 0.95], bone: "Jaw", ...belly, melt: 0.1 },
        // The mouth is most of it.
        { a: [0, 1.02, 0.78], r: 0.6, s: [1.08, 0.36, 0.95], bone: "Body", cut: true, ...GUM, melt: 0.05 },
        { a: [0, 2.0, 0.12], b: [0, 2.14, 0.28], r: 0.24, r2: 0.2, bone: "Chest", bone2: "Head", ...skin, melt: 0.1 }, { a: [0, 2.24, 0.32], r: 0.23, s: [0.95, 0.95, 1.05], bone: "Head", ...boneC }, ...twice({ a: [0.09, 2.26, 0.54], r: 0.075, bone: "Head", cut: true, ...HOLE, melt: 0.02 }),
        { a: [0, 1.02, 0.66], b: [0.05, 0.86, 1.02], r: 0.16, r2: 0.11, bone: "Jaw", tint: "#b23a48", shade: "#5a1424", melt: 0.02 },
        ...twice({ a: [0.7, 1.76, -0.02], r: 0.34, bone: "ArmL", ...skin, melt: 0.14 }, { a: [0.78, 1.72, 0], b: [1.2, 1.2, 0.05], r: 0.29, r2: 0.22, bone: "ArmL", bone2: "ForeL", ...skin }, { a: [1.2, 1.18, 0.05], b: [1.02, 0.58, 0.38], r: 0.22, r2: 0.2, bone: "ForeL", bone2: "HandL", ...skin }, { a: [1.02, 0.5, 0.42], r: 0.23, bone: "HandL", ...belly },
          { a: [0.42, 0.72, 0], b: [0.58, 0.42, 0.15], r: 0.32, r2: 0.24, bone: "LegL", bone2: "ShinL", ...skin }, { a: [0.58, 0.42, 0.15], b: [0.52, 0.14, 0], r: 0.22, r2: 0.17, bone: "ShinL", bone2: "FootL", ...skin }, { a: [0.52, 0.11, 0], b: [0.56, 0.08, 0.3], r: 0.15, r2: 0.12, bone: "FootL", ...skin }),
      ],
      parts: [...mirror([...eye([0.09, 2.26, 0.5], 0.05, [0, 0, 1], "EyeL", "#ffb02a", { glow: 1.6, white: "#1a0a08", ring: 0.9 }), { g: strand([[0.14, 2.38, 0.24], [0.42, 2.52, 0.18], [0.56, 2.84, 0.3], [0.42, 3.08, 0.48]], (t) => 0.085 * (1 - t) + 0.008, 1, 16, 7), bones: ["Head"], ...boneC }, { g: strand([[0.2, 2.2, 0.3], [0.42, 2.12, 0.34], [0.5, 2.24, 0.52]], (t) => 0.05 * (1 - t) + 0.006), bones: ["Head"], ...boneC },
          ...fingers([1.02, 0.34, 0.48], [0, -0.85, 0.35], 4, 0.42, 0.1, "HandL", belly.tint, belly.shade, 0.55)]),
        ...row(15, [0, 1.19, 0.3], 0.62, 0.47, 0.3, "Body", true, 0.02, 0.45), ...row(13, [0, 0.82, 0.3], 0.58, 0.49, 0.28, "Jaw", false, 0.02, 0.45), ...row(6, [0, 2.12, 0.36], 0.12, 0.17, 0.07, "Head", true, 0, 0.1),
        // Prayer beads, each one a small skull.
        ...["BeadA", "BeadB"].flatMap((n, k): Part[] => { const s = k ? 1 : -1; return [[0.42, 1.98, 0.34], [0.38, 1.84, 0.5], [0.32, 1.7, 0.6], [0.22, 1.56, 0.66], [0.1, 1.48, 0.7]].flatMap(([x, y, z], i): Part[] => [{ g: ball([s * x, y, z], 0.075, [0.9, 1, 0.9], 8), bones: [i < 2 ? "Chest" : `${n}${Math.min(2, i - 2)}`], ...boneC }, ...[-0.025, 0.025].map((o) => ({ g: ball([s * x + o, y, z + 0.06], 0.018, [1, 1, 0.6], 5), bones: [i < 2 ? "Chest" : `${n}${Math.min(2, i - 2)}`], ...HOLE }))]); })],
      legs: leg(0), arms: arm(), chains: [{ bones: chain("BeadA", 3), sway: 0.04, drag: 0.03 }, { bones: chain("BeadB", 3), sway: 0.04, drag: 0.03 }], eyes: ["EyeL", "EyeR"], gape: 0.42, energy: "#ff8a1e", cell: 0.045,
    };
  },
};
const known = new Map<CurseId, Creature>();
export function creature(id: CurseId) {
  let c = known.get(id);
  if (!c) known.set(id, (c = MAKE[id]()));
  return c;
}
