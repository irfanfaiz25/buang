import RAPIER from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readHash, dailyUrl } from '../src/game/challenge-link'
import { dailyRound, finishTry, marksOf, parseRecord, recordFor, startTry, triesLeft, untilNextRound, type DailyRecord } from '../src/game/daily'
import { Game } from '../src/game/game'
import { loadDaily } from '../src/game/storage'
import { strings } from '../src/ui/strings'

const at = (time: string) => Date.parse(`${time}+07:00`)
const fresh = (day: string) => recordFor(day, null)

describe('the round of the day', () => {
  it('changes at midnight in Jakarta', () => {
    const evening = dailyRound(at('2027-01-05T23:59:59'))
    const night = dailyRound(at('2027-01-06T00:00:00'))
    expect(evening).toMatchObject({ day: '2027-01-05', number: 5 })
    expect(night).toMatchObject({ day: '2027-01-06', number: 6 })
    expect(night.seed).not.toBe(evening.seed)
    expect(dailyRound(at('2027-01-05T00:00:00'))).toEqual(evening)
  })

  it('counts down to that moment', () => {
    expect(untilNextRound(at('2027-01-05T23:59:59'))).toBe(1000)
    expect(untilNextRound(at('2027-01-05T00:00:00'))).toBe(86_400_000)
  })

  it('opens from its link', () => {
    const url = dailyUrl({ origin: 'https://buang.my.id', pathname: '/' })
    expect(readHash(new URL(url).hash)).toEqual({ type: 'daily' })
  })
})

describe('the record of the day', () => {
  it('allows three tries and keeps the best', () => {
    let record = fresh('2027-01-05')
    for (const [score, marks] of [[300, 'ox'], [900, 'oo'], [500, 'xo']] as const) {
      expect(triesLeft(record)).toBeGreaterThan(0)
      record = finishTry(startTry(record), score, marks)
    }
    expect(record).toMatchObject({ used: 3, best: 900, marks: 'oo' })
    expect(triesLeft(record)).toBe(0)
  })

  it('counts days in a row, once per day, until a day is missed', () => {
    const first = startTry(startTry(fresh('2027-01-31')))
    expect(first.streak).toBe(1)
    const second = startTry(recordFor('2027-02-01', first))
    expect(second).toMatchObject({ used: 1, best: null, streak: 2 })
    expect(recordFor('2027-02-03', second).streak).toBe(0)
    // A clock that was set back.
    expect(recordFor('2027-01-30', second).streak).toBe(0)
  })

  it('notes how each throw went', () => {
    const score = { points: 100, bounces: 0, clean: true, combo: 1, reward: false }
    expect(marksOf([{ score }, {}, { seen: true }])).toBe('oxs')
  })

  it('survives storing, and ignores damaged data', () => {
    const record: DailyRecord = { day: '2027-01-05', used: 2, best: 0, marks: 'xx', streak: 4 }
    expect(parseRecord(JSON.stringify(record))).toEqual(record)
    for (const bad of [null, '', 'null', '5', '[]', '{}', '{"day":', JSON.stringify({ ...record, day: '2027-99-99' }),
      JSON.stringify({ ...record, used: -1 }), JSON.stringify({ ...record, marks: '<b>' }), JSON.stringify({ ...record, best: 'a' })]) {
      expect(parseRecord(bad)).toBeNull()
    }
  })
})

it('writes a result for a chat, ten throws per row', () => {
  const url = 'https://buang.my.id/#harian'
  expect(strings.daily.message(12, 4681, 'ooxsooooooox', 4, url)).toBe(
    `Buang! #12 – 4.681\n🗑️🗑️❌👀🗑️🗑️🗑️🗑️🗑️🗑️\n🗑️❌\n🔥 4 hari beruntun\nBisa ngalahin?\n${url}`,
  )
  expect(strings.daily.message(1, 100, 'o', 1, url)).not.toContain('beruntun')
})

describe('playing it', () => {
  beforeAll(() => RAPIER.init())
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    })
    vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-05T12:00:00') })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  function flick(game: Game) {
    game.press({ t: 0, x: 200, y: 600 })
    for (let i = 1; i <= 5; i++) game.move({ t: i * 16, x: 200, y: 600 - i * 28 })
    game.release({ t: 90, x: 200, y: 450 })
  }
  function playOut(game: Game) {
    flick(game)
    for (let frame = 0; frame < 60 * 60 && game.view.screen === 'play'; frame++) game.frame(1 / 60)
  }
  function openDaily() {
    const game = new Game()
    game.openDaily()
    return game
  }

  it('uses a try at the first throw, not before', () => {
    const game = openDaily()
    expect(game.view).toMatchObject({ screen: 'daily', daily: { number: 5, attempt: 1, left: 3 } })
    game.restart()
    game.restart()
    expect(loadDaily()).toBeNull()
    flick(game)
    expect(game.view.daily).toMatchObject({ attempt: 1, left: 2, streak: 1 })
    expect(loadDaily()).toMatchObject({ used: 1, best: null })
  })

  it('gives the same round three times, then stops', () => {
    const game = openDaily()
    const { seed } = game.round
    for (let attempt = 1; attempt <= 3; attempt++) {
      game.restart()
      expect(game.round.seed).toBe(seed)
      expect(game.view.daily?.attempt).toBe(attempt)
      playOut(game)
      expect(game.view).toMatchObject({ screen: 'result', daily: { attempt, left: 3 - attempt } })
      expect(game.view.daily?.marks).toHaveLength(1)
    }
    game.restart()
    expect(game.view).toMatchObject({ screen: 'daily', daily: { left: 0 } })
  })

  it('cannot be passed on as a challenge to practise with', () => {
    const game = openDaily()
    game.restart()
    playOut(game)
    expect(game.createChallenge('Ani')).toBeNull()
  })

  it('counts for the day it started', () => {
    const game = openDaily()
    game.restart()
    flick(game)
    vi.setSystemTime(at('2027-01-06T00:00:10'))
    while (game.view.screen === 'play') game.frame(1 / 60)
    expect(loadDaily()).toMatchObject({ day: '2027-01-05', used: 1, marks: expect.stringMatching(/^[oxs]$/) })
    // The next try belongs to the new day.
    game.restart()
    expect(game.view).toMatchObject({ screen: 'daily', daily: { number: 6, attempt: 1, left: 3, streak: 1 } })
  })

  it('shows the new day instead of starting an old round', () => {
    const game = openDaily()
    game.restart()
    vi.setSystemTime(at('2027-01-06T09:00:00'))
    flick(game)
    expect(game.view).toMatchObject({ screen: 'daily', daily: { number: 6 } })
    expect(loadDaily()).toBeNull()
  })

  it('leaves a normal game alone', () => {
    const game = openDaily()
    const { seed } = game.round
    game.open(null)
    expect(game.view.daily).toBeUndefined()
    expect(game.round.seed).not.toBe(seed)
    playOut(game)
    expect(loadDaily()).toBeNull()
  })

  it('limits the tries when nothing can be stored', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked') } })
    const game = openDaily()
    game.restart()
    flick(game)
    expect(game.today().left).toBe(2)
  })
})
