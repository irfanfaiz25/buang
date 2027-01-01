import RAPIER from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { checkScores } from '../daily/check-scores'
import { CHALLENGE_VERSION } from '../src/game/challenge-link'
import { encodeThrows } from '../src/game/log-code'
import { playLog } from '../src/game/round-log'
import { play } from '../tools/same-score/rounds'
import type { Work } from '../worker/daily/check'
import { at, createServer } from './fake-server'

let server: ReturnType<typeof createServer>
beforeAll(() => RAPIER.init())
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: at('2027-01-05T12:00:00') })
  server = createServer()
})
afterEach(() => vi.useRealTimers())

const asChecker = (init: RequestInit = {}, key = 'a key') => server.ask('/api/daily/check', { ...init, headers: { authorization: `Bearer ${key}` } })
const ask = async (init?: RequestInit) => {
  const { status, body } = await asChecker(init)
  if (status !== 200) throw new Error(String(status))
  return body
}

/** A round that was really played today, and its score. */
async function honest() {
  const log = play((await server.getRound()).round.seed)
  const round = playLog(log)!
  const { score } = round
  round.dispose()
  return { score, throws: encodeThrows(log.throws) }
}

it('marks honest scores and takes made-up ones off the list, without deleting them', async () => {
  const real = await honest()
  await server.send(await server.player(), { name: 'Jujur', ...real })
  await server.send(await server.player(), { name: 'Lebih satu', ...real, score: real.score + 1 })
  await server.send(await server.player(), { name: 'Karangan', ...real, score: real.score + 500 })
  expect((await server.board()).top.map(({ name }) => name)).toEqual(['Karangan', 'Lebih satu', 'Jujur'])

  expect(await checkScores(ask)).toEqual({ right: 1, wrong: 2 })
  expect(await server.board()).toMatchObject({ players: 1, top: [{ name: 'Jujur', checked: 1 }], steps: [[Math.floor(real.score / 100), 1]] })
  expect(server.sqlite.prepare('SELECT count(*) AS n FROM scores').get()).toEqual({ n: 3 })
  expect(await checkScores(ask)).toEqual({ right: 0, wrong: 0 })
}, 60_000)

it('goes on below made-up scores, and includes yesterday', async () => {
  const real = await honest()
  await server.send(await server.player(), { name: 'Jujur', ...real })
  // Straight into the database, with throws that take no time to refuse.
  const insert = server.sqlite.prepare("INSERT INTO scores (day, id, name, score, at, throws, version) VALUES ('2027-01-05', ?, 'Karangan', 9000, 0, '0', ?)")
  for (let i = 0; i < 60; i++) insert.run(`made-up-${i}`, CHALLENGE_VERSION)
  vi.setSystemTime(at('2027-01-06T08:00:00'))
  expect(await checkScores(ask)).toEqual({ right: 1, wrong: 60 })
}, 60_000)

it('judges nobody when the rules differ', async () => {
  await server.send(await server.player())
  await expect(checkScores(async () => ({ ...((await ask()) as Work), version: CHALLENGE_VERSION + 1 }))).rejects.toThrow('Nothing was judged')
  server.sqlite.exec(`UPDATE scores SET version = ${CHALLENGE_VERSION - 1}`)
  expect(((await ask()) as Work).scores).toEqual([])
  expect((await server.board()).players).toBe(1)
}, 60_000)

it('checks a better score again, and lets an honest one replace a made-up one', async () => {
  const token = await server.player()
  const verdict = async (score: number, right: boolean) => {
    const { day, id } = ((await ask()) as Work).scores[0]
    await ask({ method: 'POST', body: JSON.stringify({ verdicts: [{ day, id, score, right }] }) })
  }
  await server.send(token, { score: 500 })
  await verdict(500, true)
  expect((await server.send(token, { score: 400, name: 'Baru' })).body).toMatchObject({ top: [{ name: 'Baru', score: 500, checked: 1 }] })
  expect((await server.send(token, { score: 900 })).body).toMatchObject({ top: [{ score: 900, checked: 0 }] })
  // A verdict about the score before.
  await verdict(500, false)
  expect((await server.board()).top).toMatchObject([{ score: 900, checked: 0 }])
  await verdict(900, false)
  expect(await server.board()).toMatchObject({ players: 0, top: [] })
  expect((await server.send(token, { score: 300 })).body).toMatchObject({ players: 1, top: [{ score: 300, checked: 0 }], steps: [[3, 1]] })
})

it('opens only with its key', async () => {
  expect((await asChecker({}, 'a kex')).body).toEqual({ error: 'ticket' })
  for (const body of ['', '{}', '{"verdicts":[{}]}', JSON.stringify({ verdicts: Array(26).fill({ day: '2027-01-05', id: 'a', score: 1, right: true }) })]) {
    expect((await asChecker({ method: 'POST', body })).status, body).toBe(400)
  }
  expect((await asChecker({ method: 'PUT' })).status).toBe(405)
  server.env.CHECK_KEY = ''
  expect((await asChecker({}, '')).status).toBe(401)
})
