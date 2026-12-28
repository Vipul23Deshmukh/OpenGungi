import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PIECE_ORDER, type PieceType } from '../config/pieces.ts'
import { createInitialPieces, PIECE_INVENTORY } from '../config/exhibition.ts'
import type { Player } from '../types/exhibition.ts'
import { MOVEMENT_PATTERNS } from './movementConfig.ts'
import {
  executeArata,
  executeSetupPlacement,
  executeMoveAction,
  getMateResult,
  getSafeMovesForPiece,
  getForwardLimitRank,
  getPieceTier,
  getValidArataSquares,
  getValidMovesForPiece,
  getValidSetupSquares,
  isValidMoveTarget,
  isMarshalSafe,
  nextPlayer,
  orientDirection,
  squareKey,
} from './movementEngine.ts'
import type { EnginePiece } from './types.ts'
import { positionKey, recordPosition, useGungiStore } from '../store/useGungiStore.ts'
import { chooseAiAction, evaluateAiPosition, getAiCandidates, searchAiAction, simulateAiAction } from '../ai/basicAi.ts'

function makePiece(
  type: PieceType,
  file: number,
  rank: number,
  player: Player = 'black',
  stack = 0,
  id = `${player}-${type}-${file}-${rank}-${stack}`,
): EnginePiece {
  return { id, type, player, zone: 'board', file, rank, stack }
}

function asExhibitionPiece(piece: EnginePiece) {
  return { ...piece, motion: 'settle' as const }
}

/**
 * Builds a tower of given height (1, 2, or 3) on (file, rank) and returns
 * the array of pieces plus the top piece.
 */
function makeTower(
  topType: PieceType,
  file: number,
  rank: number,
  height: 1 | 2 | 3,
  player: Player = 'black',
): { pieces: EnginePiece[]; top: EnginePiece } {
  const pieces: EnginePiece[] = []
  for (let s = 0; s < height - 1; s++) {
    pieces.push(makePiece('SOLDIER', file, rank, player, s, `base-${player}-${file}-${rank}-${s}`))
  }
  const top = makePiece(
    topType,
    file,
    rank,
    player,
    height - 1,
    `top-${player}-${topType}-${file}-${rank}-${height - 1}`,
  )
  pieces.push(top)
  return { pieces, top }
}

function moveSet(piece: EnginePiece, board: EnginePiece[]): Set<string> {
  return new Set(getValidMovesForPiece(piece, board).map((m) => squareKey(m.file, m.rank)))
}

function has(set: Set<string>, file: number, rank: number): boolean {
  return set.has(squareKey(file, rank))
}

describe('Gameplay from setup', () => {
  it('selects top pieces, moves both players, stacks and captures through square clicks', () => {
    const store = useGungiStore
    const state = () => store.getState()
    state().resetBoard()
    state().setPlayMode('local')
    state().selectSetupFirstPlayer('black')
    const place = (player: Player, type: PieceType, file: number, rank: number) => {
      const piece = state().pieces.find((p) => p.player === player && p.type === type && p.zone === 'reserve')!
      state().selectReservePiece(piece.id)
      state().clickSquare(file, rank)
      assert.equal(state().pieces.find((p) => p.id === piece.id)?.zone, 'board')
      return piece.id
    }
    place('black', 'MARSHAL', 0, 0)
    place('white', 'MARSHAL', 8, 8)
    const general = place('black', 'GENERAL', 4, 1)
    const soldier = place('white', 'SOLDIER', 4, 6)
    const base = place('black', 'SOLDIER', 4, 2)
    place('white', 'SOLDIER', 7, 6)
    state().finishSetup()
    state().finishSetup()
    assert.equal(state().phase, 'play')
    assert.deepEqual(state().setupDone, { black: true, white: true })
    assert.equal(state().currentTurn, 'black')
    assert.equal(state().selectedReserveId, null)

    state().clickSquare(4, 1)
    assert.equal(state().selectedId, general)
    assert.ok(state().validMoves.some((m) => m.file === 5 && m.rank === 1 && m.actions.includes('MOVE')))
    state().clickSquare(8, 0)
    assert.equal(state().currentTurn, 'black', 'invalid destinations do not end a turn')
    state().clickSquare(5, 1)
    assert.equal(state().pieces.find((p) => p.id === general)?.file, 5)
    assert.equal(state().currentTurn, 'white')
    state().clickSquare(4, 6)
    assert.equal(state().selectedId, soldier)
    assert.ok(state().validMoves.some((m) => m.file === 4 && m.rank === 5))
    state().clickSquare(4, 5)
    assert.equal(state().currentTurn, 'black')
    assert.equal(state().pieces.find((p) => p.id === soldier)?.rank, 5)

    state().clickSquare(5, 1)
    state().clickSquare(4, 2)
    assert.equal(state().pieces.find((p) => p.id === general)?.stack, 1)
    assert.equal(state().currentTurn, 'white')
    state().clickSquare(4, 5)
    state().clickSquare(4, 4)
    assert.equal(state().currentTurn, 'black')
    // A ray hit on the buried model must select the top, not the base.
    state().selectPiece(base)
    assert.equal(state().selectedId, general)
    state().clickSquare(4, 4)
    assert.deepEqual(state().pendingChoice?.actions, ['STACK', 'CAPTURE'])
    assert.equal(state().currentTurn, 'black')
    state().resolvePendingChoice('ARATA')
    assert.equal(state().currentTurn, 'black')
    state().resolvePendingChoice('CAPTURE')
    assert.equal(state().pieces.find((p) => p.id === soldier)?.zone, 'captured')
    assert.equal(state().pieces.find((p) => p.id === general)?.rank, 4)
    assert.equal(state().currentTurn, 'white')
    assert.equal(state().pendingChoice, null)
    state().resetBoard()
  })

  it('waits for both players to finish even if the second player finishes first', () => {
    const state = () => useGungiStore.getState()
    state().resetBoard()
    state().selectSetupFirstPlayer('black')
    for (const [player, file, rank] of [['black', 0, 0], ['white', 8, 8]] as const) {
      const marshal = state().pieces.find((p) => p.player === player && p.type === 'MARSHAL')!
      state().selectReservePiece(marshal.id)
      state().clickSquare(file, rank)
    }
    // Black places another piece to give White the next setup turn.
    const soldier = state().pieces.find((p) => p.player === 'black' && p.type === 'SOLDIER')!
    state().selectReservePiece(soldier.id)
    state().clickSquare(1, 0)
    state().finishSetup()
    assert.equal(state().phase, 'setup')
    assert.equal(state().setupDone.white, true)
    assert.equal(state().setupDone.black, false)
    state().finishSetup()
    assert.equal(state().phase, 'play')
    assert.equal(state().currentTurn, 'black')
    state().resetBoard()
  })

  it('keeps Arata and Tactician betrayal choices legal and switches turns only on resolution', () => {
    const state = () => useGungiStore.getState()
    const piece = (type: PieceType, file: number, rank: number, player: Player, stack = 0) => ({
      ...makePiece(type, file, rank, player, stack),
      slot: 0, heldBy: null, rotation: 0, motion: 'settle' as const,
    })
    const blackMarshal = piece('MARSHAL', 0, 0, 'black')
    const whiteMarshal = piece('MARSHAL', 8, 8, 'white')
    const tactician = piece('TACTICIAN', 4, 1, 'black')
    const enemy = piece('SOLDIER', 4, 3, 'white')
    const reserve = { ...piece('SOLDIER', -1, -1, 'black'), zone: 'reserve' as const }
    const reserveTactician = { ...piece('TACTICIAN', -1, -1, 'black'), zone: 'reserve' as const }
    const start = (pieces: ReturnType<typeof piece>[]) => useGungiStore.setState({
      phase: 'play', playMode: 'local', currentTurn: 'black', pieces,
      capturedPieces: [], gameOver: null, selectedId: null, selectedReserveId: null,
      validMoves: [], validArataSquares: [], pendingChoice: null, pendingArataChoice: null,
      positionHistory: {},
    })
    start([blackMarshal, whiteMarshal, tactician, enemy, reserve])
    state().clickSquare(4, 1)
    state().clickSquare(4, 3)
    assert.ok(state().pendingChoice?.actions.includes('BETRAY'))
    state().clickSquare(0, 0)
    assert.equal(state().selectedId, tactician.id, 'choice cannot be interrupted by board clicks')
    assert.equal(state().currentTurn, 'black')
    state().resolvePendingChoice('BETRAY')
    assert.equal(state().currentTurn, 'white')
    assert.equal(state().pieces.find((p) => p.id === enemy.id)?.zone, 'captured')
    assert.equal(state().pieces.find((p) => p.id === reserve.id)?.zone, 'board')

    // Arata may exchange an enemy beneath a friendly top on a mixed tower.
    const friendlyTop = piece('SOLDIER', 4, 3, 'black', 1)
    const replacement = { ...reserve, id: 'replacement-soldier' }
    start([blackMarshal, whiteMarshal, enemy, friendlyTop, replacement, reserveTactician])
    state().selectReservePiece(reserveTactician.id)
    state().clickSquare(4, 3)
    assert.ok(state().pendingArataChoice)
    assert.equal(state().currentTurn, 'black')
    state().resolveArataBetrayal(true)
    assert.equal(state().currentTurn, 'white')
    assert.equal(state().pieces.find((p) => p.id === enemy.id)?.zone, 'captured')
    assert.equal(state().pieces.find((p) => p.id === reserveTactician.id)?.stack, 2)

    start([blackMarshal, whiteMarshal, reserve])
    state().selectReservePiece(reserve.id)
    state().clickSquare(8, 8)
    assert.equal(state().currentTurn, 'black', 'illegal Arata does not end the turn')
    state().clickSquare(1, 0)
    assert.equal(state().pieces.find((p) => p.id === reserve.id)?.zone, 'board')
    assert.equal(state().currentTurn, 'white')
    state().resetBoard()
  })
})

