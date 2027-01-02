import { daysBefore } from '../src/game/lists'
import { NAMES, type Counts } from '../worker/stats'
import type { StatsDay } from './messages'

/** What the statistics show of a day, each from one or more counters. */
export const METRICS = {
  opened: (day: StatsDay) => day.visits,
  played: (day: StatsDay) => day.played,
  daily: (day: StatsDay) => day.daily_players,
  joined: (day: StatsDay) => day.board_joined + day.weekly_joined,
  shared: (day: StatsDay) => day.shares + day.daily_shares + day.videos,
}
export type Metric = keyof typeof METRICS

export const emptyDay = (day: string, counts: Counts = {}): StatsDay =>
  ({ day, reports: 0, ...Object.fromEntries(NAMES.map((name) => [name, 0])), ...counts }) as StatsDay

/** The last days up to today, also those without a visit, but none from before anything was counted. */
export function lastDays(found: StatsDay[], today: string, count: number): StatsDay[] {
  const known = new Map(found.map((day) => [day.day, day]))
  const first = found[0]?.day ?? today
  return Array.from({ length: count }, (_, i) => daysBefore(today, count - 1 - i))
    .filter((day) => day >= first)
    .map((day) => known.get(day) ?? emptyDay(day))
}

export const sum = (days: StatsDay[], of: (day: StatsDay) => number) => days.reduce((total, day) => total + of(day), 0)

/** In whole percents, at most 100. Null when there is nothing to compare with. */
export const percent = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : null)

/** The next round number, whose half is round too. */
export function niceMax(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  return Math.max(4, [1, 2, 4, 6, 8, 10].map((n) => n * unit).find((n) => n >= value)!)
}

/** From so many visits on, this share of failed ones is no coincidence. */
const ENOUGH_VISITS = 20
const MANY_FAILED = 10

/** The share of failed visits, when it needs a look. */
export function failing({ visits, failed }: StatsDay): number | null {
  const share = percent(failed, visits)
  return visits >= ENOUGH_VISITS && share !== null && share >= MANY_FAILED ? share : null
}
