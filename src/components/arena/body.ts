// What the body does on top of its animation clips: joins one move to the next, keeps feet where they land,
// puts hands on things, and folds around a blow. Used by actor.ts, once per frame, after the clips are played.
import * as THREE from "three";
import { heightAt } from "@/game/terrain";
import type { FighterDef } from "./fighters";

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();
const AXIS = new THREE.Vector3();
const Q = new THREE.Quaternion();
const P = new THREE.Quaternion();
const END = new THREE.Quaternion();
const S = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const at = (o: THREE.Object3D, out: THREE.Vector3) => out.setFromMatrixPosition(o.matrixWorld);
const worldTurn = (o: THREE.Object3D, out: THREE.Quaternion) => {
  o.matrixWorld.decompose(S, out, X);
  return out;
};
const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** Turns a bone by a rotation given in world space. */
export function turnBy(bone: THREE.Object3D, turn: THREE.Quaternion) {
  worldTurn(bone.parent!, P);
  bone.quaternion.premultiply(P).premultiply(turn).premultiply(P.invert());
}

/** Bends a two-bone limb so that its end reaches a point. The end keeps the way it faces. */
function reach(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3) {
  at(upper, A);
  at(lower, B);
  at(end, C);
  worldTurn(end, END);
  const l1 = A.distanceTo(B);
  const l2 = B.distanceTo(C);
  const d = Math.max(Math.abs(l1 - l2) + 0.02, Math.min((l1 + l2) * 0.997, A.distanceTo(target)));
  X.subVectors(B, A).normalize();
  Y.subVectors(C, B).normalize();
  AXIS.crossVectors(X, Y);
  if (AXIS.lengthSq() < 1e-6) AXIS.setFromMatrixColumn(upper.matrixWorld, 0);
  AXIS.normalize();
  const bent = Math.acos(THREE.MathUtils.clamp(X.dot(Y), -1, 1));
  const wanted = Math.PI - Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  Q.setFromAxisAngle(AXIS, wanted - bent);
  C.sub(B).applyQuaternion(Q).add(B);
  turnBy(lower, Q);
  Q.setFromUnitVectors(X.subVectors(C, A).normalize(), Y.subVectors(target, A).normalize());
  turnBy(upper, Q);
  upper.updateMatrixWorld(true);
  worldTurn(end.parent!, P);
  end.quaternion.copy(P.invert()).multiply(END);
  end.updateMatrixWorld(true);
}

/** The short way round, as an axis scaled by its angle. */
function toVector(q: THREE.Quaternion, out: THREE.Vector3) {
  const k = q.w < 0 ? -1 : 1;
  out.set(q.x * k, q.y * k, q.z * k);
  const n = out.length();
  return n < 1e-6 ? out.multiplyScalar(2) : out.multiplyScalar((2 * Math.atan2(n, q.w * k)) / n);
}
function fromVector(v: THREE.Vector3, out: THREE.Quaternion) {
  const n = v.length();
  return n < 1e-6 ? out.identity() : out.setFromAxisAngle(AXIS.copy(v).divideScalar(n), n);
}

/** Connects moves: a new clip starts at once, and the difference to the old pose, with its speed, dies away on top of it. */
export class Joins {
  private bones: { o: THREE.Object3D; clip: THREE.Quaternion; shown: THREE.Quaternion; off: THREE.Vector3; speed: THREE.Vector3; rate: THREE.Vector3 }[];
  /** bones that also move: the hips, and a staff sliding through the hand */
  private places: { o: THREE.Object3D; clip: THREE.Vector3; shown: THREE.Vector3; off: THREE.Vector3 }[];
  private quick = 14;
  private live = false;

