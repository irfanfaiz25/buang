import { useRef, type PointerEvent } from 'react'
import type { Game } from '../game/game'
import type { Sample } from '../game/gesture'
import { unlockSound } from '../audio/sound'

const toSample = (e: { timeStamp: number; clientX: number; clientY: number }): Sample => ({
  t: e.timeStamp,
  x: e.clientX,
  y: e.clientY,
})

/** Pointer handlers for the play area. Follows one finger and ignores the others. */
export function useThrowGesture(game: Game) {
  const active = useRef<number | null>(null)
  const isActive = (e: PointerEvent) => e.pointerId === active.current

  const cancel = (e: PointerEvent) => {
    if (!isActive(e)) return
    active.current = null
    game.cancel()
  }

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (active.current !== null || e.button !== 0) return
      unlockSound()
      active.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      game.press(toSample(e))
    },
    onPointerMove(e: PointerEvent) {
      if (!isActive(e)) return
      // Browsers merge fast moves into one event; the originals give a truer flick.
      const all = e.nativeEvent.getCoalescedEvents?.() ?? []
      for (const event of all.length ? all : [e]) game.move(toSample(event))
    },
    onPointerUp(e: PointerEvent) {
      if (!isActive(e)) return
      active.current = null
      game.release(toSample(e))
    },
    onPointerCancel: cancel,
    onLostPointerCapture: cancel,
  }
}
