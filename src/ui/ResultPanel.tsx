import { useState } from 'react'
import type { Challenge } from '../game/challenge'
import { mustSend } from '../game/daily'
import type { Result, Rival } from '../game/game'
import type { BoardState } from '../online/useBoard'
import { Action } from './Action'
import { BUTTER, LILAC } from './colors'
import { icons } from './icons'
import { Prizes } from './Prizes'
import { ShareChallenge } from './ShareChallenge'
import { Sticker } from './stickers/Sticker'
import { Medal } from './stickers/shapes'
import { formatNumber, strings } from './strings'

interface Props {
  result: Result
  rival?: Rival
  /** The list of the week, which takes normal rounds. */
  week: BoardState
  onBoard: () => void
  onAgain: () => void
  onFreePlay: () => void
  /** Opens today's challenge. */
  onDaily: () => void
  createChallenge: (name: string) => Challenge | null
  /** Makes a video of the best throw. Missing when this browser cannot. */
  onVideo?: () => void
  videoProblem?: string
}

/** After a normal round, or one against a friend. */
export function ResultPanel({ result, rival, week, onBoard, onAgain, onFreePlay, onDaily, createChallenge, onVideo, videoProblem }: Props) {
  const { score, hits, throws, replayed, newBest, best, bestStreak, outcome } = result
  const [asking, setAsking] = useState(false)
  const friend = rival?.name || strings.friend
  const video = onVideo && <Action icon={icons.video} text={strings.videoShort} label={strings.makeVideo} onClick={onVideo} />
  const problem = videoProblem && <p role="alert">{videoProblem}</p>

  if (rival && outcome) {
    return (
      <Prizes
        score={score}
        hits={hits}
        throws={throws}
        replayed={replayed}
        praise={newBest ? strings.newBest : null}
        tapes={[strings.outcome(outcome, friend)]}
        dock={
          <>
            {/* The most useful action comes first. */}
            {score > 0 && <ShareChallenge label={strings.sendBack} message={strings.replyMessage(score, outcome)} createChallenge={createChallenge} />}
            {problem}
            <div className="acts">
              <Action icon={icons.again} text={strings.retry} onClick={onAgain} />
              {video}
              <Action icon={icons.ball} text={strings.freePlay} onClick={onFreePlay} />
            </div>
          </>
        }
      >
        <Sticker kind="rank rival" tilt={9} delay={0.6} picture={<Medal color={LILAC} />}>
          <b>{formatNumber(rival.score)}</b>
          <span className="name">{friend}</span>
        </Sticker>
      </Prizes>
    )
  }
  return (
    <Prizes
      score={score}
      hits={hits}
      throws={throws}
      replayed={replayed}
      praise={newBest ? strings.newBest : null}
      tapes={newBest || best === 0 ? [] : [`${strings.best} ${formatNumber(best)}`]}
      dock={
        <>
          {asking && <ShareChallenge label={strings.challenge} message={strings.message(score)} createChallenge={createChallenge} />}
          {problem}
          <button className="primary" onClick={onAgain}>
            {strings.again}
          </button>
          <WeekButton week={week} score={score} onClick={onBoard} />
          <div className="acts">
            {score > 0 && !asking && (
              <Action icon={icons.share} text={strings.challengeShort} label={strings.challenge} onClick={() => setAsking(true)} />
            )}
            {video}
            <Action icon={icons.calendar} text={strings.daily.short} label={strings.daily.name} onClick={onDaily} />
          </div>
        </>
      }
    >
      {bestStreak > 1 && (
        <Sticker kind="rank streak" tilt={9} delay={0.6} picture={<Medal color={BUTTER} />}>
          <b>{bestStreak}×</b>
          {strings.inARow}
        </Sticker>
      )}
    </Prizes>
  )
}

/** Opens the list of the week, and says how the player stands there. */
function WeekButton({ week: { entry, place, busy, trouble }, score, onClick }: { week: BoardState; score: number; onClick: () => void }) {
  const text = strings.board
  const isBest = score > 0 && entry?.best === score
  const joined = entry !== null && entry.name !== null
  const sending = joined && busy && mustSend(entry)
  const label = !joined && isBest ? text.joinWeek : sending ? text.sending : trouble === 'waiting' ? text.unsent : place ? text.placeWeek(text.rank(place)) : text.open
  return (
    <button className={!joined && isBest ? 'inviting' : undefined} onClick={onClick}>
      {label}
    </button>
  )
}
