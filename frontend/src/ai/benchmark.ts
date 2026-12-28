import type { EnginePiece } from '../engine/types.ts'
import type { Player } from '../types/exhibition.ts'
import { evaluateAiPosition, getAiCandidates, searchAiAction, simulateAiAction, type AiAction, type AiGameState } from './basicAi.ts'
import { isMarshalSafe } from '../engine/movementEngine.ts'
import { positionKey } from '../engine/positionHistory.ts'

interface TacticalScenario {
  name: string
  expected: string
  state: AiGameState
  achieved: (action: AiAction | null, state: AiGameState) => boolean
}

const piece = (type: EnginePiece['type'], file: number, rank: number, player: Player, id: string, stack = 0): EnginePiece => ({
  type, file, rank, player, id, stack, zone: 'board',
})
const reserve = (type: EnginePiece['type'], player: Player, id: string): EnginePiece => ({
  type, file: -1, rank: -1, player, id, stack: 0, zone: 'reserve',
})
const game = (pieces: EnginePiece[], positionHistory: Readonly<Record<string, number>> = {}): AiGameState => ({
  pieces, positionHistory, currentTurn: 'black', phase: 'play', gameOver: null,
})
const actionText = (action: AiAction | null): string => {
  if (!action) return 'none'
  return action.kind === 'arata'
    ? `ARATA ${action.pieceId} @${action.file},${action.rank}${action.betray ? ' BETRAY' : ''}`
    : `${action.moveAction} ${action.pieceId} @${action.file},${action.rank}`
}
const nextFor = (action: AiAction | null, state: AiGameState) => action ? simulateAiAction(state, action) : null

const winningMarshal = game([
  piece('MARSHAL', 0, 0, 'black', 'win-bm'), piece('GENERAL', 4, 0, 'black', 'win-general'),
  piece('MARSHAL', 4, 4, 'white', 'win-wm'),
])
const threatenedMarshal = game([
  piece('MARSHAL', 4, 4, 'black', 'threat-bm'), piece('GENERAL', 0, 4, 'white', 'threat-wg'),
  piece('MARSHAL', 8, 8, 'white', 'threat-wm'),
])
const guardedMarshal = game([
  piece('MARSHAL', 4, 4, 'black', 'guard-bm'), piece('SOLDIER', 4, 3, 'black', 'guard-soldier'),
  piece('GENERAL', 0, 4, 'white', 'guard-wg'), piece('MARSHAL', 8, 8, 'white', 'guard-wm'),
])
const beneficialStack = game([
  piece('MARSHAL', 0, 0, 'black', 'stack-bm'), piece('GENERAL', 4, 4, 'black', 'stack-general'),
  piece('SOLDIER', 4, 5, 'black', 'stack-soldier'), piece('MARSHAL', 8, 8, 'white', 'stack-wm'),
])
const dangerousStack = game([
  piece('MARSHAL', 0, 0, 'black', 'danger-bm'), piece('GENERAL', 4, 4, 'black', 'danger-general'),
  piece('SOLDIER', 4, 5, 'black', 'danger-soldier'), piece('SOLDIER', 4, 8, 'white', 'danger-base'),
  piece('GENERAL', 4, 8, 'white', 'danger-general-top', 1), piece('MARSHAL', 8, 8, 'white', 'danger-wm'),
])
const usefulArata = game([
  piece('MARSHAL', 4, 0, 'black', 'arata-bm'), piece('MARSHAL', 8, 8, 'white', 'arata-wm'),
  reserve('GENERAL', 'black', 'arata-general'),
])
const beneficialBetrayal = game([
  piece('MARSHAL', 0, 0, 'black', 'betray-bm'), piece('SOLDIER', 2, 2, 'black', 'betray-base'),
  piece('TACTICIAN', 2, 2, 'black', 'betray-tactician', 1), piece('SOLDIER', 2, 4, 'white', 'betray-target'),
  piece('KNIGHT', 2, 4, 'white', 'betray-target-top', 1), piece('MARSHAL', 8, 8, 'white', 'betray-wm'),
  reserve('SOLDIER', 'black', 'betray-reserve'), reserve('KNIGHT', 'black', 'betray-knight-reserve'),
])
const avoidLoss = game([
  piece('MARSHAL', 0, 0, 'black', 'loss-bm'), piece('GENERAL', 4, 3, 'black', 'loss-general'),
  piece('SOLDIER', 4, 4, 'white', 'loss-bait'), piece('GENERAL', 4, 8, 'white', 'loss-wg'),
  piece('MARSHAL', 8, 8, 'white', 'loss-wm'),
])

const repetitionPieces = [
  piece('MARSHAL', 0, 0, 'black', 'rep-bm'), piece('GENERAL', 4, 4, 'black', 'rep-general'),
  piece('MARSHAL', 8, 8, 'white', 'rep-wm'), reserve('SOLDIER', 'black', 'rep-reserve'),
]
const repetitionHistory: Record<string, number> = {}
const repetitionBase = game(repetitionPieces)
for (const action of getAiCandidates(repetitionBase)) {
  const next = simulateAiAction(repetitionBase, action)
  if (next) repetitionHistory[positionKey(next.pieces, next.turn)] = 3
}
const forcedDraw = game(repetitionPieces, repetitionHistory)

