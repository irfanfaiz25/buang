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
/** So many of the best are played again. Nobody sees the others by name. */
const CHECKED_BEST = 50

/** What the list shows. The index and the triggers in daily/schema.sql use the same words. */
export const SHOWN = 'hidden = 0 AND checked < 2'

export interface NewScore {
  day: string
  id: string
  name: string
  score: number
  /** Seconds. */
  at: number
  throws: string
  version: number
}

const BETTER = '(excluded.score > score OR checked = 2)'
/** One statement, so two reports at the same moment cannot mix. Only a better score replaces the old one, or any after a made-up one. */
const ADD = `
  INSERT INTO scores (day, id, name, score, at, throws, version)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE coalesce((SELECT received FROM days WHERE day = ?1), 0) < ${MAX_RECEIVED}
  ON CONFLICT (day, id) DO UPDATE SET
    name = excluded.name,
    at = CASE WHEN ${BETTER} THEN excluded.at ELSE at END,
    throws = CASE WHEN ${BETTER} THEN excluded.throws ELSE throws END,
    version = CASE WHEN ${BETTER} THEN excluded.version ELSE version END,
    checked = CASE WHEN ${BETTER} THEN 0 ELSE checked END,
    score = CASE WHEN ${BETTER} THEN excluded.score ELSE score END`

const COUNT = `
  INSERT INTO days (day, received) VALUES (?1, 1)
  ON CONFLICT (day) DO UPDATE SET received = received + 1 WHERE received < ${MAX_RECEIVED}
  RETURNING received`

const BEST = `SELECT id, name, score, checked FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT ${TOP}`
const STEPS = 'SELECT step, players FROM steps WHERE day = ?1 AND players > 0 ORDER BY step DESC'

/** Adds or improves a score and returns the new list. Null when the day is full. */
export async function addScore(db: Database, { day, id, name, score, at, throws, version }: NewScore): Promise<{ board: Board; firstOfDay: boolean } | null> {
  const [, count, best, steps] = await db.batch([
    db.prepare(ADD).bind(day, id, name, score, at, throws, version),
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

/** A score to play again. */
export interface WaitingScore {
  day: string
  id: string
  score: number
  throws: string
}

const WAITING = `
  SELECT day, id, score, throws FROM (
    SELECT * FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT ${CHECKED_BEST}
  ) WHERE checked = 0 AND version = ?2`

/** The best scores of these days that were not played again yet, for the rules of this version. */
export async function readWaiting(db: Database, days: string[], version: number): Promise<WaitingScore[]> {
  const found = await db.batch(days.map((day) => db.prepare(WAITING).bind(day, version)))
  return found.flatMap(({ results }) => results as WaitingScore[])
}

export interface Verdict {
  day: string
  id: string
  /** The score that was checked. The player may have a better one by now. */
  score: number
  right: boolean
}

export const verdictStatement = (db: Database, { day, id, score, right }: Verdict) =>
  db.prepare('UPDATE scores SET checked = ?4 WHERE day = ?1 AND id = ?2 AND score = ?3 AND checked = 0').bind(day, id, score, right ? 1 : 2)

export const daysBefore = (day: string, days: number) => new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10)

/** Removes what is no longer needed. The steps go first: then removing a score has nothing left to update there. */
export async function cleanUp(db: Database, today: string) {
  const old = daysBefore(today, KEEP_DAYS)
  await db.batch([
    db.prepare('DELETE FROM steps WHERE day <= ?1').bind(old),
    db.prepare('DELETE FROM days WHERE day <= ?1').bind(old),
    db.prepare(`
      DELETE FROM scores WHERE (day, id) IN (
        SELECT day, id FROM (
          SELECT day, id, ${SHOWN} AS shown, row_number() OVER (PARTITION BY day ORDER BY ${SHOWN} DESC, score DESC, at) AS place
          FROM scores WHERE day <= ?1
        ) WHERE NOT shown OR place > ${KEEP_BEST} OR day <= ?2
      )`).bind(old, daysBefore(today, KEEP_BEST_DAYS)),
  ])
}
