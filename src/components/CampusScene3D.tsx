import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, OrbitControls } from "@react-three/drei";
import type { Mesh } from "three";

function RotatingOrbitalCore() {
  const outerRingRef = useRef<Mesh>(null);
  const innerCoreRef = useRef<Mesh>(null);

  useFrame((_, delta) => {
    if (outerRingRef.current) {
      outerRingRef.current.rotation.x += delta * 0.25;
      outerRingRef.current.rotation.y += delta * 0.4;
    }
    if (innerCoreRef.current) {
      innerCoreRef.current.rotation.y -= delta * 0.5;
    }
  });

  return (
    <Float speed={1.8} rotationIntensity={0.4} floatIntensity={0.8}>
      <group>
        <mesh ref={innerCoreRef}>
          <icosahedronGeometry args={[1.05, 1]} />
          <meshStandardMaterial
            color="#2563eb"
            roughness={0.25}
            metalness={0.6}
            wireframe
          />
        </mesh>

        <mesh ref={outerRingRef}>
          <torusGeometry args={[1.65, 0.05, 16, 80]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0284c7"
            emissiveIntensity={0.4}
            roughness={0.3}
            metalness={0.5}
          />
        </mesh>
      </group>
    </Float>
  );
}

export default function CampusScene3D() {
  return (
    <div className="h-64 w-full overflow-hidden rounded-2xl border border-white/10 bg-slate-950/70">
      <Canvas camera={{ position: [0, 0, 4.4], fov: 45 }} dpr={[1, 2]}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 5, 4]} intensity={1.4} color="#93c5fd" />
        <pointLight position={[-4, -3, 2]} intensity={0.8} color="#38bdf8" />
        <RotatingOrbitalCore />
        <OrbitControls enableZoom={false} enablePan={false} />
      </Canvas>
    </div>
  );
}