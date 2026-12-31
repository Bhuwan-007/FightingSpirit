"use client";

// The shrine a mastered fighter can open: black water without a shore, a gate of bones with jaws for a door, and a dead
// sun behind it. It takes the place of the map for as long as the domain is open, and keeps the map's floor heights.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PROP_SIZE, STAIR_FOOT_Z, STAIR_HALF, STAIRS, TERRACE_HEIGHT, TERRACE_Z, type PropKind } from "@/game/terrain";
import type { GameController } from "./controller";
import { NOISE, now } from "./energy";
import { CLASH_BEATS, OPEN_BEATS } from "./film";
import { air, setNight, weather } from "./light";
import { FieldEdge } from "./shared";

const [BONE, DARK, WOOD, BLACK] = ["#a3968c", "#46302f", "#241014", "#070305"];
const SHRINE_Z = -21;

const rng = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function paint(g: THREE.BufferGeometry, color: string, glow = 0) {
  const out = g.index ? g.toNonIndexed() : g;
  const n = out.attributes.position.count;
  const c = new THREE.Color(color);
  const at = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) at.set([c.r, c.g, c.b, glow], i * 4);
  out.setAttribute("tint", new THREE.BufferAttribute(at, 4));
  out.deleteAttribute("uv");
  return out;
}

/** A tube that narrows: horns, ribs, tusks. */
function horn(points: THREE.Vector3[], thick: (t: number) => number, color: string, along = 18, round = 8) {
  const path = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(path, along, 1, round);
  const at = g.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    const c = path.getPointAt(i / along);
    for (let j = 0; j <= round; j++) {
      const k = i * (round + 1) + j;
      p.fromBufferAttribute(at, k).sub(c).multiplyScalar(thick(i / along)).add(c);
      at.setXYZ(k, p.x, p.y, p.z);
    }
  }
  g.computeVertexNormals();
  return paint(g, color);
}

function skull(size: number, x: number, y: number, z: number, turn: number, nod: number) {
  const parts = [
    paint(new THREE.SphereGeometry(0.5, 10, 8).scale(0.86, 0.9, 1), BONE),
    paint(new THREE.BoxGeometry(0.46, 0.3, 0.42).translate(0, -0.42, 0.2), BONE),
    ...[-0.19, 0.19].map((s) => paint(new THREE.SphereGeometry(0.15, 7, 6).translate(s, -0.06, 0.4), BLACK)),
    paint(new THREE.ConeGeometry(0.07, 0.16, 4).translate(0, -0.26, 0.45), BLACK),
    ...[-0.12, 0, 0.12].map((s) => paint(new THREE.BoxGeometry(0.02, 0.16, 0.04).translate(s, -0.5, 0.42), BLACK)),
  ];
  return mergeGeometries(parts).scale(size, size, size).rotateX(nod).rotateY(turn).translate(x, y, z);
}

/** A curved roof with its corners turned up, thin at the edge. */
function roof(wide: number, deep: number, y: number, high: number, lift: number) {
  const g = new THREE.PlaneGeometry(2, 2, 36, 12);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [at.getX(i), at.getY(i)];
    at.setXYZ(i, u * wide * (1 + 0.04 * v * v), y + high * (1 - Math.abs(v)) ** 1.7 + lift * Math.abs(u) ** 3.2, v * deep);
  }
  g.computeVertexNormals();
  const under = g.clone().translate(0, -0.28, 0);
  return [paint(g, WOOD), paint(under, BLACK)];
}

