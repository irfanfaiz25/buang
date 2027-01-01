import RAPIER from '@dimforge/rapier3d-compat'
import {
  BIN, BIN_SPOTS, FAN, GRAVITY, HAND, HIT_HOLD, ITEMS, ROOM, STEP,
  mix, type BinSpot, type ItemKind,
} from './config'
import { atan2, cos, length, sin, tan } from './exact-math'
import { airAcceleration, assist, launchVelocity } from './flight'
import type { ThrowInput } from './gesture'
import { furnitureParts } from './furniture'
import { windAt, type Vec } from './wind'

export type Surface = 'floor' | 'wall' | 'bin' | 'soft' | 'furniture'

/** An item that has been thrown. */
export interface Item {
  readonly kind: ItemKind
  readonly input: ThrowInput
  readonly body: RAPIER.RigidBody
  state: 'flying' | 'hit' | 'missed'
  /** Contacts with anything else before the bin. */
  bounces: number
  touchedRim: boolean
  /** Previous pose, for smooth drawing between physics steps. */
  prev: Vec
  prevRot: { x: number; y: number; z: number; w: number }
  age: number
  /** Seconds inside the bin without leaving it. */
  inside: number
  /** Seconds since it first came down on the floor or on furniture, or -1. */
  grounded: number
  speed: number
  lastBounce: number
}

export type SimEvent =
  | { type: 'impact'; item: Item; surface: Surface; speed: number; at: Vec }
  | { type: 'hit'; item: Item }
  | { type: 'miss'; item: Item }

export interface SimOptions {
  spot: BinSpot
  /** Tick to start from; decides where the fan points. */
  tick?: number
  fan?: boolean
}

/** What an item can touch. Items can come to rest on it when it has a top. */
interface Contact {
  surface: Surface
  top?: number
}

const MAX_IN_BIN = 6
const MAX_ON_FLOOR = 24
const BIN_SIDES = 20
const MAX_AGE = 5
/** Contacts closer together than this are one bounce. */
const BOUNCE_GAP = 0.1

/**
 * Physics of the room. Knows nothing about rounds, score or drawing,
 * and gives the same result for the same throws. Call RAPIER.init() first and dispose() when done.
 */
