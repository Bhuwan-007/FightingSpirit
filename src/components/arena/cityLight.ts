// What every shader of the open city shares: the light around the player, and the air. The light itself is worked out in cityShapes.ts.
import * as THREE from "three";
import { TEXELS, TILE, WINDOW } from "./cityShapes";
import { maps } from "./cityStore";
import { NOISE, now } from "./energy";
import { air } from "./light";

const WIDE = (TILE * WINDOW).toFixed(1);
const SIDE = TEXELS * WINDOW;
const BAD = 4;
export const shared = {
  ...air, uTime: now, uFocus: { value: new THREE.Vector3() }, uGloom: { value: 0 },
  uSteady: { value: maps.steady as THREE.Texture }, uSick: { value: maps.sick as THREE.Texture },
  /** the strongest curses about: where, and how strong */
  uBad: { value: Array.from({ length: BAD }, () => new THREE.Vector4(0, 0, -500, 0)) },
  /** everyone's feet, for the dark under them */
  uFeet: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -50, 0)) },
};

export const AIR = /* glsl */ `
uniform float uTime, uGloom; uniform vec3 uFocus; uniform sampler2D uSteady, uSick; uniform vec4 uBad[${BAD}];
${NOISE}
bool hides(vec3 at) {
  vec3 ray = uFocus - cameraPosition;
  float along = dot(at - cameraPosition, ray) / dot(ray, ray);
  if (distance(at, cameraPosition) > 1.5 && (along > 0.84 || distance(at, cameraPosition + ray * max(along, 0.0)) > 1.3)) return false;
  return mod(gl_FragCoord.x + gl_FragCoord.y, 4.0) >= 1.0;
}
/** How much of what is near a strong curse has gone wrong. */
float wrong(vec3 at) {
  float w = 0.0;
  for (int i = 0; i < ${BAD}; i++) w = max(w, uBad[i].w * smoothstep(8.5, 1.0, distance(at.xz, uBad[i].xz)));
  return w;
}
float alive(float own, vec2 at) {
  float t = uTime * 0.9 + own * 61.0;
  float on = step(0.30, noise3(vec3(t, own * 40.0, 0.0))) * (0.72 + 0.28 * step(0.36, noise3(vec3(t * 9.0, own * 17.0, 2.0))));
  return on;
}
/** The light is only known around the player; further away there is just the sky. */
float known(vec2 p) { vec2 d = abs(p - uFocus.xz); return smoothstep(50.0, 42.0, max(d.x, d.y)); }
vec4 plan(vec2 p) { return texture2D(uSteady, p / ${WIDE}) * known(p); }
/** Everything that lights a spot. w is how closed in it is. */
vec4 lit(vec3 at, vec3 n, float bad) {
  vec2 p = at.xz + n.xz * 0.36;
  vec4 s = plan(p);
  vec4 k = texture2D(uSick, p / ${WIDE}) * known(p);
  float room = min(s.a, 1.0), haunt = max(s.a - 1.0, 0.0) * room;
  // Which lamp it is must not be blended with its neighbours.
  float own = texelFetch(uSick, ivec2(mod(floor(p / ${WIDE} * ${SIDE}.0), ${SIDE}.0)), 0).a;
  vec3 c = s.rgb + k.rgb * alive(own, p);
  c *= mix(exp(-max(at.y - 4.2, 0.0) * 0.55), 0.82 + 0.10 * at.y, room);
  c = c / (1.0 + 0.32 * c);
  c *= 1.0 - 0.62 * bad;
  float face = n.y > 0.5 ? 1.0 : n.y < -0.5 ? 0.62 : 0.80 + 0.13 * n.x - 0.07 * n.z;
  vec3 sky = mix(vec3(0.118, 0.126, 0.215) * (0.75 + 0.35 * n.y), vec3(0.062, 0.060, 0.092) * (1.0 - 0.35 * haunt), room);
  return vec4((c + sky) * face, s.a);
}
/** It spreads like roots, and burns at the edges. */
vec3 rot(vec3 c, vec3 at, float bad) {
  if (bad < 0.02) return c;
  float v = abs(ink3(at * 1.15 + vec3(0.0, uTime * 0.03, 0.0)) - 0.5) * 2.0;
  // Thin threads far out, thick ones where it stands.
  float w = 0.03 + bad * bad * 0.25;
  float root = smoothstep(w, w * 0.55, v);
  float hot = smoothstep(w + 0.035, w, v) * (1.0 - root) * (0.5 + 0.5 * sin(uTime * 2.0 + at.x * 3.0 + at.z * 2.0));
  return mix(c, vec3(0.006, 0.003, 0.012), root * 0.93) + vec3(0.20, 0.03, 0.36) * hot * bad;
}
vec3 haze(vec3 c, vec3 world) {
  float d = distance(world, cameraPosition);
  c = mix(c, vec3(0.030, 0.026, 0.052), 1.0 - exp(-max(d - 11.0, 0.0) * 0.030));
  return c * (1.0 - 0.30 * uGloom);
}`;
export const VERTEX = /* glsl */ `
attribute float aLook; attribute vec3 color;
varying vec2 vUv; varying vec3 vAt; varying vec3 vWorld; varying vec3 vN; varying float vLook; varying vec3 vTint;
void main() {
  vUv = uv; vAt = position; vN = normal; vLook = aLook; vTint = color;
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}`;
