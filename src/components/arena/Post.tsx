"use client";

// The last touch on a night picture: light that spills over its edges, cold shadows, dark corners, and the single
// two-tone frame when a great blow lands.
import { EffectComposer } from "@react-three/postprocessing";
import { useFrame } from "@react-three/fiber";
import { BlendFunction, BloomEffect, Effect } from "postprocessing";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { jolt } from "./energy";

/** Driven by whatever is happening in the fight. */
export const lens = { strike: 0, fringe: 0, dark: 0 };

const FRAGMENT = /* glsl */ `
uniform float strike, fringe, dark, seed;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 d = uv - 0.5;
  vec3 c = inputColor.rgb;
  if (fringe > 0.001) {
    // Colours pull apart towards the corners.
    vec3 mid = texture2D(inputBuffer, uv).rgb;
    c.r += texture2D(inputBuffer, uv - d * fringe).r - mid.r;
    c.b += texture2D(inputBuffer, uv + d * fringe).b - mid.b;
    c = max(c, 0.0);
  }
  // Bright colours bend towards white instead of being cut off.
  vec3 over = max(c - 0.72, 0.0);
  c = min(c, 0.72) + 0.28 * (1.0 - exp(-over / 0.28));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, c * vec3(0.78, 1.03, 1.08), 1.0 - smoothstep(0.0, 0.35, l));
  c *= 1.0 - (0.75 + dark) * dot(d, d) * 1.1;
  c *= 1.0 - dark * 0.35;
  c += (fract(sin(dot(uv * 713.0 + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012 * (0.4 + sqrt(l));
  vec3 two = mix(vec3(0.004, 0.006, 0.01), vec3(1.0, 0.87, 0.66), smoothstep(0.50, 0.53, l));
  outputColor = vec4(mix(c, two, strike), inputColor.a);
}`;

class Grade extends Effect {
  constructor() {
    super("Grade", FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map(["strike", "fringe", "dark", "seed"].map((k) => [k, new THREE.Uniform(0)])),
    });
  }
  follow(time: number) {
    for (const k of ["strike", "fringe", "dark"] as const) this.uniforms.get(k)!.value = Math.min(1, lens[k] + jolt[k]);
    this.uniforms.get("seed")!.value = Math.floor(time * 24) % 97;
  }
}

export default function Post() {
  const bloom = useMemo(() => new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.35, intensity: 0.95, radius: 0.72 }), []);
  const grade = useMemo(() => new Grade(), []);
  useEffect(() => () => {
    Object.assign(lens, { strike: 0, fringe: 0, dark: 0 });
    bloom.dispose();
    grade.dispose();
  }, [bloom, grade]);
  useFrame(({ clock }) => grade.follow(clock.elapsedTime));
  return (
    <EffectComposer multisampling={4}>
      <primitive object={bloom} />
      <primitive object={grade} />
    </EffectComposer>
  );
}
