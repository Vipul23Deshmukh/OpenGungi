import type { Player } from '../types/exhibition.ts'
import type { EnginePiece, MoveActionType } from '../engine/types.ts'
import { recordPosition } from '../engine/positionHistory.ts'
import {
  buildBoardSnapshot,
  executeArata,
  executeMoveAction,
  getMateResult,
  getSafeMovesForPiece,
  getValidArataSquares,
  isMarshalSafe,
} from '../engine/movementEngine.ts'

export interface AiGameState {
  pieces: readonly EnginePiece[]
  currentTurn: Player
  phase: 'setup' | 'play'
  gameOver: unknown | null
  positionHistory?: Readonly<Record<string, number>>
}

export type AiAction =
  | { kind: 'move'; pieceId: string; file: number; rank: number; moveAction: Exclude<MoveActionType, 'ARATA'> }
  | { kind: 'arata'; pieceId: string; file: number; rank: number; betray: boolean }

export interface SimulatedPosition {
  pieces: EnginePiece[]
  turn: Player
  winner: Player | null
  terminal: boolean
  draw: boolean
  positionHistory: Readonly<Record<string, number>>
}
export interface AiSearchResult {
  action: AiAction | null
  nodesVisited: number
  elapsedMs: number
  rootActionsEvaluated: number
  rootEvaluationComplete: boolean
  rootCandidatesSelected: number
  rootCandidatesSearched: number
  completedDepth: number
  completed: boolean
  cutoffReason: 'node-limit' | 'time-limit' | 'candidate-limit' | 'node-and-candidate-limits' | null
}

export interface AiSearchOptions {
  maxDepth?: number
  maxNodes?: number
  timeBudgetMs?: number
  maxRootActions?: number
  maxReplyActions?: number
}

const MAX_DEPTH = 3
const MAX_NODES = 192
const MAX_ROOT_ACTIONS = 96
const MAX_REPLY_ACTIONS = 96
const MATE_SCORE = 1_000_000

const now = () => globalThis.performance?.now?.() ?? Date.now()

const MATERIAL: Record<EnginePiece['type'], number> = {
  MARSHAL: 10000,
  GENERAL: 9,
  LIEUTENANT_GENERAL: 8,
  MAJOR_GENERAL: 6,
  SAMURAI: 5,
  LANCER: 4,
  KNIGHT: 4,
  NINJA: 4,
  FORTRESS: 4,
  SOLDIER: 2,
  CANNON: 6,
  ARCHER: 5,
  MUSKETEER: 5,
  TACTICIAN: 5,
}

const opponent = (player: Player): Player => player === 'black' ? 'white' : 'black'

/** Legal candidates are always sourced from the engine's move and Arata APIs. */
export function getAiCandidates(state: AiGameState, player: Player = state.currentTurn): AiAction[] {
  if (state.gameOver || state.phase !== 'play') return []
  const candidates: AiAction[] = []
  for (const piece of state.pieces) {
    if (piece.player !== player || piece.zone !== 'board') continue
    for (const move of getSafeMovesForPiece(piece, state.pieces)) {
      for (const action of move.actions) {
        if (action === 'ARATA') continue
        const result = executeMoveAction(state.pieces, piece.id, move.file, move.rank, action)
        if (!result || (!result.marshalCaptured && !isMarshalSafe(result.pieces, player))) continue
        candidates.push({ kind: 'move', pieceId: piece.id, file: move.file, rank: move.rank, moveAction: action })
      }
    }
  }
  const hasReserve = state.pieces.some((piece) => piece.player === player && piece.zone === 'reserve')
  const arataSquares = hasReserve ? getValidArataSquares(player, state.pieces) : []
  const snapshot = arataSquares.length ? buildBoardSnapshot(state.pieces) : null
  const seenReserveTypes = new Set<EnginePiece['type']>()
  for (const piece of state.pieces) {
    if (piece.player !== player || piece.zone !== 'reserve') continue
    // Same-color reserve pieces of one type produce equivalent legal continuations.
    if (seenReserveTypes.has(piece.type)) continue
    seenReserveTypes.add(piece.type)
    for (const square of arataSquares) {
      const hasEnemy = snapshot?.get(`${square.file},${square.rank}`)?.pieces.some((target) => target.player !== player) ?? false
      const betrayalChoices = piece.type === 'TACTICIAN' && hasEnemy ? [false, true] : [false]
      for (const betray of betrayalChoices) {
        const result = executeArata(state.pieces, piece.id, square.file, square.rank, betray)
        if (!result || (!result.capturedPieces.length && betray) || !isMarshalSafe(result.pieces, player)) continue
        candidates.push({ kind: 'arata', pieceId: piece.id, file: square.file, rank: square.rank, betray })
      }
    }
  }
  return candidates
}

