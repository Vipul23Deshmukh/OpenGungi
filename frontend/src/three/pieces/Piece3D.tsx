import { useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import type { PieceType } from '../../config/pieces'
import type { Player } from '../../types/exhibition'
import { getTierElevation, MAX_STACK_HEIGHT } from './pieceConfig'
import { PieceRenderer } from './PieceRenderer'

export interface Piece3DProps {
  type: PieceType
  player: Player
  position: [number, number, number]
  /** 0-based stack tier (supports up to 3 stacked pieces: 0, 1, 2) */
  stackTier?: number
  rotationY?: number
  scale?: number
  hovered?: boolean
  selected?: boolean
  animate?: boolean
  /** When true, piece smoothly descends from above on first mount (Arata deployment) */
  dropIn?: boolean
  onClick?: (e: ThreeEvent<MouseEvent>) => void
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void
}

/**
 * Reusable 3D Gungi piece component with smooth arc motion, selection/hover
 * elevation, pulsing gold ring, and 3-tier stacking elevation.
 */
export function Piece3D({
  type,
  player,
  position,
  stackTier = 0,
  rotationY = 0,
  scale = 1,
  hovered = false,
  selected = false,
  animate = true,
  dropIn = false,
  onClick,
  onPointerOver,
  onPointerOut,
}: Piece3DProps) {
  const groupRef = useRef<THREE.Group>(null)
  const ringRef = useRef<THREE.Mesh>(null)

  const clampedTier = Math.max(0, Math.min(MAX_STACK_HEIGHT - 1, stackTier))
  const [tx, baseY, tz] = position
  const ty = baseY + getTierElevation(clampedTier)

  const animRef = useRef({
    x: tx,
    y: dropIn ? ty + 1.35 : ty,
    z: tz,
    travelDist: 0,
    initialized: false,
  })

  useFrame((state, delta) => {
    const g = groupRef.current
    if (!g) return

    const a = animRef.current
    if (!animate || !a.initialized) {
      a.x = tx
      a.y = dropIn ? ty + 1.35 : ty
      a.z = tz
      a.initialized = true
      g.position.set(a.x, a.y, a.z)
      return
    }

    const dt = Math.min(delta, 0.05)
    const dist = Math.hypot(tx - a.x, tz - a.z)

    if (dist > 0.01 && a.travelDist === 0) {
      a.travelDist = dist
    }

    const t = 1 - Math.exp(-9.5 * dt)
    a.x = THREE.MathUtils.lerp(a.x, tx, t)
    a.z = THREE.MathUtils.lerp(a.z, tz, t)

    let arcLift = 0
    if (a.travelDist > 0.02) {
      const remaining = Math.hypot(tx - a.x, tz - a.z)
      const progress = THREE.MathUtils.clamp(1 - remaining / a.travelDist, 0, 1)
      arcLift = Math.sin(progress * Math.PI) * Math.min(0.85, 0.25 + a.travelDist * 0.14)
      if (remaining < 0.008) a.travelDist = 0
    }

    const hoverLift = selected ? 0.11 : hovered ? 0.045 : 0
    a.y = THREE.MathUtils.lerp(a.y, ty + hoverLift + arcLift, 1 - Math.exp(-12 * dt))
    g.position.set(a.x, a.y, a.z)

    if (ringRef.current && (selected || hovered)) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 3.8) * 0.045
      ringRef.current.scale.setScalar(pulse)
    }
  })

  return (
    <group
      ref={groupRef}
      rotation={[0, rotationY, 0]}
      onClick={onClick}
      onPointerOver={onPointerOver}
      onPointerOut={onPointerOut}
    >
      <PieceRenderer
        type={type}
        player={player}
        hovered={hovered}
        selected={selected}
        scale={scale}
      />

      {(selected || hovered) && (
        <mesh
          ref={ringRef}
          position={[0, selected ? -0.085 : 0.006, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.31, selected ? 0.365 : 0.345, 36]} />
          <meshBasicMaterial
            color={selected ? '#f2cf7e' : '#d6b265'}
            transparent
            opacity={selected ? 0.92 : 0.48}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  )
}
