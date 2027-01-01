import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { sound } from '../audio/sound'
import { prefersCalm } from './calm'

/** Part of its width the finger has to travel before the strip comes off. */
const ENOUGH = 0.5
/** A finger that moved less than this was a tap (px). */
const TAP = 12
/** The strip flies off and the pouch drops, see styles/daily.css (ms). */
const OPENING = 620

/** Handlers for a strip that is torn off from left to right. A tap or the keyboard opens it too, a tear given up halfway does not. */
export function useTear(onOpen: () => void) {
  const [torn, setTorn] = useState(false)
  const from = useRef<number | null>(null)
  const far = useRef(0)
  const latest = useRef(onOpen)
  latest.current = onOpen

  useEffect(() => {
    if (!torn) return
    const timer = setTimeout(() => latest.current(), prefersCalm() ? 0 : OPENING)
    return () => clearTimeout(timer)
  }, [torn])

  const open = () => {
    if (torn) return
    sound.tear()
    setTorn(true)
  }
  const letGo = (e: PointerEvent<HTMLElement>) => {
    from.current = null
    e.currentTarget.style.transform = ''
  }

  const strip = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (from.current !== null || e.button !== 0) return
      from.current = e.clientX
      far.current = 0
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      if (from.current === null) return
      far.current = Math.max(far.current, e.clientX - from.current)
      const now = Math.max(0, e.clientX - from.current)
      e.currentTarget.style.transform = `rotate(${Math.min(16, now / 11)}deg) translateY(${-now / 14}px)`
      if (now > e.currentTarget.clientWidth * ENOUGH) {
        from.current = null
        open()
      }
    },
    onPointerUp: letGo,
    onPointerCancel(e: PointerEvent<HTMLElement>) {
      letGo(e)
      far.current = 0
    },
    onClick() {
      const tapped = far.current < TAP
      far.current = 0
      if (tapped) open()
    },
  }
  return { torn, strip }
}
