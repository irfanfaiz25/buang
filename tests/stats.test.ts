import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, vi } from 'vitest'
import { Tally } from '../src/boot/stats'
import { answerStats } from '../worker/stats-api'
import { ADD_SQL, COUNTERS, MAX_REPORTS, addValues, dayOf, readCounts, type Counts } from '../worker/stats'

it('reads only reports the game can send', () => {
  expect(readCounts('{"visits":1,"rounds":3}')).toEqual({ visits: 1, rounds: 3 })
  const wrong = ['', 'x', 'null', '[]', '{}', '1', '{"visits":2}', '{"rounds":0}', '{"rounds":-1}', '{"rounds":1.5}', '{"rounds":"1"}', '{"other":1}', '{"toString":1}', '{"__proto__":1}', `{"visits":1${' '.repeat(400)}}`]
  for (const body of wrong) expect(readCounts(body), body).toBeNull()
})

it('starts a day at midnight in Jakarta', () => {
  expect(dayOf(Date.UTC(2027, 0, 1, 16, 59))).toBe('2027-01-01')
  expect(dayOf(Date.UTC(2027, 0, 1, 17, 0))).toBe('2027-01-02')
})

it('adds reports to one row a day, up to the limit', () => {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../stats/schema.sql', import.meta.url), 'utf8'))
  const add = (day: string, counts: Counts) => db.prepare(ADD_SQL).run(...(addValues(day, counts) as (string | number)[]))
  const all = Object.fromEntries(Object.entries(COUNTERS)) as Counts
  add('2027-01-01', all)
  add('2027-01-01', { visits: 1, rounds: 2 })
  add('2027-01-02', { visits: 1 })
  const rows = db.prepare('SELECT * FROM daily ORDER BY day').all()
  expect(rows).toHaveLength(2)
  expect(rows[0]).toMatchObject({ ...all, reports: 2, visits: 2, rounds: COUNTERS.rounds + 2 })
  db.exec(`UPDATE daily SET reports = ${MAX_REPORTS}`)
  add('2027-01-01', { visits: 1 })
  expect(db.prepare("SELECT visits FROM daily WHERE day = '2027-01-01'").get()).toMatchObject({ visits: 2 })
})

it('sends what is new, once, and keeps it when sending fails', () => {
  const tally = new Tally()
  const sent: Counts[] = []
  const send = (body: string) => sent.push(JSON.parse(body)) > 0
  tally.add('visits')
  tally.add('visits')
  tally.add('rounds')
  tally.flush(() => false)
  tally.add('rounds')
  tally.flush(send)
  tally.add('visits')
  tally.flush(send)
  tally.add('load_seconds', 5000)
  tally.flush(send)
  expect(sent).toEqual([{ visits: 1, rounds: 2 }, { load_seconds: COUNTERS.load_seconds }])
  for (const report of sent) expect(readCounts(JSON.stringify(report))).toEqual(report)
})

it('answers only the game', async () => {
  const run = vi.fn(async () => ({}))
  const statement = { bind: () => statement, run }
  let allowed = true
  const env = { DB: { prepare: () => statement }, LIMIT: { limit: async () => ({ success: allowed }) } }
  const ask = async (path: string, init: RequestInit = {}) => (await answerStats(new Request(`https://game.test${path}`, init), env)).status
  const post = (body: string, origin = 'https://game.test') => ask('/api/stats', { method: 'POST', body, headers: { origin } })
  expect(await ask('/api/stats')).toBe(405)
  expect(await post('{"visits":1}', 'https://elsewhere.test')).toBe(403)
  expect(await post('nonsense')).toBe(400)
  expect(run).not.toHaveBeenCalled()
  expect(await post('{"visits":1}')).toBe(204)
  expect(run).toHaveBeenCalledOnce()
  allowed = false
  expect(await post('{"visits":1}')).toBe(429)
  allowed = true
  run.mockRejectedValueOnce(new Error('database away'))
  vi.spyOn(console, 'error').mockImplementationOnce(() => {})
  expect(await post('{"visits":1}')).toBe(503)
})
