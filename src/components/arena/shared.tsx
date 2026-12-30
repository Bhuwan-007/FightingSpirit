"use client";

// Pieces every map shares: the ground's shape, breakable props with their debris, and the edge
// that Closing World draws. Maps only decide how these look.
import { has } from "@/game/techniques";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ARENA_RADIUS } from "@/game/sim";
import {
  heightAt, PROP_SIZE, STAIR_FOOT_Z, STAIR_HALF, STAIRS, standing, TERRACE_HEIGHT, TERRACE_Z, type PropKind,
} from "@/game/terrain";
import type { GameController } from "./controller";

export const R = ARENA_RADIUS + 0.6;

/** Shared by every arena surface: where Closing World has cut the field off, and in whose colour. */
export const field = { edge: { value: 100 }, glow: { value: new THREE.Color("#ffffff") }, on: { value: 0 } };

let ramp: THREE.DataTexture | null = null;
export function gradient() {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([120, 120, 255, 255]), 4, 1, THREE.RedFormat);
    ramp.needsUpdate = true;
  }
  return ramp;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

/** The terrace is the part of the circle behind its front edge, with gaps left for the stairs. */
function terraceShape(grow: number) {
  const z = -TERRACE_Z - grow;
  const r = R + grow;
  const half = Math.acos(z / r);
  const s = new THREE.Shape();
  s.absarc(0, 0, r, Math.PI / 2 - half, Math.PI / 2 + half, false);
  s.closePath();
  return s;
}

export function buildGround() {
  const steps = 6;
  const run = (STAIR_FOOT_Z - TERRACE_Z) / steps;
  const stairs: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  const edges: THREE.BufferGeometry[] = [];
  for (const x of STAIRS) {
    for (let i = 0; i < steps; i++) {
      const h = (TERRACE_HEIGHT * (i + 0.6)) / steps;
      stairs.push(box(STAIR_HALF * 2, h, run, x, h / 2, STAIR_FOOT_Z - run * (i + 0.5)));
      edges.push(box(STAIR_HALF * 2 + 0.04, 0.05, 0.07, x, h, STAIR_FOOT_Z - run * i - 0.02));
    }
    for (const side of [-1, 1]) rails.push(box(0.16, 0.12, 0.16, x + side * STAIR_HALF, TERRACE_HEIGHT + 0.06, TERRACE_Z - 0.1));
  }
  // Lip along the terrace edge, open where the stairs meet it.
  const end = Math.sqrt(R * R - TERRACE_Z * TERRACE_Z);
  const stops = [-end, ...STAIRS.flatMap((x) => [x - STAIR_HALF, x + STAIR_HALF]), end];
  for (let i = 0; i < stops.length; i += 2) {
    rails.push(box(stops[i + 1] - stops[i], 0.09, 0.22, (stops[i] + stops[i + 1]) / 2, TERRACE_HEIGHT + 0.01, TERRACE_Z - 0.08));
  }
  const terrace = new THREE.ExtrudeGeometry(terraceShape(0), { depth: TERRACE_HEIGHT, bevelEnabled: false, curveSegments: 48 }).rotateX(-Math.PI / 2);
  // Paving: rings of slabs with thin gaps.
  const slabs: THREE.BufferGeometry[] = [];
  const alt: THREE.BufferGeometry[] = [];
  for (let ring = 0; ring < 5; ring++) {
    const n = 6 + ring * 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const inner = ring === 0 ? 1.1 : ring * 2.3 + 0.05;
      const g = new THREE.RingGeometry(inner, ring * 2.3 + 2.25, 6, 1, a, (Math.PI * 2) / n - 0.05 / (ring + 0.7)).rotateX(-Math.PI / 2).translate(0, 0.012, 0);
      ((i * 7 + ring * 3) % 3 === 0 ? alt : slabs).push(g);
    }
  }
  return { stairs: mergeGeometries(stairs), rails: mergeGeometries(rails), edges: mergeGeometries(edges), terrace, slabs: mergeGeometries(slabs), alt: mergeGeometries(alt) };
}

export const lathe = (pts: [number, number][], seg = 18) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);


/** Pushes every point outward so the back faces draw as an ink line. */
function outline(g: THREE.BufferGeometry, by: number) {
  const o = g.clone();
  const p = o.attributes.position;
  const sum = new Map<string, THREE.Vector3>();
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i)) ?? new THREE.Vector3();
    sum.set(key(i), v.add(new THREE.Vector3().fromBufferAttribute(o.attributes.normal, i)));
  }
  const moved = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    new THREE.Vector3().fromBufferAttribute(p, i).addScaledVector(sum.get(key(i))!.clone().normalize(), by).toArray(moved, i * 3);
  }
  o.setAttribute("position", new THREE.BufferAttribute(moved, 3));
  return o;
}

const CHUNKS = 120;
const PER_BREAK = 20;

export interface PropSkin {
  parts: Record<PropKind, { g: THREE.BufferGeometry; m: THREE.Material }[]>;
  line: THREE.Material;
  lineWidth: number;
  chip: THREE.Material;
  chipColor: Record<PropKind, string>;
}

