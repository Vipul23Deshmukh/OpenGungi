import { useMemo } from 'react'
import { PIECE_DEFINITIONS, type PieceType } from '../../config/pieces'
import type { Player } from '../../types/exhibition'
import { getPieceMaterials, type PieceMaterialSet } from '../materials'
import { getKanjiTexture } from '../textures'
import {
  box,
  circle,
  cone,
  cyl,
  getBaseRingGeometry,
  getCrescentGeometry,
  getGunbaiFanGeometry,
  getKnightCrestGeometry,
  getSpearheadGeometry,
  getTokenBaseGeometry,
  lathe,
  octa,
  sphere,
  torus,
} from './geometryCache'
import { PIECE_RENDER_CONFIG } from './pieceConfig'

interface ProceduralPieceProps {
  type: PieceType
  player: Player
  hovered?: boolean
  selected?: boolean
}

function KanjiMedallion({
  kanji,
  player,
  position,
  rotation = [0, 0, 0],
  radius = 0.125,
}: {
  kanji: string
  player: Player
  position: [number, number, number]
  rotation?: [number, number, number]
  radius?: number
}) {
  const texture = useMemo(() => getKanjiTexture(kanji, player), [kanji, player])
  const mats = getPieceMaterials(player)
  const rimGeo = useMemo(() => cyl('med-rim', radius * 1.07, radius * 1.09, 0.018, 28), [radius])
  const faceGeo = useMemo(() => circle('med-face', radius, 28), [radius])

  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={rimGeo} material={mats.gold} rotation={[Math.PI / 2, 0, 0]} castShadow />
      <mesh geometry={faceGeo} position={[0, 0, 0.011]}>
        <meshStandardMaterial
          map={texture}
          bumpMap={texture}
          bumpScale={0.004}
          roughness={player === 'black' ? 0.3 : 0.36}
          metalness={player === 'black' ? 0.34 : 0.05}
        />
      </mesh>
    </group>
  )
}

function TurnedBase({ type, mats }: { type: PieceType; mats: PieceMaterialSet }) {
  const cfg = PIECE_RENDER_CONFIG[type]
  const baseGeo = useMemo(
    () => getTokenBaseGeometry(cfg.baseRadius, cfg.octagonalBase),
    [cfg.baseRadius, cfg.octagonalBase],
  )
  const ringGeo = useMemo(
    () => getBaseRingGeometry(cfg.baseRadius, cfg.octagonalBase),
    [cfg.baseRadius, cfg.octagonalBase],
  )

  return (
    <group>
      <mesh geometry={baseGeo} material={mats.body} castShadow receiveShadow />
      <mesh geometry={ringGeo} position={[0, 0.068, 0]} material={mats.gold} castShadow receiveShadow />
    </group>
  )
}

function DualCrest({
  kanji,
  player,
  y,
  zOffset,
  radius = 0.11,
}: {
  kanji: string
  player: Player
  y: number
  zOffset: number
  radius?: number
}) {
  return (
    <>
      <KanjiMedallion
        kanji={kanji}
        player={player}
        position={[0, y, zOffset]}
        rotation={[-0.16, 0, 0]}
        radius={radius}
      />
      <KanjiMedallion
        kanji={kanji}
        player={player}
        position={[0, y, -zOffset]}
        rotation={[0.16, Math.PI, 0]}
        radius={radius}
      />
    </>
  )
}

const CROWN_POINTS = [0, 1, 2, 3, 4, 5, 6, 7]
const FORTRESS_CORNERS: Array<[number, number]> = [
  [-0.125, -0.125],
  [0.125, -0.125],
  [-0.125, 0.125],
  [0.125, 0.125],
]

