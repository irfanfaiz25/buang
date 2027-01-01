import type { LastHit } from '../game/game'
import { BIN, BIN_SPOTS } from '../game/config'
import { onScreen } from './project'
import { hitExtras } from './hit-extras'
import { formatNumber } from './strings'

/** What a hit was worth, rising out of the bin. */
export function HitPopup({ hit: { score, spot } }: { hit: LastHit }) {
  const { left, top } = onScreen({ ...BIN_SPOTS[spot], y: BIN.height + 0.25 }, innerWidth / innerHeight)
  return (
    <div className={score.points >= 400 ? 'popup big' : 'popup'} style={{ left: `${left * 100}%`, top: `${top * 100}%` }}>
      <strong>+{formatNumber(score.points)}</strong>
      {hitExtras(score).map((text) => (
        <span key={text}>{text}</span>
      ))}
    </div>
  )
}
