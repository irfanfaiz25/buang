import { dayOf } from '../../worker/stats'
import { createRandom } from './random'
import type { ThrowRecord } from './round'

/** Tries per day. The best one counts. */
export const TRIES = 3

/** The day of number 1. Set this to the day the daily challenge goes public. */
const FIRST_DAY = '2027-01-01'
const DAY_MS = 86_400_000

/** The round everybody gets on one day. */
export interface DailyRound {
  /** Like 2027-01-31, in Jakarta time. */
  day: string
  number: number
  seed: number
}

/** What this device remembers of the last day it played. */
export interface DailyRecord {
  day: string
  /** Tries started. Leaving halfway does not give one back. */
  used: number
  /** The best finished try: its score, and how each throw went. */
  best: number | null
  marks: string
  /** Days in a row, this one included once a try was started. */
  streak: number
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)

export function dailyRound(now: number): DailyRound {
  const day = dayOf(now)
  const number = Math.max(1, daysBetween(FIRST_DAY, day) + 1)
  return { day, number, seed: trialSeed(number) }
}

/** For trying it out only: anyone can work out tomorrow's round. The server will hand out secret seeds. */
const trialSeed = (number: number) => Math.floor(createRandom(number ^ 0x5c7d9eb3)() * 2 ** 32)

/** Milliseconds until the next round, at midnight in Jakarta. */
export const untilNextRound = (now: number) => Date.parse(dayOf(now)) + DAY_MS - (now + 7 * 3_600_000)

/** Continues the day, or starts a new one. The days in a row survive only from the day before. */
export function recordFor(day: string, saved: DailyRecord | null): DailyRecord {
  if (saved?.day === day) return saved
  const streak = saved && daysBetween(saved.day, day) === 1 ? saved.streak : 0
  return { day, used: 0, best: null, marks: '', streak }
}

export const triesLeft = ({ used }: DailyRecord) => Math.max(0, TRIES - used)

/** The first throw uses up a try. */
export const startTry = (record: DailyRecord): DailyRecord => ({
  ...record,
  used: record.used + 1,
  streak: record.used === 0 ? record.streak + 1 : record.streak,
})

export const finishTry = (record: DailyRecord, score: number, marks: string): DailyRecord =>
  record.best === null || score > record.best ? { ...record, best: score, marks } : record

/** One letter per throw: o went in, x missed, s was seen by the ibu kos. Says nothing about the round itself. */
export const marksOf = (throws: readonly Pick<ThrowRecord, 'score' | 'seen'>[]) =>
  throws.map(({ score, seen }) => (score ? 'o' : seen ? 's' : 'x')).join('')

/** Reads what was stored. Null for anything damaged. */
export function parseRecord(text: string | null): DailyRecord | null {
  try {
    const { day, used, best, marks, streak } = JSON.parse(text ?? 'null') ?? {}
    const count = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0
    const valid =
      typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(Date.parse(day)) &&
      count(used) && count(streak) && (best === null || count(best)) &&
      typeof marks === 'string' && /^[oxs]{0,200}$/.test(marks)
    return valid ? { day, used, best, marks, streak } : null
  } catch {
    return null
  }
}
