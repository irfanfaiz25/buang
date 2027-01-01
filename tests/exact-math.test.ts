import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as exact from '../src/game/exact-math'

const range = (from: number, to: number, steps = 4000) => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
const worst = (inputs: number[], mine: (x: number) => number, theirs: (x: number) => number) =>
  Math.max(...inputs.map((x) => Math.abs(mine(x) - theirs(x))))

describe('exact math', () => {
  it('is as precise as the built-in functions', () => {
    const angles = [...range(-10, 10), ...range(-900, 900)]
    expect(worst(angles, exact.sin, Math.sin)).toBeLessThan(1e-13)
    expect(worst(angles, exact.cos, Math.cos)).toBeLessThan(1e-13)
    expect(worst(range(-1.4, 1.4), exact.tan, Math.tan)).toBeLessThan(1e-13)
    expect(worst(range(-1, 1), exact.acos, Math.acos)).toBeLessThan(1e-13)
    expect(worst(range(-120, 1), exact.exp, Math.exp)).toBeLessThan(1e-13)
    for (const y of range(-3, 3, 60)) expect(worst(range(-3, 3, 60), (x) => exact.atan2(y, x), (x) => Math.atan2(y, x))).toBeLessThan(1e-13)
    expect(exact.length(2, 3, 6)).toBe(7)
  })

  it('is what the rules use', () => {
    // gesture.ts reads the finger: its result is rounded and logged before it counts.
    // finale.ts, film.ts and game.ts only decide how fast things are shown.
    const free = ['gesture.ts', 'finale.ts', 'film.ts', 'game.ts', 'exact-math.ts']
    const folder = new URL('../src/game/', import.meta.url)
    for (const file of readdirSync(folder).filter((name) => !free.includes(name))) {
      const code = readFileSync(new URL(file, folder), 'utf8')
      const found = code.match(/Math\.(a?sinh?|a?cosh?|a?tanh?|atan2|hypot|exp|expm1|log\w*|pow|cbrt)\b|from 'three'/g)
      expect(found, file).toBeNull()
    }
  })
})
