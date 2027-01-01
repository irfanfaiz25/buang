import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { Game } from '../src/game/game'
import { Round } from '../src/game/round'
import { logOf, playLog, type RoundLog } from '../src/game/round-log'
import { SEEDS, mathPrints, outcomeOf } from '../tools/same-score/rounds'

beforeAll(() => RAPIER.init())

const log: RoundLog = {
  seed: 5,
  throws: [0, 40, 90].map((tick) => ({ tick, speed: 3.5, yaw: -0.17, spin: 0, squeeze: 1 })),
}

describe('round log', () => {
  it('gives the score of a round played on a screen with an uneven pace', () => {
    const game = new Game()
    for (let i = 0; game.view.screen === 'play' && i < 20_000; i++) {
      const t = i * 1000
      game.press({ t, x: 180, y: 600 })
      for (let n = 1; n <= 6; n++) game.move({ t: t + n * 14, x: 180 - n * (2 + (i % 5)), y: 600 - n * (16 + (i % 9)) })
      game.release({ t: t + 85, x: 180 - 6 * (2 + (i % 5)), y: 600 - 6 * (16 + (i % 9)) })
      game.frame([0.016, 0.034, 0.007, 0.09][i % 4])
    }
    const { round } = game
    expect(round.phase).toBe('done')
    expect(round.throws.length).toBeGreaterThan(20)
    expect(round.score).toBeGreaterThan(0)
    const again = playLog(JSON.parse(JSON.stringify(logOf(round))))!
    expect([again.score, again.hits, again.bestStreak]).toEqual([round.score, round.hits, round.bestStreak])
    again.dispose()
  })

  it('refuses what nobody can have played', () => {
    const played = playLog(log)
    expect(played).toBeInstanceOf(Round)
    played?.dispose()
    const withTicks = (...ticks: number[]) => playLog({ ...log, throws: ticks.map((tick) => ({ ...log.throws[0], tick })) })
    expect(withTicks()).toBeNull()
    expect(withTicks(10, 60)).toBeNull() // the clock waits for the first throw
    expect(withTicks(0, 5)).toBeNull() // nothing in hand yet
    expect(withTicks(0, 90, 40)).toBeNull() // back in time
    expect(withTicks(0, 1e6)).toBeNull() // after the end
  })
})

/**
 * These numbers must come out the same on every device, or honest scores would be refused. Update
 * them (npx vitest -u) only together with CHALLENGE_VERSION. tools/same-score checks real phones.
 */
it('plays whole rounds like every other device', async () => {
  const result = { rounds: SEEDS.map(outcomeOf), math: mathPrints() }
  expect(result.rounds.some(({ hits }) => hits > 5)).toBe(true)
  await expect(JSON.stringify(result, null, 2) + '\n').toMatchFileSnapshot('../tools/same-score/expected.json')
}, 60_000)
