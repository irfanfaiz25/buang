import { useState } from 'react'
import type { BoardEntry, Champion } from '../game/board'
import type { Game } from '../game/game'
import type { ListKind } from '../game/lists'
import { idOf } from '../online/server'
import type { BoardState } from '../online/useBoard'
import type { Boards } from '../online/useBoards'
import { Action } from './Action'
import { BUTTER, LILAC, RED } from './colors'
import { icons } from './icons'
import { NameForm } from './NameForm'
import { Reload } from './Reload'
import { Medal } from './stickers/shapes'
import { formatNumber, strings } from './strings'

const text = strings.board
const MEDALS = [RED, BUTTER, LILAC]
const KINDS: ListKind[] = ['day', 'week']

interface Props {
  game: Game
  boards: Boards
  kind: ListKind
}

/** A public list stuck on the room: three medals, and strips for the others. */
export function BoardPanel({ game, boards, kind }: Props) {
  return (
    <section className="screen board" aria-labelledby="board-title">
      <h1 id="board-title" className="out">
        {text.title}
      </h1>
      <div className="tabs">
        {KINDS.map((each) => (
          <button key={each} aria-pressed={each === kind} onClick={() => boards.show(each)}>
            {text.tabs[each]}
          </button>
        ))}
      </div>
      {/* Nothing typed or said about one list belongs to the other. */}
      <List key={kind} game={game} kind={kind} online={boards[kind]} onBack={boards.close} />
    </section>
  )
}

function List({ game, kind, online, onBack }: { game: Game; kind: ListKind; online: BoardState; onBack: () => void }) {
  const { entry, board, place, busy, trouble, nameRefused, retry, join, remove } = online
  const [renaming, setRenaming] = useState(false)
  const [removal, setRemoval] = useState<boolean>()
  const [unwatchable, setUnwatchable] = useState(false)
  const watch = (champion: Champion) => setUnwatchable(!game.watch(champion))
  const { name, best } = entry ?? { name: null, best: null }
  const joined = name !== null && !!best
  const id = idOf(entry?.token ?? '')
  const isOwn = (other: BoardEntry) => joined && other.id === id
  const top = board?.top ?? []

  return (
    <>
      <div className="scroll">
        <p className="pill">{kind === 'week' ? text.about.week : text.about.day(game.today().number)}</p>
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
        {board?.previous && <Previous champion={board.previous} title={text.champion[kind]} onWatch={watch} />}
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
        {(top.length > MEDALS.length || (place && !place.exact)) && (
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
            {place && !place.exact && (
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
        {board && <p className="pill">{board.players > 0 ? text.players(board.players, kind) : text.empty}</p>}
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
              join(next)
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
    </>
  )
}

function Previous({ champion, title, onWatch }: { champion: Champion; title: string; onWatch: (champion: Champion) => void }) {
  return (
    <div className="previous">
      {icons.crown}
      <p>
        <small>
          {title}, {formatNumber(champion.score)}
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
