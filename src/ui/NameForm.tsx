import { useState, type FormEvent } from 'react'
import { MAX_NAME, nameProblem, suggestName, type NameProblem } from '../game/names'
import { loadName, saveName } from '../game/storage'
import { strings } from './strings'

const text = strings.board

interface Props {
  label: string
  button: string
  current?: string
  /** The server did not accept the last one. */
  refused: boolean
  onName: (name: string) => void
}

/** Starts with the last name used here, or a made-up one, so nobody has to type. */
export function NameForm({ label, button, current, refused, onName }: Props) {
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
    <form className="card" onSubmit={submit}>
      <label htmlFor="board-name">{label}</label>
      <div className="field">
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
      <p id="board-name-note" role={shown ? 'alert' : undefined} className={shown ? 'problem' : 'small'}>
        {shown ? text.problem[shown] : text.privacy}
      </p>
    </form>
  )
}
