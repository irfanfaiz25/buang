import { vi } from 'vitest'
import type { Board } from '../src/game/board'
import { CHALLENGE_VERSION } from '../src/game/challenge-link'
import type { DailyHandout, WeekHandout } from '../src/game/daily-messages'
import { encodeThrows } from '../src/game/log-code'
import type { AdminEnv } from '../worker/admin/api'
import type { DailyEnv } from '../worker/daily/api'
import worker from '../worker/index'
import type { StatsEnv } from '../worker/stats-api'
import { fakeD1 } from './fake-d1'

export const HOST = 'https://game.test'
export const at = (time: string) => Date.parse(`${time}+07:00`)
export const throws = encodeThrows([{ tick: 0, speed: 4, yaw: 0, spin: 0, squeeze: 1 }, { tick: 60, speed: 4, yaw: 0, spin: 0, squeeze: 1 }])

/** The whole server with its database in memory. Needs a fake clock. */
export function createServer() {
  const { database, sqlite } = fakeD1('daily/schema.sql')
  const stats = fakeD1('stats/schema.sql')
  const state = { allowed: true }
  const after: Promise<unknown>[] = []
  const limit = { limit: async () => ({ success: state.allowed }) }
  const env = { DB: stats.database, LIMIT: limit, DAILY_DB: database, DAILY_LIMIT: limit, DAILY_SECRET: 'a secret' as string | undefined, CHECK_KEY: 'a key' as string | undefined } as StatsEnv & DailyEnv & AdminEnv
  const ask = async (path: string, init: RequestInit = {}) => {
    const answer = await worker.fetch(new Request(HOST + path, init), env, { waitUntil: (work) => void after.push(work) })
    await Promise.all(after)
    return { status: answer.status, body: (await answer.json()) as unknown }
  }
  const getRound = async () => (await ask('/api/daily')).body as DailyHandout
  const send = (token: string, report: object = {}, { method = 'PUT', origin = HOST } = {}) =>
    ask('/api/daily/score', {
      method,
      headers: { origin, authorization: `Bearer ${token}` },
      body: method === 'PUT' ? JSON.stringify({ version: CHALLENGE_VERSION, name: 'Ani', score: 500, throws, ...report }) : undefined,
    })
  /** Somebody who has had the round long enough to have played it. */
  const player = async () => {
    const { token } = (await getRound()).round
    vi.setSystemTime(Date.now() + 60_000)
    return token
  }
  const board = async (day = '') => (await ask(`/api/daily/board${day && `?day=${day}`}`)).body as Board
  /** The same for the list of the week, where the player says which round it was. */
  const week = {
    player: async () => ((await ask('/api/weekly')).body as WeekHandout).token,
    send: (token: string, report: object = {}, { method = 'PUT', origin = HOST } = {}) =>
      ask('/api/weekly/score', {
        method,
        headers: { origin, authorization: `Bearer ${token}` },
        body: method === 'PUT' ? JSON.stringify({ version: CHALLENGE_VERSION, name: 'Ani', score: 500, throws, seed: 7, ...report }) : undefined,
      }),
    board: async (week = '') => (await ask(`/api/weekly/board${week && `?week=${week}`}`)).body as Board,
  }
  return { ask, getRound, send, player, board, week, env, state, sqlite, database, stats: stats.sqlite }
}
