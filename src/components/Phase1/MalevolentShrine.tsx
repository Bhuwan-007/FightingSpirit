"use client";

import { useFrame } from "@react-three/fiber";
import { useScroll, useGLTF, Float } from "@react-three/drei";
import { useRef } from "react";
import * as THREE from "three";

export function MalevolentShrine() {
  const scroll = useScroll();
  const cameraRig = useRef<THREE.Group>(null);
  const shrineLightRef = useRef<THREE.PointLight>(null);
  const fugaLightRef = useRef<THREE.PointLight>(null);
  const fugaArrowRef = useRef<THREE.Mesh>(null);

  // Uncomment the line below when you add your 'scene.gltf' to the public/ folder!
  // const { scene } = useGLTF("/scene.gltf");
  
  // Temporary placeholder scene to prevent 404 crashes
  const scene = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: "#333", wireframe: true })
  );
  scene.add(box);

  useFrame((state, delta) => {
    if (!scroll) return;
    const offset = scroll.offset;

    // 1. Camera physically pushes through the shrine
    if (cameraRig.current) {
      cameraRig.current.position.z = THREE.MathUtils.lerp(14, -10, offset);
    }

    // 2. Fuga Transition at 100% (offset > 0.85)
    const transitionProgress = Math.max(0, (offset - 0.85) / 0.15); 

    if (shrineLightRef.current) {
      shrineLightRef.current.intensity = THREE.MathUtils.lerp(8, 0, transitionProgress);
    }
    if (fugaLightRef.current) {
      fugaLightRef.current.intensity = THREE.MathUtils.lerp(0, 15, transitionProgress);
    }
    if (fugaArrowRef.current) {
      fugaArrowRef.current.scale.setScalar(THREE.MathUtils.lerp(0, 1, transitionProgress));
      fugaArrowRef.current.rotation.y += delta * 2;
    }
  });

  return (
    <>
      <group ref={cameraRig}>
        <perspectiveCamera makeDefault fov={50} position={[0, 2, 0]} />
      </group>

      {/* 1. Base Lighting */}
      <ambientLight color="#ff0000" intensity={0.2} />
      <directionalLight position={[5, 10, -5]} intensity={2} color="#ff3333" />
      <pointLight ref={shrineLightRef} position={[0, -2, 4]} intensity={8} color="#cc0000" />

      {/* Fuga Lighting (Fire Orange) */}
      <pointLight ref={fugaLightRef} color="#ff4500" position={[0, 0, -10]} distance={30} intensity={0} />

      {/* Malevolent Shrine Model with Float (Heavier, grounded feel) */}
      <Float speed={1} rotationIntensity={0.05} floatIntensity={0.1}>
        <primitive 
          object={scene} 
          scale={29} 
          position={[0, -1.75, -2]} 
          rotation={[0, Math.PI, 0]} 
        />
      </Float>

      {/* Fuga Arrow Placeholder Model */}
      <mesh ref={fugaArrowRef} position={[0, 1, -12]} scale={0} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.5, 4, 16]} />
        <meshStandardMaterial color="#ff4500" emissive="#ff4500" emissiveIntensity={5} toneMapped={false} />
      </mesh>
    </>
  );
}

// Preload if available
// if (typeof window !== "undefined") {
//   useGLTF.preload("/scene.gltf");
// }
