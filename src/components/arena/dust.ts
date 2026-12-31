// Dust thrown up by heavy feet: flat two-tone puffs that roll outwards, swell and break up.
import * as THREE from "three";
import { air } from "./light";

const MOST = 72;
const LIFE = 0.7;

interface Puff { at: THREE.Vector3; go: THREE.Vector3; age: number; size: number; seed: number }

const VERTEX = /* glsl */ `
attribute vec2 life;
varying vec2 vAt;
varying vec2 vLife;
void main() {
  vAt = position.xy;
  vLife = life;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform vec3 uNight;
varying vec2 vAt;
varying vec2 vLife;
void main() {
  float a = atan(vAt.y, vAt.x);
  // A lumpy cloud edge, eaten away from inside as it fades.
  float edge = 0.78 + 0.1 * sin(a * 3.0 + vLife.y * 9.0) + 0.09 * sin(a * 5.0 - vLife.y * 17.0);
  float r = length(vAt) / edge;
  float hole = smoothstep(0.35, 1.0, vLife.x) * 1.15;
  if (r > 1.0 || length(vAt - vec2(0.12, -0.22)) < hole) discard;
  vec3 c = mix(vec3(0.60, 0.56, 0.66), vec3(0.88, 0.84, 0.82), step(0.0, vAt.y + 0.35 * vAt.x + 0.08));
  gl_FragColor = vec4(c * pow(dot(uNight, vec3(0.333)), 1.8), 0.78 * (1.0 - vLife.x * 0.6));
  #include <colorspace_fragment>
}`;

const M = new THREE.Matrix4();
const SIZE = new THREE.Vector3();

export class Dust {
  readonly mesh: THREE.InstancedMesh;
  private puffs: Puff[] = [];
  private life: THREE.InstancedBufferAttribute;
  private count = 0;

  constructor() {
    const g = new THREE.PlaneGeometry(2, 2);
    this.life = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);
    g.setAttribute("life", this.life);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { uNight: air.uNight }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }), MOST);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  /** Weight lands at a spot; the dust goes out all round and is dragged a little the way the fighter moves. */
  puff(at: THREE.Vector3, size: number, vx: number, vz: number) {
    const n = Math.round(3 + size * 4);
    for (let i = 0; i < n; i++) {
      const seed = ((this.count++ * 0.618) % 1);
      const a = ((i + seed * 0.7) / n) * Math.PI * 2;
      const out = (0.7 + seed * 0.7) * size;
      this.puffs.push({
        at: at.clone().add(new THREE.Vector3(Math.sin(a) * 0.12, 0.06, Math.cos(a) * 0.12)),
        go: new THREE.Vector3(Math.sin(a) * out * 1.7 + vx * 0.1, 0.25 + seed * 0.4 * size, Math.cos(a) * out * 1.7 + vz * 0.1),
        age: 0, size: (0.17 + seed * 0.13) * (0.55 + size * 0.75), seed,
      });
    }
    this.puffs.splice(0, Math.max(0, this.puffs.length - MOST));
  }

  update(dt: number, camera: THREE.Camera) {
    this.puffs = this.puffs.filter((p) => (p.age += dt / LIFE) < 1);
    this.puffs.forEach((p, i) => {
      p.at.addScaledVector(p.go, dt);
      p.go.multiplyScalar(Math.exp(-4.5 * dt));
      M.compose(p.at, camera.quaternion, SIZE.setScalar(p.size * (0.6 + 1.1 * Math.sqrt(p.age))));
      this.mesh.setMatrixAt(i, M);
      this.life.setXY(i, p.age, p.seed);
    });
    this.mesh.count = this.puffs.length;
    this.mesh.instanceMatrix.needsUpdate = this.life.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
