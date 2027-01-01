import RAPIER from '@dimforge/rapier3d-compat'
import { createRoot } from 'react-dom/client'
import { loadSounds } from './audio/sound'
import { readHash } from './game/challenge-link'
import { Game } from './game/game'
import { App } from './ui/App'
import { AssetsProvider, loadAssets } from './ui/assets'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { Logo } from './ui/Logo'
import { strings } from './ui/strings'
import './ui/style.css'

const root = createRoot(document.getElementById('root')!)
root.render(<Notice text={strings.loading} />)

function Notice({ text }: { text: string }) {
  return (
    <div className="notice">
      <Logo />
      <p>{text}</p>
    </div>
  )
}

Promise.all([loadAssets(), RAPIER.init()])
  .then(([assets]) => {
    // After the pictures, and without waiting: the game also works while sounds are still loading.
    void loadSounds()
    const link = readHash(location.hash)
    const game = new Game(link.type === 'challenge' ? link.challenge : null)
    root.render(
      <ErrorBoundary>
        <AssetsProvider value={assets}>
          <App game={game} />
        </AssetsProvider>
      </ErrorBoundary>,
    )
  })
  .catch((error) => {
    console.error(error)
    root.render(<Notice text={strings.failed} />)
  })
