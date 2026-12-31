// The middle of the city, laid out by hand: a crossing, nine buildings to walk into, a graveyard and back alleys.
import { box, build, CEILING, decor, EAST, glow, grid, grounds, lamp, NORTH, SOUTH, stand, WEST, zones, type Paint } from "./plan";

export function layDistrict() {
  // ---- North-east: the school, and a graveyard with a small shrine.
  build({ name: "Kurose Middle School", look: "school", x0: 9, x1: 39, z0: -40, z1: -22, storeys: 4, haunt: 0.8, doors: [{ side: "s", at: 24, wide: 3.4 }, { side: "w", at: -30, wide: 2.8 }, { side: "e", at: -30, wide: 2.8 }] },
    [["x", -32, 9, 39, 13, 22, 27, 35], ["x", -28, 9, 39, 14, 24, 34], ["z", 18, -40, -32], ["z", 30, -40, -32], ["z", 20, -28, -22], ["z", 28, -28, -22]],
    { 1: 4, 0: 3, 2: 2 });
  for (const [x0, n] of [[11.2, 3], [20.6, 4], [32.6, 3]] as const) grid(Array.from({ length: n }, (_, i) => x0 + i * 2.3), [-38, -36, -34.2], (x, z, i) => { if (i % 5 !== 3) box("desk", x, z, 0.9, 0.6, 0.75); });
  grid([10.5, 11.5, 12.5], [-23], (x, z) => box("locker", x, z, 0.9, 0.5, 1.9));
  grid([31.5, 33.5, 35.5], [-24.6], (x, z) => box("table", x, z, 1.2, 1.6, 0.8));
  for (const x of [18, 30]) box("locker", x, -28.5, 2.6, 0.45, 1.9);
  for (const [x, z, s] of [[14, -36, 0], [24, -36, 1], [35, -36, 0], [14, -30, 0], [24, -30, 1], [34, -30, 0], [14, -25, 1], [24, -25, 0], [34, -25, 0]]) lamp(x, z, "cold", 0.75, !!s);

  zones.push({ name: "The Hill of Names", x0: 9, x1: 40, z0: -19, z1: -7, indoors: false, haunt: 1, lives: { 0: 3, 1: 4, 3: 1 } });
  grid([12, 14.6, 17.2, 27, 29.6, 32.2, 34.8, 37.4], [-17.4, -14.6, -9.4], (x, z, i) => { if (i % 7 !== 4) box("grave", x + ((i * 37) % 5) * 0.08, z, 0.7, 0.5, 1.1 + (i % 3) * 0.25); });
  for (const x of [20.4, 23.6]) box("post", x, -7.4, 0.45, 0.45, 2.4);
  box("crate", 22, -17.6, 2.4, 1.8, 2.2);
  // The gate, and the roof of the small shrine.
  decor.push({ shape: "slab", x0: 19.4, x1: 24.6, y0: 4.3, y1: 4.65, z0: -7.6, z1: -7.2, tint: [0.46, 0.06, 0.06] }, { shape: "slab", x0: 20, x1: 24, y0: 3.5, y1: 3.72, z0: -7.6, z1: -7.2, tint: [0.46, 0.06, 0.06] });
  decor.push({ shape: "roof", x: 22, y: 2.2, z: -17.6, w: 3.3, d: 2.7, h: 1.2, tint: [0.1, 0.09, 0.12] });
  grounds.push({ x0: 8.4, x1: 41, z0: -19.6, z1: -6.6, kind: "earth" });
  lamp(20, -12, "red", 0.9, true, 1.4); lamp(24, -12, "red", 0.9, false, 1.4); lamp(33, -12, "red", 0.6, true, 1.4); lamp(13.5, -12, "red", 0.6, false, 1.4);

  // ---- North-west: the hospital nobody closed, a corner shop, an arcade.
  build({ name: "Saint Orihara Hospital", look: "hospital", x0: -39, x1: -9, z0: -40, z1: -20, storeys: 5, haunt: 1, doors: [{ side: "s", at: -24, wide: 3.6 }, { side: "e", at: -30, wide: 2.8 }] },
    [["x", -32, -39, -9, -35, -27, -19, -12], ["x", -28, -39, -9, -34, -24, -14], ["z", -31, -40, -32], ["z", -23, -40, -32], ["z", -15, -40, -32], ["z", -30, -28, -20], ["z", -18, -28, -20]],
    { 0: 4, 1: 4, 2: 2 });
  grid([-37.4, -33, -29.4, -25, -21.4, -17], [-38.4, -34.6], (x, z, i) => { if (i % 5 !== 2) box("bed", x, z, 1, 2, 0.75); });
  grid([-37.4, -35.8], [-22], (x, z) => box("locker", x, z, 0.9, 0.5, 1.9));
  box("counter", -24, -26, 4.4, 0.9, 1.05);
  grid([-28, -20.4], [-22.4], (x, z) => box("bench", x, z, 0.7, 2.6, 0.5));
  box("bed", -12, -25, 1, 2, 0.75); box("bed", -21, -30.9, 2, 0.9, 0.75); box("table", -34, -25, 2.2, 1, 0.9);
  for (const [x, z, s] of [[-35, -36, 0], [-27, -36, 1], [-19, -36, 0], [-12, -36, 1], [-36, -30, 1], [-24, -30, 0], [-13, -30, 1], [-34, -24, 0], [-24, -23, 1], [-13, -24, 0]]) lamp(x, z, "sick", 0.72, !!s);

  build({ name: "Night Owl Mart", look: "shop", x0: -20, x1: -7, z0: -16.5, z1: -7, storeys: 2, haunt: 0.15, doors: [{ side: "s", at: -11, wide: 2.8 }, { side: "w", at: -13, wide: 2.6 }] }, [], { 4: 5, 3: 3 });
  grid([-17.4, -14.6, -11.8], [-12.2], (x, z) => box("shelf", x, z, 0.8, 4, 1.8)); box("counter", -16, -8.6, 3.6, 0.8, 1.05); box("shelf", -13.5, -15.9, 11, 0.7, 2.1);
  lamp(-16, -11, "cold", 1.3); lamp(-10, -11, "cold", 1.3, true);
  build({ name: "Lucky Star Arcade", look: "shop", x0: -38, x1: -24, z0: -16.5, z1: -7, storeys: 3, haunt: 0.3, doors: [{ side: "s", at: -31, wide: 3 }, { side: "e", at: -12, wide: 2.6 }] }, [], { 3: 5, 4: 2, 2: 1 });
  grid([-36.4, -34.2, -32, -29.8, -27.6], [-15.6, -11.6], (x, z, i) => { if (i !== 7) box("machine", x, z, 1, 0.9, 1.75); });
  lamp(-34.5, -13.4, "neon", 1.1); lamp(-28, -13.4, "neon", 1.1, true); lamp(-31, -9, "neon", 0.8);

  // ---- South-east: an office that never closes, flats, a bar.
  build({ name: "Tachibana & Sons", look: "office", x0: 8, x1: 24, z0: 8, z1: 26, storeys: 7, haunt: 0.5, doors: [{ side: "w", at: 12, wide: 3 }, { side: "n", at: 16, wide: 3 }, { side: "e", at: 22, wide: 2.6 }] },
    [["x", 14.5, 8, 24, 11, 20.5], ["z", 18, 14.5, 26, 23]], { 2: 6, 3: 2 });
  grid([10.6, 13, 15.4], [17.4, 20.4, 23.6], (x, z, i) => { if (i !== 4) box("desk", x, z, 1.5, 0.75, 0.78); });
  box("counter", 14, 11, 0.8, 3.4, 1.05); box("table", 21, 18, 1.6, 3.2, 0.8); box("sofa", 21.5, 10, 2.6, 0.9, 0.8); box("locker", 23.4, 16, 0.6, 2.4, 1.9);
  for (const [x, z, s] of [[11, 11, 0], [19, 11, 0], [11, 18, 0], [15, 22, 1], [21, 20, 0]]) lamp(x, z, "cold", 0.95, !!s);
  build({ name: "Sunrise Heights", look: "flats", x0: 28, x1: 40, z0: 8, z1: 32, storeys: 6, haunt: 0.6, doors: [{ side: "n", at: 34, wide: 2.8 }, { side: "s", at: 34, wide: 2.8 }, { side: "w", at: 20, wide: 2.6 }] },
    [["z", 32.4, 8, 32, 12, 20, 28], ["z", 35.6, 8, 32, 11, 18, 25.5], ["x", 16, 28, 32.4], ["x", 24, 28, 32.4], ["x", 14.6, 35.6, 40], ["x", 22, 35.6, 40]], { 2: 5, 3: 3, 1: 1 });
  box("bed", 29, 9.6, 1, 2, 0.6); box("table", 30, 13.8, 1.2, 0.8, 0.45); box("bed", 29, 30.6, 1, 2, 0.6); box("sofa", 39.2, 16.6, 0.9, 2.2, 0.75); box("table", 38, 19.6, 1, 1, 0.45); box("bed", 39, 24, 1, 2, 0.6); box("counter", 38.6, 31.2, 2, 0.7, 0.95); box("locker", 39.4, 9.4, 0.6, 1.8, 1.9);
  for (const [x, z, s] of [[30, 12, 0], [30, 20, 1], [30, 28, 0], [34, 12, 0], [34, 20, 1], [34, 28, 0], [38, 11, 1], [38, 18, 0], [38, 27, 0]]) lamp(x, z, "warm", 0.7, !!s);
  build({ name: "Bar Yomosugara", look: "shop", x0: 8, x1: 24, z0: 30, z1: 40, storeys: 2, haunt: 0.25, doors: [{ side: "w", at: 35, wide: 2.8 }, { side: "e", at: 34, wide: 2.6 }] }, [], { 4: 4, 3: 4 });
  box("counter", 16, 32.6, 9, 0.8, 1.05); box("shelf", 16, 30.7, 10, 0.5, 2.1); grid([12, 16, 20], [37], (x, z) => box("table", x, z, 1.5, 1.2, 0.8));
  lamp(12, 35, "warm", 1.2); lamp(20, 35, "warm", 1.2);

  // ---- South-west: the last station, and a bath house under water.
  build({ name: "Yomi Station", look: "station", x0: -40, x1: -9, z0: 9, z1: 27, storeys: 2, haunt: 0.85, doors: [{ side: "e", at: 14, wide: 4 }, { side: "n", at: -18, wide: 3.4 }, { side: "s", at: -12.6, wide: 3 }] },
    [["z", -16, 9, 27, 13, 18.5]], { 1: 6, 0: 2, 2: 2 });
  box("train", -28.5, 24.2, 22, 2.7, 3.3); grid([-36, -30, -24, -19], [19.6], (x, z) => box("pillar", x, z, 0.7, 0.7, CEILING)); grid([-33, -27], [15], (x, z) => box("bench", x, z, 2.8, 0.7, 0.5));
  box("counter", -12.4, 21, 4.4, 0.9, 1.05); stand("vending", -21, 9.62, SOUTH, { paint: [0.4, 0.05, 0.05] }); stand("vending", -22.4, 9.62, SOUTH, { paint: [0.42, 0.45, 0.48] }); glow(-21.7, 10.6, "cold", 0.55); grid([-18.6, -18.6], [17.2, 21.4], (x, z) => box("pillar", x, z, 0.4, 1.2, 1.1));
  for (const [x, z, s] of [[-12.5, 13, 0], [-12.5, 23, 1], [-20, 14, 0], [-27, 14, 1], [-35, 14, 0], [-22, 21, 1], [-31, 21, 0], [-37.5, 21, 1]]) lamp(x, z, "sick", 0.8, !!s);
  build({ name: "Moon Bath", look: "bath", x0: -36, x1: -12, z0: 31, z1: 41, storeys: 1, haunt: 1, pool: [-30, -17, 34.4, 39.6], doors: [{ side: "e", at: 36, wide: 2.8 }, { side: "n", at: -30, wide: 2.8 }] },
    [["z", -14.8, 31, 41, 36], ["z", -32, 31, 41, 33.5]], { 0: 5, 1: 2 });
  box("tub", -23.5, 33.6, 9, 0.35, 0.35); box("locker", -35.3, 37.5, 0.6, 3.4, 1.9); grid([-28, -20], [37], (x, z) => box("pillar", x, z, 0.6, 0.6, CEILING));
  lamp(-18, 36, "sick", 0.8, true); lamp(-27, 36, "sick", 0.8); lamp(-34, 34, "sick", 0.6, true); lamp(-13.4, 36, "warm", 0.5);

  // ---- The streets.
  for (const [name, x0, x1, z0, z1] of [["Kagami Avenue", -4, 4, -42, -7], ["Kagami Avenue", -4, 4, 7, 42], ["Tsuji Crossing", -7, 7, -4, 4], ["Ebisu Street", -42, -8, -3.6, 3.6], ["Ebisu Street", 8, 42, -3.6, 3.6]] as const)
    zones.push({ name, x0, x1, z0, z1, indoors: false, haunt: 0, lives: { 4: 6, 3: 4 } });
  zones.push({ name: "Back alley", x0: -8, x1: -6, z0: 6, z1: 42, indoors: false, haunt: 0.3, lives: { 3: 4, 4: 2 } }, { name: "Back alley", x0: 25, x1: 27, z0: 6, z1: 42, indoors: false, haunt: 0.3, lives: { 3: 4, 2: 1 } });
  for (const [x, z] of [[-6, -20], [6, -34], [6, -6], [-6, 7], [6, 28], [-6, 30], [-22, -5.6], [-38, 5.6], [24, -5.6], [38, 5.6], [-6, -38], [6, 41]]) { stand("pole", x, z, x < 0 ? SOUTH : NORTH); lamp(x + (x < 0 ? 0.9 : -0.9), z, "warm", 1.5, (x * 7 + z) % 3 === 0, 4.7); }
  // People drive on the left here, or did.
  stand("taxi", 3.3, -13, SOUTH, { paint: [0.5, 0.35, 0.03], lit: true }); glow(3.3, -9.2, "warm", 0.8);
  stand("sedanwreck", -3.2, -27, NORTH, { paint: [0.26, 0.27, 0.3], slant: 0.09 });
  stand("kei", 3.5, 18, SOUTH, { paint: [0.26, 0.42, 0.44], slant: -0.02 });
  stand("truck", -3.3, 35, NORTH, { paint: [0.07, 0.13, 0.27] });
  stand("sedan", 3.45, 32, SOUTH, { paint: [0.05, 0.055, 0.075] });
  stand("keiwreck", 1.9, -36.5, NORTH, { paint: [0.45, 0.4, 0.3], slant: 0.13 });
  stand("bus", -14.5, 2.75, WEST, { paint: [0.5, 0.45, 0.33], lit: true }); glow(-20.4, 2.6, "warm", 0.7, true);
  stand("van", -31, -3.1, EAST, { paint: [0.5, 0.5, 0.48], slant: 0.02 });
  stand("keitruck", 19, 3.2, WEST, { paint: [0.52, 0.52, 0.5] });
  stand("vanwreck", 33, -3, EAST, { paint: [0.2, 0.25, 0.3], slant: -0.08 });
  stand("sedan", 29.4, 3.2, WEST, { paint: [0.3, 0.035, 0.04], slant: 0.02 });
  // The crossing: lights nobody obeys any more.
  stand("signal", -5.2, -4.8, SOUTH); stand("signal", 5.2, 4.8, NORTH); stand("signal", 5, -5, WEST); stand("signal", -5, 5, EAST);
  for (const z of [-9, -11, 9.4, 18, 20, 22, 24]) stand("rail", -4.75, z, EAST, { y: 0 });
  for (const z of [-10, -12, -26, -28, 9.4, 16, 23, 25]) stand("rail", 4.75, z, WEST);
  for (const x of [-9, -13, -15, 9, 12, 14, 16, 28, 30]) stand("rail", x, -4.25, SOUTH);
  for (const x of [9, 11, 24, 26]) stand("rail", x, 4.25, NORTH);
  for (const [x, z, turn, red] of [[-6.4, -14, EAST, 1], [7.4, 21, WEST, 0], [-8.4, 28.6, EAST, 1], [24.62, 37, EAST, 0], [7.4, 19.7, WEST, 1]] as const) { stand("vending", x, z, turn, { paint: red ? [0.4, 0.05, 0.05] : [0.42, 0.45, 0.48] }); glow(x + Math.sin(turn) * 1.1, z, "cold", 0.75); }
  for (const [x, z, turn] of [[-7.6, -18.2, SOUTH], [25.4, 12, EAST], [-8, 40.6, NORTH], [7, 5.9, SOUTH], [-21.8, -14.6, SOUTH]] as const) stand("bin", x, z, turn);
  for (const [x, z, turn] of [[-6.6, -21.6, EAST], [6.6, 26.4, WEST], [25, 23.6, EAST], [-22.8, -8.4, EAST], [-9.9, 40.5, SOUTH], [27.2, 27, WEST]] as const) stand("bags", x, z, turn);
  stand("cardboard", 41.4, -26, WEST); stand("cardboard", -8.1, 31.2, EAST); stand("tyres", -41.6, 20, EAST); stand("tyres", 41.4, 36, WEST); stand("crates", 24.6, 31.6, EAST); stand("crates", 26.4, 29.4, SOUTH); stand("crates", 7.4, 38.9, WEST);
  stand("phone", -16.6, -6, SOUTH); glow(-16.6, -4.9, "cold", 0.6, true); stand("postbox", -13.9, -6.3, SOUTH); stand("busstop", -20.6, 4.8, NORTH); stand("bench", -13.4, 8.45, NORTH); stand("bench", 14, -6.2, SOUTH);
  for (const [i, x] of [29, 29.62, 30.2, 30.9].entries()) stand("bicycle", x, 6.8, WEST, { paint: ([[0.3, 0.32, 0.33], [0.33, 0.05, 0.05], [0.08, 0.2, 0.16], [0.42, 0.4, 0.33]] as Paint[])[i], slant: [0.04, -0.05, 0.02, 0.1][i] });
  stand("bicycle", 13, -21.4, SOUTH, { paint: [0.12, 0.18, 0.32] }); stand("bicycle", 16, -21.3, NORTH, { paint: [0.4, 0.4, 0.38], slant: 0.05 });
  stand("scooter", 7.3, 32.4, WEST, { paint: [0.4, 0.4, 0.38] }); stand("scooter", 11, 7.2, SOUTH, { paint: [0.1, 0.12, 0.14] });
  stand("standsign", 6.9, 36.9, SOUTH); glow(6.7, 36.9, "warm", 0.6); stand("cafe", 6.5, 40.6, EAST);
  stand("barrier", 1.9, -33.4, SOUTH, { slant: 0.05 }); stand("barrier", -2.2, -23.4, SOUTH, { slant: -0.07 });
  for (const [x, z] of [[-3.9, -23.6], [-1.2, -29.8], [0.3, -34.2], [3.7, -34], [36.3, -1.9], [36.6, -3.6], [29.9, -1.7]]) stand("cone", x, z, SOUTH, { slant: x });
  stand("stopsign", -8.4, 5.4, EAST); stand("stopsign", 25.4, 5.2, SOUTH); stand("stopsign", 7.6, -5, WEST);
  for (const [x, z] of [[0.9, -10], [-1.1, 22], [-25, 0.7], [25, -0.8], [0.4, 38], [-7.4, 25]]) stand("manhole", x, z);
  for (const [x, z, turn] of [[4.15, -20, EAST], [-4.15, 12, EAST], [-36, 3.65, SOUTH], [14.5, 3.65, SOUTH], [-26, -3.65, SOUTH], [4.15, 28, EAST]] as const) stand("drain", x, z, turn);
  // On the walls: what the back of a building looks like.
  for (const [x, z, turn, y] of [[-20.33, -9, WEST, 1.3], [-23.67, -9, EAST, 1.3], [-23.67, -15, EAST, 1.3], [24.33, 12.4, EAST, 1.3], [24.33, 15, EAST, 1.3], [24.33, 18, EAST, 3.95], [24.33, 12, EAST, 3.95], [24.33, 24, EAST, 7.15], [24.33, 14, EAST, 7.15],
    [27.67, 12, WEST, 3.95], [27.67, 16, WEST, 3.95], [27.67, 24, WEST, 1.3], [27.67, 26, WEST, 7.15], [27.67, 30, WEST, 3.95], [24.33, 39, EAST, 1.3], [-6.67, -9, EAST, 3.95], [-8.67, -24, EAST, 3.95], [-8.67, -36, EAST, 7.15], [7.67, 24, WEST, 3.95], [7.67, 12, WEST, 7.15], [-8.67, 21, EAST, 1.3]] as const) stand("aircon", x, z, turn, { y });
  for (const [x, z, turn] of [[24.2, 10.2, EAST], [27.8, 14.2, WEST], [-20.2, -15.2, WEST], [-6.8, -7.9, EAST], [7.8, 39.4, WEST]] as const) stand("meters", x, z, turn, { y: 1.1 });
  stand("shutter", 7.82, 16.6, WEST); stand("shutter", -35, -6.8, SOUTH); stand("shutter", 24.18, 9.4 + 9.6, EAST); stand("shutter", -6.82, -11.4, EAST);
  for (const [x, z, turn] of [[7.83, 33.2, WEST], [7.83, 36.8, WEST], [-11.83, 34.2, EAST], [-11.83, 37.8, EAST]] as const) { stand("lantern", x, z, turn, { y: 1.95 }); glow(x + Math.sin(turn) * 0.6, z, "red", 0.4); }
  stand("plants", 37.2, 7.5, NORTH); stand("plants", 7.5, 14.4, WEST); stand("plants", 27.5, 18, WEST); stand("plants", -11.4, 32.6, EAST);
  lamp(-22, -14.4, "red", 0.7, true, 2.6); lamp(26, 18, "warm", 0.7, true, 2.6); lamp(-7.6, 22, "warm", 0.7, false, 2.6); lamp(-25, 29, "warm", 0.6, true, 2.6);
}
