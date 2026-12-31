import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { DoubleSide, type Group } from 'three'
import { BIN, BIN_SPOTS } from '../../game/config'
import type { Game } from '../../game/game'

const POP_SECONDS = 0.25

export function Bin({ game }: { game: Game }) {
  const group = useRef<Group>(null)
  const shown = useRef({ spot: game.sim.spot, age: POP_SECONDS })
  const { topRadius, bottomRadius, height } = BIN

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
      <mesh castShadow receiveShadow position-y={height / 2}>
        <cylinderGeometry args={[topRadius, bottomRadius, height, 40, 1, true]} />
        <meshStandardMaterial color="#2f6f73" roughness={0.6} side={DoubleSide} />
      </mesh>
      <mesh position-y={0.022} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[bottomRadius, 40]} />
        <meshStandardMaterial color="#23474a" />
      </mesh>
      <mesh position-y={height} rotation-x={Math.PI / 2}>
        <torusGeometry args={[topRadius, 0.008, 10, 48]} />
        <meshStandardMaterial color="#3f8a8e" roughness={0.5} />
      </mesh>
    </group>
  )
}