describe('Gungi 2022 Movement Engine', () => {
  it('registers movement patterns for all 14 canonical pieces', () => {
    for (const type of PIECE_ORDER) {
      assert.ok(MOVEMENT_PATTERNS[type], `Missing movement pattern for ${type}`)
      assert.equal(MOVEMENT_PATTERNS[type].type, type)
      assert.ok(MOVEMENT_PATTERNS[type].rays.length > 0, `${type} must have at least one ray`)
    }
  })

  it('orients directions symmetrically for Black and White', () => {
    assert.deepEqual(orientDirection([1, 2], 'black'), [1, 2])
    assert.deepEqual(orientDirection([1, 2], 'white'), [-1, -2])
  })

  it('returns no moves for pieces outside the board or not on top of a stack', () => {
    const { pieces, top } = makeTower('GENERAL', 4, 4, 3, 'black')
    assert.deepEqual(getValidMovesForPiece(pieces[0], pieces), [])
    assert.deepEqual(getValidMovesForPiece(pieces[1], pieces), [])
    assert.ok(getValidMovesForPiece(top, pieces).length > 0)

    const reservePiece: EnginePiece = { ...makePiece('SOLDIER', 0, 0), zone: 'reserve' }
    assert.deepEqual(getValidMovesForPiece(reservePiece, [reservePiece]), [])
  })

  it('prevents moves outside the 9×9 board', () => {
    const marshal = makePiece('MARSHAL', 0, 0, 'black')
    const moves = moveSet(marshal, [marshal])
    assert.equal(moves.size, 3)
    assert.ok(has(moves, 1, 0))
    assert.ok(has(moves, 0, 1))
    assert.ok(has(moves, 1, 1))
  })

  it('blocks rays from passing through occupied squares', () => {
    const gen = makePiece('GENERAL', 4, 4, 'black')
    const blocker = makePiece('SOLDIER', 4, 6, 'white')
    const moves = moveSet(gen, [gen, blocker])
    assert.ok(has(moves, 4, 5))
    assert.ok(has(moves, 4, 6), 'Occupied square is eligible for STACK/CAPTURE at equal tier')
    assert.equal(has(moves, 4, 7), false, 'Cannot pass through blocker')
    assert.equal(has(moves, 4, 8), false, 'Cannot pass through blocker')
  })

  describe('All 14 pieces across Tiers 1, 2, and 3', () => {
    it('MARSHAL (帥): 8 surrounding directions, scales with tier', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('MARSHAL', 4, 4, tier)
        const moves = moveSet(top, pieces)
        assert.equal(moves.size, 8 * tier)
      }
    })

    it('GENERAL (大): unlimited orthogonal, scaling diagonal', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('GENERAL', 4, 4, tier)
        const moves = moveSet(top, pieces)
        assert.ok(has(moves, 4, 8))
        assert.ok(has(moves, 8, 4))
        assert.ok(has(moves, 4 + tier, 4 + tier))
        assert.equal(has(moves, 4 + tier + 1, 4 + tier + 1), false)
      }
    })

    it('LIEUTENANT_GENERAL (中): unlimited diagonal, scaling orthogonal', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('LIEUTENANT_GENERAL', 4, 4, tier)
        const moves = moveSet(top, pieces)
        assert.ok(has(moves, 8, 8))
        assert.ok(has(moves, 0, 0))
        assert.ok(has(moves, 4, 4 + tier))
        assert.equal(has(moves, 4, 4 + tier + 1), false)
      }
    })

    it('MAJOR_GENERAL (小): orthogonal + forward diagonals, Black vs White', () => {
      for (const tier of [1, 2, 3] as const) {
        const b = makeTower('MAJOR_GENERAL', 4, 4, tier, 'black')
        const bm = moveSet(b.top, b.pieces)
        assert.ok(has(bm, 4 + tier, 4 + tier))
        assert.equal(has(bm, 5, 3), false)

        const w = makeTower('MAJOR_GENERAL', 4, 4, tier, 'white')
        const wm = moveSet(w.top, w.pieces)
        assert.ok(has(wm, 4 + tier, 4 - tier))
        assert.equal(has(wm, 5, 5), false)
      }
    })

    it('SAMURAI (侍): forward, forward diagonals, backward', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('SAMURAI', 4, 4, tier, 'black')
        assert.equal(moveSet(top, pieces).size, 4 * tier)
      }
    })

    it('LANCER (槍): 2+ forward, 1+ forward diagonals and back', () => {
      for (const tier of [1, 2, 3] as const) {
        const b = makeTower('LANCER', 4, 4, tier, 'black')
        const bm = moveSet(b.top, b.pieces)
        assert.ok(has(bm, 4, 4 + 1 + tier))
        assert.equal(has(bm, 5, 4), false)
      }
    })

    it('KNIGHT (馬): 2+ forward/back, 1+ left/right', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('KNIGHT', 4, 4, tier, 'black')
        const moves = moveSet(top, pieces)
        assert.ok(has(moves, 4, 4 + 1 + tier))
        assert.ok(has(moves, 4, 4 - 1 - tier))
        assert.equal(has(moves, 5, 5), false)
      }
    })

    it('NINJA (忍): 2+ in all 4 diagonal directions', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('NINJA', 4, 4, tier, 'black')
        assert.equal(moveSet(top, pieces).size, 4 * (1 + tier))
      }
    })

    it('FORTRESS (砦): forward, left/right, backward diagonals', () => {
      for (const tier of [1, 2, 3] as const) {
        const b = makeTower('FORTRESS', 4, 4, tier, 'black')
        assert.equal(moveSet(b.top, b.pieces).size, 5 * tier)
      }
    })

    it('SOLDIER (兵): 1/2/3 forward and backward', () => {
      for (const tier of [1, 2, 3] as const) {
        const { pieces, top } = makeTower('SOLDIER', 4, 4, tier, 'black')
        assert.equal(moveSet(top, pieces).size, 2 * tier)
      }
    })

    it('ARCHER (弓): jumpable forward & forward-diagonals with tower-height restriction', () => {
      const a2 = makeTower('ARCHER', 4, 4, 2, 'black')
      const lowWall = makeTower('SOLDIER', 4, 5, 2, 'white')
      const highWall = makeTower('SOLDIER', 5, 5, 3, 'white')
      const board = [...a2.pieces, ...lowWall.pieces, ...highWall.pieces]
      const moves = getValidMovesForPiece(a2.top, board)
      const set = new Set(moves.map((m) => squareKey(m.file, m.rank)))

      assert.ok(has(set, 4, 6))
      assert.equal(has(set, 6, 6), false, 'Tier 2 Archer blocked by Tier 3 tower NE')
      assert.equal(moves.find((m) => m.file === 4 && m.rank === 6)?.jumped, true)
    })

    it('TACTICIAN (謀): leaps over rank+1 forward, 1 back', () => {
      const b = makeTower('TACTICIAN', 4, 4, 1, 'black')
      const blocker = makeTower('SOLDIER', 4, 5, 3, 'white')
      const moves = moveSet(b.top, [...b.pieces, ...blocker.pieces])
      assert.equal(has(moves, 4, 5), false)
      assert.ok(has(moves, 4, 6))
    })

    it('MUSKETEER (筒): forward jump restricted by tower height', () => {
      const m1 = makePiece('MUSKETEER', 4, 4, 'black', 0)
      const t1 = makePiece('SOLDIER', 4, 5, 'white', 0)
      assert.ok(isValidMoveTarget(m1.id, 4, 6, [m1, t1]))

      const t2 = makeTower('SOLDIER', 4, 5, 2, 'white')
      assert.equal(isValidMoveTarget(m1.id, 4, 6, [m1, ...t2.pieces]), false)
    })

    it('CANNON (砲): skips 2 forward, tower-height restricted', () => {
      const c1 = makePiece('CANNON', 4, 3, 'black', 0)
      const low = makePiece('SOLDIER', 4, 5, 'white', 0)
      assert.ok(has(moveSet(c1, [c1, low]), 4, 6))

      const tall = makeTower('SOLDIER', 4, 5, 2, 'white')
      assert.equal(has(moveSet(c1, [c1, ...tall.pieces]), 4, 6), false)
    })
  })

  describe('Stacking (Tsuke) and Capturing rules', () => {
    it('offers optional all-or-nothing Tactician betrayal for a mixed tower when every matching piece is in reserve', () => {
      const tacticianBase = makePiece('SOLDIER', 2, 2, 'black', 0, 'tact-base')
      const tactician = makePiece('TACTICIAN', 2, 2, 'black', 1, 'tact')
      const targetBottom = makePiece('SOLDIER', 2, 4, 'white', 0, 'enemy-soldier')
      const targetFriendly = makePiece('KNIGHT', 2, 4, 'black', 1, 'friendly-knight')
      const reserveSoldier = { ...makePiece('SOLDIER', -1, -1, 'black', 0, 'reserve-soldier'), zone: 'reserve' as const }
      const pieces = [tacticianBase, tactician, targetBottom, targetFriendly, reserveSoldier]
      const move = getValidMovesForPiece(tactician, pieces).find((m) => m.file === 2 && m.rank === 4)!
      assert.ok(move.actions.includes('STACK'))
      assert.ok(move.actions.includes('BETRAY'))
      const result = executeMoveAction(pieces, tactician.id, 2, 4, 'BETRAY')!
      assert.equal(result.pieces.find((p) => p.id === 'enemy-soldier')?.zone, 'captured')
      assert.equal(result.pieces.find((p) => p.id === 'reserve-soldier')?.stack, 0)
      assert.equal(result.pieces.find((p) => p.id === 'reserve-soldier')?.zone, 'board')
      assert.equal(result.pieces.find((p) => p.id === 'friendly-knight')?.zone, 'board')
    })

    it('does not offer betrayal unless matching reserves cover every enemy piece in the tower', () => {
      const tactician = makePiece('TACTICIAN', 2, 2, 'black', 0, 'tact')
      const enemy = makePiece('SOLDIER', 2, 4, 'white', 0, 'enemy')
      const pieces = [tactician, enemy]
      const move = getValidMovesForPiece(tactician, pieces).find((m) => m.file === 2 && m.rank === 4)!
      assert.ok(move.actions.includes('STACK'))
      assert.equal(move.actions.includes('BETRAY'), false)
      assert.equal(executeMoveAction(pieces, tactician.id, 2, 4, 'BETRAY'), null)
    })

    it('allows friendly stacking (Tsuke) up to height 3, rejects stacking onto height 3', () => {
      const attacker = makeTower('SOLDIER', 4, 3, 1, 'black')
      const friend = makeTower('SAMURAI', 4, 4, 1, 'black')
      let board = [...attacker.pieces, ...friend.pieces]

      const moveInfo = getValidMovesForPiece(attacker.top, board).find(
        (m) => m.file === 4 && m.rank === 4,
      )
      assert.deepEqual(moveInfo?.actions, ['STACK'], 'Friendly tower allows STACK only')

      const res = executeMoveAction(board, attacker.top.id, 4, 4, 'STACK')
      assert.ok(res)
      assert.equal(res.newTier, 2)
      assert.equal(res.capturedPieces.length, 0)
      const moved = res.pieces.find((p) => p.id === attacker.top.id)!
      assert.equal(getPieceTier(moved), 2)

      // Cannot stack onto a height-3 friendly tower
      const mover3 = makeTower('GENERAL', 4, 3, 3, 'black')
      const fullFriend = makeTower('SOLDIER', 4, 4, 3, 'black')
      const fullMoves = getValidMovesForPiece(mover3.top, [...mover3.pieces, ...fullFriend.pieces])
      assert.equal(fullMoves.some((m) => m.file === 4 && m.rank === 4), false)
    })

    it('offers BOTH STACK and CAPTURE on enemy towers below height 3', () => {
      const attacker = makePiece('SOLDIER', 4, 3, 'black', 0)
      const enemy = makePiece('SOLDIER', 4, 4, 'white', 0)
      const board = [attacker, enemy]

      const moveInfo = getValidMovesForPiece(attacker, board).find(
        (m) => m.file === 4 && m.rank === 4,
      )
      assert.deepEqual(moveInfo?.actions, ['STACK', 'CAPTURE'])

      // Player chooses STACK (Tsuke onto enemy)
      const stacked = executeMoveAction(board, attacker.id, 4, 4, 'STACK')!
      assert.equal(stacked.newTier, 2)
      assert.equal(stacked.capturedPieces.length, 0)
      assert.equal(stacked.pieces.filter((p) => p.zone === 'board' && p.file === 4 && p.rank === 4).length, 2)

      // Player chooses CAPTURE
      const captured = executeMoveAction(board, attacker.id, 4, 4, 'CAPTURE')!
      assert.equal(captured.newTier, 1)
      assert.equal(captured.capturedPieces.length, 1)
      assert.equal(captured.pieces.find((p) => p.id === enemy.id)?.zone, 'captured')
    })

    it('rejects stacking or capturing when moving tier < target tower height', () => {
      const tier1 = makePiece('GENERAL', 4, 3, 'black', 0)
      const tier2Enemy = makeTower('SOLDIER', 4, 4, 2, 'white')
      const tier2Friend = makeTower('SOLDIER', 5, 3, 2, 'black')
      const board = [tier1, ...tier2Enemy.pieces, ...tier2Friend.pieces]

      const moves = getValidMovesForPiece(tier1, board)
      assert.equal(moves.some((m) => m.file === 4 && m.rank === 4), false)
      assert.equal(moves.some((m) => m.file === 5 && m.rank === 3), false)
      assert.equal(executeMoveAction(board, tier1.id, 4, 4, 'CAPTURE'), null)
      assert.equal(executeMoveAction(board, tier1.id, 4, 4, 'STACK'), null)
    })

    it('allows CAPTURE (but not STACK) on height-3 enemy tower', () => {
      const tier3 = makeTower('GENERAL', 4, 3, 3, 'black')
      const enemy3 = makeTower('SOLDIER', 4, 4, 3, 'white')
      const board = [...tier3.pieces, ...enemy3.pieces]

      const moveInfo = getValidMovesForPiece(tier3.top, board).find(
        (m) => m.file === 4 && m.rank === 4,
      )
      assert.deepEqual(moveInfo?.actions, ['CAPTURE'])

      const res = executeMoveAction(board, tier3.top.id, 4, 4, 'CAPTURE')!
      assert.equal(res.capturedPieces.length, 3)
      assert.equal(res.newTier, 1)
      for (const ep of enemy3.pieces) {
        assert.equal(res.pieces.find((p) => p.id === ep.id)?.zone, 'captured')
      }
    })

    it('on mixed-color tower CAPTURE: removes ALL enemy pieces and preserves friendly pieces underneath', () => {
      const attacker = makeTower('GENERAL', 4, 3, 3, 'black')
      // Mixed tower at (4,4): [Black Soldier (0), White Soldier (1), White Knight (2)]
      const friendlyUnder = makePiece('SOLDIER', 4, 4, 'black', 0, 'friendly-base')
      const enemyMid = makePiece('SOLDIER', 4, 4, 'white', 1, 'enemy-mid')
      const enemyTop = makePiece('KNIGHT', 4, 4, 'white', 2, 'enemy-top')
      const board = [...attacker.pieces, friendlyUnder, enemyMid, enemyTop]

      const res = executeMoveAction(board, attacker.top.id, 4, 4, 'CAPTURE')!
      assert.equal(res.capturedPieces.length, 2, 'Both enemy pieces captured permanently')
      assert.equal(res.pieces.find((p) => p.id === 'enemy-mid')?.zone, 'captured')
      assert.equal(res.pieces.find((p) => p.id === 'enemy-top')?.zone, 'captured')

      const preserved = res.pieces.find((p) => p.id === 'friendly-base')!
      assert.equal(preserved.zone, 'board')
      assert.equal(preserved.stack, 0)

      const newTop = res.pieces.find((p) => p.id === attacker.top.id)!
      assert.equal(newTop.stack, 1, 'Attacker sits atop preserved friendly piece (Tier 2)')
      assert.equal(res.newTier, 2)
    })

    it('protects Marshal from stacking while allowing Marshal capture to end the game', () => {
      // Friendly Marshal cannot be stacked on
      const friendMover = makePiece('GENERAL', 4, 3, 'black', 0)
      const friendMarshal = makePiece('MARSHAL', 4, 4, 'black', 0)
      const fMoves = getValidMovesForPiece(friendMover, [friendMover, friendMarshal])
      assert.equal(fMoves.some((m) => m.file === 4 && m.rank === 4), false)

      // Enemy Marshal can ONLY be captured (not stacked on)
      const enemyMarshal = makePiece('MARSHAL', 4, 4, 'white', 0)
      const board = [friendMover, enemyMarshal]
      const eInfo = getValidMovesForPiece(friendMover, board).find(
        (m) => m.file === 4 && m.rank === 4,
      )
      assert.deepEqual(eInfo?.actions, ['CAPTURE'])

      const res = executeMoveAction(board, friendMover.id, 4, 4, 'CAPTURE')!
      assert.equal(res.marshalCaptured, true)
      assert.equal(res.winner, 'black')
      assert.equal(res.pieces.find((p) => p.id === enemyMarshal.id)?.zone, 'captured')
    })
  })

  describe('Marshal safety and victory conditions', () => {
    it('recognizes a threatened Marshal and keeps only safe escape actions', () => {
      const marshal = makePiece('MARSHAL', 4, 4, 'black', 0, 'black-marshal')
      const enemyGeneral = makePiece('GENERAL', 0, 4, 'white', 0, 'white-general')
      const enemyMarshal = makePiece('MARSHAL', 8, 8, 'white', 0, 'white-marshal')
      const pieces = [marshal, enemyGeneral, enemyMarshal]
      assert.equal(isMarshalSafe(pieces, 'black'), false)
      const safeMoves = getSafeMovesForPiece(marshal, pieces)
      assert.ok(safeMoves.some((move) => move.file === 4 && move.rank === 5))
      assert.equal(safeMoves.some((move) => move.file === 3 && move.rank === 4), false)
      assert.equal(getMateResult(pieces, 'black'), null)
    })

    it('declares mate when no move leaves the Marshal safe, including while already threatened', () => {
      const marshal = makePiece('MARSHAL', 4, 4, 'black', 0, 'black-marshal')
      const threats = [
        makePiece('GENERAL', 0, 4, 'white', 0, 'west-general'),
        makePiece('GENERAL', 4, 0, 'white', 0, 'south-general'),
        makePiece('LIEUTENANT_GENERAL', 0, 0, 'white', 0, 'nw-lieutenant'),
        makePiece('LIEUTENANT_GENERAL', 0, 8, 'white', 0, 'sw-lieutenant'),
        makePiece('MARSHAL', 8, 8, 'white', 0, 'white-marshal'),
      ]
      const pieces = [marshal, ...threats]
      assert.equal(isMarshalSafe(pieces, 'black'), false)
      assert.deepEqual(getMateResult(pieces, 'black'), {
        winner: 'white',
        reason: 'Black has no move that keeps their Marshal safe (mate)',
      })
    })

    it('recognizes Marshal capture as an immediate win', () => {
      const attacker = makePiece('GENERAL', 4, 2, 'black', 0, 'attacker')
      const target = makePiece('MARSHAL', 4, 4, 'white', 0, 'target-marshal')
      const result = executeMoveAction([attacker, target], attacker.id, 4, 4, 'CAPTURE')!
      assert.equal(result.marshalCaptured, true)
      assert.equal(result.winner, 'black')
    })

    it('does not allow a move that exposes its own Marshal to capture', () => {
      const marshal = makePiece('MARSHAL', 4, 4, 'black', 0, 'black-marshal')
      const blocker = makePiece('GENERAL', 4, 3, 'black', 0, 'blocker')
      const attacker = makePiece('GENERAL', 4, 0, 'white', 0, 'attacker')
      const enemyMarshal = makePiece('MARSHAL', 8, 8, 'white', 0, 'white-marshal')
      const pieces = [marshal, blocker, attacker, enemyMarshal]
      assert.equal(isMarshalSafe(pieces, 'black'), true)
      const exposing = executeMoveAction(pieces, blocker.id, 3, 3, 'MOVE')!
      assert.equal(isMarshalSafe(exposing.pieces, 'black'), false)
      assert.ok(!getSafeMovesForPiece(blocker, pieces).some((m) => m.file === 3 && m.rank === 3))
    })
  })

  describe('Arata (新) reserve deployment rules', () => {
    function makeReserve(type: PieceType, player: Player, id = `res-${player}-${type}`): EnginePiece {
      return { id, type, player, zone: 'reserve', file: -1, rank: -1, stack: 0 }
    }

    it('deploys to empty square and removes piece from reserve', () => {
      const blackAnchor = makePiece('SOLDIER', 4, 2, 'black', 0)
      const reserve = makeReserve('KNIGHT', 'black')
      const board = [blackAnchor, reserve]

      const squares = getValidArataSquares('black', board)
      assert.ok(squares.some((sq) => sq.file === 0 && sq.rank === 2))
      assert.equal(squares.some((sq) => sq.file === 0 && sq.rank === 3), false, 'Beyond forward limit')

      const res = executeArata(board, reserve.id, 2, 1)
      assert.ok(res)
      assert.equal(res.action, 'ARATA')
      assert.equal(res.newTier, 1)
      const placed = res.pieces.find((p) => p.id === reserve.id)!
      assert.equal(placed.zone, 'board')
      assert.equal(placed.file, 2)
      assert.equal(placed.rank, 1)
      assert.equal(placed.stack, 0)
    })

    it('allows friendly-topped stacking up to height 3 and rejects height 3', () => {
      const friend1 = makePiece('SAMURAI', 4, 2, 'black', 0)
      const friend3 = makeTower('SOLDIER', 2, 2, 3, 'black')
      const reserve = makeReserve('LANCER', 'black')
      const board = [friend1, ...friend3.pieces, reserve]

      const squares = getValidArataSquares('black', board)
      const stackSq = squares.find((sq) => sq.file === 4 && sq.rank === 2)
      assert.ok(stackSq)
      assert.equal(stackSq.targetHeight, 1)
      assert.equal(squares.some((sq) => sq.file === 2 && sq.rank === 2), false, 'Height-3 tower rejected')

      const res = executeArata(board, reserve.id, 4, 2)!
      assert.equal(res.newTier, 2)
      assert.equal(res.deployedPiece.stack, 1)
    })

    it('never allows placement on enemy-topped tower or above a Marshal', () => {
      const blackFront = makePiece('SOLDIER', 4, 4, 'black', 0)
      const blackMarshal = makePiece('MARSHAL', 4, 0, 'black', 0)
      const enemySingle = makePiece('SOLDIER', 3, 3, 'white', 0)
      // Mixed tower topped by White at (5,3)
      const buriedFriendly = makePiece('SOLDIER', 5, 3, 'black', 0, 'buried-b')
      const enemyTop = makePiece('KNIGHT', 5, 3, 'white', 1, 'enemy-top-w')
      const reserve = makeReserve('ARCHER', 'black')
      const board = [blackFront, blackMarshal, enemySingle, buriedFriendly, enemyTop, reserve]

      const squares = getValidArataSquares('black', board)
      assert.equal(squares.some((sq) => sq.file === 3 && sq.rank === 3), false, 'Enemy single rejected')
      assert.equal(squares.some((sq) => sq.file === 5 && sq.rank === 3), false, 'Enemy-topped mixed tower rejected')
      assert.equal(squares.some((sq) => sq.file === 4 && sq.rank === 0), false, 'Marshal cannot be stacked on')
      assert.equal(executeArata(board, reserve.id, 3, 3), null)
      assert.equal(executeArata(board, reserve.id, 4, 0), null)
    })

    it('computes forward limit from visible top piece of each tower for both orientations', () => {
      // Black has a friendly piece buried under a White top at rank 6 — must NOT count!
      const buriedBlack = makePiece('SOLDIER', 2, 6, 'black', 0, 'buried-black')
      const coveringWhite = makePiece('SOLDIER', 2, 6, 'white', 1, 'cover-white')
      const visibleBlack = makePiece('SOLDIER', 4, 3, 'black', 0, 'vis-black')
      const visibleWhite = makePiece('SOLDIER', 6, 5, 'white', 0, 'vis-white')
      const board = [buriedBlack, coveringWhite, visibleBlack, visibleWhite]

      assert.equal(getForwardLimitRank('black', board), 3, 'Hidden Black piece under White does not extend limit')
      assert.equal(getForwardLimitRank('white', board), 5, 'White advances toward rank 0')

      const whiteRes = makeReserve('SAMURAI', 'white')
      const wSquares = getValidArataSquares('white', [...board, whiteRes])
      assert.ok(wSquares.some((sq) => sq.file === 0 && sq.rank === 5))
      assert.equal(wSquares.some((sq) => sq.file === 0 && sq.rank === 4), false, 'Beyond White forward limit')
    })

    it('switches turns cleanly after deployment', () => {
      assert.equal(nextPlayer('black'), 'white')
      assert.equal(nextPlayer('white'), 'black')
    })

    it('allows Arata Tactician betrayal, preserving tiers and capturing exchanged pieces', () => {
      const anchor = makePiece('SOLDIER', 4, 2, 'black', 0, 'anchor')
      const enemy = makePiece('SOLDIER', 4, 3, 'white', 0, 'enemy-soldier')
      const friendly = makePiece('KNIGHT', 4, 3, 'black', 1, 'friendly-knight')
      const tactician = { ...makePiece('TACTICIAN', -1, -1, 'black', 0, 'reserve-tact'), zone: 'reserve' as const }
      const matching = { ...makePiece('SOLDIER', -1, -1, 'black', 0, 'reserve-soldier'), zone: 'reserve' as const }
      const pieces = [anchor, enemy, friendly, tactician, matching]
      const betrayed = executeArata(pieces, tactician.id, 4, 3, true)!
      assert.equal(betrayed.pieces.find((p) => p.id === enemy.id)?.zone, 'captured')
      assert.equal(betrayed.pieces.find((p) => p.id === friendly.id)?.stack, 1)
      assert.equal(betrayed.pieces.find((p) => p.id === matching.id)?.zone, 'board')
      assert.equal(betrayed.pieces.find((p) => p.id === matching.id)?.stack, 0)
      assert.equal(betrayed.pieces.find((p) => p.id === tactician.id)?.stack, 2)
      assert.deepEqual(betrayed.capturedPieces.map((p) => p.id), [enemy.id])
      assert.equal(betrayed.pieces.find((p) => p.id === tactician.id)?.player, 'black')
    })

    it('rejects Arata betrayal without every matching reserve piece while allowing ordinary Arata', () => {
      const anchor = makePiece('SOLDIER', 4, 2, 'black', 0, 'anchor')
      const enemySoldier = makePiece('SOLDIER', 4, 3, 'white', 0, 'enemy-soldier')
      const friendlyKnight = makePiece('KNIGHT', 4, 3, 'black', 1, 'friendly-knight')
      const tactician = { ...makePiece('TACTICIAN', -1, -1, 'black', 0, 'reserve-tact'), zone: 'reserve' as const }
      const matching = { ...makePiece('LANCER', -1, -1, 'black', 0, 'reserve-lancer'), zone: 'reserve' as const }
      const pieces = [anchor, enemySoldier, friendlyKnight, tactician, matching]
      assert.equal(executeArata(pieces, tactician.id, 4, 3, true), null)
      const ordinary = executeArata(pieces, tactician.id, 4, 3)!
      assert.equal(ordinary.capturedPieces.length, 0)
      assert.equal(ordinary.pieces.find((p) => p.id === enemySoldier.id)?.zone, 'board')
    })
  })
})

