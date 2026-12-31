"use client";

// The Ward: a temple yard where caught curses are kept for training. A black veil hangs over it, ropes and paper seals
// close the ring, and candles are the only light. Ground and cover follow src/game/terrain.ts like every map.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { heightAt, PROP_SIZE, TERRACE_HEIGHT, TERRACE_Z, type PropKind } from "@/game/terrain";
import type { GameController } from "./controller";
import { NOISE, now } from "./energy";
import { air, LAMP_GLSL, setNight } from "./light";
import { box, buildGround, field, FieldEdge, lathe, Props, R, type PropSkin } from "./shared";

const rng = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** Stone lanterns; the shader lights the yard from the same list. */
const LAMPS: [number, number][] = [[-5.2, -6.4], [5.2, -6.4], [-13.4, 2.5], [13.4, 2.5], [-9.6, 10.4], [9.6, 10.4], [0, 13.9]];
const lampY = (x: number, z: number) => (z < TERRACE_Z ? TERRACE_HEIGHT : heightAt(x, z)) + 1.32;

const focus = { value: new THREE.Vector3() };
const shared = { ...air, uTime: now, uFocus: focus, fEdge: field.edge, fOn: field.on, fGlow: field.glow };
const f = (n: number) => n.toFixed(2);
const AIR = /* glsl */ `
uniform float uTime, fEdge, fOn; uniform vec3 uFocus, fGlow;
${NOISE}
bool hides(vec3 at) {
  vec3 ray = uFocus - cameraPosition;
  float along = dot(at - cameraPosition, ray) / dot(ray, ray);
  if (along > 0.86 || distance(at, cameraPosition + ray * max(along, 0.0)) > 1.3) return false;
  return mod(gl_FragCoord.x + gl_FragCoord.y, 4.0) >= 1.0;
}
/** Cold light through the veil from above, and the candles. */
vec3 yard(vec3 at, vec3 n) {
  vec3 c = vec3(0.115, 0.125, 0.205) * (0.62 + 0.38 * n.y);
  ${LAMPS.map(([x, z], i) => `{ vec3 to = vec3(${f(x)}, ${f(lampY(x, z))}, ${f(z)}) - at; float d = dot(to, to); c += vec3(1.0, 0.47, 0.17) * (0.88 + 0.12 * noise3(vec3(uTime * 5.0, ${i}.0, 0.0))) * (0.35 + 0.65 * max(0.0, dot(n, normalize(to)))) * 1.25 / (1.0 + d * 0.30); }`).join("\n  ")}
  return c;
}
vec3 haze(vec3 c, vec3 at) {
  float d = distance(at, cameraPosition);
  c = mix(c, vec3(0.030, 0.026, 0.052), 1.0 - exp(-max(d - 10.0, 0.0) * 0.030));
  float r = length(at.xz) - fEdge;
  c = mix(c, vec3(0.004, 0.003, 0.012), fOn * step(0.0, r) * 0.9);
  return mix(c, fGlow, fOn * step(abs(r), 0.06));
}`;
const VERTEX = /* glsl */ `
varying vec2 vUv; varying vec3 vAt; varying vec3 vN;
void main() { vUv = uv; vAt = (modelMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }`;

