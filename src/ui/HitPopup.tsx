import type { LastHit } from '../game/game'
import { BIN, BIN_SPOTS } from '../game/config'
import { onScreen } from './project'
import { formatNumber, strings } from './strings'

/** What a hit was worth, rising out of the bin. */
export function HitPopup({ hit: { score, spot } }: { hit: LastHit }) {
  const { left, top } = onScreen({ ...BIN_SPOTS[spot], y: BIN.height + 0.25 }, innerWidth / innerHeight)
  const extras = [
    score.clean && strings.clean,
    score.bounces > 0 && `${strings.bounce} ×${score.bounces}`,
    score.combo > 1 && `${strings.combo} ×${formatNumber(score.combo)}`,
    score.reward && strings.rewardBonus,
  ].filter((text) => typeof text === 'string')
  return (
    <div className={score.points >= 400 ? 'popup big' : 'popup'} style={{ left: `${left * 100}%`, top: `${top * 100}%` }}>
      <strong>+{formatNumber(score.points)}</strong>
      {extras.map((text) => (
        <span key={text}>{text}</span>
      ))}
    </div>
  )
}
