"use client";

// The Lookout: a hilltop court above a bay, just after rain. Surfaces use painted textures from
// art/paint_lookout.py; still water mirrors the painted sky and the fighters.
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "@/game/bot";
import { PROP_SIZE, STAIR_HALF, STAIRS, TERRACE_HEIGHT, TERRACE_Z, type PropKind } from "@/game/terrain";
import type { GameController } from "./controller";
import { box, buildGround, field, FieldEdge, gradient, lathe, Props, R, type PropSkin } from "./shared";

const DIR = "/maps/lookout/";
const FILES = {
  sky: "sky.jpg", stone: "stone.jpg", wall: "wall.jpg", grass: "grass.jpg", wood: "wood.jpg",
  plaster: "plaster.jpg", roof: "roof.jpg", leaves: "leaves.png", puddles: "puddles.jpg",
};
const URLS = Object.fromEntries(Object.entries(FILES).map(([k, v]) => [k, DIR + v])) as Record<keyof typeof FILES, string>;
useTexture.preload(Object.values(URLS));
useTexture.preload(URLS.puddles); // fighters load this one by itself for their reflections

type Paint = Record<keyof typeof FILES, THREE.Texture>;

// The painting is 13 parts wide with its horizon 1 part up. Shown 90 degrees wide, whole cloud
// towers fit in the frame; past its edges it continues mirrored, so it
// joins up with itself after a full turn.
const SPAN = Math.PI / 2;
const LOW = -SPAN / 13;
const TALL = (SPAN * 1408) / 3072;
const SUN = new THREE.Vector3(6, 13, 10).normalize();

/** One clock for wind, ripples and falling leaves. */
const time = { value: 0 };
/** The player's position: whatever stands between them and the camera turns see-through. */
const focus = { value: new THREE.Vector3() };

const CUT = /* glsl */ `
uniform vec3 uFocus;
bool hides(vec3 at) {
  vec3 ray = uFocus - cameraPosition;
  float along = dot(at - cameraPosition, ray) / dot(ray, ray);
  if (along > 0.86 || distance(at, cameraPosition + ray * max(along, 0.0)) > 1.3) return false;
  return mod(gl_FragCoord.x + gl_FragCoord.y, 4.0) >= 1.0;
}
uniform float fEdge;
uniform float fOn;
uniform vec3 fGlow;
vec3 cutOff(vec3 c, vec3 at) {
  float r = length(at.xz) - fEdge;
  c = mix(c, vec3(0.010, 0.014, 0.045), fOn * step(0.0, r) * 0.9);
  return mix(c, fGlow, fOn * step(abs(r), 0.06));
}
vec3 haze(vec3 c, vec3 at) {
  return mix(c, vec3(0.44, 0.74, 0.93), smoothstep(24.0, 80.0, distance(at, cameraPosition)) * 0.6);
}`;
const cutUniforms = { uFocus: focus, fEdge: field.edge, fOn: field.on, fGlow: field.glow };

