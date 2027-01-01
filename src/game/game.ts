import { cleanName, outcomeOf, toRecord, toShared, type Challenge, type Outcome } from './challenge'
import { dailyRound, finishTry, marksOf, recordFor, startTry, triesLeft, type DailyRecord, type DailyRound } from './daily'
import { FINALE, GESTURE, STEP, squeezeStage, type BinSpot } from './config'
import { Film } from './film'
import { isFinale, nextPace } from './finale'
import { readFlick, toThrow, type Flick, type Sample, type ThrowInput } from './gesture'
import { newSeed } from './random'
import { Replay, findBestThrow, landsHere } from './replay'
import { Round, type Phase, type RoundEvent, type ThrowRecord } from './round'
import { streakOf, type HitScore } from './scoring'
import { loadBest, loadDaily, saveBest, saveDaily } from './storage'
import { sound } from '../audio/sound'
import type { VisitPhase } from './visit'
import { fanAngle } from './wind'

/** The score to beat. */
export interface Rival {
  /** May be empty. */
  name: string
  score: number
}

/**
 * intro: a friend's challenge, before accepting it
 * daily: today's round, before starting a try or when none is left
 * play: a round, from waiting for the first throw to the last item landing
 * result: the final score
 */
export type Screen = 'intro' | 'daily' | 'play' | 'result'

export interface Result {
  score: number
  best: number
  newBest: boolean
  hits: number
  throws: number
  bestStreak: number
  /** What the throw being replayed was worth. Missing when there is nothing to show. */
  replayed?: HitScore
  /** Against the rival. Missing without a challenge. */
  outcome?: Outcome
  /** Better than the earlier tries of today. */
  improved?: boolean
}

/** Where the player is in today's challenge. */
export interface DailyView extends DailyRecord {
  number: number
  /** The try being played, or the next one. */
  attempt: number
  left: number
}

export interface LastHit {
  /** Counts the hits of a round from 1. */
  id: number
  score: HitScore
  spot: BinSpot
}

/** What the interface shows. Replaced, never edited, whenever something changes. */
export interface View {
  screen: Screen
  rival?: Rival
  /** Missing outside the daily challenge. */
  daily?: DailyView
  phase: Phase
  secondsLeft: number
  score: number
  combo: number
  visit: VisitPhase
  lastHit?: LastHit
  lastThrow?: { flick: Flick; input: ThrowInput }
  result?: Result
}

const REPLAY_SPEED = 0.6
const WARNING_SECONDS = 5
const vibrate = (ms: number | number[]) => navigator.vibrate?.(ms)

/** Connects gestures, the round, the replay and feedback. The 3D scene reads it every frame. */
export class Game {
  squeeze = 0
  holding = false
  /** Finger offset from where the hold started, in pixels. */
  drag = { x: 0, y: 0 }
  /** Fraction of a physics step not simulated yet, for smooth drawing. */
  alpha = 0
  /** How fast time passes on screen: 1 is normal, less is slow motion. */
  pace = 1
  replay: Replay | null = null
  /** Plays instead of the replay while a video of it is made. */
  film: Film | null = null
  /** Stops the scene, for when something else is looked at. */
  still = false
  round: Round
  view: View

  private challenge: Challenge | null
  private daily: DailyRound | null = null
  private screen: Screen
  private best = loadBest()
  private bestThrow: ThrowRecord | null = null
  private samples: Sample[] = []
  private accumulator = 0
  /** Real seconds of slow motion in this round. */
  private slowFor = 0
  /** Real seconds until the result appears. Null while the round still runs. */
  private finishIn: number | null = null
  private listeners = new Set<() => void>()

  constructor(challenge: Challenge | null = null) {
    this.challenge = challenge
    this.screen = challenge ? 'intro' : 'play'
    this.round = this.newRound()
    this.replay = this.rivalReplay()
    this.view = this.freshView()
  }

