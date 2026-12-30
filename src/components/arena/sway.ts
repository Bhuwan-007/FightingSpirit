// Loose parts of a fighter (coat tails, hair, pocket watch, sash, sleeves): each is a weight on a spring that lags behind the body.
import * as THREE from "three";

interface Loose {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  /** where the bone points at rest, seen from its parent */
  aim: THREE.Vector3;
  length: number;
  tip: THREE.Vector3;
  speed: THREE.Vector3;
  goal: THREE.Vector3;
  thigh: THREE.Object3D | null;
  feel: Feel;
}

interface Feel {
  /** pull back to its usual place */
  spring: number;
  /** how quickly the swinging dies down */
  calm: number;
  /** how much the air holds it back */
  drag: number;
  weight: number;
}

// The coat arrives after the body, and its hem after the rest of it.
const COAT: Feel = { spring: 58, calm: 5.5, drag: 3.4, weight: 5 };
const HEM: Feel = { spring: 34, calm: 4, drag: 3, weight: 4 };
/** Name, length in metres and feel. Parents come before their children. */
const PARTS: [string, number, Feel, string?][] = [
  ["Tail_L", 0.27, COAT, "Thigh_L"],
  ["Tail_R", 0.27, COAT, "Thigh_R"],
  ["TailEnd_L", 0.29, HEM, "Thigh_L"],
  ["TailEnd_R", 0.29, HEM, "Thigh_R"],
  ["Hair", 0.18, { spring: 260, calm: 13, drag: 4, weight: 2 }],
  ["HairBack", 0.13, { spring: 260, calm: 13, drag: 3, weight: 2 }],
  ["CoatB_L", 0.42, COAT, "Thigh_L"],
  ["CoatB_R", 0.42, COAT, "Thigh_R"],
  ["CoatF_L", 0.32, COAT],
  ["CoatF_R", 0.32, COAT],
  ["CoatBE_L", 0.32, HEM, "Thigh_L"],
  ["CoatBE_R", 0.32, HEM, "Thigh_R"],
  ["CoatFE_L", 0.42, HEM],
  ["CoatFE_R", 0.42, HEM],
  ["Sash", 0.2, { spring: 70, calm: 5, drag: 3, weight: 7 }],
  ["SashEnd", 0.23, { spring: 30, calm: 3.5, drag: 2.6, weight: 6 }],
  ["Pony1", 0.19, { spring: 170, calm: 9, drag: 3, weight: 2 }],
  ["Pony2", 0.28, { spring: 60, calm: 5, drag: 3.2, weight: 4 }],
  ["Pony3", 0.24, { spring: 26, calm: 3.4, drag: 3.2, weight: 5 }],
  ["Slips", 0.13, { spring: 6, calm: 3, drag: 1.6, weight: 11 }],
  ["HipRope", 0.2, { spring: 34, calm: 4, drag: 2.4, weight: 7 }],
  // A real pendulum: only its weight brings it back, and it hardly slows.
  ["Bell", 0.5, { spring: 0, calm: 1.5, drag: 1.1, weight: 13 }],
  ["Watch", 0.13, { spring: 110, calm: 4, drag: 1.5, weight: 6 }],
];
export const LOOSE = /^(Tail|Hair|Watch|Halo|Dial|Coat|Sash|Pony|Slips|Sleeve|Bell|HipRope)/;

const STEP = 1 / 120;
const head = new THREE.Vector3();
const goal = new THREE.Vector3();
const dir = new THREE.Vector3();
const force = new THREE.Vector3();
const back = new THREE.Vector3();
const leg = new THREE.Vector3();
const turn = new THREE.Quaternion();
const mid = new THREE.Vector3();
const low = new THREE.Vector3();
const high = new THREE.Vector3();
const axis = new THREE.Line3();
/** from the middle of the body to the middle of the bell */
const BELL_ROOM = 0.37;

/** Which way the deep side of a wide sleeve lies at rest, in the model's own directions (see sag() in art/quill_redesign.py). */
const DEEP = new THREE.Vector3(0, 0, -1);

export class Sway {
  private parts: Loose[] = [];
  private spine: [THREE.Object3D, THREE.Object3D] | null;
  /** wide sleeves roll around the forearm so their deep side falls */
  private sleeves: { bone: THREE.Object3D; rest: THREE.Quaternion; deep: THREE.Vector3; hang: THREE.Vector3; was: THREE.Vector3 }[] = [];

