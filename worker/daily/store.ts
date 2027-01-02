import { TOP, type Board, type BoardEntry, type Champion } from '../../src/game/board'
import { daysBefore, isWeek, listBefore } from '../../src/game/lists'
import type { Database } from '../cloudflare'
import { isOpen } from './open'

/**
 * After this many scores in a day no list takes more, and the rest of the free allowance stays
 * available for the other projects of the account. See daily/README.md for the sum.
 */
export const MAX_RECEIVED = 6000
/** The list of the week stops earlier, so that a busy one leaves room for the daily challenge. */
export const MAX_RECEIVED_WEEK = 4000
/** Days until a daily score is removed, and how many of the best stay longer. */
const KEEP_DAYS = 7
const KEEP_BEST_DAYS = 30
const KEEP_BEST = 10
/** Old scores of weeks removed in one day. Removing a whole week at once would use up the allowance. */
export const REMOVED_PER_DAY = 3000
/** So many of the best are played again. Nobody sees the others by name. */
const CHECKED_BEST = 50

/** What the list shows. The index and the triggers in daily/schema.sql use the same words. */
export const SHOWN = 'hidden = 0 AND checked < 2'

export interface NewScore {
  /** The name of the list, see src/game/lists.ts. */
  day: string
  id: string
  name: string
  score: number
  /** Seconds. */
  at: number
  throws: string
  version: number
  /** Only of a normal round. That of a daily round follows from the day. */
  seed: number | null
}

const BETTER = '(excluded.score > score OR checked = 2)'
/** One statement, so two reports at the same moment cannot mix. Only a better score replaces the old one, or any after a made-up one. */
const ADD = `
  INSERT INTO scores (day, id, name, score, at, throws, version, seed)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE coalesce((SELECT received FROM days WHERE day = ?9), 0) < ?10
  ON CONFLICT (day, id) DO UPDATE SET
    name = excluded.name,
    at = CASE WHEN ${BETTER} THEN excluded.at ELSE at END,
    throws = CASE WHEN ${BETTER} THEN excluded.throws ELSE throws END,
    version = CASE WHEN ${BETTER} THEN excluded.version ELSE version END,
    seed = CASE WHEN ${BETTER} THEN excluded.seed ELSE seed END,
    checked = CASE WHEN ${BETTER} THEN 0 ELSE checked END,
    best = CASE WHEN ${BETTER} THEN NULL ELSE best END,
    score = CASE WHEN ${BETTER} THEN excluded.score ELSE score END`

const COUNT = `
  INSERT INTO days (day, received) VALUES (?1, 1)
  ON CONFLICT (day) DO UPDATE SET received = received + 1 WHERE received < ?2
  RETURNING received`

const BEST = `SELECT id, name, score, checked FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT ${TOP}`
const STEPS = 'SELECT step, players FROM steps WHERE day = ?1 AND players > 0 ORDER BY step DESC'
const FIRST = `SELECT name, score, best, checked FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT 1`

const boardStatements = (db: Database, day: string) => [
  db.prepare(BEST).bind(day),
  db.prepare(STEPS).bind(day),
  db.prepare(FIRST).bind(day),
  db.prepare(FIRST).bind(listBefore(day)),
]

/** Adds or improves a score and returns the new list. It counts towards what is received on `today`. Null when that is full. */
export async function addScore(db: Database, { day, id, name, score, at, throws, version, seed }: NewScore, today: string, now: number): Promise<{ board: Board; firstOfDay: boolean } | null> {
  const most = isWeek(day) ? MAX_RECEIVED_WEEK : MAX_RECEIVED
  const [, count, ...board] = await db.batch([
    db.prepare(ADD).bind(day, id, name, score, at, throws, version, seed, today, most),
    db.prepare(COUNT).bind(today, most),
    ...boardStatements(db, day),
  ])
  const [counted] = count.results as { received: number }[]
  return counted ? { board: toBoard(day, board, now), firstOfDay: counted.received === 1 } : null
}

export const readBoard = async (db: Database, day: string, now: number): Promise<Board> =>
  toBoard(day, await db.batch(boardStatements(db, day)), now)

export async function removeScore(db: Database, day: string, id: string, now: number): Promise<Board> {
  const [, ...board] = await db.batch([
    db.prepare('DELETE FROM scores WHERE day = ?1 AND id = ?2').bind(day, id),
    ...boardStatements(db, day),
  ])
  return toBoard(day, board, now)
}

function toBoard(day: string, answers: { results: unknown[] }[], now: number): Board {
  const [top, stepRows, first, firstBefore] = answers.map(({ results }) => results)
  const steps = (stepRows as { step: number; players: number }[]).map(({ step, players }): [number, number] => [step, players])
  return {
    day,
    players: steps.reduce((sum, [, players]) => sum + players, 0),
    top: top as BoardEntry[],
    steps,
    leader: toChampion(first),
    previous: isOpen(listBefore(day), now) ? null : toChampion(firstBefore),
  }
}

/** Only a checked score makes a champion. */
function toChampion(rows: unknown[]): Champion | null {
  const [first] = rows as (Champion & { checked: number })[]
  return first?.checked === 1 ? { name: first.name, score: first.score, best: first.best } : null
}

/** A score to play again. */
export interface WaitingScore {
  day: string
  id: string
  score: number
  throws: string
  seed: number | null
}

const WAITING = `
  SELECT day, id, score, throws, seed FROM (
    SELECT * FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT ${CHECKED_BEST}
  ) WHERE checked = 0 AND version = ?2`

/** The best scores of these lists that were not played again yet, for the rules of this version. */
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
  /** The best throw as a challenge code, if it can be shown alone. */
  best: string | null
}

export const verdictStatement = (db: Database, { day, id, score, right, best }: Verdict) =>
  db.prepare('UPDATE scores SET checked = ?4, best = ?5 WHERE day = ?1 AND id = ?2 AND score = ?3 AND checked = 0').bind(day, id, score, right ? 1 : 2, right ? best : null)

/** Removes what is no longer needed. The steps go first: then removing a score has nothing left to update there. */
export async function cleanUp(db: Database, today: string, week: string) {
  const old = daysBefore(today, KEEP_DAYS)
  // Only its champion is still shown. Every name of a week comes after every name of a day, so the days below never match one.
  const lastWeek = listBefore(week)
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
    db.prepare("DELETE FROM steps WHERE day >= 'w' AND day < ?1").bind(lastWeek),
    db.prepare(`DELETE FROM scores WHERE (day, id) IN (SELECT day, id FROM scores WHERE day >= 'w' AND day < ?1 LIMIT ${REMOVED_PER_DAY})`).bind(lastWeek),
  ])
}
