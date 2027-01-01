import { dayOf } from '../../worker/stats'
import type { ThrowRecord } from './round'

/** Tries per day. The best one counts. */
export const TRIES = 3

/** The day of number 1, when the daily challenge went public. Changing it renumbers every day. */
const FIRST_DAY = '2027-01-02'
const DAY_MS = 86_400_000

/** The round everybody gets on one day. The server hands it out, so nobody can practise tomorrow's. */
export interface DailyRound {
  /** Like 2027-01-31, in Jakarta time. */
  day: string
  number: number
  seed: number
  /** Proof for the server of when this device got the round. */
  token: string
}

/** What this device remembers of the last day it opened. */
export interface DailyRecord extends DailyRound {
  /** Tries started. Leaving halfway does not give one back. */
  used: number
  /** The best finished try: its score, how each throw went, and the throws themselves (see log-code.ts). */
  best: number | null
  marks: string
  throws: string
  /** Days in a row, this one included once a try was started. */
  streak: number
  /** The name on the public list. Null until the player chooses to be on it. */
  name: string | null
  /** The score the server has under that name, 0 for none. */
  sent: number
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
export const numberOf = (day: string) => Math.max(1, daysBetween(FIRST_DAY, day) + 1)

/** Milliseconds until the next round, at midnight in Jakarta. */
export const untilNextRound = (now: number) => Date.parse(dayOf(now)) + DAY_MS - (now + 7 * 3_600_000)

/** Continues the day, or starts a new one. The days in a row survive only from the day before. */
export function recordFor(round: DailyRound, saved: DailyRecord | null): DailyRecord {
  if (saved?.day === round.day) return saved
  const played = saved !== null && saved.used > 0 && daysBetween(saved.day, round.day) === 1
  const { day, number, seed, token } = round
  return { day, number, seed, token, used: 0, best: null, marks: '', throws: '', streak: played ? saved.streak : 0, name: null, sent: 0 }
}

export const triesLeft = ({ used }: Pick<DailyRecord, 'used'>) => Math.max(0, TRIES - used)

/** The first throw uses up a try. */
export const startTry = (record: DailyRecord): DailyRecord => ({
  ...record,
  used: record.used + 1,
  streak: record.used === 0 ? record.streak + 1 : record.streak,
})

export const finishTry = (record: DailyRecord, score: number, marks: string, throws: string): DailyRecord =>
  record.best === null || score > record.best ? { ...record, best: score, marks, throws } : record

/** The player is on the list, or wants to be, and the server does not have the best score yet. */
export const mustSend = ({ name, best, sent }: Pick<DailyRecord, 'name' | 'best' | 'sent'>) => name !== null && (best ?? 0) > sent

/** One letter per throw: o went in, x missed, s was seen by the ibu kos. Says nothing about the round itself. */
export const marksOf = (throws: readonly Pick<ThrowRecord, 'score' | 'seen'>[]) =>
  throws.map(({ score, seen }) => (score ? 'o' : seen ? 's' : 'x')).join('')

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0
const isText = (value: unknown, pattern: RegExp): value is string => typeof value === 'string' && pattern.test(value)
export const isDay = (value: unknown): value is string => isText(value, /^\d{4}-\d\d-\d\d$/) && !Number.isNaN(Date.parse(value))

/** Null for anything that is not a round, from the server or from storage. */
export function readRound(value: unknown): DailyRound | null {
  const { day, number, seed, token } = (value ?? {}) as Partial<DailyRound>
  const valid = isDay(day) && isCount(number) && isCount(seed) && seed < 2 ** 32 && isText(token, /^[\w.-]{1,200}$/)
  return valid ? { day, number, seed, token } : null
}

/** Reads what was stored. Null for anything damaged. */
export function parseRecord(text: string | null): DailyRecord | null {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<DailyRecord> | null
    const round = readRound(value)
    if (!round || !value) return null
    const { used, best, marks, throws, streak, name, sent } = value
    const valid =
      isCount(used) && isCount(streak) && isCount(sent) && (best === null || isCount(best)) &&
      isText(marks, /^[oxs]{0,200}$/) && isText(throws, /^[0-9a-z]{0,4000}$/) && (name === null || isText(name, /^.{1,64}$/u))
    return valid ? { ...round, used, best, marks, throws, streak, name, sent } : null
  } catch {
    return null
  }
}
