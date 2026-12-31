import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { FAN } from '../../game/config'
import type { Game } from '../../game/game'
import { fanAngle } from '../../game/wind'

const HEAD = 0.18
const STREAKS = [
  { y: 0.1, z: -0.08, offset: 0 },
  { y: -0.08, z: 0.12, offset: 0.17 },
  { y: 0.02, z: 0.02, offset: 0.33 },
  { y: 0.15, z: 0.1, offset: 0.5 },
  { y: -0.14, z: -0.05, offset: 0.67 },
  { y: 0.05, z: -0.15, offset: 0.83 },
]
const REACH = 1.7

export function Fan({ game }: { game: Game }) {
  const head = useRef<Group>(null)
  const blades = useRef<Group>(null)
  const streaks = useRef<Group>(null)

  useFrame(({ clock }, delta) => {
    if (head.current) head.current.rotation.y = -fanAngle(game.sim.tick)
    if (blades.current) blades.current.rotation.x += delta * 22
    // Faint streaks travel along the beam so the player can read the wind.
    streaks.current?.children.forEach((streak, i) => {
      const t = (clock.elapsedTime * 0.9 + STREAKS[i].offset) % 1
      streak.position.x = 0.25 + t * REACH
      streak.scale.x = Math.sin(Math.PI * t)
    })
  })

  return (
    <group position={[FAN.x, 0, FAN.z]}>
      <mesh castShadow position-y={FAN.y / 2}>
        <cylinderGeometry args={[0.018, 0.018, FAN.y, 12]} />
        <meshStandardMaterial color="#6d6a66" />
      </mesh>
      <mesh castShadow position-y={0.015}>
        <cylinderGeometry args={[0.17, 0.19, 0.03, 28]} />
        <meshStandardMaterial color="#6d6a66" />
      </mesh>
      <group ref={head} position-y={FAN.y}>
        <mesh rotation-z={Math.PI / 2} position-x={-0.07}>
          <cylinderGeometry args={[0.05, 0.06, 0.12, 16]} />
          <meshStandardMaterial color="#5c5955" />
        </mesh>
        <mesh castShadow rotation-y={Math.PI / 2}>
          <torusGeometry args={[HEAD, 0.009, 8, 36]} />
          <meshStandardMaterial color="#5c5955" />
        </mesh>
        <group ref={blades}>
          {[0, 1, 2].map((i) => (
            <group key={i} rotation-x={(i * Math.PI * 2) / 3}>
              <mesh position-y={0.09} rotation-y={0.5}>
                <boxGeometry args={[0.006, 0.14, 0.08]} />
                <meshStandardMaterial color="#8fb7c4" />
              </mesh>
            </group>
          ))}
        </group>
        <group ref={streaks}>
          {STREAKS.map(({ y, z }, i) => (
            <mesh key={i} position={[0, y, z]}>
              <boxGeometry args={[0.4, 0.003, 0.003]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.5} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  )
}
