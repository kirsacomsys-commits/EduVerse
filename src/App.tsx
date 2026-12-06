import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'

function StarterNode() {
  return (
    <mesh rotation={[0.4, 0.6, 0]}>
      <boxGeometry args={[1.6, 1.6, 1.6]} />
      <meshStandardMaterial color="#38bdf8" />
    </mesh>
  )
}

export default function App() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 text-white">
      <div className="pointer-events-none absolute top-4 left-4 z-10 rounded-lg border border-white/15 bg-slate-900/80 px-4 py-2 backdrop-blur">
        <h1 className="text-lg font-bold tracking-wide text-sky-400">EduVerse</h1>
        <p className="text-xs text-slate-300">Drag to rotate • Scroll to zoom</p>
      </div>

      <Canvas camera={{ position: [0, 0, 4.5] }}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 4, 5]} intensity={1.5} />
        <StarterNode />
        <OrbitControls enableDamping />
      </Canvas>
    </div>
  )
}