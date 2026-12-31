"use client";

import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import { attackOf, BLAST, BLAST_SIZE, castOf, effectOf, flown, headOf, type Cast, gradeOf, isUntouchable, signOf, TPS, type Move, type Side } from "@/game/sim";
import { flightTicks, has, isAimed, stages, type Technique } from "@/game/techniques";
import type { GameController } from "./controller";
import { coverBetween, heightAt } from "@/game/terrain";
import { along, CEILING, CITY } from "@/game/city";
import Backstreet, { WET } from "./Backstreet";
import { Cinder, type Beat } from "./cinder";
import Domain from "./Domain";
import { BlackImpact, BLOOD, COLD, Cuts, Fists, jolt, now } from "./energy";
import { direct, OPEN_BEATS, openSide, posing, type Stage } from "./film";
import { air, weather } from "./light";
import City from "./City";
import { STREET } from "./Street";
import CurseMesh, { Prowlers } from "./CurseMesh";
import Ward from "./Ward";
import Lookout from "./Lookout";
import Observatory from "./Observatory";
import Post, { lens } from "./Post";
import { Trail } from "./trail";
import { FighterActor, type Pose } from "./actor";
import { Dust } from "./dust";
import { dressed, FIGHTERS } from "./fighters";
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
useGLTF.preload(STREET, false, false);
const energyOf = (game: GameController, side: Side) => (game.made[side]?.cuts ? BLOOD : COLD);

function useActor(game: GameController, side: Side, ghost: boolean) {
  const def = useMemo(() => dressed(game.who[side], game.outfits[side]), [game, side]);
  const energy = ghost ? undefined : energyOf(game, side);
  const wet = game.map === "lookout" || game.map === "backstreet";
  const technique = game.state.fighters[side].technique?.id ?? null;
  const puddles = useTexture(game.map !== "lookout" && game.map !== "observatory" ? WET : "/maps/lookout/puddles.jpg");
  const { scene, animations } = useGLTF(def.url, false, false);
  return useMemo(() => new FighterActor(def, { scene, animations }, { ember: side === 1, ghost, puddles: wet ? puddles : null, technique, energy }), [def, scene, animations, side, ghost, wet, puddles, technique, energy]);
}