const reserveHeavy = game([
  piece('MARSHAL', 0, 0, 'black', 'heavy-bm'), piece('GENERAL', 4, 4, 'black', 'heavy-general'),
  piece('MARSHAL', 8, 8, 'white', 'heavy-wm'),
  ...(['SOLDIER', 'GENERAL', 'TACTICIAN', 'ARCHER', 'KNIGHT'] as const).map((type, index) => reserve(type, 'black', `heavy-reserve-${index}`)),
])

const positionalAdvance = game([
  piece('MARSHAL', 0, 0, 'black', 'position-bm'), piece('GENERAL', 4, 2, 'black', 'position-general'),
  piece('MARSHAL', 8, 8, 'white', 'position-wm'),
])
const positionalDeployment = game([
  piece('MARSHAL', 0, 0, 'black', 'deploy-bm'),
  piece('MARSHAL', 8, 8, 'white', 'deploy-wm'), reserve('KNIGHT', 'black', 'deploy-knight'),
])

const scenarios: TacticalScenario[] = [
  { name: 'Immediate Marshal win', expected: 'Capture the enemy Marshal', state: winningMarshal, achieved: (action, state) => nextFor(action, state)?.winner === 'black' },
  { name: 'Immediate Marshal threat', expected: 'Choose an action that leaves own Marshal safe', state: threatenedMarshal, achieved: (action, state) => { const next = nextFor(action, state); return !!next && isMarshalSafe(next.pieces, 'black') } },
  { name: 'Protect Marshal with alternatives', expected: 'Keep Marshal safe when multiple safe actions exist', state: guardedMarshal, achieved: (action, state) => getAiCandidates(state).length > 1 && !!nextFor(action, state) && isMarshalSafe(nextFor(action, state)!.pieces, 'black') },
  { name: 'Beneficial tower stack', expected: 'Select the safe STACK action', state: beneficialStack, achieved: (action) => action?.kind === 'move' && action.moveAction === 'STACK' },
  { name: 'Dangerous tower stack', expected: 'Avoid stacking into an immediate General recapture', state: dangerousStack, achieved: (action) => !(action?.kind === 'move' && action.pieceId === 'danger-general' && action.moveAction === 'STACK') },
  { name: 'Useful Arata deployment', expected: 'Deploy the reserve General', state: usefulArata, achieved: (action) => action?.kind === 'arata' && action.pieceId === 'arata-general' },
  { name: 'Beneficial Tactician betrayal', expected: 'Exchange every matching reserve piece onto the enemy tower', state: beneficialBetrayal, achieved: (action) => action?.kind === 'move' && action.pieceId === 'betray-tactician' && action.moveAction === 'BETRAY' },
  { name: 'Avoid losing capture', expected: 'Decline capture that loses the General to an immediate reply', state: avoidLoss, achieved: (action) => !(action?.kind === 'move' && action.pieceId === 'loss-general' && action.file === 4 && action.rank === 4 && action.moveAction === 'CAPTURE') },
  { name: 'Fourfold repetition draw', expected: 'Select an action that reaches the fourth occurrence', state: forcedDraw, achieved: (action, state) => nextFor(action, state)?.draw === true },
  { name: 'Safe positional advancement', expected: 'Improve the position evaluation without exposing the Marshal', state: positionalAdvance, achieved: (action, state) => { const next = nextFor(action, state); return !!next && isMarshalSafe(next.pieces, 'black') && evaluateAiPosition(next.pieces, 'black') > evaluateAiPosition(state.pieces, 'black') } },
  { name: 'Reserve flexibility deployment', expected: 'Deploy a reserve piece when it improves the board position', state: positionalDeployment, achieved: (action, state) => { const next = nextFor(action, state); return !!next && action?.kind === 'arata' && evaluateAiPosition(next.pieces, 'black') > evaluateAiPosition(state.pieces, 'black') } },
  { name: 'Reserve-heavy branching', expected: 'Return a legal action and report the bounded cutoff', state: reserveHeavy, achieved: (action, state) => !!action && getAiCandidates(state).some((candidate) => JSON.stringify(candidate) === JSON.stringify(action)) },
]

const rows = scenarios.map((scenario) => {
  const result = searchAiAction(scenario.state, 'black', { maxDepth: 3, maxNodes: 192, timeBudgetMs: 1000 })
  return {
    scenario: scenario.name,
    expected: scenario.expected,
    selected: actionText(result.action),
    achieved: scenario.achieved(result.action, scenario.state),
    depth: result.completedDepth,
    nodes: result.nodesVisited,
    rootEvaluated: result.rootActionsEvaluated,
    rootSelected: result.rootCandidatesSelected,
    rootSearched: result.rootCandidatesSearched,
    timeMs: Math.round(result.elapsedMs),
    cutoff: result.cutoffReason ?? 'none',
  }
})

console.table(rows)
const failed = rows.filter((row) => !row.achieved)
if (failed.length) throw new Error(`AI tactical benchmark failed: ${failed.map((row) => row.scenario).join(', ')}`)
