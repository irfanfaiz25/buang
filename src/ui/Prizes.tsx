import type { CSSProperties, ReactNode } from 'react'
import type { HitScore } from '../game/scoring'
import { Sticker } from './stickers/Sticker'
import { Bin } from './stickers/shapes'
import { formatNumber, strings } from './strings'
import { useCountUp } from './useCountUp'

interface Props {
  score: number
  hits: number
  throws: number
  /** The throw that plays in the room behind all this. */
  replayed?: HitScore
  /** On the hologram, for something special. */
  praise?: string | null
  /** Short lines on dark tape, the most important first. */
  tapes: string[]
  /** More stickers. */
  children?: ReactNode
  /** The buttons. */
  dock: ReactNode
}

/** What came out of the round: the score in large letters, and everything else as stickers on the room. */
export function Prizes({ score, hits, throws, replayed, praise, tapes, children, dock }: Props) {
  const shown = useCountUp(score, 0.9, 0)
  const inBin = `${hits}/${throws}`
  return (
    <section className="screen prizes" aria-labelledby="result-title">
      <div className="loot">
        {replayed && (
          <p className="replaying">
            {strings.replay} <strong>+{formatNumber(replayed.points)}</strong>
          </p>
        )}
        <h1 id="result-title" className="out" style={{ '--letters': formatNumber(score).length } as CSSProperties}>
          <span className="sr-only">
            {strings.score} {formatNumber(score)}
          </span>
          <span aria-hidden="true" data-final={formatNumber(score)}>
            {formatNumber(shown)}
          </span>
        </h1>
        {praise && (
          <Sticker kind="holo" tilt={-4} delay={0.9}>
            {praise}
          </Sticker>
        )}
        {tapes.map((tape) => (
          <p key={tape} className="tape">
            {tape}
          </p>
        ))}
        <div className="stickers">
          <Sticker kind={inBin.length > 3 ? 'bin long' : 'bin'} tilt={-7} delay={0.4} picture={<Bin />}>
            <b>{inBin}</b>
            {strings.inBin}
          </Sticker>
          {children}
        </div>
      </div>
      <div className="dock">{dock}</div>
    </section>
  )
}
