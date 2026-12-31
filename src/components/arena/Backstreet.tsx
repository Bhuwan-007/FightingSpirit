"use client";

// The Backstreet: a narrow street of shops under a railway, at night, in heavy rain. Everything is dark and cold so
// that windows, signs and above all a burning technique carry the picture. The road mirrors the houses and the flames.
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PROP_SIZE, TERRACE_HEIGHT, TERRACE_Z, type PropKind } from "@/game/terrain";
import type { GameController } from "./controller";
import { air, LAMP_GLSL, setNight, weather } from "./light";
import { box, buildGround, field, FieldEdge, lathe, Props, R, type PropSkin } from "./shared";

const FILES = ["front0", "front0-lit", "front1", "front1-lit", "front2", "front2-lit", "shops", "shops-lit", "signs", "road", "wet", "vending", "vending-lit"] as const;
type Art = Record<(typeof FILES)[number], THREE.Texture>;
const URLS = FILES.map((f) => `/maps/backstreet/${f}.jpg`);
export const WET = "/maps/backstreet/wet.jpg";

/** Where the house fronts stand, and how far the street goes on. */
const [BACK, FRONT, FAR] = [-13.6, 14.2, 74];
const POSTS: [number, number][] = [[-13.4, -5], [13.4, -5], [-15, 11.5], [15, 11.5], [-33, -5], [33, -5]];

const rain = { value: 0 };
const pace = { value: 1 };
const focus = { value: new THREE.Vector3() };
const shared = { ...air, uTime: rain, uFocus: focus, fEdge: field.edge, fOn: field.on, fGlow: field.glow };