  constructor(scene: THREE.Object3D, skip: RegExp) {
    const list: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.Bone && !skip.test(o.name)) list.push(o);
    });
    this.places = list.filter((o) => /^(Hips|Staff|GripL)$/.test(o.name)).map((o) => ({ o, clip: o.position.clone(), shown: o.position.clone(), off: new THREE.Vector3() }));
    this.bones = list.map((o) => ({
      o, clip: o.quaternion.clone(), shown: o.quaternion.clone(), off: new THREE.Vector3(), speed: new THREE.Vector3(), rate: new THREE.Vector3(),
    }));
  }

  /** The player of the clips only writes what changed, so everything added last frame is taken off first. */
  undo() {
    for (const b of this.bones) b.o.quaternion.copy(b.clip);
    for (const p of this.places) p.o.position.copy(p.clip);
  }

  /** Call after the clips are played. `fresh` is true on the first frame of a new move; `quick` is how fast it takes over. */
  apply(fresh: boolean, quick: number, dt: number) {
    if (fresh && this.live) this.quick = quick;
    const k = this.quick;
    const fade = Math.exp(-k * dt);
    for (const b of this.bones) {
      b.clip.copy(b.o.quaternion);
      if (fresh && this.live) {
        toVector(Q.copy(b.shown).multiply(P.copy(b.clip).invert()), b.off);
        b.speed.copy(b.rate).clampLength(0, 9);
      }
      // A spring that settles without swinging past.
      X.copy(b.speed).addScaledVector(b.off, k);
      b.off.addScaledVector(X, dt).multiplyScalar(fade);
      b.speed.addScaledVector(X, -k * dt).multiplyScalar(fade);
      b.o.quaternion.premultiply(fromVector(b.off, Q));
      if (dt > 0) toVector(Q.copy(b.o.quaternion).multiply(P.copy(b.shown).invert()), b.rate).divideScalar(dt);
      b.shown.copy(b.o.quaternion);
    }
    for (const p of this.places) {
      p.clip.copy(p.o.position);
      if (fresh && this.live) p.off.subVectors(p.shown, p.clip);
      p.off.multiplyScalar(fade);
      p.shown.copy(p.o.position.add(p.off));
    }
    this.live = true;
  }
}

interface Foot {
  thigh: THREE.Object3D;
  shin: THREE.Object3D;
  foot: THREE.Object3D;
  toe: THREE.Object3D;
  /** where the ball of the foot is held, and how far that is from where the clip has it */
  lock: THREE.Vector3;
  off: THREE.Vector3;
  held: boolean;
  wait: number;
  lift: number;
  ground: number;
  was: THREE.Vector3;
  ankle: THREE.Vector3;
}

export interface Ground {
  /** standing or walking on something */
  on: boolean;
  floor: number;
  speed: number;
  /** direction of travel */
  dx: number;
  dz: number;
  /** how much longer than the clip's each step is */
  stretch: number;
  /** which feet the stride has on the ground; null for moves that are not a stride */
  down: [boolean, boolean] | null;
}

/** Keeps every foot where it lands until the stride lifts it, and sets it on uneven ground. */
export class Feet {
  private feet: Foot[];
  private sink = 0;

  constructor(scene: THREE.Object3D, private root: THREE.Object3D) {
    const get = (n: string) => scene.getObjectByName(n)!;
    this.feet = ["L", "R"].map((s) => ({
      thigh: get(`Thigh_${s}`), shin: get(`Shin_${s}`), foot: get(`Foot_${s}`), toe: get(`Toe_${s}`),
      lock: new THREE.Vector3(), off: new THREE.Vector3(), held: false, wait: 0, lift: 0, ground: 0, was: new THREE.Vector3(), ankle: new THREE.Vector3(),
    }));
  }

