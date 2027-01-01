import type { Board } from '../../src/game/board'
import { CHALLENGE_VERSION } from '../../src/game/challenge-link'
import { ROUND } from '../../src/game/config'
import type { DailyError, DailyHandout, ScoreReport } from '../../src/game/daily-messages'
import { MAX_LOG_LENGTH, decodeThrows, highestScore } from '../../src/game/log-code'
import { cleanName, nameProblem } from '../../src/game/names'
import { fromGame, mayAsk, type Context, type Database, type Limit } from '../cloudflare'
import { dayOf } from '../stats'
import { handOut, readTicket, type Ticket } from './secret'
import { addScore, cleanUp, readBoard, removeScore } from './store'

export interface DailyEnv {
  DAILY_DB: Database
  DAILY_LIMIT: Limit
  /** Decides the rounds and signs the tickets. Whoever knows it can work out tomorrow's round. */
  DAILY_SECRET?: string
}

/** A round that began before midnight still counts for that day, if it arrives this soon after (ms). */
const GRACE = 10 * 60_000
/** Everybody may see a list this old (seconds). Saves most reads of the database. */
const BOARD_LASTS = 60
const MAX_BODY = MAX_LOG_LENGTH + 500

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const STATUS: Record<DailyError, number> = {
  invalid: 400, ticket: 401, origin: 403, missing: 404, method: 405, outdated: 409, closed: 410, name: 422, busy: 429, full: 507, unavailable: 503,
}
const refuse = (error: DailyError) => json({ error }, STATUS[error])

/** See daily/README.md for what each address does. */
export async function answerDaily(request: Request, env: DailyEnv, context: Context): Promise<Response> {
  try {
    const { pathname } = new URL(request.url)
    const { method } = request
    if (!env.DAILY_SECRET) return refuse('unavailable')
    if (!(await mayAsk(request, env.DAILY_LIMIT))) return refuse('busy')
    const now = Date.now()

    if (pathname === '/api/daily') {
      return method === 'GET' ? json(await today(env.DAILY_SECRET, now)) : refuse('method')
    }
    if (pathname === '/api/daily/board') {
      return method === 'GET' ? await showBoard(request, env, context, now) : refuse('method')
    }
    if (pathname === '/api/daily/score') {
      if (method !== 'PUT' && method !== 'DELETE') return refuse('method')
      if (!fromGame(request)) return refuse('origin')
      const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
      const ticket = await readTicket(env.DAILY_SECRET, token)
      if (!ticket) return refuse('ticket')
      if (!isOpen(ticket.day, now)) return refuse('closed')
      if (method === 'PUT') return await takeScore(request, env, context, ticket, now)
      const board = await removeScore(env.DAILY_DB, ticket.day, ticket.id)
      context.waitUntil(keep(request, board))
      return json(board)
    }
    return refuse('missing')
  } catch (error) {
    console.error(error)
    return refuse('unavailable')
  }
}

const isOpen = (day: string, now: number) => day === dayOf(now) || day === dayOf(now - GRACE)

async function today(secret: string, now: number): Promise<DailyHandout> {
  return { round: await handOut(secret, dayOf(now), now), now, version: CHALLENGE_VERSION }
}

async function takeScore(request: Request, env: DailyEnv, context: Context, ticket: Ticket, now: number): Promise<Response> {
  const text = await request.text()
  const report = text.length <= MAX_BODY ? readReport(text) : null
  if (!report) return refuse('invalid')
  if (report.version !== CHALLENGE_VERSION) return refuse('outdated')
  // Playing takes at least as long as the round.
  if (now / 1000 - ticket.issued < ROUND.seconds) return refuse('invalid')
  const throws = decodeThrows(report.throws)
  if (!throws || report.score > highestScore(throws.length)) return refuse('invalid')
  if (nameProblem(report.name)) return refuse('name')

  const { day, id } = ticket
  const added = await addScore(env.DAILY_DB, {
    day, id, name: cleanName(report.name), score: report.score, at: Math.floor(now / 1000), throws: report.throws,
  })
  if (!added) return refuse('full')
  context.waitUntil(keep(request, added.board))
  if (added.firstOfDay) context.waitUntil(cleanUp(env.DAILY_DB, day).catch(console.error))
  return json(added.board)
}

function readReport(text: string): ScoreReport | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  const { version, name, score, throws } = (value ?? {}) as Partial<ScoreReport>
  const valid = typeof version === 'number' && typeof name === 'string' && typeof throws === 'string' && Number.isSafeInteger(score) && score! > 0
  return valid ? { version, name, score: score!, throws } : null
}

async function showBoard(request: Request, env: DailyEnv, context: Context, now: number): Promise<Response> {
  const day = new URL(request.url).searchParams.get('day') ?? dayOf(now)
  if (!isOpen(day, now)) return refuse('closed')
  const kept = await cache()?.match(keyFor(request, day))
  if (kept) return json(await kept.json())
  const board = await readBoard(env.DAILY_DB, day)
  context.waitUntil(keep(request, board))
  return json(board)
}

/** Cloudflare's own copy, per data centre. Missing in tests. */
const cache = () => (globalThis.caches as unknown as { default?: Cache } | undefined)?.default
const keyFor = (request: Request, day: string) => `${new URL(request.url).origin}/api/daily/board?day=${day}`

/** Also after a new score, so that player finds it in the list at once. */
async function keep(request: Request, board: Board) {
  const copy = Response.json(board, { headers: { 'cache-control': `public, max-age=${BOARD_LASTS}` } })
  await cache()?.put(keyFor(request, board.day), copy).catch(console.error)
}
