import * as THREE from 'three'
import type { Player } from '../types/exhibition'
import { getDarkWoodTextures } from './textures'

export interface PieceMaterialSet {
  body: THREE.MeshPhysicalMaterial
  accent: THREE.MeshStandardMaterial
  gold: THREE.MeshStandardMaterial
  highlight: THREE.MeshStandardMaterial
}

const goldMaterial = new THREE.MeshStandardMaterial({
  color: '#d4ae5e',
  metalness: 0.92,
  roughness: 0.24,
  envMapIntensity: 1.35,
})

const antiqueGoldMaterial = new THREE.MeshStandardMaterial({
  color: '#a8833e',
  metalness: 0.85,
  roughness: 0.36,
  envMapIntensity: 1.1,
})

const blackWoodTex = getDarkWoodTextures('black')
const ivoryWoodTex = getDarkWoodTextures('white')

const pieceMaterials: Record<Player, PieceMaterialSet> = {
  black: {
    body: new THREE.MeshPhysicalMaterial({
      map: blackWoodTex.map,
      roughnessMap: blackWoodTex.roughnessMap,
      bumpMap: blackWoodTex.bumpMap,
      bumpScale: 0.005,
      color: '#a89f96',
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 0.82,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.2,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: '#2e241b',
      roughness: 0.42,
      metalness: 0.2,
    }),
    gold: goldMaterial,
    highlight: new THREE.MeshStandardMaterial({
      color: '#f0cc78',
      emissive: '#c9973e',
      emissiveIntensity: 0.48,
      metalness: 0.92,
      roughness: 0.18,
    }),
  },
  white: {
    body: new THREE.MeshPhysicalMaterial({
      map: ivoryWoodTex.map,
      roughnessMap: ivoryWoodTex.roughnessMap,
      bumpMap: ivoryWoodTex.bumpMap,
      bumpScale: 0.004,
      color: '#f6ebd6',
      roughness: 0.34,
      metalness: 0.03,
      clearcoat: 0.58,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.0,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: '#c9b493',
      roughness: 0.46,
      metalness: 0.06,
    }),
    gold: antiqueGoldMaterial,
    highlight: new THREE.MeshStandardMaterial({
      color: '#f4d384',
      emissive: '#d4a145',
      emissiveIntensity: 0.42,
      metalness: 0.88,
      roughness: 0.2,
    }),
  },
}

export function getPieceMaterials(player: Player): PieceMaterialSet {
  return pieceMaterials[player]
}

export function getGoldMaterial(): THREE.MeshStandardMaterial {
  return goldMaterial
}

export function getAntiqueGoldMaterial(): THREE.MeshStandardMaterial {
  return antiqueGoldMaterial
}

let boardMaterialsCache: {
  frame: THREE.MeshPhysicalMaterial
  plinth: THREE.MeshStandardMaterial
  tileBlack: THREE.MeshPhysicalMaterial
  tileCentral: THREE.MeshPhysicalMaterial
  tileWhite: THREE.MeshPhysicalMaterial
  tileUniform: THREE.MeshPhysicalMaterial
} | null = null

export function getBoardMaterials() {
  if (boardMaterialsCache) return boardMaterialsCache

  const frameTex = getDarkWoodTextures('frame')
  const blackTex = getDarkWoodTextures('black')
  const centralTex = getDarkWoodTextures('central')
  const whiteTex = getDarkWoodTextures('white')

  boardMaterialsCache = {
    frame: new THREE.MeshPhysicalMaterial({
      map: frameTex.map,
      roughnessMap: frameTex.roughnessMap,
      bumpMap: frameTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.28,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.1,
    }),
    plinth: new THREE.MeshStandardMaterial({
      color: '#110b08',
      roughness: 0.55,
      metalness: 0.08,
    }),
    tileBlack: new THREE.MeshPhysicalMaterial({
      map: blackTex.map,
      roughnessMap: blackTex.roughnessMap,
      bumpMap: blackTex.bumpMap,
      bumpScale: 0.004,
      color: '#b8b0a8',
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.58,
      clearcoatRoughness: 0.2,
    }),
    tileCentral: new THREE.MeshPhysicalMaterial({
      map: centralTex.map,
      roughnessMap: centralTex.roughnessMap,
      bumpMap: centralTex.bumpMap,
      bumpScale: 0.004,
      color: '#d6be9c',
      roughness: 0.32,
      metalness: 0.06,
      clearcoat: 0.62,
      clearcoatRoughness: 0.18,
    }),
    tileWhite: new THREE.MeshPhysicalMaterial({
      map: whiteTex.map,
      roughnessMap: whiteTex.roughnessMap,
      bumpMap: whiteTex.bumpMap,
      bumpScale: 0.004,
      color: '#dfd0bc',
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.56,
      clearcoatRoughness: 0.22,
    }),
    tileUniform: new THREE.MeshPhysicalMaterial({
      map: centralTex.map,
      roughnessMap: centralTex.roughnessMap,
      bumpMap: centralTex.bumpMap,
      bumpScale: 0.004,
      color: '#b8a088',
      roughness: 0.34,
      metalness: 0.05,
      clearcoat: 0.58,
      clearcoatRoughness: 0.2,
    }),
  }

  return boardMaterialsCache
}
