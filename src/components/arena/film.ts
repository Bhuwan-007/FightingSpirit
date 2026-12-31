// The camera work of a filmed technique: a list of shots, each a place, something to look at and a lens, in metres seen
// from the caster (ahead, to their side, up). Shots only ever cut; within one the camera creeps.
import * as THREE from "three";
import { coverBetween, heightAt, inCity, type Prop } from "@/game/terrain";

/** Seconds: the wind-up, held while everything else waits; the stroke; the aftermath, in real time. */
export const FILM = { wind: 3.5, stroke: 1.4, land: 3.1, miss: 0.9, open: 5.4, clash: 4.8, won: 2.6 };
/** When, in the opening of a domain, the world goes black and when the place rises out of it. */
export const OPEN_BEATS = { swallow: 1.35, rise: 2.5 };

/** When two domains meet: the first owner's face, the other's, and then both places at once. */
export const CLASH_BEATS = { answer: 1.15, meet: 2.3 };
/** What a fighter does while a domain is being filmed: seen at all, and holding the sign. */
export function posing(film: { part: Part; t: number; side: 0 | 1 } | null, side: 0 | 1) {
  if (film?.part === "open") return { shown: film.side === side, sign: film.side === side, front: film.side === side };
  if (film?.part !== "clash") return { shown: true, sign: false, front: false };
  const alone = film.t < CLASH_BEATS.answer ? (film.side === 0 ? 1 : 0) : film.t < CLASH_BEATS.meet ? film.side : null;
  return { shown: alone === null || alone === side, sign: true, front: false };
}

type Spot = [ahead: number, side: number, up: number];
export interface Stage {
  /** feet of the caster and of the opponent */
  me: THREE.Vector3;
  foe: THREE.Vector3;
  facing: number;
  /** the caster's face, and the tip of the brush */
  face: THREE.Vector3;
  tip: THREE.Vector3;
  /** the opponent's face, and how much further off the camera stays from each face: some are very large */
  glare: THREE.Vector3;
  size: { face: number; glare: number };
}
type Mark = "me" | "foe" | "face" | "tip" | "glare";
interface Shot {
  from: number;
  /** what the places are measured from */
  at?: Mark;
  eye: [Spot, Spot];
  aim: [Spot, Spot];
  /** what the camera looks at, if not measured from the same */
  on?: Mark;
  fov: [number, number];
  roll?: number;
  shake?: number;
}

const WIND: Shot[] = [
  // The brush scrapes the road, huge, with the caster behind it.
  { from: 0, at: "tip", on: "me", eye: [[-1.15, -0.55, 0.16], [-0.8, -0.7, 0.2]], aim: [[0.1, 0, 0.62], [0.2, 0, 0.72]], fov: [46, 42], roll: 0.09 },
  // Eyes, lit from below.
  { from: 0.8, at: "face", eye: [[1.15, 0.42, -0.2], [0.98, 0.34, -0.16]], aim: [[0, 0.02, 0.0], [0, 0.02, 0.02]], fov: [27, 25], roll: -0.06 },
  // The ring is written.
  { from: 1.5, eye: [[3.3, 1.7, 1.9], [2.7, -1.2, 0.5]], aim: [[0, 0, 0.55], [0, 0, 0.85]], fov: [47, 52], roll: 0.05 },
  // Up it goes.
  { from: 142 / 60, eye: [[-1.0, 2.5, 0.2], [-1.7, 2.9, 0.18]], aim: [[0, 0, 1.45], [-0.75, 0, 2.05]], fov: [58, 66], roll: -0.08, shake: 0.012 },
  // What the other one sees.
  { from: 3.02, at: "foe", on: "me", eye: [[1.15, 0.62, 1.42], [0.95, 0.6, 1.45]], aim: [[0, 0, 1.55], [0, 0, 1.75]], fov: [40, 37], shake: 0.02 },
];
const STROKE: Shot[] = [
  { from: 0, eye: [[1.7, 4.9, 0.55], [2.3, 4.5, 0.42]], aim: [[0.9, 0, 1.45], [1.7, 0, 0.95]], fov: [58, 56], roll: -0.04, shake: 0.02 },
];
const LAND: Shot[] = [
  { from: 0, at: "foe", eye: [[2.7, 1.7, 0.35], [3.5, 1.9, 0.4]], aim: [[0.3, 0, 1.45], [1.0, 0, 1.6]], fov: [56, 60], roll: 0.13, shake: 0.09 },
  { from: 0.75, on: "foe", eye: [[-2.1, 1.15, 0.42], [-1.8, 1.25, 0.5]], aim: [[0, 0, 1.0], [0, 0, 0.9]], fov: [44, 41], roll: -0.05, shake: 0.03 },
  { from: 1.85, eye: [[3.6, 6.6, 2.0], [4.2, 7.4, 2.7]], aim: [[3.6, 0, 0.7], [4.2, 0, 0.6]], fov: [54, 56] },
];
const MISS: Shot[] = [{ from: 0, eye: [[-2.4, 1.2, 0.9], [-2.6, 1.3, 1.1]], aim: [[4, 0, 0.7], [4, 0, 0.7]], fov: [50, 50], shake: 0.05 }];
const OPEN: Shot[] = [
  // The hand sign, and the eyes over it.
  { from: 0, at: "face", eye: [[1.25, 0.34, -0.12], [1.0, 0.26, -0.1]], aim: [[0, 0.02, -0.08], [0, 0.02, -0.06]], fov: [31, 28], roll: -0.05 },
  // Alone in the black, while the water runs out from under them.
  { from: OPEN_BEATS.swallow, eye: [[4.6, 1.6, 2.9], [5.2, 1.3, 1.9]], aim: [[0, 0, 0.7], [0, 0, 1.0]], fov: [50, 50], roll: 0.05 },
  // The gate comes up behind them.
  { from: OPEN_BEATS.rise, eye: [[4.0, 1.25, 0.32], [6.0, 0.8, 0.36]], aim: [[0, 0.9, 1.9], [0, 1.5, 3.7]], fov: [56, 64], shake: 0.035 },
];
// Both stand three metres from the middle, and the camera looks along the border from the open side.
const CLASH: Shot[] = [
  { from: 0, at: "glare", eye: [[-1.3, 0.3, -0.14], [-1.02, 0.24, -0.1]], aim: [[0, 0.02, -0.04], [0, 0.02, -0.02]], fov: [32, 28], roll: 0.06 },
  { from: CLASH_BEATS.answer, at: "face", eye: [[1.3, 0.3, -0.14], [1.02, 0.24, -0.1]], aim: [[0, 0.02, -0.04], [0, 0.02, -0.02]], fov: [32, 28], roll: -0.06 },
  { from: CLASH_BEATS.meet, eye: [[3, 6.6, 0.5], [3, 10.6, 0.9]], aim: [[3, 0, 2.1], [3, 0, 3.4]], fov: [62, 58], shake: 0.09 },
];
const WON: Shot[] = [{ from: 0, eye: [[3, 9.6, 1.0], [3, 10.8, 0.8]], aim: [[3, 0, 3.0], [3, 0, 3.6]], fov: [58, 60], shake: 0.06 }];
const SHOTS = { wind: [WIND, FILM.wind], stroke: [STROKE, 0.5], land: [LAND, FILM.land], miss: [MISS, FILM.miss], open: [OPEN, FILM.open], clash: [CLASH, FILM.clash], won: [WON, FILM.won] } as const;
export type Part = keyof typeof SHOTS;

