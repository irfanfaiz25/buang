import { useEffect, useRef, useState } from 'react'
import { prefersCalm } from './calm'

/** A number that runs up to its value. Starts at from, and shows smaller values at once. */
export function useCountUp(value: number, seconds: number, from = value): number {
  const [shown, setShown] = useState(from)
  const current = useRef(from)
  useEffect(() => {
    const start = current.current
    const show = (next: number) => {
      current.current = next
      setShown(next)
    }
    if (value <= start || prefersCalm()) return show(value)
    let frame = 0
    let began: number | undefined
    const step = (now: number) => {
      began ??= now
      const t = Math.min(1, (now - began) / 1000 / seconds)
      show(Math.round(start + (value - start) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, seconds])
  return shown
}
