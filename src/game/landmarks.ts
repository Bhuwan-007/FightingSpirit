// The places people in this city would tell you to meet at. Laid out by hand.
import { blockAt, closed, park, plant, taken } from "./blocks";
import { raise } from "./houses";
import { box, build, CEILING, decor, dice, EAST, glow, grid, grounds, HALF, HILL, lamp, NORTH, SOUTH, tryBox, tryStand, wall, WEST, zones, type Paint } from "./plan";

const CONCRETE: Paint = [0.25, 0.25, 0.28];
const RED: Paint = [0.46, 0.06, 0.06];
const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tint: Paint, big = true, glow = 0) => void decor.push({ shape: "slab", x0, x1, y0, y1, z0, z1, tint, big, glow });
const beam = (a: [number, number, number], b: [number, number, number], r: number, tint: Paint, big = true, glow = 0) => void decor.push({ shape: "beam", a, b, r, tint, big, glow });
const own = (...blocks: [number, number][]) => blocks.forEach(([i, j]) => taken.add(`${i} ${j}`));

export function layLandmarks() {
  own([3, 3], [4, 3], [3, 4], [4, 4]);
  hill();
  expressway();
  river();
  station();
  arcade();
  hospital();
  theatre();
  store();
  parks();
  docks();
  site();
}

/** The shrine at the top of the hill in the north-east, a stair under red gates, and cedars all round. */
function hill() {
  own([6, 0], [7, 0], [6, 1], [7, 1]);
  closed.push({ x0: 101.5, x1: HALF, z0: -HALF, z1: -101.5 });
  const { x, z, top } = HILL;
  zones.push({ name: "Kuroyama Shrine", x0: x - 12, x1: x + 12, z0: z - 12, z1: z + 12, indoors: false, haunt: 1, lives: { 0: 7, 1: 5 } });
  zones.push({ name: "The Cedar Slope", x0: 104, x1: 181, z0: -181, z1: -105, indoors: false, haunt: 0.6, lives: { 1: 4, 2: 5, 3: 2 } });
  // The hall: open at the front, dark inside.
  for (const [a, b] of [[-5, -8.4], [5, -8.4], [-5, -3], [5, -3], [-1.9, -3], [1.9, -3]]) box("post", x + a, z + b, 0.4, 0.4, 2.4);
  box("crate", x, z - 7.6, 3.4, 1.4, 1.5);
  box("crate", x, z - 1.6, 1.7, 0.7, 0.8);
  slab(x - 6, x + 6, top, top + 0.16, z - 9.2, z - 2.2, [0.22, 0.15, 0.11]);
  slab(x - 5.2, x + 5.2, top, top + 3.6, z - 9.1, z - 8.8, [0.2, 0.12, 0.09]);
  slab(x - 5.4, x + 5.4, top + 3.9, top + 4.4, z - 8.9, z - 2.6, RED);
  decor.push({ shape: "roof", x, y: top + 4.4, z: z - 5.7, w: 16, d: 11.5, h: 3.6, tint: [0.085, 0.08, 0.11], big: true });
  lamp(x - 3.4, z - 5.6, "red", 1, true, 2.8);
  lamp(x + 3.4, z - 5.6, "red", 1, false, 2.8);
  for (const [a, b] of [[-3, 5], [3, 5], [-3, 11], [3, 11], [-9, 2], [9, 2]]) { box("grave", x + a, z + b, 0.6, 0.6, 1.5); lamp(x + a, z + b + 0.7, "warm", 0.75, a < 0, 1.3); }
  // Gate after gate, up from the road.
  for (let i = 0; i < 11; i++) {
    const gz = -104.6 - i * 2.55;
    for (const s of [-1, 1]) box("post", x + s * 2.6, gz, 0.4, 0.4, 2.4);
    const y = Math.max(0, HILL.top * ((t) => t * t * (3 - 2 * t))(Math.min(1, Math.max(0, (HILL.foot - Math.abs(gz - z)) / (HILL.foot - HILL.flat)))));
    slab(x - 3.5, x + 3.5, y + 4.3, y + 4.65, gz - 0.22, gz + 0.22, i % 4 ? RED : [0.08, 0.07, 0.09]);
    slab(x - 2.9, x + 2.9, y + 3.5, y + 3.72, gz - 0.13, gz + 0.13, RED);
    if (i % 3 === 1) lamp(x + (i % 2 ? 3.4 : -3.4), gz + 1.2, "red", 0.9, i === 4, 1.4);
  }
  const r = dice(88);
  for (let n = 0; n < 420; n++) {
    const [tx, tz] = [103.5 + r() * 78, -181.5 + r() * 78];
    if (Math.hypot(tx - x, tz - z) < 15 || (Math.abs(tx - x) < 4.6 && tz > z)) continue;
    if (r() < 0.85) plant(tx, tz);
    else tryBox("rock", tx, tz, 0.8 + r(), 0.8 + r() * 0.8, 0.7 + r() * 0.5, 0.4);
  }
  for (const [a, b] of [[-30, 30], [30, 32], [-34, -6], [33, -20], [0, -30]]) lamp(x + a, z + b, "cold", 0.6, a > 0, 2.8);
}