describe('Store game-over and repetition guards', () => {
  it('plays a local click-style move, resolves capture, and alternates active-player turns', () => {
    const blackMarshal = asExhibitionPiece(makePiece('MARSHAL', 0, 0, 'black', 0, 'local-black-marshal'))
    const blackGeneral = asExhibitionPiece(makePiece('GENERAL', 4, 4, 'black', 0, 'local-black-general'))
    const whiteMarshal = asExhibitionPiece(makePiece('MARSHAL', 8, 8, 'white', 0, 'local-white-marshal'))
    const whiteSoldier = asExhibitionPiece(makePiece('SOLDIER', 4, 5, 'white', 0, 'local-white-soldier'))
    useGungiStore.setState({
      phase: 'play', playMode: 'local', currentTurn: 'black', gameOver: null,
      pieces: [blackMarshal, blackGeneral, whiteMarshal, whiteSoldier], capturedPieces: [],
      selectedId: null, selectedReserveId: null, validMoves: [], pendingChoice: null,
      pendingArataChoice: null, positionHistory: {},
    })

    useGungiStore.getState().selectPiece(blackGeneral.id)
    assert.ok(useGungiStore.getState().validMoves.some((move) => move.file === 4 && move.rank === 5 && move.actions.includes('CAPTURE')))
    useGungiStore.getState().moveSelectedTo(4, 5)
    assert.deepEqual(useGungiStore.getState().pendingChoice?.actions, ['STACK', 'CAPTURE'])
    useGungiStore.getState().resolvePendingChoice('CAPTURE')

    let state = useGungiStore.getState()
    assert.equal(state.currentTurn, 'white')
    assert.equal(state.pieces.find((piece) => piece.id === whiteSoldier.id)?.zone, 'captured')
    assert.ok(state.capturedPieces.some((piece) => piece.id === whiteSoldier.id))

    state.selectPiece(blackGeneral.id)
    assert.equal(useGungiStore.getState().selectedId, null, 'the inactive player cannot select a piece')
    useGungiStore.getState().selectPiece(whiteMarshal.id)
    useGungiStore.getState().moveSelectedTo(7, 8)
    state = useGungiStore.getState()
    assert.equal(state.currentTurn, 'black')
    assert.equal(state.pieces.find((piece) => piece.id === whiteMarshal.id)?.file, 7)
  })

  it('ignores every game action and repeated resignation after game over', () => {
    const initial = useGungiStore.getState()
    const reservePieces = createInitialPieces()
    const boardPiece = { ...reservePieces[0], zone: 'board' as const, file: 4, rank: 0, heldBy: null }
    const reservePiece = reservePieces[1]
    useGungiStore.setState({
      pieces: [boardPiece, ...reservePieces.slice(1)],
      gameOver: { winner: 'black', reason: 'fixture over' },
      currentTurn: 'black',
      selectedId: boardPiece.id,
      selectedReserveId: reservePiece.id,
      pendingChoice: { pieceId: boardPiece.id, file: boardPiece.file, rank: boardPiece.rank, actions: ['MOVE'] },
      pendingArataChoice: { pieceId: reservePiece.id, file: 0, rank: 0 },
    })
    const before = useGungiStore.getState()
    const protectedState = {
      pieces: before.pieces,
      capturedPieces: before.capturedPieces,
      currentTurn: before.currentTurn,
      gameOver: before.gameOver,
      positionHistory: before.positionHistory,
      selectedId: before.selectedId,
      selectedReserveId: before.selectedReserveId,
      pendingChoice: before.pendingChoice,
      pendingArataChoice: before.pendingArataChoice,
    }

    before.selectPiece(boardPiece.id)
    before.selectReservePiece(reservePiece.id)
    before.moveSelectedTo(0, 0)
    before.deployReserveTo(0, 0)
    before.stackSelectedTo(0, 0)
    before.captureSelectedTo(0, 0)
    before.resolvePendingChoice('MOVE')
    before.resolveArataBetrayal(true)
    before.cancelPendingChoice()
    before.resign()

    const after = useGungiStore.getState()
    assert.deepEqual({
      pieces: after.pieces,
      capturedPieces: after.capturedPieces,
      currentTurn: after.currentTurn,
      gameOver: after.gameOver,
      positionHistory: after.positionHistory,
      selectedId: after.selectedId,
      selectedReserveId: after.selectedReserveId,
      pendingChoice: after.pendingChoice,
      pendingArataChoice: after.pendingArataChoice,
    }, protectedState)
  })

  it('declares draw exactly on the fourth occurrence of the same full position', () => {
    const pieces = [
      asExhibitionPiece(makePiece('MARSHAL', 0, 0, 'black', 0, 'bm')),
      asExhibitionPiece(makePiece('MARSHAL', 8, 8, 'white', 0, 'wm')),
      { ...asExhibitionPiece(makePiece('KNIGHT', -1, -1, 'black', 0, 'hand-knight')), zone: 'reserve' as const },
    ]
    let history: Record<string, number> = {}
    for (let occurrence = 1; occurrence <= 4; occurrence++) {
      const result = recordPosition(history, pieces, 'black')
      history = result.history
      assert.equal(result.draw, occurrence === 4)
    }
  })

  it('distinguishes board layout, tower tiers, reserves and side to move', () => {
    const base = [
      asExhibitionPiece(makePiece('MARSHAL', 0, 0, 'black', 0, 'bm')),
      asExhibitionPiece(makePiece('MARSHAL', 8, 8, 'white', 0, 'wm')),
      { ...asExhibitionPiece(makePiece('KNIGHT', -1, -1, 'black', 0, 'hand-knight')), zone: 'reserve' as const },
    ]
    const baseKey = positionKey(base, 'black')
    const variants = [
      [asExhibitionPiece(makePiece('MARSHAL', 1, 0, 'black', 0, 'bm')), ...base.slice(1)],
      [asExhibitionPiece(makePiece('MARSHAL', 0, 0, 'black', 1, 'bm')), ...base.slice(1)],
      [base[0], base[1], { ...asExhibitionPiece(makePiece('LANCER', -1, -1, 'black', 0, 'hand-lancer')), zone: 'reserve' as const }],
    ]
    for (const variant of variants) {
      const result = recordPosition({ [baseKey]: 3 }, variant, 'black')
      assert.equal(result.draw, false)
      assert.equal(Object.values(result.history).reduce((sum, count) => sum + count, 0), 4)
    }
    assert.notEqual(positionKey(base, 'black'), positionKey(base, 'white'))
    assert.equal(recordPosition({ [baseKey]: 3 }, base, 'white').draw, false)
  })
})

