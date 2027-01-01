import { ITEMS, SCORE, type BinSpot, type ItemKind } from './config'

export interface HitFacts {
  kind: ItemKind
  spot: BinSpot
  /** Surfaces touched before the bin. */
  bounces: number
  /** Went in without touching the rim. */
  clean: boolean
  /** Hits in a row before this one. */
  streak: number
  /** The ibu kos just left without having seen a throw. */
  reward: boolean
}

export interface HitScore {
  points: number
  bounces: number
  clean: boolean
  combo: number
  reward: boolean
}

export const comboFor = (streak: number) => Math.min(SCORE.maxCombo, 1 + streak * SCORE.comboStep)

/** Hits in a row, this one included, that belong to a combo. */
export const streakOf = (combo: number) => Math.round((combo - 1) / SCORE.comboStep) + 1

export function scoreHit(facts: HitFacts): HitScore {
  const bounces = Math.min(facts.bounces, SCORE.maxBounces)
  const clean = facts.clean && bounces === 0
  const combo = comboFor(facts.streak)
  const base = ITEMS[facts.kind].points + bounces * SCORE.bounce + (clean ? SCORE.clean : 0)
  const points = Math.round(base * SCORE.distance[facts.spot] * combo * (facts.reward ? SCORE.reward : 1))
  return { points, bounces, clean, combo, reward: facts.reward }
}

