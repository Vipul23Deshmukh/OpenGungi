import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PIECE_ORDER, type PieceType } from '../config/pieces.ts'
import type { Player } from '../types/exhibition.ts'
import { MOVEMENT_PATTERNS } from './movementConfig.ts'
import {
  executeArata,
  executeMoveAction,
  getForwardLimitRank,
  getPieceTier,
  getValidArataSquares,
  getValidMovesForPiece,
  isValidMoveTarget,
  nextPlayer,
  orientDirection,
  squareKey,
} from './movementEngine.ts'
import type { EnginePiece } from './types.ts'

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
  })
})
