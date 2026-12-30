"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, useGLTF, Sparkles } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import { Suspense, useRef } from "react";
import * as THREE from "three";
import { ModelErrorBoundary } from "./ModelErrorBoundary";

function MalevolentShrine() {
  // Use suspense and catch it properly if no scene.gltf is present, 
  // but keeping exact code as the user requested.
  const { scene } = useGLTF("/scene.gltf"); 

  return (
    // Reduced the floating so it feels heavier and more grounded
    <Float speed={1} rotationIntensity={0.05} floatIntensity={0.1}>
      <primitive 
        object={scene} 
        scale={29} 
        position={[0, -1.75, -2]} 
        rotation={[0, Math.PI, 0]}
      />
    </Float>
  );
}

// Fallback logic so the app doesn't crash completely while they fetch their model
function FallbackShrine() {
  return (
    <mesh position={[0, -1.75, -2]} scale={10}>
      <boxGeometry />
      <meshStandardMaterial color="#333" wireframe />
    </mesh>
  );
}

function CinematicCameraRig() {
  useFrame((state) => {
    // Calculate native scroll percentage (0 to 1)
    const scrollY = window.scrollY;
    const maxScroll = document.body.scrollHeight - window.innerHeight;
    const scrollOffset = maxScroll > 0 ? Math.min(scrollY / maxScroll, 1) : 0;

    // Smoothly push the camera deep into the Shrine
    const targetZ = THREE.MathUtils.lerp(14, 2, scrollOffset);
    const targetY = THREE.MathUtils.lerp(2, -1, scrollOffset);
    const targetX = THREE.MathUtils.lerp(0, 0, scrollOffset);
    
    state.camera.position.lerp(new THREE.Vector3(targetX, targetY, targetZ), 0.05);
    
    // Add a slight cinematic tilt (FOV change and LookAt)
    const targetFov = THREE.MathUtils.lerp(50, 75, scrollOffset);
    // @ts-ignore
    state.camera.fov = THREE.MathUtils.lerp(state.camera.fov, targetFov, 0.05);
    state.camera.updateProjectionMatrix();

    // Look at the core of the shrine
    state.camera.lookAt(0, -1.5, -1);
  });

  return null;
}

function FugaTransition() {
  const redAmbientRef = useRef<THREE.AmbientLight>(null);
  const redDirectionalRef = useRef<THREE.DirectionalLight>(null);
  const redPointRef = useRef<THREE.PointLight>(null);
  const firePointRef = useRef<THREE.PointLight>(null);
  const fireMeshRef = useRef<THREE.Mesh>(null);
  const fireMaterialRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state, delta) => {
    const scrollY = window.scrollY;
    const maxScroll = document.body.scrollHeight - window.innerHeight;
    const scrollOffset = maxScroll > 0 ? Math.min(scrollY / maxScroll, 1) : 0;

    const isFuga = scrollOffset > 0.85;
    const transitionSpeed = 0.05;

    // Fade out Red Cursed Energy
    if (redAmbientRef.current) redAmbientRef.current.intensity = THREE.MathUtils.lerp(redAmbientRef.current.intensity, isFuga ? 0 : 0.2, transitionSpeed);
    if (redDirectionalRef.current) redDirectionalRef.current.intensity = THREE.MathUtils.lerp(redDirectionalRef.current.intensity, isFuga ? 0 : 2, transitionSpeed);
    if (redPointRef.current) redPointRef.current.intensity = THREE.MathUtils.lerp(redPointRef.current.intensity, isFuga ? 0 : 8, transitionSpeed);

    // Ignite Fire-Orange Fuga Energy
    if (firePointRef.current) firePointRef.current.intensity = THREE.MathUtils.lerp(firePointRef.current.intensity, isFuga ? 30 : 0, transitionSpeed);

    // Dynamic WebGL Fire Core
    if (fireMeshRef.current && fireMaterialRef.current) {
      const targetScale = isFuga ? 4 : 0;
      fireMeshRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.1);
      fireMeshRef.current.rotation.y += delta * 2;
      fireMeshRef.current.rotation.x += delta;
      fireMaterialRef.current.emissiveIntensity = THREE.MathUtils.lerp(fireMaterialRef.current.emissiveIntensity, isFuga ? 5 : 0, 0.1);
    }
  });

  return (
    <>
      <ambientLight ref={redAmbientRef} intensity={0.2} color="#ff0000" />
      <directionalLight ref={redDirectionalRef} position={[5, 10, -5]} intensity={2} color="#ff3333" />
      <pointLight ref={redPointRef} position={[0, -2, 4]} intensity={8} color="#cc0000" />
      
      {/* THE FUGA BLAZE */}
      <pointLight ref={firePointRef} position={[0, -1, 0]} intensity={0} color="#ffaa00" />
      
      <Float speed={5} rotationIntensity={2} floatIntensity={2}>
        <mesh ref={fireMeshRef} position={[0, -1.2, -1]}>
          <icosahedronGeometry args={[0.5, 1]} />
          <meshStandardMaterial 
            ref={fireMaterialRef}
            color="#000000" 
            emissive="#ff3300" 
            emissiveIntensity={0}
            wireframe={true}
          />
        </mesh>
      </Float>
    </>
  );
}