function shrine() {
  const r = rng(77);
  const parts: THREE.BufferGeometry[] = [];
  // Pillars of vertebrae.
  for (const x of [-8.2, -4.4, 4.4, 8.2]) for (let i = 0; i < 11; i++) {
    const y = 0.45 + i * 0.86;
    const w = 0.62 - i * 0.012;
    parts.push(paint(new THREE.CylinderGeometry(w, w * 1.12, 0.6, 9).translate(x, y, 0), BONE));
    parts.push(paint(new THREE.CylinderGeometry(w * 0.72, w * 0.72, 0.3, 8).translate(x, y + 0.43, 0), DARK));
    for (const a of [0.5, Math.PI - 0.5, Math.PI / 2]) parts.push(paint(new THREE.ConeGeometry(0.17, 0.95, 5).rotateZ(-Math.PI / 2).translate(w + 0.3, 0, 0).rotateY(-a).translate(x, y, 0), BONE));
  }
  // The mouth: gums, two rows of teeth, and a red throat.
  const ring = (a: number, k = 1): [number, number] => [Math.cos(a) * 3.7 * k, 4.1 + Math.sin(a) * 3.5 * k];
  const gum = Array.from({ length: 25 }, (_, i) => V(...ring((i / 24) * Math.PI * 2), 0.5));
  parts.push(horn(gum, () => 0.52, "#4a0f18", 60, 8));
  for (let i = 0; i < 26; i++) {
    const a = ((i + 0.5) / 26) * Math.PI * 2;
    const long = (Math.abs(Math.sin(a)) > 0.45 ? 1.5 : 0.8) * (0.75 + 0.5 * r()) * (i % 4 === 1 ? 1.35 : 1);
    const [x, y] = ring(a, 0.95);
    parts.push(paint(new THREE.ConeGeometry(0.27, long, 6).translate(0, long / 2, 0).rotateZ(a + Math.PI / 2 + (r() - 0.5) * 0.25).translate(x, y, 0.62), BONE));
  }
  parts.push(paint(new THREE.CircleGeometry(3.7, 40).translate(0, 4.1, -0.35), "#7a0410", 1));
  // Eyes that never close, over the door.
  for (const [x, y, s] of [[-2.1, 9.1, 0.42], [2.1, 9.1, 0.42], [-0.9, 9.5, 0.3], [0.9, 9.5, 0.3]]) parts.push(paint(new THREE.SphereGeometry(s, 10, 8).scale(1.7, 0.55, 0.6).translate(x, y, 1.05), "#ff2438", 2));
  parts.push(paint(new THREE.BoxGeometry(18.6, 1.0, 1.7).translate(0, 9.3, 0), WOOD), paint(new THREE.BoxGeometry(14.4, 2.2, 1.5).translate(0, 12.2, 0), WOOD));
  parts.push(...roof(12.6, 3.8, 10.1, 1.7, 2.1), ...roof(9.4, 3.2, 13.5, 2.3, 2.3));
  // Ribs hang under the lower eaves like a fringe.
  for (let i = 0; i < 27; i++) {
    const x = (i - 13) * 0.86;
    const long = 1.0 + r() * 1.1;
    parts.push(horn([V(x, 10.1 + 2.1 * Math.abs(x / 12.6) ** 3.2, 3.4), V(x + 0.05, 9.6 - long * 0.4, 3.75), V(x * 0.99, 9.5 - long, 3.3)], (t) => 0.13 * (1 - t) + 0.012, BONE, 6, 5));
  }
  // Horns off the ridge.
  for (const s of [-1, 1]) {
    parts.push(horn([V(s * 5.4, 15.4, 0), V(s * 9.6, 16.6, 0.3), V(s * 12.2, 20.2, 0.8), V(s * 10.6, 24.6, 1.6)], (t) => 0.95 * (1 - t) ** 0.8 + 0.03, BONE, 26, 9));
    parts.push(horn([V(s * 2.6, 15.8, 0), V(s * 4.4, 17.6, 0.6), V(s * 4.3, 20.4, 1.5)], (t) => 0.52 * (1 - t) ** 0.8 + 0.02, BONE, 18, 8));
    parts.push(horn([V(s * 11.6, 0, 2), V(s * 13.4, 4.8, 4.4), V(s * 11.4, 8.6, 7.6)], (t) => 0.62 * (1 - t) ** 0.7 + 0.03, BONE, 20, 8));
  }
  // What was brought here: heaps of skulls on both sides of the way in.
  for (let i = 0; i < 150; i++) {
    const s = i % 2 ? 1 : -1;
    const u = r();
    const x = s * (4.6 + u * 9.5);
    const far = 2.6 + r() * 3.6;
    const heap = Math.max(0, 1 - Math.abs(u - 0.4) * 1.7) * 2.7 * (1 - (far - 2.6) / 4.4);
    parts.push(skull(0.62 + r() * 0.5, x, 0.3 + heap * (0.35 + 0.65 * r()), far, (r() - 0.5) * 1.6, (r() - 0.3) * 0.5));
  }
  return mergeGeometries(parts).scale(0.92, 0.92, 0.92).translate(0, TERRACE_HEIGHT, SHRINE_Z);
}

