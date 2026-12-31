import { describe, expect, it } from 'vitest'
import { handMotion } from '../src/ui/hand-motion'

describe('hand motion', () => {
  it('holds the item when a throw is possible', () => {
    expect(handMotion(0)).toEqual({ throwing: false, open: 0, swing: 0, away: 0 })
  })

  it('lets go from the grip, so the throw starts without a jump', () => {
    const { throwing, open, swing, away } = handMotion(1)
    expect(throwing).toBe(true)
    expect([open, swing, away]).toEqual([0, 0, 0])
  })

  it('opens the fingers within a few frames', () => {
    expect(handMotion(1 - 0.17).open).toBe(1)
  })

  it('changes to the next item only out of sight', () => {
    let before = handMotion(1)
    for (let cooldown = 1; cooldown >= 0; cooldown -= 0.001) {
      const now = handMotion(cooldown)
      if (before.throwing && !now.throwing) {
        expect(before.away).toBeGreaterThan(0.98)
        expect(now.away).toBeGreaterThan(0.98)
      }
      before = now
    }
    expect(before.throwing).toBe(false)
  })

  it('is back in place when the wait ends', () => {
    expect(handMotion(0.001).away).toBeLessThan(0.001)
  })
})
