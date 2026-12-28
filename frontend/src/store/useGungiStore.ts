import { create } from 'zustand'
import { formatSquare, isValidSquare } from '../config/board.ts'
import { createInitialPieces } from '../config/exhibition.ts'
import { PIECE_DEFINITIONS } from '../config/pieces.ts'
import { chooseAiAction } from '../ai/basicAi.ts'
import { positionKey, recordPosition } from '../engine/positionHistory.ts'
export { positionKey, recordPosition } from '../engine/positionHistory.ts'
import {
  executeArata,
  executeSetupPlacement,
  executeMoveAction,
  buildBoardSnapshot,
  squareKey,
  getMateResult,
  getValidArataSquares,
  getValidSetupSquares,
  getSafeMovesForPiece,
  isMarshalSafe,
  nextPlayer,
} from '../engine/movementEngine.ts'
import type { ArataSquare, MoveActionType, ValidMoveSquare } from '../engine/types.ts'
import type { CameraMode, CameraPreset, ExhibitionPiece, LogEntry, Player, SquareRef } from '../types/exhibition.ts'

export interface PendingChoice {
  pieceId: string
  file: number
  rank: number
  actions: readonly MoveActionType[]
}
export interface PendingArataChoice { pieceId: string; file: number; rank: number }

export interface GameOverState {
  winner: Player | null
  reason: string
}

interface GungiState {
  playMode: 'local' | 'ai'
  humanPlayer: Player
  phase: 'setup' | 'play'
  setupFirstPlayer: Player | null
  setupDone: Record<Player, boolean>
  pieces: ExhibitionPiece[]
  capturedPieces: ExhibitionPiece[]
  currentTurn: Player
  selectedId: string | null
  selectedReserveId: string | null
  validMoves: ValidMoveSquare[]
  validArataSquares: ArataSquare[]
  pendingChoice: PendingChoice | null
  pendingArataChoice: PendingArataChoice | null
  gameOver: GameOverState | null
  hoveredId: string | null
  hoveredSquare: SquareRef | null
  cameraPreset: CameraPreset
  cameraMode: CameraMode
  cameraResetTick: number
  showLabels: boolean
  showZones: boolean
  log: LogEntry[]
  positionHistory: Record<string, number>

  selectPiece: (id: string | null) => void
  clickSquare: (file: number, rank: number) => void
  selectReservePiece: (id: string | null) => void
  hoverPiece: (id: string | null) => void
  hoverSquare: (square: SquareRef | null) => void
  moveSelectedTo: (file: number, rank: number) => void
  deployReserveTo: (file: number, rank: number) => void
  finishSetup: () => void
  selectSetupFirstPlayer: (player: Player) => void
  stackSelectedTo: (file: number, rank: number) => void
  captureSelectedTo: (file: number, rank: number) => void
  resolvePendingChoice: (action: MoveActionType) => void
  cancelPendingChoice: () => void
  resolveArataBetrayal: (betray: boolean) => void
  resign: () => void
  setPlayMode: (mode: 'local' | 'ai') => void
  setHumanPlayer: (player: Player) => void
  performAiTurn: () => void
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
  if (state.phase !== 'play' || state.gameOver) return null
  const movingPiece = state.pieces.find((p) => p.id === pieceId)
  if (!movingPiece || movingPiece.player !== state.currentTurn) return null
  const result = executeMoveAction(state.pieces, pieceId, file, rank, action)
  if (!result) return null
  if (!result.marshalCaptured && !isMarshalSafe(result.pieces, movingPlayer(state.pieces, pieceId))) return null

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
  } else if (action === 'BETRAY') {
    text = `${playerLabel} ${def.kanji} Betrayal (返) exchanged ${result.capturedPieces.length} piece${result.capturedPieces.length === 1 ? '' : 's'} at ${sq}`
  }

  const nextCaptured =
    result.capturedPieces.length > 0
      ? [...state.capturedPieces, ...result.capturedPieces]
      : state.capturedPieces

  const mate = result.marshalCaptured ? null : getMateResult(result.pieces, nextPlayer(state.currentTurn))
  const nextTurn = nextPlayer(state.currentTurn)
  const repetition = result.marshalCaptured || mate ? null : recordPosition(state.positionHistory, result.pieces, nextTurn)
  const gameOver: GameOverState | null = result.marshalCaptured
    ? {
        winner: moving.player,
        reason: `${playerLabel} captured the enemy Marshal (帥) at ${sq}`,
      }
    : mate ?? (repetition?.draw ? { winner: null, reason: 'Draw by fourfold repetition' } : null)

  const logEntries = gameOver
    ? [makeLog(gameOver.reason), makeLog(text), ...state.log]
    : [makeLog(text), ...state.log]

  return {
    pieces: result.pieces.map((p) =>
      p.id === pieceId ? { ...p, motion: action === 'MOVE' ? 'move' : 'place' } : p,
    ),
    capturedPieces: nextCaptured,
    currentTurn: gameOver ? state.currentTurn : nextTurn,
    positionHistory: repetition?.history ?? state.positionHistory,
    selectedId: null,
    selectedReserveId: null,
    validMoves: [],
    validArataSquares: [],
    pendingChoice: null,
    gameOver,
    log: logEntries.slice(0, 8),
  }
}

