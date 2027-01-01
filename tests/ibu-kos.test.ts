import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import places from '../src/assets/sounds.json'
import { mixer } from '../src/audio/mixer'
import { sound } from '../src/audio/sound'

const stop = vi.fn()
const play = vi.spyOn(mixer, 'play')
/** Her lines so far: what, and when it starts (seconds). */
const lines = () => play.mock.calls.filter(([name]) => name.startsWith('kos-')).map(([name, options]) => [name, options?.delay ?? 0] as const)

beforeEach(() => {
  vi.useFakeTimers()
  // Ends what the test before left behind, then counts from zero.
  sound.endVisit()
  play.mockReset().mockReturnValue(stop)
  stop.mockReset()
})
afterEach(() => void vi.useRealTimers())

it('complains once the knocking is over', () => {
  sound.knock()
  const knocks = play.mock.calls.filter(([name]) => name === 'knock').map(([, options]) => options?.delay ?? 0)
  const longest = Math.max(...places.clips.knock.map(([, seconds]) => seconds))
  const [[name, at]] = lines()
  expect(name).toBe('kos-angry')
  expect(at).toBeGreaterThan(Math.max(...knocks) + longest - 0.1)
})

it('praises the first hit only, and never talks over herself', () => {
  sound.hit(1, false)
  expect(lines()).toHaveLength(0)
  sound.knock()
  vi.advanceTimersByTime(500)
  sound.hit(2, true)
  sound.hit(3, true)
  const [[, complaint], [name, praise], ...more] = lines()
  expect(name).toBe('kos-happy')
  expect(more).toHaveLength(0)
  const longest = Math.max(...places.clips['kos-angry'].map(([, seconds]) => seconds))
  expect(0.5 + praise).toBeGreaterThan(complaint + longest)
})

it('praises soon when she is already quiet', () => {
  sound.knock()
  vi.advanceTimersByTime(4500)
  sound.hit(1, true)
  expect(lines()[1][1]).toBeLessThan(0.5)
})

it('is gone in a new round', () => {
  sound.knock()
  sound.endVisit()
  expect(stop).toHaveBeenCalledTimes(3)
  sound.hit(1, true)
  expect(lines()).toHaveLength(1)
})