/** Lights up the ground an attack will reach. */
function showReach(mesh: THREE.Mesh | null, at: { x: number; y: number; z: number; facing: number; move: Move | null; t: number; combo: number }) {
  if (!mesh || at.move === "maul") return;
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
  const fists = useMemo(() => new Fists(actor.energy), [actor]);
  useEffect(() => () => fists.dispose(), [fists]);
  const palms = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], []);
  /** energy shown on the body: rises fast, sinks slowly */
  const heat = useRef(0);
  /** seconds into a hand sign */
  const sign = useRef(0);
  const fall = useRef(0);
  /** ticks into the falling stroke of a filmed technique, or -1 */
  const swing = useRef(-1);
  /** Thrown by one: how long the arc takes and how far along it is, in ticks. For the eye only. */
  const flung = useRef({ caught: false, length: 0, t: 0, lift: 0 });
  const ring = useRef<THREE.Mesh>(null);
  const reach = useRef<THREE.Mesh>(null);
  const guard = useRef<THREE.Mesh>(null);
  useEffect(() => game.onEvent((e) => {
    if (e.kind === "blast") flung.current.caught = e.side !== side && e.hit && !!game.made[e.side]?.film;
    if (e.kind === "cancelled" && e.side === side) swing.current = -1;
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
      const thrown = flung.current.caught;
      // Only the hit that threw them: the next one is an ordinary blow again.
      Object.assign(flung.current, { caught: false, length: thrown ? f.stun : 0, t: 0 });
      if (thrown) {
        actor.struck("air", BLAST, pushed, f.facing, true);
      } else actor.struck(e.move, e.combo, pushed, f.facing, e.y > heightAt(e.x, e.z) + 0.3);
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
    const held = game.holding;
    const still = game.view.paused || s.freeze > 0;
    // Anyone halfway up a ledge when the round is won drops off it here.
    fall.current = fighting || !f.path || game.view.paused ? 0 : fall.current + Math.min(dt, 0.1);
    const throwing = flung.current;
    if (!still) throwing.t += Math.min(dt, 0.1) * TPS;
    if (s.phase === "countdown") Object.assign(throwing, { length: 0, lift: 0 });
    // The arc is over before they can move again; the body still lands if the round ends first.
    if (throwing.t >= throwing.length || (fighting && f.stun === 0)) throwing.length = 0;
    const air01 = throwing.length ? throwing.t / throwing.length : 1;
    if (throwing.length) throwing.lift = 4 * 1.25 * air01 * (1 - air01);
    else if (!still) throwing.lift = Math.max(0, throwing.lift - 9 * Math.min(dt, 0.1));
    const ground = heightAt(x, z);
    const y = throwing.lift + Math.max(Math.min(f.y, ground), THREE.MathUtils.lerp(from.y, f.y, game.alpha) - 13 * fall.current ** 2);
    const out = !fighting && f.hp <= 0;
    const low = y < ground + 0.1 && f.vy <= 0 && !throwing.length;
    actor.root.position.set(x, y, z);
    const pose: Pose = {
      move: fighting ? f.move : null, t: f.t, combo: f.combo, facing: f.facing,
      vx: (fighting || out) && !held ? f.vx : 0, vy: f.vy, vz: (fighting || out) && !held ? f.vz : 0, hp: f.hp,
      stunned: (fighting && f.stun > 0) || out, down: f.hp <= 0 && low,
      // A beaten fighter goes straight from flying to lying: no landing on their feet in between.
      tossed: throwing.lift > 0.12 ? "away" : out ? (low ? null : f.juggled ? "up" : "away") : !fighting || y < ground + 0.15 ? null : f.juggled ? "up" : f.launched ? "away" : null,
      rewinding: s.ghosts.some((g) => g.owner === side),
      gap: fighting ? Math.hypot(s.fighters[side === 0 ? 1 : 0].x - f.x, s.fighters[side === 0 ? 1 : 0].z - f.z) : Infinity,
    };
    // A face in close-up has the picture to itself.
    const film = game.film;
    const opening = film?.part === "open" ? film : null;
    const act = posing(film, side);
    if (act.front) pose.facing = 0;
    actor.show((!close || close.side === side) && act.shown);
    actor.talk(close?.side === side && close.talking ? close.voice : null);
    if (ring.current) ring.current.visible = !close && !film;
    // The body of a filmed technique: the wind-up on the film's own clock, then the stroke on the fight's.
    const cast = game.made[side]?.film ? castOf(s, side) : undefined;
    if (cast && !held) swing.current = ((cast.t + game.alpha) * 26) / cast.delay;
    else if (swing.current >= 0 && !still) swing.current += Math.min(dt, 0.1) * TPS;
    if (swing.current > 84 || f.move || f.stun > 0 || !fighting) swing.current = -1;
    if (film?.part === "wind" && film.side === side) actor.perform("Script", film.t * TPS);
    else if (swing.current >= 0) actor.perform("Stroke", swing.current);
    else if (act.sign || signOf(s, side)) {
      sign.current = act.sign ? Math.max(sign.current, 0.4) + (still ? 0 : dt) : (signOf(s, side)!.t + game.alpha) / TPS;
      if (!actor.perform("Sign", sign.current * TPS)) actor.perform("Parry", 8);
    } else {
      sign.current = 0;
      actor.perform(null);
    }
    air.uBody.value[side].set(x, y, z);
    actor.update(pose, still ? 0 : Math.min(dt, 0.1), game.view.paused ? 0 : Math.min(dt, 0.1));
    actor.face3(game.faces[side]);
    // Cursed energy: a trace of it at rest, more with control, and everything while it is being used.
    const grade = gradeOf(f);
    const used = f.focus > 0 || !!castOf(s, side) || !!signOf(s, side) || act.sign || !!effectOf(s, side);
    const swinging = !!attackOf(f.move, f.combo);
    const want = !fighting && !act.sign ? 0.12 : used ? 1 : [0.06, 0.26, 0.44, 0.7][grade] + (swinging ? 0.2 : 0);
    heat.current += (Math.min(1, want) - heat.current) * (1 - Math.exp(-(want > heat.current ? 9 : 2.5) * Math.min(real, 0.1)));
    actor.charge(heat.current, grade === 3 || used ? 1 : grade * 0.25);
    actor.hands3(palms);
    fists.update(palms, opening && opening.t < OPEN_BEATS.swallow ? 0.12 : actor.root.visible ? heat.current * (swinging || used ? 1 : 0.75) : 0, camera);
    actor.flood(!!s.domain && (!opening || opening.t > OPEN_BEATS.swallow));
    if (dust && !still) for (const [at, size] of actor.stamps(pose)) dust.puff(at, size, f.vx, f.vz);
    dust?.update(still ? 0 : Math.min(dt, 0.1), camera);
    const stroke = ink && actor.stroke(pose);
    ink?.update(stroke?.edges ?? null, !!stroke?.air, still ? 0 : Math.min(dt, 0.1));
    game.dip(side, game.made[side]?.film ? actor.brush() : null);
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
      <primitive object={fists.group} />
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
    if (game.film) return;
    if (e.kind !== "hit" && e.kind !== "ghostHit" && e.kind !== "evade" && e.kind !== "penalty" && e.kind !== "slam" && e.kind !== "propBreak" && e.kind !== "parry" && e.kind !== "clang") return;
    const i = next.current++ % SPARKS;
    const mesh = group.current?.children[i] as THREE.Mesh | undefined;
    if (!mesh) return;
    const big = (e.kind === "hit" && e.heavy) || e.kind === "slam" || e.kind === "propBreak" || e.kind === "parry" || (e.kind === "clang" && e.heavy);
    // A slam spreads along the ground; everything else bursts where it landed.
    const flat = e.kind === "slam";
    slots.current[i] = { age: 0, size: flat ? 3.4 : big ? 1.9 : 1.05, flat };
    const floor = "y" in e ? e.y : heightAt(e.x, e.z);
    mesh.position.set(e.x, floor + (flat ? 0.08 : 1.1), e.z);
    if (e.kind === "hit") {
      // On the spot that was struck: the face for punches, the stomach for heavy blows.
      const by = e.side === 0 ? game.body(e.who) : game.state.fighters[0];
      const d = Math.hypot(by.x - e.x, by.z - e.z) || 1;
      mesh.position.x += ((by.x - e.x) / d) * Math.min(0.35, d / 2);
      mesh.position.z += ((by.z - e.z) / d) * Math.min(0.35, d / 2);
      const beast = e.side === 1 ? game.body(e.who).curse : null;
      const tall = beast ? Math.min(1.15, beast.tall / 1.8) : 1;
      mesh.position.y = floor + tall * (e.move === "light" ? 1.5 : e.move === "launch" ? 1.3 : 1.05);
    }
    if (e.kind === "clang") mesh.position.y = e.y;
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
  /** how much closer than usual the camera is, in narrow places */
  const snug = useRef(1);
  /** how far it has swung round because a wall is right behind the player */
  const swung = useRef(0);
  const swing = useRef(0);
  const shooting = useRef<{ part: NonNullable<GameController["film"]>["part"]; stage: Stage; way: 1 | -1 } | null>(null);
  const goal = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => game.onEvent((e) => {
    if ((e.kind === "hit" && e.heavy) || e.kind === "flash" || e.kind === "slam" || e.kind === "parry") punch.current = 1;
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
    const near = !game.outing || gap < 9;
    const share = 0.36 * THREE.MathUtils.clamp((8 - gap) / 4, 0, 1);
    goal.set(x + (foe.x - x) * share, y + 1.35 + (foe.y - y) * share * 1.2, z + (foe.z - z) * share);
    // Taken somewhere else: the camera goes along at once.
    if (look.current.distanceTo(goal) > 6) look.current.copy(goal);
    look.current.lerp(goal, 1 - Math.exp(-13 * d));
    const flying = (foe.juggled && near) || me.move === "air";
    zoom.current += (4.7 + Math.min(gap, 7) * 0.28 + (flying ? 1 : 0) - zoom.current) * (1 - Math.exp(-5 * d));
    const far = zoom.current * snug.current;
    const cos = Math.cos(game.pitch);
    // Swings round to the side while someone is in the air, so both fighters can be seen.
    // A smaller angle at punching range does the same on the ground.
    const angle = flying && !calm ? 0.75 : gap < 3.2 ? 0.42 : 0;
    orbit.current += (angle - orbit.current) * (1 - Math.exp(-(flying ? 6 : 3.5) * d));
    if (game.outing && !game.state.taken) {
      const straight = game.yaw + orbit.current;
      // Seen from over the shoulder, as the picture is.
      const room = (a: number) => {
        const [sin, cos] = [Math.sin(straight + a), Math.cos(straight + a)];
        const side = 0.6 * along(x, z, x + cos * 0.6, z - sin * 0.6, 2.5, 0.3);
        const [sx, sz] = [x + cos * side, z - sin * side];
        return along(sx, sz, sx + sin * 4.5, sz + cos * 4.5, 2.5, 0.34);
      };
      // Stays where it is until that gets tight too, so it does not flicker between two sides.
      if (room(0) > 0.62) swing.current = 0;
      else if (room(swing.current) < 0.45) {
        const worth = (a: number) => Math.min(room(a), 0.8) - Math.abs(a) * 0.16;
        swing.current = [0, 0.5, -0.5, 0.95, -0.95, 1.4, -1.4].reduce((p, a) => (worth(a) > worth(p) + 0.02 ? a : p));
      }
    } else swing.current = 0;
    swung.current += (swing.current - swung.current) * (1 - Math.exp(-5 * d));
    const round = orbit.current + swung.current;
    game.lean(round);
    const yaw = game.yaw + round;
    // Over the shoulder, so the player never covers the opponent.
    const l = goal.copy(look.current);
    const shoulder = 0.85 * (1 - orbit.current) * snug.current;
    l.x += Math.cos(yaw) * shoulder;
    l.z -= Math.sin(yaw) * shoulder;
    camera.position.set(l.x + Math.sin(yaw) * cos * far, l.y + Math.sin(game.pitch) * far, l.z + Math.cos(yaw) * cos * far);
    if (game.outing && !game.state.taken) {
      // Comes closer rather than going through a wall, and stays under the ceiling.
      const { x: cx, z: cz } = camera.position;
      const body = along(x, z, l.x, l.z, 2.5, 0.3);
      const [ax, az] = [x + (l.x - x) * body, z + (l.z - z) * body];
      const t = along(ax, az, cx, cz, 2.5, 0.34);
      const k = Math.max(0.12, t);
      snug.current += (Math.max(0.55, snug.current * t) - snug.current) * (t < 1 ? 1 - Math.exp(-6 * d) : 0) + (t >= 1 ? (1 - snug.current) * (1 - Math.exp(-1.2 * d)) : 0);
      camera.position.set(ax + (cx - ax) * k, l.y + (camera.position.y - l.y) * k + (1 - k) ** 2 * 0.9, az + (cz - az) * k);
      const { x: px, z: pz } = camera.position;
      if (CITY.buildings.some((b) => px > b.x0 - 0.5 && px < b.x1 + 0.5 && pz > b.z0 - 0.5 && pz < b.z1 + 0.5)) camera.position.y = Math.min(camera.position.y, CEILING - 0.45);
    } else snug.current = 1;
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
    const angle = [0.5, -0.5, 0.9, -0.9].map((a) => f.facing + a).find((a) => game.state.props.every((p) => p.hp <= 0 || Math.hypot(x + Math.sin(a) * 1.3 - p.x, z + Math.cos(a) * 1.3 - p.z) > p.r + 0.5) && !coverBetween([], { x, y, z }, { x: x + Math.sin(a) * 2, z: z + Math.cos(a) * 2 })) ?? f.facing;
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
    const film = game.film;
    if (film?.part !== shooting.current?.part) {
      // The caster's place is fixed when a part begins, so the camera does not wobble with them.
      const f = film && game.state.fighters[film.side];
      const o = film && game.state.fighters[film.side === 0 ? 1 : 0];
      if (film && f && o) {
        const facing = Math.atan2(o.x - f.x, o.z - f.z);
        const [at, tall] = [game.state.fighters, (i: 0 | 1) => (at[i].curse ? Math.max(1, at[i].curse!.tall / 1.35) : 1)];
        const other = film.side === 0 ? 1 : 0;
        // The border is always filmed from the same place, wherever they are by the time it falls.
        const west = film.part === "won" ? game.border.west : f.x <= o.x ? film.side : other;
        const line = film.part === "clash" || film.part === "won";
        const way = west === film.side ? -1 : 1;
        const stage: Stage = { me: new THREE.Vector3(f.x, f.y, f.z), foe: new THREE.Vector3(o.x, o.y, o.z), facing: film.part === "open" ? 0 : film.part === "miss" ? f.facing : facing, face: new THREE.Vector3(), tip: new THREE.Vector3(), glare: new THREE.Vector3(), size: { face: tall(film.side), glare: tall(other) } };
        if (line) {
          stage.me.set(way * 3, 0, 2);
          stage.facing = (-way * Math.PI) / 2;
        }
        shooting.current = { part: film.part, stage, way: line ? way : film.part === "wind" || !shooting.current ? openSide(stage, game.state.props) : shooting.current.way };
      } else shooting.current = null;
    }
    if (camera instanceof THREE.PerspectiveCamera) {
      if (film && shooting.current) {
        const { stage, way } = shooting.current;
        stage.face.fromArray(game.faces[film.side]);
        stage.glare.fromArray(game.faces[film.side === 0 ? 1 : 0]);
        stage.tip.copy(game.brushes[film.side]?.tip ?? stage.me);
        direct(camera, film.part, film.t, stage, way, calm);
        if (game.outing && !game.state.taken) {
          // Films stay on this side of the walls too.
          const t = along(stage.me.x, stage.me.z, camera.position.x, camera.position.z, 2.5, 0.3);
          if (t < 1) camera.position.lerpVectors(stage.me.clone().setY(camera.position.y), camera.position.clone(), Math.max(0.2, t));
        }
        wasClose.current = true;
        shakeRef.current = 0;
        return;
      }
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
  // Cuts nobody sees coming only leave a breath of a warning.
  const faint = game.made[side]?.cuts ? 0.4 : 1;
  const [area, fill] = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)];
  const round = useMemo(() => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), []);
  const strip = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), []);
  useFrame(() => {
    const c = castOf(game.state, side);
    const on = !!c && isAimed(c.technique) && c.technique.reach !== "all" && c.technique.reach !== "drawn" && !game.closeUp && !game.film;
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
      <mesh ref={area} renderOrder={1}><meshBasicMaterial color={COLORS[side]} transparent opacity={0.22 * faint} depthWrite={false} /></mesh>
      <mesh ref={fill} position-y={0.01} renderOrder={1}><meshBasicMaterial color={COLORS[side]} transparent opacity={0.4 * faint} depthWrite={false} /></mesh>
    </group>
  );
}

/** Where the opening layers should fly to. */
function aim(game: GameController, side: Side, t: Technique) {
  const s = game.state;
  const [me, foe] = [s.fighters[side], s.fighters[side === 0 ? 1 : 0]];
  if (!isAimed(t) || t.reach === "all" || t.reach === "spot" || t.reach === "drawn") return foe;
  if (t.reach !== "line") return me;
  const a = castOf(s, side)?.facing ?? me.facing;
  const far = Math.min(BLAST_SIZE.line, Math.hypot(foe.x - me.x, foe.z - me.z) + 0.6);
  return { x: me.x + Math.sin(a) * far, y: me.y, z: me.z + Math.cos(a) * far };
}

/** How far along its path a spot is. */
function nearest(c: Cast, at: { x: number; z: number }) {
  let best = 1, least = Infinity;
  const u = flown(c);
  for (let i = 0; i <= 80; i++) {
    const p = headOf(c, i / 80);
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    // Where it comes by the same place twice, the clock knows which time this is.
    if (d < least && Math.abs(i / 80 - u) < 0.2) [best, least] = [i / 80, d];
  }
  return best;
}
/** The ground a drawn attack will cross, for the pieces that follow it. */
const wayOf = (c: Cast) => ({ at: (u: number) => headOf(c, u), from: (c.delay - flightTicks(c.technique)) / TPS, run: flightTicks(c.technique) / TPS });

/** One player's technique, drawn the way they designed it. */
function TechLook({ game, side }: { game: GameController; side: Side }) {
  const made = useSyncExternalStore(game.subscribe, () => game.made[side]);
  const look = made?.look;
  const steps = 1 + (made?.then?.length ?? 0);
  // One for each step, so they can overlap.
  const players = useMemo(() => (look ? Array.from({ length: steps }, (_, i) => new LookPlayer(look, i)) : []), [look, steps]);
  const trail = useMemo(() => new Trail(COLORS[side]), [side]);
  useEffect(() => () => players.forEach((p) => p.dispose()), [players]);
  useEffect(() => () => trail.dispose(), [trail]);
  useEffect(() => {
    if (!players.length) return;
    // The drawn attacks on their way, to know how far each one got.
    const flying = new Map<number, { cast: Cast; tick: number }>();
    return game.onEvent((e) => {
      const whole = game.state.fighters[side].technique;
      if (e.kind === "fight" || e.kind === "roundEnd") players.forEach((p) => p.stop());
      if (!("side" in e) || e.side !== side || !whole) return;
      if (e.kind === "cast" || e.kind === "step") {
        const k = e.kind === "step" ? e.step : 0;
        const t = stages(whole)[k];
        const c = t?.reach === "drawn" && isAimed(t) ? game.state.casts.find((x) => x.owner === side && x.step === k) : undefined;
        if (c) flying.set(k, { cast: { ...c }, tick: game.state.tick });
        else flying.delete(k);
        if (t) players[k]?.begin(aim(game, side, t), c ? wayOf({ ...c }) : null);
        // With nothing to wait for, it lands the moment it is used.
        if (e.delay === 0) players[k]?.land(game.state.fighters[side]);
      }
      if (e.kind === "blast") {
        const t = stages(whole)[e.step];
        const c = flying.get(e.step);
        if (t) players[e.step]?.land(t.reach === "line" ? aim(game, side, t) : t.reach === "all" ? game.state.fighters[side === 0 ? 1 : 0] : e, c && nearest({ ...c.cast, t: c.cast.t + game.state.tick - c.tick }, e));
      }
      if (e.kind === "cancelled") players.forEach((p) => p.stop());
    });
  }, [game, side, players]);
  useFrame(({ camera }, dt) => {
    if (!players.length) return;
    const s = game.state;
    const still = game.view.paused || game.holding;
    const d = still ? (game.scene ? Math.min(dt, 0.1) * 0.25 : 0) : Math.min(dt, 0.1) * game.pace;
    const whole = s.fighters[side].technique;
    const all = whole ? stages(whole) : [];
    const busy = !!castOf(s, side) || s.chains.some((c) => c.owner === side);
    const live = s.phase === "fight" ? all.map((t, k) => s.effects.some((e) => e.owner === side && e.step === k) || (has(t, "echo") && s.ghosts.some((g) => g.owner === side))) : [];
    players.forEach((p, k) => {
      p.show(!game.closeUp || game.holding);
      // The world stays for as long as any step is still to come.
      p.update(d, k === 0 ? busy : s.casts.some((c) => c.owner === side && c.step === k), k === 0 ? live.some(Boolean) && (live[0] || !!look?.world) : !!live[k], s.fighters[side], s.fighters[side === 0 ? 1 : 0], camera);
    });
    const c = s.phase === "fight" ? s.casts.find((x) => x.owner === side && x.technique.reach === "drawn" && isAimed(x.technique)) ?? null : null;
    const paint = c && look ? look.layers.find((l) => l.step === c.step + 1) ?? look.layers.find((l) => !l.step) ?? null : null;
    trail.update(c, d, still ? 0 : game.alpha, paint);
    if (game.closeUp && !game.holding) trail.hide();
  });
  return (
    <>
      {players.map((p, i) => <primitive key={i} object={p.group} />)}
      <primitive object={trail.group} />
      <Warning game={game} side={side} />
    </>
  );
}

/** Cinder Script: fire, light and weather, following the caster's brush. */
function CinderLook({ game, side }: { game: GameController; side: Side }) {
  const fire = useMemo(() => new Cinder(), []);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const blow = useRef(9);
  const feet = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => () => {
    fire.dispose();
    weather.pace = 1;
  }, [fire]);
  useEffect(() => game.onEvent((e) => {
    if (e.kind === "fight" || (e.kind === "cancelled" && e.side === side)) fire.stop();
    if (e.kind !== "blast" || e.side !== side) return;
    const foe = game.state.fighters[side === 0 ? 1 : 0];
    const from = new THREE.Vector3(e.x + Math.sin(e.facing) * 1.6, e.y, e.z + Math.cos(e.facing) * 1.6);
    const wall = coverBetween(game.state.props, e, { x: e.x + Math.sin(e.facing) * BLAST_SIZE.line, z: e.z + Math.cos(e.facing) * BLAST_SIZE.line });
    const far = wall ? Math.hypot(wall.x - e.x, wall.z - e.z) : BLAST_SIZE.line;
    fire.land(from, e.facing, Math.max(0.8, far - 1.6), e.hit ? new THREE.Vector3(foe.x, foe.y, foe.z) : null);
    blow.current = 0;
  }), [game, side, fire]);
  useFrame(({ camera }, raw) => {
    const s = game.state;
    const f = s.fighters[side];
    const film = game.film?.side === side ? game.film : null;
    const c = castOf(s, side);
    const beat: Beat = film?.part === "wind" ? { kind: "wind", t: film.t } : c && s.phase === "fight" ? { kind: "fall", u: c.t / c.delay } : null;
    feet.set(f.x, f.y, f.z);
    // Anyone without a brush holds the fire in front of them.
    const ahead = new THREE.Vector3(Math.sin(f.facing), 0, Math.cos(f.facing));
    const brush = game.brushes[side] ?? { neck: feet.clone().addScaledVector(ahead, 0.45).setY(f.y + 1.25), tip: feet.clone().addScaledVector(ahead, 0.75).setY(f.y + 1.6) };
    const dt = game.view.paused ? 0 : Math.min(raw, 0.05) * game.pace;
    fire.update(dt, beat, beat ? brush : null, feet, camera);
    // Rain slows as the power gathers, hangs around the raised brush, and is let go when it falls.
    weather.pace = beat?.kind === "wind" ? (beat.t < 1.5 ? 1 - beat.t * 0.4 : beat.t < 2.37 ? 0.4 : 0.03) : beat ? 0.12 : game.pace;
    if (!game.view.paused) blow.current += Math.min(raw, 0.05);
    const b = blow.current;
    lens.strike = !calm && game.film?.part === "land" && b < 0.085 ? 1 : 0;
    lens.fringe = calm ? 0 : 0.05 * Math.exp(-b * 5) + (beat?.kind === "wind" && beat.t > 2.37 ? 0.006 : 0);
    lens.dark = beat?.kind === "wind" ? Math.min(0.55, beat.t * 0.4) : 0.4 * Math.exp(-b * 1.6);
  });
  return <primitive object={fire.group} />;
}

