// Cinder Script, drawn by hand rather than from the creator's shapes: a brush dipped in fire. It scrapes the road, writes
// a ring, stands over the head as a blade, and comes down as a burning line that splits the street.
import * as THREE from "three";
import { heightAt } from "@/game/terrain";
import { Ink } from "./ink";
import { air, LAMP_GLSL } from "./light";

const V = () => new THREE.Vector3();
const HEAT = new THREE.Color(1, 0.4, 0.11);
const LENGTH = 9.4;

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 9.1) * 0.15; }
/** Flat steps of fire, from the black ink at its rim to white. */
vec3 burn(float k) {
  vec3 c = vec3(0.030, 0.008, 0.012);
  c = mix(c, vec3(0.62, 0.050, 0.020), smoothstep(0.10, 0.14, k));
  c = mix(c, vec3(1.90, 0.340, 0.040), smoothstep(0.26, 0.31, k));
  c = mix(c, vec3(3.00, 1.050, 0.160), smoothstep(0.48, 0.54, k));
  return mix(c, vec3(4.40, 3.000, 1.300), smoothstep(0.74, 0.82, k));
}`;

// ---------------------------------------------------------------- sparks
const SPARKS = 900;
class Embers {
  readonly mesh: THREE.Mesh;
  private at = new Float32Array(SPARKS * 4); // place, share of life left
  private go = new Float32Array(SPARKS * 4); // speed, size
  private life = new Float32Array(SPARKS);
  private drift = new Float32Array(SPARKS);
  private next = 0;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.a = new THREE.InstancedBufferAttribute(this.at, 4).setUsage(THREE.DynamicDrawUsage);
    this.b = new THREE.InstancedBufferAttribute(this.go, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aAt", this.a);
    g.setAttribute("aGo", this.b);
    g.instanceCount = SPARKS;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec4 aGo;
        varying vec2 vSide; varying float vLeft;
        void main() {
          vSide = position.xy; vLeft = aAt.w;
          vec4 a = viewMatrix * vec4(aAt.xyz, 1.0);
          // Drawn out along the way it flies.
          vec3 v = mat3(viewMatrix) * aGo.xyz;
          vec2 way = length(v.xy) > 0.01 ? normalize(v.xy) : vec2(0.0, 1.0);
          // Never huge right in front of the lens.
          float size = aGo.w * (0.35 + 0.65 * aAt.w) * clamp(-a.z / 4.0, 0.12, 1.0);
          a.xy += way * position.y * (size + min(length(v.xy) * 0.022, 0.42) * clamp(-a.z / 4.0, 0.12, 1.0)) + vec2(-way.y, way.x) * position.x * size * 0.55;
          gl_Position = aAt.w > 0.0 ? projectionMatrix * a : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vSide; varying float vLeft;
        void main() {
          float k = (1.0 - abs(vSide.x)) * (1.0 - vSide.y * vSide.y);
          vec3 c = mix(vec3(1.4, 0.16, 0.03), vec3(5.0, 2.3, 0.6), smoothstep(0.25, 0.9, vLeft));
          gl_FragColor = vec4(c * k * smoothstep(0.0, 0.2, vLeft), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  /** `drift` 1 floats upwards like ash, 0 falls like a spark. */
  emit(at: THREE.Vector3, go: THREE.Vector3, wild: number, life: number, size: number, drift = 0, spread = 0.08) {
    const i = this.next;
    this.next = (i + 1) % SPARKS;
    const rnd = () => Math.random() * 2 - 1;
    this.at.set([at.x + rnd() * spread, at.y + Math.abs(rnd()) * spread, at.z + rnd() * spread, 1], i * 4);
    this.go.set([go.x + rnd() * wild, go.y + rnd() * wild * 0.7, go.z + rnd() * wild, size * (0.6 + Math.random() * 0.8)], i * 4);
    this.life[i] = life * (0.5 + Math.random());
    this.drift[i] = drift;
  }

  update(dt: number, time: number) {
    const { at, go } = this;
    for (let i = 0; i < SPARKS; i++) {
      const k = i * 4;
      if (at[k + 3] <= 0) continue;
      at[k + 3] -= dt / this.life[i];
      const ash = this.drift[i];
      const slow = Math.exp(-(0.6 + ash * 1.8) * dt);
      go[k] = go[k] * slow + ash * Math.sin(time * 2.1 + i) * 1.4 * dt;
      go[k + 2] = go[k + 2] * slow + ash * Math.cos(time * 1.7 + i * 1.3) * 1.4 * dt;
      go[k + 1] = go[k + 1] * slow + (ash ? 1.1 : -15) * dt;
      for (let n = 0; n < 3; n++) at[k + n] += go[k + n] * dt;
      if (at[k + 1] < 0.03 || (at[k + 1] < 1.23 && at[k + 2] < -5.6)) {
        const floor = heightAt(at[k], at[k + 2]) + 0.03;
        if (at[k + 1] < floor) {
          at[k + 1] = floor;
          go[k + 1] = Math.abs(go[k + 1]) * 0.35;
        }
      }
    }
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- broken road and smoke
interface Bit { at: THREE.Vector3; go: THREE.Vector3; turn: THREE.Euler; size: number; life: number; hang: number }
const LIT_VERTEX = /* glsl */ `
varying vec3 vAt; varying vec3 vN; varying vec2 vQ;
attribute vec2 life; varying vec2 vLife;
void main() {
  vec4 at = instanceMatrix * vec4(position, 1.0);
  vAt = at.xyz; vN = mat3(instanceMatrix) * normal; vQ = position.xy; vLife = life;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();

const STONES = 130;
class Rubble {
  readonly mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  constructor() {
    const g = new THREE.IcosahedronGeometry(0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.15, p.getY(i) * 0.62, p.getZ(i));
    g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: air, vertexShader: LIT_VERTEX.replace("attribute vec2 life; varying vec2 vLife;", "").replace(" vLife = life;", ""),
      fragmentShader: /* glsl */ `
        varying vec3 vAt; varying vec3 vN; varying vec2 vQ;
        ${LAMP_GLSL}
        void main() {
          vec3 n = normalize(vN);
          vec3 c = vec3(0.16, 0.22, 0.23) * (vec3(0.25, 0.36, 0.38) * (0.6 + 0.4 * n.y) * uNight * 2.0 + lampsOn(vAt, n) * 0.75);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }), STONES);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  /** `hang` 1: lifts off the road and stays there until it is let go. */
  add(at: THREE.Vector3, go: THREE.Vector3, size: number, hang = 0) {
    this.bits.push({ at: at.clone(), go: go.clone(), turn: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), size, life: 2.6 + Math.random(), hang });
    this.bits.splice(0, Math.max(0, this.bits.length - STONES));
  }
  drop() {
    for (const b of this.bits) b.hang = 0;
  }
  clear() {
    this.bits = [];
  }
  update(dt: number) {
    this.bits = this.bits.filter((b) => b.hang > 0 || (b.life -= dt) > 0);
    this.bits.forEach((b, i) => {
      if (b.hang) b.go.multiplyScalar(Math.exp(-1.1 * dt));
      else b.go.y -= 17 * dt;
      b.at.addScaledVector(b.go, dt);
      const floor = heightAt(b.at.x, b.at.z) + b.size * 0.22;
      if (b.at.y < floor && !b.hang) {
        b.at.y = floor;
        b.go.set(b.go.x * 0.45, Math.abs(b.go.y) * 0.28, b.go.z * 0.45);
      }
      const spin = b.hang ? 0.7 : Math.min(9, b.go.length() * 1.6);
      b.turn.x += spin * dt;
      b.turn.y += spin * dt * 0.7;
      this.mesh.setMatrixAt(i, M.compose(b.at, Q.setFromEuler(b.turn), S.setScalar(b.size * Math.min(1, b.life * 3))));
    });
    this.mesh.count = this.bits.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const PUFFS = 70;
class Smoke {
  readonly mesh: THREE.InstancedMesh;
  private puffs: { at: THREE.Vector3; go: THREE.Vector3; age: number; life: number; size: number; seed: number }[] = [];
  private life = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 2), 2);
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2);
    g.setAttribute("life", this.life);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: air, transparent: true, depthWrite: false, vertexShader: LIT_VERTEX,
      fragmentShader: /* glsl */ `
        varying vec3 vAt; varying vec3 vN; varying vec2 vQ; varying vec2 vLife;
        ${NOISE}
        ${LAMP_GLSL}
        void main() {
          vec2 p = vQ * 1.6 + vLife.y * 40.0;
          float thick = (1.0 - length(vQ)) * 1.5 + (cloud(p + vLife.x * 0.8) - 0.5) * 1.3 - vLife.x * 0.55;
          if (thick < 0.05) discard;
          // The side towards the flame glows, in two flat steps.
          vec3 heat = vec3(0.0);
          for (int i = 0; i < 2; i++) { vec3 to = uLamp[i] - vAt; heat += uHeat[i] / (1.0 + dot(to, to) * 0.30); }
          float body = smoothstep(0.30, 0.36, thick);
          vec3 c = mix(vec3(0.030, 0.062, 0.070), vec3(0.055, 0.105, 0.115), body) * (0.5 + uNight) + heat * mix(0.105, 0.032, body);
          gl_FragColor = vec4(c, smoothstep(0.05, 0.22, thick) * 0.62 * (1.0 - vLife.x) * smoothstep(0.0, 0.08, vLife.x));
          #include <colorspace_fragment>
        }`,
    }), PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.count = 0;
  }
  add(at: THREE.Vector3, go: THREE.Vector3, size: number, life: number) {
    this.puffs.push({ at: at.clone(), go: go.clone(), age: 0, life, size, seed: Math.random() });
    this.puffs.splice(0, Math.max(0, this.puffs.length - PUFFS));
  }
  clear() {
    this.puffs = [];
  }
  update(dt: number, camera: THREE.Camera) {
    this.puffs = this.puffs.filter((p) => (p.age += dt / p.life) < 1);
    // Furthest first, so they cover each other the right way round.
    this.puffs.sort((a, b) => b.at.distanceToSquared(camera.position) - a.at.distanceToSquared(camera.position));
    this.puffs.forEach((p, i) => {
      p.at.addScaledVector(p.go, dt);
      p.go.multiplyScalar(Math.exp(-2.2 * dt));
      p.go.y += 0.5 * dt;
      this.mesh.setMatrixAt(i, M.compose(p.at, camera.quaternion, S.setScalar(p.size * (0.5 + 1.1 * Math.sqrt(p.age)))));
      this.life.setXY(i, p.age, p.seed);
    });
    this.mesh.count = this.puffs.length;
    this.mesh.instanceMatrix.needsUpdate = this.life.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the blade, the wave and the scar
/** Fire standing on the end of the brush, turned to the camera around the staff. */
function makeBlade() {
  const u = { uTime: { value: 0 }, uPower: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime; uniform float uPower;
      ${NOISE}
      void main() {
        float x = (vUv.x - 0.5) * 2.0;
        // A brush head: narrow where it is bound, full in the middle, one point.
        float up = clamp(vUv.y, 0.001, 0.999);
        float belly = pow(up, 0.42) * pow(1.0 - up, 0.62) * 1.65;
        float lick = cloud(vec2(x * 2.2 + 5.0, vUv.y * 5.0 - uTime * 4.5));
        x += (lick - 0.5) * 0.55 * vUv.y;
        float hair = noise(vec2(x * 16.0, vUv.y * 2.2 - uTime * 3.0));
        float k = 1.0 - abs(x) / max(belly, 0.001) + (hair - 0.5) * 0.50 + (lick - 0.5) * 0.45;
        if (k < 0.04) discard;
        gl_FragColor = vec4(burn(k * 0.92 + 0.06) * (0.55 + 0.45 * uPower), smoothstep(0.04, 0.10, k));
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 5;
  m.frustumCulled = false;
  m.visible = false;
  return { mesh: m, u };
}

/** Sheets of fire along the line and across it, so it has a body from every side. All stand on the road, +z is the way it goes. */
function makeWave() {
  const at: number[] = [];
  const info: number[] = []; // along 0..1, up 0..1, seed, wide
  const card = (x0: number, z0: number, x1: number, z1: number, seed: number, high: number) => {
    for (const [e, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const z = z0 + (z1 - z0) * e;
      at.push(x0 + (x1 - x0) * e, v * high, z);
      info.push(z / LENGTH, v, seed + e * Math.hypot(x1 - x0, z1 - z0) * 0.9, z0 === z1 ? (e - 0.5) * 2 : 0);
    }
  };
  for (const [a, b, s] of [[-0.22, 0.24, 1], [0.26, -0.2, 21], [0, 0, 44]]) card(a, 0, b, LENGTH, s, 3.4);
  for (let i = 1; i < 14; i++) card(-1.05, (i / 14) * LENGTH, 1.05, (i / 14) * LENGTH, 60 + i * 7.3, 3.0);
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("info", new THREE.Float32BufferAttribute(info, 4));
  const u = { uTime: { value: 0 }, uFront: { value: 0 }, uAge: { value: 9 }, uEnd: { value: 1 } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: "attribute vec4 info; varying vec4 vInfo; varying vec3 vEye; void main() { vInfo = info; vec4 at = modelViewMatrix * vec4(position, 1.0); vEye = at.xyz; gl_Position = projectionMatrix * at; }",
    fragmentShader: /* glsl */ `
      varying vec4 vInfo; varying vec3 vEye; uniform float uTime; uniform float uFront; uniform float uAge; uniform float uEnd;
      ${NOISE}
      void main() {
        float behind = uFront - vInfo.x;
        if (behind < 0.0 || vInfo.x > uEnd) discard;
        // A crest at the front, a low fire left behind it.
        float high = (0.95 * exp(-behind * 2.6) + 0.30) * smoothstep(0.0, 0.05, behind) * exp(-max(uAge - 0.25, 0.0) * 1.5);
        high *= smoothstep(uEnd + 0.02, uEnd - 0.05, vInfo.x);
        vec2 p = vec2(vInfo.z * 1.5, vInfo.y * 2.4 - uTime * 3.4);
        float lick = cloud(p + vec2(cloud(p * 0.7) * 1.2, 0.0));
        float hair = noise(vec2(vInfo.z * 11.0, vInfo.y * 1.6 - uTime * 2.6));
        float k = (high * (0.55 + 0.9 * lick) - vInfo.y) / max(high, 0.05) * 0.85 + (hair - 0.5) * 0.34;
        k -= vInfo.w * vInfo.w * 0.75;
        // A sheet seen edge-on would show as a bright slit.
        k -= 0.9 * smoothstep(0.42, 0.10, abs(dot(normalize(cross(dFdx(vEye), dFdy(vEye))), normalize(vEye))));
        if (k < 0.05 || high < 0.02) discard;
        gl_FragColor = vec4(burn(k), smoothstep(0.05, 0.12, k));
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 5;
  m.frustumCulled = false;
  m.visible = false;
  return { mesh: m, u };
}

/** The split in the road, glowing until it cools. */
function makeScar() {
  const u = { uFront: { value: 0 }, uHot: { value: 0 }, uFade: { value: 0 }, uEnd: { value: 1 }, uTime: { value: 0 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, LENGTH + 1.4, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, LENGTH / 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: "varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform float uFront; uniform float uHot; uniform float uFade; uniform float uEnd; uniform float uTime;
      ${NOISE}
      /** Distance to the nearest edge between broken plates. */
      float plates(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        float a = 9.0, b = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y);
          float d = length(g + vec2(hash(i + g), hash(i + g + 17.0)) - f);
          if (d < a) { b = a; a = d; } else b = min(b, d);
        }
        return b - a;
      }
      void main() {
        float along = vP.y / ${LENGTH.toFixed(1)};
        if (along > uFront || along > uEnd + 0.06) discard;
        float mid = vP.x + (noise(vec2(vP.y * 1.3, 3.0)) - 0.5) * 0.9 + (noise(vec2(vP.y * 5.0, 8.0)) - 0.5) * 0.22;
        float ends = smoothstep(-0.10, 0.03, along) * smoothstep(uEnd + 0.06, uEnd - 0.04, along);
        float wide = (0.16 + 0.10 * noise(vec2(vP.y * 3.0, 1.0))) * ends;
        float core = 1.0 - abs(mid) / max(wide, 0.01);
        float reach = (1.0 - abs(mid) / (1.05 + 0.5 * noise(vec2(vP.y * 1.7, 5.0)))) * ends;
        float crack = smoothstep(0.055, 0.012, plates(vP * 2.1)) * smoothstep(0.0, 0.35, reach);
        float glow = max(core, crack * reach * 0.8);
        float pulse = 0.8 + 0.2 * noise(vec2(vP.y * 2.0 - uTime * 2.0, uTime));
        vec3 c = burn(glow * (0.35 + 0.65 * uHot) * pulse) * step(0.02, glow);
        float burnt = smoothstep(0.0, 0.6, reach) * 0.62;
        float a = max(burnt, step(0.06, glow)) * uFade;
        if (a < 0.02) discard;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -2;
  m.frustumCulled = false;
  m.visible = false;
  return { mesh: m, u };
}

/** A white-hot flash with spikes, and the ring of pressure leaving it. */
function makeFlash() {
  const u = { uAge: { value: 1 } };
  const vertexShader = "varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  const star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; uniform float uAge;
      ${NOISE}
      void main() {
        float r = length(vQ), a = atan(vQ.y, vQ.x);
        float spike = pow(noise(vec2(a * 5.1, 3.0)) * noise(vec2(a * 11.0, 7.0)), 1.5) * 2.4;
        float k = max(0.0, 0.16 + spike * 0.8 - r) * 3.0 + max(0.0, 0.34 - r) * 3.0;
        gl_FragColor = vec4(vec3(5.0, 2.6, 0.9) * k * (1.0 - uAge) * (1.0 - uAge), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; uniform float uAge;
      ${NOISE}
      void main() {
        float r = length(vQ) + (noise(vec2(atan(vQ.y, vQ.x) * 6.0, uAge * 3.0)) - 0.5) * 0.05;
        float k = smoothstep(0.86, 0.95, r) * smoothstep(1.0, 0.955, r) + 0.25 * smoothstep(0.3, 0.95, r) * step(r, 0.95);
        gl_FragColor = vec4(vec3(2.2, 0.75, 0.16) * k * (1.0 - uAge), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  star.renderOrder = 9;
  ring.renderOrder = 3;
  star.frustumCulled = ring.frustumCulled = false;
  return { star, ring, u };
}

export interface Brush {
  tip: THREE.Vector3;
  neck: THREE.Vector3;
}

export type Beat =
  /** seconds into the wind-up */
  | { kind: "wind"; t: number }
  /** 0..1 on the way down */
  | { kind: "fall"; u: number }
  | null;

export class Cinder {
  readonly group = new THREE.Group();
  /** strength of the flame at the brush, for the light it throws */
  private power = 0;
  private time = 0;
  private embers = new Embers();
  private rubble = new Rubble();
  private smoke = new Smoke();
  private blade = makeBlade();
  private wave = makeWave();
  private scar = makeScar();
  private flash = makeFlash();
  private ground = new Ink("#ff7a1c", 5.5);
  private sweep = new Ink("#ff7a1c", 0.3, 3.2);
  private mirror = new THREE.Group();
  private from = V();
  private way = V();
  private landed = -1;
  private reach = 1;
  private hit = false;
  private spot = V();
  private lifted = 0;
  private long = 0;
  private due = 0;

  constructor() {
    const fire = [this.blade.mesh, this.wave.mesh, this.embers.mesh, this.sweep.mesh];
    this.group.add(this.rubble.mesh, this.smoke.mesh, this.scar.mesh, this.flash.star, this.flash.ring, this.ground.mesh, ...fire);
    // The same fire again, upside down under the wet road.
    this.mirror.scale.y = -1;
    this.mirror.add(...fire.map((m) => {
      const c = new THREE.Mesh(m.geometry, m.material);
      c.frustumCulled = false;
      c.renderOrder = -8;
      c.userData.of = m;
      return c;
    }));
    this.group.add(this.mirror);
    this.flash.star.visible = this.flash.ring.visible = false;
  }

  /** The brush meets the road and the line runs out from there. `reach`: how far it gets, in metres. */
  land(from: THREE.Vector3, facing: number, reach: number, hit: THREE.Vector3 | null) {
    this.from.copy(from);
    this.way.set(Math.sin(facing), 0, Math.cos(facing));
    // Seen from the side, the fire stops where it catches someone.
    this.reach = Math.min(1, (hit ? Math.min(reach, Math.max(1, hit.distanceTo(from) + 0.2)) : reach) / LENGTH);
    this.landed = 0;
    this.hit = !!hit;
    this.spot.copy(hit ?? from).setY((hit ?? from).y + 1);
    for (const m of [this.wave.mesh, this.scar.mesh]) {
      m.position.copy(from).setY(from.y + (m === this.scar.mesh ? 0.02 : 0));
      m.rotation.y = facing;
    }
    this.rubble.drop();
    const side = new THREE.Vector3(this.way.z, 0, -this.way.x);
    const at = V();
    const go = V();
    for (let i = 0; i < 95; i++) {
      const u = Math.random() ** 0.8 * this.reach;
      const s = Math.random() < 0.5 ? -1 : 1;
      at.copy(from).addScaledVector(this.way, u * LENGTH).addScaledVector(side, s * 0.3 * Math.random());
      go.copy(side).multiplyScalar(s * (0.6 + Math.random() * 2.8)).addScaledVector(this.way, 1 + Math.random() * 3).setY(3 + Math.random() * 6.5);
      this.rubble.add(at, go, 0.05 + Math.random() ** 3 * 0.42);
    }
    for (let i = 0; i < 26; i++) {
      at.copy(from).addScaledVector(this.way, (i / 26) * this.reach * LENGTH).addScaledVector(side, (Math.random() - 0.5) * 1.3).setY(from.y + 0.3);
      go.copy(side).multiplyScalar((Math.random() - 0.5) * 5).setY(0.8 + Math.random() * 1.6);
      this.smoke.add(at, go, 0.55 + Math.random() * 0.75, 1.5 + Math.random() * 1.6);
    }
    for (let i = 0; i < 170; i++) {
      at.copy(from).addScaledVector(this.way, Math.random() * this.reach * LENGTH).setY(from.y + 0.1);
      go.copy(side).multiplyScalar((Math.random() - 0.5) * 9).addScaledVector(this.way, 2 + Math.random() * 6).setY(2 + Math.random() * 8);
      this.embers.emit(at, go, 1.5, 1.1, 0.018);
    }
    if (hit) for (let i = 0; i < 110; i++) {
      const a = Math.random() * Math.PI * 2;
      go.set(Math.cos(a) * 7, Math.random() * 8 - 1, Math.sin(a) * 7).addScaledVector(this.way, 5);
      this.embers.emit(this.spot, go, 3, 0.8, 0.024);
    }
  }

  stop() {
    this.landed = -1;
    this.lifted = 0;
    this.rubble.clear();
    this.smoke.clear();
  }

  update(dt: number, beat: Beat, brush: Brush | null, feet: THREE.Vector3, camera: THREE.Camera) {
    this.time += dt;
    const wind = beat?.kind === "wind" ? beat.t : beat ? 3.5 : 0;
    const want = !beat ? 0 : beat.kind === "fall" ? 1.7 : wind < 0.25 ? wind * 2 : wind < 1.5 ? 0.5 + 0.2 * Math.sin(this.time * 23) : wind < 2.36 ? 0.95 : 0.95 + (wind - 2.36) * 0.7;
    this.power += (want - this.power) * (1 - Math.exp(-14 * dt));

    // The blade grows once it is over the head, and is as long as it gets on the way down.
    const length = !beat ? 0 : beat.kind === "fall" ? 3.4 : wind < 2.4 ? 0.42 * Math.min(1, wind * 2) : 0.5 + 2.7 * Math.min(1, (wind - 2.4) / 0.75) ** 1.6;
    this.long += (length - this.long) * (1 - Math.exp(-22 * dt));
    const blade = this.blade.mesh;
    blade.visible = !!brush && this.long > 0.05;
    const dir = V();
    if (brush) {
      dir.copy(brush.tip).sub(brush.neck).normalize();
      if (blade.visible) {
        const to = V().copy(camera.position).sub(brush.neck);
        const x = V().crossVectors(dir, to).normalize();
        blade.matrixAutoUpdate = false;
        blade.matrix.makeBasis(x.clone().multiplyScalar(0.34 + this.long * 0.36), dir.clone().multiplyScalar(this.long + 0.42), V().crossVectors(x, dir)).setPosition(V().copy(brush.neck).addScaledVector(dir, 0.04));
      }
    }
    this.blade.u.uTime.value = this.time;
    this.blade.u.uPower.value = Math.min(1.4, this.power);

    // What the brush writes: flat on the road, or through the air.
    const low = !!brush && brush.tip.y < feet.y + 0.32 && beat?.kind === "wind" && wind > 0.12 && wind < 2.34;
    if (brush && low) {
      const out = V().copy(brush.tip).sub(feet).setY(0).normalize().multiplyScalar(0.11);
      const spot = V().copy(brush.tip).setY(feet.y + 0.035);
      this.ground.update([spot.clone().add(out), spot.clone().sub(out)], false, dt);
    } else this.ground.update(null, false, dt);
    const sweeping = !!brush && ((beat?.kind === "fall" && beat.u > 0.3) || (beat?.kind === "wind" && wind > 1.5 && wind < 2.34));
    this.sweep.update(sweeping ? [V().copy(brush!.tip).addScaledVector(dir, this.long * 0.92), brush!.neck.clone()] : null, true, dt);

    // A steady rate of sparks, however fast the pictures come.
    this.due += dt * (low ? 260 : beat?.kind === "fall" ? 420 : beat ? 110 : 0);
    while (this.due >= 1 && brush) {
      this.due -= 1;
      const at = V().copy(brush.tip).addScaledVector(dir, Math.random() * this.long * 0.8);
      if (low) this.embers.emit(at.setY(feet.y + 0.05), V().copy(brush.tip).sub(feet).setY(0).normalize().multiplyScalar(2.4).setY(2), 2.1, 0.55, 0.012);
      else this.embers.emit(at, V().set(0, 0.7, 0), 0.8, 1.5, 0.014, 1, 0.25);
    }
    if (!brush) this.due = 0;
    // The road lets go of its loose stones while the blade grows.
    if (beat?.kind === "wind" && wind > 1.6 && this.lifted < 34) {
      if (this.lifted / 34 < (wind - 1.6) / 1.3) {
        this.lifted++;
        const a = Math.random() * 6.283;
        const r = 0.7 + Math.random() * 2.6;
        const at = V().set(feet.x + Math.cos(a) * r, feet.y + 0.05, feet.z + Math.sin(a) * r);
        this.rubble.add(at, V().set(0, 0.7 + Math.random() * 2.4, 0), 0.03 + Math.random() ** 2 * 0.17, 1);
        if (this.lifted % 5 === 0) this.smoke.add(at, V().set(Math.cos(a) * 1.4, 0.3, Math.sin(a) * 1.4), 0.4 + Math.random() * 0.4, 1.4);
      }
    }
    if (!beat && this.landed < 0 && this.lifted) {
      this.rubble.drop();
      this.lifted = 0;
    }

    this.burnOn(dt, camera);
    this.light(brush, dir, feet, beat?.kind === "wind" ? wind : 0);
    this.embers.update(dt, this.time);
    this.rubble.update(dt);
    this.smoke.update(dt, camera);
    this.mirror.visible = feet.y < 0.1;
    for (const c of this.mirror.children as THREE.Mesh[]) {
      const of = c.userData.of as THREE.Mesh;
      c.visible = of.visible;
      if (of.matrixAutoUpdate) of.updateMatrix();
      c.matrixAutoUpdate = false;
      c.matrix.copy(of.matrix);
    }
  }

  /** The line running out, and what it leaves. */
  private burnOn(dt: number, camera: THREE.Camera) {
    if (this.landed >= 0) this.landed += dt;
    const t = this.landed;
    const on = t >= 0 && t < 7;
    const front = Math.min(1.3, 0.06 + t * 6.5);
    this.wave.mesh.visible = on && t < 3;
    this.scar.mesh.visible = on;
    Object.assign(this.wave.u.uFront, { value: front });
    this.wave.u.uAge.value = t;
    this.wave.u.uTime.value = this.time;
    this.wave.u.uEnd.value = this.scar.u.uEnd.value = this.reach;
    this.scar.u.uFront.value = front;
    this.scar.u.uTime.value = this.time;
    this.scar.u.uHot.value = Math.exp(-Math.max(0, t - 0.8) * 0.75);
    this.scar.u.uFade.value = Math.min(1, Math.max(0, (7 - t) / 2));
    if (on && t < 2.6 && Math.random() < dt * 50) this.embers.emit(V().copy(this.from).addScaledVector(this.way, Math.random() * this.reach * LENGTH), V().set(0, 1.4, 0), 0.6, 2.2, 0.015, 1, 0.5);
    if (on && t < 3 && Math.random() < dt * 7) this.smoke.add(V().copy(this.from).addScaledVector(this.way, Math.random() * this.reach * LENGTH).setY(this.from.y + 0.3), V().set(0, 1.1, 0), 0.6, 2);
    const { star, ring, u } = this.flash;
    u.uAge.value = Math.min(1, Math.max(0, t / 0.16));
    star.visible = ring.visible = on && t < 0.16;
    star.position.copy(this.hit ? this.spot : this.from).y += this.hit ? 0 : 0.5;
    star.quaternion.copy(camera.quaternion);
    star.scale.setScalar(this.hit ? 3.6 : 3);
    ring.position.copy(this.hit ? this.spot : this.from).setY(this.from.y + 0.06);
    ring.scale.setScalar(1 + u.uAge.value ** 0.5 * 8);
  }

  private light(brush: Brush | null, dir: THREE.Vector3, feet: THREE.Vector3, wind: number) {
    const t = this.landed;
    const burning = t >= 0 && t < 5;
    const flicker = 0.92 + 0.08 * Math.sin(this.time * 31) + 0.05 * Math.sin(this.time * 17.3);
    const [a, b] = air.uLamp.value;
    const [ha, hb] = air.uHeat.value;
    if (burning) {
      // Runs with the crest, then lies along the scar.
      a.copy(this.from).addScaledVector(this.way, Math.min(this.reach * 0.62, t * 6.5) * LENGTH);
      a.y += 0.9;
      ha.copy(HEAT).multiplyScalar((6.5 * Math.exp(-t * 1.5) + 1.3 * Math.exp(-t * 0.55)) * flicker);
      b.copy(this.from).addScaledVector(this.way, 0.7);
      b.y += 0.6;
      hb.copy(HEAT).multiplyScalar((3 * Math.exp(-t * 2.2) + 0.5 * Math.exp(-t * 0.6)) * flicker);
    } else {
      if (brush) a.copy(brush.tip).addScaledVector(dir, this.long * 0.4);
      a.y = Math.max(a.y, feet.y + 0.22);
      ha.copy(HEAT).multiplyScalar(this.power * 2.6 * flicker);
      // On the close-up the glow comes up from the road in front of the face.
      const face = wind > 0.75 && wind < 1.5 ? 1 : 0;
      b.copy(brush ? brush.neck : feet).sub(feet).setY(0).multiplyScalar(-0.75).add(feet).setY(feet.y + 0.95);
      hb.copy(HEAT).multiplyScalar(face * 1.7 * flicker);
    }
  }

  /** Lets go of the shared lights. */
  dispose() {
    for (const h of air.uHeat.value) h.setScalar(0);
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
  }
}
