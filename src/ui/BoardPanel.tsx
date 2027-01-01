import { useState } from 'react'
import { standing, type BoardEntry, type Champion } from '../game/board'
import type { DailyView, Game } from '../game/game'
import { idOf } from '../online/daily-client'
import type { BoardState } from '../online/useBoard'
import { Action } from './Action'
import { BUTTER, LILAC, RED } from './colors'
import { icons } from './icons'
import { NameForm } from './NameForm'
import { Reload } from './Reload'
import { Medal } from './stickers/shapes'
import { formatNumber, strings } from './strings'

const text = strings.board
const MEDALS = [RED, BUTTER, LILAC]

interface Props {
  game: Game
  daily: DailyView
  online: BoardState
  onBack: () => void
}

/** The best of today stuck on the room: three medals, and strips for the others. */
export function BoardPanel({ game, daily, online, onBack }: Props) {
  const { board, busy, trouble, nameRefused, retry, remove } = online
  const { number, name, best, token } = daily
  const [renaming, setRenaming] = useState(false)
  const [removal, setRemoval] = useState<boolean>()
  const [unwatchable, setUnwatchable] = useState(false)
  const watch = (champion: Champion) => setUnwatchable(!game.watch(champion))
  const id = idOf(token)
  const joined = name !== null && !!best
  const place = board && joined ? standing(board, id, best) : undefined
  const isOwn = (entry: BoardEntry) => joined && entry.id === id
  const top = board?.top ?? []

  return (
    <section className="screen board" aria-labelledby="board-title">
      <h1 id="board-title" className="out">
        {text.title(number)}
      </h1>
      <div className="scroll">
        {!board && busy && (
          <p className="pill" role="status">
            {text.loading}
          </p>
        )}
        {trouble && (
          <div className="card">
            <p role="alert">{text.trouble[trouble]}</p>
            {trouble === 'outdated' && <Reload />}
            {(trouble === 'offline' || trouble === 'waiting') && <button onClick={retry}>{text.retry[trouble]}</button>}
          </div>
        )}
        {board?.yesterday && <Yesterday champion={board.yesterday} onWatch={watch} />}
        {unwatchable && (
          <p className="pill" role="alert">
            {text.notWatchable}
          </p>
        )}
        {top.length > 0 && (
          <ol className="podium">
            {top.slice(0, MEDALS.length).map((entry, i) => (
              <li key={entry.id} aria-current={isOwn(entry) || undefined}>
                <div className="medal">
                  <Medal color={MEDALS[i]} />
                  <div>
                    <b>{i + 1}</b>
                    <strong>{entry.name}</strong>
                    <span>
                      {formatNumber(entry.score)}
                      <Checked entry={entry} />
                    </span>
                  </div>
                </div>
                {isOwn(entry) && <span className="chip">{text.you}</span>}
                {i === 0 && board?.leader?.best && (
                  <button aria-label={text.watchLeader} onClick={() => watch(board.leader!)}>
                    {icons.play}
                    {text.watch}
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
        {(top.length > MEDALS.length || (place && !place.exact && !trouble)) && (
          <ol className="strips" start={MEDALS.length + 1}>
            {top.slice(MEDALS.length).map((entry, i) => (
              <li key={entry.id} className={isOwn(entry) ? 'own' : ''} aria-current={isOwn(entry) || undefined}>
                <b>{i + 1 + MEDALS.length}</b>
                <span>
                  {entry.name}
                  {isOwn(entry) && <small> ({text.you})</small>}
                  <Checked entry={entry} />
                </span>
                <span>{formatNumber(entry.score)}</span>
              </li>
            ))}
            {place && !place.exact && !trouble && (
              <li className="own" aria-current>
                <b>{text.rank(place)}</b>
                <span>
                  {name}
                  <small> ({text.you})</small>
                </span>
                <span>{formatNumber(best!)}</span>
              </li>
            )}
          </ol>
        )}
        {board && <p className="pill">{board.players > 0 ? text.players(board.players) : text.empty}</p>}
      </div>
      <div className="dock">
        {removal !== undefined && (
          <p className="pill" role="status">
            {removal ? text.removed : text.notRemoved}
          </p>
        )}
        {!!best && (renaming || nameRefused || name === null) && (
          <NameForm
            label={joined ? text.rename : text.joinAs}
            button={joined ? text.save : text.join}
            current={name ?? undefined}
            refused={nameRefused}
            onName={(next) => {
              setRenaming(false)
              setRemoval(undefined)
              game.joinBoard(next)
            }}
          />
        )}
        <button onClick={onBack}>{strings.back}</button>
        {joined && !renaming && (
          <div className="acts">
            <Action icon={icons.pencil} text={text.rename} onClick={() => setRenaming(true)} />
            <Action icon={icons.bin} text={text.remove} disabled={busy} onClick={async () => setRemoval(await remove())} />
          </div>
        )}
      </div>
    </section>
  )
}

function Yesterday({ champion, onWatch }: { champion: Champion; onWatch: (champion: Champion) => void }) {
  return (
    <div className="yesterday">
      {icons.crown}
      <p>
        <small>
          {text.champion}, {formatNumber(champion.score)}
        </small>
        <strong>{champion.name}</strong>
      </p>
      {champion.best && (
        <button aria-label={text.watchChampion(champion.name)} onClick={() => onWatch(champion)}>
          {text.watch}
        </button>
      )}
    </div>
  )
}

/** The round was played again and the score is right. */
const Checked = ({ entry }: { entry: BoardEntry }) =>
  entry.checked === 1 && (
    <span className="checked" role="img" aria-label={text.checked} title={text.checked}>
      {icons.check}
    </span>
  )
