import { BOARD_SIZE, isValidSquare } from '../config/board.ts'
import type { Player } from '../types/exhibition.ts'
import { MOVEMENT_PATTERNS } from './movementConfig.ts'
import type {
  ArataResult,
  ArataSquare,
  Direction,
  EnginePiece,
  MoveActionType,
  MoveResult,
  PieceTier,
  SquareStackInfo,
  ValidMoveSquare,
} from './types.ts'

export const MAX_TOWER_HEIGHT: PieceTier = 3

export function squareKey(file: number, rank: number): string {
  return `${file},${rank}`
}

/**
 * Orient a Black-relative direction vector for the given player.
 * Black faces +rank (1 → 9), White faces -rank (9 → 1).
 */
export function orientDirection(dir: Direction, player: Player): Direction {
  return player === 'black' ? dir : [-dir[0], -dir[1]]
}

function clampTier(value: number): PieceTier {
  if (value <= 1) return 1
  if (value === 2) return 2
  return 3
}

/**
 * Indexes all pieces currently on the 9×9 board by square key.
 */
export function buildBoardSnapshot(pieces: readonly EnginePiece[]): Map<string, SquareStackInfo> {
  const buckets = new Map<string, EnginePiece[]>()

  for (const piece of pieces) {
    if (piece.zone !== 'board') continue
    if (!isValidSquare(piece.file, piece.rank)) continue
    const key = squareKey(piece.file, piece.rank)
    const list = buckets.get(key)
    if (list) {
      list.push(piece)
    } else {
      buckets.set(key, [piece])
    }
  }

  const snapshot = new Map<string, SquareStackInfo>()
  for (const [key, list] of buckets) {
    list.sort((a, b) => a.stack - b.stack)
    const topPiece = list[list.length - 1]
    snapshot.set(key, {
      pieces: list,
      topPiece,
      height: clampTier(list.length),
    })
  }

  return snapshot
}

/**
 * Returns true only if the piece is on the board and is the top piece of its stack.
 */
export function isTopPiece(
  piece: EnginePiece,
  snapshot: Map<string, SquareStackInfo>,
): boolean {
  if (piece.zone !== 'board') return false
  const info = snapshot.get(squareKey(piece.file, piece.rank))
  return info?.topPiece.id === piece.id
}

/**
 * Effective tier (1, 2, or 3) of a piece on the board.
 * Equal to the tower height (1-based) when the piece is on top of a stack.
 */
export function getPieceTier(piece: EnginePiece): PieceTier {
  return clampTier(piece.stack + 1)
}

/**
 * Evaluates which actions (`STACK`, `CAPTURE`) are legal on an occupied destination.
 */
export function getOccupiedActions(
  movingPiece: EnginePiece,
  movingTier: PieceTier,
  occupant: SquareStackInfo,
): MoveActionType[] {
  // Rule 3: Moving piece must have tier >= destination tower height
  if (movingTier < occupant.height) return []

  const actions: MoveActionType[] = []
  const top = occupant.topPiece

  // Rules 2, 4, 5, 9: Stacking (Tsuke) allowed on friendly & enemy towers
  // if target height < 3 and top piece is NOT a Marshal.
  if (occupant.height < MAX_TOWER_HEIGHT && top.type !== 'MARSHAL') {
    actions.push('STACK')
  }

  // Rule 6: Capturing allowed only on enemy-topped towers.
  if (top.player !== movingPiece.player) {
    actions.push('CAPTURE')
  }

  return actions
}

/**
 * Computes all valid destination squares (empty moves, stacks, and captures)
 * for a piece under official 2022 Advanced Gungi rules.
 *
 * Arata, betrayal, checkmate, AI, and multiplayer rules are intentionally excluded.
 */
