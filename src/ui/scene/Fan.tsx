import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { FAN } from '../../game/config'
import type { Game } from '../../game/game'
import { fanAngle } from '../../game/wind'
import { useAssets } from '../assets'

const STREAKS = [
  { y: 0.1, z: -0.08, offset: 0 },
  { y: -0.08, z: 0.12, offset: 0.17 },
  { y: 0.02, z: 0.02, offset: 0.33 },
  { y: 0.15, z: 0.1, offset: 0.5 },
  { y: -0.14, z: -0.05, offset: 0.67 },
  { y: 0.05, z: -0.15, offset: 0.83 },
]
const REACH = 1.7
const SPIN = 22

export function Fan({ game }: { game: Game }) {
  const { fan } = useAssets()
  const streaks = useRef<Group>(null)

  useFrame(({ clock }, delta) => {
    const turn = -fanAngle(game.sim.tick)
    fan.head.rotation.y = turn
    // Turn with the head first, then spin around its axis.
    fan.blades.rotation.set(fan.blades.rotation.x + delta * game.pace * SPIN, turn, 0, 'YXZ')
    if (!streaks.current) return
    streaks.current.rotation.y = turn
    // Faint streaks travel along the beam so the player can read the wind.
    streaks.current.children.forEach((streak, i) => {
      const t = (clock.elapsedTime * 0.9 + STREAKS[i].offset) % 1
      streak.position.x = 0.25 + t * REACH
      streak.scale.x = Math.sin(Math.PI * t)
    })
  })

  return (
    <group position={[FAN.x, 0, FAN.z]}>
      <primitive object={fan.stand} />
      <primitive object={fan.head} />
      <primitive object={fan.blades} />
      <group ref={streaks} position-y={FAN.y}>
        {STREAKS.map(({ y, z }, i) => (
          <mesh key={i} position={[0, y, z]}>
            <boxGeometry args={[0.4, 0.003, 0.003]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.5} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
