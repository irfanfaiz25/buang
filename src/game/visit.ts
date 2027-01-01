import { DOOR, ROOM, VISIT, toTicks } from './config'
import type { Random } from './random'
import type { Vec } from './wind'

/**
 * none: nobody at the door
 * knock: she is about to come in, throwing is still safe
 * watching: the door is open, do not throw
 * leaving: she seems to go, but will look once more
 * caught: she saw a throw; lasts until she is gone
 * reward: gone without having seen anything, hits score more
 */
export type VisitPhase = 'none' | 'knock' | 'watching' | 'leaving' | 'caught' | 'reward'

/** One visit of the ibu kos, in round ticks. Every end is the first tick after it. */
export interface Visit {
  knock: number
  /** When she looks into the room: once, or twice when she tricks the player. */
  looks: readonly { from: number; to: number }[]
  rewardEnd: number
}

export function planVisit(random: Random): Visit {
  const [earliest, latest] = VISIT.knock
  const knock = toTicks(earliest + (latest - earliest) * random())
  const first = { from: knock + toTicks(VISIT.warning), to: knock + toTicks(VISIT.warning + VISIT.look) }
  const looks = [first]
  if (random() < VISIT.trickChance) {
    const from = first.to + toTicks(VISIT.pretend)
    looks.push({ from, to: from + toTicks(VISIT.secondLook) })
  }
  return { knock, looks, rewardEnd: looks[looks.length - 1].to + toTicks(VISIT.reward) }
}

export function visitPhase({ knock, looks, rewardEnd }: Visit, tick: number, caught: boolean): VisitPhase {
  const gone = looks[looks.length - 1].to
  if (tick < knock || tick >= rewardEnd) return 'none'
  if (tick >= gone) return caught ? 'none' : 'reward'
  if (caught) return 'caught'
  if (tick < looks[0].from) return 'knock'
  return looks.some(({ from, to }) => tick >= from && tick < to) ? 'watching' : 'leaving'
}

/** True when she sees a throw. A moment after the door opens it is still forgiven: nobody reacts faster. */
export const seesThrow = ({ looks }: Visit, tick: number) =>
  looks.some(({ from, to }) => tick >= from + toTicks(VISIT.grace) && tick < to)

/** True when something lands in the doorway, where she stands. */
export const inDoorway = ({ x, y, z }: Vec) =>
  x > DOOR.x[0] && x < DOOR.x[1] && y < DOOR.height && z < ROOM.back + VISIT.doorwayDepth