/** Black impacts, the cuts of whoever uses them, and the cuts that fall inside a domain. */
function Curses({ game }: { game: GameController }) {
  const cuts = useMemo(() => new Cuts(), []);
  const impact = useMemo(() => new BlackImpact(), []);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => () => {
    cuts.dispose();
    impact.dispose();
    Object.assign(jolt, { strike: 0, fringe: 0, dark: 0 });
  }, [cuts, impact]);
  useEffect(() => game.onEvent((e) => {
    if (e.kind === "flash") {
      const by = game.state.fighters[e.side === 0 ? 1 : 0];
      impact.hit(new THREE.Vector3((e.x * 2 + by.x) / 3, e.y + 1.1, (e.z * 2 + by.z) / 3));
    }
    // A curse's domain has its own ways of hurting.
    if (e.kind === "cut" && e.side === 0 && game.curse) return;
    if (e.kind === "cut" && !e.shell) cuts.body(new THREE.Vector3(e.x, e.y, e.z), 3, 2.4);
    if (e.kind === "cut" && e.shell) cuts.body(new THREE.Vector3(e.x, e.y, e.z), 1, 1.3);
    if (e.kind === "cut") {
      // The rest of the place is cut to pieces as well.
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI;
        cuts.add(new THREE.Vector3(e.x + (Math.random() - 0.5) * 9, heightAt(e.x, e.z) + 0.05, e.z + (Math.random() - 0.5) * 6), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 3 + Math.random() * 5, 0.13, 1.3, 0.05 * i, true);
      }
    }
    if (e.kind === "blast" && game.made[e.side]?.cuts) {
      const at = new THREE.Vector3(e.x, e.y, e.z);
      const wall = coverBetween(game.state.props, e, { x: e.x + Math.sin(e.facing) * BLAST_SIZE.line, z: e.z + Math.cos(e.facing) * BLAST_SIZE.line });
      cuts.line(at, e.facing, wall ? Math.max(1, Math.hypot(wall.x - e.x, wall.z - e.z)) : BLAST_SIZE.line);
      const foe = game.state.fighters[e.side === 0 ? 1 : 0];
      if (e.hit) cuts.body(new THREE.Vector3(foe.x, foe.y, foe.z), 6, 2.9, 0.035);
    }
  }), [game, cuts, impact]);
  useFrame(({ camera }, raw) => {
    const dt = game.view.paused ? 0 : Math.min(raw, 0.05);
    now.value += dt;
    cuts.update(dt * Math.max(0.35, game.pace));
    impact.update(dt, camera, calm);
  });
  return (
    <>
      <primitive object={cuts.group} />
      <primitive object={impact.mesh} />
    </>
  );
}

