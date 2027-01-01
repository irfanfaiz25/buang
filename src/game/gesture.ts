import { GESTURE, THROW, clamp } from './config'

export interface Sample {
  /** Milliseconds. */
  t: number
  x: number
  y: number
}

export interface Flick {
  /** px/s */
  speed: number
  /** Radians from straight up, positive to the right. */
  angle: number
  /** -1 (curves left) to 1 (curves right). */
  curve: number
}

/** Reads a flick from the end of a gesture. Returns null when it is not a throw. */
export function readFlick(samples: Sample[]): Flick | null {
  const last = samples[samples.length - 1]
  if (!last) return null
  const recent = samples.filter((s) => last.t - s.t <= GESTURE.window)
  const first = recent[0]
  const ms = last.t - first.t
  if (ms < 8) return null

  const dx = last.x - first.x
  const dy = first.y - last.y
  const length = Math.hypot(dx, dy)
  const speed = (length / ms) * 1000
  const angle = Math.atan2(dx, dy)
  if (speed < GESTURE.minSpeed || Math.abs(angle) > GESTURE.maxAngle) return null

  return { speed, angle, curve: readCurve(recent, length) }
}

/** Compares the direction of the first and second half of the flick. */
function readCurve(samples: Sample[], length: number): number {
  if (samples.length < 4 || length < 40) return 0
  const a = samples[0]
  const m = samples[Math.floor(samples.length / 2)]
  const b = samples[samples.length - 1]
  if (Math.hypot(m.x - a.x, m.y - a.y) < 8 || Math.hypot(b.x - m.x, b.y - m.y) < 8) return 0
  const start = Math.atan2(m.x - a.x, a.y - m.y)
  const end = Math.atan2(b.x - m.x, m.y - b.y)
  const turn = Math.atan2(Math.sin(end - start), Math.cos(end - start))
  // Ignore the slight bend every natural flick has.
  const dead = 0.12
  return Math.abs(turn) < dead ? 0 : clamp((turn - Math.sign(turn) * dead) / 0.8, -1, 1)
}

export interface ThrowInput {
  speed: number
  yaw: number
  spin: number
  /** 0 to 1. */
  squeeze: number
  /** 0 to 1, start phase of the flutter. Comes from the round plan so a throw can be replayed. */
  phase: number
}

/** Steps per unit when a throw is stored in a link. */
export const INPUT_SCALE = { speed: 1000, yaw: 10000, spin: 100, squeeze: 1000 }

/** Rounds a throw to what a link can carry, so the original and its replay are the same throw. */
export function roundInput<T extends Omit<ThrowInput, 'phase'>>(input: T): T {
  // Adding 0 turns -0 into 0.
  const round = (value: number, scale: number) => Math.round(value * scale) / scale + 0
  return {
    ...input,
    speed: round(input.speed, INPUT_SCALE.speed),
    yaw: round(input.yaw, INPUT_SCALE.yaw),
    spin: round(input.spin, INPUT_SCALE.spin),
    squeeze: round(input.squeeze, INPUT_SCALE.squeeze),
  }
}

/** For throws from a link or another player: could a finger have made this? */
export const isPossible = ({ speed, yaw, spin, squeeze }: Omit<ThrowInput, 'phase'>) =>
  speed >= THROW.minSpeed && speed <= THROW.maxSpeed &&
  // Rounding may add a hair to the largest angle.
  Math.abs(yaw) <= GESTURE.maxAngle * THROW.yawScale + 0.001 &&
  Math.abs(spin) <= THROW.maxSpin &&
  squeeze >= 0 && squeeze <= 1

export function toThrow(flick: Flick, squeeze: number, phase: number): ThrowInput {
  const power = clamp((flick.speed - GESTURE.minSpeed) / (GESTURE.maxSpeed - GESTURE.minSpeed), 0, 1)
  return {
    speed: THROW.minSpeed + (THROW.maxSpeed - THROW.minSpeed) * power,
    yaw: flick.angle * THROW.yawScale,
    spin: flick.curve * THROW.maxSpin,
    squeeze: clamp(squeeze, 0, 1),
    phase,
  }
}
