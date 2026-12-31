import {
  CylinderGeometry, DoubleSide, LatheGeometry, MeshStandardMaterial, Vector2, Vector3,
  type BufferGeometry, type Material,
} from 'three'
import { ITEMS, SQUEEZE_STAGES, mix, squeezeStage, type ItemKind } from '../game/config'
import type { Assets } from './assets'

const stages = (build: (t: number) => BufferGeometry) =>
  Array.from({ length: SQUEEZE_STAGES }, (_, stage) => build(stage / (SQUEEZE_STAGES - 1)))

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

const canEnd = new MeshStandardMaterial({ color: '#c9ccce', roughness: 0.35, metalness: 0.3 })
/** Side, top, bottom. */
const canMaterials = [
  new MeshStandardMaterial({ color: '#c8402f', roughness: 0.35, metalness: 0.25, flatShading: true }),
  canEnd,
  canEnd,
]
const bagMaterial = new MeshStandardMaterial({ color: '#34343e', roughness: 0.3, flatShading: true, side: DoubleSide })

/** Paper is a little larger than its physics radius to make up for its dents. The can has its real size. */
const VISUAL_SCALE: Record<ItemKind, number> = { paper: 1.12, can: 1, bag: 1 }

export interface Look {
  geometry: BufferGeometry
  material: Material | Material[]
  scale: number
}

/** What an item looks like at a given squeeze. */
export function itemLook({ papers }: Assets, kind: ItemKind, squeeze: number): Look {
  const stage = squeezeStage(squeeze)
  const scale = VISUAL_SCALE[kind] * (kind === 'can' ? 1 : mix(ITEMS[kind].radius, squeeze))
  if (kind === 'paper') return { geometry: papers[stage].geometry, material: papers[stage].material, scale }
  if (kind === 'can') return { geometry: can[stage], material: canMaterials, scale }
  return { geometry: bag[stage], material: bagMaterial, scale }
}