const place = (s: Stage, k: Mark = "me", [ahead, side, up]: Spot, way: number, out: THREE.Vector3) => {
  const [n, c] = [Math.sin(s.facing), Math.cos(s.facing)];
  return out.copy(s[k]).add(new THREE.Vector3(n * ahead + c * side * way, up, c * ahead - n * side * way));
};
const mix = (a: Spot, b: Spot, u: number): Spot => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * u) as Spot;

/** Which side of the line to film from: the one with nothing standing in the way. */
export function openSide(s: Stage, props: Prop[]): 1 | -1 {
  const at = new THREE.Vector3();
  const cost = (way: 1 | -1) => [WIND, STROKE, LAND].flat().reduce((sum, shot) => {
    place(s, shot.at, shot.eye[1], way, at);
    const wall = inCity() ? (coverBetween([], s.me, at) ? 3 : 0) : Math.max(0, at.z - 13.2, -13 - at.z) * 3;
    return sum + wall + props.reduce((n, p) => n + (p.hp > 0 && Math.hypot(at.x - p.x, at.z - p.z) < p.r + 0.7 ? 2 : 0), 0);
  }, 0);
  return cost(1) <= cost(-1) ? 1 : -1;
}

/** Puts the camera where the film wants it, `t` seconds into a part. */
export function direct(camera: THREE.PerspectiveCamera, part: Part, t: number, s: Stage, way: 1 | -1, calm: boolean) {
  const [shots, end] = SHOTS[part];
  const i = Math.max(0, shots.findLastIndex((x) => t >= x.from));
  const shot = shots[i];
  const u = Math.min(1, (t - shot.from) / ((shots[i + 1]?.from ?? end) - shot.from));
  const k = shot.at === "face" || shot.at === "glare" ? s.size[shot.at] : 1;
  const eye = place(s, shot.at, mix(...shot.eye, u).map((v) => v * k) as Spot, way, camera.position);
  eye.z = Math.max(-13.1, Math.min(13.6, eye.z));
  eye.y = Math.max(eye.y, heightAt(eye.x, eye.z) + 0.14);
  const aim = place(s, shot.on ?? shot.at, mix(...shot.aim, u), way, new THREE.Vector3());
  camera.lookAt(aim);
  if (!calm) {
    camera.rotateZ((shot.roll ?? 0) * way);
    const jolt = (shot.shake ?? 0) * (part === "wind" ? u : 1 - u * 0.6);
    camera.position.x += Math.sin(t * 71) * jolt;
    camera.position.y += Math.sin(t * 93 + 1) * jolt;
  }
  camera.fov = shot.fov[0] + (shot.fov[1] - shot.fov[0]) * u;
  camera.updateProjectionMatrix();
}
