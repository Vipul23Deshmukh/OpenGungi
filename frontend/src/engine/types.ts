import type { PieceType } from '../config/pieces'
import type { Player } from '../types/exhibition'

export type PieceTier = 1 | 2 | 3

/**
 * Relative direction vector from Black's perspective:
 * - df: -1 left (toward A), +1 right (toward I)
 * - dr: +1 forward (toward rank 9), -1 backward (toward rank 1)
 *
 * White (Ivory) orientation rotates both components by 180°: (-df, -dr).
 */
export type Direction = readonly [df: number, dr: number]

export interface MovementRay {
  /** Base direction vectors from Black's perspective */
  directions: readonly Direction[]
  /** Minimum landing distance at Tier 1 (1 for normal steps, 2+ for leaping starts) */
  minDistance: number
  /** Maximum distance at Tier 1 (`'unlimited'` for red infinite rays) */
  baseMaxDistance: number | 'unlimited'
  /** Whether Tier 2 adds +1 and Tier 3 adds +2 to max distance */
  scalesWithTier: boolean
  /**
   * Whether the ray can jump over intervening pieces.
   * When `'height-restricted'`, pieces taller than the moving piece's tier block the jump
   * (used by Archer, Musketeer, and Cannon).
   * When `'unrestricted'`, the piece leaps over intervening squares regardless of height
   * (used for Tactician's forward jump pattern).
   */
  jumpMode?: 'none' | 'height-restricted' | 'unrestricted'
}

export interface PieceMovementSpec {
  type: PieceType
  rays: readonly MovementRay[]
}

export interface EnginePiece {
  id: string
  type: PieceType
  player: Player
  zone: 'board' | 'reserve' | 'captured'
  file: number
  rank: number
  stack: number
}

export interface SquareStackInfo {
  pieces: EnginePiece[]
  topPiece: EnginePiece
  /** Tower height on this square (1–3) */
  height: PieceTier
}

export type MoveActionType = 'MOVE' | 'STACK' | 'BETRAY' | 'CAPTURE' | 'ARATA'

export interface ArataSquare {
  file: number
  rank: number
  /** Existing tower height before placement (0 = empty, 1 or 2 = friendly tower) */
  targetHeight: 0 | 1 | 2
  action: 'ARATA'
}

export interface ArataResult<T extends EnginePiece = EnginePiece> {
  pieces: T[]
  action: 'ARATA'
  newTier: PieceTier
  deployedPiece: T
  capturedPieces: T[]
}

export interface ValidMoveSquare {
  file: number
  rank: number
  distance: number
  /** True when at least one occupied square was jumped over along the path */
  jumped: boolean
  /** Allowed actions on this destination square */
  actions: readonly MoveActionType[]
  /** Destination tower height before moving (0 if empty, 1–3 if occupied) */
  targetHeight: 0 | PieceTier
}

export interface MoveResult<T extends EnginePiece = EnginePiece> {
  pieces: T[]
  capturedPieces: T[]
  action: MoveActionType
  newTier: PieceTier
  marshalCaptured: boolean
  winner: Player | null
}
