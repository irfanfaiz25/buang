import { isWeek, listOf } from '../../src/game/lists'

/** A round that began before midnight still counts for the list of that time, if it arrives this soon after (ms). */
const GRACE = 10 * 60_000

/** That list still takes scores. */
export const isOpen = (list: string, now: number) => {
  const kind = isWeek(list) ? 'week' : 'day'
  return list === listOf(kind, now) || list === listOf(kind, now - GRACE)
}
