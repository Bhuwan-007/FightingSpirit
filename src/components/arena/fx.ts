// Plays a player-made look: one instanced mesh of flat cel-shaded pieces per layer, and the world a domain brings with it.
import * as THREE from "three";
import { ends, place, POINTS, type Layer, type Look, type Moment, type Placed, type Scene, type Spot, type World } from "@/game/look";
import { ARENA_RADIUS } from "@/game/sim";
import { picture } from "./shapes";

const VERTEX = /* glsl */ `
attribute float alpha;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = uv;
  vAlpha = alpha;
  gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
/** Swaps the picture's stand-in colours for the player's. */
const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec3 tint, shade, ink;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vAlpha;
  if (a < 0.02) discard;
  vec3 k = t.rgb / max(t.a, 0.001);
  float white = min(k.r, min(k.g, k.b));
  k -= white;
  gl_FragColor = vec4(tint * k.r + shade * k.g + ink * k.b + white, a);
  #include <colorspace_fragment>
}`;

const INK = "#1b1222";
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const [M, P, S, Q, R, RIGHT, UP] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
const ORIGIN: Spot = { x: 0, y: 0, z: 0 };

class Sheet {
  readonly mesh: THREE.InstancedMesh;
  private alpha: THREE.InstancedBufferAttribute;
  private wide: number;

  constructor(readonly l: Layer) {
    const { canvas, wide } = picture(l);
    this.wide = wide;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.NoColorSpace;
    map.premultiplyAlpha = true;
    map.anisotropy = 4;
    const g = new THREE.PlaneGeometry(1, 1);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(l.count), 1);
    g.setAttribute("alpha", this.alpha);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, tint: { value: new THREE.Color(l.color) }, shade: { value: new THREE.Color(l.shade) }, ink: { value: new THREE.Color(l.glow ? l.shade : INK) } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }), l.count);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = l.lie === "ground" ? 2 : 4;
    this.mesh.count = 0;
  }

  draw(age: number | null, at: Scene, loops: boolean, camera: THREE.Camera) {
    let n = 0;
    if (age !== null) for (let i = 0; i < this.l.count; i++) {
      const p = place(this.l, i, age, at, loops);
      if (!p || p.alpha <= 0.02 || p.size <= 0) continue;
      this.turn(p, i, age, at, camera);
      this.mesh.setMatrixAt(n, M.compose(P.set(p.x, p.y, p.z), Q, S.set(p.size * this.wide, p.size, 1)));
      this.alpha.setX(n++, p.alpha);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.alpha.needsUpdate = true;
  }

  private turn(p: Placed, i: number, age: number, at: Scene, camera: THREE.Camera) {
    const l = this.l;
    if (l.lie === "ground") {
      Q.setFromAxisAngle(Y, p.roll).multiply(FLAT);
      return;
    }
    let roll = p.roll;
    if (l.lie === "upright") Q.setFromAxisAngle(Y, p.turn);
    else {
      Q.copy(camera.quaternion);
      if (at.way && l.at === "path" && l.motion !== "shoot" && (l.shape === "chain" || POINTS.has(l.shape))) {
        // Lies along the bend it belongs to.
        const u = (i + 0.5) / l.count, [a, b] = [at.way.at(u - 0.01), at.way.at(u + 0.01)];
        P.set(b.x - a.x, 0, b.z - a.z);
        roll = Math.atan2(-P.dot(RIGHT.setFromMatrixColumn(camera.matrixWorld, 0)), P.dot(UP.setFromMatrixColumn(camera.matrixWorld, 1)));
      }
      if (POINTS.has(l.shape) && (l.motion === "shoot" || ((l.motion === "burst" || l.motion === "gather") && l.count > 1))) {
        // Points the way it flies, as seen on the screen.
        const next = place(l, i, age + 0.02, at, false);
        if (next) {
          const way = l.motion === "gather" ? -1 : 1;
          P.set(next.x - p.x, next.y - p.y, next.z - p.z).multiplyScalar(way);
          roll = Math.atan2(-P.dot(RIGHT.setFromMatrixColumn(camera.matrixWorld, 0)), P.dot(UP.setFromMatrixColumn(camera.matrixWorld, 1))) + age * l.spin * 6.28;
        }
      }
    }
    Q.multiply(R.setFromAxisAngle(Z, roll));
  }

  dispose() {
    this.mesh.geometry.dispose();
    const m = this.mesh.material as THREE.ShaderMaterial;
    (m.uniforms.map.value as THREE.Texture).dispose();
    m.dispose();
    this.mesh.dispose();
  }
}

