import type { ThreeEvent } from '@react-three/fiber'
import { squareToWorld } from '../../config/board'
import { useGungiStore } from '../../store/useGungiStore'
import type { ExhibitionPiece } from '../../types/exhibition'
import { Piece3D } from './Piece3D'

interface GungiPieceProps {
  piece: ExhibitionPiece
}

export function GungiPiece({ piece }: GungiPieceProps) {
  const selectedId = useGungiStore((s) => s.selectedId)
  const hoveredId = useGungiStore((s) => s.hoveredId)
  const clickSquare = useGungiStore((s) => s.clickSquare)
  const hoverPiece = useGungiStore((s) => s.hoverPiece)

  const isSelected = selectedId === piece.id
  const isHovered = hoveredId === piece.id
  const position = squareToWorld(piece.file, piece.rank)

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    clickSquare(piece.file, piece.rank)
  }

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    hoverPiece(piece.id)
    document.body.style.cursor = 'pointer'
  }

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (useGungiStore.getState().hoveredId === piece.id) {
      hoverPiece(null)
    }
    document.body.style.cursor = 'auto'
  }

  return (
    <Piece3D
      type={piece.type}
      player={piece.player}
      position={position}
      stackTier={piece.stack}
      rotationY={piece.rotation}
      hovered={isHovered}
      selected={isSelected}
      dropIn={piece.motion === 'place'}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    />
  )
}
