// What cursed energy looks like: something black and restless that clings to the body, a cut that is only seen once it
// has already happened, and the black impact of a perfectly timed blow.
import * as THREE from "three";

export const COLD = "#4a63ff";
export const BLOOD = "#ff1f3d";
/** Seconds, shared by everything here. */
export const now = { value: 0 };

export const NOISE = /* glsl */ `
float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float ink3(vec3 p) { return noise3(p) * 0.6 + noise3(p * 2.3 + 7.1) * 0.28 + noise3(p * 4.9 + 3.3) * 0.12; }
`;
const END = "#include <colorspace_fragment>";

/** The skin of energy round a body: the body itself, swollen by noise and seen from the inside, so only its rim shows. */
export function auraMaterial(color: THREE.Color, power: { value: number }) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { uTime: now, uPower: power, uColor: { value: color } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      attribute float mood;
      uniform float uTime, uPower;
      varying vec3 vAt; varying float vLick;
      ${NOISE}
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec3 at = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vec3 n = normalize(mat3(modelMatrix) * objectNormal);
        float k = ink3(at * vec3(5.5, 3.2, 5.5) - vec3(0.0, uTime * 2.6, 0.0));
        float lick = smoothstep(0.42, 0.8, k);
        at += n * uPower * (0.014 + 0.075 * lick) + vec3(0.0, 1.0, 0.0) * uPower * 0.17 * lick * lick;
        vAt = at; vLick = lick;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        if (mood > -0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower; uniform vec3 uColor;
      varying vec3 vAt; varying float vLick;
      ${NOISE}
      void main() {
        float k = ink3(vAt * vec3(9.0, 5.0, 9.0) - vec3(0.0, uTime * 3.4, 0.0));
        if (k < 0.30 + 0.22 * vLick) discard;
        float rim = step(k, 0.40 + 0.20 * vLick);
        vec3 c = mix(vec3(0.006, 0.004, 0.012), uColor * (0.55 + 0.9 * uPower), rim);
        gl_FragColor = vec4(c, min(1.0, uPower * 1.4) * 0.88);
        ${END}
      }`,
  });
}

/** Black flames on both fists. */
export class Fists {
  readonly group = new THREE.Group();
  private power = { value: 0 };
  private quads: THREE.Mesh[];
  constructor(color: THREE.Color) {
    const g = new THREE.PlaneGeometry(1, 1.35).translate(0, 0.28, 0);
    this.quads = [0, 1].map((seed) => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uTime: now, uPower: this.power, uColor: { value: color }, uSeed: { value: seed * 17.3 } },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uPower, uSeed; uniform vec3 uColor; varying vec2 vUv;
          ${NOISE}
          void main() {
            vec2 p = (vUv - vec2(0.5, 0.29)) * vec2(2.0, 2.7);
            float up = max(0.0, p.y);
            float n = ink3(vec3(p.x * 2.6, p.y * 1.7 - uTime * 3.6, uSeed + uTime * 0.6));
            p.x += (n - 0.5) * 0.7 * up;
            float r = length(vec2(p.x * (1.0 + up * 0.55), p.y < 0.0 ? p.y * 1.5 : p.y * 0.62));
            float body = 0.62 - r - (n - 0.42) * 1.25 * (0.35 + up);
            if (body < 0.0) discard;
            float rim = 1.0 - smoothstep(0.015, 0.06, body);
            float vein = smoothstep(0.045, 0.0, abs(n - 0.52)) * 0.5;
            gl_FragColor = vec4(mix(vec3(0.006, 0.004, 0.012), uColor * 1.9, max(rim, vein)), 0.93);
            ${END}
          }`,
      }));
      m.renderOrder = 4;
      this.group.add(m);
      return m;
    });
  }
  update(at: THREE.Vector3[], power: number, camera: THREE.Camera) {
    this.power.value = power;
    this.group.visible = power > 0.05;
    this.quads.forEach((q, i) => {
      q.position.copy(at[i]);
      q.quaternion.copy(camera.quaternion);
      q.scale.setScalar(0.14 + 0.24 * power);
      q.translateZ(0.12);
    });
  }
  dispose() {
    this.quads[0].geometry.dispose();
    for (const q of this.quads) (q.material as THREE.Material).dispose();
  }
}

/** Shudders of the picture itself, added to what a filmed technique asks for. */
export const jolt = { strike: 0, fringe: 0, dark: 0 };

