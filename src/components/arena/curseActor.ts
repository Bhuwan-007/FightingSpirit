// A curse, moving. Nothing here is a recorded clip: feet find their own ground, blows pull the body through a wind-up
// and a strike, being hit bends it like a spring, and loose ends follow. It answers to the same Pose as a fighter.
import * as THREE from "three";
import { CURSES, MAULS, type CurseId, type Maul } from "@/game/curses";
import { heightAt } from "@/game/terrain";
import type { Pose } from "./actor";
import { creature, type Creature, type Leg } from "./bestiary";
import { auraMaterial, NOISE, now } from "./energy";
import { bodyOf } from "./bodies";
import { air, LAMP_GLSL } from "./light";

const VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 tint; attribute vec3 shade; attribute float glow;
uniform float uFat;
varying vec3 vTint; varying vec3 vShade; varying vec3 vN; varying vec3 vAt; varying vec3 vRest; varying float vGlow;
void main() {
  vTint = tint; vShade = shade; vGlow = glow; vRest = position;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
  // The line round it keeps its width on screen, more or less.
  vAt += vN * uFat * (0.6 + 0.12 * distance(cameraPosition, vAt));
  gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`;
const GONE = /* glsl */ `
  // Killed, it comes apart from the top into black flakes with a burning edge.
  float left_ = 1.0;
  if (uGone > 0.0) {
    left_ = ink3(vRest * 5.0) * 0.75 + 0.25 * (1.0 - vRest.y / uTall) - uGone * 1.05 + 0.02;
    if (left_ < 0.0) discard;
  }`;
const FRAGMENT = /* glsl */ `
uniform vec3 uRim, uEnergy, light;
uniform float uFlash, uGone, uTall, uHot, uTime;
varying vec3 vTint; varying vec3 vShade; varying vec3 vN; varying vec3 vAt; varying vec3 vRest; varying float vGlow;
${LAMP_GLSL.replace(/unshaded\(at, uLamp\[i\]\)/g, "1.0")}
${NOISE}
void main() {
  ${GONE}
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  float mottle = ink3(vRest * 7.0);
  float sun = dot(n, light) + (mottle - 0.5) * 0.35;
  float lit = step(0.22, sun);
  vec3 c = mix(vShade, vTint, lit);
  // Blotches, and thin dark veins that crawl.
  c *= mix(0.80, 1.05, step(0.47, mottle));
  float vein = abs(ink3(vRest * 4.0 + vec3(0.0, uTime * 0.05, 0.0)) - 0.5);
  c *= mix(0.55, 1.0, smoothstep(0.006, 0.016, vein));
  c += vTint * 0.5 * step(0.93, sun);
  c *= uNight;
  for (int i = 0; i < 2; i++) {
    vec3 to = uLamp[i] - vAt;
    float face_ = dot(n, normalize(to));
    c += (vTint + 0.05) * uHeat[i] * reachOf(to) * (0.10 + 0.38 * step(0.12, face_) + 0.34 * step(0.62, face_));
  }
  float edge = 1.0 - abs(dot(n, normalize(cameraPosition - vAt)));
  c += uRim * step(0.66, edge) * step(-0.25, n.y) * (0.35 + vTint);
  c += uEnergy * step(0.74, edge) * (0.10 + 0.5 * uHot);
  c = mix(c, vTint * (1.6 + 1.6 * uHot), min(1.0, vGlow));
  c = mix(c, vec3(1.0), uFlash);
  c = mix(uEnergy * 3.0, c, smoothstep(0.0, 0.05, left_));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const LINE = /* glsl */ `
uniform float uGone, uTall; varying vec3 vRest;
${NOISE}
void main() { ${GONE}
  gl_FragColor = vec4(0.012, 0.008, 0.018, 1.0);
  #include <colorspace_fragment>
}`;

interface Stance { lift: number; pitch: number; yaw: number; roll: number; ahead: number; head: number; jaw: number; squash: number; arms: [number, number, number][]; hold: number }
const EASY = (): Stance => ({ lift: 0, pitch: 0, yaw: 0, roll: 0, ahead: 0, head: 0, jaw: 0.08, squash: 0, arms: [], hold: 0 });
const NUMBERS = ["lift", "pitch", "yaw", "roll", "ahead", "head", "jaw", "squash", "hold"] as const;

/** Where a blow gathers, and where it ends up. Arms are places in shares of the body's height: left, up, ahead. */
function strikes(m: Maul, hands: number, tall: number, side: 1 | -1): [Partial<Stance>, Partial<Stance>] {
  const reach = Math.min(1.15, (m.range * 0.8) / tall);
  if (m.look === "bite") return [
    { lift: -0.1, pitch: -0.3, head: -0.35, jaw: 1, ahead: -0.14, squash: 0.35, hold: 0.7, arms: [[0.42, 0.55, -0.1], [-0.42, 0.55, -0.1]] },
    { lift: 0.02, pitch: 0.42, head: 0.1, jaw: 0, ahead: 0.24, squash: -0.3, hold: 0.7, arms: [[0.3, 0.35, 0.35], [-0.3, 0.35, 0.35]] }];
  if (m.look === "swipe") {
    const back = (s: 1 | -1, low = 0): [number, number, number] => [s * 0.55, 0.95 - low, -0.28];
    const through = (s: 1 | -1, low = 0): [number, number, number] => [-s * 0.18, 0.42 - low, reach];
    const idle = (s: 1 | -1): [number, number, number] => [s * 0.4, 0.45, 0.16];
    const pick = (f: typeof back) => Array.from({ length: hands }, (_, i) => { const s = i % 2 ? -1 : 1; return s === side ? f(s, i > 1 ? 0.22 : 0) : idle(s); });
    return [{ yaw: side * -0.75, pitch: -0.12, head: 0.1, jaw: 0.5, lift: -0.03, ahead: -0.06, hold: 1, arms: pick(back) }, { yaw: side * 0.7, pitch: 0.32, jaw: 0.9, ahead: 0.16, lift: -0.06, hold: 1, arms: pick(through) }];
  }
  if (m.look === "slam") return hands
    ? [{ lift: 0.05, pitch: -0.42, head: -0.3, jaw: 0.8, ahead: -0.08, squash: -0.4, hold: 1, arms: Array.from({ length: hands }, (_, i) => [(i % 2 ? -1 : 1) * (0.2 + 0.12 * (i >> 1)), 1.04 - 0.12 * (i >> 1), 0.12]) },
      { lift: -0.14, pitch: 0.72, head: -0.3, jaw: 1, ahead: 0.14, squash: 0.7, hold: 1, arms: Array.from({ length: hands }, (_, i) => [(i % 2 ? -1 : 1) * 0.2, 0.04, reach * 0.85]) }]
    : [{ lift: 0.22, pitch: -0.75, head: 0.3, jaw: 0.7, ahead: -0.1, yaw: side * 0.5 }, { lift: -0.12, pitch: 0.2, head: -0.2, jaw: 1, yaw: side * -0.9, squash: 0.6 }];
  if (m.look === "charge") return [
    { lift: -0.12, pitch: 0.16, head: -0.3, jaw: 0.35, ahead: -0.2, squash: 0.5, hold: 0.8, arms: [[0.4, 0.3, -0.3], [-0.4, 0.3, -0.3]] },
    { lift: -0.05, pitch: 0.42, head: -0.4, jaw: 1, ahead: 0.08, squash: -0.35, hold: 0.9, arms: [[0.42, 0.6, 0.45], [-0.42, 0.6, 0.45]] }];
  if (m.look === "spit") return [
    { lift: 0.03, pitch: -0.32, head: -0.45, jaw: 0, squash: -0.5, hold: 0.8, arms: [[0.3, 0.75, 0], [-0.3, 0.75, 0]] },
    { lift: -0.04, pitch: 0.3, head: 0.3, jaw: 1, ahead: 0.1, squash: 0.4, hold: 0.8, arms: [[0.4, 0.5, 0.3], [-0.4, 0.5, 0.3]] }];
  return [
    { lift: 0.05, pitch: 0.1, head: 0.45, jaw: 0.1, hold: 1, arms: [[0.12, 0.6, 0.3], [-0.12, 0.6, 0.3]] },
    { lift: 0.1, pitch: -0.22, head: -0.4, jaw: 1, hold: 1, arms: [[0.52, 1.02, 0.18], [-0.52, 1.02, 0.18]] }];
}

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const smooth = (t: number) => t * t * (3 - 2 * t);
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const [A, B, C, D] = [0, 1, 2, 3].map(() => new THREE.Vector3());

/** A place on the ground a foot holds until the body has moved on. */
interface Step extends Leg { home: THREE.Vector3; at: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number; time: number; ready: boolean }

export class CurseActor {
  readonly root = new THREE.Group();
  readonly def;
  readonly made: Creature;
  readonly energy: THREE.Color;
  private bones = new Map<string, THREE.Bone>();
  private rest = new Map<string, THREE.Vector3>();
  private frame = new THREE.Group();
  private uniforms;
  private power = { value: 0 };
  private aura: THREE.SkinnedMesh;
  private skeleton: THREE.Skeleton;
  private stance = EASY();
  private hands: THREE.Vector3[];
  private steps: Step[];
  private wag: { x: number; z: number; vx: number; vz: number }[][];
  /** the bend left by a blow: forward and sideways, with how fast it is going */
  private bend = { x: 0, z: 0, vx: 0, vz: 0 };
  private roll = 0;
  private gone = 0;
  private yaw = 0;
  private fresh = true;
  private side: 1 | -1 = 1;
  private shown = -1;
  private was = new THREE.Vector3();
  private push = new THREE.Vector3();
  private darts: { x: number; y: number; wait: number }[];
  private landed: [THREE.Vector3, number][] = [];
  private age = Math.random() * 20;

  constructor(readonly id: CurseId) {
    this.def = CURSES[id];
    const c = (this.made = creature(id));
    this.energy = new THREE.Color(c.energy);
    for (const b of c.bones) {
      const o = new THREE.Bone();
      o.name = b.name;
      this.bones.set(b.name, o);
      this.rest.set(b.name, new THREE.Vector3(...b.at));
      const from = b.parent ? this.rest.get(b.parent)! : A.set(0, 0, 0);
      o.position.fromArray(b.at).sub(from);
      (b.parent ? this.bones.get(b.parent)! : this.frame).add(o);
    }
    this.root.add(this.frame);
    this.root.updateMatrixWorld(true);
    const skeleton = (this.skeleton = new THREE.Skeleton([...this.bones.values()]));
    const g = bodyOf(id);
    this.uniforms = { ...air, uTime: now, uFat: { value: 0 }, uFlash: { value: 0 }, uGone: { value: 0 }, uTall: { value: this.def.tall }, uHot: { value: 0 }, uEnergy: { value: this.energy }, light: { value: new THREE.Vector3(0.35, 0.75, 0.56).normalize() } };
    const add = (m: THREE.Material, shadow = false) => {
      const mesh = new THREE.SkinnedMesh(g, m);
      this.frame.add(mesh);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      return mesh;
    };
    add(new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, side: THREE.DoubleSide }), true);
    add(new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: LINE, uniforms: { ...this.uniforms, uFat: { value: 0.009 } }, side: THREE.BackSide }));
    this.aura = add(auraMaterial(this.energy, this.power));
    this.hands = c.arms.map((a) => this.rest.get(a.bones[2])!.clone());
    this.steps = c.legs.map((l) => ({ ...l, home: this.rest.get(l.foot)!.clone(), at: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, time: 0.2, ready: false }));
    this.wag = c.chains.map((x) => x.bones.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 })));
    this.darts = c.eyes.map(() => ({ x: 0, y: 0, wait: Math.random() * 2 }));
  }

  /** A blow lands. `from` is the direction it came from. */
  struck(from: number, heavy: boolean, staggers: boolean) {
    const k = (heavy ? 9 : 5) * (staggers ? 1 : 0.45);
    const to = from - this.yaw;
    this.bend.vx -= Math.cos(to) * k;
    this.bend.vz += Math.sin(to) * k;
    this.uniforms.uFlash.value = heavy ? 0.55 : 0.4;
  }
  /** Used again for another curse of the same kind. */
  renew() {
    this.gone = 0;
    this.fresh = true;
    this.uniforms.uFlash.value = 0;
    Object.assign(this.bend, { x: 0, z: 0, vx: 0, vz: 0 });
    for (const s of this.steps) s.ready = false;
  }
  show(on: boolean) { this.root.visible = on; }
  charge(power: number, hot: number) {
    this.power.value = power * (1 - this.gone);
    this.aura.visible = this.power.value > 0.03;
    this.uniforms.uHot.value = hot;
  }
  /** What a close-up looks at: between the eyes, or the head of one that has none. */
  face3(out: Float32Array) {
    const eyes = this.made.eyes;
    if (!eyes.length) A.set(0, this.def.tall * 0.05, 0).add(this.bones.get("Head")!.getWorldPosition(B));
    else {
      A.set(0, 0, 0);
      for (const n of eyes) A.addScaledVector(this.bones.get(n)!.getWorldPosition(B), 1 / eyes.length);
    }
    A.toArray(out);
  }
  /** The white of a blow goes in real time, however slowly the fight is being shown. */
  cool(real: number) { this.uniforms.uFlash.value *= Math.exp(-13 * real); }
  /** Where the feet have just come down, for dust. */
  stamps() { return this.landed.splice(0); }

  /** `opening`: seconds into the hand sign that opens its domain, or null. */
  update(p: Pose, dt: number, opening: number | null) {
    const c = this.made;
    const H = this.def.tall;
    this.age += dt;
    if (this.fresh || Math.abs(p.facing - this.yaw) > 20) this.yaw = p.facing;
    this.yaw += Math.atan2(Math.sin(p.facing - this.yaw), Math.cos(p.facing - this.yaw)) * damp(p.move === "maul" ? 16 : 9, dt);
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    const ahead = p.vx * sin + p.vz * cos, aside = p.vx * cos - p.vz * sin;
    const speed = Math.hypot(p.vx, p.vz);
    // Speeding up and braking lean the body.
    if (dt > 0) {
      A.set(p.vx, 0, p.vz).sub(this.was).divideScalar(dt).clampLength(0, 40);
      this.push.lerp(A, damp(9, dt));
      this.was.set(p.vx, 0, p.vz);
    }

    // What the body wants to be doing.
    const want = EASY();
    let rate = 9;
    const m = p.move === "maul" ? MAULS[p.combo] : null;
    if (m) {
      if (this.shown !== p.combo || p.t < 2) {
        if (this.shown !== p.combo) this.side = this.side === 1 ? -1 : 1;
        this.shown = p.combo;
      }
      const [back, out] = strikes(m, c.arms.length, H, this.side);
      // A big swing needs a moment to come down: it starts early, so that it lands when the blow does.
      const early = m.look === "slam" ? 5 : 2;
      if (p.t < m.windup - early) {
        const u = p.t / m.windup;
        Object.assign(want, back);
        rate = 7 + 6 * u;
        // Held back, it trembles.
        if (u > 0.55) want.roll += Math.sin(this.age * 70) * 0.02 * u;
      } else if (p.t < m.windup + m.active + 5) {
        Object.assign(want, out);
        rate = 34;
      } else {
        const u = smooth(Math.min(1, (p.t - m.windup - m.active - 5) / Math.max(1, m.recover - 5)));
        for (const k of NUMBERS) want[k] = (out[k] ?? want[k]) * (1 - u) + want[k] * u;
        want.arms = out.arms ?? [];
        rate = 11;
      }
    } else {
      this.shown = -1;
      if (opening !== null) {
        // Hands together, very still; then it lets go.
        const go = opening > 0.75;
        Object.assign(want, { hold: 1, head: go ? -0.35 : 0.3, jaw: go ? 0.9 : 0, lift: go ? 0.08 : 0.02, pitch: go ? -0.12 : 0.05, arms: go ? [[0.5, 0.85, 0.15], [-0.5, 0.85, 0.15]] : [[0.035, 0.62, 0.24], [-0.035, 0.62, 0.24]] });
        rate = go ? 14 : 8;
      } else if (p.stunned || p.tossed) {
        Object.assign(want, { pitch: -0.28, head: -0.35, jaw: 0.75, lift: -0.05, hold: 0.8, arms: [[0.52, 0.62, 0.1], [-0.52, 0.62, 0.1], [0.45, 0.4, 0.1], [-0.45, 0.4, 0.1]] });
        rate = 13;
      } else if (p.move === "dodge") Object.assign(want, { lift: -0.12, pitch: 0.2, squash: 0.5 });
      else {
        want.pitch = 0.05 + THREE.MathUtils.clamp(ahead * 0.045, -0.12, 0.3);
        want.head = -want.pitch * 0.7;
        want.jaw = 0.08 + 0.1 * Math.max(0, Math.sin(this.age * 1.7)) + (p.gap < 4 ? 0.12 : 0);
      }
    }
    if (p.hp <= 0) Object.assign(want, { pitch: 0.55, head: 0.5, lift: -0.3, jaw: 0.9, squash: 0.6, hold: 0.5, arms: [[0.4, 0.05, 0.3], [-0.4, 0.05, 0.3]] });
    const s = this.stance;
    const k = damp(rate, dt);
    for (const n of NUMBERS) s[n] += (want[n] - s[n]) * k;

    // The spring a blow leaves in it.
    const b = this.bend;
    const sub = Math.max(1, Math.ceil(dt / 0.012));
    for (let i = 0; i < sub; i++) {
      const h = dt / sub;
      b.vx += (-150 * b.x - 11 * b.vx) * h;
      b.vz += (-150 * b.z - 11 * b.vz) * h;
      b.x = THREE.MathUtils.clamp(b.x + b.vx * h, -0.9, 0.9);
      b.z = THREE.MathUtils.clamp(b.z + b.vz * h, -0.9, 0.9);
    }

    // Thrown, the whole of it turns over in the air.
    this.roll += ((p.tossed ? -1.25 : 0) - this.roll) * damp(p.tossed ? 6 : 10, dt);
    this.root.rotation.set(0, this.yaw, 0);
    const mid = H * 0.45;
    this.frame.rotation.set(this.roll, 0, 0);
    this.frame.position.set(0, mid - mid * Math.cos(this.roll), -mid * Math.sin(this.roll));
    const breath = Math.sin(this.age * 2.1);
    const fat = 1 + s.squash * 0.07 + breath * 0.008;
    this.frame.scale.set(fat, 1 - s.squash * 0.09 + breath * 0.006, fat);

    for (const [n, o] of this.bones) if (!c.eyes.includes(n)) o.quaternion.identity();
    const body = this.bones.get("Body")!;
    const rest = this.rest.get("Body")!;
    const bob = c.float !== undefined ? c.float * (0.6 + 0.4 * Math.sin(this.age * 1.6)) + (c.float ? 0 : Math.abs(Math.sin(this.age * (2 + speed * 1.6))) * 0.015) : -Math.min(0.05, speed * 0.008) + Math.abs(Math.sin(this.age * (3 + speed * 2))) * 0.022 * Math.min(1, speed);
    body.position.set(rest.x, rest.y + s.lift * H + bob, rest.z + s.ahead * H);
    const lean = THREE.MathUtils.clamp((this.push.x * sin + this.push.z * cos) * 0.008, -0.2, 0.2);
    const tip = THREE.MathUtils.clamp((this.push.x * cos - this.push.z * sin) * -0.008 - aside * 0.02, -0.25, 0.25);
    body.quaternion.setFromEuler(E.set(s.pitch * 0.45 + lean + b.x * 0.5, s.yaw * 0.4, s.roll + tip + b.z * 0.5));
    const turn = (n: string, x: number, y: number, z: number) => this.bones.get(n)?.quaternion.setFromEuler(E.set(x, y, z));
    turn("Chest", s.pitch * 0.55 + b.x * 0.4 + breath * 0.012, s.yaw * 0.6, Math.sin(this.age * 1.3) * 0.02 + b.z * 0.4);
    turn("Hind", -s.pitch * 0.5 - b.x * 0.4, -s.yaw * 0.5 + Math.sin(this.age * 2.3) * 0.04 * Math.min(1, speed), 0);
    turn("Neck", s.head * 0.5 + b.x * 0.4, -s.yaw * 0.4, b.z * 0.3);
    // The head stays on its prey, and jerks now and then.
    const tic = Math.max(0, Math.sin(this.age * 0.9 + 2) - 0.93) * 6 * Math.sin(this.age * 38);
    turn("Head", s.head * (this.bones.has("Neck") ? 0.6 : 1) + b.x * 0.6, -s.yaw * 0.5 + tic * 0.18, b.z * 0.6 + tic * 0.12 + Math.sin(this.age * 0.8) * 0.04);
    const gape = Math.max(0, s.jaw + Math.sin(this.age * 23) * 0.04 * s.jaw) * c.gape;
    turn("Jaw", gape, 0, 0);
    for (const [n, way] of [["DoorL", 1], ["DoorR", -1]] as const) turn(n, 0, way * gape, 0);
    this.darts.forEach((d, i) => {
      if ((d.wait -= dt) < 0) Object.assign(d, { x: (Math.random() - 0.5) * 0.5, y: (Math.random() - 0.5) * 0.8, wait: p.gap < 5 ? 0.6 + Math.random() * 2 : 0.15 + Math.random() });
      const o = this.bones.get(c.eyes[i])!;
      o.quaternion.slerp(Q.setFromEuler(E.set(d.x, d.y, 0)), damp(28, dt));
    });

    // Loose ends: each piece answers a little later than the one before.
    c.chains.forEach((x, i) => {
      let px = THREE.MathUtils.clamp(ahead * x.drag * 1.6, -1, 1) - s.pitch * 0.3, pz = THREE.MathUtils.clamp(-aside * x.drag * 1.6, -1, 1);
      if (x.bones[0].startsWith("Tail")) [px, pz] = [0, 0];
      x.bones.forEach((n, j) => {
        const w = this.wag[i][j];
        const wave = Math.sin(this.age * 1.9 - j * 1.1 + i * 2.3) * x.sway;
        const steps = Math.max(1, Math.ceil(dt / 0.02));
        for (let q = 0; q < steps; q++) {
          const h = dt / steps;
          w.vx += ((px / x.bones.length + wave * 0.6 - w.x) * 60 - w.vx * 8) * h;
          w.vz += ((pz / x.bones.length + Math.cos(this.age * 1.5 - j + i) * x.sway * 0.6 - w.z) * 60 - w.vz * 8) * h;
          w.x += w.vx * h;
          w.z += w.vz * h;
        }
        if (n.startsWith("Tail")) turn(n, w.x * 0.6 - s.yaw * 0.05, w.z * 1.6 + s.yaw * 0.35 - aside * 0.03, 0);
        else turn(n, w.x - b.x * 0.3, 0, w.z - b.z * 0.3);
      });
    });
    this.root.updateMatrixWorld(true);
    this.walk(p, dt, speed);

    // Arms reach for a place in front of the body; left alone, they hang and swing.
    c.arms.forEach((a, i) => {
      const home = this.rest.get(a.bones[2])!;
      const goal = want.arms[i];
      A.copy(home);
      A.y += s.lift * H + bob + Math.sin(this.age * 1.7 + i) * 0.015;
      A.z += Math.sin(this.age * (3 + speed * 1.6) + i * Math.PI) * 0.07 * Math.min(1.4, speed) + s.ahead * H * 0.8;
      if (goal) A.lerp(B.set(goal[0] * H, goal[1] * H, goal[2] * H), Math.max(0.2, want.hold));
      this.hands[i].lerp(A, damp(goal ? rate : 10, dt));
      this.frame.localToWorld(B.copy(this.hands[i]));
      this.bendTo(a.bones[0], a.bones[1], a.bones[2], B, a.pole);
    });

    if (p.hp > 0) this.gone = 0;
    else this.gone = Math.min(1, this.gone + dt * 0.75);
    this.uniforms.uGone.value = this.gone;
    this.fresh = false;
  }

  private walk(p: Pose, dt: number, speed: number) {
    const loose = !!p.tossed;
    const legs = this.steps;
    const reach = this.def.tall * 0.13;
    const busy = [0, 1].map((g) => legs.some((l) => l.group === g && l.t < 1));
    for (const l of legs) {
      A.copy(l.home);
      this.root.localToWorld(A);
      A.y = heightAt(A.x, A.z) + l.home.y;
      if (!l.ready || A.distanceTo(l.at) > 2.5) {
        l.at.copy(A);
        l.ready = true;
        l.t = 1;
      }
      if (loose) {
        // In the air the legs just hang off it.
        this.frame.localToWorld(B.copy(l.home).setY(l.home.y + 0.1 + 0.05 * Math.sin(this.age * 14 + l.home.x * 9)));
        l.at.lerp(B, damp(20, dt));
        l.t = 1;
      } else {
        // Lands half a stride ahead of where it belongs, and leaves again half a stride behind.
        const stride = Math.min(this.def.tall * 0.2, speed * 0.16);
        const k = speed > 0.05 ? stride / speed : 0;
        B.set(A.x + p.vx * k, 0, A.z + p.vz * k);
        B.y = heightAt(B.x, B.z) + l.home.y;
        const off = Math.hypot(B.x - l.at.x, B.z - l.at.z);
        if (l.t >= 1 && off > Math.max(reach * 0.7, stride * 1.7) && (!busy[l.group ? 0 : 1] || off > reach * 4)) {
          l.from.copy(l.at);
          l.t = 0;
          l.time = THREE.MathUtils.clamp(0.24 - speed * 0.02, 0.09, 0.24);
        }
        if (l.t < 1) {
          l.t = Math.min(1, l.t + dt / l.time);
          l.to.copy(B);
          l.at.lerpVectors(l.from, l.to, smooth(l.t));
          l.at.y += Math.sin(l.t * Math.PI) * this.def.tall * 0.09;
          if (l.t === 1 && this.def.poise > 2) this.landed.push([l.at.clone(), 0.5 + speed * 0.05]);
        }
      }
      this.bendTo(l.hip, l.knee, l.foot, l.at, l.pole);
    }
  }

  /** Two bones reaching for a place in the world, the joint pointing towards `pole` as seen from the body. */
  private bendTo(one: string, two: string, end: string, goal: THREE.Vector3, pole: [number, number, number]) {
    const [u, f, h] = [one, two, end].map((n) => this.bones.get(n)!);
    const size = 1;
    const l1 = f.position.length() * size, l2 = h.position.length() * size;
    const from = u.getWorldPosition(A);
    const way = B.copy(goal).sub(from);
    const far = THREE.MathUtils.clamp(way.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.004);
    way.normalize();
    const along = (l1 * l1 - l2 * l2 + far * far) / (2 * far);
    const out = C.fromArray(pole).applyQuaternion(this.root.quaternion);
    out.addScaledVector(way, -out.dot(way)).normalize();
    const knee = D.copy(from).addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
    const tip = from.clone().addScaledVector(way, far);
    this.aim(u, f.position, knee.clone().sub(from));
    this.aim(f, h.position, tip.sub(knee));
    // Hands and feet keep level with the body.
    h.quaternion.copy(f.getWorldQuaternion(Q).invert()).multiply(this.root.quaternion);
    if (end.startsWith("Hand")) h.quaternion.slerp(Q.identity(), 0.75);
    h.updateMatrixWorld(true);
  }
  private aim(o: THREE.Object3D, rest: THREE.Vector3, to: THREE.Vector3) {
    const base = this.root.quaternion;
    const dir = rest.clone().normalize().applyQuaternion(base);
    const world = new THREE.Quaternion().setFromUnitVectors(dir, to.normalize()).multiply(base);
    o.quaternion.copy(o.parent!.getWorldQuaternion(Q).invert()).multiply(world);
    o.updateMatrixWorld(true);
  }
  dispose() {
    this.skeleton.dispose();
    this.frame.traverse((o) => { if (o instanceof THREE.SkinnedMesh) (o.material as THREE.Material).dispose(); });
  }
}
