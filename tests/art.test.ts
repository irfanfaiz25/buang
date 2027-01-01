import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BIN, DOOR, FAN, FURNITURE, ITEMS, ROOM, SQUEEZE_STAGES, mix } from '../src/game/config'
import { ShaderLib } from 'three'
import { furnitureParts } from '../src/game/furniture'
import { FACE_SHAPES, PAGE_SHAPES } from '../src/ui/assets'
import { heldShade } from '../src/ui/scene/hand-material'
import { lightChunk, reflectionChunk } from '../src/ui/scene/room-material'

const file = (name: string) => new URL(`../src/assets/${name}`, import.meta.url)

interface Gltf {
  nodes: { name: string; mesh?: number; translation?: number[]; extras?: Record<string, unknown> }[]
  meshes: { extras?: Record<string, unknown>; primitives: { attributes: Record<string, number>; indices: number }[] }[]
  animations?: { name: string }[]
  accessors: { min?: number[]; max?: number[]; count: number }[]
}

/** Reads the JSON part of a GLB file. */
function readGlb(name: string): Gltf {
  const bytes = readFileSync(file(name))
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'))
}

function bounds(gltf: Gltf, name: string) {
  const node = gltf.nodes.find((n) => n.name === name)
  if (node?.mesh === undefined) throw new Error(`No mesh "${name}"`)
  const positions = gltf.meshes[node.mesh].primitives.map((p) => gltf.accessors[p.attributes.POSITION])
  const axis = [0, 1, 2]
  return {
    min: axis.map((i) => Math.min(...positions.map((p) => p.min![i]))),
    max: axis.map((i) => Math.max(...positions.map((p) => p.max![i]))),
  }
}

/** If these fail after changing sizes in config.ts, run `npm run art`. */
describe('models match the physics', () => {
  it('room', () => {
    const room = readGlb('room.glb')
    const floor = bounds(room, 'floor')
    expect(floor.min[0]).toBeCloseTo(-ROOM.halfWidth)
    expect(floor.max[0]).toBeCloseTo(ROOM.halfWidth)
    expect(floor.min[2]).toBeCloseTo(ROOM.back)
    expect(floor.max[1]).toBeCloseTo(0)
    expect(bounds(room, 'ceiling').min[1]).toBeCloseTo(ROOM.height)
    // Trash bounces off the flat wall, so the window may hardly stand out from it.
    expect(bounds(room, 'trim').max[2]).toBeLessThan(ROOM.back + 0.03)
    for (const name of ['floor', 'back', 'left', 'right', 'ceiling', 'trim', 'furniture', 'props', 'door', 'hallway']) {
      expect(room.nodes.find((n) => n.name === name)?.extras?.lightScale).toBeGreaterThan(0)
    }
  })

  it('furniture', () => {
    const { min, max } = bounds(readGlb('room.glb'), 'furniture')
    const reach = (axis: 'x' | 'y' | 'z', side: 0 | 1) => furnitureParts.map((part) => part[axis][side])
    expect(min[0]).toBeCloseTo(Math.min(...reach('x', 0)), 1)
    expect(max[0]).toBeCloseTo(Math.max(...reach('x', 1)), 1)
    // The door frame reaches into the wall, but not through it.
    expect(min[2]).toBeLessThan(ROOM.back)
    expect(min[2]).toBeGreaterThan(ROOM.back - 0.13)
    expect(max[2]).toBeCloseTo(Math.max(...reach('z', 1)), 1)
    // The door frame is the tallest thing.
    expect(max[1]).toBeGreaterThan(DOOR.height)
    expect(max[1]).toBeLessThan(DOOR.height + 0.1)
  })

  it('door', () => {
    const room = readGlb('room.glb')
    const { min, max } = bounds(room, 'door')
    // It turns around its origin, which is on its left edge.
    const hinge = room.nodes.find((n) => n.name === 'door')!.translation!
    expect(hinge[0]).toBeCloseTo(DOOR.x[0])
    expect(min[0]).toBeGreaterThan(0)
    // The corner that swings widest passes through the opening.
    const width = DOOR.x[1] - DOOR.x[0]
    expect(max[0]).toBeLessThan(width)
    expect(max[0]).toBeGreaterThan(width - 0.005)
    expect(hinge[1] + max[1]).toBeLessThan(DOOR.height)
    // Closed, the clothes stay inside the box that trash bounces off.
    expect(hinge[2] + max[2]).toBeLessThan(FURNITURE.clothes.parts.hanging.z[1] + 0.02)
  })

  it('the hallway is behind the wall, and behind the whole doorway', () => {
    const { min, max } = bounds(readGlb('room.glb'), 'hallway')
    expect(max[2]).toBeLessThan(ROOM.back)
    expect(min[0]).toBeLessThan(DOOR.x[0])
    expect(max[0]).toBeGreaterThan(DOOR.x[1])
    // Room for the door to swing open.
    expect(ROOM.back - min[2]).toBeGreaterThan(DOOR.x[1] - DOOR.x[0] + 0.2)
  })

  it('ibu kos', () => {
    const kos = readGlb('ibu-kos.glb')
    const origin = (name: string) => kos.nodes.find((n) => n.name === name)!.translation ?? [0, 0, 0]
    const body = bounds(kos, 'body')
    expect(body.min[1]).toBeCloseTo(0, 1)
    // With curlers she fits under the door.
    expect(origin('head')[1] + bounds(kos, 'head').max[1]).toBeLessThan(DOOR.height - 0.1)
    expect(body.max[0] - body.min[0]).toBeLessThan(DOOR.x[1] - DOOR.x[0])
    // The face turns with the head.
    expect(origin('face')).toEqual(origin('head'))
    expect(kos.meshes.find((m) => m.extras?.targetNames)?.extras?.targetNames).toEqual(FACE_SHAPES)
    // Color and shade are stored per point.
    for (const { primitives } of kos.meshes) for (const p of primitives) expect(p.attributes).toHaveProperty('COLOR_0')
    expect(statSync(file('ibu-kos.glb')).size).toBeLessThan(700 * 1024)
  })

  it('fan', () => {
    const fan = readGlb('fan.glb')
    // The cage is as large as the ball that trash bounces off.
    const cage = bounds(fan, 'head')
    expect(cage.max[1]).toBeCloseTo(FAN.head, 1)
    expect(cage.max[2]).toBeCloseTo(FAN.head, 1)
    // Blades must not cut through the cage while spinning.
    const blades = bounds(fan, 'blades')
    expect(Math.max(...blades.max.slice(1), ...blades.min.slice(1).map(Math.abs))).toBeLessThan(FAN.head - 0.005)
    expect(bounds(fan, 'stand').max[1]).toBeGreaterThan(FAN.y - 0.1)
  })

  it('bin', () => {
    const { min, max } = bounds(readGlb('bin.glb'), 'bin')
    expect(min[1]).toBeCloseTo(0, 2)
    expect(max[1]).toBeCloseTo(BIN.height, 1)
    expect(max[0]).toBeGreaterThan(BIN.topRadius)
    expect(max[0]).toBeLessThan(BIN.topRadius + 0.03)
  })

  it('draws the whole room in few steps', () => {
    // Every primitive is one draw call, which is what costs cheap phones the most.
    const { nodes, meshes } = readGlb('room.glb')
    // The hallway is only drawn for the few seconds the door is open.
    const drawn = nodes.filter((n) => n.mesh !== undefined && n.name !== 'hallway')
    const calls = drawn.reduce((sum, n) => sum + meshes[n.mesh!].primitives.length, 0)
    expect(calls).toBeLessThanOrEqual(26)
  })

  it('paper has every squeeze stage', () => {
    const paper = readGlb('paper.glb')
    for (let stage = 0; stage < SQUEEZE_STAGES; stage++) {
      const { max } = bounds(paper, `paper-${stage}`)
      expect(Math.max(...max)).toBeGreaterThan(0.8)
      expect(Math.max(...max)).toBeLessThan(1.6)
    }
  })

  it('the sheet fits the ball it is crumpled into', () => {
    const page = readGlb('page.glb')
    const { min, max } = bounds(page, 'page')
    // A5 paper.
    expect(max[0] - min[0]).toBeCloseTo(0.148, 2)
    expect(max[1] - min[1]).toBeCloseTo(0.21, 2)
    expect(page.meshes[0].extras?.targetNames).toEqual(PAGE_SHAPES)
  })

  it('bag has every squeeze stage', () => {
    const bag = readGlb('bag.glb')
    for (let stage = 0; stage < SQUEEZE_STAGES; stage++) {
      const { min, max } = bounds(bag, `bag-${stage}`)
      expect(min[1]).toBeLessThan(-0.75)
      expect(min[1]).toBeGreaterThan(-1.2)
      // The opening or the knot sticks out above the filled part.
      expect(max[1]).toBeLessThan(1.6)
    }
  })

  it('can shrinks as much as its physics', () => {
    const can = readGlb('can.glb')
    for (let stage = 0; stage < SQUEEZE_STAGES; stage++) {
      const { min, max } = bounds(can, `can-${stage}`)
      const squeeze = stage / (SQUEEZE_STAGES - 1)
      // A crushed can is crooked, so allow some millimetres.
      expect(Math.abs(max[1] - min[1] - 2 * mix(ITEMS.can.halfHeight!, squeeze))).toBeLessThan(0.012)
      expect(Math.abs((max[2] - min[2]) / 2 - mix(ITEMS.can.radius, squeeze))).toBeLessThan(0.005)
    }
  })
})

