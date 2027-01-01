import { useEffect, useState } from 'react'
import { count } from '../boot/stats'
import { dailyUrl } from '../game/challenge-link'
import { untilNextRound } from '../game/daily'
import type { DailyView, Game, Result } from '../game/game'
import { shareText, type ShareResult } from './share'
import { formatNumber, marksGrid, strings } from './strings'
import { useCountUp } from './useCountUp'

const text = strings.daily

/** Opens today's challenge from the normal game. */
export function DailyButton({ game, className }: { game: Game; className: string }) {
  const { number, left } = game.today()
  return (
    <button className={className} onClick={() => game.openDaily()}>
      {text.open(number)}
      <small>{left > 0 ? text.left(left) : text.seeResult}</small>
    </button>
  )
}

interface IntroProps {
  daily: DailyView
  onStart: () => void
  onFreePlay: () => void
  /** The day is over. */
  onNextDay: () => void
}

/** Before a try, and after the last one. */
export function DailyIntro({ daily, onStart, onFreePlay, onNextDay }: IntroProps) {
  const { number, attempt, left, best, streak } = daily
  return (
    <section className="panel" aria-labelledby="daily-title">
      <h1 id="daily-title" className="panel-title">
        {text.open(number)}
      </h1>
      {best === null ? (
        <p>{text.rules}</p>
      ) : (
        <>
          <p>{text.best}</p>
          <p className="big-score">{formatNumber(best)}</p>
          <Marks marks={daily.marks} />
        </>
      )}
      {streak > 1 && <p>{text.streak(streak)}</p>}
      {left > 0 && (
        <button className="primary" onClick={onStart}>
          {text.start(attempt)}
        </button>
      )}
      {!!best && <ShareDaily daily={daily} best={best} primary={left === 0} />}
      <NextRound onNextDay={onNextDay} />
      <button className="quiet" onClick={onFreePlay}>
        {strings.freePlay}
      </button>
    </section>
  )
}

interface ResultProps {
  daily: DailyView
  result: Result
  onAgain: () => void
  onFreePlay: () => void
  /** Missing when there is nothing to film or this browser cannot. */
  onVideo?: () => void
  videoProblem?: string
}

export function DailyResult({ daily, result, onAgain, onFreePlay, onVideo, videoProblem }: ResultProps) {
  const { number, attempt, left, best, streak } = daily
  const shown = useCountUp(result.score, 0.9, 0)
  const praise = result.newBest ? strings.newBest : result.improved ? text.improved : null
  const share = !!best && <ShareDaily daily={daily} best={best} primary={left === 0} />
  return (
    <section className="panel" aria-labelledby="result-title">
      <p>{text.attempt(number, attempt)}</p>
      {praise && <p className="new-best">{praise}</p>}
      <h1 id="result-title">
        <span className="sr-only">
          {strings.score} {formatNumber(result.score)}
        </span>
        <span className="big-score" aria-hidden="true">
          {formatNumber(shown)}
        </span>
      </h1>
      <dl className="daily-facts">
        <div>
          <dt>{strings.hits}</dt>
          <dd>{`${result.hits}/${result.throws}`}</dd>
        </div>
        <div>
          <dt>{text.bestShort}</dt>
          <dd>{formatNumber(best ?? result.score)}</dd>
        </div>
        <div>
          <dt>{text.days}</dt>
          <dd>{streak}</dd>
        </div>
      </dl>
      {left === 0 && share}
      <div className="row">
        {left > 0 && (
          <button className="primary" onClick={onAgain}>
            {text.again(attempt + 1)}
          </button>
        )}
        {onVideo && <button onClick={onVideo}>{strings.makeVideo}</button>}
      </div>
      {videoProblem && <p role="alert">{videoProblem}</p>}
      {left > 0 && share}
      {left === 0 && <NextRound />}
      <button className="quiet" onClick={onFreePlay}>
        {strings.freePlay}
      </button>
    </section>
  )
}

function Marks({ marks }: { marks: string }) {
  return (
    <p className="marks" aria-hidden="true">
      {marksGrid(marks)}
    </p>
  )
}

/** Sends the best try of the day, not always the last one. */
function ShareDaily({ daily, best, primary }: { daily: DailyView; best: number; primary: boolean }) {
  const [sent, setSent] = useState<ShareResult>()
  const message = text.message(daily.number, best, daily.marks, daily.streak, dailyUrl(location))
  const share = async () => {
    const result = await shareText(message)
    if (result === 'shared' || result === 'copied') count('shares')
    setSent(result)
  }
  return (
    <div className="share daily-share">
      <button className={primary ? 'primary' : ''} onClick={share}>
        {text.share}
      </button>
      <div role="status">
        {sent === 'copied' && <p>{text.copied}</p>}
        {sent === 'manual' && (
          <>
            <p>{text.copyManually}</p>
            <textarea aria-label={text.copyManually} readOnly rows={5} value={message} onFocus={(e) => e.target.select()} />
          </>
        )}
      </div>
    </div>
  )
}

function NextRound({ onNextDay }: { onNextDay?: () => void }) {
  const [left, setLeft] = useState(() => untilNextRound(Date.now()))
  useEffect(() => {
    let before = left
    const timer = setInterval(() => {
      const now = untilNextRound(Date.now())
      // It jumps back up when a new day begins.
      if (now > before) onNextDay?.()
      before = now
      setLeft(now)
    }, 1000)
    return () => clearInterval(timer)
  }, [onNextDay])
  return (
    <p className="next-round">
      {text.next} <span>{text.clock(left)}</span>
    </p>
  )
}
