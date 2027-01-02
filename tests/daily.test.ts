import RAPIER from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { readHash, dailyUrl, encodeChallenge } from '../src/game/challenge-link'
import { finishTry, marksOf, mustSend, numberOf, parseRecord, recordFor, startTry, triesLeft, untilNextRound, type DailyRecord, type DailyRound } from '../src/game/daily'
import type { DailyHandout } from '../src/game/daily-messages'
import { toShared } from '../src/game/challenge'
import { STEP } from '../src/game/config'
import { findBestThrow } from '../src/game/replay'
import { playLog } from '../src/game/round-log'
import { SEEDS, play } from '../tools/same-score/rounds'
import { Game } from '../src/game/game'
import { loadDaily } from '../src/game/storage'
import { strings } from '../src/ui/strings'
import { dayOf } from '../worker/stats'

const at = (time: string) => Date.parse(`${time}+07:00`)
const roundOn = (day: string): DailyRound => ({ day, number: numberOf(day), seed: numberOf(day) * 1000, token: `${day}.x` })
const fresh = (day: string) => recordFor(roundOn(day), null)

describe('the round of the day', () => {
  it('has a number that follows the days', () => {
    expect(numberOf('2027-01-05')).toBe(4)
    expect(numberOf('2027-02-01')).toBe(31)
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
      record = finishTry(startTry(record), score, marks, `t${score}`)
    }
    expect(record).toMatchObject({ used: 3, best: 900, marks: 'oo', throws: 't900' })
    expect(triesLeft(record)).toBe(0)
  })

  it('counts days in a row, once per day, until a day is missed', () => {
    const first = startTry(startTry(fresh('2027-01-31')))
    expect(first.streak).toBe(1)
    const second = startTry(recordFor(roundOn('2027-02-01'), first))
    expect(second).toMatchObject({ used: 1, best: null, streak: 2 })
    expect(recordFor(roundOn('2027-02-03'), second).streak).toBe(0)
    // Opening the screen without playing does not count as a day.
    const opened = recordFor(roundOn('2027-02-02'), second)
    expect(opened.streak).toBe(2)
    expect(recordFor(roundOn('2027-02-03'), opened).streak).toBe(0)
    // A clock that was set back.
    expect(recordFor(roundOn('2027-01-30'), second).streak).toBe(0)
  })

  it('notes how each throw went', () => {
    const score = { points: 100, bounces: 0, clean: true, combo: 1, reward: false }
    expect(marksOf([{ score }, {}, { seen: true }])).toBe('oxs')
  })

  it('survives storing, and ignores damaged data', () => {
    const record: DailyRecord = { ...fresh('2027-01-05'), used: 2, best: 0, marks: 'xx', throws: '0abc', streak: 4, name: 'Ani', sent: 0 }
    expect(parseRecord(JSON.stringify(record))).toEqual(record)
    for (const bad of [null, '', 'null', '5', '[]', '{}', '{"day":', JSON.stringify({ ...record, day: '2027-99-99' }),
      JSON.stringify({ ...record, used: -1 }), JSON.stringify({ ...record, marks: '<b>' }), JSON.stringify({ ...record, best: 'a' }),
      JSON.stringify({ ...record, seed: -1 }), JSON.stringify({ ...record, token: 'a b' }), JSON.stringify({ ...record, name: '' })]) {
      expect(parseRecord(bad)).toBeNull()
    }
  })
})

