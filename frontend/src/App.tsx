import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Hud } from './components/Hud'
import { CinematicScene } from './three/scene/CinematicScene'

export function App() {
  return (
    <ErrorBoundary>
      <main className="relative h-screen w-screen overflow-hidden bg-[#090706]">
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          camera={{ position: [5.4, 6.2, 8.6], fov: 36, near: 0.1, far: 80 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
        >
          <CinematicScene />
        </Canvas>
        <Hud />
      </main>
    </ErrorBoundary>
  )
}

export default App