  /** Decides where each foot belongs, before the body leans or dips. Returns how far the hips must sink to reach. */
  plan(g: Ground, dt: number): number {
    let sink = 0;
    this.feet.forEach((f, i) => {
      const toe = at(f.toe, C);
      at(f.foot, f.ankle);
      if (g.down) {
        // Longer or shorter steps, measured from under the body.
        const far = ((f.ankle.x - this.root.position.x) * g.dx + (f.ankle.z - this.root.position.z) * g.dz) * (g.stretch - 1);
        for (const v of [toe, f.ankle]) {
          v.x += g.dx * far;
          v.z += g.dz * far;
        }
      }
      if (dt > 0) {
        X.subVectors(toe, this.root.position);
        const moving = f.was.distanceTo(X) / dt;
        f.was.copy(X);
        const down = g.on && (g.down ? g.down[i] : toe.y - g.floor < 0.07 && moving < 1.6 && g.speed < 4.6);
        f.wait -= dt;
        if (!down) f.held = false;
        else if (!f.held && f.wait <= 0) {
          f.held = true;
          f.lock.copy(toe).add(f.off);
        }
        if (f.held) {
          X.subVectors(f.lock, toe).setY(0);
          if (X.length() > (g.down ? 0.36 : 0.27)) {
            // Too far behind the body: takes a step.
            f.held = false;
            f.wait = 0.11;
          } else f.off.copy(X);
        }
        if (!f.held) f.off.multiplyScalar(Math.exp(-(g.down ? 14 : 20) * dt));
        f.lift += ((!f.held && !g.down && g.on ? Math.min(0.1, f.off.length() * 0.5) : 0) - f.lift) * (1 - Math.exp(-30 * dt));
        const under = heightAt(toe.x + f.off.x, toe.z + f.off.z) - g.floor;
        f.ground += ((g.on && Math.abs(under) < 0.3 ? under : 0) - f.ground) * (1 - Math.exp(-24 * dt));
      }
      f.ankle.add(f.off);
      f.ankle.y += f.ground + f.lift;
      if (f.held) {
        const length = at(f.thigh, A).distanceTo(at(f.shin, B)) + B.distanceTo(at(f.foot, X));
        sink = Math.max(sink, A.distanceTo(f.ankle) - length * 0.99);
      }
    });
    this.sink += (Math.min(0.14, sink) - this.sink) * (1 - Math.exp(-22 * dt));
    return this.sink;
  }

  /** Bends the legs so the feet end up where they were planned, whatever the body did meanwhile. */
  plant() {
    for (const f of this.feet) reach(f.thigh, f.shin, f.foot, f.ankle);
  }

  /** Where each foot is standing, or null while it is in the air. */
  standing() {
    return this.feet.map((f) => (f.held ? f.lock.clone().setY(heightAt(f.lock.x, f.lock.z)) : null));
  }

  release() {
    for (const f of this.feet) {
      f.held = false;
      f.off.set(0, 0, 0);
      f.lift = f.ground = 0;
    }
  }
}

/** Puts palms on a surface: the ground under a dive or a hard landing, or the rail of the terrace. */
export class Palms {
  private hands;
  constructor(scene: THREE.Object3D) {
    const get = (n: string) => scene.getObjectByName(n)!;
    this.hands = ["L", "R"].map((s) => ({
      upper: get(`UpperArm_${s}`), fore: get(`Forearm_${s}`), hand: get(`Hand_${s}`), spot: new THREE.Vector3(), held: false,
    }));
  }

  /** `find` gives the point a hand should rest on, from where it is now. `hold` 0 to 1; a hand stays on its first spot until it is 0. */
  place(hold: [number, number], find: (now: THREE.Vector3, side: 1 | -1) => THREE.Vector3, ahead: THREE.Vector3) {
    this.hands.forEach((h, i) => {
      const w = smooth(hold[i]);
      if (w <= 0) {
        h.held = false;
        return;
      }
      at(h.hand, C);
      if (!h.held) {
        h.spot.copy(find(C, i === 0 ? 1 : -1));
        h.held = w > 0.95;
      }
      const goal = new THREE.Vector3().copy(C).lerp(h.spot, w);
      reach(h.upper, h.fore, h.hand, goal);
      // Fingers forward, flat on the surface.
      X.setFromMatrixColumn(h.hand.matrixWorld, 1).normalize();
      Q.setFromUnitVectors(X, Y.copy(ahead).setY(-0.15).normalize());
      Q.slerp(END.identity(), 1 - w * 0.85);
      turnBy(h.hand, Q);
      h.hand.updateMatrixWorld(true);
    });
  }
}

/** Shaft length below the right hand, and where the bristles begin and end above it, as built in art/quill_redesign.py. */
export type Staff = NonNullable<FighterDef["staff"]>;

/** A staff in both hands: it hangs from the right one, and the left one follows it. */
export class Grip {
  private staff: THREE.Object3D;
  private mark: THREE.Object3D;
  private arm: [THREE.Object3D, THREE.Object3D, THREE.Object3D];
  private hold = 0;
  private short = 0;
  private spot: THREE.Vector3 | null = null;