/** An expressway on pillars over the third street from the west. */
function expressway() {
  for (let i = 0; i < 8; i++) {
    const [a, b] = [Math.max(-HALF, (i - 4) * 48), Math.min(HALF, (i - 3) * 48)];
    slab(-102.4, -89.6, 8.2, 9.1, a, b, [0.19, 0.19, 0.22]);
    for (const x of [-102.4, -89.9]) slab(x, x + 0.3, 9.1, 10.1, a, b, CONCRETE);
    for (const z of [a + 12, a + 36]) {
      if (z > b - 2 || Math.abs(z - 120) < 10 || Math.abs(z - 24) < 5) continue;
      box("pillar", -96, z, 1.4, 1.4, CEILING);
      slab(-96.7, -95.3, CEILING, 7.4, z - 0.7, z + 0.7, [0.34, 0.35, 0.36]);
      slab(-101, -91, 7.4, 8.2, z - 0.8, z + 0.8, CONCRETE);
    }
  }
}

/** A river in a concrete bed, with a walk on either side. Two of its bridges have fallen. */
function river() {
  own(...Array.from({ length: 8 }, (_, i): [number, number] => [i, 6]));
  const BRIDGES = [-144, -48, 0, 48, 144];
  const ends = [-HALF - 2, ...BRIDGES.flatMap((x) => [x - 5.7, x + 5.7]), HALF + 2];
  const r = dice(501);
  for (let k = 0; k < ends.length; k += 2) wall({ kind: "water", x0: ends[k], x1: ends[k + 1], z0: 112, z1: 128, h: 30 });
  for (let i = 0; i < 8; i++) {
    const [x0, x1] = [Math.max(-HALF, (i - 4) * 48 + 5), Math.min(HALF, (i - 3) * 48 - 5)];
    for (const [n, s] of [[0, 1], [1, -1]]) {
      const z = n ? 133.5 : 106.5;
      zones.push({ name: "Nagare River Walk", x0: x0 + 1, x1: x1 - 1, z0: z - 4.5, z1: z + 4.5, indoors: false, haunt: 0.3, lives: { 3: 4, 4: 3, 2: 2 } });
      grounds.push({ x0, x1, z0: n ? 128 : 100.6, z1: n ? 139.4 : 112, kind: "plaza" });
      for (let x = x0 + 3; x < x1 - 2; x += 6.5) plant(x, z - s * 3.6 + r());
      for (let x = x0 + 6; x < x1 - 4; x += 12) { tryStand("bench", x, z + s * 3.2, s > 0 ? SOUTH : NORTH); if (r() < 0.8) lamp(x + 3, z + s * 3.6, "warm", 0.9, r() < 0.4, 2.8); }
      if (r() < 0.6) { const x = x0 + 8 + r() * 20; if (tryStand("vending", x, z - s * 4.6, s > 0 ? SOUTH : NORTH, { paint: [0.4, 0.05, 0.05] })) glow(x, z - s * 3.4, "cold", 0.75); }
      if (r() < 0.5) tryBox("crate", x0 + 6 + r() * 24, z, 1.6, 1.2, 1.1, 0.5);
    }
  }
}

