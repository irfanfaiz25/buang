import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHALLENGE_VERSION } from '../src/game/challenge-link'
import { readTicket } from '../worker/daily/secret'
import { MAX_RECEIVED, cleanUp } from '../worker/daily/store'
import { at, createServer } from './fake-server'

let server: ReturnType<typeof createServer>
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-05T12:00:00') })
  server = createServer()
})
afterEach(() => vi.useRealTimers())

describe('handing out the round', () => {
  it('gives everybody the same round, with a ticket of their own', async () => {
    const [a, b] = [await server.getRound(), await server.getRound()]
    expect(a).toMatchObject({ now: Date.now(), version: CHALLENGE_VERSION, round: { day: '2027-01-05', number: 4 } })
    expect(b.round.seed).toBe(a.round.seed)
    expect(b.round.token).not.toBe(a.round.token)
  })

  it('changes at midnight in Jakarta and depends on the secret', async () => {
    const { seed } = (await server.getRound()).round
    server.env.DAILY_SECRET = 'another'
    expect((await server.getRound()).round.seed).not.toBe(seed)
    server.env.DAILY_SECRET = 'a secret'
    vi.setSystemTime(at('2027-01-06T00:00:00'))
    const next = (await server.getRound()).round
    expect(next).toMatchObject({ day: '2027-01-06', number: 5 })
    expect(next.seed).not.toBe(seed)
  })

  it('works without its database, not without its secret', async () => {
    server.env.DAILY_DB = { prepare: () => { throw new Error('away') }, batch: () => Promise.reject(new Error('away')) }
    expect((await server.ask('/api/daily')).status).toBe(200)
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    expect(await server.ask('/api/daily/board')).toEqual({ status: 503, body: { error: 'unavailable' } })
    server.env.DAILY_SECRET = undefined
    expect((await server.ask('/api/daily')).status).toBe(503)
  })

  it('reads only its own tickets', async () => {
    const { token } = (await server.getRound()).round
    expect(await readTicket('a secret', token)).toMatchObject({ day: '2027-01-05', issued: Date.now() / 1000 })
    expect(await readTicket('another', token)).toBeNull()
    for (const wrong of ['', '...', token.replace('01-05', '01-06'), `${token}0`, `${token}.x`, token.slice(0, -1), 'x'.repeat(500)]) {
      expect(await readTicket('a secret', wrong), wrong).toBeNull()
    }
  })
})

describe('the list', () => {
  it('shows the best first, and a tie in the order of arrival', async () => {
    const names = [['Ani', 500], ['Budi', 900], ['Citra', 500]] as const
    const tokens: string[] = []
    for (const [name, score] of names) {
      tokens.push(await server.player())
      expect((await server.send(tokens.at(-1)!, { name, score })).status).toBe(200)
    }
    const board = await server.board()
    expect(board).toMatchObject({ day: '2027-01-05', players: 3, steps: [[9, 1], [5, 2]] })
    expect(board.top.map(({ name, score }) => [name, score])).toEqual([['Budi', 900], ['Ani', 500], ['Citra', 500]])
    expect(tokens[1]).toContain(board.top[0].id)
    expect(Object.keys(board.top[0])).toEqual(['id', 'name', 'score', 'checked'])
  })

  it('has each player once, with the best score and the last name', async () => {
    const token = await server.player()
    await server.send(token, { score: 500 })
    await server.send(token, { score: 800 })
    const { body } = await server.send(token, { score: 300, name: 'Ani Baru' })
    expect(body).toMatchObject({ players: 1, top: [{ name: 'Ani Baru', score: 800 }], steps: [[8, 1]] })
    // The same step again.
    expect((await server.send(token, { score: 850 })).body).toMatchObject({ players: 1, steps: [[8, 1]] })
  })

  it('shows twenty and counts all', async () => {
    for (let i = 1; i <= 25; i++) await server.send(await server.player(), { name: `Pemain ${i}`, score: i * 10 })
    const board = await server.board()
    expect(board.top).toHaveLength(20)
    expect(board.players).toBe(25)
  })

  it('removes a score when its player asks', async () => {
    const [a, b] = [await server.player(), await server.player()]
    await server.send(a, { name: 'Ani' })
    await server.send(b, { name: 'Budi' })
    expect((await server.send(a, {}, { method: 'DELETE' })).body).toMatchObject({ players: 1, top: [{ name: 'Budi' }] })
    expect((await server.send(a, {}, { method: 'DELETE' })).status).toBe(200)
  })

  it('belongs to one day, and takes late scores for ten minutes', async () => {
    vi.setSystemTime(at('2027-01-05T23:58:00'))
    const token = await server.player()
    vi.setSystemTime(at('2027-01-06T00:09:00'))
    expect((await server.send(token)).body).toMatchObject({ day: '2027-01-05', players: 1 })
    expect(await server.board()).toMatchObject({ day: '2027-01-06', players: 0 })
    expect(await server.board('2027-01-05')).toMatchObject({ players: 1 })
    vi.setSystemTime(at('2027-01-06T00:11:00'))
    expect(await server.send(token, { score: 900 })).toEqual({ status: 410, body: { error: 'closed' } })
    expect((await server.ask('/api/daily/board?day=2027-01-05')).status).toBe(410)
    expect((await server.ask('/api/daily/board?day=2027-01-07')).status).toBe(410)
  })
})