it('knows when a score still has to be sent', () => {
  const record = { ...fresh('2027-01-05'), best: 500 }
  expect(mustSend(record)).toBe(false)
  expect(mustSend({ ...record, name: 'Ani' })).toBe(true)
  expect(mustSend({ ...record, name: 'Ani', sent: 500 })).toBe(false)
  expect(mustSend({ ...record, name: 'Ani', best: 0 })).toBe(false)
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
  /** The server, whose clock can differ from the phone's. */
  const server = vi.fn(async (ahead = 0): Promise<DailyHandout | 'outdated'> => {
    const now = Date.now() + ahead
    return { round: roundOn(dayOf(now)), now, version: 3 }
  })
  async function openDaily() {
    const game = new Game(null, () => server())
    await game.openDaily()
    return game
  }

  it('uses a try at the first throw, not before', async () => {
    const game = await openDaily()
    expect(game.view).toMatchObject({ screen: 'daily', daily: { number: 4, attempt: 1, left: 3 } })
    game.restart()
    game.restart()
    expect(loadDaily()).toMatchObject({ used: 0 })
    flick(game)
    expect(game.view.daily).toMatchObject({ attempt: 1, left: 2, streak: 1 })
    expect(loadDaily()).toMatchObject({ used: 1, best: null })
  })

  it('gives the same round three times, then stops', async () => {
    const game = await openDaily()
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

  it('cannot be passed on as a challenge to practise with', async () => {
    const game = await openDaily()
    game.restart()
    playOut(game)
    expect(game.createChallenge('Ani')).toBeNull()
  })

  it('counts for the day it started', async () => {
    const game = await openDaily()
    game.restart()
    flick(game)
    vi.setSystemTime(at('2027-01-06T00:00:10'))
    while (game.view.screen === 'play') game.frame(1 / 60)
    expect(loadDaily()).toMatchObject({ day: '2027-01-05', used: 1, marks: expect.stringMatching(/^[oxs]$/) })
    // The next try belongs to the new day.
    game.restart()
    await vi.waitFor(() => expect(game.view).toMatchObject({ screen: 'daily', daily: { number: 5, attempt: 1, left: 3, streak: 1 } }))
  })

  it('shows the new day instead of starting an old round', async () => {
    const game = await openDaily()
    game.restart()
    vi.setSystemTime(at('2027-01-06T09:00:00'))
    flick(game)
    await vi.waitFor(() => expect(game.view).toMatchObject({ screen: 'daily', daily: { number: 5 } }))
    expect(loadDaily()).toMatchObject({ used: 0 })
  })

  it('leaves a normal game alone', async () => {
    const game = await openDaily()
    const { seed } = game.round
    game.open(null)
    expect(game.view.daily).toBeUndefined()
    expect(game.round.seed).not.toBe(seed)
    playOut(game)
    expect(loadDaily()).toMatchObject({ used: 0 })
  })

  it('asks for the round once a day, and then works offline', async () => {
    server.mockClear()
    const game = await openDaily()
    const { token } = loadDaily()!
    server.mockRejectedValue(new Error('offline'))
    await game.openDaily()
    expect(server).toHaveBeenCalledOnce()
    expect(loadDaily()?.token).toBe(token)
    vi.setSystemTime(at('2027-01-06T12:00:00'))
    await game.openDaily()
    expect(game.view).toMatchObject({ screen: 'daily', waiting: 'failed' })
    expect(game.view.daily).toBeUndefined()
    server.mockReset()
  })

  it('says when this page is too old, and ignores an answer that comes too late', async () => {
    const old = new Game(null, async () => 'outdated')
    await old.openDaily()
    expect(old.view.waiting).toBe('outdated')
    const late = new Game(null, async () => ({ round: roundOn('2027-01-05'), now: Date.now(), version: 3 }))
    const opening = late.openDaily()
    expect(late.view.waiting).toBe('loading')
    late.open(null)
    await opening
    expect(late.view).toMatchObject({ screen: 'play' })
    expect(late.view.daily).toBeUndefined()
  })

  it('follows the clock of the server when the phone is a day behind', async () => {
    const now = at('2027-01-06T12:00:00')
    const game = new Game(null, async () => ({ round: roundOn('2027-01-06'), now, version: 3 }))
    await game.openDaily()
    game.restart()
    flick(game)
    expect(game.view).toMatchObject({ screen: 'play', daily: { number: 5, left: 2 } })
  })

  it('remembers the name and what was sent', async () => {
    const game = new Game(null, async () => ({ round: roundOn('2027-01-05'), now: Date.now(), version: 3 }))
    await game.openDaily()
    game.restart()
    playOut(game)
    const { attempt } = game.view.daily!
    game.joinBoard('day', '  Ani  ')
    game.markSent('2027-01-05', 70)
    expect(loadDaily()).toMatchObject({ name: 'Ani', sent: 70, used: 1 })
    expect(game.view.daily).toMatchObject({ name: 'Ani', sent: 70, attempt })
    game.markSent('2027-01-04', 90)
    expect(loadDaily()?.sent).toBe(70)
    game.leaveBoard('day')
    expect(loadDaily()).toMatchObject({ name: null, sent: 0 })
  })
  it('shows the best throw of somebody else, and then its own again', async () => {
    const log = play(SEEDS[0])
    const round = playLog(log)!
    const best = encodeChallenge({ seed: log.seed, score: round.score, name: '', best: toShared(findBestThrow(round.throws)!) })
    round.dispose()
    const champion = { name: 'Juara', score: 900, best }
    const game = await openDaily()
    expect(game.replay).toBeNull()
    expect(game.watch(champion)).toBe(true)
    expect(game.view).toMatchObject({ screen: 'daily', watching: champion })
    expect(game.sim).toBe(game.replay!.sim)
    for (let frame = 0; frame < 600; frame++) game.frame(1 / 60)
    game.endWatching()
    expect(game.replay).toBeNull()
    expect(game.view.watching).toBeUndefined()

    for (const wrong of [null, 'nonsense', encodeChallenge({ seed: 1, score: 5, name: '', best: null })]) {
      expect(game.watch({ ...champion, best: wrong })).toBe(false)
    }
    // Starting a try ends it, and nobody can watch during one.
    game.watch(champion)
    game.restart()
    expect(game.view.watching).toBeUndefined()
    expect(game.replay).toBeNull()
    expect(game.watch(champion)).toBe(false)

    // A round with hits, as the made-up player throws it.
    const mine = play(game.round.seed).throws
    while (game.view.screen === 'play') {
      const due = mine.find(({ tick }) => tick === game.round.sim.tick)
      if (due) game.round.throwItem(due)
      game.frame(STEP)
    }
    const own = game.replay
    expect(own).not.toBeNull()
    game.watch(champion)
    expect(game.replay).not.toBe(own)
    game.endWatching()
    expect(game.replay).toBe(own)
  })

  // Last, because what could not be stored stays in memory.
  it('limits the tries when nothing can be stored', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked') } })
    const game = await openDaily()
    game.restart()
    flick(game)
    expect(game.today().left).toBe(2)
  })
})