export function getValidMovesForPiece(
  piece: EnginePiece,
  pieces: readonly EnginePiece[],
): ValidMoveSquare[] {
  if (piece.zone !== 'board') return []
  if (!isValidSquare(piece.file, piece.rank)) return []

  const snapshot = buildBoardSnapshot(pieces)
  if (!isTopPiece(piece, snapshot)) return []

  const spec = MOVEMENT_PATTERNS[piece.type]
  if (!spec) return []

  const tier = getPieceTier(piece)
  const tierBonus = tier - 1
  const seen = new Set<string>()
  const moves: ValidMoveSquare[] = []

  for (const ray of spec.rays) {
    const maxDist =
      ray.baseMaxDistance === 'unlimited'
        ? BOARD_SIZE - 1
        : ray.scalesWithTier
          ? ray.baseMaxDistance + tierBonus
          : ray.baseMaxDistance

    const jumpMode = ray.jumpMode ?? 'none'

    for (const rawDir of ray.directions) {
      const [df, dr] = orientDirection(rawDir, piece.player)
      let jumpedObstacle = false

      for (let dist = 1; dist <= maxDist; dist++) {
        const file = piece.file + df * dist
        const rank = piece.rank + dr * dist

        if (!isValidSquare(file, rank)) break

        const key = squareKey(file, rank)
        const occupant = snapshot.get(key)

        if (!occupant) {
          if (dist >= ray.minDistance && !seen.has(key)) {
            seen.add(key)
            moves.push({
              file,
              rank,
              distance: dist,
              jumped: jumpedObstacle,
              actions: ['MOVE'],
              targetHeight: 0,
            })
          }
          continue
        }

        // Occupied square: evaluate STACK / CAPTURE eligibility if within landing distance
        if (dist >= ray.minDistance && !seen.has(key)) {
          const actions = getOccupiedActions(piece, tier, occupant)
          if (piece.type === 'TACTICIAN' && actions.includes('STACK')) {
            const enemy = occupant.pieces.filter((p) => p.player !== piece.player)
            const reserve = pieces.filter((p) => p.player === piece.player && p.zone === 'reserve')
            const available = new Map<string, number>()
            for (const p of reserve) available.set(p.type, (available.get(p.type) ?? 0) + 1)
            if (enemy.length > 0 && enemy.every((p) => {
              const count = available.get(p.type) ?? 0
              if (!count) return false
              available.set(p.type, count - 1)
              return true
            })) actions.push('BETRAY')
          }
          if (actions.length > 0) {
            seen.add(key)
            moves.push({
              file,
              rank,
              distance: dist,
              jumped: jumpedObstacle,
              actions,
              targetHeight: occupant.height,
            })
          }
        }

        // Determine whether the ray can continue past this occupied square
        if (jumpMode === 'none') {
          break
        }

        if (jumpMode === 'height-restricted') {
          // Archer, Musketeer, Cannon: cannot jump over towers taller than own tier
          if (occupant.height > tier) break
          jumpedObstacle = true
          continue
        }

        // Unrestricted forward leap (e.g. Tactician)
        jumpedObstacle = true
      }
    }
  }

  return moves
}

/** True when the player's Marshal exists on board and cannot be captured next turn. */
export function isMarshalSafe(pieces: readonly EnginePiece[], player: Player): boolean {
  const marshal = pieces.find((p) => p.player === player && p.type === 'MARSHAL' && p.zone === 'board')
  if (!marshal) return false
  for (const enemy of pieces) {
    if (enemy.player === player || enemy.zone !== 'board') continue
    for (const move of getValidMovesForPiece(enemy, pieces)) {
      if (move.file === marshal.file && move.rank === marshal.rank && move.actions.includes('CAPTURE')) return false
    }
  }
  return true
}

export function getSafeMovesForPiece(piece: EnginePiece, pieces: readonly EnginePiece[]): ValidMoveSquare[] {
  return getValidMovesForPiece(piece, pieces).flatMap((move) => {
    const actions = move.actions.filter((action) => {
      const result = executeMoveAction(pieces, piece.id, move.file, move.rank, action)
      return !!result && (result.marshalCaptured || isMarshalSafe(result.pieces, piece.player))
    })
    return actions.length ? [{ ...move, actions }] : []
  })
}

export function getValidMovesById(
  pieceId: string | null,
  pieces: readonly EnginePiece[],
): ValidMoveSquare[] {
  if (!pieceId) return []
  const piece = pieces.find((p) => p.id === pieceId)
  if (!piece) return []
  return getValidMovesForPiece(piece, pieces)
}

export function getValidMoveKeys(
  pieceId: string | null,
  pieces: readonly EnginePiece[],
): Set<string> {
  const keys = new Set<string>()
  for (const m of getValidMovesById(pieceId, pieces)) {
    keys.add(squareKey(m.file, m.rank))
  }
  return keys
}

export function isValidMoveTarget(
  pieceId: string,
  file: number,
  rank: number,
  pieces: readonly EnginePiece[],
): boolean {
  return getValidMoveKeys(pieceId, pieces).has(squareKey(file, rank))
}

