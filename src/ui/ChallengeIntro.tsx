import type { CSSProperties } from 'react'
import type { Rival } from '../game/game'
import { Action } from './Action'
import { icons } from './icons'
import { Logo } from './Logo'
import { formatNumber, strings } from './strings'

interface Props {
  rival: Rival
  hasReplay: boolean
  onAccept: () => void
  onFreePlay: () => void
}

export function ChallengeIntro({ rival, hasReplay, onAccept, onFreePlay }: Props) {
  const name = rival.name || strings.friend
  const score = formatNumber(rival.score)
  return (
    <>
      <Logo className="small" />
      <section className="screen" aria-labelledby="intro-title">
        <div className="dock dare">
          {hasReplay && <p className="pill">{strings.rivalReplay(name)}</p>}
          <h1 id="intro-title">
            <span className="tape">{strings.beat(name)}</span>
            <span className="out" style={{ '--letters': score.length } as CSSProperties}>
              {score}
            </span>
          </h1>
          <p className="pill">{strings.sameRound}</p>
          <button className="primary" onClick={onAccept}>
            {strings.accept}
          </button>
          <div className="acts">
            <Action icon={icons.ball} text={strings.freePlay} onClick={onFreePlay} />
          </div>
        </div>
      </section>
    </>
  )
}
