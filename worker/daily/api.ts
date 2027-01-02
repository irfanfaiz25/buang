import { CHALLENGE_VERSION } from '../../src/game/challenge-link'
import { ROUND } from '../../src/game/config'
import { isSeed } from '../../src/game/daily'
import type { DailyError, DailyHandout, ScoreReport, WeekHandout } from '../../src/game/daily-messages'
import { isWeek, listOf, type ListKind } from '../../src/game/lists'
import { MAX_LOG_LENGTH, decodeThrows, highestScore } from '../../src/game/log-code'
import { cleanName, nameProblem } from '../../src/game/names'
import { fromGame, mayAsk, type Context, type Database, type Limit } from '../cloudflare'
import { dayOf } from '../stats'
import { forgetBoard, keepBoard, keptBoard } from './cache'
import { answerChecker } from './check'
import { isOpen } from './open'
import { handOut, newToken, readTicket, type Ticket } from './secret'
import { readSettings } from './settings'
import { addScore, cleanUp, readBoard, removeScore, type NewScore } from './store'

export interface DailyEnv {
  DAILY_DB: Database
  DAILY_LIMIT: Limit
  /** Decides the daily rounds and signs the tickets. Whoever knows it can work out tomorrow's round. */
  DAILY_SECRET?: string
  /** Lets the score checker in, see daily/check.mjs. */
  CHECK_KEY?: string
}

const MAX_BODY = MAX_LOG_LENGTH + 500

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const STATUS: Record<DailyError, number> = {
  invalid: 400, ticket: 401, origin: 403, missing: 404, method: 405, outdated: 409, closed: 410, name: 422, busy: 429, full: 507, off: 503, unavailable: 503,
}
const refuse = (error: DailyError) => json({ error }, STATUS[error])

/** See daily/README.md for what each address does. */
export async function answerLists(request: Request, env: DailyEnv, context: Context): Promise<Response> {
  try {
    const [, , period, ...rest] = new URL(request.url).pathname.split('/')
    const action = rest.join('/')
    const kind: ListKind = period === 'weekly' ? 'week' : 'day'
    const { method } = request
    if (!env.DAILY_SECRET) return refuse('unavailable')
    if (!(await mayAsk(request, env.DAILY_LIMIT))) return refuse('busy')
    const now = Date.now()

    switch (action) {
      case '':
        return method === 'GET' ? json(await welcome(env.DAILY_SECRET, kind, now)) : refuse('method')
      case 'board':
        return method === 'GET' ? await showBoard(request, env, context, kind, now) : refuse('method')
      case 'score':
        return await changeScore(request, env, env.DAILY_SECRET, context, kind, now)
      case 'check':
        // One address for both kinds, so the checker needs to ask only once.
        if (kind === 'day') return (await answerChecker(request, env.DAILY_DB, env.DAILY_SECRET, env.CHECK_KEY, now)) ?? refuse('ticket')
    }
    return refuse('missing')
  } catch (error) {
    console.error(error)
    return refuse('unavailable')
  }
}

/** What a device needs to take part. */
async function welcome(secret: string, kind: ListKind, now: number): Promise<DailyHandout | WeekHandout> {
  const list = listOf(kind, now)
  const common = { now, version: CHALLENGE_VERSION }
  return kind === 'week' ? { week: list, token: await newToken(secret, list, now), ...common } : { round: await handOut(secret, list, now), ...common }
}

async function changeScore(request: Request, env: DailyEnv, secret: string, context: Context, kind: ListKind, now: number): Promise<Response> {
  const { method } = request
  if (method !== 'PUT' && method !== 'DELETE') return refuse('method')
  if (!fromGame(request)) return refuse('origin')
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
  const ticket = await readTicket(secret, token)
  if (!ticket || isWeek(ticket.day) !== (kind === 'week')) return refuse('ticket')
  if (!isOpen(ticket.day, now)) return refuse('closed')
  if (method === 'PUT') return takeScore(request, env, context, ticket, now)
  const board = await removeScore(env.DAILY_DB, ticket.day, ticket.id, now)
  context.waitUntil(forgetBoard(request, ticket.day))
  return json(board)
}

async function takeScore(request: Request, env: DailyEnv, context: Context, ticket: Ticket, now: number): Promise<Response> {
  const text = await request.text()
  const report = text.length <= MAX_BODY ? readReport(text) : null
  if (!report) return refuse('invalid')
  if (report.version !== CHALLENGE_VERSION) return refuse('outdated')
  const ofWeek = isWeek(ticket.day)
  if (ofWeek && !isSeed(report.seed)) return refuse('invalid')
  // Playing takes at least as long as the round. A normal round can be older than the ticket for its list.
  if (!ofWeek && now / 1000 - ticket.issued < ROUND.seconds) return refuse('invalid')
  const throws = decodeThrows(report.throws)
  if (!throws || report.score > highestScore(throws.length)) return refuse('invalid')
  const { words, listOpen } = await readSettings(env.DAILY_DB)
  if (!listOpen) return refuse('off')
  if (nameProblem(report.name, words)) return refuse('name')

  const { day, id } = ticket
  const today = ofWeek ? dayOf(now) : day
  const score: NewScore = {
    day, id, name: cleanName(report.name), score: report.score, at: Math.floor(now / 1000), throws: report.throws, version: report.version,
    seed: ofWeek ? report.seed! : null,
  }
  const added = await addScore(env.DAILY_DB, score, today, now)
  if (!added) return refuse('full')
  context.waitUntil(keepBoard(request, added.board))
  if (added.firstOfDay) context.waitUntil(cleanUp(env.DAILY_DB, today, listOf('week', now)).catch(console.error))
  return json(added.board)
}

function readReport(text: string): ScoreReport | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  const { version, name, score, throws, seed } = (value ?? {}) as Partial<ScoreReport>
  const valid = typeof version === 'number' && typeof name === 'string' && typeof throws === 'string' && Number.isSafeInteger(score) && score! > 0
  return valid ? { version, name, score: score!, throws, seed } : null
}

async function showBoard(request: Request, env: DailyEnv, context: Context, kind: ListKind, now: number): Promise<Response> {
  const day = new URL(request.url).searchParams.get(kind) ?? listOf(kind, now)
  if (isWeek(day) !== (kind === 'week') || !isOpen(day, now)) return refuse('closed')
  const kept = await keptBoard(request, day)
  if (kept) return json(kept)
  const [board, { listOpen }] = await Promise.all([readBoard(env.DAILY_DB, day, now), readSettings(env.DAILY_DB)])
  if (!listOpen) return refuse('off')
  context.waitUntil(keepBoard(request, board))
  return json(board)
}
