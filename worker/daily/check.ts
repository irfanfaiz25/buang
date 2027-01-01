import { CHALLENGE_VERSION, decodeChallenge } from '../../src/game/challenge-link'
import { isDay } from '../../src/game/daily'
import type { Database } from '../cloudflare'
import { dayOf } from '../stats'
import { daysBefore } from './days'
import { isSame, seedOf } from './secret'
import { saveSetting } from './settings'
import { readWaiting, verdictStatement, type Verdict, type WaitingScore } from './store'

/** Scores per answer. Stays far below what one request may ask of the database. */
export const PER_ANSWER = 25

export interface Work {
  /** Of the rules. A checker with other rules must not judge. */
  version: number
  scores: (WaitingScore & { seed: number })[]
}

/**
 * For the score checker, which runs at GitHub: playing a round again takes longer than a request
 * may here. It only ever sees throws and scores of days that began. Null without the right key.
 */
export async function answerChecker(request: Request, db: Database, secret: string, key: string | undefined, now: number): Promise<Response | null> {
  const given = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
  if (!key || !isSame(given, key)) return null
  if (request.method === 'GET') return answer(await findWork(db, secret, now))
  if (request.method !== 'POST') return answer({ error: 'method' }, 405)

  const verdicts = readVerdicts(await request.text())
  if (!verdicts) return answer({ error: 'invalid' }, 400)
  // Also without verdicts: the admin panel shows when the checker last ran.
  await db.batch([...verdicts.map((verdict) => verdictStatement(db, verdict)), saveSetting(db, 'checkedAt', now)])
  return answer({ saved: verdicts.length })
}

const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** Yesterday first: its list is final and takes no more scores. */
export const checkedDays = (now: number) => [daysBefore(dayOf(now), 1), dayOf(now)]

async function findWork(db: Database, secret: string, now: number): Promise<Work> {
  const days = checkedDays(now)
  const seeds = new Map(await Promise.all(days.map(async (day) => [day, await seedOf(secret, day)] as const)))
  const waiting = await readWaiting(db, days, CHALLENGE_VERSION)
  return { version: CHALLENGE_VERSION, scores: waiting.slice(0, PER_ANSWER).map((score) => ({ ...score, seed: seeds.get(score.day)! })) }
}

function readVerdicts(text: string): Verdict[] | null {
  try {
    const { verdicts } = JSON.parse(text) as { verdicts: Verdict[] }
    const valid = verdicts.length <= PER_ANSWER && verdicts.every(
      ({ day, id, score, right, best }) =>
        isDay(day) && typeof id === 'string' && Number.isSafeInteger(score) && typeof right === 'boolean' &&
        (best === null || (typeof best === 'string' && decodeChallenge(best)?.best)),
    )
    return valid ? verdicts : null
  } catch {
    return null
  }
}
