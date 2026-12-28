import { useEffect, useMemo, useState } from 'react'
import { formatSquare } from '../config/board'
import { PIECE_DEFINITIONS, type PieceType } from '../config/pieces'
import { useGungiStore } from '../store/useGungiStore'
import type { CameraPreset } from '../types/exhibition'

const PRESET_BUTTONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'top', label: 'Top' },
  { id: 'opposite', label: 'Opposite' },
]

export function Hud() {
  const [showRules, setShowRules] = useState(false)
  const pieces = useGungiStore((s) => s.pieces)
  const capturedPieces = useGungiStore((s) => s.capturedPieces)
  const currentTurn = useGungiStore((s) => s.currentTurn)
  const phase = useGungiStore((s) => s.phase)
  const setupDone = useGungiStore((s) => s.setupDone)
  const setupFirstPlayer = useGungiStore((s) => s.setupFirstPlayer)
  const playMode = useGungiStore((s) => s.playMode)
  const humanPlayer = useGungiStore((s) => s.humanPlayer)
  const selectedId = useGungiStore((s) => s.selectedId)
  const selectedReserveId = useGungiStore((s) => s.selectedReserveId)
  const pendingChoice = useGungiStore((s) => s.pendingChoice)
  const pendingArataChoice = useGungiStore((s) => s.pendingArataChoice)
  const gameOver = useGungiStore((s) => s.gameOver)
  const cameraMode = useGungiStore((s) => s.cameraMode)
  const showLabels = useGungiStore((s) => s.showLabels)
  const showZones = useGungiStore((s) => s.showZones)
  const log = useGungiStore((s) => s.log)

  const selectReservePiece = useGungiStore((s) => s.selectReservePiece)
  const setCameraPreset = useGungiStore((s) => s.setCameraPreset)
  const resetCamera = useGungiStore((s) => s.resetCamera)
  const resetBoard = useGungiStore((s) => s.resetBoard)
  const resign = useGungiStore((s) => s.resign)
  const finishSetup = useGungiStore((s) => s.finishSetup)
  const selectSetupFirstPlayer = useGungiStore((s) => s.selectSetupFirstPlayer)
  const setPlayMode = useGungiStore((s) => s.setPlayMode)
  const setHumanPlayer = useGungiStore((s) => s.setHumanPlayer)
  const performAiTurn = useGungiStore((s) => s.performAiTurn)
  const resolvePendingChoice = useGungiStore((s) => s.resolvePendingChoice)
  const cancelPendingChoice = useGungiStore((s) => s.cancelPendingChoice)
  const resolveArataBetrayal = useGungiStore((s) => s.resolveArataBetrayal)
  const toggleLabels = useGungiStore((s) => s.toggleLabels)
  const toggleZones = useGungiStore((s) => s.toggleZones)

  const selectedPiece = selectedId ? pieces.find((p) => p.id === selectedId) : null
  const selectedDef = selectedPiece ? PIECE_DEFINITIONS[selectedPiece.type] : null
  const selectedReserve = selectedReserveId
    ? pieces.find((p) => p.id === selectedReserveId)
    : null

  const activeReserveGroups = useMemo(() => {
    const map = new Map<PieceType, { firstId: string; count: number }>()
    for (const p of pieces) {
      if (p.zone !== 'reserve' || p.player !== currentTurn) continue
      const existing = map.get(p.type)
      if (existing) {
        existing.count++
      } else {
        map.set(p.type, { firstId: p.id, count: 1 })
      }
    }
    return [...map.entries()]
  }, [pieces, currentTurn])

  useEffect(() => {
    if (phase !== 'play' || gameOver || playMode !== 'ai' || currentTurn === humanPlayer) return
    const timer = window.setTimeout(() => performAiTurn(), 180)
    return () => window.clearTimeout(timer)
  }, [phase, gameOver, playMode, currentTurn, humanPlayer, performAiTurn])

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-7">
      {/* Top Row: Title & Camera Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        {/* Title plaque + Turn pill */}
        <header className="pointer-events-auto select-none">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl font-semibold tracking-[0.22em] text-[#f3e1ba] sm:text-4xl">
              GUNGI
            </h1>
            <span className="font-jp text-lg text-[#c9a252]/90">軍儀</span>
            <span
              className={`ml-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] ${
                currentTurn === 'black'
                  ? 'border-[#d4ae5e]/50 bg-[#14100c]/85 text-[#f0dca8]'
                  : 'border-[#c9b493]/70 bg-[#ede2ce]/90 text-[#241c14]'
              }`}
            >
              {phase === 'setup' && !setupFirstPlayer ? 'Choose First Player' : phase === 'setup' ? `Setup · ${currentTurn === 'black' ? 'Black' : 'Ivory'} Places` : `${currentTurn === 'black' ? 'Black' : 'Ivory'} Turn`}
            </span>
            {setupFirstPlayer && (
              <span className="rounded-full border border-[#d4ae5e]/30 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] text-[#d9bc7a]">
                {setupFirstPlayer === 'black' ? 'Black' : 'Ivory'} moves first
              </span>
            )}
          </div>
          <div className="mt-1.5 h-px w-36 bg-gradient-to-r from-[#d4ae5e]/80 via-[#d4ae5e]/30 to-transparent" />
          <p className="mt-1.5 text-[11px] font-light uppercase tracking-[0.28em] text-[#cbbca3]/70">
            3D Tabletop Strategy
          </p>
        </header>

        {/* Camera & Display Controls */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-[#c9a252]/20 bg-[#100c09]/75 p-1.5 backdrop-blur-md">
          {phase === 'setup' && (
            <>
              <select aria-label="Game mode" value={playMode} onChange={(event) => setPlayMode(event.target.value as 'local' | 'ai')} className="rounded-lg border border-[#c9a252]/25 bg-[#15100c] px-2 py-1.5 text-[10px] uppercase tracking-[0.08em] text-[#e8d19e]">
                <option value="local">Two Players</option>
                <option value="ai">Human vs AI</option>
              </select>
              {playMode === 'ai' && (
                <select aria-label="Human color" value={humanPlayer} onChange={(event) => setHumanPlayer(event.target.value as 'black' | 'white')} className="rounded-lg border border-[#c9a252]/25 bg-[#15100c] px-2 py-1.5 text-[10px] uppercase tracking-[0.08em] text-[#e8d19e]">
                  <option value="black">Human: Black</option>
                  <option value="white">Human: Ivory</option>
                </select>
              )}
              <div className="mx-1 h-4 w-px bg-[#c9a252]/20" />
            </>
          )}
          {PRESET_BUTTONS.map((btn) => {
            const active = cameraMode === btn.id
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCameraPreset(btn.id)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] uppercase transition-all ${
                  active
                    ? 'bg-[#c9a252]/22 text-[#f6e5bf] ring-1 ring-[#d4ae5e]/55'
                    : 'text-[#bfb099]/80 hover:bg-[#c9a252]/10 hover:text-[#f0e2c4]'
                }`}
              >
                {btn.label}
              </button>
            )
          })}

          <div className="mx-1 h-4 w-px bg-[#c9a252]/20" />

          <button
            type="button"
            onClick={toggleLabels}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase transition-all ${
              showLabels
                ? 'text-[#e8d19e] hover:bg-[#c9a252]/12'
                : 'text-[#8c7e6a] hover:bg-[#c9a252]/10'
            }`}
          >
            Labels
          </button>
          <button
            type="button"
            onClick={toggleZones}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase transition-all ${
              showZones
                ? 'text-[#e8d19e] hover:bg-[#c9a252]/12'
                : 'text-[#8c7e6a] hover:bg-[#c9a252]/10'
            }`}
          >
            Zones
          </button>

          <div className="mx-1 h-4 w-px bg-[#c9a252]/20" />

          <button
            type="button"
            onClick={resetCamera}
            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase text-[#d8c49a] transition-all hover:bg-[#c9a252]/15"
          >
            Reset View
          </button>
          <button
            type="button"
            onClick={resetBoard}
            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase text-[#d8c49a] transition-all hover:bg-[#c9a252]/15"
          >
            New Match
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase text-[#d8c49a] transition-all hover:bg-[#c9a252]/15"
          >
            How to Play
          </button>
          {phase === 'setup' && setupFirstPlayer && (
            <button type="button" onClick={finishSetup} disabled={!pieces.some((p) => p.player === currentTurn && p.type === 'MARSHAL' && p.zone === 'board') || setupDone[currentTurn]} className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase text-[#e8d19e] transition-all hover:bg-[#c9a252]/15 disabled:cursor-not-allowed disabled:opacity-40">
              {setupDone[currentTurn] ? 'Done' : 'Finish Setup'}
            </button>
          )}
          {!gameOver && (
            <button type="button" onClick={resign} className="cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] tracking-[0.1em] uppercase text-[#d8a49a] transition-all hover:bg-[#b83d3d]/15">
              Resign
            </button>
          )}
        </div>
      </div>

      {showRules && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="how-to-play-title" className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#d4ae5e]/45 bg-[#100c09]/97 px-6 py-5 text-[#e8dcc6] shadow-2xl sm:px-8">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 id="how-to-play-title" className="font-display text-xl font-semibold uppercase tracking-[0.14em] text-[#f5e4be]">How to Play</h2>
              <button type="button" onClick={() => setShowRules(false)} className="cursor-pointer rounded-lg border border-white/20 px-3 py-1.5 text-xs uppercase tracking-wider text-[#d8c49a] hover:bg-white/10">Close</button>
            </div>
            <div className="space-y-3 text-sm leading-relaxed text-[#d4c7b1]">
              <p><strong className="text-[#f0dca8]">Setup:</strong> Choose which Marshal landed closer to the center. Players then take turns placing from their reserve in their home three ranks. Place the Marshal first; each player may finish setup early. When both finish, normal play starts with the selected first player.</p>
              <p><strong className="text-[#f0dca8]">Turns and movement:</strong> On your turn, select one of your pieces. Legal destinations are highlighted. Click a destination to move; where more than one action is legal, choose from the action buttons. Only the active player can act.</p>
              <p><strong className="text-[#f0dca8]">Towers and capture:</strong> Stack (Tsuke) onto a friendly-topped tower when the engine marks it legal; towers can be at most three pieces tall. Capture an enemy tower when offered. Captured enemy pieces leave play, while friendly pieces in that tower remain.</p>
              <p><strong className="text-[#f0dca8]">Arata (新):</strong> Instead of moving a board piece, select a reserve piece and deploy it to a highlighted empty square or friendly-topped tower. The engine enforces the forward limit, tower height and Marshal restrictions.</p>
              <p><strong className="text-[#f0dca8]">Tactician betrayal:</strong> When a Tactician has a legal betrayal option, choose Betrayal to exchange every enemy piece in the target tower. Matching pieces for the entire exchange must be in reserve; the exchange is all-or-nothing. Choosing the regular action declines betrayal.</p>
              <p><strong className="text-[#f0dca8]">Winning:</strong> Capture the opposing Marshal or leave the opponent with no legal action that keeps their Marshal safe. The fourth occurrence of the same full position is a draw. You can also resign from the current match.</p>
            </div>
          </section>
        </div>
      )}

      {/* Center overlay: Stack (Tsuke) vs Capture choice or Game Over */}
      {(pendingChoice || pendingArataChoice || gameOver || (phase === 'setup' && !setupFirstPlayer)) && (
        <div className="pointer-events-auto self-center">
          {gameOver ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#d4ae5e]/50 bg-[#100c09]/92 px-8 py-6 text-center shadow-2xl backdrop-blur-lg">
              <span className="font-jp text-3xl text-[#f0dca8]">帥</span>
              <h2 className="font-display text-2xl font-semibold tracking-[0.18em] text-[#f5e4be] uppercase">
                {gameOver.winner === null ? 'Draw' : `${gameOver.winner === 'black' ? 'Black' : 'Ivory'} Wins`}
              </h2>
              <p className="text-xs tracking-[0.08em] text-[#cbbca3]/85">{gameOver.reason}</p>
              <button
                type="button"
                onClick={resetBoard}
                className="mt-1 cursor-pointer rounded-lg border border-[#d4ae5e]/60 bg-[#c9a252]/20 px-5 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#f7e7c1] transition hover:bg-[#c9a252]/32"
              >
                New Match
              </button>
            </div>
          ) : phase === 'setup' && !setupFirstPlayer ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#d4ae5e]/50 bg-[#100c09]/95 px-7 py-5 text-center shadow-2xl backdrop-blur-lg">
              <span className="font-jp text-2xl text-[#f0dca8]">帥</span>
              <h2 className="font-display text-lg font-semibold tracking-[0.14em] text-[#f5e4be] uppercase">Choose First Player</h2>
              <p className="max-w-md text-xs leading-relaxed text-[#cbbca3]/85">Release one Black and one Ivory Marshal above the board center. Select the color that landed closer to the center.</p>
              <div className="flex items-center gap-2.5">
                <button type="button" onClick={() => selectSetupFirstPlayer('black')} className="cursor-pointer rounded-lg border border-[#d4ae5e]/60 bg-[#c9a252]/20 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#f7e7c1]">Black landed closer</button>
                <button type="button" onClick={() => selectSetupFirstPlayer('white')} className="cursor-pointer rounded-lg border border-[#c9b493]/70 bg-[#ede2ce]/90 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[#241c14]">Ivory landed closer</button>
              </div>
            </div>
          ) : pendingArataChoice ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#d4ae5e]/40 bg-[#100c09]/90 px-6 py-4 shadow-2xl backdrop-blur-lg">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#e0c78b]">Tactician Arata · {formatSquare(pendingArataChoice.file, pendingArataChoice.rank)}</div>
              <div className="flex items-center gap-2.5">
                <button type="button" onClick={() => resolveArataBetrayal(true)} className="cursor-pointer rounded-lg border border-[#d4ae5e]/60 bg-[#c9a252]/20 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#f7e7c1]">Betrayal (返)</button>
                <button type="button" onClick={() => resolveArataBetrayal(false)} className="cursor-pointer rounded-lg border border-white/20 px-4 py-2 text-[11px] uppercase tracking-[0.1em] text-[#cbbca3]">Arata only</button>
                <button type="button" onClick={cancelPendingChoice} className="cursor-pointer rounded-lg px-3 py-2 text-[11px] uppercase tracking-[0.1em] text-[#a99b86]">Cancel</button>
              </div>
            </div>
          ) : pendingChoice ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#d4ae5e]/40 bg-[#100c09]/90 px-6 py-4 shadow-2xl backdrop-blur-lg">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#e0c78b]">
                Choose Action · {formatSquare(pendingChoice.file, pendingChoice.rank)}
              </div>
              <div className="flex items-center gap-2.5">
                {pendingChoice.actions.includes('STACK') && (
                  <button
                    type="button"
                    onClick={() => resolvePendingChoice('STACK')}
                    className="cursor-pointer rounded-lg border border-[#7ec0f7]/60 bg-[#3a7cb8]/25 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#cbe6fd] transition hover:bg-[#3a7cb8]/40"
                  >
                    Stack (Tsuke)
                  </button>
                )}
                {pendingChoice.actions.includes('CAPTURE') && (
                  <button
                    type="button"
                    onClick={() => resolvePendingChoice('CAPTURE')}
                    className="cursor-pointer rounded-lg border border-[#f07167]/60 bg-[#b83d3d]/25 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#fbd0cc] transition hover:bg-[#b83d3d]/40"
                  >
                    Capture
                  </button>
                )}
                {pendingChoice.actions.includes('BETRAY') && (
                  <button
                    type="button"
                    onClick={() => resolvePendingChoice('BETRAY')}
                    className="cursor-pointer rounded-lg border border-[#d4ae5e]/60 bg-[#c9a252]/20 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#f7e7c1] transition hover:bg-[#c9a252]/35"
                  >
                    Betrayal (返)
                  </button>
                )}
                <button
                  type="button"
                  onClick={cancelPendingChoice}
                  className="cursor-pointer rounded-lg px-3 py-2 text-[11px] uppercase tracking-[0.1em] text-[#a99b86] transition hover:text-[#f0e2c4]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Bottom Row: Selected Piece / Arata Reserve Tray & Activity */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="pointer-events-auto flex flex-col gap-2">
          {/* Selected Piece Inspector or Arata Reserve Hint */}
          {selectedPiece && selectedDef ? (
            <div className="flex items-center gap-4 rounded-xl border border-[#c9a252]/30 bg-[#100c09]/82 px-4 py-3 backdrop-blur-md">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full border font-jp text-2xl ${
                  selectedPiece.player === 'black'
                    ? 'border-[#d4ae5e]/70 bg-[#18130f] text-[#f0dca8]'
                    : 'border-[#9e7c38]/70 bg-[#ede2ce] text-[#241c14]'
                }`}
              >
                {selectedDef.kanji}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg font-medium tracking-wide text-[#f4e4c1]">
                    {selectedDef.displayName}
                  </span>
                  <span className="rounded border border-[#c9a252]/30 px-1.5 py-0.5 text-[10px] uppercase tracking-[0.14em] text-[#d9bc7a]">
                    {formatSquare(selectedPiece.file, selectedPiece.rank)}
                  </span>
                </div>
                <p className="text-[11px] tracking-[0.08em] text-[#b9aa93]/80">
                  {selectedPiece.player === 'black' ? 'Black Lacquer' : 'Aged Ivory'} ·{' '}
                  {selectedDef.silhouette} · Tier {selectedPiece.stack + 1}
                </p>
              </div>
            </div>
          ) : selectedReserve ? (
            <div className="rounded-xl border border-[#34d399]/40 bg-[#0d1814]/82 px-4 py-2.5 text-[11px] tracking-[0.12em] text-[#a7f3d0] backdrop-blur-md">
              {phase === 'setup' ? 'Setup: place ' : 'Arata (新): click a highlighted square to deploy '}
              <span className="font-jp text-sm text-[#ecfdf5]">
                {PIECE_DEFINITIONS[selectedReserve.type].kanji}
              </span>{' '}
              {PIECE_DEFINITIONS[selectedReserve.type].displayName}
            </div>
          ) : null}

          {/* Setup reserve or Arata (新) reserve tray */}
          {!gameOver && (phase !== 'play' || playMode !== 'ai' || currentTurn === humanPlayer) && activeReserveGroups.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#c9a252]/20 bg-[#100c09]/78 px-2.5 py-2 backdrop-blur-md">
              <span className="mr-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#c9a252]/85">
                {phase === 'setup' ? 'Setup pieces' : 'Arata 新'}
              </span>
              {activeReserveGroups.map(([type, { firstId, count }]) => {
                const def = PIECE_DEFINITIONS[type]
                const isActive =
                  selectedReserve?.type === type && selectedReserve.player === currentTurn
                return (
                  <button
                    key={type}
                    type="button"
                    aria-label={`${def.displayName} reserve pieces, ${count} available`}
                    title={`Deploy ${def.displayName} (×${count})`}
                    onClick={() => selectReservePiece(firstId)}
                    className={`relative flex min-h-12 min-w-[4.25rem] cursor-pointer flex-col items-center justify-center rounded-lg border px-1.5 py-1 transition-all ${
                      isActive
                        ? 'border-[#6ee7b7]/80 bg-[#134e3a]/70 text-[#ecfdf5] ring-1 ring-[#34d399]/60'
                        : currentTurn === 'black'
                          ? 'border-[#d4ae5e]/30 bg-[#1b1510] text-[#f0dca8] hover:border-[#d4ae5e]/70'
                          : 'border-[#9e7c38]/40 bg-[#e8dcc6] text-[#241c14] hover:border-[#6f5422]'
                    }`}
                  >
                    <span className="font-jp text-sm leading-4">{def.kanji}</span>
                    <span className="w-16 whitespace-normal break-words text-center font-sans text-[8px] leading-3 tracking-normal">{def.displayName}</span>
                    {count > 1 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c9a252] px-1 font-sans text-[9px] font-semibold text-[#120d09]">
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
          {!gameOver && phase === 'play' && playMode === 'ai' && currentTurn !== humanPlayer && (
            <div className="rounded-xl border border-[#c9a252]/20 bg-[#100c09]/78 px-3 py-2 text-[10px] uppercase tracking-[0.14em] text-[#d9bc7a]">AI thinking</div>
          )}
        </div>

        {/* Latest action ticker + captured count */}
        <div className="flex items-center gap-2">
          {capturedPieces.length > 0 && (
            <div className="rounded-lg border border-[#f07167]/25 bg-[#1a0d0d]/70 px-3 py-2 text-[11px] tracking-[0.1em] text-[#f2b5af] backdrop-blur-sm">
              Captured: {capturedPieces.length}
            </div>
          )}
          {log[0] && (
            <div className="rounded-lg border border-[#c9a252]/15 bg-[#100c09]/60 px-3.5 py-2 text-[11px] tracking-[0.08em] text-[#cbbca3]/75 backdrop-blur-sm">
              {log[0].text}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
