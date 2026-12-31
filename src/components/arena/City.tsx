"use client";

// The open city as it looks: the same veil, ink and lanterns as the Ward, over streets and rooms. Everything solid comes
// from src/game/city.ts. The shapes and the light of the parts around the player are built in the background (cityStore.ts);
// this file paints them, and shows what can be seen from where the camera is.
import { useFrame } from "@react-three/fiber";
import { use, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { AVENUE, CEILING, CITY, HALF, HILL, STREET, type Look } from "@/game/city";
import type { GameController } from "./controller";
import { AIR, shared, VERTEX } from "./cityLight";
import { dress, join, LOOKS, STOREY, type Skin } from "./cityShapes";
import { lightAt, need, prepare, store, type Piece } from "./cityStore";
import { air, LAMP_GLSL, setNight } from "./light";
import { FieldEdge } from "./shared";
import { Street } from "./Street";
import { Ash, Veil } from "./Ward";

const rng = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** A number as a shader wants it. */
const n1 = (v: number) => v.toFixed(2);

const PAINT: Record<Skin, string> = {
  // Asphalt with worn lines, kerbs, slabs beside it, and earth in the graveyard. What is wet gives the light back.
  road: `
    // Streets every 48 metres, both ways.
    vec2 cell48 = clamp(floor(at.xz / 48.0 + 0.5), -3.0, 3.0), from48 = abs(at.xz - cell48 * 48.0);
    float ax = from48.x, az = from48.y;
    bool ave = ax < ${n1(AVENUE - 0.6)}, cross = az < ${n1(STREET - 0.6)};
    float grit = ink3(at * 2.2);
    if (look > 0.5 && look < 1.5 || look > 3.5) {
      // Earth: grass, moss, bare patches; on the hill a stair of old stone.
      paint = mix(vec3(0.115, 0.115, 0.105), vec3(0.19, 0.185, 0.18), step(0.5, grit));
      paint = mix(paint, vec3(0.08, 0.13, 0.085), step(look > 3.5 ? 0.42 : 0.57, ink3(at * 0.9 + 4.0)) * 0.8);
      if (look < 1.5 && at.z < 0.0) paint = mix(paint, vec3(0.34, 0.34, 0.38) * (0.7 + 0.5 * ink3(at * 3.0)), step(abs(at.x - 22.0), 1.1) * step(0.47, max(1.0 - abs(fract(at.z * 0.8) - 0.5), 0.0)));
      if (look > 3.5) {
        paint = mix(paint, vec3(0.17, 0.10, 0.06), step(0.60, ink3(at * 1.7 + 9.0)) * 0.7);
        vec2 d = at.xz - vec2(${n1(HILL.x)}, ${n1(HILL.z)});
        bool stair = abs(d.x) < 2.2 && d.y > 11.5, court = abs(d.x) < 6.6 && d.y > -10.0 && d.y < 12.5;
        if (stair || court) { float edge = stair ? smoothstep(0.80, 0.98, fract(d.y / 0.62)) : 0.0; vec2 e = abs(fract(d / vec2(1.1, stair ? 0.62 : 1.1)) - 0.5);
          paint = vec3(0.36, 0.355, 0.39) * (0.62 + 0.55 * ink3(at * 2.6)) * (1.0 - 0.6 * max(edge, step(0.47, max(e.x, stair ? 0.0 : e.y)))); paint = mix(paint, vec3(0.10, 0.15, 0.09), step(0.58, ink3(at * 1.4)) * 0.7); }
      }
    } else if (look > 1.5 && look < 2.5) {
      vec2 g = at.xz / 0.62; vec2 e = abs(fract(g) - 0.5); float tone = hash3(vec3(floor(g), 3.0));
      paint = mix(vec3(0.24, 0.20, 0.20), vec3(0.36, 0.33, 0.33), tone) * (0.75 + 0.45 * grit); paint *= 1.0 - 0.5 * smoothstep(0.45, 0.49, max(e.x, e.y));
    } else if (look > 2.5) {
      paint = vec3(0.150, 0.150, 0.178) * (0.72 + 0.5 * grit); paint *= 1.0 - 0.5 * smoothstep(0.012, 0.0, abs(ink3(at * 0.8 + 3.0) - 0.5));
      float bay = step(abs(fract((at.x - 7.45) / 3.05) - 0.5), 0.022) * step(abs(abs(mod(at.z, 15.6) - 7.8) - 3.0), 2.4); paint = mix(paint, vec3(0.5), bay * step(0.42, ink3(at * 2.8 + 2.0)) * 0.7);
    } else if (ave || cross) {
      paint = vec3(0.155, 0.155, 0.185) * (0.75 + 0.5 * grit);
      paint *= mix(1.0, 0.62, step(0.625, ink3(at * 0.55 + 7.0)));
      float crack = smoothstep(0.012, 0.0, abs(ink3(at * 0.8 + 3.0) - 0.5)); paint *= 1.0 - 0.6 * crack;
      float worn = step(0.42, ink3(at * 2.8 + 2.0));
      float line = 0.0;
      if (!cross) line = max(line, step(ax, 0.07) * step(0.45, fract(at.z / 3.2)));
      if (!ave) line = max(line, step(az, 0.07) * step(0.45, fract(at.x / 3.2)));
      // Crossings on all four sides.
      if (!cross && az < ${n1(STREET + 2.4)} && ax < ${n1(AVENUE - 0.9)}) line = max(line, step(${n1(STREET + 0.1)}, az) * step(0.5, fract(at.x / 1.0)));
      if (!ave && ax < ${n1(AVENUE + 2.4)} && az < ${n1(STREET - 0.9)}) line = max(line, step(${n1(AVENUE + 0.1)}, ax) * step(0.5, fract(at.z / 1.0)));
      paint = mix(paint, vec3(0.55, 0.55, 0.52), line * worn * 0.85);
    } else {
      vec2 g = at.xz / vec2(1.2, 0.8); g.x += 0.5 * mod(floor(g.y), 2.0);
      vec2 e = abs(fract(g) - 0.5);
      paint = mix(vec3(0.25, 0.25, 0.30), vec3(0.33, 0.325, 0.365), hash3(vec3(floor(g), 1.0))) * (0.75 + 0.45 * grit);
      paint *= 1.0 - 0.55 * smoothstep(0.455, 0.49, max(e.x, e.y));
      float kerb = min(abs(ax - ${n1(AVENUE - 0.5)}), abs(az - ${n1(STREET - 0.5)}));
      paint = mix(paint, vec3(0.45, 0.45, 0.48), step(kerb, 0.1));
    }
    wet = smoothstep(0.50, 0.58, ink3(at * 0.42 + 11.0));
    paint *= 1.0 - 0.45 * wet;`,
  floor: `
    float grit = ink3(at * 2.0);
    if (look < 0.5) { vec2 e = abs(fract(at.xz / 0.9) - 0.5); paint = mix(vec3(0.42, 0.42, 0.45), vec3(0.50, 0.49, 0.50), mod(floor(at.x / 0.9) + floor(at.z / 0.9), 2.0)); paint *= 1.0 - 0.4 * smoothstep(0.47, 0.495, max(e.x, e.y)); wet = 0.35; }
    else if (look < 1.5) paint = mix(vec3(0.135, 0.15, 0.20), vec3(0.17, 0.185, 0.24), step(0.5, ink3(at * vec3(7.0, 1.0, 7.0))));
    else if (look < 2.5 || (look > 2.5 && look < 3.5)) {
      float r = floor(at.z / 0.22); float s = hash3(vec3(r, floor(at.x / 1.7 + hash3(vec3(r, 2.0, 0.0)) * 5.0), 0.0));
      paint = mix(vec3(0.27, 0.155, 0.10), vec3(0.40, 0.25, 0.16), s) * (0.75 + 0.45 * ink3(at * vec3(1.5, 1.0, 14.0)));
      paint *= 1.0 - 0.45 * step(0.94, fract(at.z / 0.22)); wet = 0.12;
    }
    else { float q = look > 5.5 ? 0.42 : 0.62; vec2 e = abs(fract(at.xz / q) - 0.5);
      paint = mix(vec3(0.40, 0.45, 0.43), vec3(0.50, 0.54, 0.51), hash3(vec3(floor(at.xz / q), 2.0)));
      paint *= 1.0 - 0.5 * smoothstep(0.455, 0.49, max(e.x, e.y)); wet = look > 5.5 ? 0.9 : 0.28 + 0.5 * step(0.56, ink3(at * 0.5 + 2.0)); }
    paint *= 0.72 + 0.5 * grit;
    // Old stains that nobody wants to ask about.
    paint = mix(paint, vec3(0.085, 0.025, 0.028), step(0.665, ink3(at * 0.75 + look * 5.0)) * step(1.55, plan(at.xz).a) * 0.8);
    if (look > 5.5 && at.x > -30.0 && at.x < -17.0 && at.z > 34.4 && at.z < 39.6) { vec2 r = vec2(ink3(at * 1.3 + uTime * 0.15), ink3(at * 1.3 - uTime * 0.12)); paint = vec3(0.012, 0.030, 0.036) + vec3(0.02, 0.06, 0.055) * step(0.55, r.x) ; wet = 1.8; }`,
  // The inside of a wall: boards or tiles up to the hip, plaster above, windows full of night, and what has been at it.
  room: `
    float u = abs(n.x) > 0.5 ? at.z : at.x, y = at.y;
    vec3 top = look < 0.5 ? vec3(0.50, 0.49, 0.50) : look < 1.5 ? vec3(0.36, 0.38, 0.43) : look < 2.5 ? vec3(0.50, 0.40, 0.31) : look < 3.5 ? vec3(0.52, 0.49, 0.40) : vec3(0.47, 0.52, 0.48);
    vec3 low = look < 0.5 ? vec3(0.30, 0.10, 0.12) : look < 1.5 ? vec3(0.20, 0.21, 0.27) : look < 3.5 ? vec3(0.27, 0.155, 0.10) : vec3(0.20, 0.33, 0.29);
    float hip = 1.05;
    paint = top * (0.72 + 0.42 * ink3(at * 1.7));
    // Damp runs down from the ceiling.
    paint *= mix(0.62, 1.0, smoothstep(0.0, 0.5, ${n1(CEILING)} - y - 1.5 * ink3(vec3(u * 1.9, y * 0.25, look))));
    if (y < hip) { paint = low * (0.75 + 0.4 * ink3(at * 2.6));
      if (look > 3.5) { vec2 e = abs(fract(vec2(u, y) / 0.21) - 0.5); paint *= 1.0 - 0.45 * smoothstep(0.44, 0.49, max(e.x, e.y)); }
      else paint *= 1.0 - 0.35 * step(0.93, fract(u / 0.24)); }
    paint = mix(paint, low * 0.45, step(abs(y - hip), 0.05) + step(y, 0.13));
    float haunt = max(plan(at.xz + n.xz * 0.4).a - 1.0, 0.0);
    // Scratches, in fours.
    vec2 cell = floor(vec2(u / 2.6, 0.0)); float own = hash3(vec3(cell.x, look, floor(at.x + at.z) * 0.0 + 4.0));
    if (own < haunt * 0.75) { vec2 q = vec2(fract(u / 2.6) * 2.6 - 1.3, y - 1.2 - own); q.x += q.y * 0.45; float stripe = abs(fract(q.x / 0.13) - 0.5); if (abs(q.x) < 0.27 && abs(q.y) < 0.62 && stripe > 0.5 - 0.22 * (1.0 - abs(q.y) / 0.62)) paint = vec3(0.035, 0.02, 0.025); }
    if (vTint.g > 0.5) { // an outside wall: windows
      vec2 w = vec2(abs(fract(u / 3.0) - 0.5) * 3.0, y - 1.95);
      if (w.x < 0.95 && abs(w.y) < 0.72) { paint = vec3(0.0); self = vec3(0.028, 0.030, 0.060) + vec3(0.03, 0.028, 0.06) * step(0.52, ink3(vec3(u * 0.6, y * 0.4, uTime * 0.03))); if (w.x < 0.04 || abs(w.y) < 0.03 || w.x > 0.89 || abs(w.y) > 0.66) { self = vec3(0.0); paint = low * 0.6; } }
    }`,
  // The street side: shop glass below, storeys of windows above, a few of them lit.
  front: `
    float u = abs(n.x) > 0.5 ? at.z : at.x, y = at.y;
    vec3 base = look < 0.5 ? vec3(0.34, 0.26, 0.26) : look < 1.5 ? vec3(0.25, 0.27, 0.33) : look < 2.5 ? vec3(0.37, 0.30, 0.26) : look < 3.5 ? vec3(0.36, 0.35, 0.32) : look < 4.5 ? vec3(0.37, 0.40, 0.39) : look < 5.5 ? vec3(0.29, 0.24, 0.22) : vec3(0.30, 0.22, 0.19);
    paint = base * (0.62 + 0.5 * ink3(at * 1.1)) * (0.88 + 0.24 * ink3(at * vec3(5.0, 0.7, 5.0)));
    base *= vTint; paint *= vTint;
    if (look < 2.5 && y < ${n1(CEILING)}) { vec2 b = vec2(u / 0.5, y / 0.17); b.x += 0.5 * mod(floor(b.y), 2.0); vec2 e = abs(fract(b) - 0.5); paint *= 1.0 - 0.3 * max(step(0.46, e.x), step(0.42, e.y)); }
    paint *= mix(0.55, 1.0, smoothstep(0.0, 0.9, y)); 
    float st = y < ${n1(CEILING)} ? -1.0 : floor((y - ${n1(CEILING)}) / ${n1(STOREY)}); 
    vec2 w = y < ${n1(CEILING)} ? vec2(abs(fract(u / 3.0) - 0.5) * 3.0, y - 1.95) : vec2(abs(fract(u / 2.0) - 0.5) * 2.0, mod(y - ${n1(CEILING)}, ${n1(STOREY)}) - 1.75);
    vec2 half_ = y < ${n1(CEILING)} ? vec2(0.95, 0.72) : vec2(look > 0.5 && look < 1.5 ? 0.88 : 0.62, 0.78);
    float pane = hash3(vec3(floor(vTint.r * 97.0) + floor(u / (y < ${n1(CEILING)} ? 3.0 : 2.0)), st, look + 2.0));
    if (w.x < half_.x && abs(w.y) < half_.y) {
      paint = vec3(0.0);
      self = vec3(0.020, 0.022, 0.042) * (0.7 + 0.8 * step(0.5, ink3(vec3(u * 0.7 + y, y * 0.5, 1.0))));
      float glow = y < ${n1(CEILING)} ? 0.0 : step(0.86, pane);
      if (y < ${n1(CEILING)}) self += plan(at.xz - n.xz * 1.1).rgb * 0.42;
      vec3 warm = look > 0.5 && look < 1.5 ? vec3(0.45, 0.62, 0.70) : vec3(0.95, 0.52, 0.20);
      self += warm * glow * (0.55 + 0.4 * ink3(vec3(u * 1.5, y, 3.0)));
      // Someone stands behind one of them.
      if (glow > 0.5 && pane > 0.965) { vec2 q = vec2((fract(u / 2.0) - 0.5) * 2.0, w.y); if (length((q - vec2(0.1, 0.12)) / vec2(0.17, 0.22)) < 1.0 || (abs(q.x - 0.1) < 0.30 && q.y < -0.12)) self = vec3(0.01, 0.006, 0.014); }
      if (w.x < 0.035 || w.x > half_.x - 0.06 || abs(w.y) > half_.y - 0.06) { self = vec3(0.0); paint = base * 0.35; }
    }
    if (y > ${n1(CEILING)} && mod(y - ${n1(CEILING)}, ${n1(STOREY)}) < 0.16) paint = base * 0.5;`,
  ceiling: `vec2 e = abs(fract(at.xz / 1.2) - 0.5); paint = vec3(0.30, 0.30, 0.33) * (0.6 + 0.6 * ink3(at * 1.3)); paint *= 1.0 - 0.5 * smoothstep(0.47, 0.49, max(e.x, e.y)); paint *= mix(1.0, 0.25, step(0.66, ink3(at * 0.6 + 3.0)));`,
  thing: `paint = vTint * (0.70 + 0.5 * ink3(at * 3.0)); if (look > 0.5) { self = vTint * look * (0.75 + 0.25 * noise3(vec3(uTime * 3.0, at.xz))); paint = vec3(0.0); }`,
  bulb: `self = vTint * 1.9 * (look < 0.0 ? 1.0 : 0.05 + 0.95 * alive(look, at.xz)) * (1.0 - 0.6 * bad); paint = vec3(0.0);`,
  roof: `paint = vec3(0.10, 0.10, 0.13) * (0.7 + 0.5 * ink3(at));`,
  // Concrete, steel and painted beams: everything big that stands in the open.
  mass: `paint = vTint * (0.62 + 0.55 * ink3(at * 1.3)) * (0.85 + 0.3 * ink3(at * vec3(4.0, 0.6, 4.0))); if (look > 0.05) { self = vTint * look; paint = vec3(0.0); }`,
  water: `vec2 r = vec2(ink3(vec3(at.x * 0.5 + uTime * 0.25, at.z * 1.1, uTime * 0.12)), ink3(vec3(at.x * 1.4 - uTime * 0.18, at.z * 2.2, 4.0)));
    paint = vec3(0.012, 0.026, 0.034); self = vec3(0.020, 0.036, 0.060) * step(0.53, r.x) + vec3(0.06, 0.075, 0.12) * step(0.60, r.y) * step(0.45, r.x); wet = 1.6;`,
};
function skin(kind: Skin, see = false) {
  const ground = kind === "road" || kind === "floor" || kind === "water";
  return new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: VERTEX, side: THREE.DoubleSide,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vAt; varying vec3 vWorld; varying vec3 vN; varying float vLook; varying vec3 vTint;
      uniform vec3 uFeet[6];
      ${LAMP_GLSL}
      ${AIR}
      void main() {
        ${see ? "if (hides(vWorld)) discard;" : ""}
        vec3 at = vAt, n = normalize(vN); float look = vLook, wet = 0.0;
        vec3 paint = vec3(0.3), self = vec3(0.0);
        float bad = wrong(vWorld);
        ${PAINT[kind]}
        vec4 all = lit(at, n, bad);
        vec3 light = all.rgb;
        // Two flat steps, as if it had been painted.
        light *= mix(0.84, 1.12, smoothstep(0.27, 0.31, dot(light, vec3(0.35, 0.4, 0.25))));
        vec3 c = paint * (light + lampsOn(vWorld, n) * 0.9) + self;
        ${ground ? `
        c += wet * light * light * vec3(0.26, 0.27, 0.32) * (0.35 + 0.65 * step(0.48, ink3(vec3(at.x * 3.0, uTime * 0.2, at.z * 3.0))));
        for (int k = 0; k < 6; k++) c *= 1.0 - 0.62 * smoothstep(0.80, 0.15, distance(vWorld.xz, uFeet[k].xz)) * smoothstep(1.4, 0.0, abs(uFeet[k].y - vWorld.y));` : ""}
        ${kind === "bulb" ? "" : "c = rot(c, at, bad);"}
        gl_FragColor = vec4(haze(c, vWorld), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The same values, once for every corner of every triangle. */
const flatten = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: THREE.BufferAttribute) => new THREE.BufferAttribute(new Float32Array(Array.from({ length: index.count }, (_, k) => [a.getX(index.getX(k)), a.getY(index.getX(k))]).flat()), 2);
/** The names over the doors. */
function signs() {
  // All of them on one sheet, four across.
  const [W, H, across] = [512, 64, 4];
  const down = Math.ceil(CITY.buildings.length / across);
  const c = document.createElement("canvas");
  c.width = W * across;
  c.height = H * down;
  const x = c.getContext("2d")!;
  const hues: Record<Look, string> = { shop: "#ffb35c", office: "#bfe4ff", flats: "#ffc98a", school: "#e9e2c6", hospital: "#a5ffc4", station: "#b6f0a8", bath: "#ff8f7a" };
  const shapes = CITY.buildings.map((b, i) => {
    x.fillStyle = "#0a080c";
    const [left, top] = [(i % across) * W, Math.floor(i / across) * H];
    x.fillRect(left, top, W, H);
    x.fillStyle = hues[b.look];
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = `700 ${b.look === "shop" || b.look === "bath" ? "italic " : ""}39px Georgia, serif`.replace(/^700 italic/, "italic 700");
    x.fillText(b.name, left + W / 2, top + H / 2 + 2, W - 30);
    // Over the first door, facing the street.
    const d = b.doors[0];
    const wide = Math.min(7, 2.2 + b.name.length * 0.26);
    const g = new THREE.PlaneGeometry(wide, wide / 8);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (left + uv.getX(k) * W) / c.width, 1 - (top + (1 - uv.getY(k)) * H) / c.height);
    const at = g.attributes.uv.clone();
    const [px, pz, turn] = d.side === "s" ? [d.at, b.z1 + 0.3, 0] : d.side === "n" ? [d.at, b.z0 - 0.3, Math.PI] : d.side === "e" ? [b.x1 + 0.3, d.at, Math.PI / 2] : [b.x0 - 0.3, d.at, -Math.PI / 2];
    const sign = dress(g.toNonIndexed().rotateY(turn).translate(px, 3.25, pz), ((i * 0.31) % 1) + 0.01, b.haunt > 0.7 ? [1, 0, 0] : [0, 0, 0]);
    return sign.setAttribute("uv", flatten(at, g.index!));
  });
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.Mesh(join(shapes)!, new THREE.ShaderMaterial({
    uniforms: { ...shared, uMap: { value: map } }, vertexShader: VERTEX, side: THREE.DoubleSide,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; varying vec2 vUv; varying vec3 vAt; varying vec3 vWorld; varying vec3 vN; varying float vLook; varying vec3 vTint;
      ${AIR}
      void main() {
        if (hides(vWorld)) discard;
        // In the bad places the sign is failing too.
        gl_FragColor = vec4(haze(texture2D(uMap, vUv).rgb * 1.7 * mix(1.0, 0.12 + 0.88 * alive(vLook, vAt.xz), vTint.r), vWorld), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
}

function build() {
  const m: Record<Skin, THREE.ShaderMaterial> = { road: skin("road"), floor: skin("floor"), room: skin("room"), front: skin("front"), ceiling: skin("ceiling"), thing: skin("thing", true), mass: skin("mass", true), bulb: skin("bulb", true), roof: skin("roof"), water: skin("water") };
  const root = new THREE.Group();
  // Black shapes of the rest of the city, beyond the veil.
  const r = rng(77);
  for (let side = 0; side < 4; side++) {
    const far: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const [d, h, w] = [HALF + 24 + r() * 22, 8 + r() * 26, 4 + r() * 6];
      far.push(dress(new THREE.BoxGeometry(w * 2, h, w * 2).translate(-HALF - 20 + ((i + r()) * (HALF * 2 + 40)) / 26, h / 2, -d).rotateY((side * Math.PI) / 2), LOOKS.indexOf("office"), [1, 1, 1]));
    }
    root.add(new THREE.Mesh(join(far)!, m.front));
  }
  root.add(signs());

  const drawn = new Map<Piece, THREE.Mesh>();
  let version = -1;
  /** Makes the picture hold what the store holds. */
  const sync = () => {
    if (version === store.version) return;
    version = store.version;
    const all = new Set([...store.shells.values(), ...store.insides.values()].flat());
    for (const [p, mesh] of drawn) if (!all.has(p)) { root.remove(mesh); drawn.delete(p); }
    for (const p of all) if (!drawn.has(p)) {
      const mesh = new THREE.Mesh(p.g, m[p.skin]);
      drawn.set(p, mesh);
      root.add(mesh);
    }
  };
  return {
    root, materials: Object.values(m),
    /** Rooms are only drawn when someone could look into them, and nothing that the haze has swallowed. */
    show(camera: THREE.Vector3) {
      sync();
      for (const [p, mesh] of drawn) {
        if (p.room !== undefined) {
          const b = CITY.buildings[p.room];
          mesh.visible = Math.hypot(Math.max(b.x0 - camera.x, 0, camera.x - b.x1), Math.max(b.z0 - camera.z, 0, camera.z - b.z1)) < 24;
        } else {
          const ball = p.g.boundingSphere!;
          mesh.visible = ball.center.distanceTo(camera) - ball.radius < (p.skin === "thing" || p.skin === "bulb" ? 60 : 105);
        }
      }
    },
    /** Lets go of what the graphics card holds; the shapes themselves stay in the store. */
    dispose() {
      root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      Object.values(m).forEach((x) => x.dispose());
    },
  };
}

/** Where the veil comes down to the ground: the edge of the city. */
function Curtain() {
  const mesh = useMemo(() => {
    const g = join([0, 1, 2, 3].map((i) => new THREE.PlaneGeometry(HALF * 2, 26).translate(0, 13, -HALF).rotateY((i * Math.PI) / 2)))!;
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared,
      vertexShader: "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `
        varying vec3 vAt; ${AIR}
        void main() {
          float near = smoothstep(26.0, 4.0, distance(vAt, uFocus));
          float run = ink3(vec3(vAt.x * 0.9, vAt.y * 0.16 + uTime * 0.12, vAt.z * 0.9));
          float a = smoothstep(26.0, 6.0, vAt.y) * (0.25 + 0.65 * step(0.52 - 0.12 * near, run)) * (0.45 + 0.55 * near);
          gl_FragColor = vec4(mix(vec3(0.010, 0.006, 0.022), vec3(0.16, 0.08, 0.30), smoothstep(0.04, 0.0, abs(run - 0.52 + 0.12 * near)) * near), a);
          #include <colorspace_fragment>
        }`,
    }));
    o.renderOrder = 3;
    return o;
  }, []);
  return <primitive object={mesh} />;
}

export default function City({ game }: { game: GameController }) {
  use(prepare());
  const city = useMemo(() => build(), []);
  const asked = useRef(0);
  const seen = useRef(new THREE.Color(0.5, 0.5, 0.7));
  useEffect(() => {
    setNight("#a9b2dc", "#8a7cff", 0.55);
    return () => setNight(null);
  }, []);
  useEffect(() => () => {
    city.dispose();
  }, [city]);
  useFrame(({ camera }, raw) => {
    const s = game.state;
    const [me, foe] = s.fighters;
    shared.uFocus.value.set(me.x, me.y + 1, me.z);
    shared.uGloom.value += (game.gloom - shared.uGloom.value) * (1 - Math.exp(-2 * Math.min(raw, 0.1)));
    if (s.taken) return; // the domain has its own light
    // A little ahead of where they are going.
    if (asked.current++ % 6 === 0) need(me.x + me.vx * 0.8, me.z + me.vz * 0.8);
    city.show(camera.position);
    const near = [me, foe, ...(s.others ?? [])].sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    shared.uFeet.value.forEach((v, i) => (near[i] ? v.set(near[i].x, near[i].y, near[i].z) : v.set(0, -50, 0)));
    const bad = near.filter((f) => f.curse && f.curse.grade <= 2);
    shared.uBad.value.forEach((v, i) => (bad[i] ? v.set(bad[i].x, bad[i].y, bad[i].z, [1, 0.8, 0.5][bad[i].curse!.grade]) : v.set(0, 0, -500, 0)));
    // People are lit by the spot they stand on.
    const [r, g, b, closed] = lightAt(me.x, me.z);
    const room = Math.min(1, closed);
    NIGHT.setRGB(Math.min(1, 0.34 - 0.08 * room + r * 0.72), Math.min(1, 0.37 - 0.09 * room + g * 0.72), Math.min(1, 0.60 - 0.18 * room + b * 0.62));
    seen.current.lerp(NIGHT, 1 - Math.exp(-6 * Math.min(raw, 0.1)));
    air.uNight.value.copy(seen.current);
  });
  return (
    <>
      <Veil />
      <primitive object={city.root} />
      <Street game={game} />
      <Curtain />
      <Ash />
      <Edge game={game} />
    </>
  );
}
const NIGHT = new THREE.Color();

/** The ring a closing technique draws, around whoever drew it. */
function Edge({ game }: { game: GameController }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const { mid, taken } = game.state;
    group.current?.position.set(mid.x, 0, mid.z);
    if (group.current) group.current.visible = !taken;
  });
  return <group ref={group}><FieldEdge game={game} /></group>;
}