/**
 * Pure state transition executing `MOVE`, `STACK` (Tsuke), or `CAPTURE`.
 * Returns null if the requested action is not legal.
 *
 * - `MOVE`: places piece on empty square at stack index 0.
 * - `STACK`: places piece on top of existing tower without removing pieces.
 * - `CAPTURE`: permanently removes ALL enemy pieces in the target tower,
 *   preserves friendly pieces underneath (re-indexed from 0), and places
 *   the attacking piece on top. Capturing an enemy Marshal flags `marshalCaptured`.
 */
export function executeMoveAction<T extends EnginePiece>(
  pieces: readonly T[],
  pieceId: string,
  targetFile: number,
  targetRank: number,
  action: MoveActionType,
): MoveResult<T> | null {
  const moving = pieces.find((p) => p.id === pieceId)
  if (!moving) return null

  const valid = getValidMovesForPiece(moving, pieces).find(
    (m) => m.file === targetFile && m.rank === targetRank,
  )
  if (!valid || !valid.actions.includes(action)) return null
  const effectiveAction = action === 'BETRAY' ? 'STACK' : action

  const snapshot = buildBoardSnapshot(pieces)
  const targetInfo = snapshot.get(squareKey(targetFile, targetRank))
  const originFile = moving.file
  const originRank = moving.rank
  const originStack = moving.stack

  const capturedIds = new Set<string>()
  const capturedPieces: T[] = []
  let survivingTargetFriendly = 0

  if (effectiveAction === 'CAPTURE' && targetInfo) {
    // Re-index any friendly pieces preserved underneath the attacking piece
    for (const tp of targetInfo.pieces) {
      if (tp.player !== moving.player) {
        capturedIds.add(tp.id)
        const original = pieces.find((p) => p.id === tp.id)
        if (original) capturedPieces.push(original)
      } else {
        survivingTargetFriendly++
      }
    }
  }

  const newStackIndex =
    effectiveAction === 'MOVE'
      ? 0
      : effectiveAction === 'STACK'
        ? targetInfo?.pieces.length ?? 0
        : survivingTargetFriendly

  const marshalCaptured = capturedPieces.some((p) => p.type === 'MARSHAL')

  // Map friendly piece IDs in target tower to compacted stack indices on capture
  const friendlyStackMap = new Map<string, number>()
  if (action === 'CAPTURE' && targetInfo) {
    let idx = 0
    for (const tp of targetInfo.pieces) {
      if (tp.player === moving.player) {
        friendlyStackMap.set(tp.id, idx++)
      }
    }
  }

  const nextPieces = pieces.map((p) => {
    if (p.id === pieceId) {
      return {
        ...p,
        zone: 'board' as const,
        file: targetFile,
        rank: targetRank,
        stack: newStackIndex,
      }
    }

    if (capturedIds.has(p.id)) {
      return {
        ...p,
        zone: 'captured' as const,
        stack: 0,
      }
    }

    const remapped = friendlyStackMap.get(p.id)
    if (remapped !== undefined) {
      return {
        ...p,
        stack: remapped,
      }
    }

    // Re-compact origin square if any pieces remain beneath/above (only top moves, so mostly no-op)
    if (p.zone === 'board' && p.file === originFile && p.rank === originRank && p.stack > originStack) {
      return { ...p, stack: p.stack - 1 }
    }

    return p
  })

  if (action === 'BETRAY' && targetInfo) {
    const enemyPieces = targetInfo.pieces.filter((p) => p.player !== moving.player)
    const reserveByType = new Map<string, T[]>()
    for (const p of nextPieces) if (p.player === moving.player && p.zone === 'reserve') {
      const list = reserveByType.get(p.type) ?? []
      list.push(p)
      reserveByType.set(p.type, list)
    }
    for (const enemy of enemyPieces) {
      const replacement = reserveByType.get(enemy.type)?.shift()
      if (!replacement) return null
      const idx = nextPieces.findIndex((p) => p.id === enemy.id)
      nextPieces[idx] = { ...nextPieces[idx], zone: 'captured', stack: 0 }
      const reserveIndex = nextPieces.findIndex((p) => p.id === replacement.id)
      nextPieces[reserveIndex] = { ...nextPieces[reserveIndex], zone: 'board', file: targetFile, rank: targetRank, stack: enemy.stack }
      const originalEnemy = pieces.find((p) => p.id === enemy.id)
      if (originalEnemy) capturedPieces.push(originalEnemy)
    }
  }

  return {
    pieces: nextPieces,
    capturedPieces,
    action,
    newTier: clampTier(newStackIndex + 1),
    marshalCaptured,
    winner: marshalCaptured ? moving.player : null,
  }
}

