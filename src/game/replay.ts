import { ITEMS, SCORE, STEP, type ItemKind } from './config'
import type { ThrowRecord } from './round'
import { Sim, type SimEvent } from './sim'

/** Pause on the result before the replay starts over (seconds). */
const HOLD = 1.2

export const start = (record: ThrowRecord) => {
  const sim = new Sim({ spot: record.spot, tick: record.tick })
  return { sim, item: sim.throwItem(record.kind, record.input) }
}

/** Runs a throw alone until it is decided. */
function rerun(record: ThrowRecord) {
  const { sim, item } = start(record)
  while (item.state === 'flying') sim.step()
  sim.dispose()
  return item
}

/** True when a throw from a link goes in on this device too. */
export const landsHere = (record: ThrowRecord) => rerun(record).state === 'hit'

/**
 * Throws every kind of item once in a room of its own, for nobody. The first throw is slow on a weak
 * phone, because the browser still has to get the physics ready: better while the game is loading.
 */
export function rehearse() {
  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    const sim = new Sim({ spot: 'near' })
    sim.throwItem(kind, { speed: 5, yaw: 0, spin: 0, squeeze: 0.5, phase: 0 })
    for (let i = 0; i < 90; i++) sim.step()
    sim.dispose()
  }
}

/**
 * Runs a throw alone and checks that it goes in the same way. It can differ when the
 * original touched other trash, or went into a bin that moved during the flight.
 */
export function replays(record: ThrowRecord): boolean {
  if (!record.score) return false
  const item = rerun(record)
  if (item.state !== 'hit') return false
  const { bounces, clean } = record.score
  return Math.min(item.bounces, SCORE.maxBounces) === bounces && (!item.touchedRim && item.bounces === 0) === clean
}

/** The highest scoring throw that can be shown faithfully. */
export function findBestThrow(throws: readonly ThrowRecord[]): ThrowRecord | null {
  return throws
    .filter((record) => record.score)
    .sort((a, b) => b.score!.points - a.score!.points)
    .find(replays) ?? null
}

/** Plays one throw in a loop. */
export class Replay {
  sim: Sim
  private item
  private held = 0

  constructor(readonly record: ThrowRecord) {
    ;({ sim: this.sim, item: this.item } = start(record))
  }

  step(): SimEvent[] {
    if (this.item.state !== 'flying') this.held += STEP
    if (this.held > HOLD) this.restart()
    return this.sim.step()
  }

  /** Back to the moment of the throw. */
  restart() {
    this.held = 0
    this.sim.dispose()
    ;({ sim: this.sim, item: this.item } = start(this.record))
  }

  dispose() {
    this.sim.dispose()
  }
}
