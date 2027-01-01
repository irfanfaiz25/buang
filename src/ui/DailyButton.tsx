import type { Game } from '../game/game'
import { strings } from './strings'

const text = strings.daily

/** Hangs under the title and opens today's challenge. */
export function DailyButton({ game }: { game: Game }) {
  const { number, left } = game.today()
  return (
    <button className="tag" onClick={() => void game.openDaily()}>
      <span className="hole" />
      <span>{text.name}</span>
      <span className="number">{number}</span>
      <span className="chip">{left > 0 ? text.left(left) : text.seeResult}</span>
    </button>
  )
}