/**
 * Returns the rank index (0–8) of the most advanced *visible* (top-of-tower)
 * friendly piece on the board, respecting player orientation.
 * - Black advances toward rank 8 (+rank): max rank of friendly-topped towers.
 * - White advances toward rank 0 (-rank): min rank of friendly-topped towers.
 * Returns null if the player has no visible friendly piece on the board.
 */
export function getForwardLimitRank(
  player: Player,
  pieces: readonly EnginePiece[],
): number | null {
  const snapshot = buildBoardSnapshot(pieces)
  let limit: number | null = null

  for (const info of snapshot.values()) {
    if (info.topPiece.player !== player) continue
    if (limit === null) {
      limit = info.topPiece.rank
    } else if (player === 'black') {
      limit = Math.max(limit, info.topPiece.rank)
    } else {
      limit = Math.min(limit, info.topPiece.rank)
    }
  }

  return limit
}

/**
 * Computes all legal Arata (新) reserve deployment squares for `player`:
 * - Empty square OR friendly-topped tower (never enemy-topped).
 * - Tower height must remain <= 3 (targetHeight < 3).
 * - Never above a Marshal (帥).
 * - Rank cannot be farther forward than the player's most advanced visible friendly piece.
 */
export function getValidArataSquares(
  player: Player,
  pieces: readonly EnginePiece[],
): ArataSquare[] {
  const snapshot = buildBoardSnapshot(pieces)
  const forwardLimit = getForwardLimitRank(player, pieces)
  if (forwardLimit === null) return []

  const squares: ArataSquare[] = []

  for (let rank = 0; rank < BOARD_SIZE; rank++) {
    // Enforce forward limit based on player orientation
    if (player === 'black' && rank > forwardLimit) continue
    if (player === 'white' && rank < forwardLimit) continue

    for (let file = 0; file < BOARD_SIZE; file++) {
      const occupant = snapshot.get(squareKey(file, rank))

      if (!occupant) {
        squares.push({ file, rank, targetHeight: 0, action: 'ARATA' })
        continue
      }

      // Cannot deploy on enemy-topped tower
      if (occupant.topPiece.player !== player) continue
      // Respect 3-tier tower height limit
      if (occupant.height >= MAX_TOWER_HEIGHT) continue
      // Never allow stacking above a Marshal
      if (occupant.topPiece.type === 'MARSHAL') continue

      squares.push({
        file,
        rank,
        targetHeight: occupant.height as 1 | 2,
        action: 'ARATA',
      })
    }
  }

  return squares
}

/** Legal Advanced-mode draft squares: any empty square or friendly tower in home ranks. */
export function getValidSetupSquares(player: Player, pieces: readonly EnginePiece[]): ArataSquare[] {
  const snapshot = buildBoardSnapshot(pieces)
  const homeRanks = player === 'black' ? [0, 1, 2] : [6, 7, 8]
  const squares: ArataSquare[] = []
  for (const rank of homeRanks) for (let file = 0; file < BOARD_SIZE; file++) {
    const occupant = snapshot.get(squareKey(file, rank))
    if (!occupant) {
      squares.push({ file, rank, targetHeight: 0, action: 'ARATA' })
    } else if (occupant.topPiece.player === player && occupant.topPiece.type !== 'MARSHAL' && occupant.height < MAX_TOWER_HEIGHT) {
      squares.push({ file, rank, targetHeight: occupant.height as 1 | 2, action: 'ARATA' })
    }
  }
  return squares
}

/** Places one reserve piece during the free setup draft (Marshal must be first). */
export function executeSetupPlacement<T extends EnginePiece>(
  pieces: readonly T[], pieceId: string, targetFile: number, targetRank: number,
): ArataResult<T> | null {
  const piece = pieces.find((p) => p.id === pieceId)
  if (!piece || piece.zone !== 'reserve') return null
  const hasAnyBoardPiece = pieces.some((p) => p.player === piece.player && p.zone === 'board')
  if (!hasAnyBoardPiece && piece.type !== 'MARSHAL') return null
  if (hasAnyBoardPiece && piece.type === 'MARSHAL') return null
  const square = getValidSetupSquares(piece.player, pieces).find((sq) => sq.file === targetFile && sq.rank === targetRank)
  if (!square) return null
  const deployedPiece: T = { ...piece, zone: 'board', file: targetFile, rank: targetRank, stack: square.targetHeight }
  return {
    pieces: pieces.map((p) => p.id === pieceId ? deployedPiece : p),
    action: 'ARATA',
    newTier: clampTier(square.targetHeight + 1),
    deployedPiece,
    capturedPieces: [],
  }
}

