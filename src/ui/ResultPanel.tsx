import type { Challenge } from '../game/challenge'
import type { Result, Rival } from '../game/game'
import { ShareChallenge } from './ShareChallenge'
import { formatNumber, strings } from './strings'
import { useCountUp } from './useCountUp'

interface Props {
  result: Result
  rival?: Rival
  onAgain: () => void
  onFreePlay: () => void
  createChallenge: (name: string) => Challenge | null
  /** Makes a video of the best throw. Missing when this browser cannot. */
  onVideo?: () => void
  videoProblem?: string
}

export function ResultPanel({ result, rival, onAgain, onFreePlay, createChallenge, onVideo, videoProblem }: Props) {
  const { score, outcome, replayed } = result
  const again = (
    <>
      <div className="row">
        <button className={rival ? '' : 'primary'} onClick={onAgain}>
          {rival ? strings.retry : strings.again}
        </button>
        {replayed && onVideo && <button onClick={onVideo}>{strings.makeVideo}</button>}
      </div>
      {videoProblem && <p role="alert">{videoProblem}</p>}
    </>
  )
  const share = score > 0 && (
    <ShareChallenge
      label={rival ? strings.sendBack : strings.challenge}
      message={outcome ? strings.replyMessage(score, outcome) : strings.message(score)}
      primary={!!rival}
      createChallenge={createChallenge}
    />
  )
  return (
    <>
      {replayed && (
        <div className="banner">
          <span>
            {strings.replay}: +{formatNumber(replayed.points)}
          </span>
        </div>
      )}
      <section className="panel" aria-labelledby="result-title">
        {rival && outcome ? (
          <Versus score={score} rival={rival} title={strings.outcome(outcome, rival.name || strings.friend)} />
        ) : (
          <Solo result={result} />
        )}
        {/* The most useful action comes first. */}
        {rival ? share : again}
        {rival ? again : share}
        {rival && (
          <button className="quiet" onClick={onFreePlay}>
            {strings.freePlay}
          </button>
        )}
      </section>
    </>
  )
}

function Solo({ result }: { result: Result }) {
  const shown = useCountUp(result.score, 0.9, 0)
  return (
    <>
      {result.newBest && <p className="new-best">{strings.newBest}</p>}
      <h1 id="result-title">
        <span className="sr-only">
          {strings.score} {formatNumber(result.score)}
        </span>
        <span className="big-score" aria-hidden="true">
          {formatNumber(shown)}
        </span>
      </h1>
      <dl>
        <Fact label={strings.hits} value={`${result.hits}/${result.throws}`} />
        <Fact label={strings.streak} value={String(result.bestStreak)} />
        <Fact label={strings.best} value={formatNumber(result.best)} />
      </dl>
    </>
  )
}

function Versus({ score, rival, title }: { score: number; rival: Rival; title: string }) {
  return (
    <>
      <h1 id="result-title" className="panel-title">
        {title}
      </h1>
      <dl className="versus">
        <Fact label={strings.you} value={formatNumber(score)} />
        <Fact label={rival.name || strings.friend} value={formatNumber(rival.score)} />
      </dl>
    </>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
