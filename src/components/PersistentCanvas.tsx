"use client";

import { Canvas } from "@react-three/fiber";
import ScenePhase1 from "./Phase1/ScenePhase1";

export default function PersistentCanvas() {
  return (
    <div className="fixed inset-0 w-full h-full pointer-events-none z-0">
      <Canvas>
        <ScenePhase1 />
      </Canvas>
    </div>
  );
}
