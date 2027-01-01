import type { Champion } from '../game/board'
import { formatNumber, strings } from './strings'

/** While the best throw of somebody on the list plays. */
export function Watching({ champion: { name, score }, onBack }: { champion: Champion; onBack: () => void }) {
  return (
    <>
      <div className="banner high">
        <span>{strings.rivalReplay(name)}</span>
      </div>
      <section className="screen" aria-label={strings.rivalReplay(name)}>
        <div className="dock">
          <p className="pill">{strings.board.total(formatNumber(score))}</p>
          <button className="primary" autoFocus onClick={onBack}>
            {strings.back}
          </button>
        </div>
      </section>
    </>
  )
}