/** Kagami Central: two platforms, five trains that will not leave. */
function station() {
  own([5, 2], [6, 2]);
  closed.push({ x0: 53, x1: 139, z0: -91.4, z1: -52.6 });
  const [x0, x1, z0, z1] = [56, 136, -88, -56];
  grounds.push({ x0: 53, x1: 139, z0: -91.4, z1: -52.6, kind: "plaza" });
  build({ name: "Kagami Central Station", look: "station", x0, x1, z0, z1, storeys: 3, haunt: 0.9, doors: [{ side: "s", at: 96, wide: 5 }, { side: "s", at: 70, wide: 3.6 }, { side: "s", at: 122, wide: 3.6 }, { side: "n", at: 82, wide: 3.4 }, { side: "n", at: 112, wide: 3.4 }, { side: "e", at: -61, wide: 3.4 }, { side: "w", at: -61, wide: 3.4 }] },
    [["z", 66, z0, z1, -84, -75, -61], ["z", 126, z0, z1, -84, -75, -61]], { 1: 6, 0: 5, 2: 3 });
  for (const x of [84, 109]) box("train", x, -80.6, 21, 2.7, 3.3);
  for (const x of [79, 103, 118.6]) box("train", x, -72.2, x > 110 ? 8 : 21, 2.7, 3.3);
  grid([70, 78, 86, 94, 102, 110, 118], [-76.4], (x, z) => { tryBox("pillar", x, z, 0.8, 0.8, CEILING, 0.2); });
  grid([74, 90, 106], [-76.4], (x, z) => { tryBox("bench", x, z, 2.6, 0.7, 0.5, 0.2); });
  grid(Array.from({ length: 12 }, (_, i) => 85 + i * 2), [-66], (x, z) => { tryBox("pillar", x, z, 0.4, 1.4, 1.1, 0.05); });
  grid([72, 80, 88, 104, 112, 120], [-60], (x, z) => { tryBox("pillar", x, z, 0.8, 0.8, CEILING, 0.2); });
  tryBox("counter", 76, -57.6, 6, 0.9, 1.05); tryBox("counter", 113, -57.6, 6, 0.9, 1.05);
  grid([58.5, 61], [-80, -70, -66], (x, z) => { tryBox("locker", x, z, 1.8, 0.5, 1.9, 0.3); });
  grid([130, 133], [-80, -70], (x, z) => { tryBox("table", x, z, 1.3, 1.2, 0.8, 0.4); });
  for (const x of [86, 107]) { if (tryStand("vending", x, -56.7, NORTH, { paint: [0.4, 0.05, 0.05] })) glow(x, -58, "cold", 0.7); }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) lamp(60 + i * 9, -84.3 + j * 8, "sick", 0.85, (i * 5 + j * 3) % 4 === 0);
  // The clock over the main door has stopped.
  slab(93.4, 98.6, 5.2, 9.4, -55.8, -55.4, [0.1, 0.1, 0.13]); decor.push({ shape: "beam", a: [96, 7.3, -55.5], b: [96, 7.3, -55.25], r: 1.6, tint: [0.75, 0.72, 0.55], glow: 1, big: true });
  beam([96, 7.3, -55.2], [96, 8.6, -55.2], 0.06, [0.02, 0.02, 0.03]); beam([96, 7.3, -55.2], [96.75, 7, -55.2], 0.08, [0.02, 0.02, 0.03]);
  const r = dice(33);
  for (const x of [60, 64, 78, 84, 108, 114, 128, 132]) if (r() < 0.8) park(r() < 0.7 ? "taxi" : "sedan", x, -53.9 + 0.6, r() < 0.5 ? EAST : WEST, r);
}

