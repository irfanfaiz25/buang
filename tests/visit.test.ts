import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { DOOR, ROOM, STEP, THROW, VISIT, toTicks } from '../src/game/config'
import { createPlan } from '../src/game/plan'
import { Round, type RoundEvent } from '../src/game/round'
import { inDoorway, seesThrow, visitPhase, type Visit } from '../src/game/visit'

beforeAll(() => RAPIER.init())

const plain: Visit = { knock: 100, looks: [{ from: 200, to: 400 }], rewardEnd: 700 }
const trick: Visit = { knock: 100, looks: [{ from: 200, to: 400 }, { from: 450, to: 500 }], rewardEnd: 800 }

describe('phases', () => {
  const phases = (visit: Visit, caughtAt = Infinity) => {
    const list: string[] = []
    for (let tick = 0; tick < 1000; tick++) {
      const phase = visitPhase(visit, tick, tick >= caughtAt)
      if (phase !== list[list.length - 1]) list.push(phase)
    }
    return list
  }
  it('come in order', () => {
    expect(phases(plain)).toEqual(['none', 'knock', 'watching', 'reward', 'none'])
    expect(phases(trick)).toEqual(['none', 'knock', 'watching', 'leaving', 'watching', 'reward', 'none'])
  })
  it('give no reward to a player who was caught', () => {
    expect(phases(plain, 300)).toEqual(['none', 'knock', 'watching', 'caught', 'none'])
    expect(phases(trick, 300)).toEqual(['none', 'knock', 'watching', 'caught', 'none'])
    expect(phases(trick, 470)).toEqual(['none', 'knock', 'watching', 'leaving', 'watching', 'caught', 'none'])
  })
})

it('forgives a throw right after the door opens, both times', () => {
  const grace = toTicks(VISIT.grace)
  for (const { from, to } of trick.looks) {
    expect(seesThrow(trick, from - 1)).toBe(false)
    expect(seesThrow(trick, from + grace - 1)).toBe(false)
    expect(seesThrow(trick, from + grace)).toBe(true)
    expect(seesThrow(trick, to - 1)).toBe(true)
    expect(seesThrow(trick, to)).toBe(false)
  }
})

it('knows where the doorway is', () => {
  const middle = (DOOR.x[0] + DOOR.x[1]) / 2
  expect(inDoorway({ x: middle, y: 1, z: ROOM.back + 0.05 })).toBe(true)
  expect(inDoorway({ x: middle, y: 1, z: ROOM.back + 1 })).toBe(false)
  expect(inDoorway({ x: middle, y: DOOR.height + 0.1, z: ROOM.back + 0.05 })).toBe(false)
  expect(inDoorway({ x: 1, y: 1, z: ROOM.back + 0.05 })).toBe(false)
})

describe('in a round', () => {
  const seed = 1
  const { knock, looks } = createPlan(seed).visit
  const gone = looks[looks.length - 1].to
  const lob = { speed: 3, yaw: 1, spin: 0, squeeze: 1 }
  /** The throw that goes into the near bin. */
  const good = { speed: 3.53, yaw: -0.17, spin: 0, squeeze: 1 }

  function start() {
    const round = new Round(seed)
    const events: RoundEvent[] = []
    round.throwItem(lob)
    const until = (tick: number) => {
      while (round.sim.tick < tick && round.phase !== 'done') events.push(...round.step())
    }
    const phases = () => events.flatMap((event) => (event.type === 'visit' ? [event.phase] : []))
    return { round, until, phases }
  }

  it('rewards a player who kept still', () => {
    const { round, until, phases } = start()
    until(gone + 10)
    expect(phases()).toEqual(['knock', 'watching', ...(looks.length > 1 ? ['leaving', 'watching'] : []), 'reward'])
    expect(round.visit).toBe('reward')
    until(Infinity)
    expect(phases().at(-1)).toBe('none')
    round.dispose()
  })

  it('catches a throw: no points wherever it lands, no combo, no reward', () => {
    let landedIn = 0
    for (let s = 1; s <= 12; s++) {
      const round = new Round(s)
      const visit = createPlan(s).visit
      round.throwItem(lob)
      while (round.sim.tick < visit.looks[0].from + toTicks(VISIT.grace) + 5) round.step()
      round.streak = 3
      const before = { score: round.score, hits: round.hits }
      const record = round.throwItem({ ...good, speed: 3.4 + s * 0.03 })!
      expect(record.seen).toBe(true)
      expect(round.streak).toBe(0)
      expect(round.visit).toBe('caught')
      const events: RoundEvent[] = []
      while (round.sim.tick < visit.looks[visit.looks.length - 1].to + 5) events.push(...round.step())
      expect(round).toMatchObject(before)
      expect(record.score).toBeUndefined()
      expect(events.filter((event) => event.type === 'visit').map((event) => event.phase)).toEqual(['caught', 'none'])
      if (round.sim.items.some((item) => item.state === 'hit')) landedIn++
      round.dispose()
    }
    expect(landedIn).toBeGreaterThan(0)
  })

  it('counts a throw that was in the air when the door opened', () => {
    const { round, until } = start()
    until(looks[0].from - 5)
    expect(round.throwItem(good)!.seen).toBeUndefined()
    until(looks[0].from + 60)
    expect(round.visit).toBe('watching')
    round.dispose()
  })

  it('doubles hits after she left', () => {
    let doubled = 0
    for (let s = 1; s <= 12; s++) {
      const round = new Round(s)
      const visit = createPlan(s).visit
      round.throwItem(lob)
      while (round.sim.tick < visit.looks[visit.looks.length - 1].to + 2) round.step()
      const record = round.throwItem({ ...good, speed: 3.4 + s * 0.03 })!
      while (round.visit === 'reward') round.step()
      if (record.score) {
        expect(record.score.reward).toBe(true)
        doubled++
      }
      round.dispose()
    }
    expect(doubled).toBeGreaterThan(0)
  })

  it('notices something that hits her', () => {
    const { round, until } = start()
    // Thrown hard at the door just before it opens.
    until(looks[0].from - Math.round(0.35 / STEP))
    expect(round.visit).toBe('knock')
    const record = round.throwItem({ speed: 7.4, yaw: -0.14, spin: 0, squeeze: 1 })!
    until(looks[0].from + Math.round(1.2 / STEP))
    expect(record.seen).toBeUndefined()
    expect(round.visit).toBe('caught')
    round.dispose()
  })

  it('feels every throw that reaches her, soft or hard', () => {
    for (const speed of [6.4, 6.8, 7.1, THROW.maxSpeed]) {
      const { round, until } = start()
      until(looks[0].from + toTicks(VISIT.grace) + 1)
      const events: RoundEvent[] = []
      const at = round.throwItem({ speed, yaw: -0.14, spin: 0, squeeze: 1 })!.tick
      while (round.sim.tick < at + toTicks(1.2)) events.push(...round.step())
      const wall = events.find((event) => event.type === 'impact' && event.surface !== 'floor')
      if (!wall) throw new Error(`Nothing was hit at ${speed} m/s`)
      expect(round.struckAt, `${speed} m/s`).toBeGreaterThan(at)
      expect(wall).toMatchObject({ surface: 'soft' })
      round.dispose()
    }
  })

  it('has nobody at the door before the knock', () => {
    const { round, until, phases } = start()
    until(knock - 1)
    expect(phases()).toEqual([])
    expect(round.visit).toBe('none')
    round.dispose()
  })
})