/** Cel-shaded paint, laid on by position in the world so no model needs its own texture layout. */
function paint(map: THREE.Texture, metres: number, tint = "#ffffff", bright = 1, water?: Paint) {
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(tint).multiplyScalar(bright), gradientMap: gradient() });
  m.customProgramCacheKey = () => (water ? "paint-wet" : "paint");
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, cutUniforms, { uMap: { value: map }, uSize: { value: 1 / metres }, uTime: time });
    if (water) Object.assign(sh.uniforms, { uSky: { value: water.sky }, uWet: { value: water.puddles } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nvarying vec3 vUp;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 at = vec4(transformed, 1.0);
        vec3 up = objectNormal;
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
          up = mat3(instanceMatrix) * up;
        #endif
        vAt = (modelMatrix * at).xyz;
        vUp = mat3(modelMatrix) * up;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vAt;
        varying vec3 vUp;
        uniform sampler2D uMap;
        uniform float uSize;
        uniform float uTime;
        ${CUT}
        ${water ? "uniform sampler2D uSky;\nuniform sampler2D uWet;" : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 side = abs(normalize(vUp));
        vec2 at2 = side.y > 0.55 ? vAt.xz : side.x > side.z ? vAt.zy : vAt.xy;
        diffuseColor.rgb *= texture2D(uMap, at2 * uSize).rgb;
        // Anything right in front of the lens dissolves instead of blocking the fight.
        float near = distance(vAt, cameraPosition);
        if (side.y < 0.55 && near < 2.6 && fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25))) > (near - 0.6) * 0.5) discard;
        ${water ? "" : "if ((side.y < 0.55 || vAt.y > 1.4) && hides(vAt)) discard;"}`)
      .replace("#include <opaque_fragment>", `
        ${water ? /* glsl */ `
        float wet = texture2D(uWet, vAt.xz / 26.0 + 0.5).r;
        outgoingLight *= mix(vec3(1.0), vec3(0.60, 0.68, 0.82), smoothstep(0.02, 0.45, wet));
        float water = smoothstep(0.5, 0.62, wet);
        vec3 d = reflect(normalize(vAt - cameraPosition), vec3(0.0, 1.0, 0.0));
        d.xy += 0.006 * vec2(sin(vAt.z * 9.0 + uTime * 1.7), sin(vAt.x * 7.0 - vAt.z * 5.0 + uTime * 1.3));
        vec2 s = vec2(0.5 + atan(d.x, -d.z) / ${SPAN.toFixed(4)}, (asin(d.y) - ${LOW.toFixed(4)}) / ${TALL.toFixed(4)});
        vec3 mirror = textureLod(uSky, s, 0.0).rgb;
        outgoingLight = mix(outgoingLight, mirror * vec3(0.86, 0.93, 1.0), water * 0.9);
        outgoingLight += vec3(0.5) * (smoothstep(0.46, 0.5, wet) - smoothstep(0.5, 0.56, wet)) * 0.35;` : ""}
        outgoingLight = cutOff(haze(outgoingLight, vAt), vAt);
        #include <opaque_fragment>`);
  };
  return m;
}

function Sky({ map }: { map: THREE.Texture }) {
  const mesh = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 96, 32);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const az = p.getX(i) * Math.PI * 2;
      const el = -0.6 + (p.getY(i) + 0.5) * (0.6 + Math.PI / 2);
      g.attributes.uv.setXY(i, p.getX(i) * 4 + 0.5, (el - LOW) / TALL);
      p.setXYZ(i, Math.sin(az) * Math.cos(el) * 200, Math.sin(el) * 200, -Math.cos(az) * Math.cos(el) * 200);
    }
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.renderOrder = -1;
    return m;
  }, [map]);
  // Always the same distance away.
  useFrame(({ camera }) => mesh.position.set(camera.position.x, camera.position.y, camera.position.z));
  return <primitive object={mesh} />;
}

const TREES: [x: number, y: number, z: number, size: number][] = [
  [-16.5, -0.4, -7, 1.35], [16.8, -0.4, -8.5, 1.5], [-20, -1.6, -1, 1.2], [21, -1.6, -2, 1.1],
  [-12, -2.6, -17, 1.05], [13.5, -2.4, -18, 1], [-25, -3, -13, 1.4], [27, -3, -14, 1.4],
  // The far side, now that the camera can turn around.
  [-17.5, -0.6, 8, 1.4], [18, -0.6, 7, 1.25], [-9.5, -0.9, 17, 1.2], [11, -1, 17.5, 1.45], [23, -2.4, 15, 1.3], [-24, -2.4, 16, 1.3],
];

