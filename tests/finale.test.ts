import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { FINALE, ROUND, STEP, toTicks } from '../src/game/config'
import { isFinale, nextPace } from '../src/game/finale'
import { Round } from '../src/game/round'

beforeAll(() => RAPIER.init())

/** Plays one throw that leaves the hand just before time is up. */
function lastSecond(yaw: number, speed = 4.6) {
  const round = new Round(5)
  const input = { speed: 3.5, yaw: 1, spin: 0, squeeze: 1 }
  round.throwItem(input)
  while (round.sim.tick < toTicks(ROUND.seconds) - 10) round.step()
  round.throwItem({ ...input, yaw, speed })
  const slow: number[] = []
  let early = 0
  while (round.phase !== 'done') {
    if (isFinale(round)) round.phase === 'settling' ? slow.push(round.sim.tick) : early++
    round.step()
  }
  round.dispose()
  return { slow, early }
}

describe('finale', () => {
  it('slows down only while the last item comes near the bin', () => {
    const near = [3.8, 4.2, 4.6, 5, 5.4].map((speed) => lastSecond(0.1, speed))
    expect(near.some(({ slow }) => slow.length > 0)).toBe(true)
    for (const { slow, early } of near) {
      expect(early).toBe(0)
      // A short moment: even at the slowest pace it takes a few seconds at most.
      expect(slow.length * STEP).toBeLessThan(0.8)
    }
  })

  it('leaves a throw far beside the bin alone', () => {
    expect(lastSecond(-0.9).slow).toEqual([])
  })
})

describe('nextPace', () => {
  it('goes down softly, stays there, and comes back to exactly 1', () => {
    let pace = nextPace(1, true, 1 / 60)
    expect(pace).toBeGreaterThan(0.7)
    for (let i = 0; i < 60; i++) pace = nextPace(pace, true, 1 / 60)
    expect(pace).toBe(FINALE.pace)
    for (let i = 0; i < 60; i++) pace = nextPace(pace, false, 1 / 60)
    expect(pace).toBe(1)
  })
  it('does not depend on the frame rate', () => {
    const run = (fps: number) => Array.from({ length: fps / 10 }).reduce<number>((pace) => nextPace(pace, true, 1 / fps), 1)
    expect(run(60)).toBeCloseTo(run(120), 5)
  })
})