export function simulateAiAction(state: AiGameState, action: AiAction): SimulatedPosition | null {
  const movingPlayer = state.currentTurn
  const result = action.kind === 'move'
    ? executeMoveAction(state.pieces, action.pieceId, action.file, action.rank, action.moveAction)
    : executeArata(state.pieces, action.pieceId, action.file, action.rank, action.betray)
  if (!result) return null
  const marshalCaptured = result.capturedPieces.some((piece) => piece.type === 'MARSHAL' && piece.player !== movingPlayer)
  if (!marshalCaptured && !isMarshalSafe(result.pieces, movingPlayer)) return null
  const next = opponent(movingPlayer)
  if (marshalCaptured) return { pieces: result.pieces, turn: next, winner: movingPlayer, terminal: true, draw: false, positionHistory: state.positionHistory ?? {} }
  const repeated = recordPosition(state.positionHistory ?? {}, result.pieces, next)
  if (repeated.draw) {
    const mate = getMateResult(result.pieces, next)
    if (mate) return { pieces: result.pieces, turn: next, winner: mate.winner, terminal: true, draw: false, positionHistory: repeated.history }
    return { pieces: result.pieces, turn: next, winner: null, terminal: true, draw: true, positionHistory: repeated.history }
  }
  return { pieces: result.pieces, turn: next, winner: null, terminal: false, draw: false, positionHistory: repeated.history }
}

interface PositionMetrics {
  mobility: number
  controlled: Set<string>
  captures: Set<string>
  arata: number
  reserveFlexibility: number
  betrayal: number
  marshalEscapes: number
  mobileTowers: number
}

function mobilityAndSpecials(pieces: readonly EnginePiece[], player: Player, snapshot = buildBoardSnapshot(pieces)): PositionMetrics {
  let mobility = 0
  let betrayal = 0
  let marshalEscapes = 0
  const controlled = new Set<string>()
  const captures = new Set<string>()
  const movablePieceIds = new Set<string>()
  for (const piece of pieces) {
    if (piece.player !== player || piece.zone !== 'board') continue
    for (const move of getSafeMovesForPiece(piece, pieces)) {
      mobility += move.actions.length
      controlled.add(`${move.file},${move.rank}`)
      movablePieceIds.add(piece.id)
      if (move.actions.includes('CAPTURE')) captures.add(`${move.file},${move.rank}`)
      if (piece.type === 'MARSHAL') marshalEscapes++
      if (move.actions.includes('BETRAY')) betrayal++
    }
  }
  let mobileTowers = 0
  for (const tower of snapshot.values()) {
    if (tower.height > 1 && tower.topPiece.player === player && movablePieceIds.has(tower.topPiece.id)) mobileTowers++
  }
  const reserves = pieces.filter((piece) => piece.player === player && piece.zone === 'reserve').length
  const arataSquares = reserves ? getValidArataSquares(player, pieces) : []
  const arata = Math.min(30, arataSquares.length * Math.min(reserves, 3))
  const reserveFlexibility = new Set(pieces.filter((piece) => piece.player === player && piece.zone === 'reserve').map((piece) => piece.type)).size
  if (reserves && pieces.some((piece) => piece.player === player && piece.zone === 'reserve' && piece.type === 'TACTICIAN')) {
    // A legal betrayal deployment is counted only when the engine accepts the exchange.
    for (const square of arataSquares) {
      if (!snapshot.get(`${square.file},${square.rank}`)?.pieces.some((target) => target.player !== player)) continue
      const tactician = pieces.find((piece) => piece.player === player && piece.zone === 'reserve' && piece.type === 'TACTICIAN')!
      if (executeArata(pieces, tactician.id, square.file, square.rank, true)?.capturedPieces.length) betrayal++
    }
  }
  return { mobility: Math.min(mobility, 100), controlled, captures, arata, reserveFlexibility, betrayal, marshalEscapes, mobileTowers }
}

