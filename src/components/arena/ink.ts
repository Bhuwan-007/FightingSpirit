// The stroke a brush leaves: along the ground while gliding, through the air in a spin or a swing. It dries and breaks up.
import * as THREE from "three";

const COUNT = 256;
/** seconds until a stroke has dried up */
const GROUND = 1.1;
const AIR = 0.3;

const VERTEX = /* glsl */ `
attribute vec3 stroke; // across, along, age
varying vec3 vStroke;
void main() {
  vStroke = stroke;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform vec3 ink;
uniform float dry;
varying vec3 vStroke;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // Bristles: long thin streaks that dry from the edges inwards.
  float bristle = noise(vec2(vStroke.x * 13.0, vStroke.y * 1.3)) * 0.7 + noise(vec2(vStroke.x * 31.0, vStroke.y * 3.0)) * 0.3;
  float edge = abs(vStroke.x - 0.5) * 2.0;
  if (bristle < vStroke.z * 1.15 + edge * edge * 0.45 + dry - 0.12) discard;
  gl_FragColor = vec4(ink, 1.0);
  #include <colorspace_fragment>
}`;

export class Ink {
  readonly mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private at = new Float32Array(COUNT * 6);
  private stroke = new Float32Array(COUNT * 6);
  private born = new Float32Array(COUNT).fill(-9);
  private life = new Float32Array(COUNT).fill(1);
  private joined = new Uint8Array(COUNT);
  private next = 0;
  private time = 0;
  private along = 0;
  private wet = false;
  private last: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
  private pace: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(color: string) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("stroke", new THREE.BufferAttribute(this.stroke, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(COUNT * 6), 1).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, uniforms: { ink: { value: new THREE.Color(color) }, dry: { value: 0 } },
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
  }

  /** The two edges of the brush right now, or null while it does not paint. */
  update(edges: [THREE.Vector3, THREE.Vector3] | null, air: boolean, dt: number) {
    if (dt <= 0) return;
    this.time += dt;
    if (edges) {
      const moved = edges[0].distanceTo(this.last[0]);
      // A jump of the whole fighter starts a new stroke.
      const join = this.wet && moved < 2.2;
      if (!join || moved > 0.03) {
        // Between two frames the brush keeps the curve it was on.
        const parts = join ? Math.min(6, Math.ceil(moved / 0.12)) : 1;
        const from = this.last.map((v) => v.clone());
        const step = edges.map((v, k) => (join ? v.clone().sub(from[k]) : new THREE.Vector3()));
        const start = this.pace.map((v, k) => (v.lengthSq() > 1e-6 && join ? v.clone().setLength(step[k].length()) : step[k]));
        for (let n = 1; n <= parts; n++) {
          const u = n / parts;
          const at = edges.map((v, k) => from[k].clone().addScaledVector(start[k], u * (1 - u) * (1 - u)).addScaledVector(step[k], u * u * (3 - 2 * u) + u * u * (u - 1)));
          if (!join) at.forEach((v, k) => v.copy(edges[k]));
          this.add(at, join, moved / parts, air ? AIR : GROUND);
        }
        this.pace = step as [THREE.Vector3, THREE.Vector3];
        this.last = [edges[0].clone(), edges[1].clone()];
      }
    }
    // A quick swing leaves only a few dry hairs of ink.
    if (edges) this.material.uniforms.dry.value = air ? 0.3 : 0;
    this.wet = !!edges;
    const g = this.mesh.geometry;
    const index = g.index!.array as Uint16Array;
    let n = 0;
    for (let i = 0; i < COUNT; i++) {
      const age = (this.time - this.born[i]) / this.life[i];
      this.stroke[i * 6 + 2] = this.stroke[i * 6 + 5] = age;
      const from = (i + COUNT - 1) % COUNT;
      if (!this.joined[i] || i === this.next || (this.time - this.born[from]) / this.life[from] > 1.1) continue;
      index.set([from * 2, from * 2 + 1, i * 2, i * 2, from * 2 + 1, i * 2 + 1], n);
      n += 6;
    }
    g.setDrawRange(0, n);
    this.mesh.visible = n > 0;
    g.index!.needsUpdate = g.attributes.position.needsUpdate = g.attributes.stroke.needsUpdate = true;
  }

  private add(edges: THREE.Vector3[], join: boolean, moved: number, life: number) {
    const i = this.next;
    this.along += join ? moved : 0;
    edges.forEach((v, side) => {
      v.toArray(this.at, i * 6 + side * 3);
      this.stroke[i * 6 + side * 3] = side;
      this.stroke[i * 6 + side * 3 + 1] = this.along;
    });
    this.born[i] = this.time;
    this.life[i] = life;
    this.joined[i] = join ? 1 : 0;
    this.next = (i + 1) % COUNT;
  }
}
