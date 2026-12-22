export const BOARD_SIZE = 9

export const FILES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] as const
export const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const

export const TILE_SIZE = 0.78
export const TILE_GAP = 0.045
export const TILE_PITCH = TILE_SIZE + TILE_GAP
export const GRID_SPAN = BOARD_SIZE * TILE_PITCH - TILE_GAP

export const FRAME_PADDING = 0.62
export const BOARD_OUTER_SIZE = GRID_SPAN + FRAME_PADDING * 2
export const BOARD_HEIGHT = 0.34
export const BOARD_TOP_Y = 0
export const TILE_SURFACE_Y = 0.012
export const TILE_THICKNESS = 0.045
export const STACK_STEP_Y = 0.14

export const PIECE_BASE_RADIUS_MAX = 0.33

export type Territory = 'black' | 'central' | 'white'

export function getTerritory(rank: number): Territory {
  if (rank <= 2) return 'black'
  if (rank <= 5) return 'central'
  return 'white'
}

export function squareToWorld(file: number, rank: number): [number, number, number] {
  const x = (file - 4) * TILE_PITCH
  const z = (4 - rank) * TILE_PITCH
  return [x, TILE_SURFACE_Y, z]
}

export function formatSquare(file: number, rank: number): string {
  const fileLabel = FILES[file] ?? '?'
  const rankLabel = RANKS[rank] ?? '?'
  return `${fileLabel}${rankLabel}`
}

export function isValidSquare(file: number, rank: number): boolean {
  return file >= 0 && file < BOARD_SIZE && rank >= 0 && rank < BOARD_SIZE
}
