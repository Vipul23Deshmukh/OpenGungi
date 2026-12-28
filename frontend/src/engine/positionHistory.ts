import type { EnginePiece } from './types.ts'
import type { Player } from '../types/exhibition.ts'

/** Full repeat identity: board coordinates and tiers, reserve hands, and player to move. */
export function positionKey(pieces: readonly EnginePiece[], turn: Player): string {
  const board = pieces.filter((piece) => piece.zone === 'board')
    .map((piece) => `${piece.player}:${piece.type}:${piece.file}:${piece.rank}:${piece.stack}`).sort().join('|')
  const hands = pieces.filter((piece) => piece.zone === 'reserve')
    .map((piece) => `${piece.player}:${piece.type}`).sort().join('|')
  return `${turn}#${board}#${hands}`
}

export function recordPosition(history: Readonly<Record<string, number>>, pieces: readonly EnginePiece[], turn: Player) {
  const key = positionKey(pieces, turn)
  const count = (history[key] ?? 0) + 1
  return { history: { ...history, [key]: count }, draw: count >= 4 }
}