const AIR = /* glsl */ `
uniform float uTime;
uniform vec3 uFocus;
uniform float fEdge;
uniform float fOn;
uniform vec3 fGlow;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** What lies between the player and the camera turns see-through. */
bool hides(vec3 at) {
  vec3 ray = uFocus - cameraPosition;
  float along = dot(at - cameraPosition, ray) / dot(ray, ray);
  if (along > 0.86 || distance(at, cameraPosition + ray * max(along, 0.0)) > 1.3) return false;
  return mod(gl_FragCoord.x + gl_FragCoord.y, 4.0) >= 1.0;
}
/** The light that is always there: shop fronts, street lamps, two big signs. */
vec3 street(vec3 at) {
  vec3 c = vec3(0.105, 0.185, 0.200);
  c += vec3(0.95, 0.46, 0.17) * 0.62 * (exp(-(at.z - ${BACK.toFixed(1)}) * 0.55) + exp(-(${FRONT.toFixed(1)} - at.z) * 0.55)) * exp(-max(at.y - 3.0, 0.0) * 0.5);
  ${POSTS.map(([x, z]) => `c += vec3(0.36, 0.62, 0.58) * exp(-dot(at.xz - vec2(${x.toFixed(1)}, ${z.toFixed(1)}), at.xz - vec2(${x.toFixed(1)}, ${z.toFixed(1)})) * 0.05) * exp(-max(at.y - 5.4, 0.0));`).join("\n  ")}
  c += vec3(0.80, 0.10, 0.09) * exp(-distance(at, vec3(-7.0, 5.0, ${BACK.toFixed(1)})) * 0.42);
  c += vec3(0.60, 0.10, 0.30) * exp(-distance(at, vec3(6.0, 5.0, ${FRONT.toFixed(1)})) * 0.42);
  return c;
}
vec3 haze(vec3 c, vec3 at) {
  float d = distance(at, cameraPosition);
  vec3 fog = mix(vec3(0.030, 0.095, 0.110), vec3(0.010, 0.036, 0.046), clamp(at.y / 26.0, 0.0, 1.0));
  c = mix(c, fog, 1.0 - exp(-max(d - 9.0, 0.0) * 0.027));
  float r = length(at.xz) - fEdge;
  c = mix(c, vec3(0.004, 0.006, 0.016), fOn * step(0.0, r) * 0.9);
  return mix(c, fGlow, fOn * step(abs(r), 0.06));
}`;

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vAt;
varying vec3 vUp;
void main() {
  vUv = uv;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  vUp = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

interface Skin {
  map?: THREE.Texture;
  /** what shines by itself */
  lit?: THREE.Texture;
  color?: string;
  glow?: number;
  /** laid on by position in the world, this many metres across, instead of by the model */
  metres?: number;
  /** upside down under the road */
  mirror?: boolean;
  /** may dissolve in front of the player */
  solid?: boolean;
}

function skin({ map, lit, color = "#ffffff", glow = 1.5, metres, mirror, solid }: Skin) {
  // A blurred lookup and a slow wobble make the upside-down copy look like water.
  const look = (t: string) => `texture2D(${t}, at2${mirror ? ", 2.6" : ""}).rgb`;
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uMap: { value: map ?? null }, uLit: { value: lit ?? null }, uColor: { value: new THREE.Color(color) } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vAt; varying vec3 vUp;
      uniform sampler2D uMap; uniform sampler2D uLit; uniform vec3 uColor;
      ${LAMP_GLSL}
      ${AIR}
      void main() {
        vec3 at = vAt;
        vec3 n = normalize(vUp) * (gl_FrontFacing ? 1.0 : -1.0);
        ${mirror ? "at.y = -at.y; n.y = -n.y;" : solid ? "" : "if (hides(at)) discard;\nif (distance(at, cameraPosition) < 1.6 && mod(gl_FragCoord.x + gl_FragCoord.y, 2.0) < 1.0) discard;"}
        vec3 side = abs(n);
        vec2 at2 = ${metres ? `(side.y > 0.55 ? at.xz : side.x > side.z ? at.zy : at.xy) / ${metres.toFixed(2)}` : "vUv"};
        ${mirror ? "at2.x += 0.004 * sin(at.y * 5.0 + uTime * 2.2) + 0.003 * sin(at.y * 13.0 - uTime * 3.1);" : ""}
        vec3 paint = uColor${map ? ` * ${look("uMap")}` : ""};
        vec3 c = paint * (street(at) * (0.72 + 0.28 * n.y) + lampsOn(at, n) * 0.9);
        ${lit ? `c += ${look("uLit")} * ${glow.toFixed(2)};` : ""}
        gl_FragColor = vec4(haze(c, vAt), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The road: cracked asphalt that lets the mirrored street show through wherever it is wet. */
function roadSkin(art: Art) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uMap: { value: art.road }, uWet: { value: art.wet } },
    transparent: true,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vAt; varying vec3 vUp;
      uniform sampler2D uMap; uniform sampler2D uWet;
      ${LAMP_GLSL}
      ${AIR}
      /** Rings where drops land: each cell has one, somewhere new every time. */
      float rings(vec2 p) {
        vec2 i = floor(p);
        float t = uTime * 1.7 + hash(i) * 9.0;
        vec2 o = vec2(hash(i + floor(t)), hash(i.yx + floor(t) + 4.0)) * 0.5 - 0.25;
        float r = fract(t);
        float d = length(fract(p) - 0.5 - o) - r * 0.17;
        return smoothstep(0.035, 0.0, abs(d)) * (1.0 - r) * (1.0 - r);
      }
      float line(float v, float at, float half_) { return step(abs(v - at), half_); }
      void main() {
        vec3 at = vAt;
        vec3 n = vec3(0.0, 1.0, 0.0);
        float grain = texture2D(uMap, at.xz / 8.0).r;
        float wet = texture2D(uWet, at.xz / 26.0 + 0.5).r;
        float water = smoothstep(0.5, 0.62, wet);
        vec3 paint = vec3(0.30, 0.37, 0.38) * grain;
        // Worn road paint: a crossing on either side, and edge lines.
        float worn = smoothstep(0.17, 0.30, grain + hash(floor(at.xz * 26.0)) * 0.06);
        float marks = step(abs(abs(at.x) - 9.4), 1.35) * step(fract(at.z / 1.15), 0.5) * step(-3.2, at.z) * step(at.z, 11.2);
        marks = max(marks, max(line(at.z, 11.8, 0.075), line(at.z, -3.2, 0.075) * step(3.0, mod(at.x + 1.5, 7.4))));
        paint = mix(paint, vec3(0.62, 0.66, 0.60) * (0.5 + grain), marks * worn * 0.8);
        paint *= mix(1.0, 0.55, smoothstep(0.02, 0.45, wet));
        vec3 eye = normalize(at - cameraPosition);
        float graze = pow(1.0 - abs(eye.y), 3.0);
        vec3 c = paint * (street(at) + lampsOn(at, n) * 1.25);
        // Feet press a little darkness into the ground.
        for (int k = 0; k < 2; k++) c *= 1.0 - 0.6 * smoothstep(0.62, 0.15, distance(at.xz, uBody[k].xz)) * smoothstep(1.2, 0.0, uBody[k].y);
        float show = mix(0.10 + 0.30 * graze, 0.55 + 0.38 * graze, water);
        vec3 d = reflect(eye, n);
        d = normalize(d + vec3(hash(floor(at.xz * 60.0)) - 0.5, 0.0, hash(floor(at.zx * 60.0)) - 0.5) * 0.10 * (1.0 - water));
        d.x += 0.02 * sin(at.z * 9.0 + uTime * 5.0) * water;
        c += lampsIn(at, d, mix(1.5, 3.2, water)) * (0.10 + 0.50 * water + 0.25 * graze) * (0.3 + grain);
        float drop = rings(at.xz * 2.3) + rings(at.xz * 1.7 + 7.3);
        c += drop * (vec3(0.10, 0.20, 0.21) + lampsOn(at, n) * 0.35) * smoothstep(26.0, 6.0, distance(at, cameraPosition));
        gl_FragColor = vec4(haze(c, at), clamp(1.0 - show, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
}

const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** A flat piece facing +z or -z, with its picture running u0..u1 and v0..v1. */
function sheet(w: number, h: number, x: number, y: number, z: number, turn: number, u0: number, u1: number, v0: number, v1: number) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  return g.rotateY(turn).translate(x, y + h / 2, z);
}

function buildCity() {
  const r = rng(71);
  const fronts: THREE.BufferGeometry[][] = [[], [], []];
  const [shops, signs, stone, dark, lamps, lights]: THREE.BufferGeometry[][] = [[], [], [], [], [], []];
  const wires: number[] = [];
  const wire = (a: number[], b: number[], sag: number) => {
    for (let k = 0; k < 14; k++) for (const t of [k / 14, (k + 1) / 14]) wires.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t);
  };
  for (const [face, z0, base] of [[1, BACK, TERRACE_HEIGHT], [-1, FRONT, 0]] as const) {
    const turn = face > 0 ? 0 : Math.PI;
    let x = -FAR;
    for (let n = 0; x < FAR; n++) {
      const w = [9.6, 12, 7.2][Math.floor(r() * 3)];
      const h = 13 + Math.floor(r() * 6) * 3;
      const z = z0 - face * r() * 0.7;
      const mid = x + w / 2;
      const u = Math.floor(r() * 5) / 5;
      fronts[(n + (face > 0 ? 0 : 1)) % 3].push(sheet(w, h, mid, base + 4.4, z, turn, u, u + w / 12, 0, h / 18));
      shops.push(sheet(w, 4.5, mid, base, z + face * 0.02, turn, x / 24, (x + w) / 24, 0, 1));
      stone.push(box(0.5, h + 4.6, 9, x + 0.1, base + (h + 4.6) / 2, z - face * 4.4), box(w + 0.3, 0.5, 0.7, mid, base + h + 4.6, z));
      // A canopy over the shops, dripping light on the pavement.
      dark.push(box(w - 0.3, 0.12, 1.15, mid, base + 4.45, z + face * 0.55), box(w - 0.3, 0.3, 0.06, mid, base + 4.4, z + face * 1.12));
      if (r() < 0.7) dark.push(box(1.6, 1.8, 1.6, mid + (r() - 0.5) * w * 0.5, base + h + 5.7, z - face * 2.5), box(0.06, 4, 0.06, mid, base + h + 6.6, z - face));
      // Boards hanging out over the street.
      for (let k = 0; k < 2; k++) {
        if (r() < 0.2) continue;
        const cell = Math.floor(r() * 8);
        const [sw, sh] = [0.85, 3.4];
        const sx = x + 0.7 + r() * (w - 1.4);
        const sy = base + 5 + r() * 3.2 + k * 3.9;
        const sz = z + face * (0.35 + sw / 2);
        for (const way of [1, -1]) {
          const g = new THREE.PlaneGeometry(sw, sh);
          const uv = g.attributes.uv;
          for (let i = 0; i < 4; i++) uv.setX(i, (cell + uv.getX(i)) / 8);
          signs.push(g.rotateY((way * Math.PI) / 2).translate(sx + way * 0.1, sy + sh / 2, sz));
        }
        dark.push(box(0.17, sh + 0.1, sw + 0.1, sx, sy + sh / 2, sz), box(0.06, 0.06, 0.6, sx, sy + sh - 0.4, z + face * 0.2), box(0.06, 0.06, 0.6, sx, sy + 0.4, z + face * 0.2));
      }
      x += w + (r() < 0.25 ? 1.3 : 0.05);
    }
  }
  // Lamp posts, leaning over the road, with the wires of a hundred years between them.
  const tops: number[][] = [];
  for (const [x, z] of POSTS) {
    const y = z < TERRACE_Z ? TERRACE_HEIGHT : 0;
    const way = z < 0 ? 1 : -1;
    dark.push(new THREE.CylinderGeometry(0.09, 0.14, 9.6, 8).translate(x, y + 4.8, z), box(0.08, 0.08, 1.6, x, y + 5.7, z + way * 0.7), box(1.7, 0.1, 0.1, x, y + 9, z), box(1.3, 0.1, 0.1, x, y + 8.4, z), new THREE.CylinderGeometry(0.26, 0.26, 0.8, 10).translate(x + 0.34, y + 7.6, z), box(0.3, 0.12, 0.62, x, y + 5.66, z + way * 1.4));
    lamps.push(box(0.22, 0.05, 0.52, x, y + 5.57, z + way * 1.4));
    tops.push([x, y + 9.05, z]);
  }
  for (const [a, b] of [[4, 0], [0, 1], [1, 5], [2, 3], [0, 2], [1, 3], [2, 1]]) for (const o of [-0.75, 0, 0.75]) wire([tops[a][0] + o, tops[a][1], tops[a][2]], [tops[b][0] + o, tops[b][1], tops[b][2]], 0.8 + Math.abs(o) * 0.5);
  for (let i = 0; i < 16; i++) wire([(r() - 0.5) * 56, 7 + r() * 7, BACK], [(r() - 0.5) * 56, 7 + r() * 7, FRONT], 1 + r() * 1.4);
  // The railway crosses at both ends of the view, with a train standing on one of them.
  for (const x of [-35, 37]) {
    stone.push(box(6.5, 1.5, 60, x, 8.6, 0), box(6.9, 0.35, 60, x, 9.5, 0));
    for (const z of [-7.5, 11]) stone.push(box(2.2, 8, 1.5, x, 4, z));
    dark.push(box(0.1, 1, 60, x + 3.3, 10.2, 0), box(0.1, 1, 60, x - 3.3, 10.2, 0));
    for (let z = -27; z < 30; z += 6) dark.push(box(0.16, 4.4, 0.16, x + 3.2, 12, z), box(6.4, 0.14, 0.14, x, 14.1, z));
  }
  stone.push(box(2.8, 2.9, 58, -35, 11.3, 0));
  for (let z = -27; z < 28; z += 1.9) if (Math.abs(z % 13) > 1.6) lights.push(box(2.86, 0.95, 1.35, -35, 11.7, z));
  // Concrete blocks and warning lamps close the road where the fight ends.
  const blink: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = side * (Math.PI / 2 + (i - 2.1) * 0.195);
      const [x, z] = [Math.sin(a) * (R + 0.75), Math.cos(a) * (R + 0.75)];
      if (z < TERRACE_Z + 0.6 || z > 11) continue;
      const s = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.16], [0.14, 0.42], [0.1, 0.92], [-0.1, 0.92], [-0.14, 0.42], [-0.32, 0.16]].map(([u, v]) => new THREE.Vector2(u, v)));
      stone.push(new THREE.ExtrudeGeometry(s, { depth: 2.1, bevelEnabled: false }).translate(0, 0, -1.05).rotateY(a + Math.PI / 2).translate(x, 0, z));
      if (i % 2) blink.push(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10).translate(x, 1.0, z));
    }
  }
  const flat = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
  return {
    fronts: fronts.map(flat), shops: flat(shops), signs: flat(signs), stone: flat(stone), dark: flat(dark), lamps: flat(lamps), lights: flat(lights), blink: flat(blink),
    wires: new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(wires, 3)),
  };
}

