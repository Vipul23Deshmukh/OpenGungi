import { Suspense, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { PIECE_DEFINITIONS, type PieceType } from '../../config/pieces'
import type { Player } from '../../types/exhibition'
import { getPieceMaterials } from '../materials'
import { PIECE_RENDER_CONFIG } from './pieceConfig'
import { ProceduralPiece } from './ProceduralPiece'

/**
 * Flip to `true` once Blender GLB models are placed in `public/models/pieces/*.glb`.
 * Keeps procedural models active with zero 404 requests until GLBs are exported.
 */
export const USE_GLB_MODELS = false

export interface PieceRendererProps {
  type: PieceType
  player: Player
  hovered?: boolean
  selected?: boolean
  scale?: number
  rotation?: [number, number, number]
  /** Optional per-instance override to test a single GLB asset */
  glbUrl?: string
}

function GlbPiece({
  url,
  player,
  scale,
}: {
  url: string
  player: Player
  scale: number
}) {
  const gltf = useGLTF(url)
  const mats = getPieceMaterials(player)

  const scene = useMemo(() => {
    const clone = gltf.scene.clone(true)
    clone.traverse((child) => {
      if ('isMesh' in child && child.isMesh) {
        child.castShadow = true
        child.receiveShadow = true
        if ('material' in child) {
          child.material = mats.body
        }
      }
    })
    return clone
  }, [gltf.scene, mats.body])

  return <primitive object={scene} scale={scale} />
}

/**
 * Reusable piece renderer supporting procedural Three.js prototypes and
 * drop-in Blender GLB replacement, plus configurable scale & rotation.
 */
export function PieceRenderer({
  type,
  player,
  hovered = false,
  selected = false,
  scale,
  rotation,
  glbUrl,
}: PieceRendererProps) {
  const cfg = PIECE_RENDER_CONFIG[type]
  const def = PIECE_DEFINITIONS[type]
  const finalScale = (scale ?? 1) * cfg.scale * def.visualScale
  const finalRotation: [number, number, number] = [
    (rotation?.[0] ?? 0) + cfg.rotationOffset[0],
    (rotation?.[1] ?? 0) + cfg.rotationOffset[1],
    (rotation?.[2] ?? 0) + cfg.rotationOffset[2],
  ]

  const targetGlb = glbUrl ?? (USE_GLB_MODELS ? cfg.glbPath : undefined)

  return (
    <group scale={finalScale} rotation={finalRotation}>
      {targetGlb ? (
        <Suspense
          fallback={
            <ProceduralPiece
              type={type}
              player={player}
              hovered={hovered}
              selected={selected}
            />
          }
        >
          <GlbPiece url={targetGlb} player={player} scale={1} />
        </Suspense>
      ) : (
        <ProceduralPiece
          type={type}
          player={player}
          hovered={hovered}
          selected={selected}
        />
      )}
    </group>
  )
}
