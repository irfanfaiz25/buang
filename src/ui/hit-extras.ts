import type { HitScore } from '../game/scoring'
import { formatNumber, strings } from './strings'

/** What made a hit worth more, in words. */
export const hitExtras = (score: HitScore): string[] =>
  [
    score.clean && strings.clean,
    score.bounces > 0 && `${strings.bounce} ×${score.bounces}`,
    score.combo > 1 && `${strings.combo} ×${formatNumber(score.combo)}`,
    score.reward && strings.rewardBonus,
  ].filter((text) => typeof text === 'string')
