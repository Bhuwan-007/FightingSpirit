"use client";

// Cars and everything else that was modelled for the streets (art/street.py). Where each thing stands comes from
// src/game/city.ts; what has been done to the cars comes from the fight. Only what the camera can see is drawn.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CITY, isWreck, SIZE, VEHICLES, type Model, type Thing } from "@/game/city";
import { AIR, shared } from "./cityLight";
import type { GameController } from "./controller";
import { LAMP_GLSL } from "./light";

export const STREET = "/models/street.glb";
const DENTS = 3;
/** Small things are left out beyond this many metres; so is everything beyond the haze. */
const NEAR = 30;
const FAR = 75;
const PLAIN = 13;

const VERTEX = /* glsl */ `
attribute vec4 color; attribute vec3 aPaint; attribute vec4 aState; attribute vec4 aDent0, aDent1, aDent2;
varying vec3 vAt, vLocal, vN, vTint, vPaint; varying float vKind, vGash; varying vec4 vState;
void dent(inout vec3 p, vec4 d) {
  if (d.w <= 0.0) return;
  // In, toward the middle line of the car, and crumpled round the edges.
  vec3 to = vec3(0.0, d.y, clamp(d.z, -1.0, 1.0)) - d.xyz; to /= max(length(to), 0.01);
  float k = smoothstep(0.85, 0.05, distance(p, d.xyz));
  p += to * d.w * k * (0.8 + 0.5 * sin(p.y * 23.0 + p.z * 17.0) * k);
  vGash = max(vGash, k * d.w * 3.0);
}
void main() {
  vec3 p = position; vGash = 0.0;
  dent(p, aDent0); dent(p, aDent1); dent(p, aDent2);
  vLocal = p; vPaint = aPaint; vState = aState; vTint = color.rgb * color.rgb; vKind = floor(color.a * 255.0 + 0.5);
  vec4 at = instanceMatrix * vec4(p, 1.0);
  vAt = at.xyz; vN = mat3(instanceMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const FRAGMENT = /* glsl */ `
