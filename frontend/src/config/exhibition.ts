import type { PieceType } from './pieces'
import type { ExhibitionPiece, Player } from '../types/exhibition'

interface PlacementSpec {
  type: PieceType
  file: number
  rank: number
}

/**
 * Curated ceremonial exhibition arrangement showcasing all 14 unique
 * Gungi piece prototypes for both Black (ranks 1–3) and Ivory (ranks 7–9).
 * Positions are purely visual — no game rules are enforced.
 */
const BLACK_LAYOUT: PlacementSpec[] = [
  // Rank 1 (index 0) — Command back row
  { type: 'FORTRESS', file: 0, rank: 0 },
  { type: 'CANNON', file: 1, rank: 0 },
  { type: 'LIEUTENANT_GENERAL', file: 2, rank: 0 },
  { type: 'GENERAL', file: 3, rank: 0 },
  { type: 'MARSHAL', file: 4, rank: 0 },
  { type: 'TACTICIAN', file: 5, rank: 0 },
  { type: 'MAJOR_GENERAL', file: 6, rank: 0 },
  { type: 'MUSKETEER', file: 7, rank: 0 },
  { type: 'FORTRESS', file: 8, rank: 0 },

  // Rank 2 (index 1) — Elite flanks & specialists
  { type: 'KNIGHT', file: 1, rank: 1 },
  { type: 'ARCHER', file: 2, rank: 1 },
  { type: 'SAMURAI', file: 4, rank: 1 },
  { type: 'NINJA', file: 6, rank: 1 },
  { type: 'LANCER', file: 7, rank: 1 },

  // Rank 3 (index 2) — Vanguard soldiers
  { type: 'SOLDIER', file: 0, rank: 2 },
  { type: 'SOLDIER', file: 2, rank: 2 },
  { type: 'SOLDIER', file: 4, rank: 2 },
  { type: 'SOLDIER', file: 6, rank: 2 },
  { type: 'SOLDIER', file: 8, rank: 2 },
]

function buildSide(player: Player): ExhibitionPiece[] {
  const isWhite = player === 'white'
  const rotation = isWhite ? 0 : Math.PI

  return BLACK_LAYOUT.map((spec, index) => {
    const file = isWhite ? 8 - spec.file : spec.file
    const rank = isWhite ? 8 - spec.rank : spec.rank

    return {
      id: `${player}-${spec.type.toLowerCase()}-${index}`,
      type: spec.type,
      player,
      zone: 'board',
      file,
      rank,
      stack: 0,
      slot: index,
      heldBy: null,
      rotation,
      motion: 'settle',
    }
  })
}

const RESERVE_TYPES: PieceType[] = [
  'MAJOR_GENERAL',
  'SAMURAI',
  'LANCER',
  'LANCER',
  'KNIGHT',
  'NINJA',
  'ARCHER',
]

function buildReserve(player: Player): ExhibitionPiece[] {
  const rotation = player === 'white' ? 0 : Math.PI
  return RESERVE_TYPES.map((type, index) => ({
    id: `${player}-reserve-${type.toLowerCase()}-${index}`,
    type,
    player,
    zone: 'reserve',
    file: -1,
    rank: -1,
    stack: 0,
    slot: index,
    heldBy: player,
    rotation,
    motion: 'place',
  }))
}

export function createInitialPieces(): ExhibitionPiece[] {
  return [
    ...buildSide('black'),
    ...buildSide('white'),
    ...buildReserve('black'),
    ...buildReserve('white'),
  ]
}