  /** The physics to draw: the film or replay when there is one. */
  get sim() {
    return this.film?.sim ?? this.replay?.sim ?? this.round.sim
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  getView = () => this.view

  /** Shows a friend's challenge, or starts a normal game with null. */
  open(challenge: Challenge | null) {
    this.challenge = challenge
    this.daily = null
    this.reset(challenge ? 'intro' : 'play')
  }

  /** Shows today's challenge. */
  openDaily() {
    this.challenge = null
    this.daily = dailyRound(Date.now())
    this.reset('daily')
  }

  /** Today's challenge as it stands on this device. */
  today(): DailyView {
    return dailyView(dailyRound(Date.now()))
  }

  /** False when the day is over or the tries are used up, also in another tab. */
  private canTry({ day }: DailyRound) {
    const today = this.today()
    return today.day === day && today.left > 0
  }

  /** Starts a new round: the same one again during a challenge, otherwise a fresh one. */
  restart() {
    if (this.daily && !this.canTry(this.daily)) return this.openDaily()
    this.reset('play')
  }

  /**
   * The finished round as a challenge for a friend. Null when there is nothing to beat, and for
   * the daily round: its link would allow practising it without end.
   */
  createChallenge(name: string): Challenge | null {
    const { seed, score, phase } = this.round
    if (this.daily || phase !== 'done' || score === 0) return null
    return { seed, score, name: cleanName(name), best: this.bestThrow && toShared(this.bestThrow) }
  }

  /** Plays the best throw as a film. Null when there is none. */
  startFilm(): Film | null {
    this.endFilm()
    if (this.screen !== 'result' || !this.bestThrow) return null
    this.film = new Film(this.bestThrow)
    this.accumulator = 0
    sound.throw()
    return this.film
  }

  /** Back to the replay. */
  endFilm() {
    if (!this.film) return
    this.film.dispose()
    this.film = null
    this.accumulator = 0
    this.replay?.restart()
  }

  private newRound() {
    return new Round(this.challenge?.seed ?? this.daily?.seed ?? newSeed())
  }

  /** The friend's best throw, for the intro. Skipped if it would not go in on this device. */
  private rivalReplay() {
    if (this.screen !== 'intro' || !this.challenge) return null
    const record = toRecord(this.challenge)
    return record && landsHere(record) ? new Replay(record) : null
  }

  private reset(screen: Screen) {
    sound.endVisit()
    this.endFilm()
    this.still = false
    this.replay?.dispose()
    this.round.dispose()
    this.screen = screen
    this.round = this.newRound()
    this.replay = this.rivalReplay()
    this.bestThrow = null
    this.squeeze = 0
    this.holding = false
    this.accumulator = 0
    this.alpha = 0
    this.pace = 1
    this.slowFor = 0
    this.finishIn = null
    this.view = this.freshView()
    this.notify()
  }

  press(sample: Sample) {
    if (this.screen !== 'play' || !this.round.canThrow) return
    if (this.daily && this.round.phase === 'ready' && !this.canTry(this.daily)) return this.openDaily()
    this.holding = true
    this.samples = [sample]
    this.drag = { x: 0, y: 0 }
  }

  move(sample: Sample) {
    if (!this.holding) return
    const before = this.samples[this.samples.length - 1]
    this.drag = { x: this.drag.x + sample.x - before.x, y: this.drag.y + sample.y - before.y }
    this.samples.push(sample)
    // A long hold can collect thousands; only the last moments matter.
    if (this.samples.length > 200) this.samples.splice(0, 100)
  }

  release(sample: Sample) {
    if (!this.holding) return
    this.move(sample)
    this.holding = false
    const flick = readFlick(this.samples)
    if (!flick) return
    const first = this.round.phase === 'ready'
    const record = this.round.throwItem(toThrow(flick, this.squeeze, 0))
    if (!record) return
    this.squeeze = 0
    sound.throw()
    if (first && this.daily) this.saveTry(startTry(recordFor(this.daily.day, loadDaily())))
    this.update({ phase: this.round.phase, lastThrow: { flick, input: record.input } })
  }

  /** The browser took the gesture away: keep the item in hand. */
  cancel() {
    this.holding = false
  }

  frame(delta: number) {
    if (this.still) return
    // After a pause (hidden tab), continue instead of catching up.
    const dt = Math.min(delta, 0.1)
    this.setPace(dt)
    this.accumulator += dt * (this.replay && !this.film ? REPLAY_SPEED : this.pace)
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP
      this.step()
    }
    this.alpha = this.accumulator / STEP
    if (this.finishIn !== null && (this.finishIn -= dt) <= 0) this.finish()
    sound.fan(fanAngle(this.sim.tick))
  }

  private setPace(dt: number) {
    if (this.film) {
      if (this.film.advance(dt)) sound.cut(this.film.shot === 'card')
      this.pace = this.film.pace
      return sound.pace(this.pace)
    }
    const slow = !this.replay && this.slowFor < FINALE.maxSeconds && isFinale(this.round)
    if (slow) this.slowFor += dt
    this.pace = nextPace(this.pace, slow, dt)
    sound.pace(this.pace)
  }

  private step() {
    if (this.film) return this.stepFilm(this.film)
    if (this.replay) {
      for (const event of this.replay.step()) {
        if (event.type === 'impact') sound.impact(event.item.kind, event.surface, event.speed * 0.4, event.at)
      }
      return
    }
    this.stepSqueeze()
    for (const event of this.round.step()) this.react(event)
    this.syncClock()
  }

