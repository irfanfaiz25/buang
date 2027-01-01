import type { Board } from '../game/board'
import { CHALLENGE_VERSION } from '../game/challenge-link'
import { mustSend, readRound, type DailyRecord } from '../game/daily'
import type { DailyError, DailyHandout, ScoreReport } from '../game/daily-messages'
import { loadDaily, saveDaily } from '../game/storage'

/** Also for a phone that says it is online but is not (ms). */
const PATIENCE = 10_000

/** Why the server said no. 'offline' when there was no usable answer at all. */
export class DailyProblem extends Error {
  constructor(readonly reason: DailyError | 'offline') {
    super(reason)
  }
}

async function ask(path: string, init: RequestInit = {}): Promise<unknown> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), PATIENCE)
  let answer: Response
  let body: unknown
  try {
    answer = await fetch(path, { ...init, signal: stop.signal })
    body = await answer.json()
  } catch {
    throw new DailyProblem('offline')
  } finally {
    clearTimeout(timer)
  }
  if (answer.ok) return body
  throw new DailyProblem((body as { error?: DailyError } | null)?.error ?? 'offline')
}

export async function getRound(): Promise<DailyHandout | 'outdated'> {
  const { round, now, version } = (await ask('/api/daily')) as DailyHandout
  if (version !== CHALLENGE_VERSION) return 'outdated'
  const valid = readRound(round)
  if (!valid || !Number.isFinite(now)) throw new DailyProblem('offline')
  return { round: valid, now, version }
}

export const getBoard = async (day: string) => (await ask(`/api/daily/board?day=${day}`)) as Board

const signed = (token: string) => ({ authorization: `Bearer ${token}` })

/** Puts the best try of the day on the list, and returns that list. */
export async function sendScore({ token, name, best, throws }: DailyRecord): Promise<Board> {
  const report: ScoreReport = { version: CHALLENGE_VERSION, name: name ?? '', score: best ?? 0, throws }
  return (await ask('/api/daily/score', { method: 'PUT', headers: signed(token), body: JSON.stringify(report) })) as Board
}

export const removeScore = async (token: string) => (await ask('/api/daily/score', { method: 'DELETE', headers: signed(token) })) as Board

/** The public part of a token: how the list names this player. */
export const idOf = (token: string) => token.split('.')[1] ?? ''

/** A score that could not be sent before the page was closed. The daily screen does this itself. */
export async function sendUnsent() {
  const record = loadDaily()
  if (!record || !mustSend(record)) return
  try {
    await sendScore(record)
  } catch {
    return
  }
  // The player may have gone on in the meantime.
  const now = loadDaily()
  if (now?.token === record.token && now.name === record.name) saveDaily({ ...now, sent: record.best ?? 0 })
}
