import { statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import places from '../src/assets/sounds.json'
import { loudness } from '../src/audio/sound'
import { findShift, pickOther } from '../src/audio/sprite'
import { ITEMS } from '../src/game/config'

describe('findShift', () => {
  const file = (click: number, value = 0.8) => {
    const data = new Float32Array(44100)
    data.fill(value, Math.round(click * 44100), Math.round(click * 44100) + 44)
    return { sampleRate: 44100, data }
  }
  it('measures the silence MP3 adds at the start', () => {
    expect(findShift(file(0.05), 0.05)).toBeCloseTo(0, 3)
    expect(findShift(file(0.0751), 0.05)).toBeCloseTo(0.0251, 3)
  })
  it('ignores louder sounds after the mark', () => {
    const later = file(0.05, 0.4)
    later.data.fill(1, 10000, 20000)
    expect(findShift(later, 0.05)).toBeCloseTo(0, 3)
  })
  it('refuses a file without the mark', () => {
    expect(() => findShift({ sampleRate: 44100, data: new Float32Array(44100) }, 0.05)).toThrow()
  })
})

it('never plays the same version twice in a row', () => {
  let last: number | undefined
  const seen = new Set<number>()
  for (let i = 0; i < 200; i++) {
    const pick = pickOther(4, last)
    expect(pick).not.toBe(last)
    seen.add(pick)
    last = pick
  }
  expect([...seen].sort()).toEqual([0, 1, 2, 3])
  expect(pickOther(1, 0)).toBe(0)
})

it('is louder when faster and closer', () => {
  expect(loudness(6, 2)).toBeGreaterThan(loudness(3, 2))
  expect(loudness(6, 1)).toBeGreaterThan(loudness(6, 4))
  expect(loudness(0, 1)).toBe(0)
  expect(loudness(100, 0)).toBe(1)
})

/** If this fails, run `npm run sound`. */
it('has several versions of every item sound, none overlapping', () => {
  const clips: Record<string, number[][]> = places.clips
  for (const kind of Object.keys(ITEMS)) {
    for (const name of [`squeeze-${kind}`, `land-${kind}`]) expect(clips[name].length).toBeGreaterThanOrEqual(3)
  }
  const all = Object.values(clips).flat().sort((a, b) => a[0] - b[0])
  all.slice(1).forEach(([start], i) => expect(start).toBeGreaterThan(all[i][0] + all[i][1] + 0.1))
})

it('keeps the sounds small', () => {
  const size = ['sounds.mp3', 'street.mp3', 'fan.mp3'].reduce((sum, name) => sum + statSync(new URL(`../src/assets/${name}`, import.meta.url)).size, 0)
  expect(size).toBeLessThan(600 * 1024)
})
