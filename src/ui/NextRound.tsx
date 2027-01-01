import { useCallback, useEffect, useState } from 'react'
import { untilNextRound } from '../game/daily'
import type { Game } from '../game/game'
import { strings } from './strings'

/** Counts down, and with leave opens the new day when it begins. */
export function NextRound({ game, leave }: { game: Game; leave: boolean }) {
  const [left, setLeft] = useState(() => untilNextRound(game.now()))
  const onNextDay = useCallback(() => {
    if (leave) void game.openDaily()
  }, [game, leave])
  useEffect(() => {
    let before = Infinity
    const timer = setInterval(() => {
      const now = untilNextRound(game.now())
      // It jumps back up when a new day begins.
      if (now > before) onNextDay()
      before = now
      setLeft(now)
    }, 1000)
    return () => clearInterval(timer)
  }, [game, onNextDay])
  return (
    <p className="next-round">
      {strings.daily.next} <strong>{strings.daily.clock(left)}</strong>
    </p>
  )
}