/** Akari Shopping Street: twelve small shops along a covered lane, still lit. */
function arcade() {
  own([1, 4], [2, 4]);
  const NAMES = ["Goto Croquettes", "Akari Books", "Star Pachinko", "Maruya Tea", "Hotei Toys", "Kame Noodles", "Nishiki Kimono", "Tarot Yomi", "Sweets Usagi", "Oden Matsu", "Sato Watches", "Kissa Mocha"];
  const USES = ["eat", "store", "arcade", "eat", "store", "eat", "store", "store", "eat", "eat", "store", "eat"] as const;
  let n = 0;
  for (const i of [1, 2]) {
    const [x0, x1] = blockAt(i);
    for (const south of [false, true]) for (let k = 0; k < 3; k++, n++) {
      const w = (x1 - x0) / 3;
      raise({ x0: x0 + k * w + 0.2, x1: x0 + (k + 1) * w - 0.2, z0: south ? 27.2 : 8, z1: south ? 40 : 20.8 }, { name: NAMES[n], use: USES[n], seed: 700 + n, storeys: 2, sides: south ? ["n", "s"] : ["s", "n"], haunt: n === 7 ? 0.95 : 0.15 });
    }
    zones.push({ name: "Akari Shopping Street", x0: x0 - 3, x1: x1 + 3, z0: 21, z1: 27, indoors: false, haunt: 0.2, lives: { 4: 6, 3: 5, 2: 1 } });
    grounds.push({ x0: x0 - 3, x1: x1 + 3, z0: 20.8, z1: 27.2, kind: "plaza" });
    for (let k = 0; k <= 7; k++) {
      const x = x0 + (k * (x1 - x0)) / 7;
      for (const [a, b] of [[[x, 4.6, 20.9], [x, 6.6, 22.4]], [[x, 6.6, 22.4], [x, 7.3, 24]], [[x, 7.3, 24], [x, 6.6, 25.6]], [[x, 6.6, 25.6], [x, 4.6, 27.1]]] as [[number, number, number], [number, number, number]][]) beam(a, b, 0.09, [0.3, 0.32, 0.36]);
      if (k < 7) lamp(x + 2.3, 24, k % 2 ? "warm" : "red", k % 2 ? 1.15 : 0.8, k === 3, 3.9);
    }
    for (const z of [22.4, 24, 25.6]) beam([x0, z === 24 ? 7.3 : 6.6, z], [x1, z === 24 ? 7.3 : 6.6, z], 0.05, [0.3, 0.32, 0.36]);
    for (const x of [x0 - 1, x1 + 1]) { slab(x - 0.12, x + 0.12, 4.5, 5.6, 21, 27, [0.75, 0.32, 0.1], true, 0.9); for (const z of [21.1, 26.9]) beam([x, 0, z], [x, 4.6, z], 0.12, [0.3, 0.32, 0.36]); }
    tryStand("bicycle", x0 + 5, 21.6, SOUTH); tryStand("cafe", x0 + 21, 26.4, SOUTH); tryStand("crates", x0 + 13, 26.6, NORTH); tryStand("plants", x0 + 27, 21.5, SOUTH);
  }
}

function hospital() {
  own([1, 1]);
  raise({ x0: -136, x1: -104, z0: -136, z1: -104 }, { name: "Kagami General Hospital", use: "ward", seed: 41, storeys: 8, haunt: 1, lives: { 0: 6, 1: 5, 2: 3 }, sides: ["s", "e", "w", "n"], wide: 2.8 });
}

/** Rows of seats in front of a stage where something still performs. */
function theatre() {
  own([3, 1]);
  build({ name: "Akane Theatre", look: "flats", x0: -40, x1: -8, z0: -136, z1: -104, storeys: 4, haunt: 1, doors: [{ side: "s", at: -24, wide: 4 }, { side: "e", at: -108, wide: 2.8 }, { side: "w", at: -120, wide: 2.8 }, { side: "n", at: -12, wide: 2.8 }] },
    [["x", -111.5, -40, -8, -34, -24, -14]], { 0: 6, 1: 4 });
  box("crate", -25, -132.6, 21, 4.4, 1);
  for (let z = -126.4; z < -114; z += 2.1) for (const x of [-33, -24, -15]) tryBox("bench", x, z, 6.6, 0.7, 0.5, 0.05);
  tryBox("counter", -31, -106.4, 4, 0.9, 1.05); tryBox("sofa", -18, -110.4, 2.6, 0.8, 0.8);
  for (const [x, z, s] of [[-32, -131, 0], [-24, -131, 1], [-16, -131, 0], [-30, -121, 1], [-18, -121, 1]]) lamp(x, z, "red", 0.95, !!s);
  for (const x of [-34, -24, -14]) lamp(x, -107.6, "warm", 0.9, x === -14);
}

