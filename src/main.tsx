import RAPIER from '@dimforge/rapier3d-compat'
import { createRoot } from 'react-dom/client'
import { readHash } from './game/challenge-link'
import { Game } from './game/game'
import { App } from './ui/App'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { strings } from './ui/strings'
import './ui/style.css'

const root = createRoot(document.getElementById('root')!)
root.render(<p className="hint">{strings.loading}</p>)

RAPIER.init()
  .then(() => {
    const link = readHash(location.hash)
    const game = new Game(link.type === 'challenge' ? link.challenge : null)
    root.render(
      <ErrorBoundary>
        <App game={game} />
      </ErrorBoundary>,
    )
  })
  .catch((error) => {
    console.error(error)
    root.render(<p className="hint">{strings.failed}</p>)
  })
