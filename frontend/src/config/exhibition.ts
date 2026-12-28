import type { PieceType } from './pieces'
import type { ExhibitionPiece, Player } from '../types/exhibition'

export const PIECE_INVENTORY: Readonly<Record<PieceType, number>> = {
  MARSHAL: 1,
  GENERAL: 1,
  LIEUTENANT_GENERAL: 1,
  MAJOR_GENERAL: 2,
  SAMURAI: 2,
  LANCER: 3,
  KNIGHT: 2,
  NINJA: 2,
  FORTRESS: 2,
  SOLDIER: 4,
  CANNON: 1,
  ARCHER: 2,
  MUSKETEER: 1,
  TACTICIAN: 1,
}

function buildReserve(player: Player): ExhibitionPiece[] {
  const rotation = player === 'white' ? 0 : Math.PI
  const pieces: ExhibitionPiece[] = []
  for (const [type, count] of Object.entries(PIECE_INVENTORY) as [PieceType, number][]) {
    for (let index = 0; index < count; index++) pieces.push({
      id: `${player}-reserve-${type.toLowerCase()}-${index}`,
      type, player, zone: 'reserve', file: -1, rank: -1, stack: 0,
      slot: pieces.length, heldBy: player, rotation, motion: 'place',
    })
  }
  return pieces
}

export function createInitialPieces(): ExhibitionPiece[] {
  return [...buildReserve('black'), ...buildReserve('white')]
}
