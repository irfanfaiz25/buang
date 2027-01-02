import type { Counter } from '../../worker/stats'
import type { View } from '../game/game'

type Seen = Pick<View, 'screen' | 'phase' | 'daily'>

/** What to count when the game goes from one view to the next. */
export function countsBetween(before: Seen, now: Seen): Counter[] {
  const counts: Counter[] = []
  if (now.phase === 'playing' && before.phase === 'ready') {
    counts.push('played')
    if (now.daily) counts.push(...triesOf(now.daily))
  }
  if (now.screen === 'result' && before.screen !== 'result') counts.push('rounds')
  if (before.daily && now.daily && before.daily.day === now.daily.day && before.daily.name === null && now.daily.name !== null) {
    counts.push('board_joined')
  }
  return counts
}

/** The first try of the day tells how many devices play and how many return, without following anybody. */
function triesOf({ used, streak }: NonNullable<Seen['daily']>): Counter[] {
  const counts: Counter[] = ['daily_tries']
  if (used !== 1) return counts
  counts.push('daily_players')
  if (streak >= 2) counts.push('daily_again')
  if (streak >= 7) counts.push('daily_week')
  return counts
}
