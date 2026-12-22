import type { PieceType } from '../config/pieces.ts'
import type { Direction, PieceMovementSpec } from './types.ts'

const N: Direction = [0, 1]
const S: Direction = [0, -1]
const E: Direction = [1, 0]
const W: Direction = [-1, 0]
const NE: Direction = [1, 1]
const NW: Direction = [-1, 1]
const SE: Direction = [1, -1]
const SW: Direction = [-1, -1]

const ORTHO: readonly Direction[] = [N, S, E, W]
const DIAG: readonly Direction[] = [NE, NW, SE, SW]
const ALL_8: readonly Direction[] = [...ORTHO, ...DIAG]

/**
 * Configuration-based official 2022 Advanced Gungi movement patterns.
 *
 * All directions are defined from Black's perspective (+rank = forward).
 * White (Ivory) pieces automatically rotate every direction by 180°.
 *
 * Tier scaling (official 2022 rulebook):
 * - Tier 1 (light blue): baseMaxDistance
 * - Tier 2 (blue):       baseMaxDistance + 1 (when scalesWithTier)
 * - Tier 3 (green):      baseMaxDistance + 2 (when scalesWithTier)
 * - Unlimited (red):     never scales with tier
 */
export const MOVEMENT_PATTERNS: Record<PieceType, PieceMovementSpec> = {
  // 帥 — Marshal: 1 square in all 8 directions (+1/+2 with tier)
  MARSHAL: {
    type: 'MARSHAL',
    rays: [
      { directions: ALL_8, minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 大 — General: unlimited orthogonally, 1 diagonally (+1/+2 diagonally with tier)
  GENERAL: {
    type: 'GENERAL',
    rays: [
      { directions: ORTHO, minDistance: 1, baseMaxDistance: 'unlimited', scalesWithTier: false },
      { directions: DIAG, minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 中 — Lieutenant General: unlimited diagonally, 1 orthogonally (+1/+2 orthogonally with tier)
  LIEUTENANT_GENERAL: {
    type: 'LIEUTENANT_GENERAL',
    rays: [
      { directions: DIAG, minDistance: 1, baseMaxDistance: 'unlimited', scalesWithTier: false },
      { directions: ORTHO, minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 小 — Major General: orthogonal + forward diagonals
  MAJOR_GENERAL: {
    type: 'MAJOR_GENERAL',
    rays: [
      { directions: [N, NE, NW, E, W, S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 侍 — Samurai: forward, forward diagonals, and backward
  SAMURAI: {
    type: 'SAMURAI',
    rays: [
      { directions: [N, NE, NW, S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 槍 — Lancer: 2 forward, 1 forward diagonals and backward
  LANCER: {
    type: 'LANCER',
    rays: [
      { directions: [N], minDistance: 1, baseMaxDistance: 2, scalesWithTier: true },
      { directions: [NE, NW, S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 馬 — Knight: 2 forward/back, 1 left/right
  KNIGHT: {
    type: 'KNIGHT',
    rays: [
      { directions: [N, S], minDistance: 1, baseMaxDistance: 2, scalesWithTier: true },
      { directions: [E, W], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 忍 — Ninja: 2 in all 4 diagonal directions
  NINJA: {
    type: 'NINJA',
    rays: [
      { directions: DIAG, minDistance: 1, baseMaxDistance: 2, scalesWithTier: true },
    ],
  },

  // 砦 — Fortress: forward, left/right, backward diagonals
  FORTRESS: {
    type: 'FORTRESS',
    rays: [
      { directions: [N, E, W, SE, SW], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 兵 — Soldier: 1 forward and 1 backward (scales to 2, 3)
  SOLDIER: {
    type: 'SOLDIER',
    rays: [
      { directions: [N, S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 弓 — Archer: forward & forward-diagonals jumpable (height-restricted), 1 backward
  ARCHER: {
    type: 'ARCHER',
    rays: [
      {
        directions: [N, NE, NW],
        minDistance: 1,
        baseMaxDistance: 1,
        scalesWithTier: true,
        jumpMode: 'height-restricted',
      },
      { directions: [S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 謀 — Tactician: skips 1 forward (lands on 2+; scales with tier), 1 backward
  TACTICIAN: {
    type: 'TACTICIAN',
    rays: [
      {
        directions: [N],
        minDistance: 2,
        baseMaxDistance: 2,
        scalesWithTier: true,
        jumpMode: 'unrestricted',
      },
      { directions: [S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 筒 — Musketeer: skips 1 forward (height-restricted jump), 1 backward
  MUSKETEER: {
    type: 'MUSKETEER',
    rays: [
      {
        directions: [N],
        minDistance: 2,
        baseMaxDistance: 2,
        scalesWithTier: true,
        jumpMode: 'height-restricted',
      },
      { directions: [S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },

  // 砲 — Cannon: skips 2 forward (height-restricted jump), 1 left/right/backward
  CANNON: {
    type: 'CANNON',
    rays: [
      {
        directions: [N],
        minDistance: 3,
        baseMaxDistance: 3,
        scalesWithTier: true,
        jumpMode: 'height-restricted',
      },
      { directions: [E, W, S], minDistance: 1, baseMaxDistance: 1, scalesWithTier: true },
    ],
  },
}
