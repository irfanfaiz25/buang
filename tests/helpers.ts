import { BIN_SPOTS, GESTURE, HAND, STEP, THROW, type BinSpot, type ItemKind } from '../src/game/config'
import { toThrow, type ThrowInput } from '../src/game/gesture'
import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { createRandom } from '../src/game/random'
import { Sim, type SimOptions } from '../src/game/sim'

/** Yaw that points straight at the bin. */
export const aimAt = (spot: BinSpot) => Math.atan2(BIN_SPOTS[spot].x - HAND.x, HAND.z - BIN_SPOTS[spot].z)

export function run(kind: ItemKind, input: ThrowInput, options: SimOptions) {
  const sim = new Sim(options)
  const item = sim.throwItem(kind, input)
  for (let t = 0; t < 6 && item.state === 'flying'; t += STEP) sim.step()
  const result = { state: item.state, bounces: item.bounces, touchedRim: item.touchedRim, end: { ...item.body.translation() } }
  sim.dispose()
  return result
}

/** Flick speed in the middle of the widest range that hits, throwing straight in still air. */
export function idealFlick(kind: ItemKind, spot: BinSpot, squeeze: number): number | undefined {
  let best: number[] = []
  let current: number[] = []
  for (let speed = GESTURE.minSpeed; speed <= GESTURE.maxSpeed; speed += 50) {
    const input = toThrow({ speed, angle: aimAt(spot) / THROW.yawScale, curve: 0 }, squeeze, 0)
    if (run(kind, input, { spot, fan: false }).state === 'hit') current.push(speed)
    else current = []
    if (current.length > best.length) best = [...current]
  }
  return best[Math.floor(best.length / 2)]
}

/** Hit rate of an imagined player who knows the right flick but repeats it imperfectly. */
export function hitRate(kind: ItemKind, spot: BinSpot, squeeze: number, fan: boolean, tries = 250) {
  const ideal = idealFlick(kind, spot, squeeze)
  if (!ideal) return 0
  const next = createRandom(7)
  const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())
  let hits = 0
  for (let i = 0; i < tries; i++) {
    const speed = ideal * (1 + normal() * 0.12)
    const angle = aimAt(spot) / THROW.yawScale + normal() * ((5 * Math.PI) / 180)
    const tick = Math.floor(next() * 360)
    const input = toThrow({ speed, angle, curve: 0 }, squeeze, next())
    if (run(kind, input, { spot, tick, fan }).state === 'hit') hits++
  }
  return hits / tries
}

/** Shared checks per item. Each item has its own test file so they run at the same time. */
export function checkBalance(kind: ItemKind) {
  describe(`${kind} balance`, () => {
    beforeAll(() => RAPIER.init())
    it.each(['near', 'middle', 'far'] as const)('squeezing pays off at the %s bin', (spot) => {
      const tight = hitRate(kind, spot, 1, true)
      const loose = hitRate(kind, spot, 0, true)
      console.log(`${kind} ${spot}: squeezed ${Math.round(tight * 100)}%, loose ${Math.round(loose * 100)}%`)
      expect(tight).toBeGreaterThan(0.35)
      expect(tight).toBeGreaterThan(loose)
      // The near bin is the easy warm-up; the others must stay a challenge.
      if (spot !== 'near') expect(tight).toBeLessThan(0.95)
    }, 60000)
  })
}
