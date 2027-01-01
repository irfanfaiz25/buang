import { NEXT_ITEM_DELAY, ROUND, toTicks, type BinSpot, type ItemKind } from './config'
import { roundInput, type ThrowInput } from './gesture'
import { createPlan, type Plan } from './plan'
import { comboFor, scoreHit, type HitScore } from './scoring'
import { Sim, type Item, type Surface } from './sim'
import { inDoorway, seesThrow, visitPhase, type VisitPhase } from './visit'

/**
 * ready: waiting for the first throw, the clock is stopped
 * playing: the clock runs
 * settling: time is up, items in the air still count
 * done: the score is final
 */
export type Phase = 'ready' | 'playing' | 'settling' | 'done'

/** Everything needed to run a throw again. */
export interface ThrowRecord {
  /** Position in the round, from 0. */
  index: number
  kind: ItemKind
  input: ThrowInput
  spot: BinSpot
  /** Round tick at release. */
  tick: number
  /** Set when it goes in. */
  score?: HitScore
  /** The ibu kos saw it: worth nothing, wherever it lands. */
  seen?: true
}

export type RoundEvent =
  | { type: 'impact'; kind: ItemKind; surface: Surface; speed: number; at: { x: number; z: number } }
  | { type: 'hit'; record: ThrowRecord; score: HitScore }
  | { type: 'miss' }
  | { type: 'binMoved' }
  | { type: 'visit'; phase: VisitPhase }
  | { type: 'timeUp' }
  | { type: 'done' }

const ROUND_TICKS = toTicks(ROUND.seconds)
const COOLDOWN_TICKS = toTicks(NEXT_ITEM_DELAY)

/** The rules of one round. No drawing, sound or real clock, so tests can play whole rounds. */
export class Round {
  readonly sim: Sim
  readonly throws: ThrowRecord[] = []
  phase: Phase = 'ready'
  score = 0
  streak = 0
  bestStreak = 0
  hits = 0
  /** Tick at which something last hit the ibu kos. */
  struckAt = -Infinity
  private readonly plan: Plan
  private readonly records = new Map<Item, ThrowRecord>()
  private cooldownTicks = 0
  private binMoves = 0
  private hitsHere = 0
  private caught = false
  private lastVisit: VisitPhase = 'none'

  constructor(readonly seed: number) {
    this.plan = createPlan(seed)
    this.sim = new Sim({ spot: this.plan.spot(0) })
  }

  /** The item in the player's hand. */
  get item(): ItemKind {
    return this.plan.item(this.throws.length)
  }

  get canThrow() {
    return this.cooldownTicks === 0 && (this.phase === 'ready' || this.phase === 'playing')
  }

  /** 1 right after a throw, 0 when the next item is ready. */
  get cooldown() {
    return this.cooldownTicks / COOLDOWN_TICKS
  }

  get secondsLeft() {
    return Math.max(0, Math.ceil(((ROUND_TICKS - this.sim.tick) * ROUND.seconds) / ROUND_TICKS))
  }

  get combo() {
    return comboFor(this.streak)
  }

  /** What the ibu kos is doing. */
  get visit(): VisitPhase {
    return this.phase === 'playing' ? visitPhase(this.plan.visit, this.sim.tick, this.caught) : 'none'
  }

  /** Throws the item in hand. Returns the record, or null when throwing is not possible now. */
  throwItem(input: Omit<ThrowInput, 'phase'>): ThrowRecord | null {
    if (!this.canThrow) return null
    const index = this.throws.length
    const full: ThrowInput = { ...roundInput(input), phase: this.plan.phase(index) }
    const record: ThrowRecord = { index, kind: this.item, input: full, spot: this.sim.spot, tick: this.sim.tick }
    if (this.phase === 'playing' && seesThrow(this.plan.visit, record.tick)) {
      record.seen = true
      this.catchPlayer()
    }
    this.records.set(this.sim.throwItem(record.kind, full), record)
    this.throws.push(record)
    this.cooldownTicks = COOLDOWN_TICKS
    this.phase = 'playing'
    return record
  }

  /** Advances one physics step. Does nothing before the first throw and after the end. */
  step(): RoundEvent[] {
    if (this.phase === 'ready' || this.phase === 'done') return []
    const events: RoundEvent[] = []
    if (this.cooldownTicks > 0) this.cooldownTicks--

    for (const event of this.sim.step()) {
      if (event.type === 'impact') {
        const { x, z } = event.at
        const struck = (this.visit === 'watching' || this.visit === 'caught') && event.surface !== 'floor' && inDoorway(event.at)
        if (struck) {
          this.catchPlayer()
          this.struckAt = this.sim.tick
        }
        // She is softer than the wall behind the doorway.
        const surface = struck ? 'soft' : event.surface
        events.push({ type: 'impact', kind: event.item.kind, surface, speed: event.speed, at: { x, z } })
      } else if (event.type === 'hit') {
        events.push(this.onHit(event.item))
      } else {
        this.onMiss(event.item)
        events.push({ type: 'miss' })
      }
    }

    if (this.phase === 'playing') {
      if (this.visit !== this.lastVisit) events.push({ type: 'visit', phase: (this.lastVisit = this.visit) })
      if (this.sim.tick >= ROUND_TICKS) {
        this.phase = 'settling'
        events.push({ type: 'timeUp' })
      } else if (this.hitsHere >= ROUND.hitsPerSpot && !this.sim.binBusy) {
        this.hitsHere = 0
        this.sim.moveBin(this.plan.spot(++this.binMoves))
        events.push({ type: 'binMoved' })
      }
    }
    if (this.phase === 'settling' && !this.sim.anyFlying) {
      this.phase = 'done'
      events.push({ type: 'done' })
    }
    return events
  }

  dispose() {
    this.records.clear()
    this.sim.dispose()
  }

  private onHit(item: Item): RoundEvent {
    const record = this.takeRecord(item)
    if (record.seen) return { type: 'miss' }
    const score = scoreHit({
      kind: item.kind,
      spot: this.sim.spot,
      bounces: item.bounces,
      clean: !item.touchedRim,
      streak: this.streak,
      reward: this.visit === 'reward',
    })
    record.score = score
    this.score += score.points
    this.hits++
    this.hitsHere++
    this.streak++
    this.bestStreak = Math.max(this.bestStreak, this.streak)
    return { type: 'hit', record, score }
  }

  private onMiss(item: Item) {
    const { spot, seen } = this.takeRecord(item)
    // The bin moved while this was in the air: not the player's fault, so the combo stays.
    // A throw she saw has cost the combo already.
    if (spot === this.sim.spot && !seen) this.streak = 0
  }

  private catchPlayer() {
    this.caught = true
    this.streak = 0
  }

  private takeRecord(item: Item): ThrowRecord {
    const record = this.records.get(item)
    if (!record) throw new Error('Thrown item has no record')
    this.records.delete(item)
    return record
  }
}