  constructor(scene: THREE.Object3D) {
    scene.updateMatrixWorld(true);
    const [low, high] = [scene.getObjectByName("Hips"), scene.getObjectByName("Head")];
    this.spine = low && high ? [low, high] : null;
    for (const name of ["Sleeve_L", "Sleeve_R"]) {
      const bone = scene.getObjectByName(name);
      if (!bone) continue;
      const model = scene.getWorldQuaternion(new THREE.Quaternion());
      const deep = DEEP.clone().applyQuaternion(model).applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert());
      this.sleeves.push({ bone, rest: bone.quaternion.clone(), deep: deep.setY(0).normalize(), hang: new THREE.Vector3(0, -1, 0), was: new THREE.Vector3(NaN, 0, 0) });
    }
    for (const [name, length, feel, thigh] of PARTS) {
      const bone = scene.getObjectByName(name);
      if (!bone) continue;
      this.parts.push({
        bone, length, feel,
        rest: bone.quaternion.clone(),
        aim: new THREE.Vector3(0, 1, 0).applyQuaternion(bone.quaternion),
        tip: new THREE.Vector3(NaN, 0, 0),
        speed: new THREE.Vector3(),
        goal: new THREE.Vector3(),
        thigh: thigh ? scene.getObjectByName(thigh) ?? null : null,
      });
    }
  }

  /** Call after the body is posed. `body` faces +Z; nothing hangs below `floor`. */
  update(body: THREE.Object3D, dt: number, floor: number) {
    body.updateWorldMatrix(true, true);
    back.set(0, 0, -1).transformDirection(body.matrixWorld);
    for (const s of this.sleeves) {
      const parent = s.bone.parent!;
      head.setFromMatrixPosition(parent.matrixWorld);
      if (dt > 0) {
        // Falls down and a little back, and trails behind the arm.
        goal.set(0, -1, 0).addScaledVector(back, 0.45);
        if (s.was.distanceToSquared(head) < 1) goal.addScaledVector(force.subVectors(head, s.was).divideScalar(dt).clampLength(0, 12), -0.13);
        s.hang.lerp(goal.normalize(), 1 - Math.exp(-11 * dt));
        s.was.copy(head);
      }
      s.bone.quaternion.copy(s.rest);
      s.bone.getWorldQuaternion(turn).invert();
      dir.copy(s.hang).applyQuaternion(turn).setY(0);
      if (dir.lengthSq() > 0.01) s.bone.quaternion.multiply(turn.setFromAxisAngle(leg.set(0, 1, 0), Math.atan2(dir.x, dir.z) - Math.atan2(s.deep.x, s.deep.z)));
      s.bone.updateMatrixWorld(true);
    }
    const steps = Math.min(8, Math.ceil(dt / STEP));
    for (const p of this.parts) {
      const parent = p.bone.parent!;
      parent.matrixWorld.decompose(goal, turn, force);
      head.copy(p.bone.position).applyMatrix4(parent.matrixWorld);
      goal.copy(p.aim).applyQuaternion(turn).multiplyScalar(p.length).add(head);
      // A new round or a new ghost: no swing from the jump.
      if (!(p.tip.distanceToSquared(goal) < 2)) {
        p.tip.copy(goal);
        p.goal.copy(goal);
        p.speed.set(0, 0, 0);
      }
      const h = dt / Math.max(1, steps);
      const { spring, calm, drag, weight } = p.feel;
      for (let i = 0; i < steps; i++) {
        force.copy(goal).sub(p.goal).multiplyScalar(calm / dt); // the body's own movement carries it along
        force.addScaledVector(p.speed, -calm - drag);
        force.x += (goal.x - p.tip.x) * spring;
        force.y += (goal.y - p.tip.y) * spring - weight;
        force.z += (goal.z - p.tip.z) * spring;
        p.speed.addScaledVector(force, h);
        p.tip.addScaledVector(p.speed, h);
      }
      if (dt > 0) p.goal.copy(goal);
      dir.copy(p.tip).sub(head).normalize();
      if (p.thigh) {
        // The coat stays behind the leg.
        leg.setFromMatrixColumn(p.thigh.matrixWorld, 1).normalize();
        const least = Math.min(0.95, leg.dot(back) + 0.12);
        const now = dir.dot(back);
        if (now < least) dir.addScaledVector(back, least - now).normalize();
      }
      if (p.bone.name === "Bell" && this.spine) {
        // It knocks against the back instead of going through.
        mid.copy(head).addScaledVector(dir, p.length * 0.55);
        low.setFromMatrixPosition(this.spine[0].matrixWorld);
        high.setFromMatrixPosition(this.spine[1].matrixWorld);
        axis.set(low, high).closestPointToPoint(mid, true, low);
        mid.sub(low);
        const deep = BELL_ROOM - mid.length();
        if (deep > 0) dir.addScaledVector(mid.normalize(), deep / (p.length * 0.55)).normalize();
      }
      if (head.y + dir.y * p.length < floor) {
        dir.y = Math.min(0, (floor - head.y) / p.length);
        dir.normalize();
      }
      p.tip.copy(head).addScaledVector(dir, p.length);
      dir.applyQuaternion(turn.invert());
      p.bone.quaternion.setFromUnitVectors(p.aim, dir).multiply(p.rest);
      p.bone.updateMatrixWorld(true);
    }
  }
}
