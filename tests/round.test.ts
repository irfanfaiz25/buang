import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { ITEMS, ROUND, STEP, THROW, type BinSpot, type ItemKind } from '../src/game/config'
import { toThrow } from '../src/game/gesture'
import { Replay, findBestThrow, replays } from '../src/game/replay'
import { Round, type RoundEvent } from '../src/game/round'
import { aimAt, idealFlick, run } from './helpers'

const flicks = new Map<string, number>()

beforeAll(async () => {
  await RAPIER.init()
  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    for (const spot of ['near', 'middle', 'far'] as BinSpot[]) flicks.set(kind + spot, idealFlick(kind, spot, 1)!)
  }
}, 60000)

const aimed = (kind: ItemKind, spot: BinSpot) =>
  toThrow({ speed: flicks.get(kind + spot)!, angle: aimAt(spot) / THROW.yawScale, curve: 0 }, 1, 0)

/** Plays a whole round, throwing every `gap` seconds. */
function play(seed: number, gap = 1) {
  const round = new Round(seed)
  const events: RoundEvent[] = []
  round.throwItem(aimed(round.item, round.sim.spot))
  for (let tick = 1; round.phase !== 'done' && tick < 60 * 60; tick++) {
    events.push(...round.step())
    if (tick % Math.round(gap / STEP) === 0) round.throwItem(aimed(round.item, round.sim.spot))
  }
  return { round, events }
}
const count = (events: RoundEvent[], type: RoundEvent['type']) => events.filter((e) => e.type === type).length

describe('round', () => {
  it('waits for the first throw', () => {
    const round = new Round(1)
    for (let i = 0; i < 100; i++) expect(round.step()).toEqual([])
    expect(round.secondsLeft).toBe(ROUND.seconds)
    expect(round.phase).toBe('ready')
    round.dispose()
  })

  it('plays through to one final result', () => {
    const { round, events } = play(5)
    expect(round.phase).toBe('done')
    for (const type of ['knock', 'timeUp', 'done'] as const) expect(count(events, type)).toBe(1)
    expect(count(events, 'hit')).toBe(round.hits)
    expect(count(events, 'hit') + count(events, 'miss')).toBe(round.throws.length)
    expect(count(events, 'binMoved')).toBeGreaterThan(2)
    expect(round.score).toBe(round.throws.reduce((sum, t) => sum + (t.score?.points ?? 0), 0))
    expect(round.throwItem(aimed('paper', 'near'))).toBeNull()
    expect(round.step()).toEqual([])
    round.dispose()
  })

  it('gives the same round for the same seed and throws', () => {
    const [a, b] = [play(9, 0.6), play(9, 0.6)]
    expect(a.round.throws).toEqual(b.round.throws)
    expect(a.round.score).toBe(b.round.score)
    a.round.dispose()
    b.round.dispose()
  })

  it('settles every throw at the fastest pace, for many seeds', () => {
    for (let seed = 0; seed < 12; seed++) {
      const { round, events } = play(seed, 0.42)
      expect(round.phase).toBe('done')
      expect(count(events, 'hit') + count(events, 'miss')).toBe(round.throws.length)
      round.dispose()
    }
  })

  it('counts an item that is in the air when time runs out', () => {
    let lateHits = 0
    for (let seed = 0; seed < 10; seed++) {
      const round = new Round(seed)
      round.throwItem({ speed: 3, yaw: 1, spin: 0, squeeze: 1 })
      while (round.sim.tick < ROUND.seconds * 60 - 5) round.step()
      round.throwItem(aimed(round.item, 'near'))
      const events: RoundEvent[] = []
      while (round.phase !== 'done') events.push(...round.step())
      const [first, landed, last] = events.map((e) => e.type).filter((type) => type !== 'impact')
      expect([first, last]).toEqual(['timeUp', 'done'])
      // The fan may blow some of them off target.
      expect(['hit', 'miss']).toContain(landed)
      expect(round.score > 0).toBe(landed === 'hit')
      if (landed === 'hit') lateHits++
      round.dispose()
    }
    expect(lateHits).toBeGreaterThan(4)
  })

  it('blocks a second throw until the next item is ready', () => {
    const round = new Round(1)
    expect(round.throwItem(aimed('paper', 'near'))).not.toBeNull()
    expect(round.throwItem(aimed('paper', 'near'))).toBeNull()
    for (let i = 0; i < 24; i++) round.step()
    expect(round.canThrow).toBe(true)
    round.dispose()
  })

  it('resets the combo on a miss', () => {
    const round = new Round(1)
    round.throwItem(aimed(round.item, 'near'))
    for (let i = 0; i < 150; i++) round.step()
    expect(round.streak).toBe(1)
    round.throwItem({ speed: 3, yaw: 1.2, spin: 0, squeeze: 1 })
    for (let i = 0; i < 300; i++) round.step()
    expect(round.streak).toBe(0)
    round.dispose()
  })
})

describe('physics', () => {
  it('makes an unsqueezed can bounce further than a crushed one', () => {
    const throwAt = (squeeze: number) => {
      const r = run('can', { speed: 7, yaw: 0, spin: 0, squeeze, phase: 0 }, { spot: 'near', fan: false })
      return r.end.z
    }
    // Both hit the back wall; the bouncy one comes back further toward the player.
    expect(throwAt(0)).toBeGreaterThan(throwAt(1))
  })

  it('blows the bag most, paper a little, and the can hardly at all', () => {
    const drift = (kind: ItemKind) => {
      const x = (fan: boolean) =>
        run(kind, { speed: 5, yaw: 0, spin: 0, squeeze: 1, phase: 0 }, { spot: 'far', fan, tick: 90 }).end.x
      return x(true) - x(false)
    }
    const [bag, paper, can] = [drift('bag'), drift('paper'), drift('can')]
    console.log('fan drift (m):', { bag, paper, can })
    expect(bag).toBeGreaterThan(paper)
    expect(paper).toBeGreaterThan(can)
  })

  it('curves right with positive spin', () => {
    const x = (spin: number) =>
      run('paper', { speed: 5, yaw: 0.35, squeeze: 1, phase: 0, spin }, { spot: 'near', fan: false }).end.x
    expect(x(10)).toBeGreaterThan(x(-10))
  })
})

describe('replay', () => {
  it('shows the best throw the way it happened', () => {
    let faithful = 0
    let hits = 0
    for (let seed = 0; seed < 6; seed++) {
      const { round } = play(seed, 0.6)
      for (const record of round.throws.filter((t) => t.score)) {
        hits++
        if (replays(record)) faithful++
      }
      const best = findBestThrow(round.throws)!
      expect(best.score).toBeDefined()
      expect(replays(best)).toBe(true)
      round.dispose()
    }
    console.log(`replays that match: ${faithful}/${hits}`)
    expect(faithful / hits).toBeGreaterThan(0.8)
  }, 30000)

  it('loops without errors and handles a round without hits', () => {
    expect(findBestThrow([])).toBeNull()
    const { round } = play(2)
    const replay = new Replay(findBestThrow(round.throws)!)
    let hits = 0
    for (let i = 0; i < 1000; i++) hits += replay.step().filter((e) => e.type === 'hit').length
    expect(hits).toBeGreaterThan(2)
    replay.dispose()
    round.dispose()
  })
})