  constructor(scene: THREE.Object3D, private size: Staff) {
    const get = (n: string) => scene.getObjectByName(n)!;
    this.staff = get("Staff");
    this.mark = get("GripL");
    this.arm = [get("UpperArm_L"), get("Forearm_L"), get("Hand_L")];
  }

  /** Moves the left hand onto its marker. The marker's size says how firmly the clip holds on. */
  left(dt: number) {
    this.hold += (Math.max(0, Math.min(1, this.mark.scale.x)) - this.hold) * (1 - Math.exp(-22 * dt));
    if (this.hold < 0.02) return;
    const [upper, fore, hand] = this.arm;
    this.staff.updateWorldMatrix(true, true);
    const w = smooth(this.hold);
    const goal = at(this.mark, new THREE.Vector3());
    const facing = worldTurn(this.mark, new THREE.Quaternion());
    reach(upper, fore, hand, at(hand, new THREE.Vector3()).lerp(goal, w));
    const turn = worldTurn(hand, new THREE.Quaternion()).slerp(facing, w);
    hand.quaternion.copy(worldTurn(hand.parent!, P).invert()).multiply(turn);
    hand.updateMatrixWorld(true);
  }

  /** Takes a shorter grip, so the brush stops at an opponent this close instead of going through them. */
  choke(gap: number, root: THREE.Object3D, on: boolean, dt: number) {
    this.staff.updateWorldMatrix(true, false);
    const ahead = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
    const past = on ? this.brush()[0].sub(root.position).dot(ahead) - gap - 0.05 : 0;
    const along = new THREE.Vector3().setFromMatrixColumn(this.staff.matrixWorld, 1).normalize().dot(ahead);
    const want = along > 0.3 ? THREE.MathUtils.clamp(past / along, 0, 0.75) : 0;
    this.short += (want - this.short) * (1 - Math.exp(-30 * dt));
    if (this.short < 0.004) return;
    this.staff.translateY(-this.short);
    this.mark.position.y += this.short; // the hands stay where they are
    this.staff.updateMatrixWorld(true);
  }

  /** Stands the staff on a spot of ground, found once when the hold begins, as long as the hand can reach that far. */
  plant(hold: number, find?: () => THREE.Vector3) {
    if (hold <= 0 || !find) {
      this.spot = null;
      return;
    }
    this.spot ??= find();
    this.staff.updateWorldMatrix(true, false);
    const from = at(this.staff, new THREE.Vector3());
    const up = from.clone().sub(this.spot);
    const far = up.length();
    const w = smooth(hold) * (1 - smooth((far - 1.72) / 0.16));
    if (w <= 0) return;
    up.divideScalar(far);
    const now = new THREE.Vector3().setFromMatrixColumn(this.staff.matrixWorld, 1).normalize();
    turnBy(this.staff, new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(now, up), w));
    from.lerp(this.spot.clone().addScaledVector(up, this.size.butt), w);
    this.staff.position.copy(this.staff.parent!.worldToLocal(from));
    this.staff.updateMatrixWorld(true);
  }

  /** The far end of the staff's head and where it begins, in the world. */
  brush(): [THREE.Vector3, THREE.Vector3] {
    return [this.size.tip, this.size.neck].map((y) => new THREE.Vector3(0, y, 0).applyMatrix4(this.staff.matrixWorld)) as [THREE.Vector3, THREE.Vector3];
  }

  butt() {
    return new THREE.Vector3(0, -this.size.butt, 0).applyMatrix4(this.staff.matrixWorld);
  }

  /** How far the left hand is from where it should hold, in metres, and how firmly it holds. */
  slip() {
    return { off: at(this.arm[2], new THREE.Vector3()).distanceTo(at(this.mark, new THREE.Vector3())), hold: this.hold };
  }
}

