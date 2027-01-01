import * as exact from '../../src/game/exact-math'
import type { BinSpot } from '../../src/game/config'
import { createRandom } from '../../src/game/random'
import { Round } from '../../src/game/round'
import { logOf, playLog, type RoundLog } from '../../src/game/round-log'

/** The same rounds everywhere: on every phone, in every browser and in Node. */
export const SEEDS = Array.from({ length: 20 }, (_, i) => 7919 * (i + 1))

/** Roughly right for each place, so that hits, rim shots, bounces and misses all happen. */
const SPEED: Record<BinSpot, readonly [number, number]> = { near: [3.3, 4.3], middle: [4.3, 5.6], far: [5, 6.6] }
const YAW: Record<BinSpot, number> = { near: -0.17, middle: 0, far: 0.115 }

/** A made-up player. Uses only plain arithmetic, so it throws the same everywhere. */
export function play(seed: number): RoundLog {
  const round = new Round(seed)
  const random = createRandom(seed + 1)
  let wait = 0
  while (round.phase !== 'done') {
    if (round.canThrow && wait-- <= 0) {
      const [low, high] = SPEED[round.sim.spot]
      const squeeze = random()
      round.throwItem({
        speed: low + (high - low) * random(),
        yaw: YAW[round.sim.spot] + (random() - 0.5) * 0.12,
        spin: (random() - 0.5) * 6,
        squeeze,
      })
      wait = Math.floor(random() * 40)
    }
    round.step()
  }
  const log = logOf(round)
  round.dispose()
  return log
}

export interface Outcome {
  seed: number
  score: number
  hits: number
  throws: number
  /** Changes when any item is anywhere else at any moment, however little. */
  path: string
}

/** Plays a round, then plays its log while following every item exactly. */
export function outcomeOf(seed: number): Outcome {
  const log = play(seed)
  const place = new Float64Array(7)
  const bits = new Uint32Array(place.buffer)
  let hash = 0x811c9dc5
  const round = playLog(log, ({ sim }) => {
    for (const { body } of sim.items) {
      const { x, y, z } = body.translation()
      const turn = body.rotation()
      place.set([x, y, z, turn.x, turn.y, turn.z, turn.w])
      for (const part of bits) hash = Math.imul(hash ^ part, 0x01000193)
    }
  })
  if (!round) throw new Error(`Round ${seed} cannot be played again`)
  const { score, hits } = round
  round.dispose()
  return { seed, score, hits, throws: log.throws.length, path: (hash >>> 0).toString(16).padStart(8, '0') }
}

/** One number for each function of the rules, over many inputs. Shows where to look if rounds differ. */
export function mathPrints(): Record<string, string> {
  const random = createRandom(1)
  const inputs = Array.from({ length: 20_000 }, () => (random() - 0.5) * 20)
  const functions: Record<string, (x: number, y: number) => number> = {
    ...exact,
    acos: (x) => exact.acos(x / 10),
    square: (x) => x ** 2,
  }
  return Object.fromEntries(
    Object.entries(functions).map(([name, f]) => {
      const results = new Float64Array(inputs.map((x, i) => f(x, inputs[(i + 1) % inputs.length])))
      let hash = 0x811c9dc5
      for (const part of new Uint32Array(results.buffer)) hash = Math.imul(hash ^ part, 0x01000193)
      return [name, (hash >>> 0).toString(16).padStart(8, '0')]
    }),
  )
}
