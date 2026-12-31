import { expect, it } from 'vitest'
import { CRACKLES, OPENING_SECONDS, cracklesBetween, openingMotion } from '../src/ui/opening-motion'

const moments = Array.from({ length: 191 }, (_, i) => i / 100)

it('starts out of sight with a flat sheet', () => {
  expect(openingMotion(0)).toEqual({ rise: 0, crumple: 0, press: 0, leave: 0, ball: false })
})

it('ends exactly in the normal hold', () => {
  expect(openingMotion(OPENING_SECONDS)).toEqual({ rise: 1, crumple: 1, press: 0, leave: 1, ball: true })
})

it('shows the sheet for a moment before crumpling it', () => {
  const shown = moments.filter((t) => openingMotion(t).rise === 1 && openingMotion(t).crumple === 0)
  expect(shown.length).toBeGreaterThan(25)
})

it('never jumps', () => {
  moments.slice(1).forEach((t, i) => {
    const [a, b] = [openingMotion(moments[i]), openingMotion(t)]
    for (const key of ['rise', 'crumple', 'press', 'leave'] as const) expect(Math.abs(b[key] - a[key])).toBeLessThan(0.12)
  })
})

it('swaps the sheet for the ball only when fully crumpled, and before the left hand goes', () => {
  for (const t of moments) {
    const { ball, crumple, leave } = openingMotion(t)
    if (ball) expect(crumple).toBe(1)
    if (leave > 0) expect(ball).toBe(true)
  }
})

it('plays every crackle once, whatever the frame rate', () => {
  for (const frame of [1 / 120, 1 / 60, 0.1]) {
    let heard = 0
    for (let t = 0; t < OPENING_SECONDS; t += frame) heard += cracklesBetween(t, t + frame)
    expect(heard).toBe(CRACKLES.length)
  }
})
