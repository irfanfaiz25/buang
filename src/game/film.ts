import { HIT_HOLD, STEP, type BinSpot } from './config'
import { start } from './replay'
import type { ThrowRecord } from './round'
import type { Sim, SimEvent } from './sim'

/**
 * The best throw as a short film, like on sports television:
 * throw: from the player's eyes until it is in.
 * again: the last moment once more, slow and close to the bin.
 * card: the end card, with the score and the address.
 */
export type Shot = 'throw' | 'again' | 'card'

/** Seconds of the throw that are shown after it went in, and in the slow shot also before. */
const AFTER_THROW = 0.45
const BEFORE_AGAIN = 0.4
const AFTER_AGAIN = 0.5
/** Seconds on screen. */
const CARD = 3
/** How fast time passes: until it is in, and after that. */
const PACE: Record<Shot, readonly [number, number]> = { throw: [0.85, 0.85], again: [0.24, 0.5], card: [0.5, 0.5] }

const ticks = (seconds: number) => Math.round(seconds / STEP)

/** One recording of the same throw. */
interface Take {
  sim: Sim
  /** Steps since the throw. */
  tick: number
}

/** Decides what is seen when. Runs on the clock of the screen and knows nothing about drawing. */
export class Film {
  shot: Shot = 'throw'
  /** Seconds on screen: of this shot, and since the item went in during this shot. */
  age = 0
  sinceHit = -1
  /** A new object each time it goes in, so the scene can celebrate each once. */
  hit: { spot: BinSpot; combo: number } | null = null
  done = false
  /** Seconds the whole film takes. */
  readonly length: number
  /** The step at which the item goes in. */
  readonly entry: number
  private readonly takes: { throw: Take; again: Take }
  private elapsed = 0

  /** The record must be one that findBestThrow returned: those go in every time. */
  constructor(readonly record: ThrowRecord) {
    this.entry = entryOf(record)
    // The second take waits at its first picture, so the cut does not have to catch up.
    const lead = Math.max(0, this.entry - ticks(BEFORE_AGAIN))
    this.takes = { throw: take(record, 0), again: take(record, lead) }
    this.length =
      ((this.entry + ticks(AFTER_THROW)) * STEP) / PACE.throw[0] +
      ((this.entry - lead) * STEP) / PACE.again[0] + (ticks(AFTER_AGAIN) * STEP) / PACE.again[1] + CARD
  }

  get sim() {
    return this.take.sim
  }
  get item() {
    return this.take.sim.items[0]
  }
  get pace() {
    return PACE[this.shot][this.take.tick < this.entry ? 0 : 1]
  }
  /** 0 at the throw, 1 when it goes in. */
  get flown() {
    return Math.min(1, this.take.tick / this.entry)
  }
  get progress() {
    return Math.min(1, this.elapsed / this.length)
  }

  /** Lets time on screen pass. Returns true when a new shot starts. */
  advance(dt: number): boolean {
    this.elapsed += dt
    this.age += dt
    if (this.sinceHit >= 0) this.sinceHit += dt
    const past = this.take.tick - this.entry
    if (this.shot === 'throw' && past >= ticks(AFTER_THROW)) return this.cut('again')
    if (this.shot === 'again' && past >= ticks(AFTER_AGAIN)) return this.cut('card')
    if (this.shot === 'card' && this.age >= CARD) this.done = true
    return false
  }

  /** One step of the physics. */
  step(): SimEvent[] {
    const events = this.take.sim.step()
    if (++this.take.tick === this.entry) {
      this.sinceHit = 0
      this.hit = { spot: this.record.spot, combo: this.record.score?.combo ?? 1 }
    }
    return events
  }

  dispose() {
    this.takes.throw.sim.dispose()
    this.takes.again.sim.dispose()
  }

  private get take() {
    return this.shot === 'throw' ? this.takes.throw : this.takes.again
  }

  private cut(shot: Shot) {
    this.shot = shot
    this.age = 0
    this.sinceHit = -1
    this.hit = null
    return true
  }
}

function take(record: ThrowRecord, tick: number): Take {
  const { sim } = start(record)
  for (let i = 0; i < tick; i++) sim.step()
  return { sim, tick }
}

/** An item counts after it stayed in the bin for a moment. What people see is when it falls in. */
function entryOf(record: ThrowRecord): number {
  const { sim, item } = start(record)
  let tick = 0
  while (item.state === 'flying') {
    sim.step()
    tick++
  }
  sim.dispose()
  return Math.max(1, tick - ticks(HIT_HOLD))
}
