import type { PieceType } from '../config/pieces'

export type Player = 'black' | 'white'
export type Zone = 'board' | 'reserve' | 'captured'
export type PieceMotion = 'settle' | 'move' | 'place'
export type CameraPreset = 'cinematic' | 'top' | 'opposite'
export type CameraMode = CameraPreset | 'free'

export interface ExhibitionPiece {
  id: string
  type: PieceType
  player: Player
  zone: Zone
  file: number
  rank: number
  stack: number
  slot: number
  heldBy: Player | null
  rotation: number
  motion: PieceMotion
}

export interface LogEntry {
  id: string
  text: string
}

export interface SquareRef {
  file: number
  rank: number
}
