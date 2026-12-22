import { create } from 'zustand'
import { formatSquare, isValidSquare } from '../config/board'
import { createInitialPieces } from '../config/exhibition'
import { PIECE_DEFINITIONS } from '../config/pieces'
import {
  executeArata,
  executeMoveAction,
  getValidArataSquares,
  getValidMovesById,
  nextPlayer,
} from '../engine/movementEngine'
import type { ArataSquare, MoveActionType, ValidMoveSquare } from '../engine/types'
import type { CameraMode, CameraPreset, ExhibitionPiece, LogEntry, Player, SquareRef } from '../types/exhibition'

export interface PendingChoice {
  pieceId: string
  file: number
  rank: number
  actions: readonly MoveActionType[]
}

export interface GameOverState {
  winner: Player
  reason: string
}

interface GungiState {
  pieces: ExhibitionPiece[]
  capturedPieces: ExhibitionPiece[]
  currentTurn: Player
  selectedId: string | null
  selectedReserveId: string | null
  validMoves: ValidMoveSquare[]
  validArataSquares: ArataSquare[]
  pendingChoice: PendingChoice | null
  gameOver: GameOverState | null
  hoveredId: string | null
  hoveredSquare: SquareRef | null
  cameraPreset: CameraPreset
  cameraMode: CameraMode
  cameraResetTick: number
  showLabels: boolean
  showZones: boolean
  log: LogEntry[]

  selectPiece: (id: string | null) => void
  selectReservePiece: (id: string | null) => void
  hoverPiece: (id: string | null) => void
  hoverSquare: (square: SquareRef | null) => void
  moveSelectedTo: (file: number, rank: number) => void
  deployReserveTo: (file: number, rank: number) => void
  stackSelectedTo: (file: number, rank: number) => void
  captureSelectedTo: (file: number, rank: number) => void
  resolvePendingChoice: (action: MoveActionType) => void
  cancelPendingChoice: () => void
  setCameraPreset: (preset: CameraPreset) => void
  setCameraMode: (mode: CameraMode) => void
  resetCamera: () => void
  resetBoard: () => void
  toggleLabels: () => void
  toggleZones: () => void
}

function makeLog(text: string): LogEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
  }
}

function applyAction(
  state: GungiState,
  pieceId: string,
  file: number,
  rank: number,
  action: MoveActionType,
): Partial<GungiState> | null {
  const result = executeMoveAction(state.pieces, pieceId, file, rank, action)
  if (!result) return null

  const moving = state.pieces.find((p) => p.id === pieceId)!
  const def = PIECE_DEFINITIONS[moving.type]
  const playerLabel = moving.player === 'black' ? 'Black' : 'Ivory'
  const sq = formatSquare(file, rank)

  let text = `${playerLabel} ${def.kanji} ${def.displayName} → ${sq}`
  if (action === 'STACK') {
    text = `${playerLabel} ${def.kanji} Tsuke onto ${sq} (Tier ${result.newTier})`
  } else if (action === 'CAPTURE') {
    const capCount = result.capturedPieces.length
    text = `${playerLabel} ${def.kanji} captured ${capCount} piece${capCount === 1 ? '' : 's'} at ${sq} (Tier ${result.newTier})`
  }

  const nextCaptured =
    result.capturedPieces.length > 0
      ? [...state.capturedPieces, ...result.capturedPieces]
      : state.capturedPieces

  const gameOver: GameOverState | null = result.marshalCaptured
    ? {
        winner: moving.player,
        reason: `${playerLabel} captured the enemy Marshal (帥) at ${sq}`,
      }
    : null

  const logEntries = gameOver
    ? [makeLog(gameOver.reason), makeLog(text), ...state.log]
    : [makeLog(text), ...state.log]

  return {
    pieces: result.pieces.map((p) =>
      p.id === pieceId ? { ...p, motion: action === 'MOVE' ? 'move' : 'place' } : p,
    ),
    capturedPieces: nextCaptured,
    currentTurn: gameOver ? state.currentTurn : nextPlayer(state.currentTurn),
    selectedId: null,
    selectedReserveId: null,
    validMoves: [],
    validArataSquares: [],
    pendingChoice: null,
    gameOver,
    log: logEntries.slice(0, 8),
  }
}

