import { useState, type FormEvent } from 'react'
import { standing, type Champion } from '../game/board'
import type { DailyView, Game } from '../game/game'
import { MAX_NAME, nameProblem, suggestName, type NameProblem } from '../game/names'
import { loadName, saveName } from '../game/storage'
import { idOf } from '../online/daily-client'
import type { BoardState } from '../online/useBoard'
import { formatNumber, strings } from './strings'

const text = strings.board

interface Props {
  game: Game
  daily: DailyView
  online: BoardState
  onBack: () => void
}

/** The best of today, and the player's own place under it. */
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

  return (
    <section className="panel board" aria-labelledby="board-title">
      <h1 id="board-title" className="panel-title">
        {text.title(number)}
      </h1>
      {board ? <p>{board.players > 0 ? text.players(board.players) : text.empty}</p> : busy && <p role="status">{text.loading}</p>}
      {trouble && (
        <>
          <p role="alert">{text.trouble[trouble]}</p>
          {(trouble === 'offline' || trouble === 'waiting') && <button onClick={retry}>{text.retry[trouble]}</button>}
        </>
      )}
      {board?.yesterday && (
        <div className="champion">
          <p>
            <small>
              {text.champion} · {formatNumber(board.yesterday.score)}
            </small>
            <strong>👑 {board.yesterday.name}</strong>
          </p>
          {board.yesterday.best && (
            <button aria-label={text.watchChampion(board.yesterday.name)} onClick={() => watch(board.yesterday!)}>
              {text.watch}
            </button>
          )}
        </div>
      )}
      {board && board.top.length > 0 && (
        <ol>
          {board.top.map((entry, i) => (
            <Row key={entry.id} rank={String(i + 1)} name={entry.name} score={entry.score} own={joined && entry.id === id} checked={entry.checked === 1} />
          ))}
          {place && !place.exact && !trouble && <Row rank={`±${formatNumber(place.rank)}`} name={name!} score={best!} own />}
        </ol>
      )}
      {board?.leader?.best && <button onClick={() => watch(board.leader!)}>{text.watchLeader}</button>}
      {unwatchable && <p role="alert">{text.notWatchable}</p>}
      {removal !== undefined && <p role="status">{removal ? text.removed : text.notRemoved}</p>}
      {(renaming || nameRefused) && !!best && (
        <NameForm
          label={text.rename}
          button={text.save}
          current={name ?? undefined}
          refused={nameRefused}
          onName={(next) => {
            setRenaming(false)
            game.joinBoard(next)
          }}
        />
      )}
      <button className="primary" onClick={onBack}>
        {strings.back}
      </button>
      {joined && !renaming && (
        <div className="row">
          <button className="quiet" onClick={() => setRenaming(true)}>
            {text.rename}
          </button>
          <button className="quiet" disabled={busy} onClick={async () => setRemoval(await remove())}>
            {text.remove}
          </button>
        </div>
      )}
    </section>
  )
}

function Row({ rank, name, score, own, checked = false }: { rank: string; name: string; score: number; own: boolean; checked?: boolean }) {
  return (
    <li className={own ? 'own' : ''} aria-current={own || undefined}>
      <span>{rank}</span>
      <span>
        {name}
        {own && <small> ({text.you})</small>}
        {checked && (
          <span className="checked" role="img" aria-label={text.checked} title={text.checked}>
            {' ✓'}
          </span>
        )}
      </span>
      <span>{formatNumber(score)}</span>
    </li>
  )
}

interface NameProps {
  label: string
  button: string
  current?: string
  /** The server did not accept the last one. */
  refused: boolean
  onName: (name: string) => void
}

/** Starts with the last name used here, or a made-up one, so nobody has to type. */
export function NameForm({ label, button, current, refused, onName }: NameProps) {
  const [name, setName] = useState(() => {
    const known = current ?? loadName()
    return nameProblem(known) ? suggestName() : known
  })
  const [problem, setProblem] = useState<NameProblem | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const found = nameProblem(name)
    setProblem(found)
    if (found) return
    saveName(name)
    onName(name)
  }
  const shown = problem ?? (refused ? 'rude' : null)
  return (
    <form className="share join" onSubmit={submit}>
      <label htmlFor="board-name">{label}</label>
      <div className="share-row">
        <input
          id="board-name"
          value={name}
          maxLength={MAX_NAME}
          autoComplete="nickname"
          enterKeyHint="send"
          aria-describedby="board-name-note"
          aria-invalid={shown !== null}
          onChange={(e) => setName(e.target.value)}
        />
        <button>{button}</button>
      </div>
      <p id="board-name-note" role={shown ? 'alert' : undefined} className={shown ? 'problem' : ''}>
        {shown ? text.problem[shown] : text.privacy}
      </p>
    </form>
  )
}
