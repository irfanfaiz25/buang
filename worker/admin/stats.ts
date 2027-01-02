import { STATS_DAYS, type StatsDay, type StatsView } from '../../admin/messages'
import { daysBefore } from '../../src/game/lists'
import type { Database } from '../cloudflare'
import { MAX_REPORTS, NAMES, dayOf } from '../stats'

const SELECT = `SELECT day, reports, ${NAMES.join(', ')} FROM daily WHERE day > ?1 AND day <= ?2 ORDER BY day`

export async function readStats(db: Database, now: number): Promise<StatsView> {
  const today = dayOf(now)
  const [{ results }] = await db.batch([db.prepare(SELECT).bind(daysBefore(today, STATS_DAYS), today)])
  return { now, today, days: results as StatsDay[], limit: MAX_REPORTS }
}
