import { dayOf } from '../../worker/stats'

/**
 * There are two kinds of public lists. That of a day is named like 2027-01-31: everybody plays the
 * same round. That of a week is named after its Monday, like w2027-01-25: the best normal round counts.
 * The server and its database keep both the same way, and call the name of either `day`.
 */
export type ListKind = 'day' | 'week'

const DAY_MS = 86_400_000
const WEEK = 'w'

export const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value))
export const isWeek = (value: unknown): value is string => typeof value === 'string' && value.startsWith(WEEK) && isDay(value.slice(1)) && mondayOf(value.slice(1)) === value.slice(1)
export const isList = (value: unknown): value is string => isDay(value) || isWeek(value)

export const daysBefore = (day: string, days: number) => new Date(Date.parse(day) - days * DAY_MS).toISOString().slice(0, 10)
/** Sunday is the last day of a week. */
const mondayOf = (day: string) => daysBefore(day, (new Date(day).getUTCDay() + 6) % 7)

/** The list that is running. Both kinds change at midnight in Jakarta. */
export const listOf = (kind: ListKind, now: number) => (kind === 'week' ? WEEK + mondayOf(dayOf(now)) : dayOf(now))
/** The one that ended when this one began. */
export const listBefore = (list: string) => (isWeek(list) ? WEEK + daysBefore(list.slice(1), 7) : daysBefore(list, 1))

/** A round that began before midnight still counts for the list of that time, if it arrives this soon after (ms). */
const GRACE = 10 * 60_000

/** That list still takes scores. */
export function isOpen(list: string, now: number): boolean {
  const kind = isWeek(list) ? 'week' : 'day'
  return list === listOf(kind, now) || list === listOf(kind, now - GRACE)
}

/** Milliseconds until the next list of this kind begins. */
export const untilNextList = (kind: ListKind, now: number) =>
  Date.parse(listOf(kind, now).replace(WEEK, '')) + (kind === 'week' ? 7 : 1) * DAY_MS - (now + 7 * 3_600_000)
