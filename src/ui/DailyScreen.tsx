import { useState } from 'react'
import { count } from '../boot/stats'
import { standing, type Standing } from '../game/board'
import type { DailyView, Game, Result, View } from '../game/game'
import { idOf } from '../online/daily-client'
import { useBoard, type BoardState } from '../online/useBoard'
import { BoardPanel } from './BoardPanel'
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
  /** After a try. Without it, the screen before one. */
  result?: Result
  onFreePlay: () => void
  /** Missing when there is nothing to film or this browser cannot. */
  onVideo?: (rank?: string) => void
  videoProblem?: string
}

/** Today's challenge: the pouch before a try, the stickers after it, and the list of the day from both. */
export function DailyScreen({ game, daily, result, onFreePlay, onVideo, videoProblem }: ScreenProps) {
  const [board, setBoard] = useState(false)
  const [face, setFace] = useState<'pouch' | 'result'>(result ? 'result' : 'pouch')
  const online = useBoard(game, daily, board)
  const { left, best } = daily
  const openBoard = () => {
    count('board_opened')
    setBoard(true)
  }
  const hasResult = !!result || best !== null

  if (board) return <BoardPanel game={game} daily={daily} online={online} onBack={() => setBoard(false)} />
  if (left > 0 && (face === 'pouch' || !hasResult)) {
    return (
      <Pouch
        game={game}
        daily={daily}
        onBoard={openBoard}
        onResult={hasResult ? () => setFace('result') : undefined}
        onFreePlay={onFreePlay}
      />
    )
  }
  const place = placeOf(daily, online)
  return (
    <DailyResult
      game={game}
      daily={daily}
      result={result}
      online={online}
      place={place}
      onAgain={() => setFace('pouch')}
      onBoard={openBoard}
      onFreePlay={onFreePlay}
      onVideo={onVideo && (() => onVideo(rankOf(place, result, best)))}
      videoProblem={videoProblem}
    />
  )
}

const placeOf = ({ name, best, token }: DailyView, { board, trouble }: BoardState): Standing | undefined =>
  board && !trouble && name !== null && best ? standing(board, idOf(token), best) : undefined

/** For the video, which shows the score of this try: another one's place would not fit it. */
function rankOf(place: Standing | undefined, result: Result | undefined, best: number | null): string | undefined {
  if (!place || result?.score !== best) return undefined
  if (place.exact) return strings.film.rank(place.rank)
  return place.better ? strings.film.better(place.better) : undefined
}