/** If this fails after changing item sizes in config.ts, run `npm run art -- hand`. */
it('the hand can hold every item', () => {
  const hand = readGlb('hand.glb')
  const poses = hand.animations?.map((a) => a.name)
  const centers = hand.nodes.find((n) => n.extras?.['paper-loose'])?.extras as Record<string, number[]>
  expect(poses).toContain('open')
  expect(poses).toContain('page')
  for (const [kind, { radius }] of Object.entries(ITEMS)) {
    for (const [i, state] of ['loose', 'tight'].entries()) {
      expect(poses).toContain(`${kind}-${state}`)
      // The palm is about 2 cm below the wrist's middle, and the item rests against it.
      const gap = -centers[`${kind}-${state}`][1] - radius[i]
      expect(gap).toBeGreaterThan(0.01)
      expect(gap).toBeLessThan(0.025)
    }
  }
})

describe('light', () => {
  it('fits this version of three.js', () => {
    expect(lightChunk()).not.toContain('getIBLIrradiance')
    expect(reflectionChunk()).toContain('roomProbe')
    expect(heldShade(ShaderLib.standard.fragmentShader)).toContain('heldRadius')
  })
})

it('keeps the art small enough for phones', () => {
  const names = ['room.glb', 'room-light.webp', 'room-env.hdr', 'bin.glb', 'bin-shadow.webp', 'paper.glb', 'page.glb', 'can.glb', 'bag.glb', 'hand.glb', 'fan.glb', 'ibu-kos.glb']
  const total = names.reduce((sum, name) => sum + statSync(file(name)).size, 0)
  // Code and physics are about 1 MB when compressed; together they must stay well below the 8 MB target.
  expect(total).toBeLessThan(5.6 * 1024 * 1024)
})