/** Leaves are camera-facing sprigs shaded as if they were one round clump, like painted foliage. */
function buildFoliage() {
  const r = rng(20);
  const at: number[] = [];
  const out: number[] = [];
  const info: number[] = [];
  const cores: THREE.BufferGeometry[] = [];
  const trunks: THREE.BufferGeometry[] = [];
  const clump = (x: number, y: number, z: number, rad: number, n: number, sprig: number, hue: number) => {
    cores.push(new THREE.IcosahedronGeometry(rad * 0.8, 1).scale(1, 0.85, 1).translate(x, y, z));
    for (let i = 0; i < n; i++) {
      // Evenly spread, so the dark middle never shows through a gap.
      const v = 1 - (2 * (i + 0.5)) / n;
      const a = i * 2.39996 + r() * 0.5;
      const s = Math.sqrt(1 - v * v);
      const d = [Math.cos(a) * s, v, Math.sin(a) * s];
      at.push(x + d[0] * rad, y + d[1] * rad * 0.85, z + d[2] * rad);
      out.push(...d);
      info.push(sprig * (0.8 + r() * 0.5), r() * 6.28, hue);
    }
  };
  for (const [x, y, z, k] of TREES) {
    const lean = (r() - 0.5) * 0.8;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y - 1, z), new THREE.Vector3(x + lean * 0.4, y + 1.6 * k, z), new THREE.Vector3(x + lean, y + 3.8 * k, z),
    ]);
    trunks.push(new THREE.TubeGeometry(path, 6, 0.26 * k, 7));
    for (const [dx, dy, dz, rad] of [[0, 5.1, 0, 1.7], [-1.6, 4, 0.3, 1.35], [1.6, 4.2, 0.2, 1.4], [-0.6, 3.7, 1.1, 1.2], [0.9, 5.9, -0.3, 1.15]]) {
      clump(x + lean + dx * k, y + dy * k, z + dz * k, rad * k, 84, 1.05 * k, r() * 0.3);
    }
  }
  // Bushes hugging the rim, leaving the middle open for the view.
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1;
    const a = 0.42 + (i / 46) * 2.5;
    const rad = 0.55 + r() * 0.55;
    const d = R + 0.7 + r() * 1.6;
    clump(Math.sin(a) * d * side, rad * 0.45 - 0.1 + (Math.cos(a) * d > -TERRACE_Z ? 0.5 : 0), -Math.cos(a) * d, rad, 40, 0.66, 0.2 + r() * 0.5);
  }
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute("position", quad.attributes.position);
  g.setAttribute("uv", quad.attributes.uv);
  g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
  g.setAttribute("aOut", new THREE.InstancedBufferAttribute(new Float32Array(out), 3));
  g.setAttribute("aInfo", new THREE.InstancedBufferAttribute(new Float32Array(info), 3));
  g.instanceCount = at.length / 3;
  return { g, cores: mergeGeometries(cores), trunks: mergeGeometries(trunks) };
}

