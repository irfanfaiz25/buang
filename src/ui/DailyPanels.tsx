import { useCallback, useEffect, useState } from 'react'
import { count } from '../boot/stats'
import { standing, type Standing } from '../game/board'
import { dailyUrl } from '../game/challenge-link'
import { mustSend, untilNextRound } from '../game/daily'
import type { DailyView, Game, Result, View } from '../game/game'
import { idOf } from '../online/daily-client'
import { useBoard, type BoardState } from '../online/useBoard'
import { BoardPanel, NameForm } from './BoardPanel'
import { shareText, type ShareResult } from './share'
import { formatNumber, marksGrid, strings } from './strings'
import { useCountUp } from './useCountUp'

const text = strings.daily

/** Opens today's challenge from the normal game. */
export function DailyButton({ game, className }: { game: Game; className: string }) {
  const { number, left } = game.today()
  return (
    <button className={className} onClick={() => void game.openDaily()}>
      {text.open(number)}
      <small>{left > 0 ? text.left(left) : text.seeResult}</small>
    </button>
  )
}

interface WaitingProps {
  state: NonNullable<View['waiting']>
  onRetry: () => void
  onFreePlay: () => void
}

/** While the round is on its way, or when it did not come. */
export function DailyWaiting({ state, onRetry, onFreePlay }: WaitingProps) {
  return (
    <section className="panel" aria-label={strings.dailyWaiting.loading}>
      <p role="status">{strings.dailyWaiting[state]}</p>
      {state === 'failed' && (
        <button className="primary" onClick={onRetry}>
          {strings.retry}
        </button>
      )}
      {state === 'outdated' && <Reload />}
      <FreePlay onClick={onFreePlay} />
    </section>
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

export function DailyScreen({ game, daily, result, onFreePlay, onVideo, videoProblem }: ScreenProps) {
  const [open, setOpen] = useState(false)
  const online = useBoard(game, daily, open)
  if (open) return <BoardPanel game={game} daily={daily} online={online} onBack={() => setOpen(false)} />

  const { left, best } = daily
  const place = placeOf(daily, online)
  const first = left === 0
  const again = left > 0 && (
    <button className="primary" onClick={() => game.restart()}>
      {result ? text.again(daily.attempt + 1) : text.start(daily.attempt)}
    </button>
  )
  return (
    <section className="panel" aria-labelledby="daily-title">
      {result ? <Score daily={daily} result={result} /> : <Today daily={daily} />}
      {!!best && <Place game={game} daily={daily} online={online} place={place} />}
      {again}
      {!!best && <ShareRow daily={daily} best={best} better={place?.better} primary={first} onVideo={onVideo && (() => onVideo(rankOf(place, result, best)))} />}
      {videoProblem && <p role="alert">{videoProblem}</p>}
      {(!result || left === 0) && <NextRound game={game} leave={!result} />}
      <div className="row">
        <button className="quiet" onClick={() => setOpen(true)}>
          {strings.board.open}
        </button>
        <FreePlay onClick={onFreePlay} />
      </div>
    </section>
  )
}

const placeOf = ({ name, best, token }: DailyView, { board, trouble }: BoardState): Standing | undefined =>
  board && !trouble && name !== null && best ? standing(board, idOf(token), best) : undefined

/** For the video, which shows the score of this try: another one's place would not fit it. */
function rankOf(place: Standing | undefined, result: Result | undefined, best: number): string | undefined {
  if (!place || result?.score !== best) return undefined
  if (place.exact) return strings.film.rank(place.rank)
  return place.better ? strings.film.better(place.better) : undefined
}

function Today({ daily: { number, best, marks, streak } }: { daily: DailyView }) {
  return (
    <>
      <h1 id="daily-title" className="panel-title">
        {text.open(number)}
      </h1>
      {best === null ? (
        <p>{text.rules}</p>
      ) : (
        <>
          <p>{text.best}</p>
          <p className="big-score">{formatNumber(best)}</p>
          <p className="marks" aria-hidden="true">
            {marksGrid(marks)}
          </p>
        </>
      )}
      {streak > 1 && <p>{text.streak(streak)}</p>}
    </>
  )
}

function Score({ daily: { number, attempt, best, streak }, result }: { daily: DailyView; result: Result }) {
  const shown = useCountUp(result.score, 0.9, 0)
  const praise = result.newBest ? strings.newBest : result.improved ? text.improved : null
  return (
    <>
      <p>{text.attempt(number, attempt)}</p>
      {praise && <p className="new-best">{praise}</p>}
      <h1 id="daily-title">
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
    </>
  )
}

interface PlaceProps {
  game: Game
  daily: DailyView
  online: BoardState
  place?: Standing
}

/** The way onto the public list, and after that the place on it. */
function Place({ game, daily, online, place }: PlaceProps) {
  const { board, busy, trouble, nameRefused, retry } = online
  if (daily.name === null) {
    return <NameForm label={strings.board.joinAs} button={strings.board.join} refused={nameRefused} onName={(name) => game.joinBoard(name)} />
  }
  return (
    <div className="place" role="status">
      {busy ? (
        <p>{mustSend(daily) ? strings.board.sending : strings.board.loading}</p>
      ) : trouble ? (
        <>
          <p>{strings.board.trouble[trouble]}</p>
          {trouble === 'outdated' && <Reload />}
          {(trouble === 'waiting' || trouble === 'offline') && (
            <button className="quiet" onClick={retry}>
              {strings.board.retry[trouble]}
            </button>
          )}
        </>
      ) : (
        place && board && (
          <>
            {/* The list can be a minute old and not count this player yet. */}
            <strong>{strings.board.place(place, Math.max(board.players, place.rank))}</strong>
            {!!place.better && <p>{strings.board.better(place.better)}</p>}
          </>
        )
      )}
    </div>
  )
}

interface ShareProps {
  daily: DailyView
  best: number
  better?: number
  primary: boolean
  onVideo?: () => void
}

/** Shares the best try of the day, not always the last one. */
function ShareRow({ daily, best, better, primary, onVideo }: ShareProps) {
  const [sent, setSent] = useState<ShareResult>()
  const message = text.message(daily.number, best, daily.marks, daily.streak, dailyUrl(location), better)
  const share = async () => {
    const result = await shareText(message)
    if (result === 'shared' || result === 'copied') count('shares')
    setSent(result)
  }
  return (
    <>
      <div className="row">
        <button className={primary ? 'primary' : ''} onClick={share}>
          {text.share}
        </button>
        {onVideo && <button onClick={onVideo}>{strings.makeVideo}</button>}
      </div>
      <div className="share" role="status">
        {sent === 'copied' && <p>{text.copied}</p>}
        {sent === 'manual' && (
          <>
            <p>{text.copyManually}</p>
            <textarea aria-label={text.copyManually} readOnly rows={5} value={message} onFocus={(e) => e.target.select()} />
          </>
        )}
      </div>
    </>
  )
}

/** Counts down, and with leave opens the new day when it begins. */
function NextRound({ game, leave }: { game: Game; leave: boolean }) {
  const [left, setLeft] = useState(() => untilNextRound(game.now()))
  const onNextDay = useCallback(() => {
    if (leave) void game.openDaily()
  }, [game, leave])
  useEffect(() => {
    let before = Infinity
    const timer = setInterval(() => {
      const now = untilNextRound(game.now())
      // It jumps back up when a new day begins.
      if (now > before) onNextDay()
      before = now
      setLeft(now)
    }, 1000)
    return () => clearInterval(timer)
  }, [game, onNextDay])
  return (
    <p className="next-round">
      {text.next} <span>{text.clock(left)}</span>
    </p>
  )
}

function FreePlay({ onClick }: { onClick: () => void }) {
  return (
    <button className="quiet" onClick={onClick}>
      {strings.freePlay}
    </button>
  )
}

function Reload() {
  return (
    <button className="primary" onClick={() => location.reload()}>
      {strings.reload}
    </button>
  )
}
