// A drawn attack on its way: the ground it is about to cross, and a brush stroke of energy that follows its head round every bend.
import * as THREE from "three";
import { HEAD } from "@/game/path";
import { flown, headOf, type Cast } from "@/game/sim";
import { now } from "./energy";

const N = 96;
const VERTEX = /* glsl */ `
attribute vec2 way;
varying vec2 vWay;
void main() {
  vWay = way;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** Widens the stroke on the screen, so it is a ribbon from wherever it is seen. */
const FACING = /* glsl */ `
attribute vec2 way;
attribute vec3 ahead;
varying vec2 vWay;
void main() {
  vWay = way;
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vec3 along = (modelViewMatrix * vec4(ahead, 0.0)).xyz;
  vec3 out_ = cross(along, normalize(-at.xyz));
  // Coming straight at the eye it has no side, so it borrows the upright.
  out_ = normalize(out_ + vec3(0.0, 0.12, 0.0));
  at.xyz += out_ * way.y * 0.46;
  gl_Position = projectionMatrix * at;
}`;
const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;
/** vWay: how far along, 0 to 1, and across, -1 to 1. uLong: its length in metres. */
const GROUND = /* glsl */ `
uniform vec3 tint;
uniform float uHead, uLong, uFade, uTime;
varying vec2 vWay;
void main() {
  float side = abs(vWay.y);
  float edge = smoothstep(0.86, 0.9, side) * step(side, 0.985);
  // Chevrons run ahead, so it is clear which way it will come.
  float run = fract(vWay.x * uLong * 0.7 + side * 0.45 - uTime * 1.6);
  float ahead = step(uHead, vWay.x);
  float a = ahead * (0.13 + 0.42 * edge + 0.2 * step(0.8, run)) + (1.0 - ahead) * 0.3 * smoothstep(0.35, 0.0, uHead - vWay.x);
  gl_FragColor = vec4(tint, a * uFade);
  #include <colorspace_fragment>
}`;
const STROKE = /* glsl */ `
uniform vec3 tint, shade;
uniform float uHead, uLong, uFade, uTime;
varying vec2 vWay;
${NOISE}
void main() {
  float back = (uHead - vWay.x) * uLong;
  if (back < 0.0 || back > 7.0) discard;
  float u = back / 7.0;
  // A needle at the front, then blown back into strands like a brush running out of ink.
  float wide = 0.72 * pow(clamp(back / 1.5, 0.0, 1.0), 0.8) * (1.0 - u * 0.35);
  float y = vWay.y + (cloud(vec2(back * 1.1 - uTime * 7.0, 3.0)) - 0.5) * 0.5 * smoothstep(0.4, 3.0, back);
  float strands = cloud(vec2(back * 0.55 - uTime * 5.0, y * 9.0)) * 0.55 + cloud(vec2(back * 1.6 - uTime * 9.0, y * 21.0)) * 0.45;
  float body = wide - abs(y) - strands * (0.16 + u * 1.15);
  if (body < 0.0) discard;
  float core = step(abs(y), 0.13 * smoothstep(0.0, 1.0, back) * (1.0 - u) + 0.015) * step(u, 0.75);
  vec3 c = mix(shade * 0.3, mix(shade, tint, step(0.17, body)), step(0.045, body));
  c = mix(c, tint * 1.3 + 0.9, core);
  gl_FragColor = vec4(c, uFade * smoothstep(1.0, 0.8, u));
  #include <colorspace_fragment>
}`;

function ribbon() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  const way = new Float32Array(N * 4), index: number[] = [];
  for (let i = 0; i < N; i++) {
    way.set([i / (N - 1), -1, i / (N - 1), 1], i * 4);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  g.setAttribute("ahead", new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  g.setAttribute("way", new THREE.BufferAttribute(way, 2));
  g.setIndex(index);
  return g;
}

export class Trail {
  readonly group = new THREE.Group();
  private u = { tint: { value: new THREE.Color() }, shade: { value: new THREE.Color() }, uHead: { value: -1 }, uLong: { value: 1 }, uFade: { value: 0 }, uTime: now };
  private mark = { value: new THREE.Color() };
  private floor: THREE.Mesh;
  private stroke: THREE.Mesh;
  private cast: Cast | null = null;

  constructor(side: string) {
    this.mark.value.set(side);
    const make = (vertexShader: string, fragmentShader: string, tint: { value: THREE.Color }) => new THREE.Mesh(ribbon(), new THREE.ShaderMaterial({
      uniforms: { ...this.u, tint }, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.floor = make(VERTEX, GROUND, this.mark);
    this.stroke = make(FACING, STROKE, this.u.tint);
    this.floor.renderOrder = 1;
    this.stroke.renderOrder = 3;
    this.floor.frustumCulled = this.stroke.frustumCulled = false;
    this.group.add(this.floor, this.stroke);
    this.group.visible = false;
  }

  private lay(c: Cast) {
    const [flat, up] = [this.floor, this.stroke].map((m) => m.geometry.getAttribute("position") as THREE.BufferAttribute);
    const ahead = this.stroke.geometry.getAttribute("ahead") as THREE.BufferAttribute;
    let long = 0;
    for (let i = 0; i < N; i++) {
      const p = headOf(c, i / (N - 1)), a = headOf(c, (i - 1) / (N - 1)), b = headOf(c, (i + 1) / (N - 1));
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const n = Math.hypot(dx, dz) || 1;
      if (i) long += Math.hypot(p.x - a.x, p.z - a.z);
      const [sx, sz] = [(dz / n) * HEAD, (-dx / n) * HEAD];
      flat.setXYZ(i * 2, p.x - sx, p.y + 0.05, p.z - sz);
      flat.setXYZ(i * 2 + 1, p.x + sx, p.y + 0.05, p.z + sz);
      for (const k of [i * 2, i * 2 + 1]) {
        up.setXYZ(k, p.x, p.y + 1, p.z);
        ahead.setXYZ(k, dx / n, 0, dz / n);
      }
    }
    flat.needsUpdate = up.needsUpdate = ahead.needsUpdate = true;
    this.u.uLong.value = Math.max(1, long);
  }

  /** `c`: the drawn attack on its way, or none. */
  update(c: Cast | null, dt: number, alpha: number, paint: { color: string; shade: string } | null) {
    if (c && c !== this.cast) {
      this.lay(c);
      this.u.tint.value.set(paint?.color ?? this.mark.value.getStyle());
      this.u.shade.value.set(paint?.shade ?? "#1b1222");
    }
    this.cast = c;
    if (c) {
      this.u.uHead.value = flown(c, alpha);
      this.u.uFade.value = Math.min(1, (c.t + alpha) / 8);
    } else this.u.uFade.value = Math.max(0, this.u.uFade.value - dt * 4);
    this.floor.visible = !!c;
    this.group.visible = this.u.uFade.value > 0;
  }
  hide() {
    this.group.visible = false;
  }
  dispose() {
    for (const m of [this.floor, this.stroke]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
