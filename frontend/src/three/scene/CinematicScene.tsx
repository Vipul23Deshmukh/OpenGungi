import { useEffect, useMemo, useRef } from 'react'
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useGungiStore } from '../../store/useGungiStore'
import type { CameraPreset } from '../../types/exhibition'
import { GungiBoard } from '../board/GungiBoard'
import { GungiPiece } from '../pieces/GungiPiece'
import { getTabletopTexture } from '../textures'

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  cinematic: { pos: [5.4, 6.2, 8.6], target: [0, 0.15, 0] },
  top: { pos: [0, 12.2, 0.15], target: [0, 0, 0] },
  opposite: { pos: [-5.4, 6.2, -8.6], target: [0, 0.15, 0] },
}

function CameraRig() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { camera } = useThree()
  const cameraPreset = useGungiStore((s) => s.cameraPreset)
  const cameraResetTick = useGungiStore((s) => s.cameraResetTick)
  const setCameraMode = useGungiStore((s) => s.setCameraMode)

  const goalPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.cinematic.pos))
  const goalTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS.cinematic.target))
  const transitioning = useRef(true)

  useEffect(() => {
    const p = CAMERA_PRESETS[cameraPreset]
    goalPos.current.set(...p.pos)
    goalTarget.current.set(...p.target)
    transitioning.current = true
  }, [cameraPreset, cameraResetTick])

  useFrame((_, delta) => {
    const controls = controlsRef.current
    if (!controls || !transitioning.current) return

    const dt = Math.min(delta, 0.05)
    const t = 1 - Math.exp(-5.2 * dt)

    camera.position.lerp(goalPos.current, t)
    controls.target.lerp(goalTarget.current, t)
    controls.update()

    if (
      camera.position.distanceTo(goalPos.current) < 0.03 &&
      controls.target.distanceTo(goalTarget.current) < 0.02
    ) {
      transitioning.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      minDistance={3.8}
      maxDistance={18}
      maxPolarAngle={Math.PI * 0.46}
      minPolarAngle={0.06}
      onStart={() => {
        transitioning.current = false
        setCameraMode('free')
      }}
    />
  )
}

function TabletopBackdrop() {
  const texture = useMemo(() => getTabletopTexture(), [])
  return (
    <mesh position={[0, -0.49, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[52, 52]} />
      <meshStandardMaterial map={texture} roughness={0.82} metalness={0.08} />
    </mesh>
  )
}

export function CinematicScene() {
  const pieces = useGungiStore((s) => s.pieces)
  const selectPiece = useGungiStore((s) => s.selectPiece)

  return (
    <>
      <color attach="background" args={['#090706']} />
      <fog attach="fog" args={['#090706', 16, 36]} />

      {/* Procedural studio environment for realistic gold and lacquer reflections */}
      <Environment resolution={256} frames={1} environmentIntensity={0.65}>
        <Lightformer
          form="rect"
          intensity={2.4}
          position={[0, 8, 2]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[14, 6, 1]}
          color="#fff1d6"
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          position={[-9, 4, -4]}
          rotation={[0, Math.PI / 3, 0]}
          scale={[8, 4, 1]}
          color="#b8cce0"
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          position={[9, 5, 6]}
          rotation={[0, -Math.PI / 2.5, 0]}
          scale={[8, 5, 1]}
          color="#f7cf8d"
        />
      </Environment>

      {/* Cinematic three-point lighting */}
      <ambientLight intensity={0.22} color="#e8d9c5" />

      {/* Warm gallery key light */}
      <directionalLight
        position={[7.5, 11.5, 6.5]}
        intensity={2.55}
        color="#ffe8c2"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-6.5}
        shadow-camera-near={2}
        shadow-camera-far={24}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />

      {/* Cool rim light to separate dark obsidian pieces from dark wood */}
      <directionalLight position={[-8, 6.5, -7.5]} intensity={1.05} color="#a9c2e0" />

      {/* Soft warm fill light */}
      <pointLight position={[0, 5.2, 4.5]} intensity={1.1} distance={16} color="#ffdfb0" />

      <TabletopBackdrop />

      {/* Click empty space around board to deselect */}
      <mesh
        position={[0, -0.5, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        onClick={() => selectPiece(null)}
      >
        <planeGeometry args={[40, 40]} />
        <meshBasicMaterial />
      </mesh>

      <GungiBoard />

      <group name="gungi-pieces">
        {pieces
          .filter((piece) => piece.zone === 'board')
          .map((piece) => (
            <GungiPiece key={piece.id} piece={piece} />
          ))}
      </group>

      <ContactShadows
        position={[0, -0.48, 0]}
        opacity={0.62}
        scale={16}
        blur={1.8}
        far={3.5}
        color="#040302"
      />

      <CameraRig />

      <EffectComposer multisampling={4}>
        <Bloom luminanceThreshold={0.95} mipmapBlur intensity={0.28} />
        <Vignette eskil={false} offset={0.28} darkness={0.48} />
      </EffectComposer>
    </>
  )
}
