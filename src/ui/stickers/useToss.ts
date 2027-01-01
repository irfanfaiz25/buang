import { useEffect, useRef, type PointerEvent } from 'react'
import { sound } from '../../audio/sound'

/** A tossed sticker loses most of its speed in this time (ms). */
const SLOWS_IN = 160
const BOUNCE = 0.7
/** A finger that rested this long before it lifted does not toss (ms). */
const RESTED = 80
/** px per ms */
const STOPS_BELOW = 0.02

/** Pointer handlers for something the player can pick up, move and toss. It bounces off the edges of the screen. */
export function useToss<T extends HTMLElement>() {
  const state = useRef({ x: 0, y: 0, vx: 0, vy: 0, fingerX: 0, fingerY: 0, at: 0, pointer: null as number | null, frame: 0 })
  useEffect(() => () => cancelAnimationFrame(state.current.frame), [])

  const put = (element: T) => {
    const { x, y } = state.current
    element.style.translate = `${x}px ${y}px`
    // Moves the shine of a hologram along.
    element.style.setProperty('--shine', `${x + y}px`)
  }

  const glide = (element: T) => {
    const s = state.current
    let before = performance.now()
    const step = (now: number) => {
      const ms = Math.min(50, Math.max(0, now - before))
      before = now
      const keep = Math.exp(-ms / SLOWS_IN)
      s.vx *= keep
      s.vy *= keep
      s.x += s.vx * ms
      s.y += s.vy * ms
      const { left, right, top, bottom } = element.getBoundingClientRect()
      if ((left < 0 && s.vx < 0) || (right > innerWidth && s.vx > 0)) s.vx *= -BOUNCE
      if ((top < 0 && s.vy < 0) || (bottom > innerHeight && s.vy > 0)) s.vy *= -BOUNCE
      put(element)
      if (Math.hypot(s.vx, s.vy) > STOPS_BELOW) s.frame = requestAnimationFrame(step)
    }
    s.frame = requestAnimationFrame(step)
  }

  const release = (e: PointerEvent<T>) => {
    const s = state.current
    if (e.pointerId !== s.pointer) return
    s.pointer = null
    e.currentTarget.classList.remove('held')
    sound.stick()
    if (e.timeStamp - s.at < RESTED) glide(e.currentTarget)
  }

  return {
    onPointerDown(e: PointerEvent<T>) {
      const s = state.current
      if (s.pointer !== null || e.button !== 0) return
      cancelAnimationFrame(s.frame)
      Object.assign(s, { pointer: e.pointerId, fingerX: e.clientX, fingerY: e.clientY, vx: 0, vy: 0, at: e.timeStamp })
      e.currentTarget.setPointerCapture(e.pointerId)
      e.currentTarget.classList.add('held')
      sound.peel()
    },
    onPointerMove(e: PointerEvent<T>) {
      const s = state.current
      if (e.pointerId !== s.pointer) return
      const ms = Math.max(4, Math.min(50, e.timeStamp - s.at))
      // Not movementX: phones do not agree on what it means for a finger.
      const [dx, dy] = [e.clientX - s.fingerX, e.clientY - s.fingerY]
      // Half of the speed before: single events are jumpy.
      s.vx = s.vx / 2 + dx / ms / 2
      s.vy = s.vy / 2 + dy / ms / 2
      s.x += dx
      s.y += dy
      Object.assign(s, { fingerX: e.clientX, fingerY: e.clientY, at: e.timeStamp })
      put(e.currentTarget)
    },
    onPointerUp: release,
    onPointerCancel: release,
  }
}
