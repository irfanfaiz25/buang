/**
 * Decides whether this device needs a lighter picture. Careful on purpose: a strong phone that is
 * busy for a moment, or held at 30 frames a second to save its battery, must keep the full picture.
 *
 * 1. Only a stutter that lasts starts a trial of the light picture.
 * 2. The trial is undone when it does not clearly help.
 * 3. The next round starts with the full picture again, until two rounds agreed.
 */

/** The light picture has this share of the full resolution. It never goes lower. */
export const LIGHT_SCALE = 0.75
/** Seconds. Times are judged in windows, and the first moment after a change does not count. */
const WINDOW = 4
const SETTLE = 1
/** Longer than this is a missed frame on a 60 Hz screen, and not yet a problem on a faster one (ms). */
const LATE_MS = 25
/** One long hitch must not decide about a whole window (ms). */
const LONGEST_MS = 100
/** The game stutters when this share of the frames is late, in this many windows in a row. */
const STRAINED = 0.1
const WINDOWS = 2
/** The light picture helps when it halves the late frames, or makes all frames this much shorter. */
const FEWER_LATE = 0.5
const SHORTER = 0.85
/** Trials without success in one visit, after which the full picture stays. */
const TRIALS = 2
/** Rounds in which the light picture helped, after which it stays. */
export const PROOF = 2

interface Pace {
  /** Share of the frames that came late. */
  late: number
  /** Average time between frames (ms). */
  mean: number
}

/** Adds up frames until a window is full. */
class Window {
  private time = 0
  private frames = 0
  private late = 0

  add(ms: number): Pace | null {
    this.time += Math.min(ms, LONGEST_MS)
    this.frames++
    if (ms > LATE_MS) this.late++
    if (this.time < WINDOW * 1000) return null
    const pace = { late: this.late / this.frames, mean: this.time / this.frames }
    this.time = this.frames = this.late = 0
    return pace
  }
}

const helps = (before: Pace, after: Pace) => after.late <= before.late * FEWER_LATE || after.mean <= before.mean * SHORTER

type State = 'off' | 'watching' | 'trial' | 'settled'

export class PictureQuality {
  light: boolean
  private state: State = 'off'
  private window = new Window()
  private settle = 0
  private strained = 0
  private before: Pace = { late: 0, mean: 0 }
  private calmWindows = 0
  private failures = 0

  /** proof: rounds in which the light picture helped before. remember: called when that changes. */
  constructor(
    private proof: number,
    private readonly remember: (proof: number) => void,
  ) {
    this.light = proof >= PROOF
  }

  startRound() {
    this.light = this.proof >= PROOF
    this.calmWindows = 0
    this.watch(this.light || this.failures >= TRIALS ? 'off' : 'watching')
  }

  /** Call for every frame of a round, with the time since the one before. */
  frame(ms: number) {
    if (this.state === 'off' || this.state === 'settled') return
    if (this.settle > 0) {
      this.settle -= ms / 1000
      return
    }
    const pace = this.window.add(ms)
    if (!pace) return
    if (this.state === 'trial') this.judge(pace)
    else this.check(pace)
  }

  endRound() {
    // A full round without trouble takes back what an earlier one seemed to prove.
    if (this.state === 'watching' && this.calmWindows >= 5 && this.proof > 0) this.prove(0)
    this.state = 'off'
  }

  private check(pace: Pace) {
    if (pace.late < STRAINED) {
      this.strained = 0
      this.calmWindows++
      return
    }
    this.calmWindows = 0
    if (++this.strained < WINDOWS) return
    this.before = pace
    this.light = true
    this.watch('trial')
  }

  private judge(pace: Pace) {
    if (helps(this.before, pace)) {
      this.state = 'settled'
      this.prove(this.proof + 1)
      return
    }
    this.light = false
    this.failures++
    this.state = 'settled'
  }

  private watch(state: State) {
    this.state = state
    this.window = new Window()
    this.settle = SETTLE
    this.strained = 0
  }

  private prove(proof: number) {
    this.proof = proof
    this.remember(proof)
  }
}
