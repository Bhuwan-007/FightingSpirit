"use client";

import { ScrollControls, Sparkles, Environment } from "@react-three/drei";
import { Suspense } from "react";
import { MalevolentShrine } from "./MalevolentShrine";
import { ModelErrorBoundary, PlaceholderShrine } from "./ModelErrorBoundary";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";

export default function ScenePhase1() {
  return (
    <>
      {/* 3. The Fog */}
      <fog attach="fog" args={["#050000", 8, 25]} />

      {/* 2. Cursed Energy Embers filling the empty space */}
      {/* Red ambient dust */}
      <Sparkles count={300} scale={25} size={3} speed={0.4} opacity={0.4} color="#ff0000" />
      {/* Bright glowing sparks */}
      <Sparkles count={100} scale={30} size={5} speed={0.8} opacity={0.8} color="#ffffff" />

      {/* Scroll controls: 3 pages to scroll through, with damping */}
      <ScrollControls pages={3} damping={0.25}>
        <Suspense fallback={null}>
          <ModelErrorBoundary fallback={<PlaceholderShrine />}>
            <MalevolentShrine />
          </ModelErrorBoundary>
        </Suspense>
      </ScrollControls>

      <Environment preset="night" />

      {/* Cinematic Post-Processing */}
      <EffectComposer disableNormalPass>
        <Bloom 
          luminanceThreshold={0.2} 
          luminanceSmoothing={0.9} 
          intensity={1.5} 
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.1} darkness={1.2} />
      </EffectComposer>
    </>
  );
}
