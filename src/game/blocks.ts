// The ordinary parts of the city, by rule: what stands along every street, and blocks cut into plots with alleys between.
import { AVENUE, decor, dice, EAST, free, glow, grounds, HALF, lamp, NORTH, PITCH, SOUTH, STREET, tryBox, tryStand, WEST, zones, type Model, type Paint } from "./plan";
import { raise, type Plot, type Side, type Use } from "./houses";

/** Middle of each street, and the first and last metre of the plots of each block. */
export const ROADS = [-3, -2, -1, 0, 1, 2, 3].map((i) => i * PITCH);
export const blockAt = (i: number): [number, number] => [i === 0 ? -HALF + 4 : (i - 4) * PITCH + 8, i === 7 ? HALF - 4 : (i - 3) * PITCH - 8];
/** Parts of the plan where no street runs, and blocks that are already taken, as "column row". */
export const closed: Plot[] = [];
export const taken = new Set<string>();

const PAINTS: Paint[] = [[0.5, 0.5, 0.48], [0.05, 0.055, 0.075], [0.26, 0.27, 0.3], [0.07, 0.13, 0.27], [0.3, 0.035, 0.04], [0.26, 0.42, 0.44], [0.45, 0.4, 0.3], [0.1, 0.2, 0.15], [0.42, 0.45, 0.48]];
const MACHINES: Paint[] = [[0.4, 0.05, 0.05], [0.42, 0.45, 0.48], [0.06, 0.14, 0.32]];
const pick = <T,>(r: () => number, all: readonly T[]) => all[Math.floor(r() * all.length)];

/** A tree with its lamp-lit crown, if there is room for one. */
export const plant = (x: number, z: number) => tryBox("tree", x, z, 0.44, 0.44, 2.4, 0.35);
export function park(model: Model, x: number, z: number, turn: number, r: () => number, slant = 0) {
  const paint: Paint = model === "taxi" ? [0.5, 0.35, 0.03] : model === "bus" ? [0.5, 0.45, 0.33] : pick(r, PAINTS);
  const lit = !model.endsWith("wreck") && r() < 0.09;
  if (!tryStand(model, x, z, turn, { paint, lit, slant }, 0.3)) return;
  if (lit) glow(x + Math.sin(turn) * 3.6, z + Math.cos(turn) * 3.6, "warm", 0.75);
}