export const useGungiStore = create<GungiState>((set, get) => ({
  pieces: createInitialPieces(),
  capturedPieces: [],
  currentTurn: 'black',
  selectedId: null,
  selectedReserveId: null,
  validMoves: [],
  validArataSquares: [],
  pendingChoice: null,
  gameOver: null,
  hoveredId: null,
  hoveredSquare: null,
  cameraPreset: 'cinematic',
  cameraMode: 'cinematic',
  cameraResetTick: 0,
  showLabels: true,
  showZones: true,
  log: [makeLog('Black to move — Move, Tsuke, Capture, or Arata (新)')],

  selectPiece: (id) => {
    const state = get()
    if (state.gameOver) return

    if (id === null) {
      set({
        selectedId: null,
        selectedReserveId: null,
        validMoves: [],
        validArataSquares: [],
        pendingChoice: null,
      })
      return
    }

    const piece = state.pieces.find((p) => p.id === id)
    if (!piece || piece.zone !== 'board') return

    // If a reserve piece is active and player clicks a friendly piece, try Arata stacking
    if (state.selectedReserveId && piece.player === state.currentTurn) {
      state.deployReserveTo(piece.file, piece.rank)
      return
    }

    // If a board piece is selected and player clicks another square's piece, attempt move/stack/capture
    if (state.selectedId && state.selectedId !== id) {
      const canTarget = state.validMoves.some((m) => m.file === piece.file && m.rank === piece.rank)
      if (canTarget) {
        state.moveSelectedTo(piece.file, piece.rank)
        return
      }
    }

    // Enforce active turn ownership when selecting a piece to move
    if (piece.player !== state.currentTurn) {
      const label = state.currentTurn === 'black' ? 'Black' : 'Ivory'
      set({
        log: [makeLog(`It is ${label}'s turn`), ...state.log].slice(0, 8),
      })
      return
    }

    const nextId = id === state.selectedId ? null : id
    set({
      selectedId: nextId,
      selectedReserveId: null,
      validMoves: nextId ? getValidMovesById(nextId, state.pieces) : [],
      validArataSquares: [],
      pendingChoice: null,
    })
  },

  selectReservePiece: (id) => {
    const state = get()
    if (state.gameOver) return

    if (!id || id === state.selectedReserveId) {
      set({ selectedReserveId: null, validArataSquares: [] })
      return
    }

    const piece = state.pieces.find((p) => p.id === id && p.zone === 'reserve')
    if (!piece) return

    if (piece.player !== state.currentTurn) {
      const label = state.currentTurn === 'black' ? 'Black' : 'Ivory'
      set({
        log: [makeLog(`It is ${label}'s turn`), ...state.log].slice(0, 8),
      })
      return
    }

    set({
      selectedId: null,
      validMoves: [],
      pendingChoice: null,
      selectedReserveId: id,
      validArataSquares: getValidArataSquares(piece.player, state.pieces),
    })
  },

  deployReserveTo: (file, rank) => {
    if (!isValidSquare(file, rank)) return
    const state = get()
    if (state.gameOver || !state.selectedReserveId) return

    const piece = state.pieces.find((p) => p.id === state.selectedReserveId)
    if (!piece || piece.player !== state.currentTurn) return

    const result = executeArata(state.pieces, state.selectedReserveId, file, rank)
    if (!result) {
      set({
        log: [makeLog(`Cannot deploy ${PIECE_DEFINITIONS[piece.type].kanji} to ${formatSquare(file, rank)}`), ...state.log].slice(0, 8),
      })
      return
    }

    const def = PIECE_DEFINITIONS[piece.type]
    const playerLabel = piece.player === 'black' ? 'Black' : 'Ivory'
    const sq = formatSquare(file, rank)
    const tierSuffix = result.newTier > 1 ? ` (Tier ${result.newTier})` : ''

    set({
      pieces: result.pieces.map((p) =>
        p.id === state.selectedReserveId ? { ...p, motion: 'place' as const } : p,
      ),
      currentTurn: nextPlayer(state.currentTurn),
      selectedId: null,
      selectedReserveId: null,
      validMoves: [],
      validArataSquares: [],
      pendingChoice: null,
      log: [
        makeLog(`${playerLabel} Arata (新): ${def.kanji} ${def.displayName} → ${sq}${tierSuffix}`),
        ...state.log,
      ].slice(0, 8),
    })
  },

  hoverPiece: (id) => {
    if (get().hoveredId !== id) set({ hoveredId: id })
  },

  hoverSquare: (square) => {
    const prev = get().hoveredSquare
    if (prev?.file === square?.file && prev?.rank === square?.rank) return
    set({ hoveredSquare: square })
  },

  moveSelectedTo: (file, rank) => {
    if (!isValidSquare(file, rank)) return
    const state = get()
    if (state.gameOver) return

    // Delegate to Arata when a reserve piece is selected
    if (state.selectedReserveId) {
      state.deployReserveTo(file, rank)
      return
    }

    if (!state.selectedId) return
    const piece = state.pieces.find((p) => p.id === state.selectedId)
    if (!piece) return
    if (piece.file === file && piece.rank === rank) {
      set({ selectedId: null, validMoves: [], pendingChoice: null })
      return
    }

    const target = state.validMoves.find((m) => m.file === file && m.rank === rank)
    if (!target) {
      const def = PIECE_DEFINITIONS[piece.type]
      set({
        log: [makeLog(`${def.kanji} ${def.displayName} cannot move to ${formatSquare(file, rank)}`), ...state.log].slice(0, 8),
      })
      return
    }

    if (target.actions.length > 1) {
      set({
        pendingChoice: {
          pieceId: state.selectedId,
          file,
          rank,
          actions: target.actions,
        },
      })
      return
    }

    const patch = applyAction(state, state.selectedId, file, rank, target.actions[0])
    if (patch) set(patch)
  },

  stackSelectedTo: (file, rank) => {
    const state = get()
    if (state.gameOver || !state.selectedId) return
    const patch = applyAction(state, state.selectedId, file, rank, 'STACK')
    if (patch) set(patch)
  },

  captureSelectedTo: (file, rank) => {
    const state = get()
    if (state.gameOver || !state.selectedId) return
    const patch = applyAction(state, state.selectedId, file, rank, 'CAPTURE')
    if (patch) set(patch)
  },

  resolvePendingChoice: (action) => {
    const state = get()
    if (!state.pendingChoice || state.gameOver) return
    const { pieceId, file, rank } = state.pendingChoice
    const patch = applyAction(state, pieceId, file, rank, action)
    if (patch) set(patch)
  },

  cancelPendingChoice: () => set({ pendingChoice: null }),

  setCameraPreset: (preset) => {
    set((state) => ({
      cameraPreset: preset,
      cameraMode: preset,
      cameraResetTick: state.cameraResetTick + 1,
    }))
  },

  setCameraMode: (mode) => {
    if (get().cameraMode !== mode) set({ cameraMode: mode })
  },

  resetCamera: () => {
    set((state) => ({
      cameraPreset: 'cinematic',
      cameraMode: 'cinematic',
      cameraResetTick: state.cameraResetTick + 1,
    }))
  },

  resetBoard: () => {
    set({
      pieces: createInitialPieces(),
      capturedPieces: [],
      currentTurn: 'black',
      selectedId: null,
      selectedReserveId: null,
      validMoves: [],
      validArataSquares: [],
      pendingChoice: null,
      gameOver: null,
      hoveredId: null,
      log: [makeLog('Board reset — Black to move')],
    })
  },

  toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),
  toggleZones: () => set((state) => ({ showZones: !state.showZones })),
}))
