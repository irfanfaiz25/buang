import { cleanName, outcomeOf, toRecord, toShared, type Challenge, type Outcome } from './challenge'
import type { Champion } from './board'
import { decodeChallenge } from './challenge-link'
import { dayOf } from '../../worker/stats'
import { TRIES, finishTry, marksOf, numberOf, recordFor, startTry, triesLeft, type DailyRecord, type DailyRound, type ListEntry } from './daily'
import type { DailyHandout, WeekHandout } from './daily-messages'
import { FINALE, GESTURE, STEP, squeezeStage, type BinSpot } from './config'
import { Film } from './film'
import { isFinale, nextPace } from './finale'
import { readFlick, toThrow, type Flick, type Sample, type ThrowInput } from './gesture'
import { listOf, type ListKind } from './lists'
import { newSeed } from './random'
import { encodeThrows } from './log-code'
import { Replay, findBestThrow, landsHere } from './replay'
import { logOf } from './round-log'
import { Round, type Phase, type RoundEvent, type ThrowRecord } from './round'
import { streakOf, type HitScore } from './scoring'
import { loadBest, loadDaily, loadWeekly, saveBest, saveDaily, saveWeekly } from './storage'
import { sound } from '../audio/sound'
import type { VisitPhase } from './visit'
import { enterWeek, finishRound, weekFor } from './weekly'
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

/** Fetches today's round. Says 'outdated' when this page has older rules than the server. */
export type GetRound = () => Promise<DailyHandout | 'outdated'>

/** What the interface shows. Replaced, never edited, whenever something changes. */
export interface View {
  screen: Screen
  rival?: Rival
  /** Missing outside the daily challenge, and until its round has arrived. */
  daily?: DailyView
  /** Why the daily screen has no round yet. */
  waiting?: 'loading' | 'failed' | 'outdated'
  phase: Phase
  secondsLeft: number
  score: number
  combo: number
  visit: VisitPhase
  lastHit?: LastHit
  lastThrow?: { flick: Flick; input: ThrowInput }
  result?: Result
  /** Whose best throw plays, over the other screens. */
  watching?: Champion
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
  /** Plays instead of the replay while a video of it is made. */
  film: Film | null = null
  /** Stops the scene, for when something else is looked at. */
  still = false
  round: Round
  view: View

  private challenge: Challenge | null
  private daily: DailyRound | null = null
  /** Milliseconds the server's clock is ahead of this device. */
  private ahead = 0
  /** Changes with every new screen, so an answer that comes too late is ignored. */
  private screens = 0
  private screen: Screen
  private best = loadBest()
  private bestThrow: ThrowRecord | null = null
  /** The throw this screen shows by itself. */
  private ownReplay: Replay | null = null
  /** Somebody else's throw, shown instead for a while. */
  private guestReplay: Replay | null = null
  private samples: Sample[] = []
  private accumulator = 0
  /** Real seconds of slow motion in this round. */
  private slowFor = 0
  /** Real seconds until the result appears. Null while the round still runs. */
  private finishIn: number | null = null
  private listeners = new Set<() => void>()

  constructor(challenge: Challenge | null = null, private readonly getRound: GetRound = () => Promise.reject(new Error('No server'))) {
    this.challenge = challenge
    this.screen = challenge ? 'intro' : 'play'
    this.round = this.newRound()
    this.ownReplay = this.rivalReplay()
    this.view = this.freshView()
  }

