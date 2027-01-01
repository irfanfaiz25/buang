import { TOP, type Board, type BoardEntry } from '../../src/game/board'
import type { Database } from '../cloudflare'

/**
 * After this many scores in a day the list takes no more, and the rest of the free allowance stays
 * available for the other projects of the account. See daily/README.md for the sum.
 */
export const MAX_RECEIVED = 6000
/** Days until a score is removed, and how many of the best stay longer. */
const KEEP_DAYS = 7
const KEEP_BEST_DAYS = 30
const KEEP_BEST = 10

export interface NewScore {
  day: string
  id: string
  name: string
  score: number
  /** Seconds. */
  at: number
  throws: string
}

/** One statement, so two reports at the same moment cannot mix. Only a better score replaces the old one. */
const ADD = `
  INSERT INTO scores (day, id, name, score, at, throws)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE coalesce((SELECT received FROM days WHERE day = ?1), 0) < ${MAX_RECEIVED}
  ON CONFLICT (day, id) DO UPDATE SET
    name = excluded.name,
    at = CASE WHEN excluded.score > score THEN excluded.at ELSE at END,
    throws = CASE WHEN excluded.score > score THEN excluded.throws ELSE throws END,
    score = max(score, excluded.score)`

const COUNT = `
  INSERT INTO days (day, received) VALUES (?1, 1)
  ON CONFLICT (day) DO UPDATE SET received = received + 1 WHERE received < ${MAX_RECEIVED}
  RETURNING received`

const BEST = `SELECT id, name, score FROM scores WHERE day = ?1 ORDER BY score DESC, at LIMIT ${TOP}`
const STEPS = 'SELECT step, players FROM steps WHERE day = ?1 AND players > 0 ORDER BY step DESC'

/** Adds or improves a score and returns the new list. Null when the day is full. */
export async function addScore(db: Database, { day, id, name, score, at, throws }: NewScore): Promise<{ board: Board; firstOfDay: boolean } | null> {
  const [, count, best, steps] = await db.batch([
    db.prepare(ADD).bind(day, id, name, score, at, throws),
    db.prepare(COUNT).bind(day),
    db.prepare(BEST).bind(day),
    db.prepare(STEPS).bind(day),
  ])
  const [counted] = count.results as { received: number }[]
  return counted ? { board: toBoard(day, best.results, steps.results), firstOfDay: counted.received === 1 } : null
}

export async function readBoard(db: Database, day: string): Promise<Board> {
  const [best, steps] = await db.batch([db.prepare(BEST).bind(day), db.prepare(STEPS).bind(day)])
  return toBoard(day, best.results, steps.results)
}

export async function removeScore(db: Database, day: string, id: string): Promise<Board> {
  const [, best, steps] = await db.batch([
    db.prepare('DELETE FROM scores WHERE day = ?1 AND id = ?2').bind(day, id),
    db.prepare(BEST).bind(day),
    db.prepare(STEPS).bind(day),
  ])
  return toBoard(day, best.results, steps.results)
}

function toBoard(day: string, best: unknown[], stepRows: unknown[]): Board {
  const steps = (stepRows as { step: number; players: number }[]).map(({ step, players }): [number, number] => [step, players])
  return { day, players: steps.reduce((sum, [, players]) => sum + players, 0), top: best as BoardEntry[], steps }
}

const daysBefore = (day: string, days: number) => new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10)

/** Removes what is no longer needed. The steps go first: then removing a score has nothing left to update there. */
export async function cleanUp(db: Database, today: string) {
  const old = daysBefore(today, KEEP_DAYS)
  await db.batch([
    db.prepare('DELETE FROM steps WHERE day <= ?1').bind(old),
    db.prepare('DELETE FROM days WHERE day <= ?1').bind(old),
    db.prepare(`
      DELETE FROM scores WHERE (day, id) IN (
        SELECT day, id FROM (
          SELECT day, id, row_number() OVER (PARTITION BY day ORDER BY score DESC, at) AS place FROM scores WHERE day <= ?1
        ) WHERE place > ${KEEP_BEST} OR day <= ?2
      )`).bind(old, daysBefore(today, KEEP_BEST_DAYS)),
  ])
}
