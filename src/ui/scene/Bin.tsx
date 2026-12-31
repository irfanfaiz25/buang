import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { MultiplyBlending, type Group } from 'three'
import { BIN_SPOTS } from '../../game/config'
import type { Game } from '../../game/game'
import { useAssets } from '../assets'

const POP_SECONDS = 0.25
/** Floor area covered by the shadow picture, in metres. Matches SHADOW_SIZE in art/bin.py. */
const SHADOW_SIZE = 1.4

export function Bin({ game }: { game: Game }) {
  const { bin, binShadow } = useAssets()
  const group = useRef<Group>(null)
  const shown = useRef({ spot: game.sim.spot, age: POP_SECONDS })

  useFrame((_, delta) => {
    if (!group.current) return
    const { spot } = game.sim
    if (shown.current.spot !== spot) shown.current = { spot, age: 0 }
    shown.current.age += delta
    const { x, z } = BIN_SPOTS[spot]
    group.current.position.set(x, 0, z)
    // A quick pop draws the eye to the new place. The physics is already there.
    const t = Math.min(shown.current.age / POP_SECONDS, 1)
    group.current.scale.setScalar(0.6 + 0.4 * t + 0.12 * Math.sin(Math.PI * t))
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
