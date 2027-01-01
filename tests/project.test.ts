import { expect, it } from 'vitest'
import { BIN_SPOTS, HAND } from '../src/game/config'
import { onScreen } from '../src/ui/project'

it('puts labels where the bin is', () => {
  const at = (spot: keyof typeof BIN_SPOTS, aspect = 1.6) => onScreen({ ...BIN_SPOTS[spot], y: 0.6 }, aspect)
  expect(at('near').left).toBeLessThan(0.5)
  expect(at('middle').left).toBeCloseTo(0.5)
  expect(at('far').left).toBeGreaterThan(0.5)
  // Further away is higher on the screen.
  expect(at('far').top).toBeLessThan(at('near').top)
  expect(onScreen(HAND, 1).top).toBeGreaterThan(0.6)
})

it('keeps labels inside narrow screens', () => {
  const { left } = onScreen({ ...BIN_SPOTS.near, y: 0.6 }, 0.3)
  expect(left).toBeGreaterThanOrEqual(0.24)
})