/**
 * Pure state transition executing an `ARATA` reserve deployment.
 * Returns null if the piece is not in reserve or destination is illegal.
 */
export function executeArata<T extends EnginePiece>(
  pieces: readonly T[],
  pieceId: string,
  targetFile: number,
  targetRank: number,
  betray = false,
): ArataResult<T> | null {
  const piece = pieces.find((p) => p.id === pieceId)
  if (!piece || piece.zone !== 'reserve') return null

  const legal = getValidArataSquares(piece.player, pieces).find(
    (sq) => sq.file === targetFile && sq.rank === targetRank,
  )
  if (!legal) return null

  const target = buildBoardSnapshot(pieces).get(squareKey(targetFile, targetRank))
  const enemyPieces = target?.pieces.filter((p) => p.player !== piece.player) ?? []
  const available = new Map<string, number>()
  for (const p of pieces) {
    if (p.id !== pieceId && p.player === piece.player && p.zone === 'reserve') {
      available.set(p.type, (available.get(p.type) ?? 0) + 1)
    }
  }
  const canBetray = piece.type === 'TACTICIAN' && enemyPieces.length > 0 && enemyPieces.every((p) => {
    const count = available.get(p.type) ?? 0
    if (!count) return false
    available.set(p.type, count - 1)
    return true
  })
  if (betray && !canBetray) return null

  const newStack = legal.targetHeight
  const deployedPiece: T = {
    ...piece,
    zone: 'board',
    file: targetFile,
    rank: targetRank,
    stack: newStack,
  }

  const reserveByType = new Map<string, T[]>()
  if (betray) for (const p of pieces) {
    if (p.id !== pieceId && p.player === piece.player && p.zone === 'reserve') {
      const list = reserveByType.get(p.type) ?? []
      list.push(p)
      reserveByType.set(p.type, list)
    }
  }
  const capturedPieces: T[] = []
  const replacements = new Map<string, T>()
  if (betray) for (const enemy of enemyPieces) {
    const replacement = reserveByType.get(enemy.type)?.shift()!
    replacements.set(replacement.id, { ...replacement, zone: 'board', file: targetFile, rank: targetRank, stack: enemy.stack })
    capturedPieces.push(pieces.find((p) => p.id === enemy.id)!)
  }
  const nextPieces = pieces.map((p) => {
    if (p.id === pieceId) return deployedPiece
    if (betray && capturedPieces.some((captured) => captured.id === p.id)) return { ...p, zone: 'captured' as const, stack: 0 }
    const replacement = replacements.get(p.id)
    if (replacement) return replacement
    return p
  })

  return {
    pieces: nextPieces,
    action: 'ARATA',
    newTier: clampTier(newStack + 1),
    deployedPiece,
    capturedPieces,
  }
}

/** Mate is the absence of any move or Arata that leaves the Marshal safe. */
export function getMateResult(pieces: readonly EnginePiece[], player: Player): { winner: Player; reason: string } | null {
  if (pieces.some((p) => p.player === player && p.type === 'MARSHAL' && p.zone === 'captured')) return null
  for (const piece of pieces) {
    if (piece.player !== player || piece.zone !== 'board') continue
    for (const move of getSafeMovesForPiece(piece, pieces)) {
      if (move.actions.length) return null
    }
  }
  for (const piece of pieces) {
    if (piece.player !== player || piece.zone !== 'reserve') continue
    for (const square of getValidArataSquares(player, pieces)) {
      const normal = executeArata(pieces, piece.id, square.file, square.rank)
      if (normal && isMarshalSafe(normal.pieces, player)) return null
      const betrayal = executeArata(pieces, piece.id, square.file, square.rank, true)
      if (betrayal && isMarshalSafe(betrayal.pieces, player)) return null
    }
  }
  const winner = nextPlayer(player)
  return { winner, reason: `${player === 'black' ? 'Black' : 'Ivory'} has no move that keeps their Marshal safe (mate)` }
}

/**
 * Returns the opposite player for turn switching.
 */
export function nextPlayer(player: Player): Player {
  return player === 'black' ? 'white' : 'black'
}
