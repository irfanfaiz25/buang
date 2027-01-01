import { createRoot } from 'react-dom/client'
import { startSound } from './audio/sound'
import type { Files } from './boot/files'
import { count } from './boot/stats'
import { readHash } from './game/challenge-link'
import { Game } from './game/game'
import { rehearse } from './game/replay'
import { loadBest } from './game/storage'
import { getRound, sendUnsent } from './online/daily-client'
import { App } from './ui/App'
import { AssetsProvider, unpackAssets } from './ui/assets'
import { ErrorBoundary } from './ui/ErrorBoundary'
import './ui/styles/index.css'

/** Needs the physics engine to be ready. */
export async function startGame(files: Files, { onReady, onFail }: { onReady: () => void; onFail: () => void }) {
  const assets = await unpackAssets(files)
  // After the pictures, and without waiting: the game also works while sounds are still loading.
  startSound()
  rehearse()
  const link = readHash(location.hash)
  const game = new Game(link.type === 'challenge' ? link.challenge : null, getRound)
  if (link.type === 'daily') void game.openDaily()
  else void sendUnsent()
  if (loadBest() > 0) count('came_back')
  if (link.type === 'challenge') count('invited')
  countRounds(game)
  createRoot(document.getElementById('root')!).render(
    <ErrorBoundary onFail={onFail}>
      <AssetsProvider value={assets}>
        <App game={game} onReady={onReady} />
      </AssetsProvider>
    </ErrorBoundary>,
  )
}

function countRounds(game: Game) {
  let before = game.getView().screen
  game.subscribe(() => {
    const { screen, phase } = game.getView()
    if (phase === 'playing') count('played')
    if (screen === 'result' && before !== 'result') count('rounds')
    before = screen
  })
}