function City({ art }: { art: Art }) {
  const g = useMemo(() => ({ ...buildCity(), ground: buildGround() }), []);
  const m = useMemo(() => {
    const set = (mirror: boolean) => ({
      fronts: [0, 1, 2].map((i) => skin({ map: art[`front${i}` as "front0"], lit: art[`front${i}-lit` as "front0-lit"], glow: 0.72, mirror })),
      shops: skin({ map: art.shops, lit: art["shops-lit"], glow: 0.85, mirror }), signs: skin({ map: art.signs, lit: art.signs, glow: 1.5, mirror }),
      stone: skin({ map: art.road, metres: 4, color: "#a9bdb8", mirror }), dark: skin({ color: "#22343a", mirror }),
    });
    const beam = (color: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });
    return {
      up: set(false), down: set(true), road: roadSkin(art), pave: skin({ map: art.road, metres: 3.2, color: "#93a8a4", solid: true }), step: skin({ map: art.road, metres: 2, color: "#b9cbc4", solid: true }),
      lip: skin({ color: "#c2a24a", map: art.road, metres: 1.5, solid: true }), lamp: beam("#c9fff0", 2.6), train: beam("#ffd9a0", 0.9), blink: beam("#ff3a1c", 2.4),
      wire: new THREE.LineBasicMaterial({ color: "#050d10" }),
    };
  }, [art]);
  const pavement = useMemo(() => {
    const deep = TERRACE_Z - BACK + 1;
    return box(FAR * 2, TERRACE_HEIGHT, deep, 0, TERRACE_HEIGHT / 2, TERRACE_Z - deep / 2);
  }, []);
  const road = useMemo(() => {
    const deep = FRONT - TERRACE_Z + 1;
    return new THREE.PlaneGeometry(FAR * 2, deep).rotateX(-Math.PI / 2).translate(0, 0, TERRACE_Z + deep / 2);
  }, []);
  useFrame(({ clock }) => m.blink.color.setRGB(2.6, 0.35, 0.1).multiplyScalar(clock.elapsedTime % 1.6 < 0.8 ? 1 : 0.12));
  const half = (s: typeof m.up) => (
    <>
      {g.fronts.map((x, i) => <mesh key={i} geometry={x} material={s.fronts[i]} />)}
      <mesh geometry={g.shops} material={s.shops} />
      <mesh geometry={g.signs} material={s.signs} />
      <mesh geometry={g.stone} material={s.stone} />
      <mesh geometry={g.dark} material={s.dark} />
      <mesh geometry={g.lamps} material={m.lamp} />
      <mesh geometry={g.lights} material={m.train} />
      <mesh geometry={g.blink} material={m.blink} />
    </>
  );
  return (
    <>
      {half(m.up)}
      <group scale={[1, -1, 1]}>{half(m.down)}</group>
      <mesh geometry={pavement} material={m.pave} />
      <mesh geometry={pavement} material={m.down.stone} scale={[1, -1, 1]} />
      <mesh geometry={g.ground.stairs} material={m.step} />
      <mesh geometry={g.ground.edges} material={m.lip} />
      <mesh geometry={g.ground.rails} material={m.lip} />
      <mesh geometry={road} material={m.road} renderOrder={-5} />
      <lineSegments geometry={g.wires} material={m.wire} />
    </>
  );
}