export function evaluateAiPosition(pieces: readonly EnginePiece[], perspective: Player): number {
  let score = 0
  const heights = new Map<string, EnginePiece[]>()
  for (const piece of pieces) {
    if (piece.zone === 'captured') continue
    const sign = piece.player === perspective ? 1 : -1
    score += sign * MATERIAL[piece.type]
    if (piece.zone === 'board') {
      const key = `${piece.file},${piece.rank}`
      const tower = heights.get(key) ?? []
      tower.push(piece)
      heights.set(key, tower)
    }
  }
  for (const tower of heights.values()) {
    const friendly = tower.every((piece) => piece.player === tower[0].player)
    if (friendly && tower.length > 1) score += (tower[0].player === perspective ? 1 : -1) * (tower.length - 1) * 2.5
  }
  const snapshot = buildBoardSnapshot(pieces)
  const metrics = {
    black: mobilityAndSpecials(pieces, 'black', snapshot),
    white: mobilityAndSpecials(pieces, 'white', snapshot),
  }
  for (const player of ['black', 'white'] as const) {
    const sign = player === perspective ? 1 : -1
    const options = metrics[player]
    const marshalSafe = isMarshalSafe(pieces, player)
    score += sign * (marshalSafe ? 0 : -80)
    score += sign * Math.min(options.marshalEscapes, 4) * 0.7
    score += sign * (options.mobility * 0.08 + options.controlled.size * 0.07 + options.captures.size * 0.12)
    score += sign * (options.arata * 0.035 + Math.max(0, options.reserveFlexibility - 1) * 0.2 + options.betrayal * 0.8)
    score += sign * options.mobileTowers * 1

    const enemyMetrics = metrics[opponent(player)]
    const enemyMarshal = pieces.find((piece) => piece.player === opponent(player) && piece.type === 'MARSHAL' && piece.zone === 'board')
    if (enemyMarshal) for (const tower of snapshot.values()) {
      const top = tower.topPiece
      if (top.player !== player || top.type === 'MARSHAL') continue
      const square = `${top.file},${top.rank}`
      const exposed = enemyMetrics.captures.has(square)
      if (exposed) {
        score -= sign * MATERIAL[top.type] * 0.4
        continue
      }
      const distance = Math.max(Math.abs(top.file - enemyMarshal.file), Math.abs(top.rank - enemyMarshal.rank))
      score += sign * Math.max(0, 8 - distance) * 0.12
    }
  }
  return score
}

const evaluate = evaluateAiPosition

function sameAction(left: AiAction | undefined, right: AiAction): boolean {
  if (!left || left.kind !== right.kind || left.pieceId !== right.pieceId || left.file !== right.file || left.rank !== right.rank) return false
  return left.kind === 'arata' && right.kind === 'arata'
    ? left.betray === right.betray
    : left.kind === 'move' && right.kind === 'move' && left.moveAction === right.moveAction
}

function actionOrderScore(state: AiGameState, action: AiAction, player: Player): number {
  const next = simulateAiAction(state, action)
  if (!next) return -Infinity
  if (next.terminal && next.winner === player) return MATE_SCORE
  // Ordering only needs the expensive mate scan for a direct Marshal threat.
  // The search still runs the engine's full no-legal-action mate check at each node.
  if (!next.terminal && !isMarshalSafe(next.pieces, next.turn) && getMateResult(next.pieces, next.turn)?.winner === player) {
    return MATE_SCORE - 1
  }
  const before = new Map(state.pieces.map((piece) => [piece.id, piece.zone]))
  let capturedValue = 0
  for (const piece of next.pieces) {
    if (before.get(piece.id) !== 'captured' && piece.zone === 'captured' && piece.player !== player) capturedValue += MATERIAL[piece.type]
  }
  const bonus = action.kind === 'arata' ? 0.5 : action.moveAction === 'STACK' ? 0.8 : action.moveAction === 'BETRAY' ? 1 : 0
  return capturedValue * 100 + bonus
}

function quickPositionValue(pieces: readonly EnginePiece[], player: Player): number {
  let score = 0
  const towers = new Map<string, EnginePiece[]>()
  for (const piece of pieces) {
    if (piece.zone === 'captured') continue
    const sign = piece.player === player ? 1 : -1
    score += sign * MATERIAL[piece.type]
    if (piece.zone === 'board') {
      const key = `${piece.file},${piece.rank}`
      const tower = towers.get(key) ?? []
      tower.push(piece)
      towers.set(key, tower)
    }
  }
  for (const tower of towers.values()) {
    if (tower.every((piece) => piece.player === tower[0].player) && tower.length > 1) {
      score += (tower[0].player === player ? 1 : -1) * (tower.length - 1) * 2
    }
  }
  return score
}

