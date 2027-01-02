import RAPIER from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { THROW } from '../src/game/config'
import { mustSend } from '../src/game/daily'
import { Game } from '../src/game/game'
import { decodeThrows } from '../src/game/log-code'
import { playLog } from '../src/game/round-log'
import { loadDaily, loadWeekly, saveWeekly } from '../src/game/storage'
import { enterWeek, finishRound, parseWeekly, weekFor } from '../src/game/weekly'
import { sendUnsent } from '../src/online/server'
import { HOST, at, createServer, throws } from './fake-server'
import { aimAt, idealFlick } from './helpers'

const WEEK = 'w2027-01-04'
const empty = weekFor(WEEK, null)
const played = finishRound(empty, { score: 500, seed: 7, throws })

describe('the record of the week', () => {
  it('keeps the best round, with what is needed to play it again', () => {
    expect(played).toMatchObject({ best: 500, seed: 7, throws })
    expect(finishRound(played, { score: 400, seed: 8, throws: '' })).toBe(played)
    expect(finishRound(played, { score: 500, seed: 8, throws: '' })).toBe(played)
    expect(finishRound(played, { score: 501, seed: 8, throws: '' })).toMatchObject({ best: 501, seed: 8 })
    expect(finishRound(empty, { score: 0, seed: 8, throws }).best).toBeNull()
  })

  it('starts again on Monday, and when the rules changed', () => {
    const joined = { ...played, token: 'w.a', name: 'Ani', sent: 500 }
    expect(weekFor(WEEK, joined)).toBe(joined)
    expect(weekFor('w2027-01-11', joined)).toMatchObject({ day: 'w2027-01-11', best: null, token: '', name: null, sent: 0 })
    // Still on the list, where a better score under the new rules can follow.
    expect(weekFor(WEEK, { ...joined, version: 1 })).toMatchObject({ best: null, token: 'w.a', name: 'Ani', sent: 500 })
  })

  it('keeps its first token of a week', () => {
    const first = enterWeek(played, { week: WEEK, token: 'w.a' })
    expect(first).toMatchObject({ token: 'w.a', best: 500 })
    expect(enterWeek(first, { week: WEEK, token: 'w.b' }).token).toBe('w.a')
    expect(enterWeek(first, { week: 'w2027-01-11', token: 'w.b' })).toMatchObject({ day: 'w2027-01-11', token: 'w.b' })
  })

  it('reads back what was stored, and nothing damaged', () => {
    expect(parseWeekly(JSON.stringify(played))).toEqual(played)
    for (const wrong of [null, '', '{', '{}', JSON.stringify({ ...played, day: '2027-01-04' }), JSON.stringify({ ...played, best: -1 }), JSON.stringify({ ...played, throws: '<' })]) {
      expect(parseWeekly(wrong)).toBeNull()
    }
  })
})

describe('on this device', () => {
  const kept = new Map<string, string>()
  beforeAll(() => RAPIER.init())
  beforeEach(() => {
    kept.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(at('2027-01-06T12:00:00'))
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  /** Throws straight at the first bin, so some go in whatever the round. */
  const playOut = (game: Game) => {
    const speed = idealFlick('paper', 'near', 0)! / 1000
    const angle = aimAt('near') / THROW.yawScale
    for (let frame = 0; frame < 60 * 90 && game.view.screen === 'play'; frame++) {
      if (frame % 50 === 0) {
        const t = frame * 16
        const at = (ms: number) => ({ t: t + ms, x: 200 + Math.sin(angle) * speed * ms, y: 600 - Math.cos(angle) * speed * ms })
        game.press(at(0))
        for (let ms = 16; ms <= 96; ms += 16) game.move(at(ms))
        game.release(at(100))
      }
      game.frame(1 / 60)
    }
  }

  it('remembers a normal round, but not one of a friend', () => {
    const game = new Game(null)
    playOut(game)
    expect(game.view.screen).toBe('result')
    const { best, seed, throws } = loadWeekly()!
    expect(best).toBeGreaterThan(0)
    expect(best).toBe(game.view.result!.score)
    // The server plays the same round again, and has to get the same score.
    const again = playLog({ seed, throws: decodeThrows(throws)! })!
    expect(again.score).toBe(best)
    again.dispose()

    kept.clear()
    const friend = new Game({ seed: 5, score: 10, name: 'Budi', best: null })
    friend.restart()
    playOut(friend)
    expect(friend.view.screen).toBe('result')
    expect(loadWeekly()).toBeNull()
  })

  it('joins and leaves only the list of the week', () => {
    saveWeekly(played)
    const game = new Game(null)
    game.joinBoard('week', '  Ani ')
    expect(mustSend(game.entry('week')!)).toBe(true)
    game.enterWeek({ week: WEEK, token: 'w.a', now: Date.now(), version: 3 })
    game.markSent(WEEK, 500)
    expect(game.entry('week')).toMatchObject({ name: 'Ani', token: 'w.a', sent: 500 })
    expect(mustSend(game.entry('week')!)).toBe(false)
    expect(loadDaily()).toBeNull()
    game.leaveBoard('week')
    expect(loadWeekly()).toMatchObject({ name: null, sent: 0, best: 500 })
  })

  describe('a score that could not be sent', () => {
    const connect = () => {
      const server = createServer()
      vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
        const { status, body } = await server.ask(path, { ...init, headers: { ...(init.headers as object), origin: HOST } })
        return Response.json(body, { status })
      })
      return server
    }

    it('follows later, once', async () => {
      const server = connect()
      saveWeekly({ ...played, token: await server.week.player(), name: 'Ani' })
      vi.setSystemTime(Date.now() + 120_000)
      await sendUnsent('week')
      expect(loadWeekly()?.sent).toBe(500)
      expect((await server.week.board()).top).toMatchObject([{ name: 'Ani', score: 500 }])
    })

    it('also when this device was not on the list yet', async () => {
      const server = connect()
      saveWeekly({ ...played, name: 'Ani' })
      await sendUnsent('week')
      expect(loadWeekly()).toMatchObject({ sent: 500 })
      expect(loadWeekly()?.token).not.toBe('')
      expect((await server.week.board()).players).toBe(1)
    })

    it('never moves to the next week', async () => {
      const server = connect()
      saveWeekly({ ...played, name: 'Ani' })
      vi.setSystemTime(at('2027-01-11T00:05:00'))
      await sendUnsent('week')
      expect(loadWeekly()).toMatchObject({ day: WEEK, token: '', sent: 0 })
      expect((await server.week.board()).players).toBe(0)
    })

    it('stays when there is no connection or no name', async () => {
      vi.stubGlobal('fetch', async () => Promise.reject(new Error('offline')))
      saveWeekly({ ...played, name: 'Ani' })
      await sendUnsent('week')
      expect(loadWeekly()).toMatchObject({ name: 'Ani', sent: 0, best: 500 })
      const ask = vi.fn()
      vi.stubGlobal('fetch', ask)
      saveWeekly(played)
      await sendUnsent('week')
      expect(ask).not.toHaveBeenCalled()
    })
  })
})
