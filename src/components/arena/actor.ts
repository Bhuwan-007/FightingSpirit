// Turns an exported fighter into something the arena can draw and drive:
// one toon-shaded body plus one ink outline, and an actor that follows the fight tick by tick.
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { attackOf, BLAST, DIVE_FLY, DIVE_ROLL, GUARD_STEP, JUMP_RISE, JUMP_WIND, TPS, WALL_TICKS, type Move } from "@/game/sim";
import { heightAt, TERRACE_HEIGHT, TERRACE_Z } from "@/game/terrain";
import type { Voice } from "@/game/look";
import { auraMaterial } from "./energy";
import { air, LAMP_GLSL } from "./light";
import { Feet, Fold, Grip, Joins, levelHead, Palms, UP, type BLOWS } from "./body";
import type { FighterDef, Gait, GaitName, Style } from "./fighters";
import { LOOSE, Sway } from "./sway";

export interface Model {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

const OPEN_WATER = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
OPEN_WATER.needsUpdate = true;

const LIGHT = new THREE.Vector3(0.42, 0.9, 0.72).normalize();

const VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 tint;
attribute vec3 shade;
attribute vec3 glint;
attribute float mood;
attribute float glow;
uniform float face;
varying float vGlow;
varying vec3 vTint;
varying vec3 vShade;
varying vec3 vGlint;
varying vec3 vN;
varying vec3 vWorld;
void main() {
  vTint = tint;
  vShade = shade;
  vGlint = glint;
  vGlow = glow;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vN = mat3(modelMatrix) * objectNormal;
  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  // Only one expression is drawn; the others are folded away outside the picture.
  if (mood > -0.5 && abs(mood - face) > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 light;
uniform float flash;
uniform float ghost;
uniform vec3 ghostTint;
varying vec3 vTint;
varying vec3 vShade;
varying vec3 vGlint;
varying vec3 vN;
varying vec3 vWorld;
uniform float inked;
uniform vec3 uRim;
uniform vec3 uEye;
varying float vGlow;
${LAMP_GLSL.replace(/unshaded\(at, uLamp\[i\]\)/g, "1.0")}
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  float sun = dot(n, light);
  float lit = step(0.3, sun);
  vec3 c = mix(mix(vShade, vTint, lit), vGlint, step(0.91, sun));
  c = mix(c, ghostTint * mix(0.45, 1.0, lit), ghost);
  c *= uNight;
  // Flames paint their side of the body in flat steps, and the cold street edges the other.
  for (int i = 0; i < 2; i++) {
    vec3 to = uLamp[i] - vWorld;
    float near = reachOf(to);
    float face_ = dot(n, normalize(to));
    c += (vTint + 0.05) * uHeat[i] * near * (0.10 + 0.38 * step(0.12, face_) + 0.34 * step(0.62, face_)) * inked;
  }
  float edge = 1.0 - abs(dot(n, normalize(cameraPosition - vWorld)));
  c += uRim * step(0.66, edge) * step(-0.25, n.y) * inked * (0.35 + vTint);
  c += (uEye + vTint * dot(uEye, vec3(0.5))) * vGlow;
  c = mix(c, vec3(1.0), flash);
  gl_FragColor = vec4(c, mix(1.0, 0.72, ghost));
  #include <colorspace_fragment>
}`;

// The same body drawn upside down under the floor, visible only where a puddle lies.
const MIRROR_VERTEX = VERTEX.replace("varying vec3 vN;", "varying vec3 vN;\nvarying vec3 vAt;").replace(
  "gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);",
  `vAt = (modelMatrix * vec4(transformed, 1.0)).xyz * vec3(1.0, -1.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);`,
);
const MIRROR_FRAGMENT = /* glsl */ `
uniform vec3 light;
uniform float flash;
uniform float ghost;
uniform vec3 ghostTint;
uniform sampler2D uWet;
uniform mat4 projectionMatrix;
uniform vec3 uNight;
uniform vec3 uLamp[2];
uniform vec3 uHeat[2];
varying vec3 vTint;
varying vec3 vShade;
varying vec3 vGlint;
varying vec3 vN;
varying vec3 vAt;
void main() {
  // Where the line of sight crosses the floor.
  vec3 d = vAt - cameraPosition;
  vec3 p = cameraPosition + d * (cameraPosition.y / max(0.001, cameraPosition.y - vAt.y));
  float water = smoothstep(0.5, 0.62, texture2D(uWet, p.xz / 26.0 + 0.5).r);
  if (water < 0.05 || length(p.xz) > 12.5 || p.z < -5.5) discard;
  vec3 c = mix(vShade, vTint, step(0.3, dot(normalize(vN), light)));
  c = mix(c, ghostTint, ghost * 0.7) * vec3(0.72, 0.82, 0.95) * uNight;
  for (int i = 0; i < 2; i++) { vec3 to = uLamp[i] - vAt * vec3(1.0, -1.0, 1.0); c += vTint * uHeat[i] / (1.0 + dot(to, to) * 0.13) * 0.4; }
  c = mix(c, vec3(1.0), flash);
  vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
  gl_FragDepth = clip.z / clip.w * 0.5 + 0.5 - 0.00012 + length(d) * 0.000002;
  gl_FragColor = vec4(c, water * 0.82);
  #include <colorspace_fragment>
}`;

function fill(geometry: THREE.BufferGeometry, name: string, c: THREE.Color) {
  const n = geometry.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  geometry.setAttribute(name, new THREE.BufferAttribute(a, 3));
}

const cache = new WeakMap<THREE.Object3D, Map<string, { body: THREE.BufferGeometry; ink: THREE.BufferGeometry }>>();

/** Merges the model's many parts into two, storing each part's colours on its vertices. */
function geometries(source: THREE.Object3D, ember: FighterDef["ember"] | null, iris: string[]) {
  const key = ember ? "ember" : "plain";
  const known = cache.get(source)?.get(key);
  if (known) return known;
  const body: THREE.BufferGeometry[] = [];
  const ink: THREE.BufferGeometry[] = [];
  source.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    const g = new THREE.BufferGeometry();
    for (const a of ["position", "normal", "skinIndex", "skinWeight"]) g.setAttribute(a, o.geometry.attributes[a]);
    g.setIndex(o.geometry.index);
    let tint = m.color.clone();
    let shade = new THREE.Color().fromArray(m.userData.shade as number[]);
    const own = /#[0-9a-f]{6}/.exec(m.name)?.[0] ?? "";
    g.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(m.userData.mood !== undefined && iris.includes(own) ? 1 : 0), 1));
    const swap = ember ? ember[/#[0-9a-f]{6}/.exec(m.name)?.[0] ?? ""] : undefined;
    if (swap) {
      tint = new THREE.Color(swap[0]);
      shade = new THREE.Color(swap[1]);
    }
    fill(g, "tint", tint);
    fill(g, "shade", shade);
    // Metal has a third, brightest tone.
    const light = m.userData.light as number[] | undefined;
    fill(g, "glint", light ? (swap ? tint.clone().lerp(new THREE.Color("#ffffff"), 0.5) : new THREE.Color().fromArray(light)) : tint);
    const mood = new Float32Array(g.attributes.position.count).fill((m.userData.mood as number | undefined) ?? -1);
    g.setAttribute("mood", new THREE.BufferAttribute(mood, 1));
    (m.userData.kind === "outline" ? ink : body).push(g);
  });
  const made = { body: mergeGeometries(body), ink: mergeGeometries(ink) };
  if (!cache.has(source)) cache.set(source, new Map());
  cache.get(source)!.set(key, made);
  return made;
}

export interface Pose {
  move: Move | null;
  t: number;
  combo: number;
  facing: number;
  /** metres per second */
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  stunned: boolean;
  /** off the ground after being hit: "up" from a launcher, "away" from a blast */
  tossed: "up" | "away" | null;
  down: boolean;
  /** the clock runs backwards while time is being replayed */
  rewinding: boolean;
  /** metres to the opponent: the hands come up when they are close */
  gap: number;
}

const HIPS = 1.03;

/** Going faster takes longer steps as well as quicker ones. */
const stretch = (g: Gait, speed: number) => Math.max(0.45, Math.min(1.35, (speed / g.speed) ** 0.6));
const GAITS = /^(Walk|Run|RunIn|Sprint|StepF|StepS)$/;
/** Clips that blend into each other instead of being joined. */
const family = (clip: string) => (GAITS.test(clip) ? "gait" : clip);
const LOOPS = /^(Idle|Rest|gait)/;
/** The tucked body in a roll: half its length and height, and how far ahead of the feet its middle is. */
const BALL = { long: 0.44, high: 0.36, ahead: 0.16, from: 3, to: 16 };
/** A dive: how far the body has tipped over at each tick, meeting the ground hands first and rolling out. */
const DIVE_TIP: [number, number][] = [[0, 0], [4, 0.35], [10, 1.3], [16, 1.75], [DIVE_FLY, 2.35], [28, 4.1], [35, 6.1], [DIVE_FLY + DIVE_ROLL, Math.PI * 2]];
/** Leaning back this far puts the soles on a wall: its surface becomes the floor. */
const WALL_TIP = -1.15;
const FLIP_TICKS = 26;
const between = (keys: [number, number][], t: number) => {
  const i = keys.findIndex(([k]) => k > t);
  if (i <= 0) return i === 0 ? keys[0][1] : keys[keys.length - 1][1];
  const [[a, x], [b, y]] = [keys[i - 1], keys[i]];
  return x + ((y - x) * (t - a)) / (b - a);
};
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));
const ramp = (t: number, from: number, to: number) => Math.max(0, Math.min(1, (t - from) / (to - from)));
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The order the expressions were built in, see art/faces.py. */
const MOODS = ["calm", "shout", "pain", "shock", "focus", "out", "tired", "blink"] as const;
type Mood = (typeof MOODS)[number];

const CAST_TICKS = 46;
const FACE = new THREE.Vector3();

/** What being hit by each move looks like. */
function reaction(move: Move, combo: number, inAir: boolean): string {
  if (move === "launch") return "Launched";
  if (move === "air") return combo === BLAST ? "Flung" : combo === 2 ? "Spiked" : combo === 1 ? "AirHitB" : "AirHitA";
  if (inAir) return "AirHitA";
  if (move === "light") return combo === 0 ? "HitJab" : combo === 1 ? "HitCross" : "HitUpper";
  return "HitGut";
}
const FACES: Record<string, Mood> = { Launched: "shock", Flung: "shock", Recoil: "shock", Land: "tired" };
/** Which part of the body gives way to each reaction, and how much. */
const FOLDS: Record<string, [keyof typeof BLOWS, number, number]> = {
  HitJab: ["face", 0.8, 3], HitCross: ["face", 1.1, -7], HitUpper: ["chin", 1, 0], HitGut: ["gut", 0.75, 0], HitBack: ["body", 1.2, 0],
  Launched: ["chin", 1.2, 0], AirHitA: ["gut", 0.9, 0], AirHitB: ["body", 1.1, 6], Flung: ["gut", 1.3, 0], Spiked: ["gut", 1.2, 0],
  Slam: ["ground", 1, 0], WallSlam: ["ground", 0.8, 0], Recoil: ["body", 0.8, 5],
};
const LEGS = /^(Root|Hips|Thigh|Shin|Foot|Toe)/;

export class FighterActor {
  readonly root = new THREE.Group();
  /** leans and flips the whole body around the hips */
  private tilt = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private weights = new Map<string, number>();
  private uniforms;
  private mirror: THREE.SkinnedMesh | null = null;
  private wet: THREE.Texture | null = null;
  readonly energy = new THREE.Color();
  private aura: THREE.SkinnedMesh | null = null;
  private power = { value: 0 };
  private fists: THREE.Object3D[] = [];
  /** turning parts, how fast they turn, and how they sit at rest */
  private wheels: { o: THREE.Object3D; rate: number; rest: THREE.Quaternion }[];
  private halo: THREE.Object3D | undefined;
  private grip: Grip | null;
  private sway: Sway;
  private joins: Joins;
  private feet: Feet;
  private palms: Palms;
  private fold: Fold;
  private head: THREE.Object3D;
  private spin = 0;
  /** how far through a stride, 0 to 1 */
  private stride = 0;
  /** hands up; drops again only once the opponent is well away, so it cannot flicker */
  private ready = false;
  /** the move on screen, to notice when a new one begins */
  private shown = "";
  private shownT = 0;
  private restart = false;
  /** speed last frame, and the smoothed push of speeding up, braking and turning */
  private was = new THREE.Vector3();
  private push = new THREE.Vector3();
  /** knees giving way on landing */
  private dip = 0;
  private dipV = 0;
  private flying = false;
  private drop = 0;
  /** a landing hard enough to need a hand on the ground */
  private heavyLanding = false;
  private airSwing = false;
  private idleT = 0;
  private downT = 0;
  /** the current reaction to a blow, and the way the body is turned while it plays */
  private hurt = { clip: "HitJab", t: 0, yaw: 0 };
  private wasTossed = false;
  private falling = 0;
  /** a short move that plays on after the fight has already freed the fighter */
  private after: { clip: string; t: number } | null = null;
  /** a clip of the whole body that a technique brings, and how many ticks into it */
  private act: { clip: string; t: number } | null = null;
  private voice: Voice | null = null;
  private castT = -1;
  private castWait = 0;
  private castW = 0;
  private squash = 0;
  private blinkT = 0;
  private style: Style;

  constructor(private def: FighterDef, model: Model, look: { ember: boolean; ghost: boolean; puddles?: THREE.Texture | null; technique: string | null; energy?: string }) {
    this.style = def.styles[look.technique ?? ""] ?? def.styles[""];
    const scene = clone(model.scene);
    const parts: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) parts.push(o);
    });
    const { body, ink } = geometries(model.scene, look.ember ? def.ember : null, def.iris);
    this.uniforms = {
      ...air,
      inked: { value: 1 },
      light: { value: LIGHT },
      flash: { value: 0 },
      uEye: { value: new THREE.Color(0, 0, 0) },
      face: { value: 0 },
      ghost: { value: look.ghost ? 1 : 0 },
      ghostTint: { value: new THREE.Color(look.ember ? "#ffd9a8" : "#b9fff2") },
    };
    const material = (side: THREE.Side, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, side, transparent: look.ghost });
    const first = parts[0];
    const add = (g: THREE.BufferGeometry, m: THREE.Material, shadow: boolean) => {
      const mesh = new THREE.SkinnedMesh(g, m);
      mesh.bind(first.skeleton, first.bindMatrix);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      first.parent!.add(mesh);
    };
    add(body, material(THREE.DoubleSide, this.uniforms), !look.ghost);
    add(ink, material(THREE.FrontSide, { ...this.uniforms, inked: { value: 0 }, flash: { value: 0 }, ghostTint: { value: new THREE.Color("#ffffff") } }), false);
    if (look.energy) {
      this.energy.set(look.energy);
      this.aura = new THREE.SkinnedMesh(body, auraMaterial(this.energy, this.power));
      this.aura.bind(first.skeleton, first.bindMatrix);
      this.aura.frustumCulled = false;
      this.aura.visible = false;
      first.parent!.add(this.aura);
      this.fists = [scene.getObjectByName("Fingers1_L") ?? scene.getObjectByName("Hand_L")!, scene.getObjectByName("Fingers1_R") ?? scene.getObjectByName("Hand_R")!];
    }
    if (look.puddles) {
      this.wet = look.puddles;
      this.mirror = new THREE.SkinnedMesh(body, new THREE.ShaderMaterial({
        vertexShader: MIRROR_VERTEX, fragmentShader: MIRROR_FRAGMENT, side: THREE.DoubleSide, transparent: true,
        uniforms: { ...this.uniforms, uWet: { value: look.puddles } },
      }));
      this.mirror.bind(first.skeleton, first.bindMatrix);
      this.mirror.frustumCulled = false;
      first.parent!.add(this.mirror);
    }
    for (const p of parts) p.removeFromParent();
    this.tilt.position.y = HIPS;
    scene.position.y -= HIPS;
    this.tilt.add(scene);
    this.root.add(this.tilt);

    this.halo = scene.getObjectByName("Halo");
    this.wheels = [{ o: this.halo, rate: 1 }, { o: scene.getObjectByName("Dial"), rate: 1.7 }]
      .flatMap(({ o, rate }) => (o ? [{ o, rate, rest: o.quaternion.clone() }] : []));

    this.sway = new Sway(scene);
    this.joins = new Joins(scene, LOOSE);
    this.feet = new Feet(scene, this.root);
    this.palms = new Palms(scene);
    this.grip = def.staff ? new Grip(scene, def.staff) : null;
    this.fold = new Fold(scene);
    this.head = scene.getObjectByName("Head")!;

    this.mixer = new THREE.AnimationMixer(scene);
    for (const source of model.animations) {
      // Casting only moves the upper body, so it works while running too.
      const cast = source.name.startsWith("Cast");
      const clip = new THREE.AnimationClip(source.name, source.duration, source.tracks.filter((k) => !LOOSE.test(k.name) && !(cast && LEGS.test(k.name))));
      const a = this.mixer.clipAction(clip);
      a.play();
      a.paused = true; // the fight decides the time, not the clock
      this.actions.set(clip.name, a);
      a.setEffectiveWeight(0);
      if (!clip.name.startsWith("Cast")) this.weights.set(clip.name, clip.name === this.style.idle ? 1 : 0);
    }
  }

  /** A blow lands on this fighter. `from` is the direction the attacker is in. */
  struck(move: Move, combo: number, from: number, facing: number, inAir: boolean) {
    const behind = Math.cos(from - facing) < -0.4;
    const clip = reaction(move, combo, inAir);
    const back = behind && clip.startsWith("Hit");
    this.hurt = { clip: back ? "HitBack" : clip, t: 0, yaw: back ? from + Math.PI : from };
    this.impact(0.85);
    this.give(clip, from);
  }

  /** The body meets the ground or a wall. */
  slammed() {
    this.hurt = { ...this.hurt, clip: this.falling < -4 ? "Slam" : "WallSlam", t: 0 };
    this.impact(0.6);
    this.give(this.hurt.clip, this.root.rotation.y);
  }

  /** The body folds around a blow that came from the direction `from`. */
  private give(clip: string, from: number) {
    this.restart = true;
    const f = FOLDS[clip];
    if (!f) return;
    const a = from + Math.PI - this.root.rotation.y;
    this.fold.hit(f[0], Math.sin(a), Math.cos(a), f[1], f[2]);
  }

  /** This fighter's attack was parried. */
  recoil(from: number) {
    this.hurt = { clip: "Recoil", t: 0, yaw: from };
    this.impact(0.5);
    this.give("Recoil", from);
  }

  /** A blow that did not stop this fighter's own swing. */
  impact(strength: number) {
    this.uniforms.flash.value = strength;
    this.squash = 1;
    this.after = null;
    this.castT = -1;
  }

  follow(clip: "ChaseHit" | "ParryWin") {
    this.after = { clip, t: 0 };
  }

  cast() {
    this.castWait = 60;
  }

  /** A technique takes over the whole body for a while; null hands it back. Returns whether this fighter knows the clip. */
  perform(clip: string, t: number): boolean;
  perform(clip: null): boolean;
  perform(clip: string | null, t = 0) {
    this.act = clip && this.actions.has(clip) ? { clip, t } : null;
    return !!this.act;
  }

  /** The tip of the brush and where its hair is bound, in the world. */
  brush(): { tip: THREE.Vector3; neck: THREE.Vector3 } | null {
    if (!this.grip || !this.def.paints) return null;
    const [tip, neck] = this.grip.brush();
    return { tip: tip.clone(), neck: neck.clone() };
  }

  /** Backwards from where the body faces: a hop that keeps the opponent in view, not a roll. */
  private hops(p: Pose) {
    return this.def.dodge !== "spin" && p.move === "dodge" && Math.cos(Math.atan2(p.vx, p.vz) - p.facing) < -0.5;
  }

  /** Which clip to show, and how many ticks into it. */
  private pick(p: Pose): [string, number] {
    if (p.down) return ["Down", this.downT];
    if (p.stunned) return [this.hurt.clip, this.hurt.t];
    if (this.act && !p.move) return [this.act.clip, this.act.t];
    if (p.move === "dodge") return [this.hops(p) ? "Hop" : "Dodge", p.t];
    if (p.move === "light") return this.airSwing ? ["Air1", (p.t * 10) / 8] : [`Light${p.combo + 1}`, p.t];
    if (p.move === "heavy") return [this.style.heavy, p.t];
    if (p.move === "launch") return ["Launch", p.t];
    if (p.move === "air") return [`Air${p.combo + 1}`, p.t];
    if (p.move === "chase") return ["Chase", p.t];
    if (p.move === "parry") return ["Parry", p.t];
    if (p.move === "dive" && this.def.dodge !== "roll") return ["Dive", p.t];
    if (p.move === "dive") return p.t < DIVE_FLY ? ["Dive", p.t] : ["Dodge", 4 + ((p.t - DIVE_FLY) * 17) / DIVE_ROLL];
    if (p.move === "vault") return ["Vault", p.t];
    if (p.move === "wall") return ["Sprint", (p.t * 39.6) / WALL_TICKS % this.def.gaits.Sprint.ticks];
    if (p.move === "jump" && p.t <= JUMP_WIND) return ["Jump", p.t];
    if (this.flying) {
      // The clip follows the arc: leaving the ground, the top, coming down.
      const way = p.vy / JUMP_RISE;
      const arc = way > 0 ? 18 - 8 * Math.min(1, way) : 18 + 12 * Math.min(1, -way);
      return ["Jump", p.move === "jump" ? Math.min(arc, p.t) : arc]; // the arms need time to swing up
    }
    if (this.after) return [this.after.clip, this.after.t];
    const gait = this.gait(p);
    if (p.move === "land" && (!gait || this.heavyLanding)) return [this.heavyLanding ? "Land" : "Touch", p.t];
    return gait ? [gait, this.stride * this.def.gaits[gait].ticks] : [this.ready ? this.style.idle : "Rest", this.idleT];
  }

  private gait(p: Pose): GaitName | null {
    const speed = Math.hypot(p.vx, p.vz);
    if (speed < 0.5) return null;
    const off = angle(Math.atan2(p.vx, p.vz) - p.facing);
    // With nobody near, the fighter always goes where they face; mid-turn the feet simply follow.
    const ahead = !this.ready || Math.abs(off) < 0.9;
    if (ahead && speed > 7.3) return "Sprint";
    if (ahead && speed > GUARD_STEP + 0.3) return this.ready ? "RunIn" : "Run";
    if (ahead && !this.ready) return "Walk";
    return Math.abs(Math.sin(off)) > 0.71 ? "StepS" : "StepF";
  }

  /** Guard steps in between ahead and sideways are a mix of both. Each plays backwards for the opposite way. */
  private steps(p: Pose): [string, number, number][] {
    const off = angle(Math.atan2(p.vx, p.vz) - p.facing);
    const [ahead, left] = [Math.cos(off), Math.sin(off)];
    const time = (way: number) => (way >= 0 ? this.stride : 1 - this.stride) * 24;
    return [["StepF", time(ahead), ahead * ahead], ["StepS", time(left), left * left]];
  }

  /** The mouth moves while a line is being said. */
  talk(voice: Voice | null) {
    this.voice = voice;
  }
  /** Writes down where the face is, for the camera. */
  face3(out: Float32Array) {
    this.head.getWorldPosition(FACE);
    FACE.addScaledVector(UP, 0.12).toArray(out);
  }

  private mood(p: Pose): Mood {
    if (this.voice) return this.voice === "whisper" ? "calm" : Math.floor(this.blinkT / 5) % 2 ? "shout" : this.voice === "shout" || this.voice === "cold" ? "focus" : "calm";
    if (p.down) return "out";
    if (this.act && !p.move && !p.stunned) return this.act.clip === "Stroke" && this.act.t > 14 && this.act.t < 50 ? "shout" : "focus";
    if (p.stunned) return FACES[this.hurt.clip] ?? "pain";
    const a = attackOf(p.move, p.combo);
    if (a) return p.t > a.windup - 5 && p.t < a.windup + a.active + 6 ? "shout" : "focus";
    if (p.move === "parry" || p.move === "dive" || p.move === "vault" || p.move === "wall" || this.castW > 0.3) return "focus";
    if (this.after) return "shout";
    if (this.blinkT < 7) return "blink";
    return p.hp < 30 ? "tired" : "calm";
  }

  /** dt is 0 while the fight is paused or frozen on a hit; real keeps running through a hit so the blow can be seen landing. */
  update(p: Pose, dt: number, real = dt) {
    const ticks = dt * TPS;
    if (this.mirror) this.mirror.visible = this.root.position.y < 0.1;
    // Coming down from the air without a hard landing.
    if (this.wasTossed && !p.tossed && p.stunned && !["Slam", "WallSlam"].includes(this.hurt.clip)) this.hurt = { ...this.hurt, clip: "Land", t: 0 };
    this.downT = p.down ? (this.downT || (this.wasTossed ? 16 : 0)) + ticks : 0;
    if (ticks > 0) {
      this.wasTossed = !!p.tossed;
      this.falling = p.vy;
    }
    this.hurt.t += ticks;
    if (this.after && (p.move || p.stunned || p.down || (this.after.t += ticks) > 18)) this.after = null;
    this.idleT = (this.idleT + ticks) % 96;
    this.blinkT = (this.blinkT + ticks) % 170;
    this.ready = p.gap < (this.ready ? 5.4 : 4.2);
    this.leave(p, dt);
    const speed = Math.hypot(p.vx, p.vz);
    const gait = this.gait(p);
    if (gait) this.stride = (this.stride + (dt * speed) / (this.def.gaits[gait].far * stretch(this.def.gaits[gait], speed))) % 1;
    else this.stride = 0.1; // sets off from the front foot
    this.uniforms.flash.value *= Math.exp(-26 * real);
    this.uniforms.face.value = MOODS.indexOf(this.mood(p));

    const [name, at] = this.pick(p);
    const kind = family(name);
    const calm = LOOPS.test(kind);
    const fresh = kind !== this.shown || this.restart || (!calm && at < this.shownT - 1);
    this.shown = kind;
    this.shownT = at;
    this.restart = false;
    const show = name.startsWith("Step") ? this.steps(p) : [[name, at, 1] as [string, number, number]];
    // Strides blend with each other; every other change starts at once and is joined on afterwards.
    const ease = fresh ? 1 : 1 - Math.exp(-9 * real);
    let total = 0;
    for (const [n, w] of this.weights) {
      const want = show.find((x) => x[0] === n)?.[2] ?? 0;
      let next = w + (want - w) * ease;
      if (want === 0 && next < 0.004) next = 0;
      this.weights.set(n, next);
      total += next;
    }
    // Every stride keeps the same beat, so they can be mixed.
    for (const [n, g] of Object.entries(this.def.gaits)) if (!n.startsWith("Step") || !name.startsWith("Step")) this.actions.get(n)!.time = (this.stride * g.ticks) / TPS;
    for (const [n, t] of show) {
      const a = this.actions.get(n)!;
      a.time = Math.min(t / TPS, a.getClip().duration);
    }
    for (const [n, w] of this.weights) this.actions.get(n)!.setEffectiveWeight(total > 0 ? w / total : n === name ? 1 : 0);
    this.playCast(p, ticks, real);
    this.joins.undo();
    this.mixer.update(0);
    this.joins.apply(fresh, p.stunned ? 42 : calm ? 13 : attackOf(p.move, p.combo) ? 32 : p.move === "jump" || p.move === "wall" ? 11 : 18, real);

    // A roll turns the body to face the way it travels (a spin keeps the opponent in view, a ram leads with the shoulder), and a blow turns it to face where it came from.
    const yaw = p.stunned ? this.hurt.yaw : p.move === "dodge" && this.def.dodge !== "spin" && !this.hops(p) && speed > 1 ? Math.atan2(p.vx, p.vz) : p.facing;
    const turn = angle(yaw - this.root.rotation.y) * (1 - Math.exp(-(calm ? 13 : 45) * real));
    this.root.rotation.y += calm ? clamp(turn, 15 * real) : turn;

    this.pose(p, dt, real);
    this.settle(p, gait, speed, dt, real);

    this.spin += dt * (p.rewinding ? -11 : 0.7);
    for (const w of this.wheels) w.o.quaternion.copy(w.rest).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.spin * w.rate));
    if (this.halo) {
      const size = this.halo.scale.x + ((p.down ? 0.001 : p.rewinding || this.castW > 0.3 ? 1.25 : 1) - this.halo.scale.x) * (1 - Math.exp(-10 * dt));
      this.halo.scale.setScalar(size);
    }
    const flying = p.tossed || this.flying || ["air", "chase", "dive", "vault", "wall"].includes(p.move ?? "");
    this.sway.update(this.tilt, dt, flying ? -1 : this.root.position.y + 0.03);
  }

  /** Notices leaving the ground and landing. */
  private leave(p: Pose, dt: number) {
    const floor = heightAt(this.root.position.x, this.root.position.z);
    const up = this.root.position.y > floor + 0.08;
    if (p.move !== "light") this.airSwing = false;
    else if (p.t <= 2 && up) this.airSwing = true;
    if (dt <= 0) return;
    const free = !p.stunned && !p.down && !p.tossed && (!p.move || p.move === "jump" || p.move === "light");
    if (this.flying && !up) {
      // The faster the fall, the deeper the knees bend.
      this.dipV -= Math.min(2.6, Math.abs(this.drop) * 0.27);
      this.heavyLanding = this.drop < -9.5;
    }
    this.flying = up && free;
    if (up) this.drop = p.vy;
    if (p.move !== "land" && !up) this.heavyLanding = false;
  }

  /** Everything the clips cannot know: the lean, the knees, the blow, and where the hands and feet really are. */
  private settle(p: Pose, gait: GaitName | null, speed: number, dt: number, real: number) {
    const root = this.root;
    const floor = heightAt(root.position.x, root.position.z);
    const airborne = this.flying || !!p.tossed || root.position.y > floor + 0.08;
    const acting = !!this.act && !p.move && !p.stunned && !p.down;
    const grounded = !acting && !airborne && !p.down && (!p.move || p.move === "land" || p.move === "parry" || (p.move === "jump" && p.t <= JUMP_WIND) || (!!attackOf(p.move, p.combo) && p.move !== "chase" && p.move !== "air"));

    // Leans into a turn, forward when setting off and back when braking.
    const steady = grounded && !p.stunned && (!p.move || p.move === "land");
    if (dt > 0) {
      const k = 1 - Math.exp(-9 * dt);
      const flat = new THREE.Vector3(p.vx, 0, p.vz);
      const a = flat.clone().sub(this.was).divideScalar(dt).clampLength(0, 45);
      this.was.copy(flat);
      if (!steady) a.set(0, 0, 0);
      this.push.lerp(a.applyAxisAngle(UP, -root.rotation.y), k);
    }
    const side = clamp(this.push.x * 0.017, 0.3);
    const fore = clamp(this.push.z * 0.009, 0.16);

    root.updateWorldMatrix(true, true);
    let sink = 0;
    if (grounded) {
      const g = gait && !(p.stunned || attackOf(p.move, p.combo)) ? this.def.gaits[gait] : null;
      const back = gait?.startsWith("Step") && Math.cos(angle(Math.atan2(p.vx, p.vz) - p.facing) - (gait === "StepS" ? Math.PI / 2 : 0)) < 0;
      const beat = back ? 1 - this.stride : this.stride;
      sink = this.feet.plan({
        on: true, floor: root.position.y, speed, dx: speed > 0.1 ? p.vx / speed : 0, dz: speed > 0.1 ? p.vz / speed : 0,
        stretch: g ? stretch(g, speed) : 1, down: g ? [beat < g.duty, (beat + 0.5) % 1 < g.duty] : null,
      }, dt);
    } else this.feet.release();

    // Knees: a spring that gives way on landing and pushes back up.
    for (let i = 0; i < 3; i++) {
      this.dipV += (-150 * this.dip - 17 * this.dipV) * (dt / 3);
      this.dip += this.dipV * (dt / 3);
    }
    this.dip = clamp(this.dip, 0.3);
    const tilt = this.tilt;
    tilt.position.y += (grounded ? Math.min(0.02, this.dip) : 0) - sink;
    // Tips over the feet, not around the middle.
    tilt.rotation.x += fore;
    tilt.rotation.z -= side;
    tilt.position.x += Math.sin(side) * HIPS * 0.75;
    tilt.position.z += Math.sin(fore) * HIPS * 0.75;
    tilt.position.addScaledVector(this.fold.shove, 1);
    tilt.updateMatrixWorld(true);

    const flight = p.tossed ? new THREE.Vector3(p.vx, p.vy * 0.5, p.vz).applyAxisAngle(UP, -root.rotation.y) : null;
    this.fold.update(root.quaternion, flight, real);
    levelHead(this.head, new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion), side * 0.65);
    if (grounded) this.feet.plant();
    if (this.grip) this.hold(p, this.grip, real, acting);
    else this.hands(p);
  }

  /** The left hand stays where the clip has it on the staff, and in a climb the staff stands on one spot of the ground. */
  private hold(p: Pose, grip: Grip, real: number, acting: boolean) {
    if (this.def.dodge === "ram") {
      // Too short a pole to stand on: the free hand takes the rail.
      const hold = p.move !== "vault" ? 0 : p.t < 8 ? ramp(p.t, 0, 6) : 1 - ramp(p.t, 15, 20);
      const yaw = this.root.rotation.y;
      this.palms.place([hold, 0], (_, side) => new THREE.Vector3(this.root.position.x - side * 0.3, TERRACE_HEIGHT + 0.1, TERRACE_Z - 0.06), new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)));
    } else if (p.move === "vault") {
      const yaw = this.root.rotation.y;
      grip.plant(ramp(p.t, 0, 4) * (1 - ramp(p.t, 14, 19)), () => {
        const x = this.root.position.x + Math.sin(yaw) * 0.25 - Math.cos(yaw) * 0.3;
        const z = this.root.position.z + Math.cos(yaw) * 0.25 + Math.sin(yaw) * 0.3;
        return new THREE.Vector3(x, heightAt(x, z), z);
      });
    } else grip.plant(0);
    // Sweeps and thrusts at arm's length; everything else keeps the full length.
    grip.choke(p.gap, this.root, !acting && !p.stunned && !p.down && (!p.move || (!!attackOf(p.move, p.combo) && p.move !== "chase")), real);
    grip.left(real);
  }

  private stood = [true, true];
  private pressed = "";
  /** Where weight has just come down hard enough to raise dust: a spot on the ground and how much. */
  stamps(p: Pose): [THREE.Vector3, number][] {
    if (!this.def.heavy) return [];
    const { x, z } = this.root.position;
    const out: [THREE.Vector3, number][] = [];
    const speed = Math.hypot(p.vx, p.vz);
    const held = this.feet.standing();
    held.forEach((at, i) => {
      if (at && !this.stood[i] && speed > 1) out.push([at, speed > 7 ? 0.9 : speed > 4 ? 0.65 : 0.4]);
      this.stood[i] = !!at;
    });
    const a = attackOf(p.move, p.combo);
    const beat = p.move === "dodge" ? (p.t >= 14 ? "ram2" : p.t >= 5 ? "ram1" : "") : p.move === "dive" ? (p.t >= DIVE_FLY ? "dive" : "") : p.move === "land" ? "land" : p.move === "heavy" && a && p.t >= a.windup ? "heavy" : "";
    if (beat && beat !== this.pressed) out.push([new THREE.Vector3(x, heightAt(x, z), z), beat === "heavy" || beat === "dive" ? 1.3 : beat === "land" ? (this.heavyLanding ? 1.4 : 0.8) : 0.85]);
    this.pressed = beat;
    return out;
  }

  /** Where the brush is painting: both edges of its stroke, or null. */
  stroke(p: Pose): { edges: [THREE.Vector3, THREE.Vector3]; air: boolean } | null {
    if (!this.grip || !this.def.paints || p.stunned || p.down) return null;
    const [tip, neck] = this.grip.brush();
    const a = attackOf(p.move, p.combo);
    if ((a && p.t >= a.windup - 3 && p.t <= a.windup + a.active) || (p.move === "dodge" && p.t > 2 && p.t < 18)) return { edges: [tip, neck.lerp(tip, 0.45)], air: true };
    const floor = heightAt(tip.x, tip.z);
    const speed = Math.hypot(p.vx, p.vz);
    if (tip.y > floor + 0.16 || speed < 3) return null;
    // Flat on the ground, as wide as the bristles are pressed.
    const wide = 0.035 + 0.075 * (1 - Math.max(0, tip.y - floor) / 0.16);
    const [sx, sz] = [(p.vz / speed) * wide, (-p.vx / speed) * wide];
    const side = (k: number) => new THREE.Vector3(tip.x + sx * k, floor + 0.03, tip.z + sz * k);
    return { edges: [side(1), side(-1)], air: false };
  }

  /** Palms on the ground at the end of a dive or a hard landing, and on the rail while climbing. */
  private hands(p: Pose) {
    const { x, y, z } = this.root.position;
    const yaw = this.root.rotation.y;
    const ahead = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (p.move === "dive" && p.t > 14 && p.t < 29) {
      const hold = p.t < DIVE_FLY ? ramp(p.t, 15, 21) : 1 - ramp(p.t, 25, 29);
      this.palms.place([hold, hold], (now) => new THREE.Vector3(now.x, heightAt(now.x, now.z) + 0.05, now.z), ahead);
    } else if (p.move === "vault") {
      const hold = p.t < 8 ? ramp(p.t, 0, 6) : 1 - ramp(p.t, 15, 20);
      this.palms.place([hold, hold], (_, side) => new THREE.Vector3(x - side * 0.27, TERRACE_HEIGHT + 0.1, TERRACE_Z - 0.06), ahead);
    } else if (p.move === "land" && this.heavyLanding) {
      const hold = Math.min(ramp(p.t, -1, 2), 1 - ramp(p.t, 6, 11));
      this.palms.place([0, hold], (now) => new THREE.Vector3(now.x, y + 0.05, now.z), ahead);
    } else this.palms.place([0, 0], (now) => now.setZ(z), ahead);
  }

  /** Techniques can fire in the middle of a swing, so the gesture waits for the hands to be free. */
  private playCast(p: Pose, ticks: number, real: number) {
    const free = !p.move && !p.stunned && !p.down && !this.act;
    if (this.castWait > 0) {
      this.castWait -= ticks;
      if (free) {
        this.castT = 0;
        this.castWait = 0;
      }
    }
    if (!free) this.castT = -1;
    else if (this.castT >= 0) this.castT += ticks;
    const on = this.castT >= 0 && this.castT < CAST_TICKS - 8;
    this.castW += ((on ? 1 : 0) - this.castW) * (1 - Math.exp(-(on ? 30 : free ? 12 : 60) * real));
    const a = this.actions.get(this.style.cast)!;
    if (this.castT >= 0) a.time = Math.min(this.castT / TPS, a.getClip().duration);
    // The other clips add up to 1, so this share takes over the arms almost completely.
    a.setEffectiveWeight(this.castW < 0.01 ? 0 : this.castW / Math.max(0.05, 1 - this.castW));
  }

  /** Whole-body motion that the clips do not have: the flips of the air finishers, and the jolt of a blow. */
  private pose(p: Pose, dt: number, real: number) {
    let flip = 0;
    let twist = 0;
    if (p.move === "air" && p.combo >= 2) {
      const a = attackOf("air", p.combo)!;
      const turn = Math.min(1, p.t / a.windup) * Math.PI * 2;
      if (p.combo === 2) flip = turn;
      else twist = turn;
    }
    this.tilt.position.set(0, HIPS, 0);
    if (p.move === "dodge" && this.def.dodge === "spin") {
      const u = ramp(p.t, 1, 19);
      twist = u * u * (3 - 2 * u) * Math.PI * 2;
    } else if (p.move === "dodge" && this.def.dodge === "roll" && !this.hops(p)) {
      // Turns once around the middle of the tucked body, which rides higher when it is on end.
      flip = Math.max(0, Math.min(1, (p.t - BALL.from) / (BALL.to - BALL.from))) * Math.PI * 2;
      const [c, n] = [Math.cos(flip), Math.sin(flip)];
      const [y, z] = [HIPS - BALL.high, -BALL.ahead];
      this.tilt.position.y = Math.hypot(BALL.long * n, BALL.high * c) + y * c - z * n;
      this.tilt.position.z = BALL.ahead + y * n + z * c;
    }
    if (p.move === "dive" && this.def.dodge === "spin") {
      // One flat turn in the air, like a leaf, then a low slide.
      const u = ramp(p.t, 3, DIVE_FLY);
      twist = u * u * (3 - 2 * u) * Math.PI * 2;
    } else if (p.move === "dive" && this.def.dodge === "roll") {
      flip = between(DIVE_TIP, p.t);
      const [c, n] = [Math.cos(flip), Math.sin(flip)];
      const [y, z] = [HIPS - BALL.high, -BALL.ahead];
      const roll = ramp(p.t, DIVE_FLY - 1, DIVE_FLY + 5);
      const low = between([[0, HIPS], [10, 0.86], [DIVE_FLY, 0.8]], p.t);
      this.tilt.position.y = low + (Math.hypot(BALL.long * n, BALL.high * c) + y * c - z * n - low) * roll;
      this.tilt.position.z = (BALL.ahead + y * n + z * c) * roll;
    }
    if (p.move === "wall") {
      // Stands on the wall: the feet run up it while the head points away from it.
      const on = ramp(p.t, 0, 8);
      flip = WALL_TIP * on;
      this.tilt.position.y = HIPS - 0.5 * on;
      this.tilt.position.z = -0.4 * on;
    } else if (p.move === "jump" && p.combo === 1) {
      const over = ramp(p.t, JUMP_WIND + 1, JUMP_WIND + FLIP_TICKS);
      flip = WALL_TIP + (-Math.PI * 2 - WALL_TIP) * over;
      this.tilt.position.z = -0.4 * (1 - over);
      this.tilt.position.y = HIPS - 0.5 * (1 - over);
    }
    this.tilt.rotation.set(flip, twist, 0);
    // The victim shudders while the picture is frozen on the hit.
    const shake = p.stunned && dt === 0 && real > 0 ? 0.05 : 0;
    this.tilt.position.x += (Math.random() - 0.5) * 2 * shake;
    this.squash *= Math.exp(-13 * real);
    this.tilt.scale.set(1 + this.squash * 0.06, 1 - this.squash * 0.08, 1 + this.squash * 0.06);
  }

  /** How strongly cursed energy shows on the body, and how brightly the eyes burn, 0 to 1. */
  charge(power: number, eyes: number) {
    this.power.value = power;
    if (this.aura) this.aura.visible = power > 0.04;
    this.uniforms.uEye.value.copy(this.energy).multiplyScalar(eyes * 2.4);
  }
  /** Both fists, in the world. */
  hands3(out: THREE.Vector3[]) {
    this.fists.forEach((f, i) => f.getWorldPosition(out[i]));
  }
  /** Standing in open water: everything mirrors, not only the puddles. */
  flood(on: boolean) {
    if (this.mirror) (this.mirror.material as THREE.ShaderMaterial).uniforms.uWet.value = on ? OPEN_WATER : this.wet;
  }

  show(on: boolean) {
    this.root.visible = on;
  }

  /** Jump straight to a facing, used when a new round or a ghost begins. */
  face(yaw: number) {
    this.root.rotation.y = yaw;
  }
}
