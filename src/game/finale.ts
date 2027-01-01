import { BIN, BIN_SPOTS, FINALE } from './config'
import type { Round } from './round'

/**
 * True while the very last item of a round is about to land in or beside the bin. The game then
 * shows time slower. Only drawing uses this: physics steps stay the same, so scores and replays do too.
 */
export function isFinale({ phase, sim }: Pick<Round, 'phase' | 'sim'>): boolean {
  if (phase !== 'settling') return false
  const flying = sim.items.filter((item) => item.state === 'flying')
  if (flying.length !== 1) return false
  const [item] = flying
  if (item.inside > 0 || item.grounded >= 0) return false
  const p = item.body.translation()
  const { x, z } = BIN_SPOTS[sim.spot]
  return Math.hypot(p.x - x, p.z - z) < FINALE.reach && p.y < BIN.height + FINALE.height
}

/** The pace a moment later: slows down and speeds up softly. seconds is real time. */
export function nextPace(pace: number, slow: boolean, seconds: number): number {
  const target = slow ? FINALE.pace : 1
  const next = target + (pace - target) * Math.exp(-seconds * FINALE.ease)
  return Math.abs(next - target) < 0.005 ? target : next
}
