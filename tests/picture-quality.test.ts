import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadPictureProof, savePictureProof } from '../src/game/storage'
import { PROOF, PictureQuality } from '../src/ui/picture-quality'

const SMOOTH = [16.7]
/** What the Galaxy A05 showed: 50 frames a second, one in five late. */
const STUTTER = [16.7, 16.7, 16.7, 16.7, 33.3]
const HELD_AT_30 = [33.3]

/** Plays a round where the pace depends on the picture. Returns whether it was ever light. */
function play(quality: PictureQuality, full: number[], light = full, seconds = 45) {
  let wasLight = false
  quality.startRound()
  for (let t = 0, i = 0; t < seconds * 1000; i++) {
    const pace = quality.light ? light : full
    const ms = pace[i % pace.length]
    quality.frame(ms)
    wasLight ||= quality.light
    t += ms
  }
  const atEnd = quality.light
  quality.endRound()
  return { wasLight, atEnd }
}

describe('picture quality', () => {
  let proof = 0
  const make = () => new PictureQuality(proof, (p) => (proof = p))
  beforeEach(() => {
    proof = 0
  })

  it('leaves a smooth device alone', () => {
    expect(play(make(), SMOOTH).wasLight).toBe(false)
    expect(proof).toBe(0)
  })

  it('helps a weak phone, and starts light once two rounds agreed', () => {
    const quality = make()
    expect(play(quality, STUTTER, SMOOTH).atEnd).toBe(true)
    expect(make().light).toBe(false)
    expect(play(quality, STUTTER, SMOOTH).atEnd).toBe(true)
    expect(proof).toBe(PROOF)
    expect(make().light).toBe(true)
  })

  it('accepts the smaller gain measured with antialiasing still on', () => {
    // 56 frames a second, about one in fifteen late.
    expect(play(make(), STUTTER, [...Array<number>(14).fill(16.7), 33.3]).atEnd).toBe(true)
  })

  it('helps a phone that is too slow for any frame to be in time', () => {
    expect(play(make(), [50], [36]).atEnd).toBe(true)
  })

  it('gives the full picture back when less does not help, and stops trying', () => {
    const quality = make()
    for (const tried of [true, true, false]) expect(play(quality, HELD_AT_30)).toEqual({ wasLight: tried, atEnd: false })
    expect(proof).toBe(0)
  })

  it('ignores single hitches and a short busy moment', () => {
    const quality = make()
    quality.startRound()
    const feed = (pace: number[], seconds: number) => {
      for (let t = 0, i = 0; t < seconds * 1000; t += pace[i++ % pace.length]) quality.frame(pace[i % pace.length])
    }
    feed(SMOOTH, 6)
    quality.frame(5000)
    feed(SMOOTH, 6)
    feed(STUTTER, 3)
    feed(SMOOTH, 20)
    expect(quality.light).toBe(false)
  })

  it('forgets one bad round after a good one', () => {
    const quality = make()
    play(quality, STUTTER, SMOOTH)
    expect(proof).toBe(1)
    expect(play(quality, SMOOTH).wasLight).toBe(false)
    expect(proof).toBe(0)
  })
})

describe('remembering', () => {
  it('lasts a week, and survives nonsense', () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
    const day = 24 * 60 * 60 * 1000
    expect(loadPictureProof()).toBe(0)
    savePictureProof(2, 1000)
    expect(loadPictureProof(1000 + 6 * day)).toBe(2)
    expect(loadPictureProof(1000 + 8 * day)).toBe(0)
    for (const key of kept.keys()) kept.set(key, 'x@y')
    expect(loadPictureProof()).toBe(0)
    vi.unstubAllGlobals()
  })
})
