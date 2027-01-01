import { expect, it } from 'vitest'
import { ROUND, STEP, VISIT, toTicks } from '../src/game/config'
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
  expect(a.visit).toEqual(b.visit)
  expect(list(createPlan(43).item)).not.toEqual(list(a.item))
})

it('opens every round with paper and keeps the mix fair', () => {
  for (let seed = 0; seed < 50; seed++) {
    const plan = createPlan(seed)
    expect(plan.item(0)).toBe('paper')
    for (let group = 0; group < 5; group++) {
      expect(list((i) => plan.item(group * 4 + i), 4).sort()).toEqual(['bag', 'can', 'paper', 'paper'])
    }
  }
})

it('always moves the bin', () => {
  for (let seed = 0; seed < 200; seed++) {
    const plan = createPlan(seed)
    const spots = list(plan.spot, 20)
    expect(spots[0]).toBe('near')
    spots.slice(1).forEach((spot, i) => expect(spot).not.toBe(spots[i]))
  }
})

it('fits the whole visit into the round, with a trick now and then', () => {
  let tricks = 0
  const rounds = 600
  for (let seed = 0; seed < rounds; seed++) {
    const { knock, looks, rewardEnd } = createPlan(seed).visit
    expect(knock * STEP).toBeGreaterThanOrEqual(VISIT.knock[0])
    expect(looks[0].from - knock).toBe(toTicks(VISIT.warning))
    looks.forEach(({ from, to }, i) => {
      expect(to).toBeGreaterThan(from)
      if (i > 0) expect(from).toBeGreaterThan(looks[i - 1].to)
    })
    expect(rewardEnd).toBeGreaterThan(looks[looks.length - 1].to)
    expect(rewardEnd).toBeLessThanOrEqual(toTicks(ROUND.seconds))
    if (looks.length === 2) tricks++
  }
  expect(tricks / rounds).toBeGreaterThan(VISIT.trickChance - 0.07)
  expect(tricks / rounds).toBeLessThan(VISIT.trickChance + 0.07)
})