const SKY = /* glsl */ `
uniform sampler2D map;
uniform vec3 sky, glow, ink;
uniform float cover, time, marked;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float a = atan(d.x, d.z) / 6.2832 + 0.5;
  // Pours down from the top with a torn edge.
  float edge = 0.06 * sin(a * 40.0) + 0.05 * sin(a * 94.0 + 1.0);
  if (d.y < 1.15 - cover * 1.75 + edge) discard;
  float h = clamp(d.y * 1.6 + 0.12, 0.0, 1.0);
  float bands = floor((h + 0.05 * sin(a * 25.0 + time * 0.3)) * 6.0) / 6.0;
  vec3 c = mix(glow, sky, smoothstep(0.0, 0.62, bands));
  // Speed lines rising from the horizon.
  c = mix(c, sky * 0.45, step(0.965, fract(a * 72.0)) * (1.0 - h) * 0.8);
  if (marked > 0.5) {
    float row = floor((d.y - 0.03) / 0.3);
    vec2 cell = vec2(a * 9.0 + row * 0.5 + time * 0.012 * (mod(row, 2.0) < 0.5 ? 1.0 : -1.0), (d.y - 0.03) / 0.3);
    vec2 uv = (fract(cell) - 0.5) * vec2(1.25, 1.35) + 0.5;
    if (d.y > 0.03 && d.y < 0.92 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
      vec4 t = texture2D(map, uv);
      c = mix(c, mix(glow * 1.25, sky * 0.5, t.b / max(t.a, 0.001)), t.a * 0.6);
    }
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const FLOOR = /* glsl */ `
uniform vec3 floorColor, glow;
uniform float cover, time;
varying vec3 vDir;
void main() {
  float r = length(vDir.xz) / ${ARENA_RADIUS.toFixed(1)};
  float a = atan(vDir.x, vDir.z);
  if (r > cover * 1.3 + 0.03 * sin(a * 17.0)) discard;
  float ring = step(0.97, fract(r * 5.0 - time * 0.12)) + step(0.985, fract(a * 3.8197)) * step(0.2, r);
  gl_FragColor = vec4(mix(floorColor, glow, min(1.0, ring) * 0.55), 0.86);
  #include <colorspace_fragment>
}`;
const WORLD_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** The place a domain puts everyone in: it swallows the sky and the floor until it breaks. */
class Domain {
  readonly group = new THREE.Group();
  private u;
  constructor(w: World, mark: Layer | undefined) {
    const map = mark ? new THREE.CanvasTexture(picture(mark).canvas) : null;
    if (map) map.premultiplyAlpha = true;
    this.u = {
      map: { value: map }, marked: { value: map ? 1 : 0 }, sky: { value: new THREE.Color(w.sky) }, glow: { value: new THREE.Color(w.glow) }, ink: { value: new THREE.Color(INK) },
      floorColor: { value: new THREE.Color(w.floor) }, cover: { value: 0 }, time: { value: 0 },
    };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(14.5, 48, 32), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: WORLD_VERTEX, fragmentShader: SKY, side: THREE.BackSide }));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14.4, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: WORLD_VERTEX, fragmentShader: FLOOR, transparent: true, depthWrite: false }));
    floor.position.y = 0.035;
    floor.renderOrder = 1;
    this.group.add(dome, floor);
    this.group.visible = false;
  }
  update(on: boolean, dt: number) {
    this.u.cover.value = Math.max(0, Math.min(1, this.u.cover.value + dt * (on ? 1.3 : -2)));
    this.u.time.value += dt;
    this.group.visible = this.u.cover.value > 0;
  }
  dispose() {
    this.u.map.value?.dispose();
    for (const m of this.group.children as THREE.Mesh[]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

export class LookPlayer {
  readonly group = new THREE.Group();
  private sheets: Sheet[];
  private domain: Domain | null;
  private ages: Record<Moment, number | null> = { start: null, land: null, during: null };
  private spots: Record<Moment, Spot> = { start: ORIGIN, land: ORIGIN, during: ORIGIN };
  private linger = 0;
  private last: Record<"start" | "land", number>;

  private way: Scene["way"] = null;

  /** `step`: which step of a chain this plays, from 0. The first one also brings the world. */
  constructor(look: Look, step = 0) {
    const layers = look.layers.filter((l) => !l.step || l.step === step + 1);
    this.sheets = layers.map((l) => new Sheet(l));
    this.domain = look.world && step === 0 ? new Domain(look.world, look.layers[look.world.mark]) : null;
    const last = (when: Moment) => Math.max(0, ...layers.filter((l) => l.when === when).map(ends));
    this.last = { start: last("start"), land: last("land") };
    // Later layers are drawn over earlier ones.
    this.sheets.forEach((s, i) => (s.mesh.renderOrder += i * 0.05));
    this.group.add(...this.sheets.map((s) => s.mesh));
    if (this.domain) this.group.add(this.domain.group);
  }

  /** Used: the opening layers play towards where it is going to land. */
  begin(target: Spot, way: Scene["way"] = null) {
    this.way = way;
    this.ages.start = 0;
    this.spots.start = this.spots.during = { ...target };
    this.linger = 2.5;
  }
  land(at: Spot, until?: number) {
    if (this.way && until !== undefined) this.way.until = until;
    this.ages.land = 0;
    this.spots.land = this.spots.during = { ...at };
    this.linger = 2.5;
  }
  stop() {
    this.ages = { start: null, land: null, during: null };
    this.linger = 0;
  }

  /** `coming`: used but not landed yet. `running`: its lasting effect is on. */
  update(dt: number, coming: boolean, running: boolean, me: Spot, foe: Spot, camera: THREE.Camera) {
    this.ages.during = running ? (this.ages.during ?? 0) + dt : null;
    for (const when of ["start", "land"] as const) {
      const age = this.ages[when];
      if (age !== null) this.ages[when] = age + dt > this.last[when] + (when === "start" && this.way ? this.way.from + this.way.run : 0) ? null : age + dt;
    }
    if (!coming && !running) this.linger -= dt;
    this.domain?.update(coming || running || this.linger > 0, dt);
    for (const s of this.sheets) s.draw(this.ages[s.l.when], { me, foe, target: this.spots[s.l.when], way: s.l.when === "start" ? this.way : null }, s.l.when === "during", camera);
  }

  show(on: boolean) {
    this.group.visible = on;
  }

  dispose() {
    for (const s of this.sheets) s.dispose();
    this.domain?.dispose();
  }
}