interface Joint {
  bone: THREE.Object3D;
  /** bend away from the clip, as an axis scaled by its angle, in the fighter's own directions */
  x: THREE.Vector3;
  v: THREE.Vector3;
  most: number;
  stiff: number;
}
const JOINTS: [string, number, number][] = [
  ["Spine", 0.4, 210], ["Chest", 0.45, 190], ["Neck", 0.35, 170], ["Head", 0.55, 150],
  ["UpperArm_L", 0.95, 80], ["UpperArm_R", 0.95, 80], ["Forearm_L", 0.6, 90], ["Forearm_R", 0.6, 90],
  ["Thigh_L", 0.5, 110], ["Thigh_R", 0.5, 110],
];
/** Where a blow lands: + goes with it, - folds around it. Radians per second for spine, chest, neck, head, arms, legs. */
export const BLOWS = {
  face: [0.8, 2.6, 5, 8.5, -3, 0],
  chin: [2.4, 4, 5, 9, -5, 0],
  gut: [-4.5, -7, -3.5, -6, -11, -2],
  body: [2, 3.4, 3, 5, -7, -4],
  ground: [-2.4, -4, -5, -7, 8, 5],
} as const;

/** Muscles that give way: a blow bends the body around the place it hit, then strength returns and pulls it back into its pose. */
export class Fold {
  private joints: Joint[];
  private strength = 1;
  readonly shove = new THREE.Vector3();
  private shoveV = new THREE.Vector3();

  constructor(scene: THREE.Object3D) {
    this.joints = JOINTS.map(([n, most, stiff]) => ({ bone: scene.getObjectByName(n)!, x: new THREE.Vector3(), v: new THREE.Vector3(), most, stiff }));
  }

  /** dx, dz: the way the blow travels, seen from the fighter. */
  hit(where: keyof typeof BLOWS, dx: number, dz: number, power = 1, twist = 0) {
    const [spine, chest, neck, head, arms, legs] = BLOWS[where];
    const by = [spine, chest, neck, head, arms, arms, arms * 0.6, arms * 0.6, legs, legs];
    this.joints.forEach((j, i) => {
      // Arms and legs hang, so the same push swings them the opposite way round.
      const k = by[i] * power * (i > 3 ? -1 : 1);
      j.v.x += dz * k;
      j.v.z -= dx * k;
      if (i < 4) j.v.y += twist * power * (i + 1);
    });
    this.strength = 0.25;
    this.shoveV.x += dx * 1.7 * power;
    this.shoveV.z += dz * 1.7 * power;
  }

  /** `flight`: velocity seen from the fighter while helpless in the air; arms and legs trail behind it. */
  update(root: THREE.Quaternion, flight: THREE.Vector3 | null, dt: number) {
    this.strength += (1 - this.strength) * (1 - Math.exp(-(flight ? 1.5 : 5) * dt));
    const m = this.strength;
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    let moved = false;
    this.joints.forEach((j, i) => {
      const drag = flight && i > 3 ? 0.055 : 0;
      for (let n = 0; n < steps; n++) {
        const k = j.stiff * (0.35 + 0.65 * m);
        const calm = 1.15 * Math.sqrt(k);
        j.v.x += (-k * (j.x.x - (flight ? flight.z * drag : 0)) - calm * j.v.x) * h;
        j.v.y += (-k * j.x.y - calm * j.v.y) * h;
        j.v.z += (-k * (j.x.z + (flight ? flight.x * drag : 0)) - calm * j.v.z) * h;
        j.x.addScaledVector(j.v, h).clampLength(0, j.most);
      }
      if (j.x.lengthSq() < 1e-5) return;
      moved = true;
      C.copy(j.x).applyQuaternion(root);
      const turn = fromVector(C, Q);
      turnBy(j.bone, turn);
      j.bone.updateMatrixWorld(true);
    });
    this.shoveV.addScaledVector(this.shove, -120 * dt).multiplyScalar(Math.exp(-13 * dt));
    this.shove.addScaledVector(this.shoveV, dt).clampLength(0, 0.2);
    return moved;
  }
}

/** Keeps part of a lean out of the head, so the eyes stay level. */
export function levelHead(head: THREE.Object3D, axis: THREE.Vector3, by: number) {
  if (Math.abs(by) < 0.002) return;
  turnBy(head, Q.setFromAxisAngle(axis, by));
  head.updateMatrixWorld(true);
}
export { UP };
