"use client";

import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import { attackOf, BLAST_SIZE, castOf, effectOf, isUntouchable, TPS, type Move, type Side } from "@/game/sim";
import { castDelay, isAimed, type Technique } from "@/game/techniques";
import type { GameController } from "./controller";
import { heightAt } from "@/game/terrain";
import Lookout from "./Lookout";
import Observatory from "./Observatory";
import { FighterActor, type Pose } from "./actor";
import { Dust } from "./dust";
import { FIGHTERS } from "./fighters";
import { LookPlayer } from "./fx";
import { Ink } from "./ink";

export const COLORS = ["#35c9b4", "#ff8142"] as const;
const SPARKS = 10;
const SPIN = new THREE.Quaternion();
const AXIS = new THREE.Vector3(0, 0, 1);

/** A flat pie slice on the ground, centred on +z, showing what an attack will reach. */
function sector(range: number, half: number) {
  const g = new THREE.CircleGeometry(range, 28, Math.PI / 2 - half, half * 2);
  g.rotateX(-Math.PI / 2);
  g.rotateY(Math.PI);
  return g;
}

for (const f of Object.values(FIGHTERS)) useGLTF.preload(f.url, false, false);

function useActor(game: GameController, side: Side, ghost: boolean) {
  const def = FIGHTERS[game.who[side]];
  const wet = game.map === "lookout";
  const technique = game.state.fighters[side].technique?.id ?? null;
  const puddles = useTexture("/maps/lookout/puddles.jpg");
  const { scene, animations } = useGLTF(def.url, false, false);
  return useMemo(() => new FighterActor(def, { scene, animations }, { ember: side === 1, ghost, puddles: wet ? puddles : null, technique }), [def, scene, animations, side, ghost, wet, puddles, technique]);
}

/** Lights up the ground an attack will reach. */
function showReach(mesh: THREE.Mesh | null, at: { x: number; y: number; z: number; facing: number; move: Move | null; t: number; combo: number }) {
  if (!mesh) return;
  const atk = attackOf(at.move, at.combo);
  const flat = !!atk && at.move !== "air" && at.move !== "chase";
  mesh.visible = flat;
  if (!atk || !flat) return;
  const live = at.t >= atk.windup && at.t < atk.windup + atk.active;
  const grow = Math.min(1, 0.35 + (0.65 * at.t) / atk.windup);
  mesh.position.set(at.x, at.y + 0.06, at.z);
  mesh.rotation.y = at.facing;
  mesh.scale.set(atk.range * grow, 1, atk.range * grow);
  (mesh.material as THREE.MeshBasicMaterial).opacity = live ? 0.8 : at.t < atk.windup ? 0.2 : 0.06;
}

