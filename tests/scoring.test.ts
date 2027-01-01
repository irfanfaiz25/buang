import { describe, expect, it } from 'vitest'
import { scoreHit, type HitFacts } from '../src/game/scoring'

const plain: HitFacts = { kind: 'paper', spot: 'near', bounces: 0, clean: false, streak: 0, reward: false }
const points = (change: Partial<HitFacts>) => scoreHit({ ...plain, ...change }).points

describe('scoring', () => {
  it('matches the example in the concept', () => {
    expect(points({ kind: 'can', bounces: 1, spot: 'middle', streak: 1 })).toBe(319)
  })
  it('scores each part', () => {
    expect(points({})).toBe(100)
    expect(points({ clean: true })).toBe(150)
    expect(points({ spot: 'far' })).toBe(150)
    expect(points({ reward: true })).toBe(200)
  })
  it('caps bounces and combo', () => {
    expect(points({ bounces: 9 })).toBe(250)
    expect(points({ streak: 4 })).toBe(300)
    expect(points({ streak: 50 })).toBe(300)
  })
  it('does not combine clean with bounce', () => {
    expect(points({ bounces: 1, clean: true })).toBe(150)
  })
})
