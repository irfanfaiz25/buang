import { useEffect, useState } from 'react'
import { readHash } from '../game/challenge-link'
import type { Game } from '../game/game'

/** Removes the challenge from the address, so a reload does not bring it back. */
const clearHash = () => history.replaceState(null, '', location.pathname + location.search)

/** Keeps the game in step with the challenge in the address. */
export function useChallengeLink(game: Game) {
  const [invalid, setInvalid] = useState(() => readHash(location.hash).type === 'invalid')

  useEffect(() => {
    // Opening another link while the game is open changes the hash without reloading.
    const onChange = () => {
      const link = readHash(location.hash)
      setInvalid(link.type === 'invalid')
      if (link.type === 'daily') void game.openDaily()
      else if (link.type !== 'none') game.open(link.type === 'challenge' ? link.challenge : null)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [game])

  const leave = () => {
    clearHash()
    game.open(null)
  }
  return { invalid, leave }
}