function Reach({ color, meshRef }: { color: string; meshRef: React.RefObject<THREE.Mesh | null> }) {
  const slice = useMemo(() => sector(1, 0.95), []);
  return (
    <mesh ref={meshRef} geometry={slice} visible={false}>
      <meshBasicMaterial color={color} transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function FighterMesh({ game, side }: { game: GameController; side: Side }) {
  const actor = useActor(game, side, false);
  const ink = useMemo(() => (FIGHTERS[game.who[side]].paints ? new Ink(side === 0 ? "#17111d" : "#2b1420") : null), [game, side]);
  const dust = useMemo(() => (FIGHTERS[game.who[side]].heavy ? new Dust() : null), [game, side]);
  useEffect(() => () => dust?.dispose(), [dust]);
  const fall = useRef(0);
  const ring = useRef<THREE.Mesh>(null);
  const reach = useRef<THREE.Mesh>(null);
  const guard = useRef<THREE.Mesh>(null);
  useEffect(() => game.onEvent((e) => {
    if (e.kind !== "hit" && e.kind !== "parry" && e.kind !== "slam" && e.kind !== "cast") return;
    const f = game.state.fighters[side];
    const foe = game.state.fighters[side === 0 ? 1 : 0];
    const from = Math.atan2(foe.x - f.x, foe.z - f.z);
    if (e.kind === "cast") {
      if (e.side === side) actor.cast();
    } else if (e.kind === "slam") {
      if (e.side === side) actor.slammed();
    } else if (e.kind === "parry") {
      if (e.side === side) actor.follow("ParryWin");
      else if (f.stun > 0) actor.recoil(from);
    } else if (e.side !== side) {
      if (e.move === "chase" && Math.hypot(foe.x - f.x, foe.z - f.z) < 2.5) actor.follow("ChaseHit");
    } else if (f.stun === 0) actor.impact(0.5);
    else {
      // The push shows where the blow came from, even when a ghost threw it.
      const pushed = Math.hypot(f.vx, f.vz) > 0.5 ? Math.atan2(-f.vx, -f.vz) : from;
      actor.struck(e.move, e.combo, pushed, f.facing, e.y > heightAt(e.x, e.z) + 0.3);
    }
  }), [game, side, actor]);
  useFrame(({ camera }, real) => {
    const dt = real * game.pace;
    const close = game.closeUp;
    const s = game.state;
    const f = s.fighters[side];
    const from = game.prev[side];
    const x = THREE.MathUtils.lerp(from.x, f.x, game.alpha);
    const z = THREE.MathUtils.lerp(from.z, f.z, game.alpha);
    const fighting = s.phase === "fight";
    const held = game.scene?.kind === "cast";
    // The fight stops the moment a round is won, so anyone still in the air falls here.
    fall.current = fighting || game.view.paused ? 0 : fall.current + Math.min(dt, 0.1);
    const y = Math.max(Math.min(f.y, heightAt(x, z)), THREE.MathUtils.lerp(from.y, f.y, game.alpha) - 13 * fall.current ** 2);
    const out = !fighting && f.hp <= 0;
    const still = game.view.paused || (fighting && s.freeze > 0);
    actor.root.position.set(x, y, z);
    const pose: Pose = {
      move: fighting ? f.move : null, t: f.t, combo: f.combo, facing: f.facing,
      vx: fighting && !held ? f.vx : 0, vy: f.vy, vz: fighting && !held ? f.vz : 0, hp: f.hp,
      stunned: (fighting && f.stun > 0) || out, down: f.hp <= 0 && y < heightAt(x, z) + 0.1,
      tossed: !(fighting || out) || y < heightAt(x, z) + 0.15 ? null : f.juggled ? "up" : f.launched ? "away" : null,
      rewinding: s.ghosts.some((g) => g.owner === side),
      gap: fighting ? Math.hypot(s.fighters[side === 0 ? 1 : 0].x - f.x, s.fighters[side === 0 ? 1 : 0].z - f.z) : Infinity,
    };
    // A face in close-up has the picture to itself.
    actor.show(!close || close.side === side);
    actor.talk(close?.side === side && close.talking ? close.voice : null);
    if (ring.current) ring.current.visible = !close;
    actor.update(pose, still ? 0 : Math.min(dt, 0.1), game.view.paused ? 0 : Math.min(dt, 0.1));
    actor.face3(game.faces[side]);
    if (dust && !still) for (const [at, size] of actor.stamps(pose)) dust.puff(at, size, f.vx, f.vz);
    dust?.update(still ? 0 : Math.min(dt, 0.1), camera);
    const stroke = ink && actor.stroke(pose);
    ink?.update(stroke?.edges ?? null, !!stroke?.air, still ? 0 : Math.min(dt, 0.1));
    showReach(reach.current, { x, y, z, facing: f.facing, move: fighting ? f.move : null, t: f.t, combo: f.combo });
    if (guard.current) {
      const open = fighting && f.move === "parry" && f.t < 12;
      guard.current.visible = open;
      guard.current.position.set(x + Math.sin(f.facing) * 0.5, y + 1.15, z + Math.cos(f.facing) * 0.5);
      guard.current.quaternion.copy(camera.quaternion);
      guard.current.scale.setScalar(1 - f.t * 0.02);
    }
    if (ring.current) {
      ring.current.position.set(x, heightAt(x, z) + 0.05, z);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = isUntouchable(f) ? 0.25 : 0.95;
    }
  });
  return (
    <>
      <primitive object={actor.root} />
      {ink && <primitive object={ink.mesh} />}
      {dust && <primitive object={dust.mesh} />}
      <Reach color={COLORS[side]} meshRef={reach} />
      <mesh ref={guard} visible={false}>
        <ringGeometry args={[0.72, 0.84, 6]} />
        <meshBasicMaterial color="#eafcff" transparent opacity={0.9} depthTest={false} />
      </mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        {/* Shape as well as colour tells the fighters apart: circle for you, square for the bot. */}
        <ringGeometry args={side === 0 ? [0.55, 0.68, 32] : [0.62, 0.8, 4]} />
        <meshBasicMaterial color={COLORS[side]} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

const TRAIL = 40;
const TRAIL_STEP = 6;

/** A fighter's past self, with the path it is about to repeat marked on the ground. */
function GhostMesh({ game, side }: { game: GameController; side: Side }) {
  const actor = useActor(game, side, true);
  const reach = useRef<THREE.Mesh>(null);
  const trail = useRef<THREE.InstancedMesh>(null);
  const seen = useRef<object | null>(null);
  const dot = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    const g = game.state.ghosts.find((x) => x.owner === side);
    const at = g?.frames[g.i];
    actor.show(!!at);
    if (trail.current) trail.current.visible = !!at;
    if (!g || !at) {
      if (reach.current) reach.current.visible = false;
      return;
    }
    if (seen.current !== g) {
      seen.current = g;
      actor.face(at.facing);
    }
    const next = g.frames[g.i + 1] ?? at;
    const still = game.view.paused || game.state.freeze > 0;
    actor.root.position.set(at.x, at.y, at.z);
    actor.update({
      move: at.move, t: at.t, combo: at.combo, facing: at.facing,
      vx: (next.x - at.x) * TPS, vy: (next.y - at.y) * TPS, vz: (next.z - at.z) * TPS, hp: 100, stunned: false, tossed: null, down: false, rewinding: true, gap: 0,
    }, still ? 0 : Math.min(dt, 0.1));
    showReach(reach.current, at);
    if (trail.current) {
      for (let i = 0; i < TRAIL; i++) {
        const n = i * TRAIL_STEP;
        const f = g.frames[n];
        const size = f && n > g.i ? (attackOf(f.move, f.combo) ? 0.2 : 0.09) : 0;
        dot.position.set(f?.x ?? 0, (f?.y ?? 0) + 0.05, f?.z ?? 0);
        dot.scale.setScalar(size || 0.0001);
        dot.updateMatrix();
        trail.current.setMatrixAt(i, dot.matrix);
      }
      trail.current.instanceMatrix.needsUpdate = true;
    }
  });
  const flat = useMemo(() => new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), []);
  return (
    <>
      <primitive object={actor.root} />
      <Reach color="#ffffff" meshRef={reach} />
      <instancedMesh ref={trail} args={[flat, undefined, TRAIL]} frustumCulled={false} visible={false}>
        <meshBasicMaterial color={side === 0 ? "#b9fff2" : "#ffd9a8"} />
      </instancedMesh>
    </>
  );
}

/** A burst of thin spikes with an open middle, so the fighters stay visible behind it. */
function burst() {
  const n = 13;
  const at: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.13;
    const inner = 0.34 + (i % 2) * 0.1;
    const outer = [1, 0.66, 0.84, 0.58][i % 4];
    const w = 0.026 + (i % 3) * 0.008;
    const spot = (r: number, turn: number) => [Math.cos(a + turn) * r, Math.sin(a + turn) * r, 0];
    at.push(...spot(inner, 0), ...spot(inner + 0.1, -w * 2), ...spot(outer, 0), ...spot(inner, 0), ...spot(outer, 0), ...spot(inner + 0.1, w * 2));
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
}

/** Bursts where something was hit. */
function Sparks({ game, shakeRef }: { game: GameController; shakeRef: React.RefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const slots = useRef(Array.from({ length: SPARKS }, () => ({ age: 1, size: 1, flat: false })));
  const next = useRef(0);
  const star = useMemo(() => burst(), []);
  useEffect(() => game.onEvent((e) => {
    if (e.kind !== "hit" && e.kind !== "ghostHit" && e.kind !== "evade" && e.kind !== "penalty" && e.kind !== "slam" && e.kind !== "propBreak" && e.kind !== "parry") return;
    const i = next.current++ % SPARKS;
    const mesh = group.current?.children[i] as THREE.Mesh | undefined;
    if (!mesh) return;
    const big = (e.kind === "hit" && e.heavy) || e.kind === "slam" || e.kind === "propBreak" || e.kind === "parry";
    // A slam spreads along the ground; everything else bursts where it landed.
    const flat = e.kind === "slam";
    slots.current[i] = { age: 0, size: flat ? 3.4 : big ? 1.9 : 1.05, flat };
    const floor = "y" in e ? e.y : heightAt(e.x, e.z);
    mesh.position.set(e.x, floor + (flat ? 0.08 : 1.1), e.z);
    if (e.kind === "hit") {
      // On the spot that was struck: the face for punches, the stomach for heavy blows.
      const by = game.state.fighters[e.side === 0 ? 1 : 0];
      const d = Math.hypot(by.x - e.x, by.z - e.z) || 1;
      mesh.position.x += ((by.x - e.x) / d) * Math.min(0.35, d / 2);
      mesh.position.z += ((by.z - e.z) / d) * Math.min(0.35, d / 2);
      mesh.position.y = floor + (e.move === "light" ? 1.5 : e.move === "launch" ? 1.3 : 1.05);
    }
    if (flat) mesh.rotation.set(-Math.PI / 2, 0, 0);
    const color = e.kind === "penalty" ? "#ff3d68" : e.kind === "parry" ? "#8ff0ff" : e.kind === "evade" ? "#a9b4dd" : "#fff6cf";
    (mesh.material as THREE.MeshBasicMaterial).color.set(color);
    if (e.kind === "hit" || big) shakeRef.current = Math.max(shakeRef.current, big ? 0.35 : 0.12);
  }), [game, shakeRef]);
  useFrame(({ camera }, dt) => {
    group.current?.children.forEach((c, i) => {
      const s = slots.current[i];
      s.age += dt * 4;
      c.visible = s.age < 1;
      c.scale.setScalar(s.size * (0.3 + s.age));
      if (!s.flat) c.quaternion.copy(camera.quaternion).multiply(SPIN.setFromAxisAngle(AXIS, i * 1.9));
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - s.age;
    });
  });
  return (
    <group ref={group}>
      {Array.from({ length: SPARKS }, (_, i) => (
        <mesh key={i} visible={false} geometry={star}>
          <meshBasicMaterial transparent depthTest={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

const STREAKS = 14;
const STREAK_SEEDS = Array.from({ length: STREAKS }, (_, i) => {
  const a = i * 2.4;
  const r = 0.25 + ((i * 7) % STREAKS) * 0.055;
  return { x: Math.cos(a) * r, y: Math.sin(a) * r * 1.2, long: 1.4 + ((i * 5) % 7) * 0.32 };
});

/** Speed lines behind a chase. */
function Streaks({ game, side }: { game: GameController; side: Side }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const group = useRef<THREE.Group>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const f = game.state.fighters[side];
    const from = game.prev[side];
    if (!group.current || !mesh.current) return;
    const on = game.state.phase === "fight" && f.move === "chase" && f.t > 3 && !f.hitThisSwing;
    group.current.visible = on;
    if (!on) return;
    const at = [0, 1, 2].map((i) => THREE.MathUtils.lerp([from.x, from.y, from.z][i], [f.x, f.y, f.z][i], game.alpha));
    group.current.position.set(at[0], at[1] + 1, at[2]);
    group.current.lookAt(at[0] + f.vx, at[1] + 1 + f.vy, at[2] + f.vz);
    STREAK_SEEDS.forEach((s, i) => {
      const jump = ((f.t * 3 + i * 5) % 11) * 0.09;
      o.position.set(s.x, s.y, -0.5 - s.long / 2 - jump);
      o.scale.set(0.022, 0.022, s.long);
      o.updateMatrix();
      mesh.current!.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={mesh} args={[undefined, undefined, STREAKS]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial color={side === 0 ? "#dffff9" : "#fff0dc"} />
      </instancedMesh>
    </group>
  );
}

function Rig({ game, shakeRef }: { game: GameController; shakeRef: React.RefObject<number> }) {
  const look = useRef(new THREE.Vector3());
  const zoom = useRef(15);
  const roll = useRef(0);
  const punch = useRef(0);
  const floor = useRef(0);
  const orbit = useRef(0);
  const wasClose = useRef(false);
  const goal = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => game.onEvent((e) => {
    if ((e.kind === "hit" && e.heavy) || e.kind === "slam" || e.kind === "parry") punch.current = 1;
  }), [game]);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  /** Free camera: sits behind the player, aimed by the mouse, and leans toward the opponent when they are close. */
  const follow = (camera: THREE.PerspectiveCamera, d: number) => {
    const [me, foe] = game.state.fighters;
    const [from] = game.prev;
    const x = THREE.MathUtils.lerp(from.x, me.x, game.alpha);
    const y = THREE.MathUtils.lerp(from.y, me.y, game.alpha);
    const z = THREE.MathUtils.lerp(from.z, me.z, game.alpha);
    const gap = Math.hypot(foe.x - x, foe.y - y, foe.z - z);
    const share = 0.36 * THREE.MathUtils.clamp((8 - gap) / 4, 0, 1);
    goal.set(x + (foe.x - x) * share, y + 1.35 + (foe.y - y) * share * 1.2, z + (foe.z - z) * share);
    look.current.lerp(goal, 1 - Math.exp(-13 * d));
    const flying = foe.juggled || me.move === "air";
    zoom.current += (4.7 + Math.min(gap, 7) * 0.28 + (flying ? 1 : 0) - zoom.current) * (1 - Math.exp(-5 * d));
    const far = zoom.current;
    const cos = Math.cos(game.pitch);
    // Swings round to the side while someone is in the air, so both fighters can be seen.
    // A smaller angle at punching range does the same on the ground.
    const angle = flying && !calm ? 0.75 : gap < 3.2 ? 0.42 : 0;
    orbit.current += (angle - orbit.current) * (1 - Math.exp(-(flying ? 6 : 3.5) * d));
    game.lean(orbit.current);
    const yaw = game.yaw + orbit.current;
    // Over the shoulder, so the player never covers the opponent.
    const l = goal.copy(look.current);
    const shoulder = 0.85 * (1 - orbit.current);
    l.x += Math.cos(yaw) * shoulder;
    l.z -= Math.sin(yaw) * shoulder;
    camera.position.set(l.x + Math.sin(yaw) * cos * far, l.y + Math.sin(game.pitch) * far, l.z + Math.cos(yaw) * cos * far);
    // Never under the ground, and it glides over the terrace instead of jumping.
    const under = heightAt(camera.position.x, camera.position.z);
    floor.current += (under - floor.current) * (1 - Math.exp(-10 * d));
    camera.position.y = Math.max(camera.position.y, floor.current + 0.4, under + 0.15);
    camera.lookAt(l);
    const fov = 50 + (!calm && me.move === "chase" ? 16 : 0);
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-(fov > 50 ? 16 : 6) * d));
    camera.updateProjectionMatrix();
    if (!calm) {
      punch.current *= Math.exp(-7 * d);
      camera.translateZ(-punch.current * 0.7);
      camera.position.x += (Math.random() - 0.5) * shakeRef.current;
      camera.position.y += (Math.random() - 0.5) * shakeRef.current;
    }
    shakeRef.current *= Math.exp(-12 * d);
  };

  /** Cuts to a face: a little below eye level, off to one side, creeping closer. */
  const portrait = (camera: THREE.PerspectiveCamera, close: NonNullable<GameController["closeUp"]>) => {
    const f = game.state.fighters[close.side];
    const [x, y, z] = game.faces[close.side];
    // From whichever side has nothing standing in the way.
    const angle = [0.5, -0.5, 0.9, -0.9].map((a) => f.facing + a).find((a) => game.state.props.every((p) => p.hp <= 0 || Math.hypot(x + Math.sin(a) * 1.3 - p.x, z + Math.cos(a) * 1.3 - p.z) > p.r + 0.5)) ?? f.facing;
    const far = 1.75 - (calm ? 0 : Math.min(0.35, close.t * 0.11));
    camera.position.set(x + Math.sin(angle) * far, Math.max(y - 0.14, heightAt(x, z) + 0.3), z + Math.cos(angle) * far);
    camera.lookAt(x, y - 0.03, z);
    if (!calm) camera.rotateZ(close.side === 0 ? 0.07 : -0.07);
    camera.fov = 30;
    camera.updateProjectionMatrix();
    wasClose.current = true;
  };

  /** The creator's view: both fighters from the side, turned by dragging. */
  const stage = (camera: THREE.PerspectiveCamera) => {
    const [a, b] = game.state.fighters;
    const far = 7.6 + Math.abs(a.x - b.x) * 0.35;
    const yaw = game.yaw;
    const x = (a.x + b.x) / 2;
    camera.position.set(x + Math.sin(yaw) * Math.cos(game.pitch) * far, 1.3 + Math.sin(game.pitch) * far, 2 + Math.cos(yaw) * Math.cos(game.pitch) * far);
    camera.lookAt(x, 1.3, 2);
    camera.fov = 42;
    camera.updateProjectionMatrix();
  };

  useFrame(({ camera }, dt) => {
    const d = Math.min(dt, 0.1);
    game.turnCamera(d);
    game.advance(d);
    const close = game.closeUp;
    if (camera instanceof THREE.PerspectiveCamera) {
      if (close) return portrait(camera, close);
      if (game.rehearsing) return stage(camera);
      if (wasClose.current) {
        wasClose.current = false;
        camera.fov = game.freeCamera ? 50 : 40;
        camera.updateProjectionMatrix();
      }
    }
    const [a, b] = game.state.fighters;
    if (game.freeCamera && camera instanceof THREE.PerspectiveCamera) {
      follow(camera, d);
      return;
    }
    const gap = Math.hypot(a.x - b.x, a.z - b.z);
    const ease = 1 - Math.exp(-5 * d);
    look.current.lerp(new THREE.Vector3((a.x + b.x) / 2, 1.62 + (a.y + b.y) / 2, (a.z + b.z) / 2), ease);
    zoom.current += (7.4 + gap * 0.62 - zoom.current) * ease;
    const far = zoom.current;
    const l = look.current;
    // Directly behind the focus point, so the view never twists.
    camera.position.set(l.x, l.y + 0.1 + far * (game.map === "lookout" ? 0.085 : 0.3), l.z + far);
    camera.lookAt(l);
    if (!calm) {
      // Leans into sideways movement and jumps closer on big hits.
      punch.current *= Math.exp(-7 * d);
      roll.current += ((a.vx + b.vx) * -0.0035 - roll.current) * (1 - Math.exp(-4 * d));
      camera.rotateZ(roll.current);
      camera.translateZ(-punch.current * 1.1);
    }
    if (!calm && shakeRef.current > 0.005) {
      camera.position.x += (Math.random() - 0.5) * shakeRef.current;
      camera.position.y += (Math.random() - 0.5) * shakeRef.current;
    }
    shakeRef.current *= Math.exp(-12 * d);
  });
  return null;
}

/** Marks the ground an aimed technique is about to hit, filling up until it does. */
function Warning({ game, side }: { game: GameController; side: Side }) {
  const group = useRef<THREE.Group>(null);
  const [area, fill] = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)];
  const round = useMemo(() => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), []);
  const strip = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), []);
  useFrame(() => {
    const c = castOf(game.state, side);
    const on = !!c && isAimed(c.technique) && c.technique.reach !== "all" && !game.closeUp;
    if (!group.current || !area.current || !fill.current) return;
    group.current.visible = on;
    if (!on) return;
    const reach = c.technique.reach ?? "burst";
    const at = reach === "burst" ? game.state.fighters[side] : c;
    group.current.position.set(at.x, heightAt(at.x, at.z) + 0.045, at.z);
    group.current.rotation.y = c.facing;
    const u = Math.min(1, c.t / c.delay);
    for (const [m, k] of [[area.current, 1], [fill.current, u]] as const) {
      m.geometry = reach === "line" ? strip : round;
      if (reach === "line") m.scale.set(BLAST_SIZE.wide * 2, 1, BLAST_SIZE.line * k);
      else m.scale.setScalar(BLAST_SIZE[reach as "burst" | "spot"] * k);
    }
  });
  return (
    <group ref={group} visible={false}>
      <mesh ref={area} renderOrder={1}><meshBasicMaterial color={COLORS[side]} transparent opacity={0.22} depthWrite={false} /></mesh>
      <mesh ref={fill} position-y={0.01} renderOrder={1}><meshBasicMaterial color={COLORS[side]} transparent opacity={0.4} depthWrite={false} /></mesh>
    </group>
  );
}

/** Where the opening layers should fly to. */
function aim(game: GameController, side: Side, t: Technique) {
  const s = game.state;
  const [me, foe] = [s.fighters[side], s.fighters[side === 0 ? 1 : 0]];
  if (!isAimed(t) || t.reach === "all" || t.reach === "spot") return foe;
  if (t.reach !== "line") return me;
  const a = castOf(s, side)?.facing ?? me.facing;
  const far = Math.min(BLAST_SIZE.line, Math.hypot(foe.x - me.x, foe.z - me.z) + 0.6);
  return { x: me.x + Math.sin(a) * far, y: me.y, z: me.z + Math.cos(a) * far };
}

/** One player's technique, drawn the way they designed it. */
function TechLook({ game, side }: { game: GameController; side: Side }) {
  const made = useSyncExternalStore(game.subscribe, () => game.made[side]);
  const look = made?.look;
  const player = useMemo(() => (look ? new LookPlayer(look) : null), [look]);
  useEffect(() => () => player?.dispose(), [player]);
  useEffect(() => {
    if (!player) return;
    return game.onEvent((e) => {
      const t = game.state.fighters[side].technique;
      if (e.kind === "fight" || e.kind === "roundEnd") player.stop();
      if (!("side" in e) || e.side !== side || !t) return;
      if (e.kind === "cast") {
        const to = aim(game, side, t);
        player.begin(to);
        // With nothing to wait for, it lands the moment it is used.
        if (castDelay(t) === 0) player.land(game.state.fighters[side]);
      }
      if (e.kind === "blast") player.land(t.reach === "line" ? aim(game, side, t) : t.reach === "all" ? game.state.fighters[side === 0 ? 1 : 0] : e);
      if (e.kind === "cancelled") player.stop();
    });
  }, [game, side, player]);
  useFrame(({ camera }, dt) => {
    if (!player) return;
    const s = game.state;
    const still = game.view.paused || game.scene?.kind === "cast";
    player.show(!game.closeUp || game.scene?.kind === "cast");
    const running = s.phase === "fight" && (!!effectOf(s, side) || s.ghosts.some((g) => g.owner === side));
    player.update(still ? (game.scene ? Math.min(dt, 0.1) * 0.25 : 0) : Math.min(dt, 0.1) * game.pace, !!castOf(s, side), running, s.fighters[side], s.fighters[side === 0 ? 1 : 0], camera);
  });
  return (
    <>
      {player && <primitive object={player.group} />}
      <Warning game={game} side={side} />
    </>
  );
}

export default function Scene({ game }: { game: GameController }) {
  const shakeRef = useRef(0);
  return (
    <>
      <color attach="background" args={[game.map === "lookout" ? "#7cc4ee" : "#1a1030"]} />
      <Rig game={game} shakeRef={shakeRef} />
      {game.map === "lookout" ? <Lookout game={game} /> : <Observatory game={game} />}
      <FighterMesh game={game} side={0} />
      <FighterMesh game={game} side={1} />
      <GhostMesh game={game} side={0} />
      <GhostMesh game={game} side={1} />
      <TechLook game={game} side={0} />
      <TechLook game={game} side={1} />
      <Streaks game={game} side={0} />
      <Streaks game={game} side={1} />
      <Sparks game={game} shakeRef={shakeRef} />
    </>
  );
}
