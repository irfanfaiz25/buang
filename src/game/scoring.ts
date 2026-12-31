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
  /** During the ibu kos event. */
  knock: boolean
}

export interface HitScore {
  points: number
  bounces: number
  clean: boolean
  combo: number
  knock: boolean
}

export const comboFor = (streak: number) => Math.min(SCORE.maxCombo, 1 + streak * SCORE.comboStep)

export function scoreHit(facts: HitFacts): HitScore {
  const bounces = Math.min(facts.bounces, SCORE.maxBounces)
  const clean = facts.clean && bounces === 0
  const combo = comboFor(facts.streak)
  const base = ITEMS[facts.kind].points + bounces * SCORE.bounce + (clean ? SCORE.clean : 0)
  const points = Math.round(base * SCORE.distance[facts.spot] * combo * (facts.knock ? SCORE.knock : 1))
  return { points, bounces, clean, combo, knock: facts.knock }
}

