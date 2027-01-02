import RAPIER from '@dimforge/rapier3d-compat'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminView } from '../admin/messages'
import { checkScores } from '../daily/check-scores'
import { CHALLENGE_VERSION } from '../src/game/challenge-link'
import { isDay, isList, isWeek, listBefore, listOf, untilNextList } from '../src/game/lists'
import { encodeThrows } from '../src/game/log-code'
import { playLog } from '../src/game/round-log'
import { play } from '../tools/same-score/rounds'
import { MAX_RECEIVED, MAX_RECEIVED_WEEK, REMOVED_PER_DAY, cleanUp } from '../worker/daily/store'
import { HOST, at, createServer } from './fake-server'

let server: ReturnType<typeof createServer>
beforeEach(() => {
  // A Tuesday.
  vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-05T12:00:00') })
  server = createServer()
})
afterEach(() => vi.useRealTimers())

describe('names of lists', () => {
  it('a week runs from Monday to Sunday in Jakarta', () => {
    expect(listOf('week', at('2027-01-04T00:00:00'))).toBe('w2027-01-04')
    expect(listOf('week', at('2027-01-10T23:59:59'))).toBe('w2027-01-04')
    expect(listOf('week', at('2027-01-11T00:00:00'))).toBe('w2027-01-11')
    expect(listOf('week', at('2027-01-01T12:00:00'))).toBe('w2026-12-28')
    expect(listBefore('w2027-01-04')).toBe('w2026-12-28')
    expect(listBefore('2027-01-01')).toBe('2026-12-31')
  })

  it('tells how long a list still runs', () => {
    expect(untilNextList('week', at('2027-01-10T23:59:59'))).toBe(1000)
    expect(untilNextList('week', at('2027-01-04T00:00:00'))).toBe(7 * 86_400_000)
    expect(untilNextList('day', at('2027-01-04T23:59:59'))).toBe(1000)
  })

  it('knows its own names only', () => {
    expect([isDay('2027-01-05'), isWeek('w2027-01-04'), isList('2027-01-05'), isList('w2027-01-04')]).toEqual([true, true, true, true])
    for (const wrong of ['', 'w', 'w2027-01-05', 'x2027-01-04', '2027-1-4', 'w2027-99-99', null, 5]) expect(isList(wrong), String(wrong)).toBe(false)
  })
})

describe('the list of the week', () => {
  it('takes the best normal round of each player, also one that ended before they joined', async () => {
    const token = await server.week.player()
    expect((await server.week.send(token, { score: 500 })).body).toMatchObject({ day: 'w2027-01-04', players: 1, top: [{ name: 'Ani', score: 500 }] })
    await server.week.send(token, { score: 900, seed: 8 })
    await server.week.send(token, { score: 700, seed: 9 })
    expect(await server.week.board()).toMatchObject({ players: 1, top: [{ score: 900 }], steps: [[9, 1]] })
    // The round that belongs to the score, not the last one.
    expect(server.sqlite.prepare('SELECT seed FROM scores').get()).toEqual({ seed: 8 })
    expect((await server.week.send(token, {}, { method: 'DELETE' })).body).toMatchObject({ players: 0 })
  })

  it('is separate from the list of the day', async () => {
    const [daily, weekly] = [await server.player(), await server.week.player()]
    await server.send(daily, { name: 'Harian', score: 400 })
    await server.week.send(weekly, { name: 'Mingguan', score: 800 })
    expect((await server.board()).top.map(({ name }) => name)).toEqual(['Harian'])
    expect((await server.week.board()).top.map(({ name }) => name)).toEqual(['Mingguan'])
    expect((await server.send(weekly)).body).toEqual({ error: 'ticket' })
    expect((await server.week.send(daily)).body).toEqual({ error: 'ticket' })
    expect((await server.ask('/api/weekly/board?week=2027-01-05')).status).toBe(410)
    expect((await server.ask('/api/daily/board?day=w2027-01-04')).status).toBe(410)
  })

  it('ends on Sunday, and takes late scores for ten minutes', async () => {
    vi.setSystemTime(at('2027-01-10T23:58:00'))
    const token = await server.week.player()
    vi.setSystemTime(at('2027-01-11T00:09:00'))
    expect((await server.week.send(token)).body).toMatchObject({ day: 'w2027-01-04', players: 1 })
    expect(await server.week.board()).toMatchObject({ day: 'w2027-01-11', players: 0 })
    vi.setSystemTime(at('2027-01-11T00:11:00'))
    expect((await server.week.send(token)).body).toEqual({ error: 'closed' })
    expect((await server.ask('/api/weekly/board?week=w2027-01-04')).status).toBe(410)
  })

  it('refuses what the game would not send', async () => {
    const token = await server.week.player()
    for (const seed of [undefined, null, -1, 1.5, 2 ** 32, '7']) expect((await server.week.send(token, { seed })).status, String(seed)).toBe(400)
    expect((await server.week.send(token, { version: CHALLENGE_VERSION - 1 })).body).toEqual({ error: 'outdated' })
    expect((await server.week.send(token, { name: 'kontol' })).body).toEqual({ error: 'name' })
    expect((await server.week.send(token, {}, { origin: 'https://elsewhere.test' })).body).toEqual({ error: 'origin' })
    expect((await server.ask('/api/weekly/check')).status).toBe(404)
    expect((await server.ask('/api/weekly/score')).status).toBe(405)
    expect((await server.ask('/api/weekly/board/more')).status).toBe(404)
  })

  it('leaves room for the daily challenge on a busy day', async () => {
    const [daily, weekly] = [await server.player(), await server.week.player()]
    await server.send(daily)
    server.sqlite.exec(`UPDATE days SET received = ${MAX_RECEIVED_WEEK}`)
    expect((await server.week.send(weekly)).body).toEqual({ error: 'full' })
    expect((await server.send(daily, { score: 600 })).status).toBe(200)
    expect(server.sqlite.prepare('SELECT day, received FROM days').all()).toEqual([{ day: '2027-01-05', received: MAX_RECEIVED_WEEK + 1 }])
    expect(MAX_RECEIVED_WEEK).toBeLessThan(MAX_RECEIVED)
  })
})

