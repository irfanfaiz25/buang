import { FAN, STEP } from './config'
import { acos, cos, exp, length, sin } from './exact-math'

export type Vec = { x: number; y: number; z: number }

/** Fan direction at a physics tick: 0 points at the right wall, positive toward the player. */
export const fanAngle = (tick: number) =>
  FAN.center - FAN.sweep * cos((2 * Math.PI * tick * STEP) / FAN.period)

/** Wind at a point. A soft cone in front of the fan, driven by ticks so it replays exactly. */
export function windAt(p: Vec, tick: number): Vec {
  const angle = fanAngle(tick)
  const dir = { x: cos(angle), z: sin(angle) }
  const to = { x: p.x - FAN.x, y: p.y - FAN.y, z: p.z - FAN.z }
  const distance = length(to.x, to.y, to.z)
  if (distance < 0.01) return { x: 0, y: 0, z: 0 }
  const off = acos(Math.min(1, Math.max(-1, (to.x * dir.x + to.z * dir.z) / distance)))
  const speed = (FAN.wind * exp(-((off / FAN.beam) ** 2))) / (1 + FAN.fade * distance)
  return { x: dir.x * speed, y: 0, z: dir.z * speed }
}
