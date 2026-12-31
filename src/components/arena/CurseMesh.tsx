"use client";

// Draws a curse in a match, whatever it throws, and what comes up out of the ground.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CURSE_IDS, type CurseId } from "@/game/curses";
import { attackOf, signOf, TPS, type Fighter, type GameEvent } from "@/game/sim";
import { heightAt } from "@/game/terrain";
import type { GameController } from "./controller";
import type { Pose } from "./actor";
import { grown } from "./bodies";
import { CurseActor } from "./curseActor";
import { Dust } from "./dust";
import { NOISE, now } from "./energy";
import { strand, spike } from "./flesh";
import { OPEN_BEATS, posing } from "./film";
import { air } from "./light";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const END = "#include <colorspace_fragment>";
/** Black liquid with a burning rim. */
const ichor = (color: THREE.Color, age: { value: number }, body: string) => new THREE.ShaderMaterial({
  transparent: true, uniforms: { uTime: now, uAge: age, uColor: { value: color } }, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    uniform float uTime, uAge; varying vec3 vN; varying vec3 vAt; varying float vHigh;
    ${NOISE}
    void main() {
      vec3 p = position; vHigh = 0.0;
      ${body}
      vAt = (modelMatrix * vec4(p, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uAge; uniform vec3 uColor; varying vec3 vN; varying vec3 vAt; varying float vHigh;
    ${NOISE}
    void main() {
      float k = ink3(vAt * 3.6 - vec3(0.0, uTime * 3.0, 0.0));
      if (k < uAge * 0.95 - 0.12 + vHigh * 0.25) discard;
      float edge = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vAt)));
      vec3 c = mix(vec3(0.010, 0.008, 0.020), uColor * 1.8, smoothstep(0.55, 0.85, edge + (k - 0.5) * 0.5));
      gl_FragColor = vec4(c, 1.0);
      ${END}
    }`,
});

/** Hands or water for what drowned; teeth for what is hungry. */
function eruption(teeth: boolean) {
  if (teeth) return mergeGeometries(Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * Math.PI * 2; return spike([Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86], [-Math.sin(a) * 0.5, 1, -Math.cos(a) * 0.5], 1.5 + (i % 3) * 0.4, 0.17, 6); }));
  return mergeGeometries(Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
    const k = i % 3 ? 0.62 : 0.24;
    const h = 1.7 + ((i * 7) % 5) * 0.28;
    const g = strand([[Math.sin(a) * k, -0.2, Math.cos(a) * k], [Math.sin(a + 0.5) * k * 1.15, h * 0.45, Math.cos(a + 0.5) * k * 1.15], [Math.sin(a + 1.1) * k * 0.8, h, Math.cos(a + 1.1) * k * 0.8]], (t) => 0.22 * (1 - t) ** 0.6 + 0.02, 1, 14, 7);
    g.deleteAttribute("along");
    return g;
  }));
}
const RISE = 0.62;
/** What each of them throws is coloured like the light inside it. */
const HUE: Record<string, string> = { mutter: "#c06bff", drizzle: "#3fd0c0", stillwater: "#38d6ff", glutton: "#ff8a1e" };

function Shots({ game }: { game: GameController }) {
  const pool = useMemo(() => {
    const own = () => new THREE.Color("#a05cff");
    const group = new THREE.Group();
    const ball = new THREE.IcosahedronGeometry(1, 4);
    const orbs = Array.from({ length: 12 }, () => {
      const color = own();
      const m = new THREE.Mesh(ball, ichor(color, { value: 0 }, /* glsl */ `
        float n = ink3(position * 2.2 + vec3(0.0, 0.0, uTime * 3.0)); p *= 0.72 + 0.55 * n; p.z -= max(0.0, -position.z) * (0.9 + 1.5 * n);`));
      m.scale.setScalar(0.24);
      group.add(m);
      return { m, color };
    });
    const [reaching, teeth] = [eruption(false), eruption(true)];
    const jets = Array.from({ length: 6 }, () => {
      const color = own();
      const age = { value: 9 };
      const m = new THREE.Mesh(reaching, ichor(color, age, /* glsl */ `
        vHigh = position.y / 2.6; float up = smoothstep(0.0, 0.14, uAge) * (1.0 - 0.75 * smoothstep(0.55, 1.0, uAge));
        p.y *= up; p.xz *= 1.0 + 0.16 * (ink3(position * 2.0 + uTime * 2.0) - 0.5);`));
      m.visible = false;
      group.add(m);
      return {
        start(x: number, y: number, z: number, size: number, kind: string) {
          color.set(HUE[kind] ?? "#a05cff");
          m.geometry = kind === "glutton" ? teeth : reaching;
          age.value = 0;
          m.position.set(x, y, z);
          m.rotation.y = Math.random() * 6;
          m.scale.setScalar(size);
        },
        run(dt: number) {
          age.value += dt / RISE;
          m.visible = age.value < 1;
        },
      };
    });
    const flat = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    const marks = Array.from({ length: 6 }, () => {
      const color = own();
      const m = new THREE.Mesh(flat, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uTime: now, uFill: { value: 0 }, uColor: { value: color } },
        vertexShader: "varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: /* glsl */ `
          uniform float uTime, uFill; uniform vec3 uColor; varying vec2 vP; ${NOISE}
          void main() {
            float r = length(vP), k = ink3(vec3(vP * 3.0, uTime * 1.2));
            float pool = step(r, uFill * (0.75 + 0.5 * k));
            float rim = step(abs(r - 0.96), 0.035);
            float a = max(rim, pool * 0.88);
            if (a < 0.01) discard;
            float hot = smoothstep(0.10, 0.0, abs(r - uFill * (0.75 + 0.5 * k)));
            gl_FragColor = vec4(mix(vec3(0.012, 0.008, 0.02), uColor * 1.7, max(rim, hot)), a);
            ${END}
          }`,
      }));
      m.renderOrder = 1;
      group.add(m);
      return { m, color };
    });
    return { group, orbs, jets, marks, shapes: [reaching, teeth] };
  }, []);
  const next = useRef(0);
  useEffect(() => () => pool.shapes.forEach((g) => g.dispose()), [pool]);
  useEffect(() => () => pool.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }), [pool]);
  useEffect(() => game.onEvent((e) => {
    const inside = e.kind === "cut" && e.side === 0;
    if (e.kind !== "splash" && !inside) return;
    const j = pool.jets[next.current++ % pool.jets.length];
    const small = e.kind === "splash" && !e.burst;
    j.start(e.x, small ? e.y - 0.35 : heightAt(e.x, e.z), e.z, small ? 0.36 : e.kind === "cut" ? (e.shell ? 0.75 : 1.1) : e.r * 0.92, game.body(e.who).curse!.id);
  }), [game, pool]);
  useFrame((_, raw) => {
    const still = game.view.paused || game.holding;
    const dt = still ? 0 : Math.min(raw, 0.05) * game.pace;
    const { shots } = game.state;
    const flying = shots.filter((o) => o.kind === "orb");
    pool.orbs.forEach(({ m, color }, i) => {
      const o = flying[i];
      m.visible = !!o;
      if (!o) return;
      const { id, tall } = game.body(o.who).curse!;
      color.set(HUE[id] ?? "#a05cff");
      const back = still ? 0 : (1 - game.alpha) / TPS;
      m.position.set(o.x - o.vx * back, o.y + Math.min(1.15, tall * 0.7), o.z - o.vz * back);
      m.rotation.y = Math.atan2(o.vx, o.vz);
    });
    const coming = shots.filter((o) => o.kind === "burst" && o.left < o.life);
    pool.marks.forEach(({ m, color }, i) => {
      const o = coming[i];
      m.visible = !!o;
      if (!o) return;
      color.set(HUE[game.body(o.who).curse!.id] ?? "#a05cff");
      m.position.set(o.x, o.y + 0.05, o.z);
      m.scale.setScalar(o.r);
      (m.material as THREE.ShaderMaterial).uniforms.uFill.value = 1 - (o.left - (still ? 0 : game.alpha)) / o.life;
    });
    for (const j of pool.jets) j.run(dt);
  });
  return <primitive object={pool.group} />;
}

const slices = new Map<number, THREE.BufferGeometry>();
/** A flat piece of a circle ahead of the body, as wide as a blow. */
function slice(half: number) {
  let g = slices.get(half);
  if (!g) slices.set(half, (g = new THREE.CircleGeometry(1, 40, Math.PI / 2 - half, half * 2).rotateX(-Math.PI / 2).rotateY(Math.PI)));
  return g;
}

/** One curse as it is drawn: its body, how its energy burns, and the ground its next blow will reach. */
export class Beast {
  readonly group = new THREE.Group();
  readonly actor: CurseActor;
  private heat = 0.2;
  private sign = 0;
  private reach = new THREE.Mesh(slice(1), new THREE.MeshBasicMaterial({ color: "#ff4a4a", transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  constructor(id: CurseId) {
    this.actor = new CurseActor(id);
    this.reach.visible = false;
    this.group.add(this.actor.root, this.reach);
  }
  /** Something happened to it. */
  feel(e: GameEvent, me: Fighter, f: Fighter) {
    const from = Math.atan2(me.x - f.x, me.z - f.z);
    if (e.kind === "hit" && e.side === 1) this.actor.struck(from, e.heavy, f.stun > 0 || f.hp <= 0);
    if ((e.kind === "parry" && e.side === 0) || (e.kind === "blast" && e.side === 0 && e.hit)) this.actor.struck(from, true, true);
    if (e.kind === "cut" && e.side === 1) this.actor.struck(Math.random() * 6, false, true);
  }
  renew() {
    this.actor.renew();
    this.heat = 0.2;
    this.sign = 0;
  }
  /** `main` is the opponent: the one films, close-ups and domains are about. */
  update(game: GameController, f: Fighter, from: { x: number; y: number; z: number }, main: boolean, real: number, dust: Dust) {
    const { actor, reach } = this;
    const s = game.state;
    const film = game.film;
    const close = game.closeUp;
    const opening = film?.part === "open" ? film : null;
    const act = posing(film, 1);
    const held = game.holding;
    const fighting = s.phase === "fight";
    const dead = f.hp <= 0;
    const still = game.view.paused || (s.freeze > 0 && !dead);
    const dt = still ? 0 : Math.min(real * game.pace, 0.1);
    const x = THREE.MathUtils.lerp(from.x, f.x, game.alpha), y = THREE.MathUtils.lerp(from.y, f.y, game.alpha), z = THREE.MathUtils.lerp(from.z, f.z, game.alpha);
    actor.root.position.set(x, y, z);
    actor.show(main ? (!close || close.side === 1) && act.shown : !close && !opening && !s.taken);
    const mine = main && act.sign;
    const signing = main ? signOf(s, 1) : null;
    this.sign = mine ? Math.max(this.sign, 0.4) + (game.view.paused ? 0 : Math.min(real, 0.1)) : signing ? (signing.t + game.alpha) / TPS : 0;
    const off = y > heightAt(x, z) + 0.2;
    const pose: Pose = {
      move: fighting ? f.move : null, t: f.t + (still ? 0 : game.alpha), combo: f.combo, facing: main && act.front ? 0 : f.facing,
      vx: fighting && !held ? f.vx : 0, vy: f.vy, vz: fighting && !held ? f.vz : 0, hp: f.hp, stunned: fighting && f.stun > 0,
      tossed: off && f.stun > 0 ? "up" : null, down: dead, rewinding: false, gap: Math.hypot(s.fighters[0].x - f.x, s.fighters[0].z - f.z),
    };
    actor.update(pose, held && !mine ? 0 : dt, this.sign > 0 ? this.sign : null);
    if (!game.view.paused) actor.cool(Math.min(real, 0.1));
    if (main) {
      actor.face3(game.faces[1]);
      air.uBody.value[1].set(x, y, z);
    }
    const angry = f.curse!.rage && f.hp < f.maxHp / 2;
    const want = dead ? 0 : this.sign > 0 ? 1 : f.move === "maul" ? 0.75 : angry ? 0.7 : 0.22 + 0.08 * (4 - f.curse!.grade);
    this.heat += (want - this.heat) * (1 - Math.exp(-(want > this.heat ? 8 : 3) * Math.min(real, 0.1)));
    actor.charge(mine && opening && opening.t > OPEN_BEATS.swallow ? 0.5 : this.heat, this.heat);
    for (const [at, size] of actor.stamps()) dust.puff(at, size, f.vx, f.vz);
    // What the blow will reach, while it is on its way.
    const m = f.move === "maul" ? attackOf(f.move, f.combo) : null;
    const thrown = !!m && ("shots" in m || "burst" in m);
    reach.visible = !!m && !thrown && fighting && !held && actor.root.visible;
    if (m && !thrown) {
      reach.geometry = slice(Math.min(m.arc, Math.PI));
      const live = f.t >= m.windup && f.t < m.windup + m.active;
      reach.position.set(x, heightAt(x, z) + 0.06, z);
      reach.rotation.y = f.facing;
      const grow = m.range * Math.min(1, 0.35 + (0.65 * f.t) / m.windup);
      reach.scale.set(grow, 1, grow);
      reach.material.opacity = live ? 0.6 : f.t < m.windup ? 0.2 : 0;
    }
  }
  dispose() {
    this.actor.dispose();
    this.reach.material.dispose();
  }
}

export default function CurseMesh({ game }: { game: GameController }) {
  const id = game.state.fighters[1].curse!.id;
  const beast = useMemo(() => new Beast(id), [id]);
  const dust = useMemo(() => new Dust(), []);
  useEffect(() => () => { beast.dispose(); dust.dispose(); }, [beast, dust]);
  useEffect(() => game.onEvent((e) => beast.feel(e, game.state.fighters[0], game.state.fighters[1])), [game, beast]);
  useFrame(({ camera }, real) => {
    const s = game.state;
    beast.update(game, s.fighters[1], game.prev[1], true, real, dust);
    dust.update(game.view.paused || (s.freeze > 0 && s.fighters[1].hp > 0) ? 0 : Math.min(real * game.pace, 0.1), camera);
  });
  return (
    <>
      <primitive object={beast.group} />
      <primitive object={dust.mesh} />
      <Shots game={game} />
    </>
  );
}

/** How far off a curse of the city is still drawn. */
const SIGHT = 34;
/** Everything alive in the city. Bodies are kept and used again, since they are slow to grow. */
export function Prowlers({ game }: { game: GameController }) {
  const dust = useMemo(() => new Dust(), []);
  const pack = useMemo(() => {
    const group = new THREE.Group();
    const spare = new Map<CurseId, Beast[]>(CURSE_IDS.map((id) => [id, []]));
    const out = new Map<number, { beast: Beast; id: CurseId }>();
    return {
      group, out,
      /** The body that belongs to a curse, taken from the spare ones. */
      of(f: Fighter, near: boolean) {
        const now = out.get(f.id);
        if (now) return now.beast;
        const id = f.curse!.id;
        // Still growing in the background: nobody will miss it from afar.
        if (!grown(id) && !near) return null;
        const beast = spare.get(id)!.pop() ?? new Beast(id);
        beast.renew();
        group.add(beast.group);
        out.set(f.id, { beast, id });
        return beast;
      },
      drop(who: number) {
        const now = out.get(who);
        if (!now) return;
        group.remove(now.beast.group);
        spare.get(now.id)!.push(now.beast);
        out.delete(who);
      },
      dispose() {
        for (const b of [...[...spare.values()].flat(), ...[...out.values()].map((x) => x.beast)]) b.dispose();
      },
    };
  }, []);
  useEffect(() => () => { pack.dispose(); dust.dispose(); }, [pack, dust]);
  useEffect(() => game.onEvent((e) => {
    if (e.who === undefined) return;
    const now = pack.out.get(e.who);
    if (now) now.beast.feel(e, game.state.fighters[0], game.body(e.who));
  }), [game, pack]);
  useFrame(({ camera }, real) => {
    const s = game.state;
    const [me, lead] = s.fighters;
    const all = [lead, ...(s.others ?? []), ...s.fallen].filter((f) => f === lead ? Math.hypot(f.x - me.x, f.z - me.z) < SIGHT || s.taken : Math.hypot(f.x - me.x, f.z - me.z) < SIGHT);
    for (const who of [...pack.out.keys()]) if (!all.some((f) => f.id === who)) pack.drop(who);
    for (const f of all) pack.of(f, f === lead && Math.hypot(f.x - me.x, f.z - me.z) < 15)?.update(game, f, f === lead ? game.prev[1] : game.was.get(f.id) ?? f, f === lead, real, dust);
    dust.update(game.view.paused ? 0 : Math.min(real * game.pace, 0.1), camera);
  });
  return (
    <>
      <primitive object={pack.group} />
      <primitive object={dust.mesh} />
      <Shots game={game} />
    </>
  );
}
