import { PIECE_DEFINITIONS, type PieceType } from '../../config/pieces'

export const MAX_STACK_HEIGHT = 3

/**
 * Per-tier vertical offset so stacked pieces seat cleanly one atop another
 * up to the maximum Gungi stack height of 3.
 */
export const TIER_OFFSETS: readonly [number, number, number] = [0, 0.145, 0.29]

export interface PieceRenderConfig {
  id: PieceType
  scale: number
  rotationOffset: [number, number, number]
  /** Vertical height contribution when another piece rests on top */
  stackFootprint: number
  /** Whether the piece uses an octagonal carved wooden base */
  octagonalBase: boolean
  /** Base radius matching the piece silhouette */
  baseRadius: number
  /** Future Blender GLB asset path */
  glbPath: string
}

/**
 * Central 3D rendering configuration layered over PIECE_DEFINITIONS
 * without modifying src/config/pieces.ts.
 */
export const PIECE_RENDER_CONFIG: Record<PieceType, PieceRenderConfig> = {
  MARSHAL: {
    id: 'MARSHAL',
    scale: 1.06,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.24,
    octagonalBase: true,
    baseRadius: 0.26,
    glbPath: PIECE_DEFINITIONS.MARSHAL.assetPath,
  },
  GENERAL: {
    id: 'GENERAL',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.26,
    octagonalBase: true,
    baseRadius: 0.285,
    glbPath: PIECE_DEFINITIONS.GENERAL.assetPath,
  },
  LIEUTENANT_GENERAL: {
    id: 'LIEUTENANT_GENERAL',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.22,
    octagonalBase: false,
    baseRadius: 0.24,
    glbPath: PIECE_DEFINITIONS.LIEUTENANT_GENERAL.assetPath,
  },
  MAJOR_GENERAL: {
    id: 'MAJOR_GENERAL',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.22,
    octagonalBase: false,
    baseRadius: 0.24,
    glbPath: PIECE_DEFINITIONS.MAJOR_GENERAL.assetPath,
  },
  SAMURAI: {
    id: 'SAMURAI',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.22,
    octagonalBase: true,
    baseRadius: 0.24,
    glbPath: PIECE_DEFINITIONS.SAMURAI.assetPath,
  },
  LANCER: {
    id: 'LANCER',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.18,
    octagonalBase: false,
    baseRadius: 0.2,
    glbPath: PIECE_DEFINITIONS.LANCER.assetPath,
  },
  KNIGHT: {
    id: 'KNIGHT',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.21,
    octagonalBase: false,
    baseRadius: 0.23,
    glbPath: PIECE_DEFINITIONS.KNIGHT.assetPath,
  },
  NINJA: {
    id: 'NINJA',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.26,
    octagonalBase: true,
    baseRadius: 0.285,
    glbPath: PIECE_DEFINITIONS.NINJA.assetPath,
  },
  FORTRESS: {
    id: 'FORTRESS',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.27,
    octagonalBase: true,
    baseRadius: 0.28,
    glbPath: PIECE_DEFINITIONS.FORTRESS.assetPath,
  },
  SOLDIER: {
    id: 'SOLDIER',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.2,
    octagonalBase: true,
    baseRadius: 0.215,
    glbPath: PIECE_DEFINITIONS.SOLDIER.assetPath,
  },
  ARCHER: {
    id: 'ARCHER',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.2,
    octagonalBase: false,
    baseRadius: 0.22,
    glbPath: PIECE_DEFINITIONS.ARCHER.assetPath,
  },
  TACTICIAN: {
    id: 'TACTICIAN',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.22,
    octagonalBase: false,
    baseRadius: 0.24,
    glbPath: PIECE_DEFINITIONS.TACTICIAN.assetPath,
  },
  MUSKETEER: {
    id: 'MUSKETEER',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.2,
    octagonalBase: false,
    baseRadius: 0.215,
    glbPath: PIECE_DEFINITIONS.MUSKETEER.assetPath,
  },
  CANNON: {
    id: 'CANNON',
    scale: 1.0,
    rotationOffset: [0, 0, 0],
    stackFootprint: 0.25,
    octagonalBase: false,
    baseRadius: 0.265,
    glbPath: PIECE_DEFINITIONS.CANNON.assetPath,
  },
}

export function getTierElevation(tier: number): number {
  const clamped = Math.max(0, Math.min(MAX_STACK_HEIGHT - 1, Math.floor(tier)))
  return TIER_OFFSETS[clamped]
}