export class Sim {
  items: Item[] = []
  tick: number
  private binSpot: BinSpot
  private readonly fan: boolean
  private readonly world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 })
  private readonly queue = new RAPIER.EventQueue(true)
  private readonly surfaces = new Map<number, Contact>()
  private readonly byCollider = new Map<number, Item>()
  private readonly bin: RAPIER.RigidBody

  constructor({ spot, tick = 0, fan = true }: SimOptions) {
    this.world.timestep = STEP
    this.tick = tick
    this.fan = fan
    this.binSpot = spot
    this.buildRoom()
    this.buildFurniture()
    if (fan) this.buildFan()
    this.bin = this.buildBin()
    this.placeBin()
  }

  get spot() {
    return this.binSpot
  }

  /** True when moving the bin now could steal a hit. */
  get binBusy() {
    return this.items.some((item) => item.state === 'flying' && this.isInside(item))
  }

  get anyFlying() {
    return this.items.some((item) => item.state === 'flying')
  }

  /** Moves the bin. Its contents, and litter lying at the new place, go away. */
  moveBin(spot: BinSpot) {
    this.binSpot = spot
    this.placeBin()
    const { x, z } = BIN_SPOTS[spot]
    for (const item of this.items) {
      const p = item.body.translation()
      const inTheWay = item.state === 'missed' && length(p.x - x, p.z - z) < BIN.topRadius + 0.1
      if (item.state === 'hit' || inTheWay) this.remove(item)
    }
  }

  throwItem(kind: ItemKind, input: ThrowInput): Item {
    const spec = ITEMS[kind]
    const { squeeze } = input
    const { speed, yaw } = assist(kind, input, this.binSpot)
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(HAND.x, HAND.y, HAND.z)
        .setCcdEnabled(true)
        .setGravityScale(mix(spec.gravity, squeeze))
        .setAngularDamping(0.6),
    )
    const radius = mix(spec.radius, squeeze)
    const shape = spec.halfHeight
      ? RAPIER.ColliderDesc.cylinder(mix(spec.halfHeight, squeeze), radius)
      : RAPIER.ColliderDesc.ball(radius)
    const collider = this.world.createCollider(
      shape
        .setMass(spec.mass)
        .setRestitution(mix(spec.restitution, squeeze))
        .setFriction(spec.friction)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body,
    )
    body.setLinvel(launchVelocity(speed, yaw), true)
    body.setAngvel({ x: -spec.tumble, y: -input.spin, z: 0 }, true)
    const item: Item = {
      kind, input, body, state: 'flying', bounces: 0, touchedRim: false,
      prev: { ...body.translation() }, prevRot: { ...body.rotation() },
      age: 0, inside: 0, grounded: -1, speed, lastBounce: -1,
    }
    this.items.push(item)
    this.byCollider.set(collider.handle, item)
    return item
  }

  step(): SimEvent[] {
    const events: SimEvent[] = []
    for (const item of this.items) this.applyAir(item)
    this.world.step(this.queue)
    this.tick++
    this.queue.drainCollisionEvents((h1, h2, started) => {
      const item = this.byCollider.get(h1) ?? this.byCollider.get(h2)
      const contact = this.surfaces.get(h1) ?? this.surfaces.get(h2)
      if (started && item && contact) this.touch(item, contact, events)
    })
    for (const item of this.items) this.judge(item, events)
    this.trim('hit', MAX_IN_BIN)
    this.trim('missed', MAX_ON_FLOOR)
    return events
  }

  /** Frees the physics memory, which JavaScript cannot clean up by itself. */
  dispose() {
    this.items = []
    this.byCollider.clear()
    this.queue.free()
    this.world.free()
  }

  private applyAir(item: Item) {
    const { body } = item
    item.prev = { ...body.translation() }
    item.prevRot = { ...body.rotation() }
    if (body.isSleeping()) return
    const v = body.linvel()
    item.speed = length(v.x, v.y, v.z)
    // Flutter and wind need open air: an item on the floor should come to rest.
    const airborne = item.grounded < 0 && item.inside === 0
    const a = airAcceleration(ITEMS[item.kind], v, {
      spinY: body.angvel().y,
      squeeze: airborne ? item.input.squeeze : 1,
      phase: item.input.phase,
      age: item.age,
      wind: airborne && this.fan ? windAt(item.prev, this.tick) : undefined,
    })
    body.setLinvel({ x: v.x + a.x * STEP, y: v.y + a.y * STEP, z: v.z + a.z * STEP }, false)
  }

  private touch(item: Item, { surface, top }: Contact, events: SimEvent[]) {
    if (item.speed > 0.4) {
      events.push({ type: 'impact', item, surface, speed: item.speed, at: { ...item.prev } })
      const newBounce = item.lastBounce < 0 || item.age - item.lastBounce > BOUNCE_GAP
      if (surface !== 'bin' && !item.touchedRim && item.inside === 0 && newBounce) {
        item.bounces++
        item.lastBounce = item.age
      }
    }
    // The inner wall is part of a clean hit; the rim and the outside are not.
    if (surface === 'bin' && !this.isInside(item)) item.touchedRim = true
    if (top !== undefined && item.grounded < 0 && item.body.translation().y > top) {
      item.grounded = 0
      item.body.setAngularDamping(ITEMS[item.kind].rollDamping)
    }
  }

  private judge(item: Item, events: SimEvent[]) {
    item.age += STEP
    if (item.grounded >= 0) item.grounded += STEP
    item.inside = this.isInside(item) ? item.inside + STEP : 0
    if (item.state !== 'flying') return
    if (item.inside >= HIT_HOLD) {
      item.state = 'hit'
      events.push({ type: 'hit', item })
    } else if (item.inside === 0 && (item.grounded > 0.5 || item.age > MAX_AGE)) {
      item.state = 'missed'
      events.push({ type: 'miss', item })
    }
  }

  private isInside(item: Item) {
    const p = item.body.translation()
    const { x, z } = BIN_SPOTS[this.binSpot]
    return p.y < BIN.height && length(p.x - x, p.z - z) < BIN.topRadius
  }

  private trim(state: Item['state'], max: number) {
    const list = this.items.filter((item) => item.state === state)
    for (const item of list.slice(0, Math.max(0, list.length - max))) this.remove(item)
  }

  private remove(item: Item) {
    this.byCollider.delete(item.body.collider(0).handle)
    this.world.removeRigidBody(item.body)
    this.items = this.items.filter((other) => other !== item)
  }

  private placeBin() {
    const { x, z } = BIN_SPOTS[this.binSpot]
    this.bin.setTranslation({ x, y: 0, z }, true)
  }

  private addSurface(contact: Contact, desc: RAPIER.ColliderDesc, body?: RAPIER.RigidBody) {
    this.surfaces.set(this.world.createCollider(desc, body).handle, contact)
  }

  private buildRoom() {
    const { halfWidth: w, height: h, back, front } = ROOM
    const depth = (front - back) / 2
    const midZ = (front + back) / 2
    const t = 0.1
    const box = (surface: Surface, hx: number, hy: number, hz: number, x: number, y: number, z: number) =>
      this.addSurface(
        { surface, top: surface === 'floor' ? 0 : undefined },
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.8).setRestitution(0.3),
      )
    box('floor', w + t, t, depth + t, 0, -t, midZ)
    box('wall', w + t, t, depth + t, 0, h + t, midZ)
    box('wall', t, h / 2, depth, -w - t, h / 2, midZ)
    box('wall', t, h / 2, depth, w + t, h / 2, midZ)
    box('wall', w, h / 2, t, 0, h / 2, back - t)
    box('wall', w, h / 2, t, 0, h / 2, front + t)
  }

  private buildFurniture() {
    for (const { surface, x, y, z } of furnitureParts) {
      const half = [x, y, z].map(([from, to]) => (to - from) / 2)
      const middle = [x, y, z].map(([from, to]) => (from + to) / 2)
      const desc = RAPIER.ColliderDesc.cuboid(half[0], half[1], half[2])
        .setTranslation(middle[0], middle[1], middle[2])
        .setFriction(0.8)
        .setRestitution(0.3)
      // Cloth swallows the bounce of whatever hits it, even a can.
      if (surface === 'soft') {
        desc.setFriction(1).setRestitution(0.05).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min)
      }
      this.addSurface({ surface, top: y[1] }, desc)
    }
  }

  private buildFan() {
    const { x, y, z, head } = FAN
    this.addSurface({ surface: 'wall' }, RAPIER.ColliderDesc.cylinder(y / 2, 0.02).setTranslation(x, y / 2, z))
    this.addSurface({ surface: 'wall' }, RAPIER.ColliderDesc.ball(head).setTranslation(x, y, z))
  }

  /** An open bucket: a ring of tilted panels plus a base. */
  private buildBin() {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    const { topRadius, bottomRadius, height, wall } = BIN
    const radius = (topRadius + bottomRadius) / 2
    const tilt = atan2(topRadius - bottomRadius, height)
    const lean = { sin: sin(tilt / 2), cos: cos(tilt / 2) }
    const halfPanel = topRadius * tan(Math.PI / BIN_SIDES)
    const add = (desc: RAPIER.ColliderDesc) => this.addSurface({ surface: 'bin' }, desc.setFriction(0.6).setRestitution(0.2), body)
    for (let i = 0; i < BIN_SIDES; i++) {
      const angle = (i / BIN_SIDES) * Math.PI * 2
      add(
        RAPIER.ColliderDesc.cuboid(halfPanel, height / 2, wall / 2)
          .setTranslation(sin(angle) * radius, height / 2, cos(angle) * radius)
          // Leans outwards, then turns to its place in the ring.
          .setRotation({ x: lean.sin * cos(angle / 2), y: lean.cos * sin(angle / 2), z: -lean.sin * sin(angle / 2), w: lean.cos * cos(angle / 2) }),
      )
    }
    add(RAPIER.ColliderDesc.cylinder(0.01, bottomRadius).setTranslation(0, 0.012, 0))
    return body
  }
}
