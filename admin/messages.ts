import type { Counter } from '../worker/stats'

/** What the admin panel and the server tell each other. */
export interface AdminView {
  now: number
  /** The list that is shown: a day or a week, see src/game/lists.ts. */
  day: string
  /** Those that can be shown: today, yesterday, this week, last week. */
  days: string[]
  listOpen: boolean
  words: string[]
  /** When the score checker last finished (ms). */
  checkedAt: number | null
  /** Scores among the best that were not played again yet. */
  waiting: number
  /** Scores of this day, or for a week those of today, of both kinds together. The list takes none above the limit. */
  received: number
  limit: number
  players: number
  /** The best of that list. */
  shown: AdminScore[]
  /** Taken off the list, by the owner or by the checker. */
  removed: AdminScore[]
}

/** One day of anonymous totals, see worker/stats.ts. */
export type StatsDay = { day: string; reports: number } & Record<Counter, number>

export interface StatsView {
  now: number
  today: string
  /** Oldest first. Days without a visit are missing. */
  days: StatsDay[]
  /** Reports counted per day. After that many the numbers stand still. */
  limit: number
}

/** Days that the statistics go back, with today. */
export const STATS_DAYS = 30

export interface AdminScore {
  id: string
  name: string
  score: number
  /** Seconds. */
  at: number
  /** 0: not played again yet, 1: right, 2: wrong. */
  checked: 0 | 1 | 2
  hidden: 0 | 1
}

export type AdminAction =
  | { do: 'hide' | 'show'; id: string }
  /** The whole list of blocked words. Names on the list that contain one are hidden at once. */
  | { do: 'words'; words: string[] }
  | { do: 'list'; open: boolean }

/** signin: not signed in, or not through Cloudflare Access */
export type AdminError = 'signin' | 'origin' | 'missing' | 'method' | 'invalid' | 'word' | 'busy' | 'unavailable'

export const MAX_WORDS = 200