/** The bed of the river: gates that lead down into it, one behind the other, none of them straight. */
function gates() {
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(41);
  for (let i = 0; i < 6; i++) {
    const g: THREE.BufferGeometry[] = [];
    const [w, h] = [5.4 + i * 1.5, 9 + i * 2.4];
    for (const s of [-1, 1]) g.push(paint(new THREE.CylinderGeometry(0.42 + i * 0.05, 0.55 + i * 0.05, h, 10).rotateZ(s * 0.05).translate(s * w, h / 2 - 0.5, 0), WOOD));
    g.push(paint(new THREE.BoxGeometry(w * 2.1, 0.55, 0.6).translate(0, h * 0.76, 0), WOOD));
    g.push(...roof(w * 1.42, 0.75, h - 0.6, 0.5, 1.1));
    // Weed and hair hanging off it.
    for (let k = 0; k < 15; k++) {
      const x = (r() - 0.5) * w * 2.3;
      const long = 1.4 + r() * h * 0.42;
      g.push(horn([V(x, h - 0.5, 0.5), V(x + (r() - 0.5) * 0.5, h - long * 0.5, 0.75), V(x + (r() - 0.5) * 0.8, h - long, 0.6)], (t) => 0.10 * (1 - t) + 0.012, BLACK, 6, 4));
    }
    parts.push(mergeGeometries(g).rotateZ((r() - 0.5) * 0.12).rotateY((r() - 0.5) * 0.16).translate((r() - 0.5) * 2.2, 0, 7 - i * 4.4));
  }
  // An eye at the far end, half open.
  parts.push(paint(new THREE.SphereGeometry(2.6, 24, 12).scale(1.7, 0.42, 0.3).translate(0, 8.2, -16), "#ff2438", 2), paint(new THREE.SphereGeometry(0.95, 16, 10).scale(0.5, 1.12, 0.6).translate(0, 8.2, -15.2), BLACK));
  return mergeGeometries(parts).translate(0, TERRACE_HEIGHT, SHRINE_Z);
}
/** An arm as tall as a house, reaching up out of the water. */
function arm(x: number, z: number, h: number, s: number, r: () => number) {
  const top = V(x - s * 2.6, h, z + 0.6);
  const parts = [horn([V(x, -1, z), V(x + s * 1.6, h * 0.45, z + 0.3), top], (t) => 0.72 - 0.34 * t, BONE, 16, 8), paint(new THREE.SphereGeometry(0.62, 9, 7).scale(0.8, 1.15, 1).translate(top.x, top.y + 0.3, top.z), BONE)];
  for (let i = 0; i < 5; i++) {
    const o = (i - 2) * 0.36;
    const bend = 0.7 + r() * 1.1;
    parts.push(horn([V(top.x, top.y + 0.6, top.z + o * 0.6), V(top.x - s * 0.5, top.y + 1.5 - Math.abs(o) * 0.4, top.z + o * 1.5), V(top.x - s * bend * 1.2, top.y + 2.1 - bend * 0.5, top.z + o * 1.9)], (t) => 0.17 * (1 - 0.7 * t), BONE, 8, 6));
  }
  return parts;
}

/** The rest of the place: the raised floor with its stairs, and ribs standing out of the water all round. */
function ground(river: boolean) {
  const parts = [paint(new THREE.BoxGeometry(120, TERRACE_HEIGHT, 40).translate(0, TERRACE_HEIGHT / 2 - 0.02, TERRACE_Z - 20), "#2b171b")];
  const run = (STAIR_FOOT_Z - TERRACE_Z) / 6;
  for (const x of STAIRS) for (let i = 0; i < 6; i++) {
    const h = (TERRACE_HEIGHT * (i + 1)) / 6;
    parts.push(paint(new THREE.BoxGeometry(STAIR_HALF * 2 + 0.2, h, run).translate(x, h / 2 - 0.03, STAIR_FOOT_Z - run * (i + 0.5)), i % 2 ? "#341c20" : "#3d2226"));
  }
  const r = rng(5);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const z = -13 + i * 5.2;
    const x = s * (18.5 + Math.sin(i * 1.7) * 1.2);
    const h = 9.5 + 3 * r();
    if (river) {
      parts.push(...arm(x, z, h * 0.62, s, r));
      continue;
    }
    parts.push(horn([V(x, -1, z), V(x + s * 2.4, h * 0.45, z + 0.4), V(x + s * 0.4, h * 0.85, z + 0.9), V(x - s * 4.6, h, z + 1.3)], (t) => 0.7 * (1 - t) ** 0.7 + 0.05, i % 3 ? BONE : DARK, 20, 7));
  }
  for (let i = 0; i < (river ? 0 : 34); i++) {
    const a = r() * Math.PI * 2;
    const d = 15 + r() * 9;
    if (Math.sin(a) * d > -5 ) parts.push(skull(0.7 + r() * 0.7, Math.cos(a) * d, 0.05, Math.sin(a) * d, r() * 6.3, -0.4 * r()));
  }
  return mergeGeometries(parts);
}

