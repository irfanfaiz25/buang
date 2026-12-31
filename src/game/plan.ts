import { ROUND, mix, toTicks, type BinSpot, type ItemKind } from './config'
import { createRandom, shuffle } from './random'

/** A list that grows on demand, always in the same order for the same seed. */
function endless<T>(more: (last: T | undefined) => T[]) {
  const list: T[] = []
  return (index: number): T => {
    while (list.length <= index) list.push(...more(list[list.length - 1]))
    return list[index]
  }
}

/**
 * Everything random in a round, decided by the seed alone.
 * Each part has its own random stream, so what the player does never shifts the others.
 */
export function createPlan(seed: number) {
  const itemRandom = createRandom(seed ^ 0x1f3d5b79)
  const spotRandom = createRandom(seed ^ 0x2e4c6a88)
  const phaseRandom = createRandom(seed ^ 0x3a5c7e91)
  const knockRandom = createRandom(seed ^ 0x4b6d8fa2)
  return {
    /** Item of the nth throw. Every round opens with paper; shuffled groups keep the mix fair. */
    item: endless<ItemKind>((last) =>
      last ? shuffle(['paper', 'paper', 'can', 'bag'], itemRandom) : ['paper', ...shuffle(['paper', 'can', 'bag'] as const, itemRandom)],
    ),
    /** Bin position after the nth move: starts near, never stays in place. */
    spot: endless<BinSpot>((last) => {
      if (!last) return ['near']
      const others = (['near', 'middle', 'far'] as const).filter((spot) => spot !== last)
      return [others[Math.floor(spotRandom() * others.length)]]
    }),
    /** Flutter phase of the nth throw. */
    phase: endless<number>(() => [phaseRandom()]),
    knockTick: toTicks(mix(ROUND.knock, knockRandom())),
  }
}

export type Plan = ReturnType<typeof createPlan>