function immediateCaptureLossAt(pieces: readonly EnginePiece[], player: Player, file: number, rank: number): number {
  let worstLoss = 0
  for (const attacker of pieces) {
    if (attacker.player === player || attacker.zone !== 'board') continue
    const move = getSafeMovesForPiece(attacker, pieces).find((candidate) => candidate.file === file && candidate.rank === rank && candidate.actions.includes('CAPTURE'))
    if (!move) continue
    const result = executeMoveAction(pieces, attacker.id, file, rank, 'CAPTURE')
    if (!result) continue
    const loss = result.capturedPieces.reduce((sum, captured) => sum + (captured.player === player ? MATERIAL[captured.type] : 0), 0)
    worstLoss = Math.max(worstLoss, loss)
  }
  return worstLoss
}

interface RootEvaluation { action: AiAction; score: number; critical: boolean; order: number }

function evaluateRootAction(state: AiGameState, action: AiAction, player: Player, baselineThreatened: boolean, beforeValue: number, order: number): RootEvaluation {
  const next = simulateAiAction(state, action)
  if (!next) return { action, score: -Infinity, critical: false, order }
  if (next.terminal && next.winner === player) return { action, score: MATE_SCORE, critical: true, order }
  const safeAfter = isMarshalSafe(next.pieces, player)
  if (!safeAfter) return { action, score: -MATE_SCORE, critical: false, order }
  if (getMateResult(next.pieces, next.turn)?.winner === player) return { action, score: MATE_SCORE - 1, critical: true, order }
  const preventsImmediateLoss = baselineThreatened && safeAfter
  let score = (quickPositionValue(next.pieces, player) - beforeValue) * 100
  if (preventsImmediateLoss) score += MATE_SCORE / 2
  if (next.terminal && next.draw) score = Math.max(score, 0)
  if (action.kind === 'arata') score += 3
  else if (action.moveAction === 'STACK') score += 5
  else if (action.moveAction === 'BETRAY') score += 8

  const stacksAtDestination = state.pieces.some((piece) => piece.zone === 'board' && piece.file === action.file && piece.rank === action.rank)
  if (action.kind === 'move' && action.moveAction === 'STACK' || action.kind === 'arata' && stacksAtDestination) {
    score -= immediateCaptureLossAt(next.pieces, player, action.file, action.rank) * 100
  }
  return { action, score, critical: preventsImmediateLoss, order }
}

function evaluateAllRootActions(state: AiGameState, player: Player, candidates: readonly AiAction[]): RootEvaluation[] {
  const baselineThreatened = !isMarshalSafe(state.pieces, player)
  const beforeValue = quickPositionValue(state.pieces, player)
  return candidates.map((action, order) => evaluateRootAction(state, action, player, baselineThreatened, beforeValue, order))
    .sort((a, b) => b.score - a.score || a.order - b.order)
}

function selectSearchRootActions(evaluated: readonly RootEvaluation[], limit: number, previousPv?: AiAction): { actions: AiAction[]; truncated: boolean } {
  const critical = evaluated.filter((entry) => entry.critical)
  const ordinary = evaluated.filter((entry) => !entry.critical)
  const slots = Math.max(0, limit - critical.length)
  const pvEntry = ordinary.find((entry) => sameAction(previousPv, entry.action))
  const ordinarySelection = slots > 0 && pvEntry
    ? [pvEntry, ...ordinary.filter((entry) => entry !== pvEntry).slice(0, slots - 1)]
    : ordinary.slice(0, slots)
  const selected = [...critical, ...ordinarySelection].sort((a, b) => {
    const aWin = a.score >= MATE_SCORE - 1
    const bWin = b.score >= MATE_SCORE - 1
    if (aWin !== bWin) return aWin ? -1 : 1
    if (a.critical !== b.critical) return a.critical ? -1 : 1
    const aPv = sameAction(previousPv, a.action)
    const bPv = sameAction(previousPv, b.action)
    if (aPv !== bPv) return aPv ? -1 : 1
    return b.score - a.score || a.order - b.order
  })
  return { actions: selected.map((entry) => entry.action), truncated: selected.length < evaluated.length }
}