type Kind = "fire" | "flags" | "stone" | "wood" | "dark" | "rope" | "clay" | "red";
const PAINT: Record<Kind, string> = {
  fire: `self = vec3(3.0, 1.36, 0.31) * (0.85 + 0.3 * noise3(vec3(uTime * 5.0, at.y * 6.0, at.x))); paint = vec3(0.0);`,
  // Old flagstones, each its own shade, with moss in the joints; and the ring of the seal, painted in red.
  flags: `
    vec2 g = at.xz / vec2(1.7, 1.15); g.x += 0.5 * mod(floor(g.y), 2.0);
    vec2 cell = floor(g), in_ = abs(fract(g) - 0.5);
    float own = hash3(vec3(cell, 3.0));
    float joint = smoothstep(0.470, 0.492, max(in_.x, in_.y) + (noise3(at * 5.0) - 0.5) * 0.02);
    paint = mix(vec3(0.33, 0.33, 0.40), vec3(0.45, 0.44, 0.49), floor(own * 4.0) / 4.0) * (0.72 + 0.5 * ink3(at * vec3(2.6, 1.0, 2.6)));
    paint *= mix(1.0, 0.7, step(0.60, ink3(at * 6.0 + own * 9.0)));
    paint = mix(paint, vec3(0.10, 0.14, 0.11), joint);
    float r = length(at.xz), a = atan(at.z, at.x), wear = step(0.40, ink3(at * 3.0 + 4.0));
    float seal = max(step(abs(r - 2.55), 0.05), step(abs(r - 3.35), 0.07));
    // Strokes between the two rings: signs of no real language.
    float k = floor(a * 28.0 / 6.2832), u = fract(a * 28.0 / 6.2832) - 0.5, v = (r - 2.95) / 0.30;
    seal = max(seal, step(abs(v), 0.8) * max(step(abs(u + (hash3(vec3(k, 1.0, 0.0)) - 0.5) * 0.5 * v), 0.09), step(abs(v - (hash3(vec3(k, 2.0, 0.0)) - 0.5) * 1.3), 0.13) * step(abs(u), 0.36)));
    seal = max(seal, step(abs(r - 11.9), 0.06));
    seal *= wear * step(abs(at.y), 0.2);
    paint = mix(paint, vec3(0.50, 0.045, 0.055), seal * 0.9);
    self = vec3(0.55, 0.02, 0.04) * seal * (0.22 + 0.12 * sin(uTime * 1.3 - r));`,
  stone: `paint = vec3(0.42, 0.42, 0.48) * (0.6 + 0.65 * ink3(at * 3.1)); paint = mix(paint, vec3(0.13, 0.19, 0.13), step(0.56, ink3(at * 2.2 + 5.0)) * step(0.2, n.y + 0.5) * 0.7);`,
  wood: `paint = mix(vec3(0.20, 0.115, 0.085), vec3(0.32, 0.19, 0.13), step(0.5, ink3(at * vec3(16.0, 1.2, 16.0)))) * (0.75 + 0.5 * ink3(at * 1.4));`,
  dark: `paint = vec3(0.105, 0.09, 0.125) * (0.7 + 0.6 * ink3(at * vec3(3.0, 1.0, 3.0)));`,
  rope: `paint = mix(vec3(0.42, 0.33, 0.21), vec3(0.66, 0.55, 0.37), step(0.0, sin(dot(at, vec3(30.0, 26.0, 30.0)))));`,
  clay: `paint = mix(vec3(0.36, 0.17, 0.12), vec3(0.50, 0.25, 0.16), step(0.45, ink3(at * 2.6)));`,
  red: `paint = vec3(0.46, 0.06, 0.07) * (0.7 + 0.6 * ink3(at * vec3(4.0, 1.0, 4.0)));`,
};
function skin(kind: Kind, solid = false) {
  return new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: VERTEX, side: THREE.DoubleSide,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vAt; varying vec3 vN;
      ${LAMP_GLSL}
      ${AIR}
      void main() {
        vec3 at = vAt; vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        ${solid ? "" : "if (hides(at)) discard;"}
        vec3 paint = vec3(0.3), self = vec3(0.0);
        ${PAINT[kind]}
        vec3 light = yard(at, n);
        // Two flat steps instead of a soft fall-off, as if it had been painted.
        float l = dot(light, vec3(0.4, 0.4, 0.2));
        light *= mix(0.86, 1.12, smoothstep(0.30, 0.33, l));
        vec3 c = paint * (light + lampsOn(at, n) * 0.9) + self;
        ${kind === "flags" ? "for (int k = 0; k < 2; k++) c *= 1.0 - 0.6 * smoothstep(0.75, 0.15, distance(at.xz, uBody[k].xz)) * smoothstep(1.2, 0.0, abs(uBody[k].y - at.y));" : ""}
        gl_FragColor = vec4(haze(c, at), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Paper seals: a sheet of eight, each painted once with a few strokes that spell nothing. */
function sealSheet() {
  const c = document.createElement("canvas");
  [c.width, c.height] = [512, 192];
  const x = c.getContext("2d")!;
  const r = rng(91);
  for (let i = 0; i < 8; i++) {
    const [l, w] = [i * 64, 64];
    x.fillStyle = ["#d9cda8", "#cdbf98", "#e2d8b8"][i % 3];
    x.fillRect(l, 0, w, 192);
    x.fillStyle = "rgba(90,60,30,.16)";
    for (let k = 0; k < 9; k++) x.fillRect(l + r() * w, r() * 192, 4 + r() * 22, 2 + r() * 26);
    x.strokeStyle = i % 3 === 1 ? "#14101a" : "#a3121c";
    x.lineCap = "round";
    for (let k = 0; k < 8; k++) {
      x.lineWidth = 2.5 + r() * 5;
      x.beginPath();
      const y = 16 + k * 20;
      x.moveTo(l + 14 + r() * 12, y + r() * 10);
      x.quadraticCurveTo(l + 32, y + (r() - 0.5) * 34, l + 38 + r() * 14, y + r() * 18);
      x.stroke();
    }
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(l + 33, 12);
    x.lineTo(l + 30 + r() * 6, 178);
    x.stroke();
    x.lineWidth = 2;
    x.strokeRect(l + 4, 4, w - 8, 184);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const flat = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
const tube = (pts: [number, number, number][], r: number, along = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), along, r, 6);

function roof(wide: number, deep: number, y: number, high: number, lift: number, z: number) {
  const g = new THREE.PlaneGeometry(2, 2, 40, 14);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [at.getX(i), at.getY(i)];
    at.setXYZ(i, u * wide, y + high * (1 - Math.abs(v)) ** 1.6 + lift * Math.abs(u) ** 3.4 * (0.4 + 0.6 * Math.abs(v)), z + v * deep);
  }
  g.computeVertexNormals();
  return g;
}

function buildYard() {
  const r = rng(33);
  const [stone, wood, dark, rope, red, flames]: THREE.BufferGeometry[][] = [[], [], [], [], [], []];
  const tags: { x: number; y: number; z: number; turn: number; s: number }[] = [];
  // Posts round the ring, tied together at two heights, with paper hanging off every rope.
  const N = 22;
  const posts = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2 + 0.143; const [x, z] = [Math.sin(a) * (R + 0.5), Math.cos(a) * (R + 0.5)]; return { x, z, y: z < TERRACE_Z ? TERRACE_HEIGHT : 0, lean: (r() - 0.5) * 0.1 }; });
  posts.forEach((p, i) => {
    wood.push(new THREE.CylinderGeometry(0.09, 0.12, 2.5, 7).rotateZ(p.lean).translate(p.x, p.y + 1.2, p.z));
    red.push(new THREE.CylinderGeometry(0.125, 0.125, 0.16, 8).translate(p.x, p.y + 2.05, p.z));
    const q = posts[(i + 1) % N];
    for (const h of [2.05, 1.25]) {
      const at = (t: number): [number, number, number] => [p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t + h - Math.sin(t * Math.PI) * 0.26, p.z + (q.z - p.z) * t];
      rope.push(tube([at(0), at(0.25), at(0.5), at(0.75), at(1)], h > 2 ? 0.05 : 0.026, 10));
      if (h > 2) for (const t of [0.2, 0.4, 0.6, 0.8]) if (r() < 0.86) { const [x, y, z] = at(t); tags.push({ x, y: y - 0.03, z, turn: Math.atan2(p.x, p.z) + (r() - 0.5) * 0.5, s: 0.8 + r() * 0.4 }); }
    }
  });
  for (const [x, z] of LAMPS) {
    const y = z < TERRACE_Z ? TERRACE_HEIGHT : 0;
    stone.push(lathe([[0, 0], [0.42, 0], [0.42, 0.16], [0.2, 0.24], [0.16, 0.95], [0.34, 1.05], [0.34, 1.12], [0, 1.12]], 6).translate(x, y, z), lathe([[0, 1.52], [0.56, 1.5], [0.5, 1.6], [0.14, 1.86], [0.08, 2.02], [0, 2.06]], 6).translate(x, y, z));
    for (let i = 0; i < 4; i++) stone.push(box(0.06, 0.4, 0.06, x + Math.cos(i * 1.571 + 0.785) * 0.26, y + 1.32, z + Math.sin(i * 1.571 + 0.785) * 0.26));
    flames.push(new THREE.SphereGeometry(0.1, 8, 6).scale(1, 1.6, 1).translate(x, y + 1.3, z));
  }
  // The hall the ward belongs to: shut, sealed, and too big.
  const z = -15.5;
  const y = TERRACE_HEIGHT;
  stone.push(box(26, 0.8, 7, 0, y + 0.4, z));
  for (let i = 0; i < 8; i++) wood.push(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 10).translate(-11.2 + i * 3.2, y + 3.4, z + 2.9));
  dark.push(box(23.6, 5.2, 0.4, 0, y + 3.4, z + 1.4), box(25, 0.5, 0.6, 0, y + 5.9, z + 2.9), roof(16, 6, y + 6, 3.4, 1.5, z), roof(16.2, 6.2, y + 5.75, 3.4, 1.5, z), roof(10.5, 4, y + 10.4, 3.3, 1.5, z), box(18, 2.6, 5, 0, y + 9.4, z));
  for (let i = -5; i <= 5; i++) wood.push(box(0.12, 4.2, 0.14, i * 2.1, y + 2.9, z + 1.66), box(2.1, 0.1, 0.14, i * 2.1, y + 3.2, z + 1.66));
  red.push(box(4.6, 5.0, 0.3, 0, y + 3.2, z + 1.6));
  // One great rope over the door, thick as a body.
  rope.push(tube([[-7, y + 5.7, z + 3.4], [-3.6, y + 5.0, z + 3.6], [0, y + 4.8, z + 3.7], [3.6, y + 5.0, z + 3.6], [7, y + 5.7, z + 3.4]], 0.34, 40));
  for (let i = 0; i < 26; i++) tags.push({ x: (r() - 0.5) * 21, y: y + 2.2 + r() * 3, z: z + 1.86, turn: 0, s: 0.9 + r() * 0.9 });
  for (let i = 0; i < 7; i++) tags.push({ x: (i - 3) * 1.7, y: y + 4.7, z: z + 4.05, turn: 0, s: 2.1 });
  // Gates and dead trees outside the ropes.
  for (const s of [-1, 1]) {
    const gx = s * 19.5;
    for (const o of [-2.4, 2.4]) red.push(new THREE.CylinderGeometry(0.28, 0.34, 7, 10).translate(gx, 3.5, 3 + o));
    red.push(box(0.55, 0.55, 8.4, gx, 7.2, 3), box(0.4, 0.4, 6.2, gx, 5.9, 3));
  }
  const branch = (from: THREE.Vector3, way: THREE.Vector3, long: number, w: number, deep: number) => {
    const mid = from.clone().addScaledVector(way, long * 0.5).add(new THREE.Vector3((r() - 0.5) * long * 0.25, 0, (r() - 0.5) * long * 0.25));
    const end = from.clone().addScaledVector(way, long);
    const g = new THREE.CylinderGeometry(w * 0.6, w, 1, 5);
    for (const [p, q, k] of [[from, mid, 1], [mid, end, 0.7]] as const) dark.push(g.clone().scale(k, p.distanceTo(q) * 1.05, k).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2));
    if (deep) for (let i = 0; i < 3; i++) branch(i ? mid : end, way.clone().add(new THREE.Vector3((r() - 0.5) * 1.7, r() * 0.5, (r() - 0.5) * 1.7)).normalize(), long * 0.62, w * 0.55, deep - 1);
  };
  for (let i = 0; i < 15; i++) {
    const a = -1.9 + (i / 14) * 3.8 + (r() - 0.5) * 0.1;
    const d = 20 + r() * 9;
    branch(new THREE.Vector3(Math.sin(a) * d, -0.2, Math.cos(a) * d), new THREE.Vector3((r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3).normalize(), 3.4 + r() * 1.6, 0.34, 3);
  }
  // Rows of small markers for what has been put away here.
  for (let i = 0; i < 60; i++) {
    const a = r() * Math.PI * 2, d = 15.4 + r() * 6;
    const [x, zz] = [Math.sin(a) * d, Math.cos(a) * d];
    if (zz < TERRACE_Z - 2 || (Math.abs(x) > 17 && Math.abs(zz - 3) < 3.5)) continue;
    const h = 0.6 + r() * 0.8;
    stone.push(new THREE.BoxGeometry(0.42, h, 0.26).rotateY(r() * 6).rotateZ((r() - 0.5) * 0.3).translate(x, h / 2 - 0.05, zz));
  }
  return { stone: flat(stone), wood: flat(wood), dark: flat(dark), rope: flat(rope), red: flat(red), flames: flat(flames), tags };
}