describe('Official free setup draft', () => {
  it('places both Marshals through board-click dispatch and continues alternating setup', () => {
    const store = useGungiStore
    store.getState().resetBoard()
    store.getState().selectSetupFirstPlayer('black')
    const reserve = (player: Player, type: PieceType) => store.getState().pieces.find((piece) => piece.player === player && piece.type === type && piece.zone === 'reserve')!

    const blackMarshal = reserve('black', 'MARSHAL')
    store.getState().selectReservePiece(blackMarshal.id)
    store.getState().moveSelectedTo(4, 3)
    assert.equal(store.getState().pieces.find((piece) => piece.id === blackMarshal.id)?.zone, 'reserve', 'Black Marshal rejects a square outside home ranks')
    store.getState().moveSelectedTo(4, 0)
    assert.equal(store.getState().pieces.find((piece) => piece.id === blackMarshal.id)?.zone, 'board')
    assert.equal(store.getState().currentTurn, 'white')

    const whiteMarshal = reserve('white', 'MARSHAL')
    store.getState().selectReservePiece(whiteMarshal.id)
    store.getState().moveSelectedTo(4, 5)
    assert.equal(store.getState().pieces.find((piece) => piece.id === whiteMarshal.id)?.zone, 'reserve', 'Ivory Marshal rejects a square outside home ranks')
    store.getState().moveSelectedTo(4, 8)
    assert.equal(store.getState().pieces.find((piece) => piece.id === whiteMarshal.id)?.zone, 'board')
    assert.equal(store.getState().currentTurn, 'black')

    store.getState().selectReservePiece(reserve('black', 'SOLDIER').id)
    store.getState().moveSelectedTo(3, 1)
    assert.equal(store.getState().currentTurn, 'white')
    store.getState().selectReservePiece(reserve('white', 'SOLDIER').id)
    store.getState().moveSelectedTo(3, 7)
    assert.equal(store.getState().currentTurn, 'black')
    store.getState().finishSetup()
    store.getState().finishSetup()
    assert.equal(store.getState().phase, 'play')
    assert.equal(store.getState().currentTurn, 'black')
  })

  it('creates each player inventory in reserve with exactly 25 pieces', () => {
    const pieces = createInitialPieces()
    for (const player of ['black', 'white'] as const) {
      const side = pieces.filter((piece) => piece.player === player)
      assert.equal(side.length, 25)
      assert.ok(side.every((piece) => piece.zone === 'reserve'))
      for (const [type, count] of Object.entries(PIECE_INVENTORY)) {
        assert.equal(side.filter((piece) => piece.type === type).length, count)
      }
    }
  })

  it('requires a Marshal first and restricts draft placements to home ranks', () => {
    const blackMarshal = { ...makePiece('MARSHAL', -1, -1, 'black', 0, 'setup-bm'), zone: 'reserve' as const }
    const blackSoldier = { ...makePiece('SOLDIER', -1, -1, 'black', 0, 'setup-bs'), zone: 'reserve' as const }
    const pieces = [blackMarshal, blackSoldier]
    assert.equal(executeSetupPlacement(pieces, blackSoldier.id, 2, 0), null)
    const placed = executeSetupPlacement(pieces, blackMarshal.id, 4, 0)!
    assert.equal(placed.pieces.find((p) => p.id === blackMarshal.id)?.zone, 'board')
    assert.equal(executeSetupPlacement(placed.pieces, blackSoldier.id, 2, 3), null)
    assert.ok(getValidSetupSquares('black', placed.pieces).every((square) => square.rank <= 2))
  })

  it('alternates placements, permits the first player to finish early, and starts play after the second finishes', () => {
    const store = useGungiStore
    store.getState().resetBoard()
    const reserve = (player: Player, type: PieceType) => store.getState().pieces.find((p) => p.player === player && p.type === type && p.zone === 'reserve')!
    store.getState().selectReservePiece(reserve('black', 'MARSHAL').id)
    store.getState().deployReserveTo(4, 0)
    assert.equal(store.getState().pieces.filter((piece) => piece.zone === 'board').length, 0, 'setup remains locked until toss result is entered')
    store.getState().selectSetupFirstPlayer('black')
    assert.equal(store.getState().currentTurn, 'black')
    store.getState().selectReservePiece(reserve('black', 'MARSHAL').id)
    store.getState().deployReserveTo(4, 0)
    assert.equal(store.getState().currentTurn, 'white')
    store.getState().selectReservePiece(reserve('white', 'MARSHAL').id)
    store.getState().deployReserveTo(4, 8)
    assert.equal(store.getState().currentTurn, 'black')
    store.getState().finishSetup()
    assert.equal(store.getState().setupDone.black, true)
    assert.equal(store.getState().currentTurn, 'white')
    store.getState().selectReservePiece(reserve('white', 'SOLDIER').id)
    store.getState().deployReserveTo(4, 7)
    assert.equal(store.getState().currentTurn, 'white')
    store.getState().finishSetup()
    assert.equal(store.getState().phase, 'play')
    assert.equal(store.getState().currentTurn, 'black')
    assert.equal(store.getState().pieces.filter((piece) => piece.player === 'black' && piece.zone === 'reserve').length, 24)
    const blackMarshal = store.getState().pieces.find((piece) => piece.player === 'black' && piece.type === 'MARSHAL' && piece.zone === 'board')!
    store.getState().selectPiece(blackMarshal.id)
    store.getState().moveSelectedTo(5, 0)
    assert.equal(store.getState().currentTurn, 'white')
    const whiteMarshal = store.getState().pieces.find((piece) => piece.player === 'white' && piece.type === 'MARSHAL' && piece.zone === 'board')!
    store.getState().selectPiece(whiteMarshal.id)
    store.getState().moveSelectedTo(3, 8)
    assert.equal(store.getState().currentTurn, 'black')
  })

  it('uses Ivory as setup and first movement player when its Marshal lands closer', () => {
    const store = useGungiStore
    store.getState().resetBoard()
    store.getState().selectSetupFirstPlayer('white')
    assert.equal(store.getState().currentTurn, 'white')
    const reserve = (player: Player) => store.getState().pieces.find((piece) => piece.player === player && piece.type === 'MARSHAL' && piece.zone === 'reserve')!
    store.getState().selectReservePiece(reserve('white').id)
    store.getState().deployReserveTo(4, 8)
    assert.equal(store.getState().currentTurn, 'black')
    store.getState().selectReservePiece(reserve('black').id)
    store.getState().deployReserveTo(4, 0)
    store.getState().finishSetup()
    assert.equal(store.getState().currentTurn, 'black')
    store.getState().finishSetup()
    assert.equal(store.getState().phase, 'play')
    assert.equal(store.getState().currentTurn, 'white')
    assert.equal(store.getState().setupFirstPlayer, 'white')
  })

  it('restarts an unfinished setup without carrying selections or position history forward', () => {
    const store = useGungiStore
    const setupPieces = createInitialPieces()
    store.setState({
      phase: 'setup',
      setupDone: { black: true, white: false },
      currentTurn: 'white',
      pieces: [{ ...setupPieces[0], zone: 'board', file: 4, rank: 0, heldBy: null }, ...setupPieces.slice(1)],
      capturedPieces: [{ ...setupPieces[1], zone: 'captured' }],
      positionHistory: { stale: 3 },
      selectedId: 'old-piece',
      selectedReserveId: 'old-reserve',
      pendingChoice: { pieceId: 'old-piece', file: 1, rank: 1, actions: ['MOVE'] },
      pendingArataChoice: { pieceId: 'old-reserve', file: 1, rank: 1 },
      hoveredId: 'old-piece',
      hoveredSquare: { file: 1, rank: 1 },
    })
    store.getState().resetBoard()
    assertFreshMatchState()
  })

  it('restarts a completed match and clears captures, winner, reserves, and repetition history', () => {
    const store = useGungiStore
    const finishedPieces = createInitialPieces()
    store.setState({
      phase: 'play',
      setupDone: { black: true, white: true },
      currentTurn: 'white',
      pieces: finishedPieces.map((piece, index) => index === 0 ? { ...piece, zone: 'captured' as const } : piece),
      capturedPieces: [{ ...finishedPieces[0], zone: 'captured' }],
      gameOver: { winner: 'black', reason: 'fixture win' },
      positionHistory: { stale: 4 },
      selectedId: 'old-piece',
      selectedReserveId: 'old-reserve',
      pendingChoice: { pieceId: 'old-piece', file: 1, rank: 1, actions: ['MOVE'] },
      pendingArataChoice: { pieceId: 'old-reserve', file: 1, rank: 1 },
    })
    store.getState().resetBoard()
    assertFreshMatchState()
  })
})

