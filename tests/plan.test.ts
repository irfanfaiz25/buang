import { expect, it } from 'vitest'
import { ROUND, STEP } from '../src/game/config'
import { createPlan } from '../src/game/plan'

const list = <T>(get: (i: number) => T, n = 60) => Array.from({ length: n }, (_, i) => get(i))

it('depends only on the seed, not on the order it is read', () => {
  const a = createPlan(42)
  const b = createPlan(42)
  b.spot(20)
  b.phase(9)
  expect(list(a.item)).toEqual(list(b.item))
  expect(list(a.spot)).toEqual(list(b.spot))
  expect(list(a.phase)).toEqual(list(b.phase))
  expect(a.knockTick).toBe(b.knockTick)
  expect(list(createPlan(43).item)).not.toEqual(list(a.item))
})

it('always moves the bin and finishes the knock before time is up', () => {
  for (let seed = 0; seed < 200; seed++) {
    const plan = createPlan(seed)
    const spots = list(plan.spot, 20)
    expect(spots[0]).toBe('near')
    spots.slice(1).forEach((spot, i) => expect(spot).not.toBe(spots[i]))
    const start = plan.knockTick * STEP
    expect(start).toBeGreaterThanOrEqual(ROUND.seconds - 20)
    expect(start + ROUND.knockSeconds).toBeLessThanOrEqual(ROUND.seconds + 0.01)
  }
})
