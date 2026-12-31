import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Mesh, Quaternion, Vector3, type Group } from 'three'
import { HAND, clamp } from '../../game/config'
import type { Game } from '../../game/game'
import type { Item } from '../../game/sim'
import { itemGeometry, itemMaterials, itemScale } from '../item-shapes'

/** Thrown items. Meshes are managed by hand so throwing never re-renders React. */
export function ThrownItems({ game }: { game: Game }) {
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
        const { squeeze } = item.input
        mesh = new Mesh(itemGeometry(item.kind, squeeze), itemMaterials[item.kind])
        mesh.scale.setScalar(itemScale(item.kind, squeeze))
        mesh.castShadow = true
        meshes.set(item, mesh)
        group.current.add(mesh)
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

export function HeldItem({ game }: { game: Game }) {
  const ref = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    const { round, squeeze, holding, drag } = game
    mesh.visible = game.view.screen === 'play' && (round.phase === 'ready' || round.phase === 'playing')
    if (!mesh.visible) return
    const kind = round.item
    const shake = holding && squeeze < 1 ? Math.sin(clock.elapsedTime * 55) * 0.0025 : 0
    const follow = holding ? 0.0004 : 0
    mesh.position.set(
      HAND.x + shake + clamp(drag.x * follow, -0.08, 0.08),
      // The next item rises into view while the cooldown runs.
      HAND.y - round.cooldown * 0.3 - clamp(drag.y * follow, -0.05, 0.05),
      HAND.z,
    )
    mesh.geometry = itemGeometry(kind, squeeze)
    mesh.material = itemMaterials[kind]
    mesh.scale.setScalar(itemScale(kind, squeeze))
    if (kind === 'paper') mesh.rotation.set(0.4 + squeeze * 1.5, 0.6 + squeeze * 2, 0)
    else mesh.rotation.set(0.25, 0.4, kind === 'can' ? 0.15 : 0)
  })
  return <mesh ref={ref} />
}
