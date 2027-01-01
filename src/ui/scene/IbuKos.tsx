import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { DOOR, ROOM } from '../../game/config'
import type { Game } from '../../game/game'
import type { VisitPhase } from '../../game/visit'

/** How far she has come in: 0 is out of sight beside the door, 1 is looking in. */
const SHOWN: Record<VisitPhase, number> = { none: 0, knock: 0, watching: 1, leaving: 0.3, caught: 1, reward: 0 }
/** A little slower than the door, which has to make way for her. */
const EASE = 11

const MIDDLE = (DOOR.x[0] + DOOR.x[1]) / 2
/** She comes from the side where the door opens first. */
const HIDDEN = DOOR.x[1] + 0.35
/** Just behind the doorway. */
const DEPTH = ROOM.back - 0.2

/** Stand-in made of simple shapes, to try the rules. The final figure replaces this whole file. */
export function IbuKos({ game }: { game: Game }) {
  const body = useRef<Group>(null)
  const shown = useRef(0)

  useFrame((_, delta) => {
    if (!body.current) return
    const visit = game.round.visit
    shown.current += ((game.replay ? 0 : SHOWN[visit]) - shown.current) * (1 - Math.exp(-delta * EASE))
    const s = shown.current
    body.current.visible = s > 0.01
    body.current.position.x = HIDDEN + (MIDDLE + 0.1 - HIDDEN) * s
    body.current.rotation.z = visit === 'caught' ? Math.sin(performance.now() / 45) * 0.06 : 0.1 * s
  })

  return (
    <group ref={body} position={[HIDDEN, 0, DEPTH]} visible={false}>
      <Ball at={[0, 0.75, 0.04]} size={[0.27, 0.62, 0.05]} color="#8a4a22" />
      <Ball at={[0, 1.45, 0.06]} size={[0.16, 0.18, 0.05]} color="#c98d62" />
      <Ball at={[0, 1.58, 0.05]} size={[0.19, 0.12, 0.05]} color="#2a1d18" />
      {[-0.15, -0.05, 0.05, 0.15].map((x) => (
        <Ball key={x} at={[x, 1.67 - x * x * 2, 0.09]} size={[0.045, 0.045, 0.03]} color="#f07ba6" />
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Ball at={[side * 0.06, 1.46, 0.11]} size={[0.026, 0.02, 0.01]} color="#ffffff" />
          <Ball at={[side * 0.06, 1.46, 0.12]} size={[0.011, 0.013, 0.01]} color="#1a1210" />
          <Bar at={[side * 0.06, 1.5, 0.12]} size={[0.07, 0.014]} turn={side * 0.4} color="#1a1210" />
          <Bar at={[side * 0.095, 1.545, 0.12]} size={[0.05, 0.05]} turn={side * 0.5} color="#f3ead6" />
        </group>
      ))}
      <Bar at={[0, 1.37, 0.12]} size={[0.06, 0.012]} turn={0} color="#7a2a22" />
      <Ball at={[0.3, 1.2, 0.1]} size={[0.06, 0.14, 0.02]} color="#3b78c4" />
    </group>
  )
}

type Triple = [number, number, number]

function Ball({ at, size, color }: { at: Triple; size: Triple; color: string }) {
  return (
    <mesh position={at} scale={size}>
      <sphereGeometry args={[1, 20, 14]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}

function Bar({ at, size, turn, color }: { at: Triple; size: [number, number]; turn: number; color: string }) {
  return (
    <mesh position={at} rotation-z={turn}>
      <planeGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}
