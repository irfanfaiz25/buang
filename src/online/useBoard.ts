import { useCallback, useEffect, useRef, useState } from 'react'
import { count } from '../boot/stats'
import { standing, type Board, type Standing } from '../game/board'
import { mustSend, type ListEntry } from '../game/daily'
import type { Game } from '../game/game'
import { listOf, type ListKind } from '../game/lists'
import { ServerProblem, getBoard, getWeek, idOf, removeScore, sendScore } from './server'

/**
 * offline: the list could not be fetched
 * waiting: the score could not be sent yet, and will be later
 * the others: trying again does not help today
 */
export type Trouble = 'offline' | 'waiting' | 'closed' | 'full' | 'off' | 'outdated' | 'refused'

export interface BoardState {
  /** What this device has for the list. Null before it took part. */
  entry: ListEntry | null
  board?: Board
  /** Of this player, when they are on the list. */
  place?: Standing
  busy: boolean
  trouble?: Trouble
  /** The server did not allow the name. */
  nameRefused: boolean
  retry: () => void
  /** Goes on the list, or changes the name there. */
  join: (name: string) => void
  /** Resolves to false when it did not work. */
  remove: () => Promise<boolean>
}

const FINAL: readonly string[] = ['closed', 'full', 'off', 'outdated']

/**
 * One public list, while it is wanted: sends the player's best score once they chose to be there,
 * and fetches the list otherwise. Unwanted, it costs the server nothing.
 */
export function useBoard(game: Game, kind: ListKind, wanted: boolean): BoardState {
  const [latest, setBoard] = useState<Board>()
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState<Trouble>()
  const [nameRefused, setNameRefused] = useState(false)
  const [tries, setTries] = useState(0)
  const retry = useCallback(() => setTries((n) => n + 1), [])
  /** The list just came with another answer. */
  const fresh = useRef(false)

  const entry = game.entry(kind)
  const day = entry?.day ?? listOf(kind, game.now())
  const name = entry?.name ?? null
  const best = entry?.best ?? null
  const board = latest?.day === day ? latest : undefined

  // Only what makes a new request necessary. A score that was just sent does not.
  useEffect(() => {
    if (fresh.current || !wanted) {
      fresh.current = false
      return
    }
    const due = entry !== null && mustSend(entry)
    let left = false
    const work = async () => {
      setBusy(true)
      setTrouble(undefined)
      try {
        const next = due ? await send(game, entry) : await getBoard(day)
        // Once its score is sent, a screen may not want the list any more. Its answer still tells the place.
        if (due || !left) setBoard(next)
      } catch (error) {
        const reason = error instanceof ServerProblem ? error.reason : 'offline'
        if (due && reason === 'name') {
          setNameRefused(true)
          return game.leaveBoard(kind)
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
  }, [game, kind, day, name, best, wanted, tries])

  useEffect(() => {
    if (!wanted || (trouble !== 'waiting' && trouble !== 'offline')) return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [wanted, trouble, retry])

  const join = (next: string) => {
    if (name === null) count(kind === 'week' ? 'weekly_joined' : 'board_joined')
    game.joinBoard(kind, next)
  }

  const remove = async () => {
    if (!entry) return false
    try {
      const next = await removeScore(entry)
      fresh.current = true
      game.leaveBoard(kind)
      setBoard(next)
      return true
    } catch {
      return false
    }
  }

  const place = entry && board && !trouble && name !== null && best ? standing(board, idOf(entry.token), best) : undefined
  return { entry, board, place, busy, trouble, nameRefused, retry, join, remove }
}

async function send(game: Game, entry: ListEntry): Promise<Board> {
  // The list of the week knows a device only once it joins.
  const due = entry.token ? entry : game.enterWeek(await getWeek())
  const board = await sendScore(due)
  // Also when this screen is gone: the server has it.
  game.markSent(due.day, due.best ?? 0)
  return board
}