describe('Basic local AI', () => {
  const aiState = (pieces: EnginePiece[], gameOver: unknown | null = null) => ({
    pieces, currentTurn: 'black' as const, phase: 'play' as const, gameOver,
  })

  it('scores Marshal safety, safe escape options, and exposed valuable pieces consistently', () => {
    const safe = [makePiece('MARSHAL', 4, 4, 'black'), makePiece('MARSHAL', 8, 8, 'white')]
    const threatened = [
      makePiece('MARSHAL', 4, 4, 'black'), makePiece('GENERAL', 0, 4, 'white'), makePiece('MARSHAL', 8, 8, 'white'),
    ]
    assert.ok(evaluateAiPosition(safe, 'black') > evaluateAiPosition(threatened, 'black'))

    const safelyAdvanced = [
      makePiece('MARSHAL', 0, 0, 'black'), makePiece('LIEUTENANT_GENERAL', 5, 5, 'black'),
      makePiece('GENERAL', 4, 8, 'white'), makePiece('MARSHAL', 8, 8, 'white'),
    ]
    const exposedAdvanced = safelyAdvanced.map((piece) => piece.id === 'white-GENERAL-4-8-0'
      ? { ...piece, file: 5 }
      : piece)
    assert.ok(evaluateAiPosition(safelyAdvanced, 'black') > evaluateAiPosition(exposedAdvanced, 'black'))
  })

  it('rewards mobile tower formations and safely reachable board space', () => {
    const stacked = [
      makePiece('MARSHAL', 0, 0, 'black'), makePiece('SOLDIER', 4, 4, 'black', 0),
      makePiece('GENERAL', 4, 4, 'black', 1), makePiece('MARSHAL', 8, 8, 'white'),
    ]
    const split = [
      makePiece('MARSHAL', 0, 0, 'black'), makePiece('SOLDIER', 4, 4, 'black'),
      makePiece('GENERAL', 5, 5, 'black'), makePiece('MARSHAL', 8, 8, 'white'),
    ]
    assert.ok(evaluateAiPosition(stacked, 'black') > evaluateAiPosition(split, 'black'))

    const open = [
      makePiece('MARSHAL', 0, 0, 'black'), makePiece('GENERAL', 4, 4, 'black'),
      ...[[0, 6], [1, 6], [2, 6], [3, 6]].map(([file, rank], i) => makePiece('SOLDIER', file, rank, 'black', 0, `control-open-${i}`)),
      makePiece('MARSHAL', 8, 8, 'white'),
    ]
    const crowded = [
      makePiece('MARSHAL', 0, 0, 'black'), makePiece('GENERAL', 4, 4, 'black'),
      ...[[4, 3], [4, 5], [3, 4], [5, 4]].map(([file, rank], i) => makePiece('SOLDIER', file, rank, 'black', 0, `control-crowded-${i}`)),
      makePiece('MARSHAL', 8, 8, 'white'),
    ]
    assert.ok(evaluateAiPosition(open, 'black') > evaluateAiPosition(crowded, 'black'))
  })

  it('values unexposed advancement and legal reserve deployment flexibility without extra material', () => {
    const backward = [
      makePiece('MARSHAL', 0, 0, 'black'), makePiece('GENERAL', 5, 2, 'black'),
      makePiece('GENERAL', 4, 8, 'white'), makePiece('MARSHAL', 8, 8, 'white'),
    ]
    const advanced = backward.map((piece) => piece.id === 'black-GENERAL-5-2-0' ? { ...piece, rank: 5 } : piece)
    assert.ok(evaluateAiPosition(advanced, 'black') > evaluateAiPosition(backward, 'black'))

    const reserveBase = [makePiece('MARSHAL', 0, 0, 'black'), makePiece('MARSHAL', 8, 8, 'white')]
    const diverseReserve = [
      ...reserveBase,
      { ...makePiece('KNIGHT', -1, -1, 'black', 0, 'flex-knight'), zone: 'reserve' as const },
      { ...makePiece('LANCER', -1, -1, 'black', 0, 'flex-lancer'), zone: 'reserve' as const },
    ]
    const repeatedReserve = [
      ...reserveBase,
      { ...makePiece('KNIGHT', -1, -1, 'black', 0, 'repeat-knight-a'), zone: 'reserve' as const },
      { ...makePiece('KNIGHT', -1, -1, 'black', 0, 'repeat-knight-b'), zone: 'reserve' as const },
    ]
    assert.ok(evaluateAiPosition(diverseReserve, 'black') > evaluateAiPosition(repeatedReserve, 'black'))
  })

  it('chooses only actions accepted by existing movement and Arata rules', () => {
    const pieces = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'ai-bm'),
      makePiece('SOLDIER', 4, 4, 'black', 0, 'ai-soldier'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'ai-wm'),
    ]
    const state = aiState(pieces)
    const action = chooseAiAction(state)!
    assert.ok(getAiCandidates(state).some((candidate) => JSON.stringify(candidate) === JSON.stringify(action)))
    if (action.kind === 'move') assert.ok(executeMoveAction(pieces, action.pieceId, action.file, action.rank, action.moveAction))
    else assert.ok(executeArata(pieces, action.pieceId, action.file, action.rank, action.betray))
  })

  it('returns no action after game over or during setup', () => {
    const pieces = [makePiece('MARSHAL', 0, 0, 'black', 0), makePiece('MARSHAL', 8, 8, 'white', 0)]
    assert.equal(chooseAiAction(aiState(pieces, { winner: 'white' })), null)
    assert.equal(chooseAiAction({ ...aiState(pieces), phase: 'setup' }), null)
  })

  it('never chooses a move that exposes its Marshal', () => {
    const pieces = [
      makePiece('MARSHAL', 4, 4, 'black', 0, 'safe-bm'),
      makePiece('GENERAL', 4, 3, 'black', 0, 'safety-blocker'),
      makePiece('GENERAL', 4, 0, 'white', 0, 'threat'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'safe-wm'),
    ]
    const action = chooseAiAction(aiState(pieces))!
    const result = action.kind === 'move'
      ? executeMoveAction(pieces, action.pieceId, action.file, action.rank, action.moveAction)!
      : executeArata(pieces, action.pieceId, action.file, action.rank, action.betray)!
    assert.equal(isMarshalSafe(result.pieces, 'black'), true)
    assert.notDeepEqual(action.kind === 'move' ? [action.pieceId, action.file, action.rank] : [], ['safety-blocker', 3, 3])
  })

  it('selects MOVE, STACK, CAPTURE and ARATA when those actions are the best legal choices', () => {
    const move = chooseAiAction(aiState([
      makePiece('MARSHAL', 0, 0, 'black', 0), makePiece('SOLDIER', 4, 4, 'black', 0), makePiece('MARSHAL', 8, 8, 'white', 0),
    ]))!
    assert.equal(move.kind, 'move')
    if (move.kind === 'move') assert.equal(move.moveAction, 'MOVE')

    const stack = chooseAiAction(aiState([
      makePiece('MARSHAL', 0, 0, 'black', 0), makePiece('GENERAL', 4, 4, 'black', 0),
      makePiece('SOLDIER', 4, 5, 'black', 0), makePiece('MARSHAL', 8, 8, 'white', 0),
    ]))!
    assert.equal(stack.kind, 'move')
    if (stack.kind === 'move') assert.equal(stack.moveAction, 'STACK')

    const capture = chooseAiAction(aiState([
      makePiece('MARSHAL', 0, 0, 'black', 0), makePiece('GENERAL', 4, 4, 'black', 0),
      makePiece('SOLDIER', 4, 5, 'white', 0), makePiece('MARSHAL', 8, 8, 'white', 0),
    ]))!
    assert.equal(capture.kind, 'move')
    if (capture.kind === 'move') assert.equal(capture.moveAction, 'CAPTURE')

    const arataState = aiState([
      makePiece('MARSHAL', 4, 0, 'black', 0), makePiece('MARSHAL', 8, 8, 'white', 0),
      { ...makePiece('GENERAL', -1, -1, 'black', 0, 'reserve-general'), zone: 'reserve' },
    ])
    const arata = chooseAiAction(arataState)!
    assert.equal(arata.kind, 'arata')
    assert.ok(simulateAiAction(arataState, arata))
  })

  it('takes an available winning Marshal capture', () => {
    const pieces = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'win-bm'),
      makePiece('GENERAL', 4, 0, 'black', 0, 'winning-general'),
      makePiece('MARSHAL', 4, 4, 'white', 0, 'losing-marshal'),
    ]
    const action = chooseAiAction(aiState(pieces))!
    assert.deepEqual(action, { kind: 'move', pieceId: 'winning-general', file: 4, rank: 4, moveAction: 'CAPTURE' })
  })

  it('searches the opponent reply and avoids an attractive capture that loses a General', () => {
    const pieces = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'reply-bm'),
      makePiece('GENERAL', 4, 3, 'black', 0, 'exposed-general'),
      makePiece('SOLDIER', 4, 4, 'white', 0, 'bait-soldier'),
      makePiece('GENERAL', 4, 8, 'white', 0, 'reply-general'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'reply-wm'),
    ]
    const action = chooseAiAction(aiState(pieces))!
    assert.notDeepEqual(action, { kind: 'move', pieceId: 'exposed-general', file: 4, rank: 4, moveAction: 'CAPTURE' })
    if (action.kind === 'move') {
      const next = executeMoveAction(pieces, action.pieceId, action.file, action.rank, action.moveAction)!
      assert.equal(isMarshalSafe(next.pieces, 'black'), true)
    }
  })

  it('search considers legal betrayal exchanges and keeps every generated action engine-valid', () => {
    const pieces = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'betray-bm'),
      makePiece('SOLDIER', 2, 2, 'black', 0, 'tactician-base'),
      makePiece('TACTICIAN', 2, 2, 'black', 1, 'betray-tactician'),
      makePiece('SOLDIER', 2, 4, 'white', 0, 'betray-target'),
      makePiece('KNIGHT', 2, 4, 'black', 1, 'tower-friend'),
      { ...makePiece('SOLDIER', -1, -1, 'black', 0, 'reserve-match'), zone: 'reserve' as const },
      makePiece('MARSHAL', 8, 8, 'white', 0, 'betray-wm'),
    ]
    const state = aiState(pieces)
    const candidates = getAiCandidates(state)
    for (const candidate of candidates) {
      const result = candidate.kind === 'move'
        ? executeMoveAction(pieces, candidate.pieceId, candidate.file, candidate.rank, candidate.moveAction)
        : executeArata(pieces, candidate.pieceId, candidate.file, candidate.rank, candidate.betray)
      assert.ok(result)
      assert.ok(isMarshalSafe(result.pieces, 'black') || ('marshalCaptured' in result && result.marshalCaptured))
    }
    const action = chooseAiAction(state)
    assert.ok(action)
    if (action?.kind === 'move' && action.moveAction === 'BETRAY') assert.equal(action.pieceId, 'betray-tactician')
    const betrayal = candidates.find((candidate) => candidate.kind === 'move' && candidate.moveAction === 'BETRAY')
    assert.ok(betrayal)
    const exchanged = simulateAiAction(state, betrayal!)
    assert.ok(exchanged?.pieces.some((piece) => piece.id === 'betray-target' && piece.zone === 'captured'))
    assert.ok(exchanged?.pieces.some((piece) => piece.id === 'reserve-match' && piece.zone === 'board'))
  })

  it('treats the fourth full-position occurrence as a draw without mutating real history', () => {
    const pieces = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'repeat-bm'),
      makePiece('GENERAL', 4, 4, 'black', 0, 'repeat-general'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'repeat-wm'),
      { ...makePiece('SOLDIER', -1, -1, 'black', 0, 'repeat-reserve'), zone: 'reserve' as const },
    ]
    const state = aiState(pieces)
    const history: Record<string, number> = {}
    for (const candidate of getAiCandidates(state)) {
      const result = candidate.kind === 'move'
        ? executeMoveAction(pieces, candidate.pieceId, candidate.file, candidate.rank, candidate.moveAction)
        : executeArata(pieces, candidate.pieceId, candidate.file, candidate.rank, candidate.betray)
      if (!result) continue
      const key = positionKey(result.pieces, 'white')
      history[key] = 3
    }
    const inputHistory = { ...history }
    const result = searchAiAction({ ...state, positionHistory: history })
    assert.ok(result.action)
    const simulated = simulateAiAction({ ...state, positionHistory: history }, result.action!)
    assert.equal(simulated?.draw, true)
    assert.deepEqual(history, inputHistory)
    assert.ok(result.nodesVisited <= 192)
  })

  it('reports search cutoffs and still returns an engine-legal action', () => {
    const pieces: EnginePiece[] = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'limit-bm'),
      makePiece('GENERAL', 4, 4, 'black', 0, 'limit-general'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'limit-wm'),
      ...Array.from({ length: 5 }, (_, index) => ({
        ...makePiece('SOLDIER', -1, -1, 'black', 0, `limit-reserve-${index}`), zone: 'reserve' as const,
      })),
    ]
    const result = searchAiAction(aiState(pieces))
    assert.ok(result.action)
    assert.equal(result.completed, false)
    assert.ok(result.cutoffReason)
    assert.ok(result.nodesVisited <= 192)
    assert.equal(result.rootEvaluationComplete, true)
    assert.equal(result.rootActionsEvaluated, getAiCandidates(aiState(pieces)).length)
    const action = result.action!
    assert.ok(action.kind === 'move'
      ? executeMoveAction(pieces, action.pieceId, action.file, action.rank, action.moveAction)
      : executeArata(pieces, action.pieceId, action.file, action.rank, action.betray))
  })

  it('preserves a Marshal win and every required defensive reply beyond the deeper-search root limit', () => {
    const winning = aiState([
      makePiece('MARSHAL', 0, 0, 'black', 0, 'root-win-bm'),
      makePiece('GENERAL', 4, 0, 'black', 0, 'root-win-general'),
      makePiece('MARSHAL', 4, 4, 'white', 0, 'root-win-wm'),
    ])
    const win = searchAiAction(winning, 'black', { maxDepth: 1, maxNodes: 1, maxRootActions: 1, timeBudgetMs: 1000 })
    assert.deepEqual(win.action, { kind: 'move', pieceId: 'root-win-general', file: 4, rank: 4, moveAction: 'CAPTURE' })
    assert.equal(win.rootEvaluationComplete, true)

    const threatened = aiState([
      makePiece('MARSHAL', 4, 4, 'black', 0, 'root-safe-bm'),
      makePiece('GENERAL', 0, 4, 'white', 0, 'root-threat-wg'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'root-safe-wm'),
    ])
    const defense = searchAiAction(threatened, 'black', { maxDepth: 1, maxNodes: 1, maxRootActions: 1, timeBudgetMs: 1000 })
    assert.ok(defense.action)
    assert.equal(defense.rootCandidatesSelected, getAiCandidates(threatened).length)
    const defended = defense.action!.kind === 'move'
      ? executeMoveAction(threatened.pieces, defense.action!.pieceId, defense.action!.file, defense.action!.rank, defense.action!.moveAction)!
      : executeArata(threatened.pieces, defense.action!.pieceId, defense.action!.file, defense.action!.rank, defense.action!.betray)!
    assert.equal(isMarshalSafe(defended.pieces, 'black'), true)
  })

  it('fully evaluates a reserve-heavy root wider than the node budget before returning its best preliminary action', () => {
    const pieces: EnginePiece[] = [
      makePiece('MARSHAL', 0, 0, 'black', 0, 'wide-bm'),
      makePiece('GENERAL', 4, 4, 'black', 0, 'wide-general'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'wide-wm'),
      ...(['SOLDIER', 'GENERAL', 'TACTICIAN', 'ARCHER', 'KNIGHT'] as const).map((type, index) => ({
        ...makePiece(type, -1, -1, 'black', 0, `wide-reserve-${index}`), zone: 'reserve' as const,
      })),
    ]
    const state = aiState(pieces)
    const legalActions = getAiCandidates(state)
    const result = searchAiAction(state, 'black', { timeBudgetMs: 1000 })
    assert.ok(legalActions.length > 192)
    assert.equal(result.rootEvaluationComplete, true)
    assert.equal(result.rootActionsEvaluated, legalActions.length)
    assert.equal(result.completedDepth, 1)
    assert.equal(result.cutoffReason, 'node-and-candidate-limits')
    assert.equal(result.rootCandidatesSelected, 96)
    assert.equal(result.rootCandidatesSearched, 96)
    assert.ok(result.action)
    assert.notDeepEqual(result.action, legalActions[0])
    assert.ok(legalActions.some((action) => JSON.stringify(action) === JSON.stringify(result.action)))
  })

  it('keeps the completed depth-one action when depth two hits the node budget', () => {
    const state = aiState([
      makePiece('MARSHAL', 0, 0, 'black', 0, 'iter-bm'),
      makePiece('GENERAL', 4, 4, 'black', 0, 'iter-general'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'iter-wm'),
    ])
    const shallow = searchAiAction(state, 'black', { maxDepth: 1, maxNodes: 24, timeBudgetMs: 1000 })
    const iterative = searchAiAction(state, 'black', { maxDepth: 3, maxNodes: 24, timeBudgetMs: 1000 })
    assert.equal(shallow.completed, true)
    assert.equal(shallow.completedDepth, 1)
    assert.equal(iterative.completed, false)
    assert.equal(iterative.completedDepth, 1)
    assert.deepEqual(iterative.action, shallow.action)
  })

  it('orders moves deterministically and returns a legal result under a time cutoff', () => {
    const state = aiState([
      makePiece('MARSHAL', 0, 0, 'black', 0, 'order-bm'),
      makePiece('GENERAL', 4, 4, 'black', 0, 'order-general'),
      makePiece('MARSHAL', 8, 8, 'white', 0, 'order-wm'),
    ])
    const first = searchAiAction(state, 'black', { maxDepth: 1, maxNodes: 24, timeBudgetMs: 1000 })
    const second = searchAiAction(state, 'black', { maxDepth: 1, maxNodes: 24, timeBudgetMs: 1000 })
    assert.deepEqual(first.action, second.action)
    assert.equal(first.nodesVisited, second.nodesVisited)

    const timed = searchAiAction(state, 'black', { maxDepth: 3, maxNodes: 192, timeBudgetMs: 0 })
    assert.equal(timed.completedDepth, 0)
    assert.equal(timed.cutoffReason, 'time-limit')
    assert.ok(timed.elapsedMs >= 0)
    assert.ok(timed.action)
    const action = timed.action!
    assert.ok(action.kind === 'move'
      ? executeMoveAction(state.pieces, action.pieceId, action.file, action.rank, action.moveAction)
      : executeArata(state.pieces, action.pieceId, action.file, action.rank, action.betray))
  })

  it('runs after the human turn and rejects human input during the AI turn', () => {
    const pieces = [
      asExhibitionPiece(makePiece('MARSHAL', 4, 0, 'black', 0, 'local-bm')),
      asExhibitionPiece(makePiece('MARSHAL', 4, 8, 'white', 0, 'local-wm')),
    ]
    useGungiStore.setState({
      phase: 'play', playMode: 'ai', humanPlayer: 'black', currentTurn: 'black', pieces,
      capturedPieces: [], gameOver: null, selectedId: null, selectedReserveId: null,
      validMoves: [], validArataSquares: [], pendingChoice: null, pendingArataChoice: null,
      positionHistory: {},
    })
    useGungiStore.getState().selectPiece('local-bm')
    useGungiStore.getState().moveSelectedTo(5, 0)
    assert.equal(useGungiStore.getState().currentTurn, 'white')
    const beforeHumanAttempt = useGungiStore.getState().pieces
    useGungiStore.getState().selectPiece('local-wm')
    assert.equal(useGungiStore.getState().selectedId, null)
    assert.equal(useGungiStore.getState().pieces, beforeHumanAttempt)
    useGungiStore.getState().performAiTurn()
    assert.equal(useGungiStore.getState().currentTurn, 'black')
    assert.equal(useGungiStore.getState().gameOver, null)
  })
})

function assertFreshMatchState() {
  const state = useGungiStore.getState()
  assert.equal(state.phase, 'setup')
  assert.equal(state.currentTurn, 'black')
  assert.equal(state.setupFirstPlayer, null)
  assert.deepEqual(state.setupDone, { black: false, white: false })
  assert.equal(state.gameOver, null)
  assert.equal(state.capturedPieces.length, 0)
  assert.equal(state.pieces.filter((piece) => piece.zone === 'board').length, 0)
  assert.equal(state.pieces.filter((piece) => piece.zone === 'captured').length, 0)
  for (const player of ['black', 'white'] as const) {
    assert.equal(state.pieces.filter((piece) => piece.player === player && piece.zone === 'reserve').length, 25)
  }
  assert.equal(Object.keys(state.positionHistory).length, 0)
  assert.equal(state.selectedId, null)
  assert.equal(state.selectedReserveId, null)
  assert.equal(state.pendingChoice, null)
  assert.equal(state.pendingArataChoice, null)
  assert.equal(state.hoveredId, null)
  assert.equal(state.hoveredSquare, null)
}
