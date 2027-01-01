import { clamp } from '../game/config'

/** What the hand does at one moment. Every value runs from 0 to 1. */
export interface HandMotion {
  /** Still showing the hand that just threw, not yet the one with the next item. */
  throwing: boolean
  /** How far the fingers have let go. */
  open: number
  /** How far the arm has swung forward. */
  swing: number
  /** How far the hand is below the screen. */
  away: number
}

/** Fraction of the wait for the next item in which the hand finishes the throw and leaves. */
const LEAVE = 0.55

const HOLDING: HandMotion = { throwing: false, open: 0, swing: 0, away: 0 }

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Throwing itself happens at once; the hand only follows. It runs on the wait before the next
 * item (cooldown, 1 to 0), so it is always back in time for the next throw.
 */
export function handMotion(cooldown: number): HandMotion {
  if (cooldown <= 0) return HOLDING
  const passed = 1 - cooldown
  if (passed < LEAVE) {
    const t = passed / LEAVE
    return { throwing: true, open: smooth(0, 0.3, t), swing: 1 - (1 - Math.min(1, t / 0.6)) ** 2, away: smooth(0.42, 1, t) }
  }
  const t = (passed - LEAVE) / (1 - LEAVE)
  return { throwing: false, open: 0, swing: 0, away: (1 - t) ** 2 }
}