  private stepFilm(film: Film) {
    const before = film.hit
    for (const event of film.step()) {
      if (event.type === 'impact') sound.impact(event.item.kind, event.surface, event.speed, event.at)
    }
    if (film.hit && film.hit !== before) sound.hit(streakOf(film.hit.combo))
  }

  private stepSqueeze() {
    if (!this.holding || this.squeeze >= 1) return
    const before = squeezeStage(this.squeeze)
    this.squeeze = Math.min(1, this.squeeze + STEP / GESTURE.squeezeSeconds)
    if (squeezeStage(this.squeeze) === before) return
    sound.squeeze(this.round.item)
    vibrate(8)
  }

  private react(event: RoundEvent) {
    const { round } = this
    switch (event.type) {
      case 'impact':
        return sound.impact(event.kind, event.surface, event.speed, event.at)
      case 'hit':
        sound.hit(round.streak)
        vibrate(35)
        return this.update({
          score: round.score,
          combo: round.combo,
          lastHit: { id: round.hits, score: event.score, spot: event.record.spot },
        })
      case 'miss':
        return this.update({ combo: round.combo })
      case 'binMoved':
        return sound.binMoved()
      case 'visit':
        sound.visit(event.phase)
        if (event.phase === 'knock') vibrate(60)
        if (event.phase === 'caught') vibrate([80, 60, 160])
        return this.update({ visit: event.phase, combo: round.combo })
      case 'timeUp':
        this.holding = false
        sound.timeUp()
        return this.update({ phase: round.phase, visit: round.visit })
      case 'done':
        // The rules are done with the round, the player not yet.
        this.finishIn = this.lastThrowHit() ? FINALE.celebrate : FINALE.sigh
        return
    }
  }

  /** Clock-driven values change on their own, so compare instead of updating every step. */
  private syncClock() {
    const { secondsLeft, phase } = this.round
    if (secondsLeft === this.view.secondsLeft) return
    if (phase === 'playing' && secondsLeft <= WARNING_SECONDS) sound.tick()
    this.update({ secondsLeft })
  }

  private lastThrowHit() {
    const { throws } = this.round
    return throws[throws.length - 1]?.score !== undefined
  }

  private finish() {
    const { round } = this
    this.finishIn = null
    const newBest = round.score > this.best
    if (newBest) {
      this.best = round.score
      saveBest(round.score)
    }
    this.bestThrow = findBestThrow(round.throws)
    this.replay = this.bestThrow && new Replay(this.bestThrow)
    const improved = this.finishDaily()
    this.screen = 'result'
    this.pace = 1
    this.update({
      screen: this.screen,
      phase: round.phase,
      result: {
        score: round.score,
        best: this.best,
        newBest,
        hits: round.hits,
        throws: round.throws.length,
        bestStreak: round.bestStreak,
        replayed: this.bestThrow?.score,
        outcome: this.challenge ? outcomeOf(round.score, this.challenge.score) : undefined,
        improved,
      },
    })
  }

  private saveTry(record: DailyRecord) {
    if (!this.daily) return
    saveDaily(record)
    this.view = { ...this.view, daily: dailyView(this.daily, record, true) }
  }

  /** Says if this try is better than the earlier ones of the day. */
  private finishDaily(): boolean {
    const before = this.view.daily
    if (!this.daily || !before) return false
    const saved = loadDaily()
    // Another tab can have started the next day already. Then this round no longer counts.
    if (saved && saved.day !== this.daily.day) return false
    const { day, used, best, marks, streak } = saved ?? before
    const record = { day, used, best, marks, streak }
    const after = finishTry(record, this.round.score, marksOf(this.round.throws))
    this.saveTry(after)
    return best !== null && after !== record
  }

  private freshView(): View {
    const { phase, secondsLeft, score, combo, visit } = this.round
    const rival = this.challenge ? { name: this.challenge.name, score: this.challenge.score } : undefined
    const daily = this.daily ? dailyView(this.daily) : undefined
    return { screen: this.screen, rival, daily, phase, secondsLeft, score, combo, visit }
  }

  private update(change: Partial<View>) {
    this.view = { ...this.view, ...change }
    this.notify()
  }

  private notify() {
    this.listeners.forEach((listener) => listener())
  }
}

/** started: the try being played is one of those already used. */
function dailyView({ day, number }: DailyRound, record = recordFor(day, loadDaily()), started = false): DailyView {
  return { ...record, number, attempt: record.used + (started ? 0 : 1), left: triesLeft(record) }
}
