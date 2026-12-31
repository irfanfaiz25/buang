import {
  CylinderGeometry, DoubleSide, IcosahedronGeometry, LatheGeometry, MeshStandardMaterial, Vector2, Vector3,
  type BufferGeometry, type Material,
} from 'three'
import { ITEMS, SQUEEZE_STAGES, mix, squeezeStage, type ItemKind } from '../game/config'

const stages = (build: (t: number, stage: number) => BufferGeometry) =>
  Array.from({ length: SQUEEZE_STAGES }, (_, stage) => build(stage / (SQUEEZE_STAGES - 1), stage))

/** Moves every vertex. Works from position only, so faces that share a corner stay joined. */
function reshape(geometry: BufferGeometry, change: (v: Vector3) => void) {
  const position = geometry.getAttribute('position')
  const v = new Vector3()
  for (let i = 0; i < position.count; i++) {
    change(v.fromBufferAttribute(position, i))
    position.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Random-looking 0 to 1 value that is equal for equal positions. */
function scatter(v: Vector3, salt: number) {
  const q = (n: number) => Math.round(n * 1000)
  const n = Math.sin(q(v.x) * 12.9898 + q(v.y) * 78.233 + q(v.z) * 37.719 + salt * 11.13) * 43758.5453
  return n - Math.floor(n)
}

/** Sharp folds: overlapping ridges. */
function creases(v: Vector3, stage: number) {
  const f = 1.6 + stage * 0.7
  const ridge = (n: number) => Math.abs(Math.sin(n))
  const a = ridge(f * (1.7 * v.x + 2.3 * v.y - 1.1 * v.z) + 0.6)
  const b = ridge(f * (-2.1 * v.x + 0.9 * v.y + 2.6 * v.z) + 1.9)
  const c = ridge(f * 2 * (1.3 * v.x - 1.9 * v.y + 1.5 * v.z) + 4.2)
  return a * 0.45 + b * 0.35 + c * 0.2
}

/** Loosely balled to tightly crumpled. Unit radius. */
const paper = stages((t, stage) => {
  const depth = 0.55 - 0.27 * t
  return reshape(new IcosahedronGeometry(1, stage < 2 ? 2 : 3), (v) => {
    v.normalize()
    const dent = 0.5 * creases(v, stage) + 0.5 * scatter(v, 1)
    const shift = depth * 0.35
    // Uneven facets make it read as folded paper instead of a golf ball.
    v.set(
      v.x + (scatter(v, 2) - 0.5) * shift,
      v.y + (scatter(v, 3) - 0.5) * shift,
      v.z + (scatter(v, 4) - 0.5) * shift,
    ).normalize().multiplyScalar(1.08 - depth * dent)
  })
})

/** Whole to crushed. Real size, because its proportions change. */
const can = stages((t) => {
  const { radius, halfHeight } = ITEMS.can
  const half = mix(halfHeight!, t)
  return reshape(new CylinderGeometry(mix(radius, t), mix(radius, t), half * 2, 18, 5), (v) => {
    const middle = 1 - Math.abs(v.y / half)
    const dent = 1 - t * middle * 0.45 * scatter(v, 5)
    v.set(v.x * dent, v.y + t * middle * (scatter(v, 6) - 0.5) * 0.012, v.z * dent)
  })
})

/** Open bag to tied knot. Unit radius. */
const bag = stages((t) => {
  const profile = [
    [0, -1], [0.6, -0.85], [0.95, -0.35], [1, 0.1], [0.8, 0.6],
    [mix([0.6, 0.13], t), mix([0.9, 0.78], t)],
    [mix([0.72, 0.32], t), mix([1.2, 1.02], t)],
  ].map(([x, y]) => new Vector2(x, y))
  return reshape(new LatheGeometry(profile, 16), (v) => {
    const r = Math.hypot(v.x, v.z)
    if (r < 0.01) return
    const fold = 0.82 + 0.3 * scatter(v, 7)
    v.set(v.x * fold, v.y + (scatter(v, 8) - 0.5) * 0.14, v.z * fold)
  })
})

const geometries: Record<ItemKind, BufferGeometry[]> = { paper, can, bag }

const canEnd = new MeshStandardMaterial({ color: '#c9ccce', roughness: 0.35, metalness: 0.3 })

export const itemMaterials: Record<ItemKind, Material | Material[]> = {
  paper: new MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.95, flatShading: true }),
  // Side, top, bottom.
  can: [
    new MeshStandardMaterial({ color: '#c8402f', roughness: 0.35, metalness: 0.25, flatShading: true }),
    canEnd,
    canEnd,
  ],
  bag: new MeshStandardMaterial({ color: '#34343e', roughness: 0.3, flatShading: true, side: DoubleSide }),
}

export const itemGeometry = (kind: ItemKind, squeeze: number) => geometries[kind][squeezeStage(squeeze)]

/** Dents make paper look smaller than its physics radius; the bag's knot sticks out of it. */
const VISUAL_SCALE: Record<ItemKind, number> = { paper: 1.12, can: 1, bag: 1 }

export const itemScale = (kind: ItemKind, squeeze: number) =>
  VISUAL_SCALE[kind] * (kind === 'can' ? 1 : mix(ITEMS[kind].radius, squeeze))