function store() {
  own([2, 5]);
  build({ name: "Hoshina Department Store", look: "shop", x0: -88, x1: -56, z0: 56, z1: 88, storeys: 9, haunt: 0.7, doors: [{ side: "s", at: -72, wide: 4 }, { side: "n", at: -72, wide: 4 }, { side: "e", at: 72, wide: 3.4 }, { side: "w", at: 72, wide: 3.4 }] }, [], { 2: 5, 1: 5, 0: 2, 3: 2 });
  grid([-83, -77.4, -66.6, -61], [61.5, 82.5], (x, z) => { tryBox("shelf", x, z, 0.9, 6, 1.8, 0.3); });
  grid([-80, -64], [66, 78], (x, z) => { box("pillar", x, z, 0.9, 0.9, CEILING); });
  grid([-84, -78, -66, -60], [72], (x, z) => { tryBox("counter", x, z + (x % 4 ? 2.6 : -2.6), 3, 0.9, 1.05, 0.3); });
  grid([-72], [68, 76], (x, z) => { tryBox("sofa", x, z, 2.6, 0.9, 0.8, 0.3); });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) lamp(-84 + i * 8, 60 + j * 8, i % 2 ? "neon" : "cold", 0.9, (i + j) % 3 === 0);
}

/** A park with a pond, and a car park nobody came back to. */
function parks() {
  own([5, 5], [4, 5]);
  const r = dice(619);
  grounds.push({ x0: 53, x1: 91, z0: 53, z1: 91, kind: "earth" });
  zones.push({ name: "Mizuki Park", x0: 55, x1: 89, z0: 55, z1: 89, indoors: false, haunt: 0.6, lives: { 2: 5, 3: 4, 1: 2, 0: 1 } });
  wall({ kind: "water", x0: 64, x1: 80, z0: 64, z1: 76, h: 30 });
  grounds.push({ x0: 64, x1: 80, z0: 64, z1: 76, kind: "pond" });
  for (let k = 0; k < 30; k++) { const s = k % 4, u = r(); box("rock", s < 2 ? 64 + u * 16 : s === 2 ? 63.8 : 80.2, s < 2 ? (s ? 76.2 : 63.8) : 64 + u * 12, 0.6 + r() * 0.6, 0.6 + r() * 0.5, 0.35 + r() * 0.4); }
  for (let k = 0; k < 44; k++) plant(55 + r() * 34, 55 + r() * 34);
  for (const [x, z] of [[72, 61], [72, 79], [60, 70], [84, 70]]) tryStand("bench", x, z, z < 65 ? SOUTH : NORTH);
  for (const [x, z, s] of [[60, 60, 0], [84, 60, 1], [60, 82, 1], [84, 82, 0], [72, 62, 0], [72, 78, 0]]) lamp(x, z, "cold", 1, !!s, 3);
  // Swings.
  for (const x of [82, 87]) for (const z of [86, 88.4]) beam([x, 0, z], [x, 2.4, 87.2], 0.06, [0.4, 0.12, 0.1], false);
  beam([82, 2.4, 87.2], [87, 2.4, 87.2], 0.06, [0.4, 0.12, 0.1], false);
  for (const x of [83.4, 85.6]) { slab(x - 0.3, x + 0.3, 0.5, 0.56, 87, 87.4, [0.25, 0.16, 0.1], false); for (const s of [-0.28, 0.28]) beam([x + s, 0.55, 87.2], [x + s, 2.4, 87.2], 0.015, [0.3, 0.3, 0.32], false); }

  grounds.push({ x0: 5, x1: 43, z0: 53, z1: 91, kind: "lot" });
  zones.push({ name: "Long Stay Parking", x0: 7, x1: 41, z0: 55, z1: 89, indoors: false, haunt: 0.5, lives: { 3: 4, 2: 4, 4: 3 } });
  for (const [z, turn] of [[58, SOUTH], [68.4, NORTH], [73.6, SOUTH], [84.6, NORTH]]) for (let x = 9; x < 40; x += 3.05) if (r() < 0.55) park((["sedan", "kei", "van", "keitruck", "sedan", "sedanwreck"] as const)[Math.floor(r() * 6)], x, z, turn, r, (r() - 0.5) * 0.06);
  for (const [x, z, s] of [[12, 63, 0], [24, 63, 1], [36, 63, 0], [12, 79, 1], [24, 79, 0], [36, 79, 1]]) { box("post", x, z, 0.24, 0.24, 2.4); lamp(x, z + 0.4, "cold", 1.2, !!s, 4.5); }
}

