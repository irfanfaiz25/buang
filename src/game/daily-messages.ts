import type { DailyRound } from './daily'

/** What the game and the server tell each other about the daily challenge and the public lists. */
export interface DailyHandout {
  round: DailyRound
  /** The server's clock (ms). Phones can be wrong about the day. */
  now: number
  /** Of the rules, see CHALLENGE_VERSION. A page that was open for long can be older. */
  version: number
}

/** Lets a device put its best normal round on the list of this week. */
export interface WeekHandout {
  week: string
  token: string
  now: number
  version: number
}

export interface ScoreReport {
  version: number
  name: string
  score: number
  /** See log-code.ts. */
  throws: string
  /** Of a normal round, for the list of the week. The server knows the round of a day itself. */
  seed?: number
}

/**
 * invalid: not something the game sends
 * ticket: the token is not ours
 * origin: sent by another website
 * outdated: the page runs older rules
 * closed: that day or week is over
 * name: not allowed on the list
 * busy: too many requests from one address
 * full: no more scores today
 * off: the owner closed the list for now
 * unavailable: the server or its database does not work
 */
export type DailyError =
  | 'invalid' | 'ticket' | 'origin' | 'missing' | 'method' | 'outdated' | 'closed' | 'name' | 'busy' | 'full' | 'off' | 'unavailable'
