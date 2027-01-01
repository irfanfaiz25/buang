import type { ThrowInput } from './gesture'
import { Round, type ThrowRecord } from './round'

/** One throw as the player made it. Everything else about it follows from the seed. */
export interface LoggedThrow extends Omit<ThrowInput, 'phase'> {
  /** Round tick at release. */
  tick: number
}

/** All it takes to play a round again, and so to check its score. */
export interface RoundLog {
  seed: number
  throws: LoggedThrow[]
}

const toLogged = ({ tick, input: { speed, yaw, spin, squeeze } }: ThrowRecord): LoggedThrow => ({ tick, speed, yaw, spin, squeeze })

export const logOf = ({ seed, throws }: Pick<Round, 'seed' | 'throws'>): RoundLog => ({ seed, throws: throws.map(toLogged) })

/**
 * Plays a logged round to its end and returns it, for its score. Null when nobody can have played it
 * like this, such as throwing without an item in hand. onStep sees the round after every step.
 * Call dispose() on the result.
 */
export function playLog({ seed, throws }: RoundLog, onStep?: (round: Round) => void): Round | null {
  // The clock only starts with the first throw.
  if (throws[0]?.tick !== 0) return null
  const round = new Round(seed)
  let next = 0
  while (round.phase !== 'done') {
    if (throws[next]?.tick === round.sim.tick) {
      const { tick: _, ...input } = throws[next++]
      if (!round.throwItem(input)) break
    }
    round.step()
    onStep?.(round)
  }
  if (round.phase === 'done' && next === throws.length) return round
  round.dispose()
  return null
}
