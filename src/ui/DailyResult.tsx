import { useEffect, useState } from 'react'
import { count } from '../boot/stats'
import type { Standing } from '../game/board'
import { dailyUrl } from '../game/challenge-link'
import { mustSend } from '../game/daily'
import type { DailyView, Game, Result } from '../game/game'
import type { BoardState } from '../online/useBoard'
import { Action } from './Action'
import { RED } from './colors'
import { icons } from './icons'
import { NameForm } from './NameForm'
import { NextRound } from './NextRound'
import { Prizes } from './Prizes'
import { Reload } from './Reload'
import { shareText, type ShareResult } from './share'
import { Sticker } from './stickers/Sticker'
import { stickerPicture } from './stickers/picture'
import { Calendar, Medal } from './stickers/shapes'
import { formatNumber, strings } from './strings'

const text = strings.daily

interface Props {
  game: Game
  daily: DailyView
  /** Of the try that just ended. Without it, this shows the best one of today. */
  result?: Result
  online: BoardState
  place?: Standing
  onAgain: () => void
  onBoard: () => void
  onFreePlay: () => void
  onVideo?: () => void
  videoProblem?: string
}

export function DailyResult({ game, daily, result, online, place, onAgain, onBoard, onFreePlay, onVideo, videoProblem }: Props) {
  const { best, left, marks, streak } = daily
  const score = result?.score ?? best ?? 0
  const share = useShare(daily, place?.better)
  const canShare = !!best
  const better = place?.better ? [strings.board.better(place.better)] : []
  // Without a try just played, this says which score it is, so it comes first.
  const tapes = !result ? [text.best, ...better] : [...better, ...(best !== null && best > score ? [`${text.best} ${formatNumber(best)}`] : [])]
  return (
    <Prizes
      score={score}
      hits={result?.hits ?? [...marks].filter((mark) => mark === 'o').length}
      throws={result?.throws ?? marks.length}
      replayed={result?.replayed}
      praise={result?.newBest ? strings.newBest : result?.improved ? text.improved : null}
      tapes={tapes}
      dock={
        <>
          {canShare && <Joining game={game} daily={daily} online={online} />}
          {share.note}
          {videoProblem && <p role="alert">{videoProblem}</p>}
          {left > 0 ? (
            <button className="primary" onClick={onAgain}>
              {text.again(left)}
            </button>
          ) : (
            canShare && (
              <button className="primary" onClick={share.send}>
                {text.share}
              </button>
            )
          )}
          <div className="acts">
            {canShare && left > 0 && <Action icon={icons.share} text={text.shareShort} label={text.share} onClick={share.send} />}
            {canShare && onVideo && <Action icon={icons.video} text={strings.videoShort} label={strings.makeVideo} onClick={onVideo} />}
            <Action icon={icons.board} text={strings.board.openShort} label={strings.board.open} onClick={onBoard} />
            {/* While there are tries left, the pouch has this button. */}
            {left === 0 && <Action icon={icons.ball} text={strings.freePlay} onClick={onFreePlay} />}
          </div>
          {left === 0 && <NextRound game={game} leave={!result} />}
        </>
      }
    >
      {place && online.board && <Rank place={place} players={Math.max(online.board.players, place.rank)} />}
      {streak > 1 && (
        <Sticker kind="days" tilt={4} delay={0.8} picture={<Calendar />}>
          <b>{streak}</b>
          {text.days}
        </Sticker>
      )}
    </Prizes>
  )
}

/** The list can be a minute old and not count this player yet, so players is at least the rank. */
function Rank({ place, players }: { place: Standing; players: number }) {
  const rank = strings.board.rank(place)
  return (
    <>
      <p className="sr-only">{strings.board.place(place, players)}</p>
      <Sticker kind={rank.length > 3 ? 'rank long' : 'rank'} tilt={9} delay={0.6} picture={<Medal color={RED} />}>
        <b>{rank}</b>
        {strings.board.of(players)}
      </Sticker>
    </>
  )
}

/** The way onto the public list, and after that only what goes wrong: the place itself is a sticker. */
function Joining({ game, daily, online: { busy, trouble, nameRefused, retry } }: { game: Game; daily: DailyView; online: BoardState }) {
  if (daily.name === null) {
    return <NameForm label={strings.board.joinAs} button={strings.board.join} refused={nameRefused} onName={(name) => game.joinBoard(name)} />
  }
  return (
    <div className="status" role="status">
      {busy ? (
        <p className="pill">{mustSend(daily) ? strings.board.sending : strings.board.loading}</p>
      ) : (
        trouble && (
          <div className="card">
            <p>{strings.board.trouble[trouble]}</p>
            {trouble === 'outdated' && <Reload />}
            {(trouble === 'waiting' || trouble === 'offline') && <button onClick={retry}>{strings.board.retry[trouble]}</button>}
          </div>
        )
      )}
    </div>
  )
}

/** Shares the stickers as they lie on the screen, with the best try of the day in words. */
function useShare(daily: DailyView, better?: number) {
  const [sent, setSent] = useState<ShareResult>()
  const [picture, setPicture] = useState<{ name: string; url: string }>()
  useEffect(() => () => void (picture && URL.revokeObjectURL(picture.url)), [picture])
  const message = text.message(daily.number, daily.best ?? 0, daily.marks, daily.streak, dailyUrl(location), better)

  const send = async () => {
    const file = await stickerPicture(text.open(daily.number), `buang-${daily.number}.jpg`).catch((error) => {
      // The words alone are worth sharing too.
      console.error(error)
      return undefined
    })
    const result = await shareText(message, file)
    if (result === 'shared' || result === 'copied') count('daily_shares')
    setSent(result)
    // Where nothing can be sent from here, the picture can be saved.
    setPicture(file && (result === 'copied' || result === 'manual') ? { name: file.name, url: URL.createObjectURL(file) } : undefined)
  }
  const note = (sent === 'copied' || sent === 'manual') && (
    <div className="card">
      <p role="status">{sent === 'copied' ? text.copied : text.copyManually}</p>
      {sent === 'manual' && <textarea aria-label={text.copyManually} readOnly rows={4} value={message} onFocus={(e) => e.target.select()} />}
      {picture && (
        <a href={picture.url} download={picture.name}>
          {text.savePicture}
        </a>
      )}
    </div>
  )
  return { send, note }
}