it('plays the round of every score again, and shows the champion of last week', async () => {
  await RAPIER.init()
  const honest = (seed: number) => {
    const log = play(seed)
    const round = playLog(log)!
    const { score } = round
    round.dispose()
    return { seed, score, throws: encodeThrows(log.throws) }
  }
  const [a, b] = [honest(11), honest(12)]
  await server.week.send(await server.week.player(), { name: 'Jujur', ...a })
  // Honest throws of another round.
  await server.week.send(await server.week.player(), { name: 'Tukar', ...a, seed: b.seed, score: a.score + 1 })
  const ask = async (init: RequestInit = {}) => (await server.ask('/api/daily/check', { ...init, headers: { authorization: 'Bearer a key' } })).body
  expect(await checkScores(ask)).toEqual({ right: 1, wrong: 1 })
  const { top, leader } = await server.week.board()
  expect(top).toMatchObject([{ name: 'Jujur', checked: 1 }])
  expect(leader).toMatchObject({ name: 'Jujur', best: expect.any(String) })
  vi.setSystemTime(at('2027-01-11T00:09:00'))
  expect((await server.week.board()).previous).toBeNull()
  vi.setSystemTime(at('2027-01-11T00:11:00'))
  expect((await server.week.board()).previous).toEqual(leader)
  // It does not become the champion of a day.
  expect((await server.board()).previous).toBeNull()
}, 60_000)

it('lets the owner hide players and words there too', async () => {
  server.env.ADMIN_WITHOUT_SIGN_IN = 'yes'
  const act = async (action: object) =>
    (await server.ask('/admin/api?day=w2027-01-04', { method: 'POST', headers: { origin: HOST }, body: JSON.stringify(action) })).body as AdminView
  const token = await server.week.player()
  await server.week.send(token, { name: 'Ani' })
  await server.week.send(await server.week.player(), { name: 'Si Kampret', score: 900 })
  expect(await act({ do: 'hide', id: token.split('.')[1] })).toMatchObject({ day: 'w2027-01-04', received: 2, limit: MAX_RECEIVED_WEEK, shown: [{ name: 'Si Kampret' }], removed: [{ name: 'Ani' }] })
  expect(await act({ do: 'words', words: ['kampret'] })).toMatchObject({ shown: [] })
  expect((await server.week.board()).players).toBe(0)
})

it('removes weeks that are over, a part each day, but not the last one', async () => {
  const insert = server.sqlite.prepare("INSERT INTO scores (day, id, name, score, at, throws, version, seed) VALUES (?, ?, 'x', 500, 0, '0', 3, 1)")
  server.sqlite.exec('BEGIN')
  for (let i = 0; i < REMOVED_PER_DAY + 5; i++) insert.run('w2026-12-21', `p${i}`)
  insert.run('w2026-12-28', 'last')
  insert.run('w2027-01-04', 'now')
  insert.run('2027-01-04', 'day')
  server.sqlite.exec('COMMIT')
  const left = () => Object.fromEntries(server.sqlite.prepare('SELECT day, count(*) AS n FROM scores GROUP BY day').all().map(({ day, n }) => [day, n]))
  await cleanUp(server.database, '2027-01-05', 'w2027-01-04')
  expect(left()).toEqual({ 'w2026-12-21': 5, 'w2026-12-28': 1, 'w2027-01-04': 1, '2027-01-04': 1 })
  await cleanUp(server.database, '2027-01-06', 'w2027-01-04')
  expect(left()).toEqual({ 'w2026-12-28': 1, 'w2027-01-04': 1, '2027-01-04': 1 })
})
