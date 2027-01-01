import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { MultiplyBlending, type Group } from 'three'
import { BIN_SPOTS } from '../../game/config'
import type { Game } from '../../game/game'
import { useAssets } from '../assets'

const POP_SECONDS = 0.25
/** The bin gives a little when something lands in it. */
const GULP_SECONDS = 0.35
/** Floor area covered by the shadow picture, in metres. Matches SHADOW_SIZE in art/bin.py. */
const SHADOW_SIZE = 1.4

export function Bin({ game }: { game: Game }) {
  const { bin, binShadow } = useAssets()
  const group = useRef<Group>(null)
  const shown = useRef({ spot: game.sim.spot, age: POP_SECONDS, hit: null as object | null, gulp: GULP_SECONDS })

  useFrame((_, delta) => {
    if (!group.current) return
    const { spot } = game.sim
    if (shown.current.spot !== spot) Object.assign(shown.current, { spot, age: 0 })
    const hit = game.film ? game.film.hit : (game.view.lastHit ?? null)
    if (shown.current.hit !== hit) Object.assign(shown.current, { hit, gulp: hit ? 0 : GULP_SECONDS })
    shown.current.age += delta
    shown.current.gulp += delta * game.pace
    const { x, z } = BIN_SPOTS[spot]
    group.current.position.set(x, 0, z)
    // A quick pop draws the eye to the new place. The physics is already there.
    const t = Math.min(shown.current.age / POP_SECONDS, 1)
    const size = 0.6 + 0.4 * t + 0.12 * Math.sin(Math.PI * t)
    const g = Math.min(shown.current.gulp / GULP_SECONDS, 1)
    const squash = 0.07 * Math.sin(g * Math.PI * 3) * (1 - g)
    group.current.scale.set(size * (1 + squash), size * (1 - squash), size * (1 + squash))
  })

  return (
    <group ref={group}>
      <primitive object={bin} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.003} renderOrder={1}>
        <planeGeometry args={[SHADOW_SIZE, SHADOW_SIZE]} />
        <meshBasicMaterial
          map={binShadow}
          transparent
          premultipliedAlpha
          blending={MultiplyBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}
