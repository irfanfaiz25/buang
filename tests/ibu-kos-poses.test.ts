import { expect, it } from 'vitest'
import { toTicks } from '../src/game/config'
import type { VisitPhase } from '../src/game/visit'
import { isStunned, poseAt } from '../src/ui/scene/ibu-kos-poses'

const NEVER = -Infinity

it('is out of sight whenever throwing is safe', () => {
  for (const phase of ['none', 'knock', 'reward'] as VisitPhase[]) expect(poseAt(phase, 100, NEVER).come).toBe(0)
  for (const phase of ['watching', 'caught'] as VisitPhase[]) expect(poseAt(phase, 100, NEVER).come).toBe(1)
})

it('keeps her eyes open while she watches, except to blink', () => {
  const open = Array.from({ length: toTicks(3) }, (_, tick) => poseAt('watching', tick, NEVER).shut).filter((shut) => shut === 0)
  expect(open.length).toBeGreaterThan(toTicks(3) * 0.85)
  expect(open.length).toBeLessThan(toTicks(3))
})

it('is stunned for a moment when something hits her, then scolds on', () => {
  expect(poseAt('caught', 500, 500)).toMatchObject({ shut: 1, worry: 1 })
  expect(poseAt('caught', 500 + toTicks(1), 500)).toMatchObject({ shut: 0, worry: 0 })
  expect(isStunned(499, 500)).toBe(false)
  // Hit in the last moment: she still leaves with the door.
  expect(poseAt('none', 510, 500).come).toBe(0)
})
