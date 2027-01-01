import { dayOf } from '../stats'

/** A round that began before midnight still counts for that day, if it arrives this soon after (ms). */
const GRACE = 10 * 60_000

/** The list of that day still takes scores. */
export const isOpen = (day: string, now: number) => day === dayOf(now) || day === dayOf(now - GRACE)

export const daysBefore = (day: string, days: number) => new Date(Date.parse(day) - days * 86_400_000).toISOString().slice(0, 10)
