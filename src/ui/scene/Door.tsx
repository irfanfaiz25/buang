import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Mesh, MeshStandardMaterial } from 'three'
import type { Game } from '../../game/game'
import type { VisitPhase } from '../../game/visit'
import { useAssets } from '../assets'

/** How far the door is open: 0 is closed, 1 is wide open. */
const OPEN: Record<VisitPhase, number> = { none: 0, knock: 0, watching: 1, leaving: 0.3, caught: 1, reward: 0 }
const WIDE = 1.42
/** How quickly the door follows. High, because the rules start the moment she looks. */
const EASE = 14
/** Turned into the hallway, the door gets less daylight than in its frame, where its light was baked. */
const DIM = 0.55

/** The door to the hallway. Room draws the models; this only moves them. */
export function Door({ game }: { game: Game }) {
  const { door, hallway } = useAssets()
  const open = useRef(0)
  const lit = useMemo(() => {
    const found = new Map<MeshStandardMaterial, number>()
    door.traverse((o) => {
      if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) found.set(o.material, o.material.lightMapIntensity)
    })
    return [...found]
  }, [door])

  useFrame((_, delta) => {
    // A replay shows the room without visitors.
    const target = game.replay ? 0 : OPEN[game.round.visit]
    open.current += (target - open.current) * (1 - Math.exp(-delta * EASE))
    if (Math.abs(target - open.current) < 0.001) open.current = target
    door.rotation.y = WIDE * open.current
    hallway.visible = open.current > 0
    for (const [material, full] of lit) material.lightMapIntensity = full * (1 - DIM * open.current)
  })

  return null
}
