// What the air of a map and a burning technique do to everything in the picture: how dark the night is, the cold
// light behind people, and up to two flames that light bodies, walls and the road, with the fighters' shadows in them.
import * as THREE from "three";

// One pixel without a value (a normal of no length, say) is spread over the whole picture by the glow. Every material
// ends with this piece of three's shader, so it is caught here.
THREE.ShaderChunk.colorspace_fragment += `
if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
gl_FragColor.rgb = clamp(gl_FragColor.rgb, 0.0, 60.0);`;

export const LAMPS = 2;
/** Shared by every shader that uses LAMP_GLSL. */
export const air = {
  /** multiplies painted colours: white by day */
  uNight: { value: new THREE.Color(1, 1, 1) },
  /** an edge of light on people, from behind the picture */
  uRim: { value: new THREE.Color(0, 0, 0) },
  uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3(0, -50, 0)) },
  /** colour times strength; black is out */
  uHeat: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
  /** where the fighters stand, for the shadows they throw */
  uBody: { value: [new THREE.Vector3(0, -50, 0), new THREE.Vector3(0, -50, 0)] },
};

export function setNight(night: string | null, rim = "#000000", bright = 1) {
  air.uNight.value.set(night ?? "#ffffff");
  air.uRim.value.set(rim).multiplyScalar(bright);
}

export const LAMP_GLSL = /* glsl */ `
uniform vec3 uLamp[${LAMPS}];
uniform vec3 uHeat[${LAMPS}];
uniform vec3 uBody[2];
uniform vec3 uNight;
float reachOf(vec3 to) { return 1.0 / (1.0 + dot(to, to) * 0.13); }
/** 0 behind a fighter, seen from the lamp. */
float unshaded(vec3 at, vec3 lamp) {
  float s = 1.0;
  for (int k = 0; k < 2; k++) {
    // Closest approach to the upright line through the body, as seen from above.
    vec2 ray = lamp.xz - at.xz;
    float t = clamp(dot(uBody[k].xz - at.xz, ray) / max(dot(ray, ray), 0.001), 0.0, 1.0);
    vec3 p = mix(at, lamp, t);
    float high = p.y - uBody[k].y;
    float wide = 0.26 * smoothstep(1.95, 1.5, high) * step(-0.1, high);
    if (t > 0.02 && t < 0.96) s = min(s, smoothstep(wide, wide + 0.06 + 0.25 * t, distance(p.xz, uBody[k].xz)));
  }
  return s;
}
/** Light from the flames on a flat surface. */
vec3 lampsOn(vec3 at, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    if (uHeat[i].r + uHeat[i].g + uHeat[i].b < 0.01) continue;
    vec3 to = uLamp[i] - at;
    sum += uHeat[i] * reachOf(to) * (0.25 + 0.75 * max(0.0, dot(n, normalize(to)))) * unshaded(at, uLamp[i]);
  }
  return sum;
}
/** The flames mirrored in something wet: the closer the mirrored line of sight passes, the brighter. */
vec3 lampsIn(vec3 at, vec3 d, float blur) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec3 to = uLamp[i] - at;
    float t = max(0.0, dot(to, d));
    float off = length(to - d * t);
    sum += uHeat[i] * exp(-off * blur) * step(0.01, t);
  }
  return sum;
}
`;

/** How fast the rain falls: 1 is real time, near 0 hangs it in the air. */
export const weather = { pace: 1 };
