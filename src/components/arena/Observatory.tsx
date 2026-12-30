"use client";

// The Fallen Observatory: a dusk rooftop with a raised terrace, stairs, and things that break.
// Shapes follow src/game/terrain.ts exactly, so what you see is what blocks you.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ARENA_RADIUS } from "@/game/sim";
import { PROP_SIZE, type PropKind } from "@/game/terrain";
import type { GameController } from "./controller";
import { box, buildGround, field, FieldEdge, gradient, lathe, Props, R, type PropSkin } from "./shared";

const C = {
  floor: "#6d6a9c", floorAlt: "#7a76a8", terrace: "#8a7fae", wall: "#544d80", stair: "#9a8dba", trim: "#e0b56a",
  pillar: "#c9b7d6", band: "#e0b56a", urn: "#c4694f", stone: "#5f6f9c", rune: "#8ff5e2", ink: "#16122a", metal: "#b98d4e",
};

function toon(color: string) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient() });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { fEdge: field.edge, fGlow: field.glow, fOn: field.on });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 at = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          at = instanceMatrix * at;
        #endif
        vAt = (modelMatrix * at).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nuniform float fEdge;\nuniform float fOn;\nuniform vec3 fGlow;")
      .replace("#include <opaque_fragment>", `
        float r = length(vAt.xz) - fEdge;
        outgoingLight = mix(outgoingLight, vec3(0.012, 0.010, 0.03), fOn * step(0.0, r) * 0.9);
        outgoingLight = mix(outgoingLight, fGlow, fOn * step(abs(r), 0.07));
        #include <opaque_fragment>`);
  };
  return m;
}
const inkMaterial = () => new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });

function Ground() {
  const g = useMemo(() => buildGround(), []);
  const m = useMemo(() => ({
    floor: toon(C.wall), slab: toon(C.floor), alt: toon(C.floorAlt), terrace: toon(C.terrace), wall: toon(C.wall), stair: toon(C.stair), trim: toon(C.trim),
  }), []);
  return (
    <>
      <mesh position-y={-1.5} receiveShadow material={m.floor}>
        <cylinderGeometry args={[R, R - 2.5, 3, 72]} />
      </mesh>
      <mesh geometry={g.slabs} material={m.slab} receiveShadow />
      <mesh geometry={g.alt} material={m.alt} receiveShadow />
      <mesh geometry={g.terrace} material={[m.terrace, m.wall]} receiveShadow castShadow />
      <mesh geometry={g.stairs} material={m.stair} receiveShadow castShadow />
      <mesh geometry={g.rails} material={m.trim} receiveShadow />
      <mesh geometry={g.edges} material={m.wall} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[ARENA_RADIUS, ARENA_RADIUS + 0.14, 96]} />
        <meshBasicMaterial color={C.trim} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <ringGeometry args={[0.75, 0.95, 40]} />
        <meshBasicMaterial color={C.trim} />
      </mesh>
    </>
  );
}

function buildProp(kind: PropKind): [THREE.BufferGeometry, string][] {
  const { r, height: h } = PROP_SIZE[kind];
  if (kind === "pillar") {
    return [
      [mergeGeometries([
        lathe([[0, 0.28], [r * 0.72, 0.28], [r * 0.64, h * 0.5], [r * 0.7, h - 0.3], [0, h - 0.3]], 10).toNonIndexed(),
        box(r * 1.9, 0.28, r * 1.9, 0, 0.14, 0).toNonIndexed(), box(r * 1.8, 0.3, r * 1.8, 0, h - 0.15, 0).toNonIndexed(),
      ]), C.pillar],
      [mergeGeometries([0.42, h - 0.42].map((y) => new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.12, 14).translate(0, y, 0))), C.band],
    ];
  }
  if (kind === "urn") {
    return [
      [lathe([[0, 0], [r * 0.55, 0], [r * 0.6, 0.08], [r, h * 0.5], [r * 0.85, h * 0.72], [r * 0.45, h * 0.84], [r * 0.62, h], [r * 0.4, h], [r * 0.3, h * 0.8], [0, h * 0.8]]), C.urn],
      [new THREE.TorusGeometry(r * 0.99, 0.04, 6, 24).rotateX(Math.PI / 2).translate(0, h * 0.5, 0), C.band],
    ];
  }
  const rock = new THREE.CylinderGeometry(r * 0.72, r * 1.05, h, 6).rotateY(0.4).translate(0, h / 2, 0);
  const cap = new THREE.CylinderGeometry(r * 0.3, r * 0.72, 0.22, 6).rotateY(0.4).translate(0, h + 0.11, 0);
  const rune = new THREE.TorusGeometry(r * 0.32, 0.035, 6, 6).translate(0, h * 0.58, r * 0.83);
  return [[mergeGeometries([rock, cap]), C.stone], [rune, C.rune]];
}

