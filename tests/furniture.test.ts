import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { BIN, BIN_SPOTS, DOOR, FAN, FURNITURE, HAND, ROOM, STEP, THROW, type ItemKind } from '../src/game/config'
import { furnitureParts, heightBelow } from '../src/game/furniture'
import { Sim, type Item, type SimEvent } from '../src/game/sim'

beforeAll(() => RAPIER.init())

/** Drops an item from a point with a push, and follows it until it is judged. */
function drop(kind: ItemKind, from: { x: number; y: number; z: number }, push = { x: 0, y: 0, z: 0 }) {
  const sim = new Sim({ spot: 'near', fan: false })
  const item: Item = sim.throwItem(kind, { speed: 3, yaw: 0, spin: 0, squeeze: 1, phase: 0 })
  item.body.setTranslation(from, true)
  item.body.setLinvel(push, true)
  item.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  const events: SimEvent[] = []
  let seconds = 0
  for (; seconds < 6 && item.state === 'flying'; seconds += STEP) events.push(...sim.step())
  const result = { state: item.state, bounces: item.bounces, seconds, end: { ...item.body.translation() } }
  sim.dispose()
  const surfaces = events.flatMap((e) => (e.type === 'impact' ? [e.surface] : []))
  return { ...result, surfaces }
}

const center = ([from, to]: readonly [number, number]) => (from + to) / 2

describe('furniture layout', () => {
  it('stays inside the room', () => {
    for (const { x, y, z } of furnitureParts) {
      expect(x[0]).toBeGreaterThanOrEqual(-ROOM.halfWidth)
      expect(x[1]).toBeLessThanOrEqual(ROOM.halfWidth)
      expect(y[0]).toBeGreaterThanOrEqual(0)
      expect(z[0]).toBeGreaterThanOrEqual(ROOM.back)
      expect(z[1]).toBeLessThanOrEqual(ROOM.front)
    }
  })

  it('leaves room around every bin position and the fan', () => {
    for (const { x, z } of furnitureParts) {
      const gap = (px: number, pz: number) =>
        Math.hypot(Math.max(x[0] - px, 0, px - x[1]), Math.max(z[0] - pz, 0, pz - z[1]))
      for (const spot of Object.values(BIN_SPOTS)) expect(gap(spot.x, spot.z)).toBeGreaterThan(BIN.topRadius + 0.12)
      expect(gap(FAN.x, FAN.z)).toBeGreaterThan(0.3)
    }
  })

  it('never blocks a straight throw at the bin', () => {
    for (const { x: tx, z: tz } of Object.values(BIN_SPOTS)) {
      for (let t = 0; t <= 1; t += 0.02) {
        const px = HAND.x + (tx - HAND.x) * t
        const pz = HAND.z + (tz - HAND.z) * t
        for (const { x, z } of furnitureParts) {
          const inside = px > x[0] - 0.1 && px < x[1] + 0.1 && pz > z[0] - 0.1 && pz < z[1] + 0.1
          expect(inside).toBe(false)
        }
      }
    }
    expect(THROW.elevation).toBeGreaterThan(0)
  })

  it('keeps the door clear', () => {
    const wardrobe = FURNITURE.wardrobe.parts.body
    expect(wardrobe.x[1]).toBeLessThan(DOOR.x[0])
    expect(DOOR.height).toBeLessThan(ROOM.height)
  })
})

describe('furniture physics', () => {
  const bed = FURNITURE.mattress.parts.base
  const desk = FURNITURE.desk.parts.top
  const wardrobe = FURNITURE.wardrobe.parts.body

  it.each(['paper', 'can', 'bag'] as const)('%s lands softly on the mattress and counts as a miss', (kind) => {
    const { state, seconds, surfaces, end } = drop(kind, { x: center(bed.x), y: 1.2, z: -2.4 })
    expect(state).toBe('missed')
    expect(seconds).toBeLessThan(1.5)
    expect(surfaces[0]).toBe('soft')
    // No bouncing around: one landing, and it stays there.
    expect(surfaces.length).toBeLessThanOrEqual(2)
    expect(end.y).toBeGreaterThan(bed.y[1])
  })

  it('is judged soon after landing on the desk or the wardrobe', () => {
    for (const box of [desk, wardrobe]) {
      const { state, seconds } = drop('paper', { x: center(box.x), y: box.y[1] + 0.4, z: center(box.z) })
      expect(state).toBe('missed')
      expect(seconds).toBeLessThan(1.5)
    }
  })

  it('bounces off the front of the wardrobe, which counts for the score', () => {
    const { bounces, surfaces } = drop('can', { x: -0.6, y: 1.2, z: center(wardrobe.z) }, { x: -5, y: 1, z: 0 })
    expect(surfaces[0]).toBe('furniture')
    expect(bounces).toBeGreaterThanOrEqual(1)
  })

  it('drops down after hitting the clothes on the door', () => {
    const { surfaces, end } = drop('can', { x: -0.65, y: 1.3, z: -3.8 }, { x: 0, y: 1, z: -5 })
    expect(surfaces[0]).toBe('soft')
    expect(end.y).toBeLessThan(0.1)
    expect(end.z).toBeLessThan(-4)
  })

  it('lets items pass under the desk', () => {
    const { surfaces } = drop('paper', { x: center(desk.x), y: 0.15, z: -3.9 }, { x: 0, y: 0.5, z: -4 })
    expect(surfaces).not.toContain('furniture')
  })
})

it('knows what lies below an item', () => {
  const { base, pillow } = FURNITURE.mattress.parts
  expect(heightBelow(0, 1, -2)).toBe(0)
  expect(heightBelow(center(base.x), 1, -2)).toBe(base.y[1])
  expect(heightBelow(center(pillow.x), 1, center(pillow.z))).toBe(pillow.y[1])
  // Under the desk top, not on it.
  expect(heightBelow(center(FURNITURE.desk.parts.top.x), 0.3, -4.4)).toBe(0)
})
