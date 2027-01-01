import { toTicks } from '../../game/config'
import type { VisitPhase } from '../../game/visit'

/** How the ibu kos stands and looks. Angles in radians, the face from 0 to 1 per shape. */
export interface Pose {
  /** 0 is out of sight beside the door, 1 is in the middle of the doorway. */
  come: number
  /** Whole body, towards the side of the sandal. */
  lean: number
  /** Head: down, to the side, and turned to her left. */
  nod: number
  tilt: number
  turn: number
  /** The sandal: 0 is held up, more is swung towards the player, less is lowered. */
  swing: number
  /** The sandal from side to side. */
  shake: number
  shout: number
  shut: number
  worry: number
}

const AWAY: Pose = { come: 0, lean: 0.05, nod: 0, tilt: 0, turn: 0, swing: -0.5, shake: 0, shout: 0, shut: 0, worry: 0 }
const WATCHING: Pose = { come: 1, lean: 0.07, nod: 0.05, tilt: 0.08, turn: 0, swing: 0, shake: 0, shout: 0, shut: 0, worry: 0 }
/** One eye past the door frame. */
const PEEKING: Pose = { come: 0.42, lean: 0.16, nod: 0, tilt: 0.16, turn: 0.1, swing: -0.9, shake: 0, shout: 0, shut: 0, worry: 0 }
const ANGRY: Pose = { come: 1, lean: 0.02, nod: -0.06, tilt: 0, turn: 0, swing: 0.2, shake: 0, shout: 1, shut: 0, worry: 0 }
const STRUCK: Pose = { come: 1, lean: 0.03, nod: -0.24, tilt: -0.2, turn: 0.1, swing: -0.5, shake: 0, shout: 0.45, shut: 1, worry: 1 }

const POSES: Record<VisitPhase, Pose> = {
  none: AWAY, knock: AWAY, watching: WATCHING, leaving: PEEKING, caught: ANGRY, reward: AWAY,
}

/** How long she is stunned after something hit her. */
const STUNNED = toTicks(0.8)
/** She blinks this often, for this long (seconds). */
const BLINK = { every: 1.7, seconds: 0.11 }

export const isStunned = (tick: number, struckAt: number) => tick >= struckAt && tick < struckAt + STUNNED

/** What she does at this moment. Follows the clock of the round, so slow motion slows her down too. */
export function poseAt(phase: VisitPhase, tick: number, struckAt: number): Pose {
  if (phase === 'caught' && isStunned(tick, struckAt)) return STRUCK
  const pose = POSES[phase]
  const time = tick / toTicks(1)
  if (phase === 'caught') {
    // Shakes the sandal, and her mouth keeps going. Large, because easing takes off about half.
    return {
      ...pose,
      swing: pose.swing + 0.55 * Math.sin(time * 14),
      shake: 0.5 * Math.sin(time * 14 + 0.8),
      shout: 0.6 + 0.8 * Math.sin(time * 19),
      nod: pose.nod + 0.08 * Math.sin(time * 14 + 1),
    }
  }
  if (phase === 'watching') {
    // Her eyes stay on the player, her head searches the room.
    return {
      ...pose,
      tilt: pose.tilt + 0.05 * Math.sin(time * 2.1),
      turn: pose.turn + 0.12 * Math.sin(time * 1.6),
      shut: time % BLINK.every < BLINK.seconds ? 1 : 0,
    }
  }
  return pose
}
