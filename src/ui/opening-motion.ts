import { clamp } from '../game/config'

/** What the opening shows at one moment. Every number runs from 0 to 1. */
export interface OpeningMotion {
  /** How far the hands with the sheet have come up from below the screen. */
  rise: number
  /** How far the sheet has been crumpled into a ball. */
  crumple: number
  /** Extra force while the hands press the ball. */
  press: number
  /** How far the left hand has gone. */
  leave: number
  /** The sheet has become the paper ball the player throws. */
  ball: boolean
}

export const OPENING_SECONDS = 1.9
/** Moments at which the paper crackles, in seconds. */
export const CRACKLES = [0.8, 0.95, 1.1, 1.28, 1.42]

const PRESSES = [1.3, 1.46]
const PRESS_LENGTH = 0.09

const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Two hands lift a sheet of paper, crumple it, and the right one keeps the ball.
 * It ends exactly as the hand looks during play, so play continues without a jump.
 */
export function openingMotion(seconds: number): OpeningMotion {
  return {
    rise: smooth(0, 0.4, seconds),
    crumple: smooth(0.72, 1.28, seconds),
    press: Math.max(...PRESSES.map((at) => Math.max(0, 1 - Math.abs(seconds - at) / PRESS_LENGTH))),
    leave: smooth(1.5, OPENING_SECONDS, seconds),
    ball: seconds >= PRESSES[0],
  }
}

/** Crackles heard between two moments. */
export const cracklesBetween = (from: number, to: number) => CRACKLES.filter((at) => at > from && at <= to).length
