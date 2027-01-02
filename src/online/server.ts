import type { Board } from '../game/board'
import { CHALLENGE_VERSION } from '../game/challenge-link'
import { mustSend, readRound, type ListEntry } from '../game/daily'
import type { DailyError, DailyHandout, ScoreReport, WeekHandout } from '../game/daily-messages'
import { isOpen, isWeek, listOf, type ListKind } from '../game/lists'
import { loadDaily, loadWeekly, saveDaily, saveWeekly } from '../game/storage'
import { enterWeek } from '../game/weekly'

/** Also for a phone that says it is online but is not (ms). */
const PATIENCE = 10_000

/** Why the server said no. 'offline' when there was no usable answer at all. */
export class ServerProblem extends Error {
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
    throw new ServerProblem('offline')
  } finally {
    clearTimeout(timer)
  }
  if (answer.ok) return body
  throw new ServerProblem((body as { error?: DailyError } | null)?.error ?? 'offline')
}

export async function getRound(): Promise<DailyHandout | 'outdated'> {
  const { round, now, version } = (await ask('/api/daily')) as DailyHandout
  if (version !== CHALLENGE_VERSION) return 'outdated'
  const valid = readRound(round)
  if (!valid || !Number.isFinite(now)) throw new ServerProblem('offline')
  return { round: valid, now, version }
}

/** Lets this device on the list of the week. */
export async function getWeek(): Promise<WeekHandout> {
  const handout = (await ask('/api/weekly')) as WeekHandout
  if (handout.version !== CHALLENGE_VERSION) throw new ServerProblem('outdated')
  if (!isWeek(handout.week) || typeof handout.token !== 'string' || !Number.isFinite(handout.now)) throw new ServerProblem('offline')
  return handout
}

const pathOf = (list: string) => (isWeek(list) ? '/api/weekly' : '/api/daily')

export const getBoard = async (list: string) => (await ask(`${pathOf(list)}/board?${isWeek(list) ? 'week' : 'day'}=${list}`)) as Board

const signed = (token: string) => ({ authorization: `Bearer ${token}` })

/** Puts the best round on its list, and returns that list. */
export async function sendScore({ day, token, name, best, throws, seed }: ListEntry): Promise<Board> {
  const report: ScoreReport = { version: CHALLENGE_VERSION, name: name ?? '', score: best ?? 0, throws, ...(isWeek(day) && { seed }) }
  return (await ask(`${pathOf(day)}/score`, { method: 'PUT', headers: signed(token), body: JSON.stringify(report) })) as Board
}

export const removeScore = async ({ day, token }: Pick<ListEntry, 'day' | 'token'>) =>
  (await ask(`${pathOf(day)}/score`, { method: 'DELETE', headers: signed(token) })) as Board

/** The public part of a token: how the list names this player. */
export const idOf = (token: string) => token.split('.')[1] ?? ''

/** Scores that could not be sent before the page was closed. The screens with a list do this themselves. */
export async function sendUnsent(kind: ListKind) {
  try {
    await (kind === 'week' ? sendWeek() : sendDay())
  } catch {
    // Another time.
  }
}

const isDue = (record: ListEntry | null) => record !== null && mustSend(record) && isOpen(record.day, Date.now())

async function sendDay() {
  const record = loadDaily()
  if (!record || !isDue(record)) return
  await sendScore(record)
  // The player may have gone on in the meantime.
  const now = loadDaily()
  if (now?.token === record.token && now.name === record.name) saveDaily({ ...now, sent: record.best ?? 0 })
}

async function sendWeek() {
  let record = loadWeekly()
  if (!record || !isDue(record)) return
  if (!record.token) {
    // Too late for a list that is over: the server only hands out the running one.
    if (record.day !== listOf('week', Date.now())) return
    const handout = await getWeek()
    record = enterWeek(loadWeekly() ?? record, handout)
    saveWeekly(record)
  }
  await sendScore(record)
  const now = loadWeekly()
  if (now?.token === record.token && now.name === record.name) saveWeekly({ ...now, sent: record.best ?? 0 })
}
