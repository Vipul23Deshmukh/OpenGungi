import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/config/pieces.ts', import.meta.url), 'utf8')
const ids = [...source.matchAll(/id: '([A-Z_]+)'/g)].map((match) => match[1])
const expected = [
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
]

const missing = expected.filter((id) => !ids.includes(id))
const extra = ids.filter((id) => !expected.includes(id))

if (missing.length || extra.length || new Set(ids).size !== 14) {
  console.error('Piece registry check failed.', { ids, missing, extra })
  process.exit(1)
}

console.log(`Piece registry ok (${ids.length} types).`)