export function ProceduralPiece({ type, player, hovered = false, selected = false }: ProceduralPieceProps) {
  const def = PIECE_DEFINITIONS[type]
  const baseMats = getPieceMaterials(player)
  const goldMat = selected || hovered ? baseMats.highlight : baseMats.gold
  const mats = useMemo(() => ({ ...baseMats, gold: goldMat }), [baseMats, goldMat])
  const kanji = def.kanji

  const body = (() => {
    switch (type) {
      case 'MARSHAL': {
        // 帥 — Imperial tall crowned finial with stepped octagonal throne
        const columnGeo = lathe(
          'marshal-col',
          [
            [0.2, 0.11],
            [0.175, 0.19],
            [0.14, 0.34],
            [0.128, 0.45],
            [0.168, 0.51],
            [0.195, 0.55],
            [0.185, 0.61],
            [0, 0.61],
          ],
          8,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={columnGeo} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('marshal-collar-1', 0.185, 0.195, 0.026, 8)} position={[0, 0.17, 0]} material={mats.gold} castShadow />
            <mesh geometry={cyl('marshal-collar-2', 0.185, 0.145, 0.036, 8)} position={[0, 0.495, 0]} material={mats.gold} castShadow />
            {CROWN_POINTS.map((i) => {
              const a = (i / 8) * Math.PI * 2 + Math.PI / 8
              return (
                <mesh
                  key={i}
                  geometry={cone('marshal-spire', 0.03, 0.095, 4)}
                  position={[Math.cos(a) * 0.158, 0.65, Math.sin(a) * 0.158]}
                  material={mats.gold}
                  castShadow
                />
              )
            })}
            <mesh geometry={octa('marshal-jewel', 0.068, 0)} position={[0, 0.725, 0]} material={mats.gold} castShadow />
            <mesh geometry={torus('marshal-halo', 0.095, 0.011, 8, 24)} position={[0, 0.61, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.gold} />
            <DualCrest kanji={kanji} player={player} y={0.33} zOffset={0.165} radius={0.12} />
          </group>
        )
      }

      case 'GENERAL': {
        // 大 — Broad-shouldered shogun kasa brim
        const torsoGeo = lathe(
          'general-torso',
          [
            [0.23, 0.11],
            [0.195, 0.25],
            [0.175, 0.36],
            [0.26, 0.42],
            [0.285, 0.455],
            [0.235, 0.51],
            [0.155, 0.535],
            [0, 0.535],
          ],
          8,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={torsoGeo} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('general-rim', 0.278, 0.242, 0.024, 8)} position={[0, 0.41, 0]} material={mats.gold} castShadow />
            <mesh geometry={cyl('general-crown', 0.16, 0.215, 0.026, 8)} position={[0, 0.525, 0]} material={mats.gold} castShadow />
            <KanjiMedallion
              kanji={kanji}
              player={player}
              position={[0, 0.548, 0]}
              rotation={[-Math.PI / 2, 0, player === 'black' ? Math.PI : 0]}
              radius={0.14}
            />
          </group>
        )
      }

      case 'LIEUTENANT_GENERAL': {
        // 中 — Double-banded officer column
        const profile = lathe(
          'lt-gen-profile',
          [
            [0.19, 0.11],
            [0.165, 0.23],
            [0.142, 0.36],
            [0.132, 0.45],
            [0.142, 0.48],
            [0.09, 0.555],
            [0, 0.575],
          ],
          28,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={profile} material={mats.body} castShadow receiveShadow />
            <mesh geometry={torus('lt-band-1', 0.162, 0.016, 10, 28)} position={[0, 0.21, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.gold} castShadow />
            <mesh geometry={torus('lt-band-2', 0.142, 0.016, 10, 28)} position={[0, 0.37, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.gold} castShadow />
            <mesh geometry={sphere('lt-pip', 0.036, 16, 12)} position={[0, 0.59, 0]} material={mats.gold} castShadow />
            <DualCrest kanji={kanji} player={player} y={0.29} zOffset={0.162} radius={0.112} />
          </group>
        )
      }

      case 'MAJOR_GENERAL': {
        // 小 — Compact single-band beveled officer cap
        const profile = lathe(
          'mj-gen-profile',
          [
            [0.195, 0.11],
            [0.175, 0.25],
            [0.155, 0.34],
            [0.17, 0.37],
            [0.14, 0.435],
            [0, 0.435],
          ],
          28,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={profile} material={mats.body} castShadow receiveShadow />
            <mesh geometry={torus('mj-band', 0.168, 0.017, 10, 28)} position={[0, 0.345, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.gold} castShadow />
            <KanjiMedallion
              kanji={kanji}
              player={player}
              position={[0, 0.448, 0]}
              rotation={[-Math.PI / 2, 0, player === 'black' ? Math.PI : 0]}
              radius={0.115}
            />
            <DualCrest kanji={kanji} player={player} y={0.23} zOffset={0.178} radius={0.105} />
          </group>
        )
      }

      case 'SAMURAI': {
        // 侍 — Kabuto helmet with shikoro neck guard & extruded crescent crest
        const torsoGeo = lathe(
          'samurai-torso',
          [
            [0.188, 0.11],
            [0.162, 0.26],
            [0.14, 0.35],
            [0, 0.35],
          ],
          8,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={torsoGeo} material={mats.body} castShadow receiveShadow />
            <mesh geometry={sphere('samurai-dome', 0.162, 24, 16, Math.PI * 0.62)} position={[0, 0.38, -0.01]} material={mats.body} castShadow />
            <mesh geometry={cyl('samurai-shikoro', 0.17, 0.225, 0.085, 12)} position={[0, 0.365, -0.045]} rotation={[0.3, 0, 0]} material={mats.accent} castShadow />
            <mesh geometry={getCrescentGeometry()} position={[0, 0.535, 0.085]} rotation={[0.2, 0, 0]} material={mats.gold} castShadow />
            <DualCrest kanji={kanji} player={player} y={0.245} zOffset={0.168} radius={0.11} />
          </group>
        )
      }

      case 'LANCER': {
        // 槍 — Narrow fluted yari spear & faceted blade
        const shaftGeo = lathe(
          'lancer-shaft',
          [
            [0.125, 0.11],
            [0.082, 0.18],
            [0.056, 0.44],
            [0.09, 0.465],
            [0.05, 0.49],
            [0, 0.49],
          ],
          16,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={shaftGeo} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('lancer-tsuba', 0.096, 0.072, 0.036, 16)} position={[0, 0.47, 0]} material={mats.gold} castShadow />
            <mesh geometry={getSpearheadGeometry()} position={[0, 0.615, 0]} material={mats.gold} castShadow />
            <DualCrest kanji={kanji} player={player} y={0.245} zOffset={0.095} radius={0.105} />
          </group>
        )
      }

      case 'KNIGHT': {
        // 馬 — Extruded beveled armored steed crest
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh
              geometry={getKnightCrestGeometry()}
              position={[0, 0.33, 0.02]}
              rotation={[0, Math.PI / 2, 0]}
              material={mats.body}
              castShadow
              receiveShadow
            />
            {/* Gold mane spine */}
            <mesh geometry={box('knight-mane', 0.042, 0.28, 0.055)} position={[0, 0.36, -0.105]} rotation={[0.25, 0, 0]} material={mats.gold} castShadow />
            <KanjiMedallion kanji={kanji} player={player} position={[0.1, 0.26, 0]} rotation={[0, Math.PI / 2, 0]} radius={0.105} />
            <KanjiMedallion kanji={kanji} player={player} position={[-0.1, 0.26, 0]} rotation={[0, -Math.PI / 2, 0]} radius={0.105} />
          </group>
        )
      }

      case 'NINJA': {
        // 忍 — Low stealth hexagonal hood token
        const hoodGeo = lathe(
          'ninja-hood',
          [
            [0.245, 0.11],
            [0.215, 0.185],
            [0.165, 0.245],
            [0.135, 0.285],
            [0, 0.295],
          ],
          6,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={hoodGeo} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('ninja-sash', 0.195, 0.218, 0.022, 6)} position={[0, 0.195, 0]} material={mats.gold} castShadow />
            <KanjiMedallion
              kanji={kanji}
              player={player}
              position={[0, 0.305, 0]}
              rotation={[-Math.PI / 2, 0, player === 'black' ? Math.PI : 0]}
              radius={0.125}
            />
          </group>
        )
      }

      case 'FORTRESS': {
        // 砦 — Japanese castle keep (tenshu) with flared gold eaves & battlements
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={box('fort-lower', 0.33, 0.25, 0.33)} position={[0, 0.23, 0]} material={mats.body} castShadow receiveShadow />
            <mesh geometry={box('fort-eave', 0.37, 0.028, 0.37)} position={[0, 0.365, 0]} material={mats.gold} castShadow />
            <mesh geometry={box('fort-upper', 0.2, 0.09, 0.2)} position={[0, 0.425, 0]} material={mats.accent} castShadow />
            {FORTRESS_CORNERS.map(([x, z], i) => (
              <mesh key={i} geometry={box('fort-merlon', 0.08, 0.08, 0.08)} position={[x, 0.425, z]} material={mats.body} castShadow />
            ))}
            <DualCrest kanji={kanji} player={player} y={0.235} zOffset={0.172} radius={0.112} />
          </group>
        )
      }

      case 'SOLDIER': {
        // 兵 — Refined beveled octagonal wooden token
        const pawnGeo = lathe(
          'soldier-pawn',
          [
            [0.175, 0.11],
            [0.155, 0.24],
            [0.14, 0.315],
            [0, 0.325],
          ],
          8,
        )
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={pawnGeo} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('soldier-bevel', 0.146, 0.146, 0.016, 8)} position={[0, 0.32, 0]} material={mats.gold} castShadow />
            <KanjiMedallion
              kanji={kanji}
              player={player}
              position={[0, 0.336, 0]}
              rotation={[-Math.PI / 2, 0, player === 'black' ? Math.PI : 0]}
              radius={0.12}
            />
          </group>
        )
      }

      case 'ARCHER': {
        // 弓 — Quiver pedestal with standing yumi bow arc & string
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={cyl('archer-quiver', 0.095, 0.135, 0.22, 16)} position={[0, 0.22, -0.05]} material={mats.body} castShadow receiveShadow />
            <mesh
              geometry={torus('archer-bow', 0.195, 0.021, 10, 28, Math.PI * 1.12)}
              position={[0, 0.34, 0.06]}
              rotation={[0, Math.PI / 2, -Math.PI / 2]}
              material={mats.gold}
              castShadow
            />
            <mesh geometry={cyl('archer-string', 0.007, 0.007, 0.37, 8)} position={[0, 0.34, 0.02]} material={mats.accent} />
            <DualCrest kanji={kanji} player={player} y={0.225} zOffset={0.135} radius={0.105} />
          </group>
        )
      }

      case 'TACTICIAN': {
        // 謀 — Beveled open gunbai war fan on turned handle
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={cyl('tac-handle', 0.048, 0.072, 0.2, 16)} position={[0, 0.2, 0]} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('tac-ferrule', 0.064, 0.056, 0.032, 16)} position={[0, 0.295, 0]} material={mats.gold} castShadow />
            <mesh geometry={getGunbaiFanGeometry()} position={[0, 0.44, 0]} material={mats.body} castShadow receiveShadow />
            <mesh geometry={torus('tac-trim', 0.195, 0.012, 8, 28)} position={[0, 0.455, 0]} scale={[1.18, 0.85, 0.65]} material={mats.gold} castShadow />
            <DualCrest kanji={kanji} player={player} y={0.44} zOffset={0.048} radius={0.115} />
          </group>
        )
      }

      case 'MUSKETEER': {
        // 筒 — Upright octagonal matchlock barrel with brass bands
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={cyl('musk-barrel', 0.066, 0.112, 0.37, 8)} position={[0, 0.29, 0]} material={mats.body} castShadow receiveShadow />
            <mesh geometry={cyl('musk-band-1', 0.095, 0.098, 0.028, 16)} position={[0, 0.29, 0]} material={mats.gold} castShadow />
            <mesh geometry={cyl('musk-muzzle', 0.088, 0.072, 0.048, 16)} position={[0, 0.475, 0]} material={mats.gold} castShadow />
            <mesh geometry={cyl('musk-bore', 0.044, 0.044, 0.014, 16)} position={[0, 0.502, 0]} material={mats.accent} />
            <DualCrest kanji={kanji} player={player} y={0.23} zOffset={0.122} radius={0.105} />
          </group>
        )
      }

      case 'CANNON': {
        // 砲 — Artillery carriage, gold-rimmed wheels & elevated barrel
        return (
          <group>
            <TurnedBase type={type} mats={mats} />
            <mesh geometry={box('cannon-carriage', 0.2, 0.095, 0.28)} position={[0, 0.165, 0]} material={mats.accent} castShadow receiveShadow />
            {[-0.145, 0.145].map((x, i) => (
              <group key={i} position={[x, 0.18, 0.025]} rotation={[0, 0, Math.PI / 2]}>
                <mesh geometry={cyl('cannon-wheel', 0.098, 0.098, 0.036, 20)} material={mats.body} castShadow />
                <mesh geometry={torus('cannon-tire', 0.092, 0.014, 10, 24)} material={mats.gold} />
              </group>
            ))}
            <group position={[0, 0.255, 0.02]} rotation={[Math.PI / 2 - 0.34, 0, 0]}>
              <mesh geometry={cyl('cannon-barrel', 0.06, 0.084, 0.35, 20)} material={mats.body} castShadow receiveShadow />
              <mesh geometry={cyl('cannon-muzzle', 0.074, 0.068, 0.038, 20)} position={[0, 0.155, 0]} material={mats.gold} castShadow />
              <mesh geometry={cyl('cannon-ring', 0.082, 0.082, 0.024, 20)} position={[0, -0.02, 0]} material={mats.gold} castShadow />
            </group>
            <DualCrest kanji={kanji} player={player} y={0.195} zOffset={0.18} radius={0.1} />
          </group>
        )
      }
    }
  })()

  return <group name={`procedural-${type.toLowerCase()}-${player}`}>{body}</group>
}
