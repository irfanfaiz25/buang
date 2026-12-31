import { describe, expect, it } from 'vitest'
import { readFlick, type Sample } from '../src/game/gesture'

const flick = (dx: number, dy: number, ms: number, holdMs = 500): Sample[] => {
  const out: Sample[] = [{ t: 0, x: 200, y: 600 }]
  for (let i = 0; i <= 10; i++) out.push({ t: holdMs + (ms * i) / 10, x: 200 + (dx * i) / 10, y: 600 - (dy * i) / 10 })
  return out
}

describe('gesture', () => {
  it('reads speed and direction, ignoring the hold before the flick', () => {
    const f = readFlick(flick(0, 150, 100))!
    expect(f.speed).toBeCloseTo(1500, 0)
    expect(f.angle).toBeCloseTo(0)
    expect(f.curve).toBe(0)
    expect(readFlick(flick(80, 150, 100))!.angle).toBeGreaterThan(0)
  })

  it('keeps the item for slow, downward, or tap gestures', () => {
    expect(readFlick(flick(0, 20, 100))).toBeNull()
    expect(readFlick(flick(0, -150, 100))).toBeNull()
    expect(readFlick([{ t: 0, x: 0, y: 0 }, { t: 2, x: 0, y: 0 }])).toBeNull()
  })

  it('keeps the item when the finger stops before release', () => {
    const s = flick(0, 150, 100)
    const last = s[s.length - 1]
    s.push({ ...last, t: last.t + 200 })
    expect(readFlick(s)).toBeNull()
  })

  it('reads a bend to the right as positive curve', () => {
    const s = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ t: i * 14, x: i * i * 3, y: 500 - i * 20 }))
    expect(readFlick(s)!.curve).toBeGreaterThan(0)
  })
})
