import * as THREE from 'three'

/**
 * Shared BufferGeometry cache so identical silhouettes across Black/Ivory
 * and multiple instances (e.g., Soldiers, Fortresses) reuse GPU memory.
 */
const cache = new Map<string, THREE.BufferGeometry>()

function getOrCreate(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const existing = cache.get(key)
  if (existing) return existing
  const geo = factory()
  geo.computeVertexNormals()
  cache.set(key, geo)
  return geo
}

export function cyl(
  key: string,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 24,
): THREE.BufferGeometry {
  return getOrCreate(
    `cyl:${key}:${radiusTop}:${radiusBottom}:${height}:${radialSegments}`,
    () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
  )
}

export function box(key: string, w: number, h: number, d: number): THREE.BufferGeometry {
  return getOrCreate(`box:${key}:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d))
}

export function lathe(
  key: string,
  points: Array<[number, number]>,
  segments = 28,
): THREE.BufferGeometry {
  return getOrCreate(`lathe:${key}:${segments}`, () => {
    const vecs = points.map(([r, y]) => new THREE.Vector2(r, y))
    return new THREE.LatheGeometry(vecs, segments)
  })
}

export function torus(
  key: string,
  radius: number,
  tube: number,
  radialSegments = 10,
  tubularSegments = 28,
  arc = Math.PI * 2,
): THREE.BufferGeometry {
  return getOrCreate(
    `torus:${key}:${radius}:${tube}:${radialSegments}:${tubularSegments}:${arc}`,
    () => new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments, arc),
  )
}

export function cone(
  key: string,
  radius: number,
  height: number,
  radialSegments = 8,
): THREE.BufferGeometry {
  return getOrCreate(
    `cone:${key}:${radius}:${height}:${radialSegments}`,
    () => new THREE.ConeGeometry(radius, height, radialSegments),
  )
}

export function octa(key: string, radius: number, detail = 0): THREE.BufferGeometry {
  return getOrCreate(`octa:${key}:${radius}:${detail}`, () => new THREE.OctahedronGeometry(radius, detail))
}

export function sphere(
  key: string,
  radius: number,
  widthSegments = 20,
  heightSegments = 14,
  thetaLength = Math.PI,
): THREE.BufferGeometry {
  return getOrCreate(
    `sphere:${key}:${radius}:${widthSegments}:${heightSegments}:${thetaLength}`,
    () => new THREE.SphereGeometry(radius, widthSegments, heightSegments, 0, Math.PI * 2, 0, thetaLength),
  )
}

export function circle(key: string, radius: number, segments = 32): THREE.BufferGeometry {
  return getOrCreate(`circle:${key}:${radius}:${segments}`, () => new THREE.CircleGeometry(radius, segments))
}

export function extrude(
  key: string,
  buildShape: () => THREE.Shape,
  options: THREE.ExtrudeGeometryOptions,
): THREE.BufferGeometry {
  return getOrCreate(`ext:${key}`, () => {
    const geo = new THREE.ExtrudeGeometry(buildShape(), options)
    geo.center()
    return geo
  })
}

/** Knight (馬) beveled armored steed profile */
export function getKnightCrestGeometry(): THREE.BufferGeometry {
  return extrude(
    'knight-crest',
    () => {
      const s = new THREE.Shape()
      s.moveTo(-0.1, 0)
      s.lineTo(0.1, 0)
      s.lineTo(0.08, 0.14)
      s.quadraticCurveTo(0.14, 0.22, 0.19, 0.26)
      s.lineTo(0.16, 0.34)
      s.lineTo(0.07, 0.39)
      s.lineTo(0.05, 0.45)
      s.lineTo(0.0, 0.41)
      s.quadraticCurveTo(-0.11, 0.34, -0.13, 0.2)
      s.quadraticCurveTo(-0.14, 0.08, -0.1, 0)
      return s
    },
    {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 16,
    },
  )
}

/** Tactician (謀) beveled gunbai war-fan silhouette */
export function getGunbaiFanGeometry(): THREE.BufferGeometry {
  return extrude(
    'gunbai-fan',
    () => {
      const s = new THREE.Shape()
      s.moveTo(-0.04, 0)
      s.lineTo(0.04, 0)
      s.quadraticCurveTo(0.19, 0.06, 0.23, 0.2)
      s.quadraticCurveTo(0.24, 0.31, 0.12, 0.34)
      s.quadraticCurveTo(0, 0.37, -0.12, 0.34)
      s.quadraticCurveTo(-0.24, 0.31, -0.23, 0.2)
      s.quadraticCurveTo(-0.19, 0.06, -0.04, 0)
      return s
    },
    {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 18,
    },
  )
}

/** Samurai (侍) extruded golden maedate crescent crest */
export function getCrescentGeometry(): THREE.BufferGeometry {
  return extrude(
    'samurai-crescent',
    () => {
      const s = new THREE.Shape()
      s.absarc(0, 0.06, 0.145, Math.PI * 1.15, Math.PI * 1.85, false)
      s.quadraticCurveTo(0.11, 0.02, 0.0, 0.015)
      s.quadraticCurveTo(-0.11, 0.02, -0.13, -0.005)
      return s
    },
    {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
      curveSegments: 20,
    },
  )
}

/** Lancer (槍) faceted diamond yari spearhead */
export function getSpearheadGeometry(): THREE.BufferGeometry {
  return extrude(
    'lancer-spearhead',
    () => {
      const s = new THREE.Shape()
      s.moveTo(0, 0.26)
      s.lineTo(0.052, 0.05)
      s.lineTo(0.022, 0)
      s.lineTo(-0.022, 0)
      s.lineTo(-0.052, 0.05)
      s.closePath()
      return s
    },
    {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.004,
      bevelSegments: 2,
    },
  )
}

/** Turned stepped Japanese wooden base profile */
export function getTokenBaseGeometry(radius: number, octagonal = false): THREE.BufferGeometry {
  const seg = octagonal ? 8 : 28
  const r = Number(radius.toFixed(3))
  return lathe(
    `base-${r}-${seg}`,
    [
      [0, 0],
      [r * 0.96, 0],
      [r, 0.012],
      [r, 0.048],
      [r * 0.92, 0.068],
      [r * 0.85, 0.072],
      [r * 0.82, 0.11],
      [0, 0.11],
    ],
    seg,
  )
}

/** Shared gold trim ring sitting on the stepped wooden base */
export function getBaseRingGeometry(radius: number, octagonal = false): THREE.BufferGeometry {
  const seg = octagonal ? 8 : 28
  const r = Number(radius.toFixed(3))
  return cyl(`base-ring-${r}-${seg}`, r * 0.915, r * 0.955, 0.016, seg)
}
