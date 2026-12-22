import type { Player } from '../types/exhibition'

export const PIECE_ORDER = [
  'MARSHAL',
  'GENERAL',
  'LIEUTENANT_GENERAL',
  'MAJOR_GENERAL',
  'SAMURAI',
  'LANCER',
  'KNIGHT',
  'NINJA',
  'FORTRESS',
  'SOLDIER',
  'ARCHER',
  'TACTICIAN',
  'MUSKETEER',
  'CANNON',
] as const

export type PieceType = (typeof PIECE_ORDER)[number]

export type KanjiAnchor = 'top' | 'front'

export interface PieceDefinition {
  id: PieceType
  canonicalName: string
  kanji: string
  displayName: string
  assetPath: string
  visualScale: number
  height: number
  footprint: number
  silhouette: string
  kanjiAnchor: KanjiAnchor
}

export const PLAYER_FINISH: Record<
  Player,
  { body: string; shade: string; kanji: string; medallion: string }
> = {
  black: {
    body: '#14110e',
    shade: '#070605',
    kanji: '#f0e2c4',
    medallion: '#221c17',
  },
  white: {
    body: '#e7dcc8',
    shade: '#cbbda8',
    kanji: '#2a241c',
    medallion: '#f4eee4',
  },
}

export const PIECE_DEFINITIONS: Record<PieceType, PieceDefinition> = {
  MARSHAL: {
    id: 'MARSHAL',
    canonicalName: 'Marshal',
    kanji: '帥',
    displayName: 'Marshal',
    assetPath: '/models/pieces/marshal.glb',
    visualScale: 1,
    height: 0.74,
    footprint: 0.26,
    silhouette: 'Tall crowned finial',
    kanjiAnchor: 'front',
  },
  GENERAL: {
    id: 'GENERAL',
    canonicalName: 'General',
    kanji: '大',
    displayName: 'General',
    assetPath: '/models/pieces/general.glb',
    visualScale: 1,
    height: 0.58,
    footprint: 0.3,
    silhouette: 'Broad shouldered brim',
    kanjiAnchor: 'top',
  },
  LIEUTENANT_GENERAL: {
    id: 'LIEUTENANT_GENERAL',
    canonicalName: 'Lieutenant General',
    kanji: '中',
    displayName: 'Lieutenant General',
    assetPath: '/models/pieces/lieutenant-general.glb',
    visualScale: 1,
    height: 0.56,
    footprint: 0.24,
    silhouette: 'Double-banded officer',
    kanjiAnchor: 'front',
  },
  MAJOR_GENERAL: {
    id: 'MAJOR_GENERAL',
    canonicalName: 'Major General',
    kanji: '小',
    displayName: 'Major General',
    assetPath: '/models/pieces/major-general.glb',
    visualScale: 1,
    height: 0.46,
    footprint: 0.25,
    silhouette: 'Compact single-band cap',
    kanjiAnchor: 'front',
  },
  SAMURAI: {
    id: 'SAMURAI',
    canonicalName: 'Samurai',
    kanji: '侍',
    displayName: 'Samurai',
    assetPath: '/models/pieces/samurai.glb',
    visualScale: 1,
    height: 0.62,
    footprint: 0.24,
    silhouette: 'Helmet crescent',
    kanjiAnchor: 'front',
  },
  LANCER: {
    id: 'LANCER',
    canonicalName: 'Lancer',
    kanji: '槍',
    displayName: 'Lancer',
    assetPath: '/models/pieces/lancer.glb',
    visualScale: 1,
    height: 0.66,
    footprint: 0.18,
    silhouette: 'Narrow spear',
    kanjiAnchor: 'front',
  },
  KNIGHT: {
    id: 'KNIGHT',
    canonicalName: 'Knight',
    kanji: '馬',
    displayName: 'Knight',
    assetPath: '/models/pieces/knight.glb',
    visualScale: 1,
    height: 0.54,
    footprint: 0.23,
    silhouette: 'Forward crest',
    kanjiAnchor: 'front',
  },
  NINJA: {
    id: 'NINJA',
    canonicalName: 'Ninja',
    kanji: '忍',
    displayName: 'Ninja',
    assetPath: '/models/pieces/ninja.glb',
    visualScale: 1,
    height: 0.3,
    footprint: 0.32,
    silhouette: 'Low hood',
    kanjiAnchor: 'top',
  },
  FORTRESS: {
    id: 'FORTRESS',
    canonicalName: 'Fortress',
    kanji: '砦',
    displayName: 'Fortress',
    assetPath: '/models/pieces/fortress.glb',
    visualScale: 1,
    height: 0.48,
    footprint: 0.3,
    silhouette: 'Crenellated keep',
    kanjiAnchor: 'front',
  },
  SOLDIER: {
    id: 'SOLDIER',
    canonicalName: 'Soldier',
    kanji: '兵',
    displayName: 'Soldier',
    assetPath: '/models/pieces/soldier.glb',
    visualScale: 1,
    height: 0.36,
    footprint: 0.2,
    silhouette: 'Tapered token',
    kanjiAnchor: 'top',
  },
  ARCHER: {
    id: 'ARCHER',
    canonicalName: 'Archer',
    kanji: '弓',
    displayName: 'Archer',
    assetPath: '/models/pieces/archer.glb',
    visualScale: 1,
    height: 0.52,
    footprint: 0.22,
    silhouette: 'Standing bow',
    kanjiAnchor: 'front',
  },
  TACTICIAN: {
    id: 'TACTICIAN',
    canonicalName: 'Tactician',
    kanji: '謀',
    displayName: 'Tactician',
    assetPath: '/models/pieces/tactician.glb',
    visualScale: 1,
    height: 0.52,
    footprint: 0.26,
    silhouette: 'Open fan',
    kanjiAnchor: 'top',
  },
  MUSKETEER: {
    id: 'MUSKETEER',
    canonicalName: 'Musketeer',
    kanji: '筒',
    displayName: 'Musketeer',
    assetPath: '/models/pieces/musketeer.glb',
    visualScale: 1,
    height: 0.5,
    footprint: 0.2,
    silhouette: 'Long barrel',
    kanjiAnchor: 'front',
  },
  CANNON: {
    id: 'CANNON',
    canonicalName: 'Cannon',
    kanji: '砲',
    displayName: 'Cannon',
    assetPath: '/models/pieces/cannon.glb',
    visualScale: 1,
    height: 0.34,
    footprint: 0.28,
    silhouette: 'Carriage, barrel and wheels',
    kanjiAnchor: 'front',
  },
}

if (PIECE_ORDER.length !== 14 || PIECE_ORDER.some((id) => PIECE_DEFINITIONS[id]?.id !== id)) {
  throw new Error('Gungi piece registry must contain the 14 canonical types.')
}