varying vec3 vAt, vLocal, vN, vTint, vPaint; varying float vKind, vGash; varying vec4 vState;
${LAMP_GLSL}
${AIR}
void main() {
  // A whole car fades when it is in the way; a hole in it would only show that it is empty.
  bool ghost = vState.z > 1.5;
  if (ghost ? !gl_FrontFacing || mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y) * 2.0, 4.0) >= 1.0 : vState.z < -0.5 && hides(vAt)) discard;
  vec3 at = vAt, n = normalize(vN), v = normalize(cameraPosition - vAt);
  if (dot(n, v) < 0.0) n = -n;
  int kind = int(vKind + 0.5);
  float hurt = vState.x, on = vState.y, wreck = mod(abs(vState.z), 2.0), own = vState.w;
  bool crying = on > 1.5;
  float beat = step(0.5, fract(uTime * 2.4 + own));
  vec3 paint = kind == 1 ? vPaint : vTint, self = vec3(0.0);
  float bad = wrong(at), shine = 0.0;
  float grain = ink3(vLocal * 2.1 + own * 9.0);
  paint *= 0.78 + 0.36 * grain;
  if (kind == 1 || kind == 7) {
    shine = kind == 1 ? 0.75 : 0.5;
    // Road dirt climbs from below, and years of rain have run down.
    paint = mix(paint, vec3(0.085, 0.075, 0.070), smoothstep(0.62, 0.10, vLocal.y + 0.35 * (grain - 0.5)) * 0.75);
    paint *= 1.0 - 0.22 * step(0.60, ink3(vec3(vLocal.x * 7.0, vLocal.y * 0.9, vLocal.z * 7.0)));
    if (wreck > 0.5) {
      float burn = step(0.47, ink3(vLocal * 1.35 + own * 5.0)), rust = step(0.52, ink3(vLocal * 3.1 + 4.0));
      paint = mix(paint * 0.75, mix(vec3(0.030, 0.026, 0.028), vec3(0.150, 0.060, 0.028), rust), burn); shine *= 1.0 - 0.85 * burn;
    }
    // Bare metal where it has been torn.
    float torn = step(0.62, vGash + 0.55 * (ink3(vLocal * 9.0) - 0.5));
    paint = mix(paint, vec3(0.33, 0.33, 0.36), torn * 0.8); paint *= 1.0 - 0.45 * smoothstep(0.25, 0.6, vGash) * (1.0 - torn);
  } else if (kind == 4) {
    paint = vec3(0.010, 0.012, 0.018); shine = 1.0;
    if (on > 0.5 && !crying) self += vec3(0.115, 0.095, 0.050) * (0.6 + 0.6 * step(0.5, ink3(vLocal * vec3(1.0, 2.2, 0.8)))) * (0.35 + 0.65 * alive(own, at.xz));
    if (hurt > 0.29) {
      // Cracked through, with holes once it has had enough.
      float web = min(abs(ink3(vLocal * 5.5 + own) - 0.5), abs(ink3(vLocal * 11.0 - own) - 0.5));
      self += vec3(0.30, 0.34, 0.40) * step(web, 0.018);
      if (ink3(vLocal * 2.6 + own * 3.0) < 0.36 + 0.22 * hurt) { self = vec3(0.004, 0.004, 0.007); shine = 0.0; }
    }
  } else if (kind == 2 || kind == 3 || kind == 9) {
    bool lit = kind == 9 ? crying && beat > 0.5 : on > 0.5 && (!crying || beat > 0.5);
    shine = 0.4;
    if (lit && hurt < 0.95) { self = (kind == 2 ? vec3(1.0, 0.86, 0.60) * 2.1 : kind == 3 ? vec3(1.0, 0.07, 0.04) * 1.1 : vec3(1.0, 0.42, 0.05) * 1.9); paint = vec3(0.0); }
  } else if (kind == 5) { self = vTint * 1.05 * (own > 0.72 ? 0.12 + 0.88 * alive(own, at.xz) : 1.0) * (0.86 + 0.14 * ink3(vLocal * 2.0)); if (wreck > 0.5) self *= 0.0; paint = vec3(0.0); }
  // The signals are stuck: red holds, amber blinks at nobody.
  else if (kind == 6) { self = vTint * mix(0.05, 2.0, step(0.5, fract(uTime * 0.7 + own))); paint *= 0.1; }
  else if (kind == 8) { self = vTint * 1.7; paint = vec3(0.0); }
  else if (kind == 10) { self = vTint * 0.05; }

  vec3 light = lit(at, n, bad).rgb;
  light *= mix(0.84, 1.12, smoothstep(0.27, 0.31, dot(light, vec3(0.35, 0.4, 0.25))));
  vec3 c = paint * (light + lampsOn(at, n) * 0.9);
  if (shine > 0.0) {
    // Reflections, painted: one hard band of sky, and the lamps round about.
    vec3 r = reflect(-v, n);
    float rim = 0.25 + 0.75 * pow(1.0 - max(dot(n, v), 0.0), 2.0);
    float band = step(0.54, ink3(vec3((r.x + r.z) * 1.7 + at.x * 0.13, r.y * 3.2 + (at.x - at.z) * 0.10, own * 7.0)));
    vec3 seen = mix(vec3(0.045, 0.050, 0.095), vec3(0.15, 0.16, 0.27), smoothstep(-0.05, 0.5, r.y));
    c += shine * rim * (seen * (0.35 + 0.9 * band) + light * light * 0.22 * band);
  }
  if (kind == 0 || kind == 1) c *= 1.0 - 0.55 * step(dot(n, v), 0.12);
  c = rot(c + self, at, bad);
  gl_FragColor = vec4(haze(c, at), 1.0);
  #include <colorspace_fragment>
}`;

/** Whether a car stands between the camera and the player. */
function inWay(t: Thing, camera: THREE.Camera, game: GameController) {
  if (!t.wall || !VEHICLES.includes(t.model)) return false;
  const [me] = game.state.fighters;
  const { x, y, z } = camera.position;
  let [a, b] = [0, 0.97];
  for (const [p, q, lo, hi] of [[x, me.x, t.wall.x0 - 0.3, t.wall.x1 + 0.3], [y, me.y + 0.8, 0, t.wall.h + 0.2], [z, me.z, t.wall.z0 - 0.3, t.wall.z1 + 0.3]]) {
    const d = q - p || 1e-6;
    const [u, v] = [(lo - p) / d, (hi - p) / d];
    a = Math.max(a, Math.min(u, v));
    b = Math.min(b, Math.max(u, v));
  }
  return a < b;
}

interface Kind { model: Model; /** drawn from this far on, and up to that */ from: number; to: number; mesh: THREE.InstancedMesh; ids: number[]; paint: Float32Array; state: Float32Array; dents: Float32Array[]; small: boolean }

function build(scene: THREE.Object3D) {
  const root = new THREE.Group();
  const material = new THREE.ShaderMaterial({ uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide });
  const things = CITY.things.map((t, id) => {
    const [w, d, h] = SIZE[t.model];
    const place = new THREE.Matrix4().makeRotationY(t.turn).setPosition(t.x, t.y, t.z);
    const tall = t.model === "pole" ? 8.6 : t.model === "signal" ? 5.8 : Math.max(h, 1);
    return { ...t, place, own: (id * 0.618) % 1, ball: new THREE.Sphere(new THREE.Vector3(t.x, t.y + tall / 2, t.z), Math.hypot(w, d, tall) / 2 + (t.model === "signal" ? 3 : 0.6)) };
  });
  // Heavy things come twice: as they are, and plainer for when they are far away.
  const forms = [...new Set(CITY.things.map((t) => t.model))].flatMap((model) => {
    const [fine, plain] = [scene.getObjectByName(model) as THREE.Mesh, scene.getObjectByName(`${model}-far`) as THREE.Mesh | undefined];
    return plain ? [{ model, from: fine, near: 0, far: PLAIN }, { model, from: plain, near: PLAIN, far: Infinity }] : [{ model, from: fine, near: 0, far: Infinity }];
  });
  const kinds: Kind[] = forms.map(({ model, from, near, far }) => {
    const g = from.geometry.clone();
    // Stored as half millimetres.
    const packed = g.attributes.position;
    const at = new Float32Array(packed.count * 3);
    for (let i = 0; i < packed.count; i++) for (let k = 0; k < 3; k++) at[i * 3 + k] = packed.getComponent(i, k) * from.scale.x;
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    const ids = things.flatMap((t, i) => (t.model === model ? [i] : []));
    const more = (size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    const [paint, state] = [more(3), more(4)];
    g.setAttribute("aPaint", paint);
    g.setAttribute("aState", state);
    const dents = Array.from({ length: DENTS }, (_, i) => { const a = more(4); g.setAttribute(`aDent${i}`, a); return a; });
    const mesh = new THREE.InstancedMesh(g, material, ids.length);
    mesh.frustumCulled = false;
    root.add(mesh);
    return { model, from: near, to: far, mesh, ids, paint: paint.array as Float32Array, state: state.array as Float32Array, dents: dents.map((d) => d.array as Float32Array), small: Math.max(...SIZE[model]) < 1.9 };
  });
  // The dark under each of them.
  const stood = things.filter((t) => t.y === 0 && !["manhole", "drain", "shutter"].includes(t.model));
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vUv; void main() { vec2 e = smoothstep(vec2(0.0), vec2(0.17), 0.5 - abs(vUv - 0.5)); gl_FragColor = vec4(0.004, 0.003, 0.010, 0.72 * e.x * e.y); }",
  }), stood.length);
  const o = new THREE.Object3D();
  stood.forEach((t, i) => {
    const [w, d] = SIZE[t.model];
    o.position.set(t.x, 0.016, t.z);
    o.rotation.y = t.turn;
    o.scale.set(w * 1.12 + 0.18, 1, d * 1.06 + 0.18);
    o.updateMatrix();
    shade.setMatrixAt(i, o.matrix);
  });
  shade.frustumCulled = false;
  shade.renderOrder = 1;
  root.add(shade);

  const [seen, view] = [new THREE.Frustum(), new THREE.Matrix4()];
  return {
    root,
    /** Draws what this camera sees, as the fight has left it. */
    show(camera: THREE.Camera, game: GameController) {
      seen.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const cars = new Map(game.state.cars?.map((c) => [c.id, c]));
      // Only what is near enough to matter is looked at closely.
      const { x, z } = camera.position;
      const about = new Set(things.flatMap((t, i) => (Math.abs(t.x - x) < FAR && Math.abs(t.z - z) < FAR ? [i] : [])));
      for (const k of kinds) {
        let n = 0;
        for (const id of k.ids) {
          if (!about.has(id)) continue;
          const t = things[id];
          const far = t.ball.center.distanceTo(camera.position) - t.ball.radius;
          if (far < k.from || far >= k.to || far > (k.small ? NEAR : FAR) || !seen.intersectsSphere(t.ball)) continue;
          k.mesh.setMatrixAt(n, t.place);
          k.paint.set(t.paint, n * 3);
          const car = cars.get(id);
          k.state.set([car?.hurt ?? 0, car && car.alarm > 0 ? 2 : t.lit ? 1 : 0, inWay(t, camera, game) ? (isWreck(t.model) ? 3 : 2) : VEHICLES.includes(t.model) ? (isWreck(t.model) ? 1 : 0) : -2, t.own], n * 4);
          k.dents.forEach((a, i) => {
            const d = car?.dents[i];
            if (!d) return void a.fill(0, n * 4, n * 4 + 4);
            // Into the car's own space.
            const [x, z, s, c] = [d.x - t.x, d.z - t.z, Math.sin(t.turn), Math.cos(t.turn)];
            a.set([x * c - z * s, d.y, x * s + z * c, d.deep], n * 4);
          });
          n++;
        }
        k.mesh.count = n;
        k.mesh.visible = n > 0;
        if (!n) continue;
        k.mesh.instanceMatrix.needsUpdate = true;
        for (const a of ["aPaint", "aState", ...(VEHICLES.includes(k.model) ? ["aDent0", "aDent1", "aDent2"] : [])]) k.mesh.geometry.attributes[a].needsUpdate = true;
      }
    },
    dispose() {
      for (const k of kinds) { k.mesh.geometry.dispose(); k.mesh.dispose(); }
      material.dispose();
      shade.geometry.dispose();
      (shade.material as THREE.Material).dispose();
      shade.dispose();
    },
  };
}

export function Street({ game }: { game: GameController }) {
  const { scene } = useGLTF(STREET, false, false);
  const street = useMemo(() => build(scene), [scene]);
  useEffect(() => () => street.dispose(), [street]);
  useFrame(({ camera }) => {
    if (!game.state.taken) street.show(camera, game);
  });
  return (
    <>
      <primitive object={street.root} />
      <Glass game={game} />
    </>
  );
}

const BITS = 140;
/** Glass and flakes of paint that fly off a car when it is struck. */
function Glass({ game }: { game: GameController }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const next = useRef(0);
  const bits = useRef(Array.from({ length: BITS }, () => ({ at: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), turn: new THREE.Euler(), size: 0, life: 0 })));
  const o = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => game.onEvent((e) => {
    if (e.kind !== "clang") return;
    const t = CITY.things[e.id];
    const [w, d, h] = SIZE[t.model];
    const across = Math.abs(Math.sin(t.turn)) > 0.7;
    const color = new THREE.Color();
    for (let k = 0; k < (e.broke ? 70 : e.heavy ? 14 : 6); k++) {
      const i = next.current++ % BITS;
      const b = bits.current[i];
      const a = Math.random() * Math.PI * 2;
      const out = 1 + Math.random() * 3.5;
      // Every window goes at once; anything else comes off where it was struck.
      if (e.broke) b.at.set(t.x + (Math.random() - 0.5) * (across ? d * 0.7 : w), h * (0.6 + Math.random() * 0.3), t.z + (Math.random() - 0.5) * (across ? w : d * 0.7));
      else b.at.set(e.x, e.y + (Math.random() - 0.5) * 0.3, e.z);
      b.v.set(Math.cos(a) * out, 1 + Math.random() * 3.5, Math.sin(a) * out);
      b.size = 0.03 + Math.random() * (e.broke ? 0.06 : 0.04);
      b.life = 1;
      mesh.current?.setColorAt(i, e.broke ? color.setRGB(0.45, 0.62, 0.75) : color.setRGB(...t.paint));
    }
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }), [game]);
  useFrame((_, raw) => {
    if (!mesh.current) return;
    const dt = game.view.paused ? 0 : Math.min(raw, 0.05);
    bits.current.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt * 0.4;
        b.v.y -= 16 * dt;
        b.at.addScaledVector(b.v, dt);
        if (b.at.y < 0.02) {
          b.at.y = 0.02;
          b.v.set(b.v.x * 0.4, Math.abs(b.v.y) * 0.25, b.v.z * 0.4);
        }
        b.turn.x += b.v.z * dt * 5;
        b.turn.z -= b.v.x * dt * 5;
      }
      o.position.copy(b.at);
      o.rotation.copy(b.turn);
      o.scale.setScalar(Math.max(0.0001, b.size * Math.min(1, Math.max(0, b.life) * 4)));
      o.updateMatrix();
      mesh.current!.setMatrixAt(i, o.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.visible = !game.state.taken;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, BITS]} frustumCulled={false}>
      <tetrahedronGeometry args={[1, 0]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