/** What stands where the map had something to hide behind. */
function relic(kind: PropKind) {
  const { r, height: h } = PROP_SIZE[kind];
  if (kind === "urn") return mergeGeometries([skull(r * 1.7, 0, r * 0.8, 0, 0.3, -0.1), skull(r * 1.1, r * 0.8, r * 0.5, 0.2, 1.1, 0.1), skull(r, -r * 0.7, r * 0.45, 0.3, -0.7, 0)]);
  if (kind === "stone") return mergeGeometries([skull(h * 1.05, 0, h * 0.55, 0, 0.5, -0.25)]);
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const y = 0.2 + (i * (h - 0.2)) / 6;
    parts.push(paint(new THREE.CylinderGeometry(r * 0.72, r * 0.82, 0.3, 8).translate(0, y, 0), BONE));
    for (const a of [0.6, 2.5, 4.4]) parts.push(paint(new THREE.ConeGeometry(0.08, 0.5, 5).rotateZ(-Math.PI / 2).translate(r * 0.9, 0, 0).rotateY(a).translate(0, y, 0), BONE));
  }
  return mergeGeometries(parts);
}

const uniforms = { uTime: now, uReach: { value: 200 }, uFrom: { value: new THREE.Vector3() }, uSky: { value: 1 }, uBody: air.uBody };
/** Everything red in the place takes this colour instead. */
const DYE = /* glsl */ `uniform vec3 uDye; vec3 dyed(vec3 c) { float red = max(0.0, c.r - max(c.g, c.b)); return c - vec3(red, 0.0, 0.0) + uDye * red; }`;
/** Two domains share the ground: each is only drawn on its own side of a border that runs away from the camera.
    uHalf: where it is, which side is kept (0: all of it), how brightly it burns, and the flash of the impact. */
const HALF = /* glsl */ `
uniform vec4 uHalf;
float border(vec3 p, float far) { return p.x - uHalf.x + (ink3(vec3(p.yz * 16.0 / far, uTime * 1.3)) - 0.5) * far * 0.055 * uHalf.z; }
bool beyond(float e) { return e * uHalf.y < 0.0; }
vec3 burning(vec3 c, float e, float far) {
  float w = 0.05 + far * 0.007;
  return c + uHalf.z * (vec3(3.2, 3.0, 3.6) * exp(-abs(e) / w) + dyed(vec3(0.9, 0.0, 0.0)) * exp(-abs(e) / (w * 7.0))) + uHalf.w * vec3(0.55, 0.52, 0.62);
}`;
type Look = "shrine" | "river" | "table";
const LOOKS: Record<Look, { dye: THREE.Color; night: string; rim: string }> = {
  shrine: { dye: new THREE.Color(1, 0, 0), night: "#d8c8cc", rim: "#ff2038" },
  river: { dye: new THREE.Color(0.02, 0.62, 0.95), night: "#bccfdc", rim: "#38d6ff" },
  table: { dye: new THREE.Color(1, 0.36, 0.02), night: "#dccbb4", rim: "#ff8a1e" },
};
/** For the second of two that would look the same. */
const TWIN = { dye: new THREE.Color(0.42, 0.08, 1), night: "#c9c2e6", rim: "#9a4dff" };
const lookOf = (game: GameController, side: 0 | 1): Look => (side === 1 && game.curse === "stillwater" ? "river" : side === 1 && game.curse === "glutton" ? "table" : "shrine");
const SKY = /* glsl */ `
uniform float uTime, uSky;
${NOISE}
const vec3 SUN = vec3(0.0, 0.42, -0.907);
/** The sky in a direction; also what the water shows. */
vec3 skyOf(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 c = mix(vec3(0.115, 0.005, 0.012), vec3(0.008, 0.001, 0.005), smoothstep(0.0, 0.46, up));
  float swirl = ink3(vec3(d.x * 3.0 + uTime * 0.03, up * 6.5, d.z * 3.0 - uTime * 0.02) + ink3(d * 4.0) * 1.4);
  c *= 0.25 + 1.35 * smoothstep(0.42, 0.74, swirl);
  // A dead sun: a black disc, and what leaks out behind it.
  float off = acos(clamp(dot(d, SUN), -1.0, 1.0));
  float ray = ink3(vec3(atan(d.x, d.y - SUN.y) * 2.6, 3.0, uTime * 0.12));
  c += vec3(1.5, 0.055, 0.075) * exp(-max(0.0, off - 0.235) * (9.0 - 5.0 * ray)) * step(0.235, off);
  c += vec3(2.6, 0.75, 0.55) * smoothstep(0.022, 0.0, abs(off - 0.239));
  c *= mix(1.0, 0.0, smoothstep(0.238, 0.232, off));
  return c * uSky;
}
${DYE}`;

