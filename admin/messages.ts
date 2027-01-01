/** What the admin panel and the server tell each other. */
export interface AdminView {
  now: number
  day: string
  /** The days that can be shown, newest first. */
  days: string[]
  listOpen: boolean
  words: string[]
  /** When the score checker last finished (ms). */
  checkedAt: number | null
  /** Scores among the best that were not played again yet. */
  waiting: number
  received: number
  limit: number
  players: number
  /** The best of that day. */
  shown: AdminScore[]
  /** Taken off the list, by the owner or by the checker. */
  removed: AdminScore[]
}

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
export type AdminError = 'signin' | 'origin' | 'method' | 'invalid' | 'word' | 'busy' | 'unavailable'

export const MAX_WORDS = 200