/** Low cloud lit from below by a city that never goes dark. */
function Night() {
  const mesh = useMemo(() => {
    const out = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: shared,
      vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float cloud = 0.5 + 0.5 * sin(d.x * 7.0 + sin(d.z * 5.0) * 2.0 + sin(d.x * 13.0 + d.z * 9.0));
          float h = abs(d.y);
          vec3 c = mix(vec3(0.030, 0.095, 0.110), vec3(0.006, 0.022, 0.030), smoothstep(0.0, 0.7, h + (floor(cloud * 4.0) / 4.0 - 0.5) * 0.16));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    out.renderOrder = -10;
    out.frustumCulled = false;
    return out;
  }, []);
  useFrame(({ camera }) => mesh.position.set(camera.position.x, 0, camera.position.z));
  return <primitive object={mesh} />;
}

/** The light under each street lamp, visible because of the rain in it. */
function Cones() {
  const g = useMemo(() => mergeGeometries(POSTS.map(([x, z]) => new THREE.CylinderGeometry(0.14, 2.5, 5.5, 28, 1, true).translate(x, (z < TERRACE_Z ? TERRACE_HEIGHT : 0) + 2.78, z + (z < 0 ? 1.4 : -1.4)))), []);
  const m = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: shared, vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vAt; varying vec3 vUp;
      void main() {
        float edge = abs(dot(normalize(vUp), normalize(cameraPosition - vAt)));
        gl_FragColor = vec4(vec3(0.34, 0.62, 0.56) * pow(clamp(vUv.y, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.7, edge) * 0.10, 1.0);
        #include <colorspace_fragment>
      }`,
  }), []);
  return <mesh geometry={g} material={m} renderOrder={3} />;
}

const DROPS = 2600;
/** Drops fill a box that travels with the camera. Near a flame they light up; when time slows they hang as beads. */
function Rain({ game }: { game: GameController }) {
  const mesh = useMemo(() => {
    const r = rng(5);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: DROPS * 4 }, () => r())), 4));
    g.instanceCount = DROPS;
    const out = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...shared, uPace: pace },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime; uniform float uPace;
        varying vec2 vSide; varying vec3 vLight;
        ${LAMP_GLSL}
        void main() {
          vec3 box = vec3(26.0, 13.0, 26.0);
          vec3 fall = vec3(1.6, -17.0 - 7.0 * aSeed.w, 0.7);
          vec3 at = aSeed.xyz * box + fall * uTime;
          at = mod(at - cameraPosition, box) - box * 0.5 + cameraPosition;
          vec3 way = normalize(fall);
          vec3 to = at - cameraPosition;
          vec3 across = normalize(cross(way, to));
          float far = length(to);
          float wide = 0.0022 + 0.00075 * far;
          float tall = mix(wide * 2.6, 0.55 + 0.5 * aSeed.w, uPace);
          at += across * position.x * wide - way * position.y * tall;
          vSide = position.xy;
          vec3 heat = vec3(0.0);
          for (int i = 0; i < 2; i++) { vec3 l = uLamp[i] - at; heat += uHeat[i] / (1.0 + dot(l, l) * 0.22); }
          vLight = (vec3(0.085, 0.150, 0.155) * mix(3.0, 1.0, uPace) + heat * mix(0.75, 0.32, uPace)) * smoothstep(1.2, 4.0, far) * smoothstep(13.0, 8.0, far) * step(0.0, at.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vSide; varying vec3 vLight;
        void main() {
          gl_FragColor = vec4(vLight * (1.0 - vSide.x * vSide.x), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    out.frustumCulled = false;
    out.renderOrder = 6;
    return out;
  }, []);
  useFrame((_, dt) => {
    pace.value += (weather.pace - pace.value) * (1 - Math.exp(-9 * dt));
    if (!game.view.paused) rain.value += Math.min(dt, 0.05) * pace.value;
  });
  return <primitive object={mesh} />;
}

function buildSkin(art: Art): PropSkin {
  const { pillar, urn, stone } = PROP_SIZE;
  const tall = pillar.height - 0.35;
  const machine = box(0.98, tall, 0.78, 0, tall / 2, 0);
  const face = mergeGeometries([0, Math.PI].map((a) => new THREE.PlaneGeometry(0.94, tall - 0.12).translate(0, tall / 2 + 0.02, 0.4).rotateY(a)));
  const [u, h] = [urn.r, urn.height];
  const drum = lathe([[0, 0], [u, 0], [u, h * 0.3], [u * 1.06, h * 0.33], [u, h * 0.36], [u, h * 0.64], [u * 1.06, h * 0.67], [u, h * 0.7], [u, h], [u * 0.92, h], [u * 0.92, h - 0.05], [0, h - 0.05]], 22);
  const s = stone.r * 1.5;
  const block = box(s, stone.height * 0.72, s, 0, stone.height * 0.36, 0);
  const cap = box(s * 0.78, stone.height * 0.26, s * 0.78, 0, stone.height * 0.85, 0);
  const parts: Record<PropKind, { g: THREE.BufferGeometry; m: THREE.Material }[]> = {
    pillar: [{ g: machine, m: skin({ color: "#7a2a22", solid: true }) }, { g: face, m: skin({ map: art.vending, lit: art["vending-lit"], glow: 0.95, solid: true }) }],
    urn: [{ g: drum, m: skin({ color: "#5cb4d8", map: art.road, metres: 1.3, solid: true }) }],
    stone: [{ g: block, m: skin({ color: "#c9d6cf", map: art.road, metres: 1.6, solid: true }) }, { g: cap, m: skin({ color: "#d0a23c", map: art.road, metres: 1.6, solid: true }) }],
  };
  // Broken pieces are drawn many at a time, which the street's own paint does not know about.
  return {
    parts, chip: new THREE.MeshBasicMaterial({ color: "#5f7f84" }), line: new THREE.MeshBasicMaterial({ visible: false }), lineWidth: 0,
    chipColor: { pillar: "#b0483a", urn: "#4a8aa4", stone: "#9fb0aa" },
  };
}

export default function Backstreet({ game }: { game: GameController }) {
  const art = useTexture(URLS, (loaded) => {
    (loaded as unknown as THREE.Texture[]).forEach((t, k) => {
      t.colorSpace = FILES[k] === "wet" || FILES[k] === "road" ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }) as unknown as THREE.Texture[];
  const named = useMemo(() => Object.fromEntries(FILES.map((f, i) => [f, art[i]])) as Art, [art]);
  const props = useMemo(() => buildSkin(named), [named]);
  useEffect(() => {
    setNight("#a9c6c6", "#8ff0e0", 0.55);
    return () => setNight(null);
  }, []);
  useFrame(() => {
    const [me] = game.state.fighters;
    focus.value.set(me.x, me.y + 1, me.z);
  });
  return (
    <>
      <Night />
      <City art={named} />
      <Cones />
      <Rain game={game} />
      <Props game={game} skin={props} />
      <FieldEdge game={game} />
    </>
  );
}