function build(look: Look) {
  const own = { ...uniforms, uDye: { value: LOOKS[look].dye.clone() }, uHalf: { value: new THREE.Vector4() } };
  const solid = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: own,
    vertexShader: /* glsl */ `
      attribute vec4 tint; varying vec4 vTint; varying vec3 vAt; varying vec3 vN;
      void main() { vTint = tint; vAt = (modelMatrix * vec4(position, 1.0)).xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSky, uReach; uniform vec3 uFrom; varying vec4 vTint; varying vec3 vAt; varying vec3 vN;
      ${NOISE}
      ${DYE}
      ${HALF}
      void main() {
        float away = distance(cameraPosition, vAt), e = border(vAt, away);
        if (beyond(e)) discard;
        if (distance(vAt.xz, uFrom.xz) > uReach) discard;
        vec3 eye = normalize(cameraPosition - vAt);
        vec3 n = normalize(vN); if (dot(n, eye) < 0.0) n = -n;
        // Cold grey from the front in flat steps, a red edge from the sun behind.
        float key = dot(n, normalize(vec3(0.35, 0.75, 0.62)));
        vec3 c = vTint.rgb * (0.05 + 0.13 * step(0.05, key) + 0.22 * step(0.55, key));
        c *= 0.82 + 0.3 * step(0.5, ink3(vAt * vec3(1.9, 0.8, 1.9)));
        float edge = 1.0 - abs(dot(n, eye));
        c += vec3(0.80, 0.02, 0.045) * smoothstep(0.66, 0.74, edge) * step(-0.35, n.y) * step(n.y, 0.85) * 0.5;
        // Red comes up off the water.
        c += vTint.rgb * vec3(0.20, 0.006, 0.012) * smoothstep(5.0, 0.0, vAt.y) * step(n.y, 0.25);
        float far = smoothstep(16.0, 75.0, distance(cameraPosition, vAt));
        c = mix(c, vec3(0.060, 0.003, 0.007), far);
        if (vTint.a > 1.5) c = vec3(3.0, 0.18, 0.25) * (0.8 + 0.2 * sin(uTime * 2.0 + vAt.x));
        else if (vTint.a > 0.5) { float k = ink3(vec3(vAt.xy * 0.9, uTime * 0.35)); c = mix(vec3(0.02, 0.0, 0.004), vec3(1.5, 0.05, 0.06), smoothstep(0.35, 0.75, k)); }
        gl_FragColor = vec4(burning(dyed(c * uSky), e, away), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: own,
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; ${SKY} ${HALF} void main() { vec3 d = normalize(vD); float e = border(cameraPosition + d * 110.0, 110.0); if (beyond(e)) discard; gl_FragColor = vec4(burning(dyed(skyOf(d)), e, 110.0), 1.0);\n#include <colorspace_fragment>\n }`,
  }));
  sky.renderOrder = -5;
  sky.frustumCulled = false;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, uniforms: own,
    vertexShader: `varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uReach; uniform vec3 uFrom; uniform vec3 uBody[2]; varying vec3 vAt;
      ${SKY}
      ${HALF}
      void main() {
        float away = distance(cameraPosition, vAt), e = border(vAt, away);
        if (beyond(e)) discard;
        float d = distance(vAt.xz, uFrom.xz);
        float shore = uReach + (ink3(vec3(vAt.xz * 0.9, 2.0)) - 0.5) * 3.0;
        if (d > shore) discard;
        vec2 slope = vec2(ink3(vec3(vAt.xz * 0.8, uTime * 0.25)) - 0.5, ink3(vec3(vAt.zx * 0.8 + 9.0, uTime * 0.25)) - 0.5) * 0.10;
        float ring = 0.0;
        for (int k = 0; k < 2; k++) {
          vec2 to = vAt.xz - uBody[k].xz;
          float r = length(to);
          float w = sin(r * 9.0 - uTime * 5.0) * exp(-r * 0.75) * step(uBody[k].y, 0.4);
          slope += to / max(r, 0.05) * w * 0.10;
          ring += smoothstep(0.55, 0.95, w * 2.0);
        }
        vec3 ray = normalize(vAt - cameraPosition);
        vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 back = reflect(ray, n); back.y = abs(back.y);
        float skim = pow(1.0 - max(0.0, dot(-ray, n)), 3.0);
        vec3 c = vec3(0.010, 0.002, 0.005) + skyOf(back) * (0.16 + 0.75 * skim) + vec3(0.55, 0.03, 0.05) * ring * 0.28;
        // The edge glows while it spreads.
        c += vec3(2.4, 0.10, 0.16) * smoothstep(0.9, 0.0, shore - d) * step(uReach, 150.0);
        gl_FragColor = vec4(burning(dyed(c), e, away), 0.80);
        #include <colorspace_fragment>
      }`,
  }));
  water.renderOrder = -1;
  const gate = look === "river" ? gates() : shrine();
  const [house, floor] = [new THREE.Mesh(gate, solid), new THREE.Mesh(ground(look === "river"), solid)];
  // The ribs also stand upside down in the water. The gate is too far up the steps to be seen in it.
  const mirror = new THREE.Mesh(floor.geometry, solid);
  mirror.scale.y = -1;
  const group = new THREE.Group();
  group.add(sky, water, floor, mirror, house);
  const relics = Object.fromEntries((["pillar", "urn", "stone"] as const).map((k) => [k, relic(k)])) as Record<PropKind, THREE.BufferGeometry>;
  return { group, solid, relics,
    /** Draws it or not: in what colour, on which side of the border (0: everywhere), and how bright the impact is. */
    show(on: boolean, dye: THREE.Color, x: number, keep: number, flash: number) {
      group.visible = on;
      own.uDye.value.copy(dye);
      own.uHalf.value.set(x, keep, keep ? 1 : 0, flash);
    },
    raise: (u: number) => void (house.position.y = -20 * (1 - u)) };
}

