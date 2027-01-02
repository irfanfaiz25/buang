import { CHALLENGE_VERSION } from './challenge-link'
import type { WeekHandout } from './daily-messages'
import { isCount, isSeed, isText, type ListEntry } from './daily'
import { isWeek } from './lists'

/** What this device remembers of the week: its best normal round, and its place on the list. */
export interface WeeklyRecord extends ListEntry {
  /** CHALLENGE_VERSION the round was played with. Under other rules it can give another score. */
  version: number
}

/** Continues the week, or starts a new one. */
export function weekFor(day: string, saved: WeeklyRecord | null): WeeklyRecord {
  const empty = { day, token: '', version: CHALLENGE_VERSION, seed: 0, best: null, throws: '', name: null, sent: 0 }
  if (saved?.day !== day) return empty
  // Still the same player on the list.
  return saved.version === CHALLENGE_VERSION ? saved : { ...empty, token: saved.token, name: saved.name, sent: saved.sent }
}

export const finishRound = (record: WeeklyRecord, round: Pick<WeeklyRecord, 'seed' | 'throws'> & { score: number }): WeeklyRecord =>
  round.score > (record.best ?? 0) ? { ...record, best: round.score, seed: round.seed, throws: round.throws } : record

/** With the token the server gave. An earlier one of that week stays, or the player would be on the list twice. */
export const enterWeek = (record: WeeklyRecord, { week, token }: Pick<WeekHandout, 'week' | 'token'>): WeeklyRecord => ({
  ...record,
  day: week,
  token: (record.day === week && record.token) || token,
})

/** Reads what was stored. Null for anything damaged. */
export function parseWeekly(text: string | null): WeeklyRecord | null {
  try {
    const { day, token, version, seed, best, throws, name, sent } = JSON.parse(text ?? '{}') as Partial<WeeklyRecord>
    const valid =
      isWeek(day) && isText(token, /^[\w.-]{0,200}$/) && isCount(version) && isSeed(seed) && isCount(sent) &&
      (best === null || isCount(best)) && isText(throws, /^[0-9a-z]{0,4000}$/) && (name === null || isText(name, /^.{1,64}$/u))
    return valid ? { day, token, version, seed, best, throws, name, sent } : null
  } catch {
    return null
  }
}
