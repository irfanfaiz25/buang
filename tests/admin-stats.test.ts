import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StatsView } from '../admin/messages'
import { METRICS, emptyDay, failing, lastDays, niceMax, percent } from '../admin/numbers'
import { HOST, at, createServer } from './fake-server'

describe('the statistics for the panel', () => {
  let server: ReturnType<typeof createServer>
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-31T12:00:00') })
    server = createServer()
    server.env.ADMIN_WITHOUT_SIGN_IN = 'yes'
  })
  afterEach(() => void vi.useRealTimers())

  const visit = (counts: object) => server.stats.prepare('INSERT INTO daily (day, reports, visits, played) VALUES (?, 1, ?, ?)').run(...(Object.values(counts) as [string, number, number]))

  it('gives the last thirty days, oldest first', async () => {
    for (const day of ['2027-01-31', '2027-01-01', '2027-01-02', '2027-02-01']) visit({ day, visits: 5, played: 3 })
    const { status, body } = await server.ask('/admin/api/stats')
    expect(status).toBe(200)
    const view = body as StatsView
    expect(view).toMatchObject({ today: '2027-01-31', limit: 40_000 })
    expect(view.days.map(({ day }) => day)).toEqual(['2027-01-02', '2027-01-31'])
    expect(view.days[0]).toEqual({ ...emptyDay('2027-01-02', { visits: 5, played: 3 }), reports: 1 })
  })

  it('needs the same sign-in as the rest, and changes nothing', async () => {
    const answer = await server.ask('/admin/api/stats', { method: 'POST', headers: { origin: HOST } })
    expect(answer).toEqual({ status: 405, body: { error: 'method' } })
    expect(await server.ask('/admin/api/other')).toEqual({ status: 404, body: { error: 'missing' } })
    server.env.ADMIN_WITHOUT_SIGN_IN = undefined
    expect(await server.ask('/admin/api/stats')).toEqual({ status: 401, body: { error: 'signin' } })
  })
})

describe('what the numbers say', () => {
  it('fills days without a visit, but not those before the first', () => {
    const days = [emptyDay('2027-01-28', { visits: 4 }), emptyDay('2027-01-30', { visits: 2 })]
    expect(lastDays(days, '2027-01-31', 30).map(({ day, visits }) => [day, visits])).toEqual([['2027-01-28', 4], ['2027-01-29', 0], ['2027-01-30', 2], ['2027-01-31', 0]])
    expect(lastDays(days, '2027-01-31', 2).map(({ day }) => day)).toEqual(['2027-01-30', '2027-01-31'])
    expect(lastDays([], '2027-01-31', 30)).toEqual([emptyDay('2027-01-31')])
  })

  it('adds up both lists, and everything that is shared', () => {
    const day = emptyDay('2027-01-31', { board_joined: 2, weekly_joined: 3, shares: 1, daily_shares: 4, videos: 5 })
    expect([METRICS.joined(day), METRICS.shared(day)]).toEqual([5, 10])
  })

  it('never divides by nothing or shows more than all', () => {
    expect([percent(0, 0), percent(1, 3), percent(5, 4)]).toEqual([null, 33, 100])
  })

  it('has a scale with round steps', () => {
    for (const [value, max] of [[0, 4], [3, 4], [4, 4], [11, 20], [20, 20], [21, 40], [580, 600], [999, 1000], [1001, 2000]]) expect(niceMax(value), String(value)).toBe(max)
  })

  it('warns about failed visits only when there are enough', () => {
    const day = (visits: number, failed: number) => emptyDay('2027-01-31', { visits, failed })
    expect([failing(day(5, 5)), failing(day(100, 9)), failing(day(100, 14))]).toEqual([null, null, 14])
  })
})
