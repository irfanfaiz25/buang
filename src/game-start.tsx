import { createRoot } from 'react-dom/client'
import { startSound } from './audio/sound'
import type { Files } from './boot/files'
import { readHash } from './game/challenge-link'
import { Game } from './game/game'
import { App } from './ui/App'
import { AssetsProvider, unpackAssets } from './ui/assets'
import { ErrorBoundary } from './ui/ErrorBoundary'
import './ui/style.css'

/** Needs the physics engine to be ready. */
export async function startGame(files: Files, { onReady, onFail }: { onReady: () => void; onFail: () => void }) {
  const assets = await unpackAssets(files)
  // After the pictures, and without waiting: the game also works while sounds are still loading.
  startSound()
  const link = readHash(location.hash)
  const game = new Game(link.type === 'challenge' ? link.challenge : null)
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary onFail={onFail}>
      <AssetsProvider value={assets}>
        <App game={game} onReady={onReady} />
      </AssetsProvider>
    </ErrorBoundary>,
  )
}
