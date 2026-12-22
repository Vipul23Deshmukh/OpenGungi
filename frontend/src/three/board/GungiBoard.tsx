import { useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import {
  BOARD_HEIGHT,
  BOARD_OUTER_SIZE,
  BOARD_SIZE,
  FILES,
  FRAME_PADDING,
  GRID_SPAN,
  RANKS,
  TILE_PITCH,
  TILE_SIZE,
  TILE_SURFACE_Y,
  TILE_THICKNESS,
  getTerritory,
  squareToWorld,
} from '../../config/board'
import { squareKey } from '../../engine/movementEngine'
import { useGungiStore } from '../../store/useGungiStore'
import { getBoardMaterials, getGoldMaterial } from '../materials'
import { getCoordinateTexture } from '../textures'

function CoordinateLabel({
  label,
  position,
  size = 0.34,
}: {
  label: string
  position: [number, number, number]
  size?: number
}) {
  const texture = useMemo(() => getCoordinateTexture(label), [label])

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

function CornerBracket({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  const gold = getGoldMaterial()
  const arm = 0.42
  const thick = 0.055
  const h = 0.032

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[arm / 2 - thick / 2, 0, 0]} material={gold} castShadow>
        <boxGeometry args={[arm, h, thick]} />
      </mesh>
      <mesh position={[0, 0, arm / 2 - thick / 2]} material={gold} castShadow>
        <boxGeometry args={[thick, h, arm]} />
      </mesh>
      <mesh position={[0.04, h * 0.45, 0.04]} material={gold}>
        <cylinderGeometry args={[0.026, 0.026, 0.02, 12]} />
      </mesh>
    </group>
  )
}

export function GungiBoard() {
  const hoveredSquare = useGungiStore((s) => s.hoveredSquare)
  const selectedId = useGungiStore((s) => s.selectedId)
  const selectedReserveId = useGungiStore((s) => s.selectedReserveId)
  const validMoves = useGungiStore((s) => s.validMoves)
  const validArataSquares = useGungiStore((s) => s.validArataSquares)
  const showLabels = useGungiStore((s) => s.showLabels)
  const showZones = useGungiStore((s) => s.showZones)
  const hoverSquare = useGungiStore((s) => s.hoverSquare)
  const moveSelectedTo = useGungiStore((s) => s.moveSelectedTo)

  const validMoveMap = useMemo(() => {
    const map = new Map<string, (typeof validMoves)[number]>()
    for (const move of validMoves) {
      map.set(squareKey(move.file, move.rank), move)
    }
    return map
  }, [validMoves])

  const validArataMap = useMemo(() => {
    const map = new Map<string, (typeof validArataSquares)[number]>()
    for (const sq of validArataSquares) {
      map.set(squareKey(sq.file, sq.rank), sq)
    }
    return map
  }, [validArataSquares])

  const boardMats = getBoardMaterials()
  const gold = getGoldMaterial()

  const tiles = useMemo(() => {
    const result: Array<{ file: number; rank: number; territory: 'black' | 'central' | 'white' }> = []
    for (let rank = 0; rank < BOARD_SIZE; rank++) {
      for (let file = 0; file < BOARD_SIZE; file++) {
        result.push({ file, rank, territory: getTerritory(rank) })
      }
    }
    return result
  }, [])

  const innerTrimSpan = GRID_SPAN + 0.16
  const outerTrimSpan = BOARD_OUTER_SIZE - 0.18
  const labelOffset = GRID_SPAN / 2 + FRAME_PADDING * 0.56

  // Gold divider lines demarcating Black (1–3), Central (4–6), and Ivory (7–9) territories
  const zoneDividersZ = [1.5 * TILE_PITCH, -1.5 * TILE_PITCH]

  const cornerOff = BOARD_OUTER_SIZE / 2 - 0.08

  return (
    <group name="gungi-board">
      {/* Main dark polished wood cabinet body */}
      <mesh
        position={[0, -BOARD_HEIGHT / 2 - 0.015, 0]}
        receiveShadow
        castShadow
        material={boardMats.frame}
      >
        <boxGeometry args={[BOARD_OUTER_SIZE, BOARD_HEIGHT, BOARD_OUTER_SIZE]} />
      </mesh>

      {/* Stepped lower plinth for luxury tabletop presence */}
      <mesh
        position={[0, -BOARD_HEIGHT - 0.08, 0]}
        receiveShadow
        castShadow
        material={boardMats.plinth}
      >
        <boxGeometry args={[BOARD_OUTER_SIZE + 0.28, 0.14, BOARD_OUTER_SIZE + 0.28]} />
      </mesh>

      {/* Subtle gold plinth reveal trim */}
      <mesh position={[0, -BOARD_HEIGHT - 0.012, 0]} material={gold}>
        <boxGeometry args={[BOARD_OUTER_SIZE + 0.12, 0.018, BOARD_OUTER_SIZE + 0.12]} />
      </mesh>

      {/* Gold recessed bed beneath the 9×9 tiles so gaps gleam like fine gold inlay */}
      <mesh position={[0, -0.016, 0]} receiveShadow material={gold}>
        <boxGeometry args={[GRID_SPAN + 0.06, 0.02, GRID_SPAN + 0.06]} />
      </mesh>

      {/* Inner gold border strips framing the 9×9 grid */}
      {[
        { pos: [0, 0.008, innerTrimSpan / 2] as [number, number, number], size: [innerTrimSpan + 0.04, 0.018, 0.036] as [number, number, number] },
        { pos: [0, 0.008, -innerTrimSpan / 2] as [number, number, number], size: [innerTrimSpan + 0.04, 0.018, 0.036] as [number, number, number] },
        { pos: [innerTrimSpan / 2, 0.008, 0] as [number, number, number], size: [0.036, 0.018, innerTrimSpan + 0.04] as [number, number, number] },
        { pos: [-innerTrimSpan / 2, 0.008, 0] as [number, number, number], size: [0.036, 0.018, innerTrimSpan + 0.04] as [number, number, number] },
      ].map((strip, idx) => (
        <mesh key={`inner-${idx}`} position={strip.pos} material={gold}>
          <boxGeometry args={strip.size} />
        </mesh>
      ))}

      {/* Outer gold perimeter inlay */}
      {[
        { pos: [0, 0.005, outerTrimSpan / 2] as [number, number, number], size: [outerTrimSpan, 0.012, 0.022] as [number, number, number] },
        { pos: [0, 0.005, -outerTrimSpan / 2] as [number, number, number], size: [outerTrimSpan, 0.012, 0.022] as [number, number, number] },
        { pos: [outerTrimSpan / 2, 0.005, 0] as [number, number, number], size: [0.022, 0.012, outerTrimSpan] as [number, number, number] },
        { pos: [-outerTrimSpan / 2, 0.005, 0] as [number, number, number], size: [0.022, 0.012, outerTrimSpan] as [number, number, number] },
      ].map((strip, idx) => (
        <mesh key={`outer-${idx}`} position={strip.pos} material={gold}>
          <boxGeometry args={strip.size} />
        </mesh>
      ))}

      {/* Territory divider inlays between ranks 3–4 and 6–7 */}
      {showZones &&
        zoneDividersZ.map((z, idx) => (
          <mesh key={`zone-div-${idx}`} position={[0, TILE_SURFACE_Y + 0.003, z]} material={gold}>
            <boxGeometry args={[GRID_SPAN + 0.14, 0.01, 0.052]} />
          </mesh>
        ))}

      {/* Corner brass brackets */}
      <CornerBracket position={[-cornerOff, 0.004, -cornerOff]} rotationY={0} />
      <CornerBracket position={[cornerOff, 0.004, -cornerOff]} rotationY={-Math.PI / 2} />
      <CornerBracket position={[cornerOff, 0.004, cornerOff]} rotationY={Math.PI} />
      <CornerBracket position={[-cornerOff, 0.004, cornerOff]} rotationY={Math.PI / 2} />

      {/* Center star inlay (hoshi) */}
      <mesh position={[0, TILE_SURFACE_Y + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} material={gold}>
        <ringGeometry args={[0.065, 0.095, 24]} />
      </mesh>

      {/* Interactive 9×9 tiles */}
      {tiles.map(({ file, rank, territory }) => {
        const [x, , z] = squareToWorld(file, rank)
        const isHovered = hoveredSquare?.file === file && hoveredSquare?.rank === rank
        const isChecker = (file + rank) % 2 === 0
        const key = squareKey(file, rank)
        const moveInfo = validMoveMap.get(key)
        const arataInfo = validArataMap.get(key)
        const isValidTarget = Boolean(moveInfo)
        const isArataTarget = Boolean(arataInfo)
        const isArataStack = (arataInfo?.targetHeight ?? 0) > 0
        const canStack = moveInfo?.actions.includes('STACK') ?? false
        const canCapture = moveInfo?.actions.includes('CAPTURE') ?? false
        const isJumpTarget = moveInfo?.jumped === true
        const hasAnySelection = Boolean(selectedId || selectedReserveId)

        const fillColor =
          canStack && canCapture
            ? '#d9a441'
            : canCapture
              ? '#c94c4c'
              : canStack
                ? '#5697d4'
                : isJumpTarget
                  ? '#7fd1b9'
                  : '#e6c26e'

        const ringColor =
          canStack && canCapture
            ? '#f5cb6e'
            : canCapture
              ? '#f07167'
              : canStack
                ? '#7ec0f7'
                : isJumpTarget
                  ? '#9be7d0'
                  : '#f4d587'

        const baseMat = !showZones
          ? boardMats.tileUniform
          : territory === 'black'
            ? boardMats.tileBlack
            : territory === 'central'
              ? boardMats.tileCentral
              : boardMats.tileWhite

        const handleClick = (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          if (selectedId || selectedReserveId) {
            moveSelectedTo(file, rank)
          }
        }

        const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          hoverSquare({ file, rank })
          if (hasAnySelection) document.body.style.cursor = 'pointer'
        }

        const handlePointerOut = () => {
          const cur = useGungiStore.getState().hoveredSquare
          if (cur?.file === file && cur?.rank === rank) {
            hoverSquare(null)
          }
          if (!useGungiStore.getState().hoveredId) {
            document.body.style.cursor = 'auto'
          }
        }

        return (
          <group key={`${file}-${rank}`} position={[x, 0, z]}>
            <mesh
              position={[0, TILE_SURFACE_Y - TILE_THICKNESS / 2, 0]}
              receiveShadow
              material={baseMat}
              onClick={handleClick}
              onPointerOver={handlePointerOver}
              onPointerOut={handlePointerOut}
            >
              <boxGeometry args={[TILE_SIZE, TILE_THICKNESS, TILE_SIZE]} />
            </mesh>

            {/* Very subtle tonal checker sheen for crisp square readability */}
            {isChecker && (
              <mesh position={[0, TILE_SURFACE_Y + 0.0008, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[TILE_SIZE - 0.01, TILE_SIZE - 0.01]} />
                <meshBasicMaterial color="#000000" transparent opacity={0.14} depthWrite={false} />
              </mesh>
            )}

            {/* Valid movement / Tsuke / Capture destination highlight */}
            {isValidTarget && (
              <group position={[0, TILE_SURFACE_Y + 0.0045, 0]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[TILE_SIZE - 0.04, TILE_SIZE - 0.04]} />
                  <meshBasicMaterial
                    color={fillColor}
                    transparent
                    opacity={isHovered ? 0.38 : canCapture || canStack ? 0.24 : 0.16}
                    depthWrite={false}
                  />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
                  <ringGeometry args={[canCapture ? 0.24 : 0.11, canCapture ? 0.31 : 0.155, 28]} />
                  <meshBasicMaterial
                    color={ringColor}
                    transparent
                    opacity={isHovered ? 0.95 : 0.72}
                    depthWrite={false}
                  />
                </mesh>
                {canStack && canCapture && (
                  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0015, 0]}>
                    <ringGeometry args={[0.13, 0.18, 28]} />
                    <meshBasicMaterial
                      color="#7ec0f7"
                      transparent
                      opacity={0.85}
                      depthWrite={false}
                    />
                  </mesh>
                )}
              </group>
            )}

            {/* Valid Arata (新) reserve deployment highlight */}
            {isArataTarget && (
              <group position={[0, TILE_SURFACE_Y + 0.0045, 0]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[TILE_SIZE - 0.04, TILE_SIZE - 0.04]} />
                  <meshBasicMaterial
                    color={isArataStack ? '#38bdf8' : '#34d399'}
                    transparent
                    opacity={isHovered ? 0.36 : 0.16}
                    depthWrite={false}
                  />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
                  <ringGeometry args={[isArataStack ? 0.22 : 0.1, isArataStack ? 0.28 : 0.145, 28]} />
                  <meshBasicMaterial
                    color={isArataStack ? '#7dd3fc' : '#6ee7b7'}
                    transparent
                    opacity={isHovered ? 0.94 : 0.65}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            )}

            {/* Interactive hover & target highlight */}
            {isHovered && !isValidTarget && !isArataTarget && (
              <mesh position={[0, TILE_SURFACE_Y + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[TILE_SIZE - 0.03, TILE_SIZE - 0.03]} />
                <meshBasicMaterial
                  color={hasAnySelection ? '#c98863' : '#c9a65d'}
                  transparent
                  opacity={hasAnySelection ? 0.18 : 0.14}
                  depthWrite={false}
                />
              </mesh>
            )}
          </group>
        )
      })}

      {/* Coordinate labels A–I and 1–9 on all four borders */}
      {showLabels && (
        <group name="board-coordinates">
          {FILES.map((label, file) => {
            const x = (file - 4) * TILE_PITCH
            return (
              <group key={`file-${label}`}>
                <CoordinateLabel label={label} position={[x, 0.016, labelOffset]} />
                <CoordinateLabel label={label} position={[x, 0.016, -labelOffset]} />
              </group>
            )
          })}
          {RANKS.map((rankNum, rank) => {
            const z = (4 - rank) * TILE_PITCH
            const label = String(rankNum)
            return (
              <group key={`rank-${label}`}>
                <CoordinateLabel label={label} position={[-labelOffset, 0.016, z]} />
                <CoordinateLabel label={label} position={[labelOffset, 0.016, z]} />
              </group>
            )
          })}
        </group>
      )}
    </group>
  )
}