export function Props({ game, skin }: { game: GameController; skin: PropSkin }) {
  const group = useRef<THREE.Group>(null);
  const shards = useRef<THREE.InstancedMesh>(null);
  const shake = useRef<number[]>([]);
  const next = useRef(0);
  const bits = useRef(Array.from({ length: CHUNKS }, () => ({
    at: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), turn: new THREE.Euler(), size: 0, life: 0,
  })));
  const ink = useMemo(() => {
    const make = (k: PropKind) => outline(skin.parts[k][0].g, skin.lineWidth);
    return { pillar: make("pillar"), urn: make("urn"), stone: make("stone") };
  }, [skin]);
  const chip = useMemo(() => ({ g: new THREE.IcosahedronGeometry(0.5, 0), o: new THREE.Object3D() }), []);
  const layout = useMemo(() => game.state.props.map((p) => ({ ...p })), [game]);

  useEffect(() => game.onEvent((e) => {
    if (e.kind !== "propHit" && e.kind !== "propBreak") return;
    shake.current[e.id] = 1;
    const p = layout[e.id];
    const size = PROP_SIZE[p.kind];
    const color = new THREE.Color(skin.chipColor[p.kind]);
    const n = e.kind === "propBreak" ? PER_BREAK : 4;
    for (let k = 0; k < n; k++) {
      const i = next.current++ % CHUNKS;
      const b = bits.current[i];
      const a = Math.random() * Math.PI * 2;
      const out = 1.5 + Math.random() * 4;
      b.at.set(p.x + Math.cos(a) * p.r * 0.6, p.y + (0.15 + Math.random() * 0.85) * size.height, p.z + Math.sin(a) * p.r * 0.6);
      b.v.set(Math.cos(a) * out, 1.5 + Math.random() * 4.5, Math.sin(a) * out);
      b.size = e.kind === "propBreak" ? 0.16 + Math.random() * 0.34 : 0.1 + Math.random() * 0.1;
      b.life = 1;
      shards.current?.setColorAt(i, color);
    }
    if (shards.current?.instanceColor) shards.current.instanceColor.needsUpdate = true;
  }), [game, layout, skin]);

  useFrame((_, raw) => {
    const dt = game.view.paused ? 0 : Math.min(raw, 0.05);
    group.current?.children.forEach((c, i) => {
      const p = game.state.props[i];
      c.visible = standing(p);
      const k = (shake.current[i] = (shake.current[i] ?? 0) * Math.exp(-9 * dt));
      const hurt = p.kind === "stone" ? 0 : 1 - p.hp / PROP_SIZE[p.kind].hp;
      c.rotation.z = Math.sin(performance.now() / 18) * k * 0.09 + hurt * 0.07 * (p.x > 0 ? 1 : -1);
    });
    if (!shards.current) return;
    bits.current.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt * 0.45;
        b.v.y -= 20 * dt;
        b.at.addScaledVector(b.v, dt);
        const ground = heightAt(b.at.x, b.at.z) + b.size * 0.3;
        if (b.at.y < ground && Math.hypot(b.at.x, b.at.z) < R) {
          b.at.y = ground;
          b.v.set(b.v.x * 0.5, Math.abs(b.v.y) * 0.3, b.v.z * 0.5);
        }
        b.turn.x += b.v.z * dt * 3;
        b.turn.z -= b.v.x * dt * 3;
      }
      chip.o.position.copy(b.at);
      chip.o.rotation.copy(b.turn);
      chip.o.scale.setScalar(Math.max(0.0001, b.size * Math.min(1, Math.max(0, b.life) * 4)));
      chip.o.updateMatrix();
      shards.current!.setMatrixAt(i, chip.o.matrix);
    });
    shards.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <group ref={group}>
        {layout.map((p) => (
          <group key={p.id} position={[p.x, p.y, p.z]}>
            {skin.parts[p.kind].map(({ g, m }, i) => <mesh key={i} geometry={g} material={m} castShadow />)}
            <mesh geometry={ink[p.kind]} material={skin.line} />
          </group>
        ))}
      </group>
      <instancedMesh ref={shards} args={[chip.g, skin.chip, CHUNKS]} frustumCulled={false} castShadow />
    </>
  );
}

export function FieldEdge({ game }: { game: GameController }) {
  const wall = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const s = game.state;
    const cut = s.radius < ARENA_RADIUS - 0.01;
    field.edge.value = s.radius;
    field.on.value = cut ? 1 : 0;
    const caster = s.effects.find((e) => has(e.technique, "reshape"))?.owner;
    if (caster !== undefined) field.glow.value.set(caster === 0 ? "#7dffe6" : "#ffb27d");
    if (!wall.current) return;
    wall.current.visible = cut;
    wall.current.scale.set(s.radius, 1, s.radius);
    (wall.current.material as THREE.MeshBasicMaterial).color.copy(field.glow.value);
  });
  return (
    <mesh ref={wall} position-y={2} visible={false}>
      <cylinderGeometry args={[1, 1, 4, 72, 1, true]} />
      <meshBasicMaterial transparent opacity={0.2} side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
}
