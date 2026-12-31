import type { View } from '../game/game'
import type { HitScore } from '../game/scoring'
import { formatNumber, strings } from './strings'

export function Hud({ view, invalidLink }: { view: View; invalidLink: boolean }) {
  const { rival, phase, secondsLeft, score, combo, knocking, lastHit } = view
  return (
    <>
      <div className="hud">
        <div>
          <strong>{formatNumber(score)}</strong>
          <span>{strings.score}</span>
          {rival && (
            <span className={score > rival.score ? 'target passed' : 'target'}>
              {strings.target} {formatNumber(rival.score)}
            </span>
          )}
          {combo > 1 && (
            <span className="combo">
              {strings.combo} x{formatNumber(combo)}
            </span>
          )}
        </div>
        <div className={phase === 'playing' && secondsLeft <= 5 ? 'clock low' : 'clock'}>
          <strong>{secondsLeft}</strong>
          <span>{strings.seconds}</span>
        </div>
      </div>
      <div className="banner" role="status">
        {phase === 'ready' && invalidLink && <span>{strings.invalidLink}</span>}
        {knocking && <span>{strings.knock}</span>}
        {phase === 'settling' && <span>{strings.timeUp}</span>}
      </div>
      {/* The key restarts the animation for every hit. */}
      {lastHit && <HitPopup key={lastHit.id} score={lastHit.score} />}
      {phase === 'ready' && <p className="hint">{strings.hint}</p>}
    </>
  )
}

function HitPopup({ score }: { score: HitScore }) {
  return (
    <div className="popup">
      <strong>+{formatNumber(score.points)}</strong>
      {score.bounces > 0 && (
        <span>
          {strings.bounce} x{score.bounces}
        </span>
      )}
      {score.clean && <span>{strings.clean}</span>}
    </div>
  )
}