function movingPlayer(pieces: readonly ExhibitionPiece[], pieceId: string): Player {
  return pieces.find((p) => p.id === pieceId)!.player
}

function isHumanTurn(state: GungiState): boolean {
  return state.phase !== 'play' || state.playMode === 'local' || state.currentTurn === state.humanPlayer
}

export const useGungiStore = create<GungiState>((set, get) => ({
  playMode: 'local',
  humanPlayer: 'black',
  phase: 'setup',
  setupFirstPlayer: null,
  setupDone: { black: false, white: false },
  pieces: createInitialPieces(),
  capturedPieces: [],
  currentTurn: 'black',
  selectedId: null,
  selectedReserveId: null,
  validMoves: [],
  validArataSquares: [],
  pendingChoice: null,
  pendingArataChoice: null,
  gameOver: null,
  hoveredId: null,
  hoveredSquare: null,
  cameraPreset: 'cinematic',
  cameraMode: 'cinematic',
  cameraResetTick: 0,
  showLabels: true,
  showZones: true,
  log: [makeLog('Black to move — Move, Tsuke, Capture, or Arata (新)')],
  positionHistory: (() => {
    return {}
  })(),

  selectPiece: (id) => {
    const state = get()
    if (state.gameOver || state.pendingChoice || state.pendingArataChoice || !isHumanTurn(state)) return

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

    // A lower 3D model can be hit before the top model of a tower.
    // Always interpret a board click as a click on the top of that square.
    const top = buildBoardSnapshot(state.pieces).get(squareKey(piece.file, piece.rank))?.topPiece
    if (!top) return
    if (top.id !== id) {
      state.selectPiece(top.id)
      return
    }

    // If a reserve piece is active and player clicks a friendly piece, try Arata stacking
    if (state.selectedReserveId && piece.player === state.currentTurn) {
      state.deployReserveTo(piece.file, piece.rank)
      return
    }
    if (state.phase === 'setup') return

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
      validMoves: nextId && state.phase === 'play' ? getSafeMovesForPiece(piece, state.pieces) : [],
      validArataSquares: [],
      pendingChoice: null,
    })
  },

  clickSquare: (file, rank) => {
    if (!isValidSquare(file, rank)) return
    const state = get()
    if (state.gameOver || state.pendingChoice || state.pendingArataChoice || !isHumanTurn(state)) return
    if (state.selectedReserveId || state.selectedId) {
      if (state.selectedReserveId || state.validMoves.some((m) => m.file === file && m.rank === rank)) {
        state.moveSelectedTo(file, rank)
        return
      }
    }
    const top = buildBoardSnapshot(state.pieces).get(squareKey(file, rank))?.topPiece
    if (top) state.selectPiece(top.id)
  },

  selectReservePiece: (id) => {
    const state = get()
    if (state.gameOver || state.pendingChoice || state.pendingArataChoice || !isHumanTurn(state)) return

    if (!id || id === state.selectedReserveId) {
      set({ selectedReserveId: null, validArataSquares: [] })
      return
    }

    const piece = state.pieces.find((p) => p.id === id && p.zone === 'reserve')
    if (!piece) return
    if (state.phase === 'setup' && state.setupDone[piece.player]) return

    if (piece.player !== state.currentTurn) {
      const label = state.currentTurn === 'black' ? 'Black' : 'Ivory'
      set({
        log: [makeLog(`It is ${label}'s turn`), ...state.log].slice(0, 8),
      })
      return
    }

    const ownOnBoard = state.pieces.some((p) => p.player === piece.player && p.zone === 'board')
    if (state.phase === 'setup' && (!state.setupFirstPlayer || state.setupDone[piece.player] || (ownOnBoard && piece.type === 'MARSHAL') || (!ownOnBoard && piece.type !== 'MARSHAL'))) return
    set({
      selectedId: null,
      validMoves: [],
      pendingChoice: null,
      selectedReserveId: id,
      validArataSquares: state.phase === 'setup'
        ? getValidSetupSquares(piece.player, state.pieces)
        : getValidArataSquares(piece.player, state.pieces),
    })
  },

  deployReserveTo: (file, rank) => {
    if (!isValidSquare(file, rank)) return
    const state = get()
    if (state.gameOver || state.pendingChoice || state.pendingArataChoice || !isHumanTurn(state) || !state.selectedReserveId) return

    const piece = state.pieces.find((p) => p.id === state.selectedReserveId)
    if (!piece || piece.player !== state.currentTurn) return

    if (state.phase === 'setup') {
      if (!state.setupFirstPlayer) return
      if (state.setupDone[piece.player]) return
      const result = executeSetupPlacement(state.pieces, piece.id, file, rank)
      if (!result) return
      const keepTurn = state.setupDone[nextPlayer(state.currentTurn)]
      set({
        pieces: result.pieces.map((p) => p.id === piece.id ? { ...p, motion: 'place' as const, heldBy: null } : p),
        currentTurn: keepTurn ? state.currentTurn : nextPlayer(state.currentTurn),
        selectedId: null,
        selectedReserveId: null,
        validMoves: [],
        validArataSquares: [],
        pendingChoice: null,
        pendingArataChoice: null,
        log: [makeLog(`${piece.player === 'black' ? 'Black' : 'Ivory'} placed ${PIECE_DEFINITIONS[piece.type].displayName} at ${formatSquare(file, rank)}`), ...state.log].slice(0, 8),
      })
      return
    }

    const result = executeArata(state.pieces, state.selectedReserveId, file, rank)
    if (!result) {
      set({
        log: [makeLog(`Cannot deploy ${PIECE_DEFINITIONS[piece.type].kanji} to ${formatSquare(file, rank)}`), ...state.log].slice(0, 8),
      })
      return
    }

    if (piece.type === 'TACTICIAN' && executeArata(state.pieces, state.selectedReserveId, file, rank, true)) {
      set({ pendingArataChoice: { pieceId: piece.id, file, rank } })
      return
    }
    if (!isMarshalSafe(result.pieces, piece.player)) return

    const def = PIECE_DEFINITIONS[piece.type]
    const playerLabel = piece.player === 'black' ? 'Black' : 'Ivory'
    const sq = formatSquare(file, rank)
    const tierSuffix = result.newTier > 1 ? ` (Tier ${result.newTier})` : ''

    const mate = getMateResult(result.pieces, nextPlayer(state.currentTurn))
    const nextTurn = nextPlayer(state.currentTurn)
    const repetition = mate ? null : recordPosition(state.positionHistory, result.pieces, nextTurn)
    set({
      pieces: result.pieces.map((p) =>
        p.id === state.selectedReserveId ? { ...p, motion: 'place' as const } : p,
      ),
      capturedPieces: [...state.capturedPieces, ...result.capturedPieces],
      currentTurn: mate || repetition?.draw ? state.currentTurn : nextTurn,
      gameOver: mate ?? (repetition?.draw ? { winner: null, reason: 'Draw by fourfold repetition' } : null),
      positionHistory: repetition?.history ?? state.positionHistory,
      selectedId: null,
      selectedReserveId: null,
      validMoves: [],
      validArataSquares: [],
      pendingChoice: null,
      pendingArataChoice: null,
      log: [
        ...(mate ? [makeLog(mate.reason)] : []),
        makeLog(`${playerLabel} Arata (新): ${def.kanji} ${def.displayName} → ${sq}${tierSuffix}`),
        ...state.log,
      ].slice(0, 8),
    })
  },

  finishSetup: () => {
    const state = get()
    if (state.phase !== 'setup' || state.gameOver || !state.setupFirstPlayer) return
    const player = state.currentTurn
    if (state.setupDone[player] || !state.pieces.some((p) => p.player === player && p.type === 'MARSHAL' && p.zone === 'board')) return
    const other = nextPlayer(player)
    if (state.setupDone[other]) {
      const key = positionKey(state.pieces, state.setupFirstPlayer)
      set({
        phase: 'play',
        currentTurn: state.setupFirstPlayer,
        setupDone: { ...state.setupDone, [player]: true },
        positionHistory: { [key]: 1 },
        selectedReserveId: null,
        selectedId: null,
        validMoves: [],
        validArataSquares: [],
        pendingChoice: null,
        pendingArataChoice: null,
        log: [makeLog(`Setup complete — ${state.setupFirstPlayer === 'black' ? 'Black' : 'Ivory'} to move`), ...state.log].slice(0, 8),
      })
    } else {
      set({
        setupDone: { ...state.setupDone, [player]: true },
        currentTurn: other,
        selectedReserveId: null,
        selectedId: null,
        validMoves: [],
        validArataSquares: [],
        pendingChoice: null,
        pendingArataChoice: null,
        log: [makeLog(`${player === 'black' ? 'Black' : 'Ivory'} is done setting up; ${other === 'black' ? 'Black' : 'Ivory'} continues`), ...state.log].slice(0, 8),
      })
    }
  },

  selectSetupFirstPlayer: (player) => {
    const state = get()
    if (state.phase !== 'setup' || state.setupFirstPlayer || state.gameOver) return
    set({ setupFirstPlayer: player, currentTurn: player, log: [makeLog(`${player === 'black' ? 'Black' : 'Ivory'} Marshal landed closer to center and moves first`), ...state.log].slice(0, 8) })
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
    if (state.gameOver || state.pendingChoice || state.pendingArataChoice || !isHumanTurn(state)) return

    // Delegate to Arata when a reserve piece is selected
    if (state.selectedReserveId) {
      state.deployReserveTo(file, rank)
      return
    }

    if (state.phase !== 'play') return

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
    if (state.gameOver || state.phase !== 'play' || !isHumanTurn(state) || !state.selectedId) return
    const patch = applyAction(state, state.selectedId, file, rank, 'STACK')
    if (patch) set(patch)
  },

  captureSelectedTo: (file, rank) => {
    const state = get()
    if (state.gameOver || state.phase !== 'play' || !isHumanTurn(state) || !state.selectedId) return
    const patch = applyAction(state, state.selectedId, file, rank, 'CAPTURE')
    if (patch) set(patch)
  },

  resolvePendingChoice: (action) => {
    const state = get()
    if (!state.pendingChoice || state.gameOver || state.phase !== 'play' || !isHumanTurn(state)) return
    const { pieceId, file, rank } = state.pendingChoice
    if (state.selectedId !== pieceId || !state.pendingChoice.actions.includes(action)) return
    const patch = applyAction(state, pieceId, file, rank, action)
    if (patch) set(patch)
  },

  resolveArataBetrayal: (betray) => {
    const state = get()
    const pending = state.pendingArataChoice
    if (!pending || state.gameOver || state.phase !== 'play' || !isHumanTurn(state)) return
    const result = executeArata(state.pieces, pending.pieceId, pending.file, pending.rank, betray)
    if (!result) return
    if (!isMarshalSafe(result.pieces, state.currentTurn)) return
    const piece = state.pieces.find((p) => p.id === pending.pieceId)!
    const def = PIECE_DEFINITIONS[piece.type]
    const playerLabel = piece.player === 'black' ? 'Black' : 'Ivory'
    const sq = formatSquare(pending.file, pending.rank)
    const mate = getMateResult(result.pieces, nextPlayer(state.currentTurn))
    const nextTurn = nextPlayer(state.currentTurn)
    const repetition = mate ? null : recordPosition(state.positionHistory, result.pieces, nextTurn)
    set({
      pieces: result.pieces.map((p) => p.id === pending.pieceId ? { ...p, motion: 'place' as const } : p),
      capturedPieces: [...state.capturedPieces, ...result.capturedPieces],
      currentTurn: mate || repetition?.draw ? state.currentTurn : nextTurn,
      gameOver: mate ?? (repetition?.draw ? { winner: null, reason: 'Draw by fourfold repetition' } : null),
      positionHistory: repetition?.history ?? state.positionHistory,
      selectedId: null,
      selectedReserveId: null,
      validMoves: [],
      validArataSquares: [],
      pendingChoice: null,
      pendingArataChoice: null,
      log: [...(mate ? [makeLog(mate.reason)] : []), makeLog(`${playerLabel} Arata: ${def.kanji} ${def.displayName} → ${sq}${betray ? ' · Betrayal (返)' : ''}`), ...state.log].slice(0, 8),
    })
  },

  resign: () => {
    const state = get()
    if (state.gameOver || !isHumanTurn(state)) return
    const winner = nextPlayer(state.currentTurn)
    const reason = `${state.currentTurn === 'black' ? 'Black' : 'Ivory'} resigned`
    set({ gameOver: { winner, reason }, selectedId: null, selectedReserveId: null, pendingChoice: null, pendingArataChoice: null, validMoves: [], validArataSquares: [], log: [makeLog(reason), ...state.log].slice(0, 8) })
  },

  setPlayMode: (playMode) => {
    const state = get()
    if (state.phase !== 'setup' || state.gameOver) return
    set({ playMode })
  },

  setHumanPlayer: (humanPlayer) => {
    const state = get()
    if (state.phase !== 'setup' || state.gameOver) return
    set({ humanPlayer })
  },

  performAiTurn: () => {
    const state = get()
    if (state.phase !== 'play' || state.gameOver || state.playMode !== 'ai' || state.currentTurn === state.humanPlayer) return
    const action = chooseAiAction(state, state.currentTurn)
    if (!action) return
    if (action.kind === 'move') {
      const patch = applyAction(state, action.pieceId, action.file, action.rank, action.moveAction)
      if (patch) set(patch)
      return
    }
    const result = executeArata(state.pieces, action.pieceId, action.file, action.rank, action.betray)
    if (!result || !isMarshalSafe(result.pieces, state.currentTurn)) return
    const nextTurn = nextPlayer(state.currentTurn)
    const mate = getMateResult(result.pieces, nextTurn)
    const repetition = mate ? null : recordPosition(state.positionHistory, result.pieces, nextTurn)
    const piece = state.pieces.find((p) => p.id === action.pieceId)!
    const playerName = piece.player === 'black' ? 'Black' : 'Ivory'
    const square = formatSquare(action.file, action.rank)
    const text = `${playerName} AI Arata: ${PIECE_DEFINITIONS[piece.type].kanji} ${PIECE_DEFINITIONS[piece.type].displayName} → ${square}${action.betray ? ' · Betrayal (返)' : ''}`
    const gameOver = mate ?? (repetition?.draw ? { winner: null, reason: 'Draw by fourfold repetition' } : null)
    set({
      pieces: result.pieces.map((p) => p.id === action.pieceId ? { ...p, motion: 'place' as const } : p),
      capturedPieces: [...state.capturedPieces, ...result.capturedPieces],
      currentTurn: gameOver ? state.currentTurn : nextTurn,
      gameOver,
      positionHistory: repetition?.history ?? state.positionHistory,
      selectedId: null,
      selectedReserveId: null,
      validMoves: [],
      validArataSquares: [],
      pendingChoice: null,
      pendingArataChoice: null,
      log: [...(gameOver ? [makeLog(gameOver.reason)] : []), makeLog(text), ...state.log].slice(0, 8),
    })
  },

  cancelPendingChoice: () => {
    if (get().gameOver) return
    set({ pendingChoice: null, pendingArataChoice: null })
  },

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
      phase: 'setup',
      playMode: get().playMode,
      humanPlayer: get().humanPlayer,
      setupFirstPlayer: null,
      setupDone: { black: false, white: false },
      capturedPieces: [],
      currentTurn: 'black',
      selectedId: null,
      selectedReserveId: null,
      validMoves: [],
      validArataSquares: [],
      pendingChoice: null,
      pendingArataChoice: null,
      gameOver: null,
      hoveredId: null,
      hoveredSquare: null,
      log: [makeLog('New match — Black sets up first')],
      positionHistory: {},
    })
  },

  toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),
  toggleZones: () => set((state) => ({ showZones: !state.showZones })),
}))