function Foliage({ art }: { art: Paint }) {
  const f = useMemo(() => buildFoliage(), []);
  const [leaves, core, bark] = useMemo(() => [
    new THREE.ShaderMaterial({
      uniforms: { ...cutUniforms, uMap: { value: art.leaves }, uTime: time, uSun: { value: SUN } },
      vertexShader: /* glsl */ `
        attribute vec3 aAt; attribute vec3 aOut; attribute vec3 aInfo;
        uniform float uTime;
        varying vec2 vUv; varying vec3 vOut; varying vec3 vAt; varying float vHue;
        void main() {
          vec3 at = aAt;
          float gust = sin(uTime * 1.1 + aAt.x * 0.35) * 0.5 + 0.5;
          at.x += (sin(uTime * 2.3 + aInfo.y) * 0.05 + gust * 0.12) * (0.3 + 0.12 * max(aAt.y, 0.0));
          float turn = aInfo.y + sin(uTime * 1.9 + aInfo.y * 3.0) * 0.10;
          vec2 c = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * aInfo.x;
          vec4 mv = viewMatrix * vec4(at, 1.0);
          mv.xy += c;
          vUv = uv; vOut = aOut; vAt = at; vHue = aInfo.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform vec3 uSun;
        varying vec2 vUv; varying vec3 vOut; varying vec3 vAt; varying float vHue;
        ${CUT}
        void main() {
          vec4 t = texture2D(uMap, vUv);
          if (t.a < 0.45 || hides(vAt)) discard;
          float lit = dot(normalize(vOut), uSun) + (t.r - 0.75) * 0.9;
          vec3 c = vec3(0.022, 0.165, 0.110);
          c = mix(c, vec3(0.040, 0.300, 0.115), smoothstep(-0.12, -0.04, lit));
          c = mix(c, vec3(0.135, 0.480, 0.105), smoothstep(0.30, 0.38, lit));
          c = mix(c, vec3(0.420, 0.720, 0.130), smoothstep(0.72, 0.80, lit));
          c = mix(c, c * vec3(1.5, 1.08, 0.7), vHue);
          gl_FragColor = vec4(cutOff(haze(c, vAt), vAt), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
    paint(art.grass, 3, "#4f8f78"),
    paint(art.wood, 1.6, "#a08a90"),
  ], [art]);
  return (
    <>
      <mesh geometry={f.cores} material={core} />
      <mesh geometry={f.trunks} material={bark} />
      <mesh geometry={f.g} material={leaves} frustumCulled={false} />
    </>
  );
}

/** Tufts along the terrace and the hillside, swaying in the same wind as the trees. */
function Grass() {
  const mesh = useMemo(() => {
    const r = rng(5);
    const at: number[] = [];
    const add = (x: number, y: number, z: number) => at.push(x, y, z, r());
    for (let i = 0; i < 1500; i++) {
      const a = Math.PI + (r() - 0.5) * 2.2;
      const d = Math.sqrt(r()) * R;
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      // Thick near the edge and rim, thin where people fight.
      if (z < TERRACE_Z - 0.25 && (r() < 0.22 || z > TERRACE_Z - 0.8 || d > R - 1.6)) {
        if (z > TERRACE_Z - 0.9 && STAIRS.some((s) => Math.abs(x - s) < STAIR_HALF + 0.1)) continue;
        add(x, TERRACE_HEIGHT, z);
      }
    }
    for (let i = 0; i < 1700; i++) {
      const a = r() * Math.PI * 2;
      const d = R + 0.05 + r() * r() * 6;
      add(Math.sin(a) * d, hill(d), Math.cos(a) * d);
    }
    // Weeds in the corners where wall meets floor.
    for (let i = 0; i < 240; i++) {
      const x = (r() * 2 - 1) * 11;
      if (!STAIRS.some((s) => Math.abs(x - s) < STAIR_HALF + 0.05)) add(x, 0, TERRACE_Z + 0.06 + r() * 0.16);
    }
    const g = new THREE.InstancedBufferGeometry();
    const blades = [-0.09, 0, 0.08].flatMap((x, i) => {
      const lean = [-0.07, 0.02, 0.09][i];
      return [x - 0.028, 0, 0, x + 0.028, 0, 0, x + lean, [0.8, 1.15, 0.9][i], 0];
    });
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(blades), 3));
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.instanceCount = at.length / 4;
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...cutUniforms, uTime: time },
      vertexShader: /* glsl */ `
        attribute vec4 aAt; uniform float uTime; varying float vH; varying float vHue; varying vec3 vAt;
        void main() {
          float h = position.y;
          // Blades turn to face the camera.
          vec2 across = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0]));
          float w = position.x * (1.0 + aAt.w);
          vec3 p = vec3(across.x * w, h * (0.20 + 0.20 * aAt.w), across.y * w) + aAt.xyz;
          p.x += h * h * (0.05 * sin(uTime * 2.4 + aAt.x * 1.3 + aAt.z) + 0.05 * sin(uTime * 1.1 + aAt.x * 0.35));
          vH = h; vHue = aAt.w; vAt = p;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vH; varying float vHue; varying vec3 vAt;
        ${CUT}
        void main() {
          vec3 c = mix(vec3(0.045, 0.270, 0.090), mix(vec3(0.150, 0.500, 0.100), vec3(0.450, 0.720, 0.120), step(0.6, vHue)), step(0.42, vH));
          gl_FragColor = vec4(cutOff(haze(c, vAt), vAt), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const out = new THREE.Mesh(g, m);
    out.frustumCulled = false;
    return out;
  }, []);
  return <primitive object={mesh} />;
}

const hill = (d: number) => -0.06 - Math.max(0, d - R - 1.5) ** 1.35 * 0.12;

function buildHill() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const d = R - 0.1 + i * i * 0.2;
    pts.push(new THREE.Vector2(d, hill(d)));
  }
  return new THREE.LatheGeometry(pts.reverse(), 64); // outside in, so it faces up
}