  /** The throw that plays in a loop, if any. */
  get replay() {
    return this.guestReplay ?? this.ownReplay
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

  /** The time according to the server, once it has answered. */
  now = () => Date.now() + this.ahead

  /** Shows today's challenge. Asks the server for the round once a day; after that it also works offline. */
  async openDaily(): Promise<void> {
    this.challenge = null
    const saved = loadDaily()
    this.daily = saved?.day === dayOf(this.now()) ? saved : null
    this.reset('daily')
    if (this.daily) return
    this.update({ waiting: 'loading' })
    const screen = this.screens
    const handout = await this.getRound().catch(() => 'failed' as const)
    if (this.screens !== screen) return
    if (typeof handout === 'string') return this.update({ waiting: handout })
    this.ahead = handout.now - Date.now()
    const record = recordFor(handout.round, loadDaily())
    saveDaily(record)
    this.daily = record
    this.reset('daily')
  }

  /** Today's challenge as it stands on this device, without asking the server. */
  today(): { day: string; number: number; left: number } {
    const day = dayOf(this.now())
    const saved = loadDaily()
    return { day, number: numberOf(day), left: saved?.day === day ? triesLeft(saved) : TRIES }
  }

  /** What this device has for the running list. Null before it took part. */
  entry(kind: ListKind): ListEntry | null {
    if (kind === 'week') return this.week()
    // A try can end just after midnight. Its screen stays with the day it belongs to.
    if (this.view.daily) return this.view.daily
    const saved = loadDaily()
    return saved?.day === listOf('day', this.now()) ? saved : null
  }

  private week = () => weekFor(listOf('week', this.now()), loadWeekly())

  /** Puts the player on a public list, or under another name. Sending is up to the interface. */
  joinBoard(kind: ListKind, name: string) {
    this.changeEntry(this.entry(kind)?.day, { name: cleanName(name), sent: 0 })
  }

  leaveBoard(kind: ListKind) {
    this.changeEntry(this.entry(kind)?.day, { name: null, sent: 0 })
  }

  /** The server has this score now. */
  markSent(day: string, score: number) {
    this.changeEntry(day, { sent: score })
  }

  /** The server lets this device on the list of the week. Its clock decides which week that is. */
  enterWeek(handout: WeekHandout): ListEntry {
    this.ahead = handout.now - Date.now()
    const record = enterWeek(loadWeekly() ?? this.week(), handout)
    saveWeekly(record)
    this.update({})
    return record
  }

  /** Only while that list is still the one on this device: another tab can have gone on. */
  private changeEntry(day: string | undefined, change: Partial<Pick<ListEntry, 'name' | 'sent'>>) {
    const [daily, weekly] = [loadDaily(), loadWeekly()]
    if (weekly && weekly.day === day) saveWeekly({ ...weekly, ...change })
    if (daily && daily.day === day) saveDaily({ ...daily, ...change })
    const shown = this.view.daily
    this.update(shown && shown.day === day ? { daily: { ...shown, ...change } } : {})
  }

  /** False when the day is over or the tries are used up, also in another tab. */
  private canTry({ day }: DailyRound) {
    const today = this.today()
    return today.day === day && today.left > 0
  }

  /** Starts a new round: the same one again during a challenge, otherwise a fresh one. */
  restart() {
    if (this.daily && !this.canTry(this.daily)) return void this.openDaily()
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

  /** Shows the best throw of somebody on the list. False when this device cannot. */
  watch(champion: Champion): boolean {
    const challenge = champion.best ? decodeChallenge(champion.best) : null
    const record = challenge && toRecord(challenge)
    if (this.screen === 'play' || !record || !landsHere(record)) return false
    this.endWatching()
    this.guestReplay = new Replay(record)
    this.accumulator = 0
    this.update({ watching: champion })
    return true
  }

  endWatching() {
    if (!this.guestReplay) return
    this.guestReplay.dispose()
    this.guestReplay = null
    this.accumulator = 0
    this.ownReplay?.restart()
    this.update({ watching: undefined })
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
    this.screens++
    sound.endVisit()
    this.endFilm()
    this.still = false
    this.ownReplay?.dispose()
    this.guestReplay?.dispose()
    this.guestReplay = null
    this.round.dispose()
    this.screen = screen
    this.round = this.newRound()
    this.ownReplay = this.rivalReplay()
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
    if (this.daily && this.round.phase === 'ready' && !this.canTry(this.daily)) return void this.openDaily()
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
    if (first && this.daily) this.saveTry(startTry(recordFor(this.daily, loadDaily())))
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
    this.ownReplay = this.bestThrow && new Replay(this.bestThrow)
    const improved = this.finishDaily()
    this.finishWeekly()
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
    const record = saved ?? before
    const { score, throws } = this.round
    const after = finishTry(record, score, marksOf(throws), encodeThrows(logOf(this.round).throws))
    this.saveTry(after)
    return record.best !== null && after !== record
  }

  /** A friend's round can be practised, and the one of the day has a list of its own. */
  private finishWeekly() {
    if (this.daily || this.challenge) return
    const { score, seed } = this.round
    saveWeekly(finishRound(this.week(), { score, seed, throws: encodeThrows(logOf(this.round).throws) }))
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
function dailyView(round: DailyRound, record = recordFor(round, loadDaily()), started = false): DailyView {
  return { ...record, attempt: record.used + (started ? 0 : 1), left: triesLeft(record) }
}