const SKY = /* glsl */ `
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = mix(vec3(0.93, 0.42, 0.30), vec3(0.42, 0.17, 0.42), smoothstep(-0.12, 0.16, h));
  c = mix(c, vec3(0.07, 0.05, 0.20), smoothstep(0.10, 0.55, h));
  // One huge low sun, banded like a print.
  vec3 s = normalize(vec3(-0.30, 0.10, -1.0));
  float r = distance(d, s);
  float cut = step(0.35, fract((d.y - s.y) * 26.0)) + step(s.y, d.y);
  c = mix(c, vec3(1.0, 0.80, 0.52), step(r, 0.20) * clamp(cut, 0.0, 1.0));
  c += vec3(0.25, 0.10, 0.05) * smoothstep(0.55, 0.2, r);
  // Far cloud bank below the horizon line.
  float w = 0.018 * sin(d.x * 21.0) + 0.012 * sin(d.x * 47.0 + 1.0) - 0.035;
  c = mix(c, vec3(0.30, 0.13, 0.36), step(h, w));
  c = mix(c, vec3(0.17, 0.09, 0.28), step(h, w - 0.07 + 0.02 * sin(d.x * 13.0)));
  gl_FragColor = vec4(c, 1.0);
}`;

function Backdrop({ game }: { game: GameController }) {
  const rings = useRef<THREE.Group>(null);
  const rocks = useRef<THREE.Group>(null);
  const sky = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fragmentShader: SKY,
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  }), []);
  const metal = useMemo(() => new THREE.MeshToonMaterial({ color: C.metal }), []);
  const dark = useMemo(() => new THREE.MeshBasicMaterial({ color: "#2b1c48" }), []);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame(({ clock }, dt) => {
    if (calm || game.view.paused) return;
    rings.current?.children.forEach((r, i) => r.rotateOnAxis(new THREE.Vector3(0, 1, 0), dt * [0.05, -0.08, 0.12][i]));
    rocks.current?.children.forEach((r, i) => { r.position.y += Math.sin(clock.elapsedTime * 0.5 + i * 2) * dt * 0.12; });
  });
  return (
    <>
      <mesh material={sky} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[90, 32, 24]} />
      </mesh>
      {/* The broken sky-instrument the place was built around. */}
      <group position={[0, 3.4, -20]} ref={rings}>
        {[[8.2, 0.34, 1.35, 5.2], [6.6, 0.26, 1.05, 6.28], [5, 0.2, 1.75, 4.4]].map(([r, t, tilt, arc]) => (
          <mesh key={r} material={metal} rotation={[tilt, 0, tilt * 0.3]}>
            <torusGeometry args={[r, t, 8, 72, arc]} />
          </mesh>
        ))}
      </group>
      <group ref={rocks}>
        {[[-19, 1, -16, 2.6], [20, 3, -20, 3.4], [-27, 6, -30, 3], [28, -2, -12, 2.4], [12, 9, -34, 2]].map(([x, y, z, s]) => (
          <mesh key={x} material={dark} position={[x, y, z]} scale={[s, s * 0.7, s]}>
            <coneGeometry args={[1, 2.4, 6]} />
          </mesh>
        ))}
      </group>
    </>
  );
}

function buildSkin(): PropSkin {
  const make = (k: PropKind) => buildProp(k).map(([g, c]) => ({ g, m: toon(c) }));
  return {
    parts: { pillar: make("pillar"), urn: make("urn"), stone: make("stone") }, line: inkMaterial(), lineWidth: 0.035,
    chip: toon("#ffffff"), chipColor: { pillar: C.pillar, urn: C.urn, stone: C.stone },
  };
}

export default function Observatory({ game }: { game: GameController }) {
  const skin = useMemo(() => buildSkin(), []);
  return (
    <>
      <ambientLight color="#b9a8ff" intensity={1.3} />
      <directionalLight
        position={[6, 13, 10]} color="#ffe0b8" intensity={2.1} castShadow
        shadow-mapSize={[1024, 1024]} shadow-normalBias={0.06} shadow-camera-left={-14} shadow-camera-right={14}
        shadow-camera-top={14} shadow-camera-bottom={-14}
      />
      <Backdrop game={game} />
      <Ground />
      <Props game={game} skin={skin} />
      <FieldEdge game={game} />
    </>
  );
}