/** Houses down the slope, a fence along the rim, and poles carrying wires across the sky. */
function buildTown() {
  const walls: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  const timber: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const homes: [number, number, number, number, number, number][] = [
    [-9.5, -3.4, -22, 6, 4.6, 0.25], [-18, -4.4, -25, 7, 4.8, -0.15], [10, -3.7, -23, 6.5, 4.6, -0.3], [19, -4.2, -26, 7, 5.2, 0.12],
    [-3.5, -7, -30, 6, 4.6, 0.1], [4.5, -7.2, -32, 5.5, 4.6, -0.2],
    [-14, -3.8, 24, 6.5, 4.6, 2.9], [2, -4.2, 26, 7, 4.8, 3.2], [17, -4, 25, 6, 4.6, 3.5], [-29, -5, 3, 6.5, 4.8, 1.5], [30, -5, 2, 6.5, 4.8, -1.6],
  ];
  for (const [x, y, z, w, h, turn] of homes) {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, y, z);
    const d = w * 0.72;
    walls.push(place(box(w, h, d, 0, h / 2, 0)));
    const gable = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.6, 0), new THREE.Vector2(d / 2 + 0.6, 0), new THREE.Vector2(0, w * 0.32)]);
    roofs.push(place(new THREE.ExtrudeGeometry(gable, { depth: w + 1, bevelEnabled: false }).translate(0, h - 0.1, -(w + 1) / 2).rotateY(Math.PI / 2)));
    timber.push(place(box(w + 1.1, 0.16, 0.2, 0, h + w * 0.32 - 0.1, 0)), place(box(w + 0.1, 0.18, 0.1, 0, h * 0.52, d / 2)));
    for (const k of [-0.28, 0.05, 0.3]) glass.push(place(box(w * 0.17, h * 0.22, 0.08, w * k, h * 0.76, d / 2)));
  }
  const gate = (2 * Math.PI) / 46;
  for (let i = 0; i < 46; i++) {
    const a = i * gate;
    const x = Math.sin(a) * (R - 0.15);
    const z = -Math.cos(a) * (R - 0.15);
    const y = z <= TERRACE_Z ? TERRACE_HEIGHT : 0;
    timber.push(box(0.11, 0.8, 0.11, x, y + 0.4, z));
    const b = a + gate;
    const x2 = Math.sin(b) * (R - 0.15);
    const z2 = -Math.cos(b) * (R - 0.15);
    if ((z2 <= TERRACE_Z) !== (z <= TERRACE_Z)) continue;
    const len = Math.hypot(x2 - x, z2 - z);
    for (const h of [0.42, 0.72]) {
      timber.push(new THREE.BoxGeometry(len + 0.05, 0.07, 0.05).rotateY(Math.atan2(-(z2 - z), x2 - x)).translate((x + x2) / 2, y + h, (z + z2) / 2));
    }
  }
  const poles = [[-24, -3, -12], [-10.5, -1.6, -17.5], [7, -2, -19.5], [25, -3, -15], [24, -3, 11], [5, -2, 20.5], [-20, -3, 13]];
  const wires: number[] = [];
  const tops = poles.map(([x, y, z]) => {
    timber.push(new THREE.CylinderGeometry(0.1, 0.15, 11, 8).translate(x, y + 5.5, z), box(1.9, 0.11, 0.11, x, y + 10.3, z), box(1.4, 0.1, 0.1, x, y + 9.6, z));
    walls.push(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 10).translate(x + 0.32, y + 8.6, z + 0.1));
    return [x, y + 10.4, z];
  });
  for (let i = 0; i < tops.length; i++) {
    for (const [dx, dy] of [[-0.85, 0], [0, 0], [0.85, 0], [0.6, -0.75]]) {
      for (let k = 0; k < 16; k++) {
        for (const t of [k / 16, (k + 1) / 16]) {
          const [a, b] = [tops[i], tops[(i + 1) % tops.length]];
          wires.push(a[0] + (b[0] - a[0]) * t + dx, a[1] + (b[1] - a[1]) * t + dy - Math.sin(t * Math.PI) * 1.1, a[2] + (b[2] - a[2]) * t);
        }
      }
    }
  }
  const line = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
  return {
    walls: mergeGeometries(walls), roofs: mergeGeometries(roofs), glass: mergeGeometries(glass), line,
    timber: mergeGeometries(timber),
  };
}

