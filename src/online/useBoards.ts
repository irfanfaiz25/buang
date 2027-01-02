import { useEffect, useState } from 'react'
import { count } from '../boot/stats'
import { mustSend } from '../game/daily'
import type { Game, View } from '../game/game'
import type { ListKind } from '../game/lists'
import { useBoard, type BoardState } from './useBoard'

export interface Boards extends Record<ListKind, BoardState> {
  /** The list on the screen, if any. */
  open: ListKind | null
  show: (kind: ListKind) => void
  close: () => void
}

/** Both public lists. They live above the screens, so that only one place ever sends a score. */
export function useBoards(game: Game, view: View): Boards {
  const [open, setOpen] = useState<ListKind | null>(null)
  const { screen, daily, rival } = view
  useEffect(() => setOpen(null), [screen])

  const week = game.entry('week')
  const afterDaily = daily !== undefined && screen !== 'play' && daily.name !== null
  // Most normal rounds do not beat the best of the week, and then there is nothing to ask.
  const afterRound = screen === 'result' && !daily && !rival && week !== null && mustSend(week)
  return {
    open,
    show: (kind) => {
      count('board_opened')
      setOpen(kind)
    },
    close: () => setOpen(null),
    day: useBoard(game, 'day', open === 'day' || afterDaily),
    week: useBoard(game, 'week', open === 'week' || afterRound),
  }
}
