import { beforeEach, expect, it, vi } from 'vitest'
import places from '../src/assets/sounds.json'
import { mixer } from '../src/audio/mixer'
import { sound } from '../src/audio/sound'
import { VISIT } from '../src/game/config'

const stop = vi.fn()
const play = vi.spyOn(mixer, 'play')
const heard = () => play.mock.calls.map(([name]) => name)

beforeEach(() => {
  sound.endVisit()
  play.mockReset().mockReturnValue(stop)
  stop.mockReset()
})

it('knocks twice, and is done before the door opens', () => {
  sound.visit('knock')
  expect(heard()).toEqual(['knock', 'knock'])
  const last = Math.max(...play.mock.calls.map(([, options]) => options?.delay ?? 0))
  expect(last + Math.max(...places.clips.knock.map(([, seconds]) => seconds))).toBeLessThan(VISIT.warning)
})

it('scolds when she saw something, praises when she did not, and is silent otherwise', () => {
  for (const phase of ['watching', 'leaving', 'none'] as const) sound.visit(phase)
  expect(heard()).toEqual([])
  sound.visit('caught')
  expect(heard()).toEqual(['kos-angry'])
  sound.visit('reward')
  expect(heard()).toEqual(['kos-angry', 'kos-happy'])
})

it('is gone in a new round', () => {
  sound.visit('knock')
  sound.endVisit()
  expect(stop).toHaveBeenCalledTimes(2)
})
