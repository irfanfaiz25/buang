/** One public list, as the server sends it. */
export interface Board {
  /** Its name, see lists.ts. */
  day: string
  players: number
  /** Best first. */
  top: BoardEntry[]
  /** How many players have a score in [step * STEP, step * STEP + STEP), for steps that have any. */
  steps: [step: number, players: number][]
  /** The first of the list, once that score was checked. */
  leader: Champion | null
  /** Who won the list before this one. Null until that is final and its first score was checked. */
  previous: Champion | null
}

export interface Champion {
  name: string
  score: number
  /** Their best throw as a challenge code (challenge-link.ts). Null when it cannot be shown alone. */
  best: string | null
}

export interface BoardEntry {
  /** Random, and different on every list. */
  id: string
  name: string
  score: number
  /** 1 when the round was played again and the score is right. */
  checked: 0 | 1
}

export const TOP = 20
export const SCORE_STEP = 100
/** With fewer players, "better than 50%" says little. */
const ENOUGH_PLAYERS = 20

export interface Standing {
  rank: number
  /** False when it follows from the steps instead of the list. */
  exact: boolean
  /** Better than this share of the other players, in whole percents. */
  better?: number
}

/**
 * Where a player stands. Worked out from the same small answer for everybody: counting better
 * scores in the database for each player would use up what it may read in a day.
 */
export function standing({ top, steps, players }: Board, id: string, score: number): Standing {
  const index = top.findIndex((entry) => entry.id === id)
  const rank = index >= 0 ? index + 1 : estimate(steps, score, top)
  const others = players - 1
  const better = players >= ENOUGH_PLAYERS ? Math.floor((100 * Math.max(0, players - rank)) / others) : undefined
  return { rank, exact: index >= 0, better }
}

function estimate(steps: Board['steps'], score: number, top: BoardEntry[]): number {
  const own = Math.floor(score / SCORE_STEP)
  let above = 0
  for (const [step, players] of steps) {
    if (step > own) above += players
    // As if the scores were spread evenly.
    else if (step === own) above += Math.round((players - 1) * (1 - (score % SCORE_STEP) / SCORE_STEP))
  }
  const ahead = top.filter((entry) => entry.score >= score).length
  return Math.max(above, ahead) + 1
}