function Yard() {
  const g = useMemo(() => ({ ...buildYard(), ground: buildGround() }), []);
  const m = useMemo(() => ({ flags: skin("flags", true), stone: skin("stone"), step: skin("stone", true), wood: skin("wood"), dark: skin("dark"), rope: skin("rope"), red: skin("red"), flame: skin("fire") }), []);
  const floor = useMemo(() => {
    const plane = new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2);
    const deck = box(90, TERRACE_HEIGHT, 30, 0, TERRACE_HEIGHT / 2, TERRACE_Z - 15);
    return { plane, deck };
  }, []);
  const seals = useMemo(() => {
    const sheet = new THREE.PlaneGeometry(0.26, 0.72, 1, 6).translate(0, -0.36, 0);
    const mesh = new THREE.InstancedMesh(sheet, new THREE.ShaderMaterial({
      uniforms: { ...shared, uMap: { value: sealSheet() } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv; varying vec3 vAt; varying vec3 vN;
        void main() {
          vec3 o = instanceMatrix[3].xyz; float own = fract(o.x * 3.7 + o.z * 1.9);
          vUv = vec2((floor(own * 8.0) + uv.x) / 8.0, uv.y);
          vec4 at = instanceMatrix * vec4(position, 1.0);
          float hang = -position.y;
          // Stirred by something other than wind.
          at.xyz += normalize(mat3(instanceMatrix) * normal) * hang * hang * 0.55 * (sin(uTime * 1.7 + own * 40.0) + 0.5 * sin(uTime * 4.3 + own * 90.0));
          vAt = at.xyz; vN = normalize(mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec2 vUv; varying vec3 vAt; varying vec3 vN;
        ${LAMP_GLSL}
        ${AIR}
        void main() {
          if (hides(vAt)) discard;
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
          vec3 p = texture2D(uMap, vUv).rgb;
          vec3 c = p * (yard(vAt, n) * 1.3 + vec3(0.07) + lampsOn(vAt, n));
          c += vec3(0.7, 0.03, 0.05) * step(0.18, p.r - p.g) * 0.35;
          gl_FragColor = vec4(haze(c, vAt), 1.0);
          #include <colorspace_fragment>
        }`,
    }), g.tags.length);
    const o = new THREE.Object3D();
    g.tags.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.turn, 0); o.scale.setScalar(t.s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    mesh.frustumCulled = false;
    return mesh;
  }, [g]);
  return (
    <>
      <mesh geometry={floor.plane} material={m.flags} />
      <mesh geometry={floor.deck} material={m.step} />
      <mesh geometry={g.ground.terrace} material={m.step} position-y={0.004} />
      <mesh geometry={g.ground.stairs} material={m.step} />
      <mesh geometry={g.ground.edges} material={m.wood} />
      <mesh geometry={g.ground.rails} material={m.red} />
      <mesh geometry={g.stone} material={m.stone} /><mesh geometry={g.wood} material={m.wood} /><mesh geometry={g.dark} material={m.dark} />
      <mesh geometry={g.rope} material={m.rope} /><mesh geometry={g.red} material={m.red} /><mesh geometry={g.flames} material={m.flame} />
      <primitive object={seals} />
    </>
  );
}

/** The veil: a dome of falling ink that nothing gets out of. */
export function Veil() {
  const mesh = useMemo(() => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(120, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: shared,
      vertexShader: "varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 vD; ${AIR}
        void main() {
          vec3 d = normalize(vD);
          float a = atan(d.x, d.z), h = max(d.y, 0.0);
          // Long runs that start at the top and never reach the ground.
          float run = ink3(vec3(cos(a) * 9.0, sin(a) * 9.0, h * 1.6 + uTime * 0.05));
          float end = 0.05 + 0.30 * ink3(vec3(cos(a) * 16.0, sin(a) * 16.0, 2.0));
          vec3 c = mix(vec3(0.105, 0.072, 0.150), vec3(0.014, 0.010, 0.030), smoothstep(end - 0.05, end + 0.16, h));
          c *= 0.62 + 0.75 * smoothstep(0.38, 0.62, run);
          c = mix(c, vec3(0.006, 0.004, 0.014), step(0.60, run) * smoothstep(0.03, 0.25, h));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    o.renderOrder = -10;
    o.frustumCulled = false;
    return o;
  }, []);
  useFrame(({ camera }) => mesh.position.set(camera.position.x, 0, camera.position.z));
  return <primitive object={mesh} />;
}

const FLAKES = 420;
/** Ash of old seals, drifting upwards. */
export function Ash() {
  const mesh = useMemo(() => {
    const r = rng(8);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -0.5, 0, 1, -0.3, 0, 0.2, 0.9, 0]), 3));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: FLAKES * 4 }, () => r())), 4));
    g.instanceCount = FLAKES;
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime; varying float vHot;
        void main() {
          vec3 b = vec3(26.0, 9.0, 26.0);
          vec3 at = aSeed.xyz * b + vec3(sin(uTime * 0.3 + aSeed.w * 30.0), uTime * (0.25 + 0.4 * aSeed.w), cos(uTime * 0.23 + aSeed.w * 50.0));
          at = mod(at - cameraPosition, b) - b * 0.5 + cameraPosition;
          float t = uTime * (1.0 + aSeed.w * 2.0) + aSeed.x * 20.0;
          vec2 p = mat2(cos(t), -sin(t), sin(t), cos(t)) * position.xy * vec2(1.0, sin(t * 1.3)) * (0.012 + 0.02 * aSeed.w);
          vHot = step(0.86, aSeed.y);
          vec4 v = viewMatrix * vec4(at, 1.0); v.xy += p; gl_Position = projectionMatrix * v;
          if (at.y < 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `varying float vHot; void main() { gl_FragColor = vec4(mix(vec3(0.16, 0.14, 0.22), vec3(1.9, 0.55, 0.16), vHot), 0.8);\n#include <colorspace_fragment>\n }`,
    }));
    o.frustumCulled = false;
    o.renderOrder = 5;
    return o;
  }, []);
  return <primitive object={mesh} />;
}

function buildSkin(): PropSkin {
  const { pillar, urn, stone } = PROP_SIZE;
  const wrap = (r: number, y: number, n: number) => mergeGeometries(Array.from({ length: n }, (_, i) => new THREE.TorusGeometry(r, 0.04, 6, 20).rotateX(Math.PI / 2 + 0.06).translate(0, y + i * 0.075, 0)));
  const tag = (r: number, y: number, h: number, n: number) => mergeGeometries(Array.from({ length: n }, (_, i) => new THREE.PlaneGeometry(0.24, h).translate(0, y, r).rotateY((i / n) * Math.PI * 2 + 0.3)));
  const paper = new THREE.ShaderMaterial({ uniforms: { ...shared, uMap: { value: sealSheet() } }, side: THREE.DoubleSide, vertexShader: VERTEX, fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; varying vec3 vAt; varying vec3 vN; ${LAMP_GLSL} ${AIR} void main() { vec3 n = normalize(vN); vec3 p = texture2D(uMap, vec2(vUv.x / 8.0, vUv.y)).rgb; gl_FragColor = vec4(haze(p * (yard(vAt, n) * 1.3 + vec3(0.06) + lampsOn(vAt, n)), vAt), 1.0);\n#include <colorspace_fragment>\n }` });
  const [u, h] = [urn.r, urn.height];
  const jar = lathe([[0, 0], [u * 0.6, 0], [u * 0.95, h * 0.3], [u, h * 0.55], [u * 0.75, h * 0.82], [u * 0.5, h * 0.88], [u * 0.58, h], [0, h]], 18);
  const rock = new THREE.IcosahedronGeometry(1, 2);
  const at = rock.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const k = 1 + 0.13 * Math.sin(x * 4 + y * 3) * Math.cos(z * 5 - y);
    at.setXYZ(i, x * k * stone.r * 1.05, Math.max(0, (y * k * 0.62 + 0.42) * stone.height), z * k * stone.r * 1.05);
  }
  rock.computeVertexNormals();
  const post = new THREE.CylinderGeometry(pillar.r * 0.62, pillar.r * 0.74, pillar.height, 9).translate(0, pillar.height / 2, 0);
  return {
    parts: {
      pillar: [{ g: post, m: skin("wood", true) }, { g: wrap(pillar.r * 0.7, 1.5, 4), m: skin("rope", true) }, { g: tag(pillar.r * 0.78, 1.12, 0.62, 3), m: paper }],
      urn: [{ g: jar, m: skin("clay", true) }, { g: wrap(u * 0.62, h * 0.84, 1), m: skin("rope", true) }, { g: tag(u * 1.02, h * 0.52, 0.4, 2), m: paper }],
      stone: [{ g: rock, m: skin("stone", true) }, { g: wrap(stone.r * 1.04, stone.height * 0.52, 2), m: skin("rope", true) }, { g: tag(stone.r * 1.1, stone.height * 0.36, 0.42, 4), m: paper }],
    } satisfies PropSkin["parts"],
    line: new THREE.MeshBasicMaterial({ color: "#05040a", side: THREE.BackSide }), lineWidth: 0.022,
    chip: new THREE.MeshBasicMaterial({ color: "#ffffff" }), chipColor: { pillar: "#4a2f26", urn: "#6b3426", stone: "#55555f" } satisfies Record<PropKind, string>,
  };
}

export default function Ward({ game }: { game: GameController }) {
  const props = useMemo(() => buildSkin(), []);
  useEffect(() => {
    setNight("#a9b2dc", "#8a7cff", 0.55);
    return () => setNight(null);
  }, []);
  useFrame(() => {
    const p = game.state.fighters[0];
    focus.value.set(p.x, p.y + 1, p.z);
  });
  return (
    <>
      <Veil />
      <Yard />
      <Props game={game} skin={props} />
      <Ash />
      <FieldEdge game={game} />
    </>
  );
}