const NAMES = {
  ns: ["Tanizaki Road", "Under the Expressway", "Hotei Street", "Kagami Avenue", "Mori Street", "Station Road", "Kurobane Road"],
  ew: ["Hill Road", "Nagi Street", "School Road", "Ebisu Street", "Lantern Street", "Riverside Road", "Dockside Road"],
};
function layStreets() {
  const r = dice(4021);
  for (const ns of [true, false]) ROADS.forEach((c, n) => {
    const [kerb, walk] = ns ? [AVENUE - 0.25, 6.1] : [STREET - 0.25, 5.8];
    for (let k = 0; k < 8; k++) {
      const from = Math.max(-HALF + 1, (k - 4) * PITCH + 7.5), to = Math.min(HALF - 1, (k - 3) * PITCH - 7.5);
      const mid = (from + to) / 2;
      const at = (u: number, v: number): [number, number] => (ns ? [c + v, u] : [u, c + v]);
      const [mx, mz] = at(mid, 0);
      // The middle was laid by hand, and nothing runs through the hill or the station.
      if ((c === 0 && Math.abs(mid) < PITCH) || closed.some((q) => mx > q.x0 && mx < q.x1 && mz > q.z0 && mz < q.z1)) continue;
      const half = ns ? 4 : 3.6;
      const zone = ns ? { x0: c - half, x1: c + half, z0: from, z1: to } : { x0: from, x1: to, z0: c - half, z1: c + half };
      zones.push({ name: (ns ? NAMES.ns : NAMES.ew)[n], ...zone, indoors: false, haunt: 0, lives: { 4: 6, 3: 4 } });
      /** Which way something faces when its back is to the houses, on either side. */
      const face = (v: number) => (ns ? (v > 0 ? WEST : EAST) : v > 0 ? NORTH : SOUTH);
      const bridge = ns && k === 6;
      const s = (n + k) % 2 ? 1 : -1;
      for (const [u, v] of [[from + 8, s * walk], [from + 27, -s * walk]]) {
        if (bridge && Math.abs(u - 120) < 9) continue;
        const [x, z] = at(u, v);
        if (tryStand("pole", x, z, ns ? (v < 0 ? SOUTH : NORTH) : v < 0 ? WEST : EAST)) lamp(...at(u, v - Math.sign(v) * 0.9), "warm", 1.45, r() < 0.3, 4.7);
      }
      if (bridge) continue;
      for (const v of [-kerb, kerb]) if (r() < 0.7) { const u0 = from + 2 + r() * 20; for (let i = 0; i < 2 + Math.floor(r() * 4); i++) tryStand("rail", ...at(u0 + i * 2, v), ns ? EAST : SOUTH, {}, 0.02); }
      // Traffic on the left, until it stopped.
      for (let i = 0; i < Math.floor(r() * 3.1); i++) {
        const v = (r() < 0.5 ? 1 : -1) * (half - 0.7);
        const model = pick(r, ["sedan", "sedan", "kei", "kei", "van", "keitruck", "taxi", "truck", "sedanwreck", "vanwreck", "keiwreck", ...(r() < 0.35 ? (["bus"] as const) : [])] as const);
        const wreck = model.endsWith("wreck");
        park(model, ...at(from + 4 + r() * (to - from - 8), wreck ? v * (0.3 + r() * 0.7) : v), ns ? (v > 0 ? SOUTH : NORTH) : v > 0 ? WEST : EAST, r, wreck ? (r() - 0.5) * 0.24 : (r() - 0.5) * 0.05);
      }
      const back = (u: number, v: number, model: Model, more = {}) => tryStand(model, ...at(u, v), face(v), more);
      for (const e of [-1, 1]) {
        if (r() < 0.42) { const [u, v] = [from + r() * (to - from), e * 7.5]; if (back(u, v, "vending", { paint: pick(r, MACHINES) })) glow(...at(u, v - e * 1.1), "cold", 0.75); }
        if (r() < 0.3) { const u = from + 3 + r() * (to - from - 8); for (let i = 0; i < 2 + r() * 3; i++) tryStand("bicycle", ...at(u + i * 0.62, e * 6.9), ns ? SOUTH : EAST, { paint: pick(r, PAINTS), slant: (r() - 0.5) * 0.2 }, 0.02); }
        if (r() < 0.16) back(from + r() * (to - from), e * 7, "scooter", { paint: pick(r, PAINTS) });
        if (r() < 0.14) back(from + r() * (to - from), e * 7.4, "bench");
        if (r() < 0.12) back(from + r() * (to - from), e * 6.4, "postbox");
        if (r() < 0.08) { const u = from + r() * (to - from); if (back(u, e * 6.9, "phone")) glow(...at(u, e * 5.8), "cold", 0.6, r() < 0.5); }
        if (r() < 0.12) back(from + r() * (to - from), e * 5.2, "busstop");
        if (r() < 0.2) back(from + r() * (to - from), e * 7.5, "bags");
      }
      if (r() < 0.4) tryStand("stopsign", ...at(from + 0.4, s * 5.4), ns ? NORTH : WEST);
      tryStand("manhole", ...at(from + r() * (to - from), (r() - 0.5) * 3), 0, {}, 0);
      tryStand("drain", ...at(from + r() * (to - from), s * (half - 0.1)), ns ? EAST : SOUTH, {}, 0);
      if (r() < 0.12) for (let i = 0; i < 4; i++) tryStand("cone", ...at(mid + i * 1.3, -1.5 + r() * 3), 0, { slant: r() * 3 });
      // Two of the streets have trees.
      if ((ns && Math.abs(c) === 144) || (!ns && c === -96)) for (let u = from + 4; u < to; u += 8) plant(...at(u, -s * walk));
    }
  });
  // Signals at the bigger crossings, all stuck.
  for (const x of ROADS) for (const z of ROADS) {
    if ((x === 0 && z === 0) || closed.some((q) => x > q.x0 - 8 && x < q.x1 + 8 && z > q.z0 - 8 && z < q.z1 + 8) || r() < 0.5) continue;
    for (const [a, b, turn] of [[-5.2, -4.8, SOUTH], [5.2, 4.8, NORTH], [5, -5, WEST], [-5, 5, EAST]]) tryStand("signal", x + a, z + b, turn);
  }
}