function World({ art }: { art: Paint }) {
  const g = useMemo(() => ({ ...buildGround(), hill: buildHill(), town: buildTown() }), []);
  const m = useMemo(() => ({
    joint: paint(art.stone, 5, "#7f8dad", 1.1, art), slab: paint(art.stone, 5, "#fff4e2", 1.6, art), alt: paint(art.stone, 6.5, "#eef0f2", 1.45, art),
    grass: paint(art.grass, 5), wall: paint(art.wall, 3.2, "#fff6e6", 1.45), step: paint(art.stone, 3, "#fff4e2", 1.7), edge: paint(art.stone, 2, "#7c8cad"),
    lip: paint(art.stone, 2, "#fff6e6", 1.9), wood: paint(art.wood, 1.2, "#c9b2a8"), roof: paint(art.roof, 2.2), plaster: paint(art.plaster, 4),
    glass: new THREE.MeshBasicMaterial({ color: "#5d86ad" }), wire: new THREE.LineBasicMaterial({ color: "#33496e" }),
  }), [art]);
  return (
    <>
      <mesh position-y={-1.5} receiveShadow material={m.joint}><cylinderGeometry args={[R, R - 2.5, 3, 72]} /></mesh>
      <mesh geometry={g.slabs} material={m.slab} receiveShadow />
      <mesh geometry={g.alt} material={m.alt} receiveShadow />
      <mesh geometry={g.terrace} material={[m.grass, m.wall]} receiveShadow castShadow />
      <mesh geometry={g.stairs} material={m.step} receiveShadow castShadow />
      <mesh geometry={g.edges} material={m.edge} />
      <mesh geometry={g.rails} material={m.lip} receiveShadow />
      <mesh geometry={g.hill} material={m.grass} />
      <mesh geometry={g.town.walls} material={m.plaster} />
      <mesh geometry={g.town.roofs} material={m.roof} />
      <mesh geometry={g.town.glass} material={m.glass} />
      <mesh geometry={g.town.timber} material={m.wood} />
      <lineSegments geometry={g.town.line} material={m.wire} />
    </>
  );
}

/** Loose leaves crossing the court. All motion happens on the graphics chip. */
function Drift() {
  const mesh = useMemo(() => {
    const r = rng(9);
    const n = 46;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 0, -0.45, 0, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0.45, 0]), 3));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n * 4 }, () => r())), 4));
    g.instanceCount = n;
    const out = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...cutUniforms, uTime: time },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime; varying float vHue; varying vec3 vAt;
        void main() {
          float t = fract(aSeed.x + uTime * (0.035 + 0.03 * aSeed.y));
          vec3 at = vec3(-17.0 + 34.0 * t, 5.5 * (1.0 - t) * (0.3 + 0.9 * aSeed.z) + 0.3, -12.0 + 19.0 * aSeed.w);
          at.y += sin(uTime * 1.4 + aSeed.x * 40.0) * 0.35;
          float a = uTime * (1.5 + 2.0 * aSeed.y) + aSeed.z * 9.0;
          vec3 p = position * 0.085;
          p = vec3(p.x * cos(a) - p.y * sin(a), p.x * sin(a) * 0.6 + p.y * cos(a), p.x * sin(a * 0.7));
          vAt = at + p; vHue = aSeed.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vHue; varying vec3 vAt; ${CUT}
        void main() {
          gl_FragColor = vec4(cutOff(mix(vec3(0.30, 0.62, 0.12), vec3(0.95, 0.55, 0.10), step(0.62, vHue)), vAt), 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    out.frustumCulled = false;
    return out;
  }, []);
  return <primitive object={mesh} />;
}

