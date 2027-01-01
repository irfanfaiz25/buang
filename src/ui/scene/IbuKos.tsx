import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { MathUtils, type Group } from 'three'
import { DOOR, ROOM } from '../../game/config'
import type { Game } from '../../game/game'
import { useAssets } from '../assets'
import { isStunned, poseAt, type Pose } from './ibu-kos-poses'

/** Where she stands while she watches, and where nobody can see her. She comes from the side that opens first. */
const INSIDE = DOOR.x[1] - 0.27
const HIDDEN = DOOR.x[1] + 0.46
/** Behind the doorway, as the wall is closed for everything that is thrown. */
const DEPTH = ROOM.back - 0.24
/** Turned to the player, who is right of the door. */
const FACING = Math.atan2(-INSIDE, -DEPTH)

/** How quickly she changes pose. The door, which has to make way for her, is a little faster. */
const EASE = 11
const FLINCH = 30

/** The ibu kos at the door. The rules live in the round; this only shows them. */
export function IbuKos({ game }: { game: Game }) {
  const { ibuKos } = useAssets()
  const place = useRef<Group>(null)
  const now = useRef<Pose>({ ...poseAt('none', 0, -Infinity) })

  useFrame((_, delta) => {
    if (!place.current) return
    const { round, replay } = game
    const { tick } = round.sim
    // A replay shows the room without visitors.
    const target = poseAt(replay ? 'none' : round.visit, tick, round.struckAt)
    const share = 1 - Math.exp(-delta * (isStunned(tick, round.struckAt) ? FLINCH : EASE))
    const pose = now.current
    for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = MathUtils.lerp(pose[key], target[key], share)
    // A blink is over before she would have started it.
    pose.shut = target.shut

    place.current.visible = pose.come > 0.01
    if (!place.current.visible) return
    place.current.position.x = MathUtils.lerp(HIDDEN, INSIDE, pose.come)
    place.current.rotation.set(0, FACING, pose.lean, 'YXZ')
    ibuKos.head.rotation.set(pose.nod, pose.turn, pose.tilt)
    ibuKos.face.rotation.copy(ibuKos.head.rotation)
    ibuKos.arm.rotation.set(pose.swing, 0, pose.shake)
    ibuKos.express(pose)
  })

  return (
    <group ref={place} position={[HIDDEN, 0, DEPTH]} visible={false}>
      <primitive object={ibuKos.root} />
    </group>
  )
}