const FAMILY = ["Aoki", "Kuroda", "Hinode", "Mizushima", "Sakaki", "Tanuki", "Hoshi", "Kitsune", "Fujita", "Nakamori", "Yanagi", "Umeda", "Kanzaki", "Asagiri", "Shiraishi", "Karasu", "Enoki", "Momiji", "Tsukumo", "Onda", "Hibiki", "Kasumi", "Izanami", "Nagare", "Botan", "Suzuran", "Akebono", "Hagi", "Ryuzaki", "Komorebi"];
const TRADE: Record<Use, string[]> = {
  store: ["Books", "Pharmacy", "Records", "Hardware", "Flowers", "Mart", "Antiques", "Cameras", "Tailor", "Stationery"], eat: ["Ramen", "Soba", "Curry", "Izakaya", "Coffee", "Bakery", "Yakitori", "Sushi"],
  arcade: ["Games", "Pachinko", "Karaoke"], office: ["Holdings", "Insurance", "Law Office", "Printing", "Trading Co.", "Accounting", "Press"], flats: ["Heights", "Mansion", "Terrace", "Court", "House", "Residence"],
  ward: ["Clinic", "Dental", "Animal Hospital"], depot: ["Garage", "Storage", "Workshop"], bath: ["Bath", "Hot Spring"],
};
const USES: Use[] = ["store", "store", "eat", "eat", "eat", "flats", "flats", "flats", "office", "office", "arcade", "ward", "depot", "bath"];
const names = new Set<string>();
export function title(use: Use, r: () => number) {
  for (;;) {
    const name = `${pick(r, FAMILY)} ${pick(r, TRADE[use])}`;
    if (!names.has(name)) { names.add(name); return name; }
  }
}

/** Ways to cut a block into plots, as shares of it: across, then down. Alleys of three metres run between them. */
const CUTS: [number, number, number, number][][] = [
  [[0, 0.5, 0, 0.5], [0.5, 1, 0, 0.5], [0, 0.5, 0.5, 1], [0.5, 1, 0.5, 1]],
  [[0, 1 / 3, 0, 1], [1 / 3, 2 / 3, 0, 1], [2 / 3, 1, 0, 1]],
  [[0, 1, 0, 0.5], [0, 1 / 3, 0.5, 1], [1 / 3, 2 / 3, 0.5, 1], [2 / 3, 1, 0.5, 1]],
  [[0, 0.5, 0, 1], [0.5, 1, 0, 1 / 3], [0.5, 1, 1 / 3, 2 / 3], [0.5, 1, 2 / 3, 1]],
  [[0, 1, 0, 0.62], [0, 0.5, 0.62, 1], [0.5, 1, 0.62, 1]],
  [[0, 0.5, 0, 0.4], [0.5, 1, 0, 0.6], [0, 0.5, 0.4, 1], [0.5, 1, 0.6, 1]],
];
const ALLEY = 3;
export function layBlock(i: number, j: number) {
  const r = dice(i * 911 + j * 6007 + 77);
  const [[x0, x1], [z0, z1]] = [blockAt(i), blockAt(j)];
  const cut = pick(r, CUTS);
  const [turned, mx, mz] = [r() < 0.5, r() < 0.5, r() < 0.5];
  const plots = cut.map(([a, b, c, d]): Plot => {
    let [u0, u1, v0, v1] = turned ? [c, d, a, b] : [a, b, c, d];
    if (mx) [u0, u1] = [1 - u1, 1 - u0];
    if (mz) [v0, v1] = [1 - v1, 1 - v0];
    const [w, h] = [x1 - x0 + ALLEY, z1 - z0 + ALLEY];
    return { x0: x0 + u0 * w, x1: x0 + u1 * w - ALLEY, z0: z0 + v0 * h, z1: z0 + v1 * h - ALLEY };
  });
  const middle = Math.max(Math.abs(i - 3.5), Math.abs(j - 3.5));
  plots.forEach((p, n) => {
    const outside = ([["n", p.z0 - z0], ["s", z1 - p.z1], ["w", p.x0 - x0], ["e", x1 - p.x1]] as [Side, number][]).sort((a, b) => a[1] - b[1]);
    const street = outside.filter(([, d]) => d < 0.5).map(([s]) => s);
    const alley = outside.filter(([, d]) => d >= 0.5).map(([s]) => s);
    const small = (p.x1 - p.x0) * (p.z1 - p.z0) < 150;
    if (small && r() < 0.14) return yard(p, r);
    const use = pick(r, small ? USES.filter((u) => u !== "office" && u !== "ward") : USES);
    const haunted = r() < 0.15;
    const first = pick(r, street.length ? street : alley);
    const second = pick(r, [...alley, ...street].filter((s) => s !== first));
    raise(p, {
      name: title(use, r), use, seed: i * 100 + j * 1000 + n + 5, sides: [first, second], haunt: haunted ? 0.7 + r() * 0.3 : undefined, dead: r() < 0.1,
      storeys: use === "depot" || use === "bath" ? 1 + Math.floor(r() * 2) : Math.max(2, Math.round((small ? 3 : 5) + r() * 4 - middle * 0.8)),
    });
  });
  zones.push({ name: "Back alley", x0, x1, z0, z1, indoors: false, haunt: 0.3, lives: { 3: 4, 4: 2, 2: 1 } });
  // What is left in the alleys.
  for (let k = 0; k < 9; k++) {
    const p = pick(r, plots);
    const side = pick(r, ["n", "s", "e", "w"] as const);
    const model = pick(r, ["bin", "bags", "bags", "cardboard", "crates", "tyres", "scooter"] as const);
    const [x, z, turn] = side === "n" || side === "s" ? [p.x0 + 1 + r() * (p.x1 - p.x0 - 2), side === "n" ? p.z0 - 0.7 : p.z1 + 0.7, side === "n" ? NORTH : SOUTH] : [side === "w" ? p.x0 - 0.7 : p.x1 + 0.7, p.z0 + 1 + r() * (p.z1 - p.z0 - 2), side === "w" ? WEST : EAST];
    if (x > x0 + 0.5 && x < x1 - 0.5 && z > z0 + 0.5 && z < z1 - 0.5) tryStand(model, x, z, turn, { paint: pick(r, PAINTS) });
  }
  for (const p of plots) if (p.x1 < x1 - 1 && r() < 0.6) lamp(p.x1 + 0.5, p.z0 + 2 + r() * (p.z1 - p.z0 - 4), r() < 0.2 ? "red" : "warm", 0.7, r() < 0.5, 2.6);
}

