import { fromBase32, toBase32 } from './base32'
import { ITEMS, NEXT_ITEM_DELAY, ROUND, SCORE, toTicks } from './config'
import { INPUT_SCALE, isPossible } from './gesture'
import type { LoggedThrow } from './round-log'

/** Per throw, big endian: tick u16, speed u16, yaw i16, spin i16, squeeze u16. */
const THROW_BYTES = 10
const ROUND_TICKS = toTicks(ROUND.seconds)
const COOLDOWN_TICKS = toTicks(NEXT_ITEM_DELAY)
const MAX_THROWS = Math.ceil(ROUND_TICKS / COOLDOWN_TICKS)
/** The longest text a round can give. */
export const MAX_LOG_LENGTH = Math.ceil((MAX_THROWS * THROW_BYTES * 8) / 5)

/** The throws of a round as short text, without losing anything. */
export function encodeThrows(throws: readonly LoggedThrow[]): string {
  const data = new DataView(new ArrayBuffer(throws.length * THROW_BYTES))
  throws.forEach(({ tick, speed, yaw, spin, squeeze }, i) => {
    const at = i * THROW_BYTES
    data.setUint16(at, tick)
    data.setUint16(at + 2, Math.round(speed * INPUT_SCALE.speed))
    data.setInt16(at + 4, Math.round(yaw * INPUT_SCALE.yaw))
    data.setInt16(at + 6, Math.round(spin * INPUT_SCALE.spin))
    data.setUint16(at + 8, Math.round(squeeze * INPUT_SCALE.squeeze))
  })
  return toBase32(new Uint8Array(data.buffer))
}

/** Null for throws that nobody can have made. Cheap: it does not play the round, see playLog for that. */
export function decodeThrows(code: string): LoggedThrow[] | null {
  if (code.length > MAX_LOG_LENGTH) return null
  const bytes = fromBase32(code)
  if (!bytes || bytes.length === 0 || bytes.length % THROW_BYTES !== 0) return null
  const data = new DataView(bytes.buffer)
  const throws: LoggedThrow[] = []
  for (let at = 0; at < bytes.length; at += THROW_BYTES) {
    const tick = data.getUint16(at)
    const input = {
      speed: data.getUint16(at + 2) / INPUT_SCALE.speed,
      yaw: data.getInt16(at + 4) / INPUT_SCALE.yaw,
      spin: data.getInt16(at + 6) / INPUT_SCALE.spin,
      squeeze: data.getUint16(at + 8) / INPUT_SCALE.squeeze,
    }
    // The clock starts with the first throw, and every next item takes a moment.
    const before = throws[throws.length - 1]
    const inTime = before ? tick >= before.tick + COOLDOWN_TICKS && tick < ROUND_TICKS : tick === 0
    if (!inTime || !isPossible(input)) return null
    throws.push({ tick, ...input })
  }
  return throws
}

const BEST_ITEM = Math.max(...Object.values(ITEMS).map(({ points }) => points))
const BEST_HIT =
  (BEST_ITEM + Math.max(SCORE.maxBounces * SCORE.bounce, SCORE.clean)) *
  Math.max(...Object.values(SCORE.distance)) * SCORE.maxCombo * SCORE.reward

/** More than this is made up, whatever the throws were. */
export const highestScore = (throws: number) => throws * BEST_HIT
