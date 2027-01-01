import { fromBase32, toBase32 } from './base32'
import { cleanName, type Challenge, type SharedThrow } from './challenge'
import { GESTURE, ROUND, THROW, toTicks, type BinSpot } from './config'
import { INPUT_SCALE } from './gesture'

/**
 * Raise this when a change makes an old link play differently: item or physics numbers,
 * the round plan, or this format. The "golden" test fails when that happens.
 */
export const CHALLENGE_VERSION = 3

const PREFIX = '#c='
const SPOTS: readonly BinSpot[] = ['near', 'middle', 'far']
const HEADER_BYTES = 10
const THROW_BYTES = 13
const CHECK_BYTES = 2
const MAX_NAME_BYTES = 64
const MAX_THROWS = 200

/*
 * Layout, big endian:
 *   version u8, seed u32, score u32, hasThrow u8,
 *   if hasThrow: index u16, tick u16, spot u8, speed u16, yaw i16, spin i16, squeeze u16,
 *   name in UTF-8, checksum u16
 */

export function encodeChallenge({ seed, score, best, name }: Challenge): string {
  const nameBytes = new TextEncoder().encode(cleanName(name))
  const throwBytes = best ? THROW_BYTES : 0
  const bytes = new Uint8Array(HEADER_BYTES + throwBytes + nameBytes.length + CHECK_BYTES)
  const data = new DataView(bytes.buffer)
  data.setUint8(0, CHALLENGE_VERSION)
  data.setUint32(1, seed)
  data.setUint32(5, score)
  data.setUint8(9, best ? 1 : 0)
  if (best) {
    const { speed, yaw, spin, squeeze } = best.input
    data.setUint16(10, best.index)
    data.setUint16(12, best.tick)
    data.setUint8(14, SPOTS.indexOf(best.spot))
    data.setUint16(15, Math.round(speed * INPUT_SCALE.speed))
    data.setInt16(17, Math.round(yaw * INPUT_SCALE.yaw))
    data.setInt16(19, Math.round(spin * INPUT_SCALE.spin))
    data.setUint16(21, Math.round(squeeze * INPUT_SCALE.squeeze))
  }
  bytes.set(nameBytes, HEADER_BYTES + throwBytes)
  data.setUint16(bytes.length - CHECK_BYTES, checksum(bytes.subarray(0, -CHECK_BYTES)))
  return toBase32(bytes)
}

/** Returns null for anything that is not a complete, sensible challenge of this version. */
export function decodeChallenge(code: string): Challenge | null {
  if (code.length > 200) return null
  const bytes = fromBase32(code)
  if (!bytes || bytes.length < HEADER_BYTES + CHECK_BYTES) return null
  const data = new DataView(bytes.buffer)
  if (data.getUint8(0) !== CHALLENGE_VERSION) return null
  const end = bytes.length - CHECK_BYTES
  if (data.getUint16(end) !== checksum(bytes.subarray(0, end))) return null

  const hasThrow = data.getUint8(9)
  if (hasThrow > 1) return null
  const nameStart = HEADER_BYTES + (hasThrow ? THROW_BYTES : 0)
  if (end < nameStart || end - nameStart > MAX_NAME_BYTES) return null
  const best = hasThrow ? readThrow(data) : null
  if (hasThrow && !best) return null

  return {
    seed: data.getUint32(1),
    score: data.getUint32(5),
    best,
    name: cleanName(new TextDecoder().decode(bytes.subarray(nameStart, end))),
  }
}

function readThrow(data: DataView): SharedThrow | null {
  const index = data.getUint16(10)
  const tick = data.getUint16(12)
  const spot = SPOTS[data.getUint8(14)]
  const speed = data.getUint16(15) / INPUT_SCALE.speed
  const yaw = data.getInt16(17) / INPUT_SCALE.yaw
  const spin = data.getInt16(19) / INPUT_SCALE.spin
  const squeeze = data.getUint16(21) / INPUT_SCALE.squeeze
  const possible =
    spot !== undefined &&
    index < MAX_THROWS &&
    tick < toTicks(ROUND.seconds) &&
    speed >= THROW.minSpeed && speed <= THROW.maxSpeed &&
    // Rounding may add a hair to the largest angle.
    Math.abs(yaw) <= GESTURE.maxAngle * THROW.yawScale + 0.001 &&
    Math.abs(spin) <= THROW.maxSpin &&
    squeeze <= 1
  return possible ? { index, tick, spot, input: { speed, yaw, spin, squeeze } } : null
}

/** Catches cut or mistyped links (Fletcher-16). It does not stop someone faking a score. */
function checksum(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (const byte of bytes) {
    a = (a + byte) % 255
    b = (b + a) % 255
  }
  return (b << 8) | a
}

export const challengeUrl = (challenge: Challenge, page: { origin: string; pathname: string }) =>
  page.origin + page.pathname + PREFIX + encodeChallenge(challenge)

/** Opens today's round, whatever day the link was sent. */
const DAILY_HASH = '#harian'
export const dailyUrl = (page: { origin: string; pathname: string }) => page.origin + page.pathname + DAILY_HASH

export type LinkContent = { type: 'none' } | { type: 'daily' } | { type: 'invalid' } | { type: 'challenge'; challenge: Challenge }

export function readHash(hash: string): LinkContent {
  if (hash === DAILY_HASH) return { type: 'daily' }
  if (!hash.startsWith(PREFIX)) return { type: 'none' }
  const challenge = decodeChallenge(hash.slice(PREFIX.length))
  return challenge ? { type: 'challenge', challenge } : { type: 'invalid' }
}
