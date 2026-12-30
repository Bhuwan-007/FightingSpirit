"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { useScroll } from "@react-three/drei";
import * as THREE from "three";

interface Props {
  children: ReactNode;
  fallback: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ModelErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false
  };

  public static getDerivedStateFromError(_: Error): State {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Model Error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

// Fallback when /screen.gltf is missing
export function PlaceholderShrine() {
  const scroll = useScroll();
  const cameraRig = React.useRef<THREE.Group>(null);
  const shrineLightRef = React.useRef<THREE.PointLight>(null);
  const fugaLightRef = React.useRef<THREE.PointLight>(null);
  const fugaArrowRef = React.useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (!scroll) return;
    const offset = scroll.offset;

    if (cameraRig.current) {
      cameraRig.current.position.z = THREE.MathUtils.lerp(14, -10, offset);
    }

    const transitionProgress = Math.max(0, (offset - 0.85) / 0.15);

    if (shrineLightRef.current) {
      shrineLightRef.current.intensity = THREE.MathUtils.lerp(10, 0, transitionProgress);
    }
    if (fugaLightRef.current) {
      fugaLightRef.current.intensity = THREE.MathUtils.lerp(0, 20, transitionProgress);
    }
    if (fugaArrowRef.current) {
      fugaArrowRef.current.scale.setScalar(THREE.MathUtils.lerp(0, 1, transitionProgress));
      fugaArrowRef.current.rotation.y += delta * 2;
    }
  });

  return (
    <>
      <group ref={cameraRig}>
        <perspectiveCamera makeDefault fov={50} position={[0, 0, 0]} />
      </group>

      <ambientLight color="#3a0000" intensity={0.5} />
      <pointLight ref={shrineLightRef} color="#ff0000" position={[0, 5, 2]} distance={50} intensity={10} />
      <pointLight ref={fugaLightRef} color="#ff4500" position={[0, 0, -10]} distance={30} intensity={0} />

      {/* Fallback Geometry for Malevolent Shrine */}
      <mesh position={[0, 0, -2]} scale={5}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#333" wireframe />
      </mesh>
      {/* Floating text to notify user */}
      <mesh position={[0, 3, -2]}>
        <planeGeometry args={[10, 2]} />
        <meshBasicMaterial color="red" wireframe />
      </mesh>

      <mesh ref={fugaArrowRef} position={[0, 1, -12]} scale={0} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.5, 4, 16]} />
        <meshStandardMaterial color="#ff4500" emissive="#ff4500" emissiveIntensity={5} toneMapped={false} />
      </mesh>
    </>
  );
}