/** Warehouses by the southern veil. */
function docks() {
  own([2, 7], [3, 7], [4, 7]);
  [2, 3, 4].forEach((i, n) => {
    const [x0, x1] = blockAt(i);
    raise({ x0, x1, z0: 152, z1: 170 }, { name: `Dock Warehouse No. ${n + 1}`, use: "depot", seed: 811 + n, storeys: 3, haunt: n === 1 ? 1 : 0.5, sides: ["n", "s", n % 2 ? "w" : "e"], wide: 3.4 });
    zones.push({ name: "Container Yard", x0, x1, z0: 172, z1: 181, indoors: false, haunt: 0.4, lives: { 3: 4, 2: 4, 1: 1 } });
    grounds.push({ x0: x0 - 3, x1: x1 + 3, z0: 170.2, z1: 184, kind: "lot" });
    for (let x = x0 + 4; x < x1 - 3; x += 8.6) { if (tryBox("crate", x, 176.6, 6.2, 2.4, 2.4, 0.4) && x % 2 < 1.2) slab(x - 3.1, x + 3.1, 2.4, 4.8, 175.4, 177.8, [0.36, 0.13, 0.1]); }
    for (const x of [x0 + 9, x0 + 24]) lamp(x, 173, "cold", 1, x > 0, 4.4);
  });
}

/** A tower that stopped at its third floor. */
function site() {
  own([7, 4]);
  const [[x0, x1], r] = [blockAt(7), dice(912)];
  grounds.push({ x0: 149, x1: HALF, z0: 5, z1: 43, kind: "earth" });
  zones.push({ name: "The Halted Tower", x0, x1, z0: 9, z1: 39, indoors: false, haunt: 0.8, lives: { 1: 5, 2: 4, 0: 2 } });
  for (let x = x0 + 3; x < x1; x += 5.8) for (const z of [12, 18, 24, 30]) {
    box("pillar", x, z, 0.7, 0.7, CEILING);
    slab(x - 0.35, x + 0.35, CEILING, z < 20 ? 14 : 10.5, z - 0.35, z + 0.35, CONCRETE);
  }
  for (const [y, z1] of [[CEILING, 30.6], [7.1, 24.6], [10.4, 18.6]]) slab(x0 + 2, x1 - 1, y, y + 0.3, 11, z1, [0.2, 0.2, 0.23]);
  beam([178, 0, 36], [178, 27, 36], 0.4, [0.5, 0.33, 0.06]); beam([184, 26, 36], [152, 27.4, 20], 0.28, [0.5, 0.33, 0.06]); beam([156, 27, 22], [156, 13, 22], 0.04, [0.05, 0.05, 0.06]);
  box("post", 178, 36, 0.9, 0.9, 2.4);
  for (let k = 0; k < 16; k++) tryStand((["crates", "tyres", "barrier", "cone", "bags"] as const)[k % 5], x0 + 1 + r() * (x1 - x0 - 2), 9 + r() * 30, [SOUTH, EAST][k % 2], {}, 0.4);
  park("truck", x0 + 7, 36.4, EAST, r);
  for (const [x, z, s] of [[158, 15, 1], [172, 15, 0], [158, 27, 0], [172, 27, 1], [166, 36, 0]]) lamp(x, z, "warm", 0.95, !!s, 3);
}
