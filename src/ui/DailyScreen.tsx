import { useState } from 'react'
import type { Standing } from '../game/board'
import type { DailyView, Game, Result, View } from '../game/game'
import type { BoardState } from '../online/useBoard'
import { DailyResult } from './DailyResult'
import { Logo } from './Logo'
import { Pouch } from './Pouch'
import { Reload } from './Reload'
import { strings } from './strings'

interface WaitingProps {
  state: NonNullable<View['waiting']>
  onRetry: () => void
  onFreePlay: () => void
}

/** While the round is on its way, or when it did not come. */
export function DailyWaiting({ state, onRetry, onFreePlay }: WaitingProps) {
  return (
    <>
      <Logo className="small" />
      <section className="screen" aria-label={strings.daily.name}>
        <div className="dock">
          <div className="card">
            <p role="status">{strings.dailyWaiting[state]}</p>
            {state === 'failed' && (
              <button className="primary" onClick={onRetry}>
                {strings.retry}
              </button>
            )}
            {state === 'outdated' && <Reload />}
            <button onClick={onFreePlay}>{strings.freePlay}</button>
          </div>
        </div>
      </section>
    </>
  )
}

interface ScreenProps {
  game: Game
  daily: DailyView
  online: BoardState
  onBoard: () => void
  /** After a try. Without it, the screen before one. */
  result?: Result
  onFreePlay: () => void
  /** Missing when there is nothing to film or this browser cannot. */
  onVideo?: (rank?: string) => void
  videoProblem?: string
}

/** Today's challenge: the pouch before a try, and the stickers after it. */
export function DailyScreen({ game, daily, online, onBoard, result, onFreePlay, onVideo, videoProblem }: ScreenProps) {
  const [face, setFace] = useState<'pouch' | 'result'>(result ? 'result' : 'pouch')
  const { left, best } = daily
  const hasResult = !!result || best !== null

  if (left > 0 && (face === 'pouch' || !hasResult)) {
    return (
      <Pouch
        game={game}
        daily={daily}
        onBoard={onBoard}
        onResult={hasResult ? () => setFace('result') : undefined}
        onFreePlay={onFreePlay}
      />
    )
  }
  return (
    <DailyResult
      game={game}
      daily={daily}
      result={result}
      online={online}
      onAgain={() => setFace('pouch')}
      onBoard={onBoard}
      onFreePlay={onFreePlay}
      onVideo={onVideo && (() => onVideo(rankOf(online.place, result, best)))}
      videoProblem={videoProblem}
    />
  )
}

/** For the video, which shows the score of this try: another one's place would not fit it. */
function rankOf(place: Standing | undefined, result: Result | undefined, best: number | null): string | undefined {
  if (!place || result?.score !== best) return undefined
  if (place.exact) return strings.film.rank(place.rank)
  return place.better ? strings.film.better(place.better) : undefined
}