/** The border itself: threads of light standing in the air where the two places touch. */
function veil() {
  const uFull = { value: 1 };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 26).rotateY(Math.PI / 2).translate(0, 13, -20), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: now, uFull },
    vertexShader: `varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFull; varying vec3 vAt; ${NOISE}
      void main() {
        float a = ink3(vec3(vAt.z * 0.55, vAt.y * 0.22 - uTime * 1.6, uTime * 0.5)), b = ink3(vec3(vAt.z * 1.7 + 5.0, vAt.y * 0.6 - uTime * 2.6, 3.0 + uTime));
        float thread = smoothstep(0.022, 0.0, abs(a - 0.5)) + 0.5 * smoothstep(0.03, 0.0, abs(b - 0.5));
        // While they fight it is a low hem of light, so nobody is hidden behind it.
        float low = exp(-vAt.y * mix(2.6, 0.16, uFull)) * mix(0.4, 1.0, uFull);
        vec3 c = vec3(1.2, 1.1, 1.5) * thread * low + vec3(0.35, 0.33, 0.5) * exp(-vAt.y * mix(4.0, 2.2, uFull));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.visible = false;
  mesh.renderOrder = 3;
  return { mesh,
    /** `full`: as tall as it gets, for the film. */
    at(x: number, on: boolean, full: boolean) {
      uFull.value = full ? 1 : 0;
      mesh.visible = on;
      mesh.position.x = x;
    },
    dispose() { mesh.geometry.dispose(); mesh.material.dispose(); } };
}

const SHARDS = 90;
/** The place breaks like black glass. */
class Shards {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.6, -0.2, 0, -0.1, 0.7, 0], 3)),
    new THREE.MeshBasicMaterial({ color: "#12040a", side: THREE.DoubleSide, transparent: true }), SHARDS);
  private age = 9;
  private at = Array.from({ length: SHARDS }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), a: 0, s: 1 }));
  private o = new THREE.Object3D();
  constructor() {
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < SHARDS; i++) this.mesh.setColorAt(i, c.set(i % 5 ? "#ffffff" : "#ff5a6a").multiplyScalar(i % 5 ? 1 : 14));
  }
  burst(camera: THREE.Camera) {
    this.age = 0;
    const f = camera.getWorldDirection(V(0, 0, 0));
    this.at.forEach((s) => {
      s.p.copy(camera.position).addScaledVector(f, 5 + Math.random() * 9).add(V((Math.random() - 0.5) * 12, (Math.random() - 0.4) * 7, (Math.random() - 0.5) * 12));
      s.v.set((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4);
      s.a = Math.random() * 6;
      s.s = 0.12 + Math.random() ** 2 * 0.95;
    });
  }
  update(dt: number) {
    this.age += dt;
    this.mesh.visible = this.age < 1.3;
    if (!this.mesh.visible) return;
    this.mesh.material.opacity = 1 - Math.max(0, this.age - 0.7) / 0.6;
    this.at.forEach((s, i) => {
      s.v.y -= 9 * dt;
      s.p.addScaledVector(s.v, dt);
      this.o.position.copy(s.p);
      this.o.rotation.set(s.a + this.age * 3, s.a * 2 + this.age * 2, s.a);
      this.o.scale.setScalar(s.s);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const ease = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);

/** Around the map: takes its place while a domain is open. */
export default function Domain({ game, children }: { game: GameController; children: React.ReactNode }) {
  const map = useRef<THREE.Group>(null);
  /** one place for each fighter who can open one */
  const all = useMemo(() => {
    const make = (side: 0 | 1, look: Look) => {
      const p = build(look);
      const things = game.state.props.map((at) => {
        const o = new THREE.Mesh(p.relics[at.kind], p.solid);
        o.position.set(at.x, at.y, at.z);
        o.rotation.y = at.id * 1.3;
        return o;
      });
      // The city has none: its streets stay outside.
      if (things.length) p.group.add(...things);
      return { side, look, ...p, stand: (i: number, on: boolean) => void (things[i].visible = on) };
    };
    const list = ([0, 1] as const).flatMap((side) => (side === 1 && game.outing ? [] : game.state.fighters[side].technique?.domain ? [make(side, lookOf(game, side))] : []));
    // Any special grade of the city can open its own.
    return game.outing ? [...list, make(1, "river"), make(1, "table")] : list;
  }, [game]);
  const wall = useMemo(() => veil(), []);
  const shards = useMemo(() => new Shards(), []);
  const inside = useRef<THREE.Group>(null);
  /** what the light was last set for, and where the border is drawn */
  const lit = useRef("");
  const seam = useRef(0);
  const before = useRef<{ night: THREE.Color; rim: THREE.Color } | null>(null);
  const over = useRef(false);
  /** the place that lost has already burst */
  const broke = useRef(false);
  useEffect(() => game.onEvent((e) => {
    if ((e.kind === "domain" && e.state !== "open") || (e.kind === "clash" && e.state === "won" && !game.film)) over.current = true;
  }), [game]);
  useEffect(() => () => {
    if (before.current) {
      air.uNight.value.copy(before.current.night);
      air.uRim.value.copy(before.current.rim);
    }
    weather.pace = 1;
    wall.dispose();
    for (const p of all) p.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  }, [all, wall]);
  useFrame(({ camera }, raw) => {
    const film = game.film?.part === "open" ? game.film : null;
    const d = game.state.domain;
    const on = !!d && (!film || film.t >= OPEN_BEATS.swallow);
    if (map.current) {
      map.current.visible = !on;
      // Until the dark closes over it, the street is still there, where they are being taken from.
      const by = game.state.taken?.by;
      map.current.position.set(by?.x ?? 0, 0, by?.z ?? 0);
    }
    if (inside.current) inside.current.visible = on;
    const placeOf = (side: 0 | 1) => all.find((p) => p.side === side && p.look === lookOf(game, side)) ?? null;
    const parts = d ? placeOf(d.owner) : null;
    const { clash } = game.state;
    const scene = game.film?.part === "clash" || game.film?.part === "won" ? game.film : null;
    // Each face has its own place behind it; then there are two at once.
    const alone = scene?.part === "clash" && scene.t < CLASH_BEATS.meet ? (scene.t < CLASH_BEATS.answer ? (scene.side === 0 ? 1 : 0) : scene.side) : null;
    const falling = scene?.part === "won";
    const two = on && alone === null && (!!clash || falling);
    const both = [placeOf(0), placeOf(1)];
    const twins = !!both[0] && both[0].look === both[1]?.look;
    const lookFor = (p: (typeof all)[number]) => (twins && p.side === 1 ? TWIN : LOOKS[p.look]);
    const { west, share } = game.border;
    const goal = (share - 0.5) * 20;
    if (falling) {
      const u = ease(scene.t, 0.3, 1.25) ** 2;
      seam.current += (goal + (scene.side === west ? 1 : -1) * 75 * u - seam.current) * (u > 0 ? 1 : 0);
    } else if (scene) seam.current = 0;
    else seam.current += (goal - seam.current) * (1 - Math.exp(-5 * Math.min(raw, 0.05)));
    for (const p of all) {
      const flash = scene?.part === "clash" && scene.t >= CLASH_BEATS.meet ? Math.exp(-(scene.t - CLASH_BEATS.meet) * 5) : 0;
      p.show(on && (alone !== null ? p === both[alone] : two ? both.includes(p) : p === parts), lookFor(p).dye, seam.current, two ? (p.side === west ? -1 : 1) : 0, flash);
    }
    wall.at(seam.current, two, !!scene);
    if (on !== !!before.current) {
      if (on) {
        before.current = { night: air.uNight.value.clone(), rim: air.uRim.value.clone() };
        lit.current = "";
      } else if (before.current) {
        air.uNight.value.copy(before.current.night);
        air.uRim.value.copy(before.current.rim);
        before.current = null;
      }
    }
    const key = !on || !parts ? "" : alone !== null ? `${alone}` : two ? "both" : `${parts.side}`;
    if (key && key !== lit.current) {
      lit.current = key;
      const [a, b] = key === "both" ? both : [alone === null ? parts : both[alone], null];
      const [x, y] = [lookFor(a!), b && lookFor(b)];
      const mixed = (p: string, q?: string) => (q ? `#${new THREE.Color(p).lerp(new THREE.Color(q), 0.5).getHexString()}` : p);
      setNight(mixed(x.night, y?.night), mixed(x.rim, y?.rim), 0.95);
    }
    if (falling && scene.t > 0.5 && !broke.current) {
      broke.current = true;
      over.current = true;
    } else if (!falling) broke.current = false;
    if (over.current) {
      over.current = false;
      shards.burst(camera);
    }
    const dt = game.view.paused ? 0 : Math.min(raw, 0.05);
    shards.update(dt);
    if (!on || !d || !parts) return;
    // Black at first, then the water runs out from their feet and the gate comes up out of it.
    const t = film ? film.t : 99;
    uniforms.uFrom.value.set(d.x, 0, d.z);
    uniforms.uReach.value = film ? 0.4 + 60 * ease(t, OPEN_BEATS.swallow + 0.1, OPEN_BEATS.rise + 0.6) ** 2 + (t > OPEN_BEATS.rise + 0.6 ? 200 : 0) : 260;
    uniforms.uSky.value = film ? ease(t, OPEN_BEATS.rise - 0.35, OPEN_BEATS.rise + 0.8) * 0.85 + 0.15 : 1;
    parts.raise(film ? ease(t, OPEN_BEATS.rise - 0.1, OPEN_BEATS.rise + 1.5) : 1);
    // The answer comes up while the first one is already standing.
    if (two && !falling) for (const p of both) p?.raise(scene && (p.side === scene.side || d.t === 0) ? ease(scene.t, CLASH_BEATS.meet, CLASH_BEATS.meet + 1.3) : 1);
    if (alone !== null) both[alone]?.raise(1);
    for (const p of all) game.state.props.forEach((o, i) => p.stand(i, o.hp > 0 && !film && !scene));
  });
  return (
    <>
      <group ref={map}>{children}</group>
      <group ref={inside} visible={false}>
        {all.map((p, i) => <primitive key={i} object={p.group} />)}
        <primitive object={wall.mesh} />
        <FieldEdge game={game} />
      </group>
      <primitive object={shards.mesh} />
    </>
  );
}