interface SearchBudget {
  nodes: number
  cutoffReason: AiSearchResult['cutoffReason']
  startedAt: number
  timeBudgetMs: number
  maxNodes: number
  replyLimit: number
}

function markCutoff(budget: SearchBudget, reason: 'node-limit' | 'time-limit' | 'candidate-limit'): void {
  if (!budget.cutoffReason) budget.cutoffReason = reason
  else if (budget.cutoffReason !== reason && budget.cutoffReason !== 'node-and-candidate-limits') {
    const reasons = new Set([budget.cutoffReason, reason])
    budget.cutoffReason = reasons.has('node-limit') && reasons.has('candidate-limit')
      ? 'node-and-candidate-limits'
      : reason
  }
}

function budgetStop(budget: SearchBudget): boolean {
  if (budget.nodes >= budget.maxNodes) markCutoff(budget, 'node-limit')
  if (now() - budget.startedAt >= budget.timeBudgetMs) markCutoff(budget, 'time-limit')
  return budget.cutoffReason === 'node-limit' || budget.cutoffReason === 'time-limit' || budget.cutoffReason === 'node-and-candidate-limits'
}

function hasHardCutoff(budget: SearchBudget): boolean {
  return budget.cutoffReason === 'node-limit' || budget.cutoffReason === 'time-limit' || budget.cutoffReason === 'node-and-candidate-limits'
}

interface SearchLine { score: number; pv: AiAction[] }

function orderedActions(state: AiGameState, player: Player, limit: number, budget: SearchBudget, pvAction?: AiAction): AiAction[] {
  const candidates = getAiCandidates(state, player)
  if (candidates.length > limit) markCutoff(budget, 'candidate-limit')
  const scored: Array<{ action: AiAction; order: number; score: number }> = []
  for (let order = 0; order < candidates.length; order++) {
    if (budgetStop(budget)) break
    const action = candidates[order]
    const tacticalScore = actionOrderScore(state, action, player)
    const priority = tacticalScore >= MATE_SCORE - 1 ? tacticalScore : sameAction(pvAction, action) ? MATE_SCORE - 100 : tacticalScore
    scored.push({ action, order, score: priority })
  }
  return scored.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, limit).map(({ action }) => action)
}

function minimax(
  state: AiGameState,
  depth: number,
  ply: number,
  perspective: Player,
  alpha: number,
  beta: number,
  budget: SearchBudget,
  previousPv: readonly AiAction[],
): SearchLine {
  if (budgetStop(budget)) return { score: evaluate(state.pieces, perspective), pv: [] }
  budget.nodes++
  if (depth === 0) {
    const mate = getMateResult(state.pieces, state.currentTurn)
    if (mate) return { score: mate.winner === perspective ? MATE_SCORE - ply : -MATE_SCORE + ply, pv: [] }
    return { score: evaluate(state.pieces, perspective), pv: [] }
  }
  const maximizing = state.currentTurn === perspective
  const actionLimit = budget.replyLimit
  const actions = orderedActions(state, state.currentTurn, actionLimit, budget, previousPv[ply])
  if (budgetStop(budget)) return { score: evaluate(state.pieces, perspective), pv: [] }
  if (!actions.length) {
    const mate = getMateResult(state.pieces, state.currentTurn)
    return { score: mate ? (mate.winner === perspective ? MATE_SCORE - ply : -MATE_SCORE + ply) : evaluate(state.pieces, perspective), pv: [] }
  }
  let best = maximizing ? -Infinity : Infinity
  let bestPv: AiAction[] = []
  for (const action of actions) {
    if (budgetStop(budget)) break
    const next = simulateAiAction(state, action)
    if (!next) continue
    const child = next.terminal
      ? { score: next.winner === null ? 0 : next.winner === perspective ? MATE_SCORE - (ply + 1) : -MATE_SCORE + (ply + 1), pv: [] as AiAction[] }
      : minimax({ pieces: next.pieces, currentTurn: next.turn, phase: 'play', gameOver: null, positionHistory: next.positionHistory }, depth - 1, ply + 1, perspective, alpha, beta, budget, previousPv)
    if (maximizing) {
      if (child.score > best) { best = child.score; bestPv = [action, ...child.pv] }
      alpha = Math.max(alpha, best)
    } else {
      if (child.score < best) { best = child.score; bestPv = [action, ...child.pv] }
      beta = Math.min(beta, best)
    }
    if (beta <= alpha) break
  }
  return { score: Number.isFinite(best) ? best : evaluate(state.pieces, perspective), pv: bestPv }
}

