import {
  BIN, BIN_SPOTS, GRAVITY, HAND, ITEMS, STEP, THROW,
  clamp, mix, type BinSpot, type ItemKind, type ItemSpec,
} from './config'
import type { ThrowInput } from './gesture'
import type { Vec } from './wind'

const STILL: Vec = { x: 0, y: 0, z: 0 }

export interface Air {
  spinY: number
  squeeze: number
  phase: number
  age: number
  wind?: Vec
}

/** Acceleration from the air. Shared by the physics and the aim prediction. */
export function airAcceleration(spec: ItemSpec, v: Vec, { spinY, squeeze, phase, age, wind = STILL }: Air): Vec {
  // Drag works against the surrounding air, so wind pushes light items the most.
  const rel = { x: v.x - wind.x, y: v.y - wind.y, z: v.z - wind.z }
  const drag = mix(spec.drag, squeeze) * Math.hypot(rel.x, rel.y, rel.z)
  const speed = Math.hypot(v.x, v.y, v.z)
  const flutter = mix(spec.flutter, squeeze) * Math.min(speed / 4, 1) *
    Math.sin(2 * Math.PI * (2.3 * age + phase))
  // Magnus force: spin axis (0, spinY, 0) crossed with velocity.
  return {
    x: -drag * rel.x + spec.magnus * spinY * v.z + flutter,
    y: -drag * rel.y,
    z: -drag * rel.z - spec.magnus * spinY * v.x,
  }
}

export function launchVelocity(speed: number, yaw: number): Vec {
  const flat = Math.cos(THROW.elevation) * speed
  return { x: Math.sin(yaw) * flat, y: Math.sin(THROW.elevation) * speed, z: -Math.cos(yaw) * flat }
}

/** Where a throw comes down to rim height, ignoring walls and wind. */
function predict(kind: ItemKind, input: ThrowInput, speed: number): Vec {
  const spec = ITEMS[kind]
  const gravity = GRAVITY * mix(spec.gravity, input.squeeze)
  const p: Vec = { ...HAND }
  const v = launchVelocity(speed, input.yaw)
  for (let age = 0; age < 3; age += STEP) {
    const a = airAcceleration(spec, v, { spinY: -input.spin, squeeze: input.squeeze, phase: input.phase, age })
    v.x += a.x * STEP
    v.y += (a.y - gravity) * STEP
    v.z += a.z * STEP
    p.x += v.x * STEP
    p.y += v.y * STEP
    p.z += v.z * STEP
    if (v.y < 0 && p.y < BIN.height) break
  }
  return p
}

/**
 * Small correction for throws that already pass close to the bin.
 * It grows with squeeze, so taking time to squeeze buys control.
 * It does not know about the fan: reading the wind is the player's job.
 */
export function assist(kind: ItemKind, input: ThrowInput, spot: BinSpot): { speed: number; yaw: number } {
  const target = BIN_SPOTS[spot]
  const distance = Math.hypot(target.x - HAND.x, target.z - HAND.z)
  const direction = Math.atan2(target.x - HAND.x, HAND.z - target.z)
  const plain = predict(kind, input, input.speed)
  const miss = Math.hypot(plain.x - target.x, plain.z - target.z)
  if (miss > THROW.assistRange) return { speed: input.speed, yaw: input.yaw }

  let speed = input.speed
  let best = Infinity
  for (let i = -3; i <= 3; i++) {
    const candidate = input.speed * (1 + (i / 3) * THROW.powerAssist * input.squeeze)
    const p = predict(kind, input, candidate)
    const error = Math.abs(Math.hypot(p.x - HAND.x, p.z - HAND.z) - distance)
    if (error < best) {
      best = error
      speed = candidate
    }
  }
  const landed = Math.atan2(plain.x - HAND.x, HAND.z - plain.z)
  const limit = THROW.assist * input.squeeze
  return { speed, yaw: input.yaw + clamp(direction - landed, -limit, limit) }
}