const FLASH_LIFE = 0.62;
/** The black impact: jagged black lightning with a burning edge, torn out of the spot that was hit. */
export class BlackImpact {
  readonly mesh: THREE.Mesh;
  private age = 9;
  private u = { uAge: { value: 9 }, uSeed: { value: 0 } };
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, uniforms: this.u,
      vertexShader: `varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAge, uSeed; varying vec2 vP;
        ${NOISE}
        // Straight pieces with hard corners, not a wave.
        float zig(float x, float s) { float i = floor(x); return mix(hash3(vec3(i, s, 0.0)), hash3(vec3(i + 1.0, s, 0.0)), fract(x)) - 0.5; }
        float jag(float x, float s) { return zig(x * 6.0, s) * 0.62 + zig(x * 17.0, s + 4.0) * 0.30; }
        vec2 bolt(vec2 p, vec2 d, float s, float len, float thick, float bend) {
          float along = dot(p, d), across = dot(p, vec2(-d.y, d.x));
          if (along < 0.0 || along > len) return vec2(0.0);
          across += jag(along, s) * bend * min(1.0, along * 5.0);
          float u = along / len, w = thick * pow(1.0 - u, 1.4) + 0.0015;
          return vec2(step(abs(across), w), smoothstep(w + 0.016, w, abs(across)));
        }
        void main() {
          float beat = floor(uAge * 26.0);
          float grow = smoothstep(0.0, 0.09, uAge), gone = smoothstep(0.24, ${FLASH_LIFE.toFixed(2)}, uAge);
          float core = 0.0, edge = 0.0;
          // A few long ones, thrown out unevenly, each with a branch, and a crown of short ones.
          for (int i = 0; i < 13; i++) {
            float big = step(float(i), 4.5);
            float s = float(i) * 13.7 + uSeed + floor(beat / 3.0) * 3.1;
            float a = float(i) * 2.399 + hash3(vec3(s, 1.0, 2.0)) * 1.5;
            vec2 d = vec2(cos(a), sin(a) * 0.8); d /= length(d);
            float len = mix(0.16 + 0.16 * hash3(vec3(s, 5.0, 1.0)), 0.55 + 0.42 * hash3(vec3(s, 5.0, 1.0)), big) * grow;
            float thick = mix(0.013, 0.030, big) * (1.0 - gone);
            vec2 b = bolt(vP, d, s, len, thick, 0.26);
            if (big > 0.5) {
              float k = len * (0.35 + 0.25 * hash3(vec3(s, 8.0, 3.0)));
              vec2 from = d * k - vec2(-d.y, d.x) * jag(k, s) * 0.26 * min(1.0, k * 5.0);
              float t = a + (hash3(vec3(s, 2.0, 7.0)) > 0.5 ? 0.75 : -0.75);
              b = max(b, bolt(vP - from, vec2(cos(t), sin(t)), s + 50.0, len * 0.42, thick * 0.6, 0.2));
            }
            core = max(core, b.x); edge = max(edge, b.y * (1.0 - gone));
          }
          float a = max(core * (1.0 - gone), edge);
          if (a < 0.01) discard;
          vec3 c = mix(mix(vec3(3.2, 0.10, 0.22), vec3(4.0, 2.6, 2.6), smoothstep(0.5, 1.0, edge)), vec3(0.0), core);
          gl_FragColor = vec4(c, a);
          ${END}
        }`,
    }));
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
  }
  hit(at: THREE.Vector3) {
    this.mesh.position.copy(at);
    this.age = 0;
    this.u.uSeed.value = (this.u.uSeed.value + 31.7) % 500;
  }
  /** `calm` leaves out the flashes of the whole picture. */
  update(dt: number, camera: THREE.Camera, calm: boolean) {
    this.age += dt;
    const t = this.age;
    this.mesh.visible = t < FLASH_LIFE;
    this.mesh.quaternion.copy(camera.quaternion);
    this.u.uAge.value = t;
    jolt.strike = !calm && t < 0.07 ? 1 : 0;
    jolt.fringe = calm ? 0 : 0.07 * Math.exp(-t * 6);
    jolt.dark = t < 3 ? 0.7 * Math.exp(-t * 3.2) : 0;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

const CUTS = 36;
interface Cut { age: number; life: number; wait: number; floor: boolean }
/** Cuts nobody sees coming: a white line that is there at once, then what it leaves behind. */
export class Cuts {
  readonly group = new THREE.Group();
  private list: Cut[] = [];
  private meshes: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private next = 0;
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < CUTS; i++) {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uAge: { value: 0 }, uFloor: { value: 0 }, uWay: { value: new THREE.Vector3(1, 0, 0) }, uSize: { value: new THREE.Vector2(1, 0.1) } },
        vertexShader: /* glsl */ `
          uniform vec3 uWay; uniform vec2 uSize; uniform float uFloor; varying vec2 vP;
          void main() {
            vP = uv * 2.0 - 1.0;
            vec3 mid = modelMatrix[3].xyz;
            vec3 side = uFloor > 0.5 ? normalize(cross(vec3(0.0, 1.0, 0.0), uWay)) : normalize(cross(uWay, cameraPosition - mid));
            gl_Position = projectionMatrix * viewMatrix * vec4(mid + uWay * vP.x * uSize.x * 0.5 + side * vP.y * uSize.y * 0.5, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uAge, uFloor; varying vec2 vP;
          void main() {
            // Runs from one end to the other in the first moment.
            float run = smoothstep(0.0, 0.10, uAge) * 2.2 - 1.1;
            if (vP.x > run) discard;
            float shape = pow(max(0.0, 1.0 - vP.x * vP.x), 0.8);
            float thin = mix(1.0, 0.25, smoothstep(0.12, 1.0, uAge));
            float d = abs(vP.y) / max(0.001, shape * thin);
            if (d > 1.0) discard;
            float hot = 1.0 - smoothstep(0.10, 0.45, uAge);
            float line = smoothstep(0.55, 0.15, d);
            vec3 c = mix(vec3(0.35, 0.0, 0.03) * (1.0 - uAge), vec3(2.6, 2.3, 2.3), line * hot);
            // On the ground the cut stays: a black slit with a dying edge.
            if (uFloor > 0.5) c = mix(vec3(0.95, 0.03, 0.07) * (1.0 - uAge) * step(0.55, d), vec3(2.4, 2.0, 2.0), hot * line);
            gl_FragColor = vec4(c, uFloor > 0.5 ? smoothstep(1.0, 0.7, uAge) : max(line * hot, (1.0 - uAge) * 0.85));
            ${END}
          }`,
      }));
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 7;
      this.meshes.push(m);
      this.group.add(m);
      this.list.push({ age: 9, life: 1, wait: 0, floor: false });
    }
  }
  /** One cut through a point. */
  add(at: THREE.Vector3, way: THREE.Vector3, long: number, wide: number, life = 0.34, wait = 0, floor = false) {
    const i = this.next++ % CUTS;
    const m = this.meshes[i];
    m.position.copy(at);
    m.material.uniforms.uWay.value.copy(way).normalize();
    m.material.uniforms.uSize.value.set(long, wide);
    m.material.uniforms.uFloor.value = floor ? 1 : 0;
    this.list[i] = { age: 0, life, wait, floor };
  }
  /** Cuts that cross on a body. */
  body(at: THREE.Vector3, n: number, long: number, spread = 0.02) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const tilt = (Math.random() - 0.5) * 2.2;
      this.add(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.65 + Math.random() * 0.9, (Math.random() - 0.5) * 0.35)),
        new THREE.Vector3(Math.cos(a), Math.sin(tilt), Math.sin(a)), long * (0.7 + Math.random() * 0.6), 0.07 + Math.random() * 0.05, 0.36, i * spread);
    }
  }
  /** Along the ground and through the air, all the way down a line. */
  line(from: THREE.Vector3, facing: number, long: number) {
    const way = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
    const side = new THREE.Vector3(way.z, 0, -way.x);
    const mid = (up: number, off: number) => from.clone().addScaledVector(way, long / 2 + 0.5).addScaledVector(side, off).setY(from.y + up);
    this.add(mid(1.25, 0.1), way.clone().setY(0.05), long, 0.10, 0.3);
    this.add(mid(0.75, -0.35), way.clone().setY(-0.04), long * 0.9, 0.07, 0.3, 0.03);
    this.add(mid(1.7, 0.4), way.clone().setY(-0.07), long * 0.8, 0.06, 0.3, 0.05);
    for (let i = 0; i < 3; i++) this.add(mid(0.05, (i - 1) * 0.42), way.clone().addScaledVector(side, (i - 1) * 0.03), long * (1 - i * 0.12), 0.16 - i * 0.03, 2.6, 0.02 * i, true);
  }
  update(dt: number) {
    this.list.forEach((c, i) => {
      if (c.wait > 0) c.wait -= dt;
      else c.age += dt;
      const u = c.age / c.life;
      this.meshes[i].visible = c.wait <= 0 && u < 1;
      // The flash of a lasting cut is as quick as any other.
      this.meshes[i].material.uniforms.uAge.value = c.floor ? Math.max(Math.min(0.45, c.age / 0.34), u) : u;
    });
  }
  dispose() {
    this.meshes[0].geometry.dispose();
    for (const m of this.meshes) m.material.dispose();
  }
}