/** Iterative alpha-beta search keeps the best action from the deepest fully completed iteration. */
export function searchAiAction(state: AiGameState, player: Player = state.currentTurn, options: AiSearchOptions = {}): AiSearchResult {
  const startedAt = now()
  if (state.gameOver || state.phase !== 'play' || state.currentTurn !== player) {
    return { action: null, nodesVisited: 0, elapsedMs: 0, rootActionsEvaluated: 0, rootEvaluationComplete: true, rootCandidatesSelected: 0, rootCandidatesSearched: 0, completedDepth: 0, completed: true, cutoffReason: null }
  }
  const maxDepth = Math.max(1, Math.min(MAX_DEPTH, Math.floor(options.maxDepth ?? MAX_DEPTH)))
  const budget: SearchBudget = {
    nodes: 0,
    cutoffReason: null,
    startedAt,
    timeBudgetMs: Math.max(0, options.timeBudgetMs ?? 250),
    maxNodes: Math.max(1, Math.floor(options.maxNodes ?? MAX_NODES)),
    replyLimit: Math.max(1, Math.floor(options.maxReplyActions ?? MAX_REPLY_ACTIONS)),
  }
  const rootLimit = Math.max(1, Math.floor(options.maxRootActions ?? MAX_ROOT_ACTIONS))
  const legalCandidates = getAiCandidates(state, player)
  const rootEvaluations = evaluateAllRootActions(state, player, legalCandidates)
  const bestPreliminary = rootEvaluations[0]?.action ?? null
  let bestAction = bestPreliminary
  let bestPv: AiAction[] = bestPreliminary ? [bestPreliminary] : []
  let completedDepth = 0
  let rootCandidatesSelected = 0
  let rootCandidatesSearched = 0
  if (legalCandidates.length > rootLimit) markCutoff(budget, 'candidate-limit')

  for (let depth = 1; depth <= maxDepth; depth++) {
    if (budgetStop(budget)) break
    const { actions, truncated } = selectSearchRootActions(rootEvaluations, rootLimit, bestPv[0])
    rootCandidatesSelected = actions.length
    if (truncated) markCutoff(budget, 'candidate-limit')
    if (budgetStop(budget)) break
    budget.nodes++
    let bestScore = -Infinity
    let iterationAction: AiAction | null = null
    let iterationPv: AiAction[] = []
    let alpha = -Infinity
    let iterationCandidatesSearched = 0
    for (const action of actions) {
      if (budgetStop(budget)) break
      iterationCandidatesSearched++
      const next = simulateAiAction(state, action)
      if (!next) continue
      const child = next.terminal
        ? { score: next.winner === null ? 0 : next.winner === player ? MATE_SCORE : -MATE_SCORE, pv: [] as AiAction[] }
        : minimax({ pieces: next.pieces, currentTurn: next.turn, phase: 'play', gameOver: null, positionHistory: next.positionHistory }, depth - 1, 1, player, alpha, Infinity, budget, bestPv)
      if (child.score > bestScore) {
        bestScore = child.score
        iterationAction = action
        iterationPv = [action, ...child.pv]
      }
      alpha = Math.max(alpha, bestScore)
    }
    if (hasHardCutoff(budget) || !iterationAction) break
    bestAction = iterationAction
    bestPv = iterationPv
    completedDepth = depth
    rootCandidatesSearched = iterationCandidatesSearched
  }
  return {
    action: bestAction,
    nodesVisited: budget.nodes,
    elapsedMs: Math.max(0, now() - startedAt),
    rootActionsEvaluated: rootEvaluations.length,
    rootEvaluationComplete: rootEvaluations.length === legalCandidates.length,
    rootCandidatesSelected,
    rootCandidatesSearched,
    completedDepth,
    completed: completedDepth === maxDepth,
    cutoffReason: budget.cutoffReason,
  }
}

/** Compatibility wrapper for the store; callers needing search diagnostics use searchAiAction. */
export function chooseAiAction(state: AiGameState, player: Player = state.currentTurn): AiAction | null {
  return searchAiAction(state, player).action
}
