import type { Rival } from '../game/game'
import { formatNumber, strings } from './strings'

interface Props {
  rival: Rival
  hasReplay: boolean
  onAccept: () => void
  onFreePlay: () => void
}

export function ChallengeIntro({ rival, hasReplay, onAccept, onFreePlay }: Props) {
  const name = rival.name || strings.friend
  return (
    <>
      {hasReplay && (
        <div className="banner">
          <span>{strings.rivalReplay(name)}</span>
        </div>
      )}
      <section className="panel" aria-labelledby="intro-title">
        <h1 id="intro-title">
          <span className="panel-title">{strings.beat(name)}</span>
          <span className="big-score">{formatNumber(rival.score)}</span>
        </h1>
        <p>{strings.sameRound}</p>
        <button className="primary" onClick={onAccept}>
          {strings.accept}
        </button>
        <button className="quiet" onClick={onFreePlay}>
          {strings.freePlay}
        </button>
      </section>
    </>
  )
}