/** The creator only ever shows the shapes a player can change. */
function Effects({ game, side }: { game: GameController; side: Side }) {
  if (game.made[side]?.cuts && !game.rehearsing) return <Warning game={game} side={side} />;
  if (!game.made[side]?.film || game.rehearsing) return <TechLook game={game} side={side} />;
  return (
    <>
      <CinderLook game={game} side={side} />
      <Warning game={game} side={side} />
    </>
  );
}

const SKIES = { city: "#0a0812", ward: "#0a0812", lookout: "#7cc4ee", observatory: "#1a1030", backstreet: "#061518" };
const PLACES = { city: City, ward: Ward, lookout: Lookout, observatory: Observatory, backstreet: Backstreet };

export default function Scene({ game }: { game: GameController }) {
  const shakeRef = useRef(0);
  const Place = PLACES[game.map];
  const hasDomain = !game.rehearsing && (!!game.outing || game.made.some((m) => m?.domain) || !!game.state.fighters[1].technique?.domain);
  return (
    <>
      <color attach="background" args={[SKIES[game.map]]} />
      <Rig game={game} shakeRef={shakeRef} />
      {hasDomain ? <Domain game={game}><Place game={game} /></Domain> : <Place game={game} />}
      <FighterMesh game={game} side={0} />
      {game.outing ? <Prowlers game={game} /> : game.curse ? <CurseMesh game={game} /> : <FighterMesh game={game} side={1} />}
      <GhostMesh game={game} side={0} />
      {!game.curse && <GhostMesh game={game} side={1} />}
      <Effects game={game} side={0} />
      {!game.curse && <Effects game={game} side={1} />}
      <Streaks game={game} side={0} />
      <Streaks game={game} side={1} />
      <Sparks game={game} shakeRef={shakeRef} />
      <Curses game={game} />
      {(game.map === "city" || game.map === "backstreet" || game.map === "ward") && <Post />}
    </>
  );
}
