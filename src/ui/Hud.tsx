import type { View } from '../game/game'
import { HitPopup } from './HitPopup'
import { formatNumber, strings } from './strings'
import { useCountUp } from './useCountUp'

interface Props {
  view: View
  /** Whether the score and the clock show. */
  counting: boolean
  invalidLink: boolean
}

export function Hud({ view, counting, invalidLink }: Props) {
  const { rival, daily, phase, secondsLeft, score, combo, visit, lastHit } = view
  const shownScore = useCountUp(score, 0.45)
  // The animation runs again whenever its name changes.
  const beat = lastHit ? (lastHit.id % 2 ? 'beat odd' : 'beat even') : ''
  return (
    <>
      <div className="hud" hidden={!counting}>
        <div>
          <strong className={beat}>{formatNumber(shownScore)}</strong>
          {/* The daily round has more lines, and the box must not hide the ibu kos at the door. */}
          <span className={daily ? 'sr-only' : ''}>{strings.score}</span>
          {daily && <span>{strings.daily.attemptShort(daily.number, daily.attempt)}</span>}
          {/* The best of the earlier tries, once there is something to beat. */}
          {daily && !!daily.best && (
            <span className={score > daily.best ? 'target passed' : 'target'}>
              {strings.target} {formatNumber(daily.best)}
            </span>
          )}
          {rival && (
            <span className={score > rival.score ? 'target passed' : 'target'}>
              {strings.target} {formatNumber(rival.score)}
            </span>
          )}
          {combo > 1 && (
            <span className="combo">
              {strings.combo} ×{formatNumber(combo)}
            </span>
          )}
        </div>
        <div className={phase === 'playing' && secondsLeft <= 5 ? 'clock low' : 'clock'}>
          <strong key={secondsLeft}>{secondsLeft}</strong>
          <span>{strings.seconds}</span>
        </div>
      </div>
      <div className="banner" role="status">
        {phase === 'ready' && invalidLink && <span>{strings.invalidLink}</span>}
        {phase === 'settling' && <span>{strings.timeUp}</span>}
      </div>
      <div className="banner visit" role="status">
        {/* Nothing while she pretends to leave: noticing that is the player's job. */}
        {visit !== 'none' && visit !== 'leaving' && <span className={visit}>{strings.visit[visit]}</span>}
      </div>
      {/* The key restarts the animation for every hit. */}
      {lastHit && <HitPopup key={lastHit.id} hit={lastHit} />}
      {phase === 'ready' && <p className="hint">{strings.hint}</p>}
    </>
  )
}
