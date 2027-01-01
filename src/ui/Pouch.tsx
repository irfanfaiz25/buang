import type { CSSProperties } from 'react'
import type { DailyView, Game } from '../game/game'
import { icons } from './icons'
import { Logo } from './Logo'
import { NextRound } from './NextRound'
import { PaperBall } from './stickers/shapes'
import { strings } from './strings'
import { useTear } from './useTear'

const text = strings.daily

interface Props {
  game: Game
  daily: DailyView
  onBoard: () => void
  /** Back to the result of today. Missing before the first try. */
  onResult?: () => void
  onFreePlay: () => void
}

/** Today's challenge as a snack: tearing it open starts the next try. The window shows how many are left. */
export function Pouch({ game, daily: { number, left }, onBoard, onResult, onFreePlay }: Props) {
  const { torn, strip } = useTear(() => game.restart())
  const [ingredients, ...listed] = text.ingredients
  const [contents, ...rules] = text.contents(left)
  const digits = { '--digits': Math.max(2, String(number).length) } as CSSProperties
  return (
    <>
      <Logo className="small crowded" />
      <section className="screen" aria-labelledby="daily-title">
        <div className={torn ? 'bag torn' : 'bag'}>
          <button className="strip" {...strip}>
            <i>{icons.tear}</i>
            <span>{text.tear}</span>
          </button>
          <div className="pouch">
            <div className="front">
              <h1 id="daily-title">
                {text.name}
                <span className="number" style={digits}>
                  {number}
                </span>
              </h1>
              <div className="window">
                {Array.from({ length: left }, (_, i) => (
                  <PaperBall key={i} />
                ))}
              </div>
            </div>
            <div className="print">
              <p>
                <strong>{ingredients}</strong> {listed} <strong>{contents}</strong> {rules}
              </p>
              <div className="links">
                {onResult && <button onClick={onResult}>{text.result}</button>}
                <button onClick={onBoard}>{strings.board.open}</button>
                <button onClick={onFreePlay}>{strings.freePlay}</button>
              </div>
              <NextRound game={game} leave />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
