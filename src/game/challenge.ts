import type { BinSpot } from './config'
import type { ThrowInput } from './gesture'
import { createPlan } from './plan'
import type { ThrowRecord } from './round'

/** A throw as it travels in a link. The rest of it follows from the round's seed. */
export interface SharedThrow {
  /** Which throw of the round it was; decides the item and its flutter. */
  index: number
  tick: number
  spot: BinSpot
  input: Omit<ThrowInput, 'phase'>
}

/** A round someone dares a friend to beat. */
export interface Challenge {
  seed: number
  /** Cleaned nickname, or empty. */
  name: string
  score: number
  best: SharedThrow | null
}

export type Outcome = 'win' | 'lose' | 'tie'

export const outcomeOf = (score: number, target: number): Outcome =>
  score > target ? 'win' : score < target ? 'lose' : 'tie'

export const MAX_NAME = 16

/** Names come from links, so anyone can write anything in them. */
export function cleanName(raw: string): string {
  const visible = raw
    .normalize('NFC')
    .replace(/\s+/gu, ' ')
    // Control, invisible and direction-changing characters can break the layout.
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '')
    .trim()
  return [...visible].slice(0, MAX_NAME).join('').trim()
}

export function toShared(record: ThrowRecord): SharedThrow {
  const { speed, yaw, spin, squeeze } = record.input
  return { index: record.index, tick: record.tick, spot: record.spot, input: { speed, yaw, spin, squeeze } }
}

/** Rebuilds the challenger's best throw from the seed. */
export function toRecord({ seed, best }: Challenge): ThrowRecord | null {
  if (!best) return null
  const plan = createPlan(seed)
  return { ...best, kind: plan.item(best.index), input: { ...best.input, phase: plan.phase(best.index) } }
}
