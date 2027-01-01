import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MathUtils, Mesh, Quaternion, Vector3, type Group } from 'three'
import type { Game } from '../../game/game'
import type { Item } from '../../game/sim'
import { useAssets } from '../assets'
import { itemLook } from '../item-shapes'

/** The knot of a bag reaches further than its physics, and would stick out through the side of the bin. */
const BAG_IN_BIN = 0.78

/** Thrown items. Meshes are managed by hand so throwing never re-renders React. */
export function ThrownItems({ game }: { game: Game }) {
  const assets = useAssets()
  const group = useRef<Group>(null)
  const meshes = useMemo(() => new Map<Item, Mesh>(), [])
  const position = useMemo(() => new Vector3(), [])
  const rotation = useMemo(() => new Quaternion(), [])

  useFrame((_, delta) => {
    if (!group.current) return
    game.frame(delta)
    const { items } = game.sim
    for (const item of items) {
      let mesh = meshes.get(item)
      if (!mesh) {
        const { geometry, material, scale } = itemLook(assets, item.kind, item.input.squeeze)
        mesh = new Mesh(geometry, material)
        mesh.scale.setScalar(scale)
        meshes.set(item, mesh)
        group.current.add(mesh)
      }
      if (item.kind === 'bag' && item.inside > 0) {
        const full = itemLook(assets, item.kind, item.input.squeeze).scale
        mesh.scale.setScalar(MathUtils.lerp(mesh.scale.x, full * BAG_IN_BIN, 1 - Math.exp(-delta * 8)))
      }
      const p = item.body.translation()
      const r = item.body.rotation()
      mesh.position.copy(item.prev).lerp(position.set(p.x, p.y, p.z), game.alpha)
      mesh.quaternion.copy(item.prevRot as Quaternion).slerp(rotation.set(r.x, r.y, r.z, r.w), game.alpha)
    }
    if (meshes.size === items.length) return
    const alive = new Set(items)
    for (const [item, mesh] of meshes) {
      if (alive.has(item)) continue
      group.current.remove(mesh)
      meshes.delete(item)
    }
  })
  return <group ref={group} />
}