/** A plot nobody built on. */
function yard(p: Plot, r: () => number) {
  const [w, d] = [p.x1 - p.x0, p.z1 - p.z0];
  const kind = pick(r, ["cars", "green", "graves", "junk"] as const);
  grounds.push({ ...p, kind: kind === "green" || kind === "graves" ? "earth" : "lot" });
  zones.push({ name: { cars: "Coin parking", green: "Pocket park", graves: "Family graves", junk: "Empty plot" }[kind], ...p, indoors: false, haunt: kind === "graves" ? 0.8 : 0.3, lives: kind === "graves" ? { 1: 4, 0: 2, 2: 3 } : { 3: 4, 4: 3 } });
  const spot = (): [number, number] => [p.x0 + 0.8 + r() * (w - 1.6), p.z0 + 0.8 + r() * (d - 1.6)];
  if (kind === "cars") {
    for (let z = p.z0 + 1.6; z < p.z1 - 1; z += 2.9) if (r() < 0.7) park(pick(r, ["sedan", "kei", "van", "keitruck"] as const), p.x0 + 2.7, z, EAST, r);
    if (tryStand("vending", p.x1 - 0.7, p.z1 - 1, WEST, { paint: pick(r, MACHINES) })) glow(p.x1 - 1.8, p.z1 - 1, "cold", 0.75);
  } else if (kind === "graves") for (let x = p.x0 + 1.4; x < p.x1 - 1; x += 2.3) for (let z = p.z0 + 1.6; z < p.z1 - 1; z += 2.5) { if (r() < 0.75) tryBox("grave", x, z, 0.7, 0.5, 1.1 + r() * 0.5, 0.3); }
  else if (kind === "green") { for (let k = 0; k < 6; k++) plant(...spot()); tryStand("bench", p.x0 + w / 2, p.z0 + d / 2, SOUTH); }
  else for (let k = 0; k < 7; k++) tryStand(pick(r, ["crates", "tyres", "cardboard", "bags", "sedanwreck"] as const), ...spot(), pick(r, [SOUTH, EAST]), {}, 0.5);
  lamp(p.x0 + w / 2, p.z0 + d / 2 - 1.2, kind === "graves" ? "red" : "cold", 0.8, r() < 0.4, 2.8);
}

export function layBlocks() {
  // Houses first, so that nothing in the street ends up in front of a door.
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (!taken.has(`${i} ${j}`)) layBlock(i, j);
  layStreets();
  // Where nothing else came to stand, the bridges that fell are fenced off.
  for (const x of [-96, 96]) for (const z of [111, 129]) for (const dx of [-3, -1, 1, 3]) if (free(x + dx - 0.8, x + dx + 0.8, z - 0.3, z + 0.3)) tryStand("barrier", x + dx, z, SOUTH, { slant: dx * 0.03 });
  for (const x of [-96, 96]) for (const [z, y] of [[113.5, -0.7], [126.5, -0.7], [117, -1.6], [123.4, -1.75]]) decor.push({ shape: "slab", x0: x - 5, x1: x + 5, y0: y - 0.5, y1: y, z0: z - 1.4, z1: z + 1.5, tint: [0.24, 0.24, 0.27], big: true });
}