function buildSkin(art: Paint): PropSkin {
  const { pillar, urn, stone } = PROP_SIZE;
  const r = pillar.r;
  const post = mergeGeometries([
    box(r * 1.9, 0.26, r * 1.9, 0, 0.13, 0), box(r * 1.35, pillar.height - 0.65, r * 1.35, 0, (pillar.height - 0.65) / 2 + 0.2, 0),
  ]);
  const cap = new THREE.ConeGeometry(r * 1.75, 0.55, 4).rotateY(Math.PI / 4).translate(0, pillar.height - 0.18, 0);
  const u = urn.r;
  const h = urn.height;
  const pot = lathe([[0, 0], [u * 0.6, 0], [u * 0.68, 0.06], [u, h * 0.52], [u * 0.88, h * 0.74], [u * 0.55, h * 0.86], [u * 0.68, h], [u * 0.5, h], [u * 0.42, h * 0.84], [0, h * 0.84]], 20);
  const glaze = lathe([[u * 1.012, h * 0.53], [u * 0.905, h * 0.745], [u * 0.565, h * 0.865], [u * 0.7, h * 1.004]], 20);
  const rock = mergeVertices(new THREE.IcosahedronGeometry(stone.r * 1.12, 4).deleteAttribute("uv").deleteAttribute("normal"), 0.001);
  const p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.1 * Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7) + 0.05 * Math.sin(y * 4 + x * 2);
    p.setXYZ(i, x * k, Math.max(0, (y * 0.95 + 0.62) * k), z * k);
  }
  rock.computeVertexNormals();
  const chip = paint(art.stone, 1.5, "#ffffff", 1.4);
  const solid = (map: THREE.Texture, size: number, tint: string, bright: number) => paint(map, size, tint, bright);
  const parts: Record<PropKind, { g: THREE.BufferGeometry; m: THREE.Material }[]> = {
    pillar: [{ g: post, m: solid(art.wall, 2.2, "#fff6e6", 1.5) }, { g: cap, m: solid(art.roof, 1.8, "#ffffff", 1) }],
    urn: [{ g: pot, m: solid(art.plaster, 1.6, "#d98a5c", 1) }, { g: glaze, m: solid(art.plaster, 1.6, "#3f79a8", 1) }],
    stone: [{ g: rock, m: solid(art.wall, 2.8, "#fff6e6", 1.45) }],
  };
  return {
    parts, chip, line: new THREE.MeshBasicMaterial({ visible: false }), lineWidth: 0,
    chipColor: { pillar: "#dfe4ea", urn: "#d98a5c", stone: "#c3cbd6" },
  };
}

export default function Lookout({ game }: { game: GameController }) {
  const art = useTexture(URLS, (loaded) => {
    // Arrives as a plain list, in the same order as FILES.
    const names = Object.keys(FILES);
    (loaded as unknown as THREE.Texture[]).forEach((t, k) => {
      t.colorSpace = names[k] === "puddles" ? THREE.NoColorSpace : THREE.SRGBColorSpace;
      t.wrapS = names[k] === "sky" ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      t.wrapT = t.wrapS;
      t.anisotropy = 4;
      t.needsUpdate = true;
    });
  }) as Paint;
  const skin = useMemo(() => buildSkin(art), [art]);
  useFrame((_, dt) => {
    const [me] = game.state.fighters;
    focus.value.set(me.x, me.y + 1, me.z);
    if (!game.view.paused) time.value += Math.min(dt, 0.05);
  });
  return (
    <>
      <ambientLight color="#a9c4ff" intensity={1.45} />
      <directionalLight
        position={[6, 13, 10]} color="#fff0d2" intensity={1.85} castShadow
        shadow-mapSize={[1024, 1024]} shadow-normalBias={0.05} shadow-camera-left={-14} shadow-camera-right={14}
        shadow-camera-top={14} shadow-camera-bottom={-14}
      />
      <Sky map={art.sky} />
      <World art={art} />
      <Foliage art={art} />
      <Grass />
      <Drift />
      <Props game={game} skin={skin} />
      <FieldEdge game={game} />
    </>
  );
}

