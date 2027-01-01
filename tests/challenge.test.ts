import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { fromBase32, toBase32 } from '../src/game/base32'
import { cleanName, outcomeOf, toRecord, toShared, type Challenge } from '../src/game/challenge'
import { challengeUrl, decodeChallenge, encodeChallenge, readHash } from '../src/game/challenge-link'
import { createRandom } from '../src/game/random'
import { findBestThrow, landsHere } from '../src/game/replay'
import { Round } from '../src/game/round'
import type { BinSpot, ItemKind } from '../src/game/config'
import { run } from './helpers'

beforeAll(() => RAPIER.init())

const sample: Challenge = {
  seed: 4123456789,
  name: 'Budi 🗑️',
  score: 2270,
  best: { index: 7, tick: 1234, spot: 'far', input: { speed: 6.123, yaw: -0.1234, spin: -3.21, squeeze: 0.875 } },
}

/** Plays a round with rough throws until something goes in. */
function playRound(seed: number) {
  const round = new Round(seed)
  const random = createRandom(seed)
  const input = () => ({ speed: 3.4 + random() * 0.3, yaw: -0.17 + (random() - 0.5) * 0.05, spin: 0, squeeze: 1 })
  round.throwItem(input())
  while (round.phase !== 'done') {
    round.step()
    if (round.canThrow) round.throwItem(input())
  }
  return round
}

describe('link', () => {
  it('carries a challenge without loss', () => {
    expect(decodeChallenge(encodeChallenge(sample))).toEqual(sample)
    const bare: Challenge = { seed: 0, name: '', score: 100, best: null }
    expect(decodeChallenge(encodeChallenge(bare))).toEqual(bare)
  })

  it('reads the challenge from an address', () => {
    const url = challengeUrl(sample, { origin: 'https://example.com', pathname: '/play/' })
    expect(url).toMatch(/^https:\/\/example\.com\/play\/#c=[0-9a-z]+$/)
    expect(url.length).toBeLessThan(140)
    expect(readHash(new URL(url).hash)).toEqual({ type: 'challenge', challenge: sample })
    expect(readHash('')).toEqual({ type: 'none' })
    expect(readHash('#other')).toEqual({ type: 'none' })
    expect(readHash('#c=')).toEqual({ type: 'invalid' })
  })

  it('rejects cut, changed and random codes without crashing', () => {
    const code = encodeChallenge(sample)
    for (let i = 0; i < code.length; i++) expect(decodeChallenge(code.slice(0, i))).toBeNull()
    for (let i = 0; i < code.length; i++) {
      const other = code[i] === '7' ? '8' : '7'
      expect(decodeChallenge(code.slice(0, i) + other + code.slice(i + 1))).toBeNull()
    }
    const random = createRandom(1)
    for (let i = 0; i < 2000; i++) {
      const junk = String.fromCharCode(...Array.from({ length: Math.floor(random() * 80) }, () => 33 + Math.floor(random() * 90)))
      expect(decodeChallenge(junk)).toBeNull()
    }
    expect(decodeChallenge('7'.repeat(100000))).toBeNull()
  })

  it('rejects impossible throws even when the checksum fits', () => {
    const change = (input: Partial<NonNullable<Challenge['best']>['input']>, rest = {}) =>
      decodeChallenge(encodeChallenge({ ...sample, best: { ...sample.best!, ...rest, input: { ...sample.best!.input, ...input } } }))
    expect(change({})).not.toBeNull()
    expect(change({ speed: 60 })).toBeNull()
    expect(change({ yaw: 3 })).toBeNull()
    expect(change({ squeeze: 2 })).toBeNull()
    expect(change({}, { tick: 60000 })).toBeNull()
    expect(change({}, { index: 60000 })).toBeNull()
  })
})

describe('base32', () => {
  it('round-trips every length', () => {
    const random = createRandom(3)
    for (let n = 0; n < 60; n++) {
      const bytes = Uint8Array.from({ length: n }, () => Math.floor(random() * 256))
      expect(fromBase32(toBase32(bytes))).toEqual(bytes)
    }
  })
})

describe('names', () => {
  it('keeps normal names and removes what could break the page', () => {
    expect(cleanName('  Siti   Nur ')).toBe('Siti Nur')
    expect(cleanName('a\u202Eb\u200Bc\nd\u0000')).toBe('abc d')
    expect([...cleanName('😀'.repeat(40))]).toHaveLength(16)
    expect(cleanName('\u200B \n')).toBe('')
    // Kept as plain text. React shows it as text, never as HTML.
    expect(cleanName('<b>hai</b>')).toBe('<b>hai</b>')
  })
})

describe('challenge', () => {
  it('gives the friend the same round and the same best throw', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const mine = playRound(seed)
      const best = findBestThrow(mine.throws)!
      const link = encodeChallenge({ seed, name: 'A', score: mine.score, best: toShared(best) })
      const received = decodeChallenge(link)!
      const { score: _, ...thrown } = best
      expect(toRecord(received)).toEqual(thrown)
      expect(landsHere(toRecord(received)!)).toBe(true)
      const theirs = playRound(received.seed)
      expect(theirs.score).toBe(mine.score)
      mine.dispose()
      theirs.dispose()
    }
    // Ten whole rounds: slow while the computer is busy with something else.
  }, 20_000)

  it('refuses links from before the furniture', () => {
    expect(readHash('#c=0400000500009c01001g0j001rgfjhr0001yggknchmxdt0').type).toBe('invalid')
  })

  it('refuses links from before the ibu kos came in', () => {
    expect(readHash('#c=0800000500005jr100100c001nhfk2g0001yggknchmsavg').type).toBe('invalid')
  })

  it('decides the winner', () => {
    expect([outcomeOf(3, 2), outcomeOf(2, 3), outcomeOf(2, 2)]).toEqual(['win', 'lose', 'tie'])
  })
})

/**
 * Links already sent must keep playing the same way. If this fails because of an intended
 * change to items, physics, the round plan or the format: raise CHALLENGE_VERSION, then
 * update the values here.
 */
describe('golden', () => {
  it('plays old links the same way', () => {
    const round = playRound(5)
    const best = toShared(findBestThrow(round.throws)!)
    const code = encodeChallenge({ seed: 5, name: 'Budi', score: round.score, best })
    round.dispose()
    expect(code).toBe('0c00000500005jr100100c001nhfk2g0001yggknchmv0vr')

    const landings: string[] = []
    for (const kind of ['paper', 'can', 'bag'] as ItemKind[]) {
      for (const spot of ['near', 'middle', 'far'] as BinSpot[]) {
        for (const squeeze of [0, 0.5, 1]) {
          const input = { speed: 5, yaw: 0.05, spin: 4, squeeze, phase: 0.3 }
          const { end } = run(kind, input, { spot, tick: 200 })
          landings.push(`${end.x.toFixed(2)},${end.z.toFixed(2)}`)
        }
      }
    }
    expect(landings.join(' ')).toBe('0.55,-3.26 0.52,-3.55 0.50,-3.93 0.55,-3.26 0.49,-3.69 0.67,-3.64 0.55,-3.26 0.52,-3.55 0.51,-3.80 0.44,-3.96 0.51,-3.81 0.32,-4.32 0.44,-3.96 0.48,-3.70 -0.42,-4.09 0.45,-3.71 0.51,-3.81 -0.04,-4.01 0.24,-2.40 0.61,-2.67 0.51,-2.98 0.24,-2.40 0.61,-2.73 0.43,-3.06 0.24,-2.40 0.61,-2.67 0.51,-2.98')
  })
})