export function ScrollableUI() {
  return (
    <div style={{ width: "100%", height: "300vh", position: "relative", zIndex: 20 }}>
      {/* PAGE 1: LOGIN FORM */}
      <div className="w-full h-screen flex flex-col items-center justify-center">
        <div 
          className="p-8 w-full max-w-md bg-transparent border border-red-900/50 rounded-xl pointer-events-auto shadow-[0_0_50px_rgba(220,0,0,0.15)] flex flex-col items-center backdrop-blur-[2px]"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
        >
          <h1 className="text-3xl text-red-600 font-bold tracking-widest mb-2 text-center drop-shadow-[0_0_15px_rgba(200,0,0,0.8)]">
            MALEVOLENT SHRINE
          </h1>
          <p className="text-red-800/80 text-sm tracking-widest mb-8 text-center uppercase">
            Authenticate Cursed Energy
          </p>

          <form className="w-full space-y-6" onSubmit={(e) => e.preventDefault()}>
            <div className="space-y-2">
              <label className="text-red-500 text-xs tracking-widest uppercase ml-1">Sorcerer ID (Email)</label>
              <input 
                type="email" 
                placeholder="Enter your email"
                className="w-full bg-black/80 border border-red-950 text-red-200 px-4 py-3 rounded-md focus:outline-none focus:border-red-600 focus:shadow-[0_0_15px_rgba(200,0,0,0.4)] transition-all placeholder-red-950/50"
              />
            </div>
            <div className="space-y-2">
              <label className="text-red-500 text-xs tracking-widest uppercase ml-1">Cursed Seal (Password)</label>
              <input 
                type="password" 
                placeholder="••••••••"
                className="w-full bg-black/80 border border-red-950 text-red-200 px-4 py-3 rounded-md focus:outline-none focus:border-red-600 focus:shadow-[0_0_15px_rgba(200,0,0,0.4)] transition-all placeholder-red-950/50"
              />
            </div>
            <button 
              type="submit"
              className="w-full mt-4 py-4 px-8 bg-red-950/80 hover:bg-red-800 text-red-200 font-bold tracking-widest transition-all duration-300 border border-red-800 hover:shadow-[0_0_25px_rgba(220,0,0,0.6)] rounded-md"
            >
              Enter the World
            </button>
          </form>
        </div>
        <p className="mt-8 text-red-600/50 text-xs uppercase tracking-[0.3em] animate-pulse">Scroll down to explore</p>
      </div>

      {/* PAGE 2: EMPTY TRANSITION SPACE */}
      <div className="w-full h-screen pointer-events-none" />

      {/* PAGE 3: COPYRIGHTS & ABOUT */}
      <div className="w-full h-screen flex flex-col items-center justify-end pb-24 pointer-events-auto">
        <div className="max-w-2xl text-center space-y-6 bg-black/40 p-12 rounded-2xl backdrop-blur-md border border-orange-900/50 shadow-[0_0_40px_rgba(255,100,0,0.1)]">
          <h2 className="text-4xl text-orange-500 font-bold tracking-[0.2em] mb-4 drop-shadow-[0_0_10px_rgba(255,100,0,0.8)]">■ OPEN</h2>
          <p className="text-orange-200/80 leading-relaxed font-light">
            The Cursed Codex is a highly interactive, 3D-heavy web experience inspired by the aesthetic of Jujutsu Kaisen. 
            This domain utilizes React Three Fiber, Framer Motion, and high-performance WebGL mechanics.
          </p>
          
          <div className="flex justify-center gap-8 pt-8 border-t border-orange-900/50">
            <button className="text-orange-500 hover:text-white text-xs tracking-[0.3em] font-bold uppercase transition-all duration-300">
              Developer Profile
            </button>
            <button className="text-orange-500 hover:text-white text-xs tracking-[0.3em] font-bold uppercase transition-all duration-300">
              Source Code
            </button>
          </div>
          
          <div className="pt-8">
            <p className="text-orange-900/60 text-xs tracking-widest uppercase">
              © 2026 The Cursed Codex. All rights reserved.<br/>
              Not affiliated with Gege Akutami or MAPPA.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ShrineBackground() {
  return (
    <Canvas camera={{ position: [0, 2, 14], fov: 50 }}>
      <CinematicCameraRig />
      <FugaTransition />
  
      {/* 2. Cursed Energy Embers filling the empty space */}
      {/* Red ambient dust */}
      <Sparkles count={300} scale={25} size={3} speed={0.4} opacity={0.4} color="#ff0000" />
      {/* Bright glowing sparks */}
      <Sparkles count={100} scale={30} size={5} speed={0.8} opacity={0.8} color="#ffffff" />
      
      {/* 3. The Fog */}
      <fog attach="fog" args={["#050000", 8, 25]} />
      
      <ModelErrorBoundary fallback={<FallbackShrine />}>
        <Suspense fallback={<FallbackShrine />}>
          <MalevolentShrine />
        </Suspense>
      </ModelErrorBoundary>

      {/* 4. Cinematic Post-Processing */}
      <EffectComposer disableNormalPass>
        {/* Bloom makes the red lights and white sparks actually glow */}
        <Bloom luminanceThreshold={0.2} luminanceSmoothing={0.9} intensity={1.5} mipmapBlur />
        {/* Vignette adds heavy shadows to the corners of the screen */}
        <Vignette eskil={false} offset={0.1} darkness={1.2} />
      </EffectComposer>
      
      <Environment preset="night" />
    </Canvas>
  );
}
