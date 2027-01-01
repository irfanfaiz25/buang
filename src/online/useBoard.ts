import { useCallback, useEffect, useRef, useState } from 'react'
import type { Board } from '../game/board'
import { mustSend } from '../game/daily'
import type { DailyView, Game } from '../game/game'
import { DailyProblem, getBoard, removeScore, sendScore } from './daily-client'

/**
 * offline: the list could not be fetched
 * waiting: the score could not be sent yet, and will be later
 * the others: trying again does not help today
 */
export type Trouble = 'offline' | 'waiting' | 'closed' | 'full' | 'off' | 'outdated' | 'refused'

export interface BoardState {
  board?: Board
  busy: boolean
  trouble?: Trouble
  /** The server did not allow the name. */
  nameRefused: boolean
  retry: () => void
  /** Resolves to false when it did not work. */
  remove: () => Promise<boolean>
}

const FINAL: readonly string[] = ['closed', 'full', 'off', 'outdated']

/**
 * Keeps the player's best score on the list once they chose to be there, and fetches the list for
 * them or when it is open. Others cost the server nothing.
 */
export function useBoard(game: Game, daily: DailyView, open: boolean): BoardState {
  const [board, setBoard] = useState<Board>()
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState<Trouble>()
  const [nameRefused, setNameRefused] = useState(false)
  const [tries, setTries] = useState(0)
  const retry = useCallback(() => setTries((n) => n + 1), [])
  /** The list just came with another answer. */
  const fresh = useRef(false)

  const { day, token, name, best, throws } = daily
  const due = mustSend(daily)
  const wanted = open || name !== null
  // Only what makes a new request necessary. A score that was just sent does not.
  useEffect(() => {
    if (fresh.current || !wanted) {
      fresh.current = false
      return
    }
    let left = false
    const work = async () => {
      setBusy(true)
      setTrouble(undefined)
      try {
        const next = due ? await sendScore({ ...daily }) : await getBoard(day)
        // Also when this screen is gone: the server has it.
        if (due) game.markSent(day, best ?? 0)
        if (!left) setBoard(next)
      } catch (error) {
        const reason = error instanceof DailyProblem ? error.reason : 'offline'
        if (due && reason === 'name') {
          setNameRefused(true)
          return game.leaveBoard()
        }
        if (left) return
        if (FINAL.includes(reason)) setTrouble(reason as Trouble)
        else if (reason === 'invalid' || reason === 'ticket') setTrouble('refused')
        else setTrouble(due ? 'waiting' : 'offline')
      } finally {
        if (!left) setBusy(false)
      }
    }
    if (name !== null) setNameRefused(false)
    void work()
    return () => {
      left = true
      setBusy(false)
    }
  }, [game, day, token, name, best, throws, wanted, tries])

  useEffect(() => {
    if (trouble !== 'waiting' && trouble !== 'offline') return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [trouble, retry])

  const remove = useCallback(async () => {
    try {
      const next = await removeScore(token)
      fresh.current = true
      game.leaveBoard()
      setBoard(next)
      return true
    } catch {
      return false
    }
  }, [game, token])

  return { board, busy, trouble, nameRefused, retry, remove }
}