describe('what it refuses', () => {
  it('reports the game would not send', async () => {
    const token = await server.player()
    const wrong = [{ score: 0 }, { score: -5 }, { score: 1.5 }, { score: '9' }, { score: 1e9 }, { throws: '' }, { throws: 'zz' }, { throws: 5 }, { name: 5 }, { name: 'x'.repeat(5000) }]
    for (const report of wrong) expect((await server.send(token, report)).status, JSON.stringify(report)).toBe(400)
    expect((await server.send(token, { version: CHALLENGE_VERSION - 1 })).body).toEqual({ error: 'outdated' })
    expect((await server.send(token, { name: 'kontol' })).body).toEqual({ error: 'name' })
    expect((await server.send('made.up.by.me')).body).toEqual({ error: 'ticket' })
    expect((await server.send(token, {}, { origin: 'https://elsewhere.test' })).body).toEqual({ error: 'origin' })
    expect((await server.ask('/api/daily/score')).status).toBe(405)
    expect((await server.ask('/api/daily/other')).status).toBe(404)
    expect((await server.board()).players).toBe(0)
  })

  it('a score sooner than a round takes', async () => {
    const { token } = (await server.getRound()).round
    vi.setSystemTime(Date.now() + 40_000)
    expect((await server.send(token)).status).toBe(400)
    vi.setSystemTime(Date.now() + 10_000)
    expect((await server.send(token)).status).toBe(200)
  })

  it('too many requests, and scores after the limit of the day', async () => {
    const token = await server.player()
    await server.send(token)
    server.sqlite.exec(`UPDATE days SET received = ${MAX_RECEIVED - 1}`)
    expect((await server.send(token, { score: 600 })).status).toBe(200)
    expect((await server.send(token, { score: 700 })).body).toEqual({ error: 'full' })
    expect(await server.board()).toMatchObject({ top: [{ score: 600 }] })
    expect((await server.send(token, {}, { method: 'DELETE' })).status).toBe(200)
    server.state.allowed = false
    expect((await server.ask('/api/daily')).body).toEqual({ error: 'busy' })
  })
})

it('cleans up with the first score of a day: all after a week, the best ten after a month', async () => {
  const insert = server.sqlite.prepare('INSERT INTO scores (day, id, name, score, at, throws, version, checked, hidden) VALUES (?, ?, ?, ?, 0, ?, 3, ?, ?)')
  for (const day of ['2026-12-05', '2026-12-20', '2026-12-29', '2026-12-30']) {
    for (let i = 0; i < 12; i++) insert.run(day, `p${i}`, 'x', i * 100, '0', 0, 0)
    // Off the list, so never among the best ten.
    insert.run(day, 'wrong', 'x', 9000, '0', 2, 0)
    insert.run(day, 'hidden', 'x', 8000, '0', 1, 1)
  }
  await server.send(await server.player())
  const count = (sql: string) => Object.fromEntries(server.sqlite.prepare(sql).all().map((row) => Object.values(row)))
  expect(count('SELECT day, count(*) FROM scores GROUP BY day')).toEqual({ '2026-12-20': 10, '2026-12-29': 10, '2026-12-30': 14, '2027-01-05': 1 })
  expect(count('SELECT day, max(score) FROM scores GROUP BY day')).toMatchObject({ '2026-12-29': 1100 })
  expect(count('SELECT day, min(score) FROM scores GROUP BY day')).toMatchObject({ '2026-12-29': 200 })
  expect(Object.keys(count('SELECT day, count(*) FROM steps GROUP BY day'))).toEqual(['2026-12-30', '2027-01-05'])
  await cleanUp(server.database, '2027-01-05', 'w2027-01-04')
  expect(count('SELECT day, count(*) FROM scores GROUP BY day')).toMatchObject({ '2026-12-20': 10 })
})
