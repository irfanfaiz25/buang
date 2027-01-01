import fanUrl from '../assets/fan.mp3?url'
import soundsUrl from '../assets/sounds.mp3?url'
import places from '../assets/sounds.json'
import streetUrl from '../assets/street.mp3?url'
import { findShift, pickOther } from './sprite'

export type ClipName = keyof typeof places.clips
type LoopName = keyof typeof places.loops

export interface PlayOptions {
  /** 1 is as loud as recorded sounds get. */
  volume?: number
  /** Playback speed. Lower also sounds deeper and bigger. */
  rate?: number
  /** -1 is left, 1 is right. */
  pan?: number
  /** Seconds from now. */
  delay?: number
}

/** Leaves room for the loudest moments. */
const LEVEL = 0.85
/** How long a player gets to start before it counts as stuck. */
const CHECK_MS = 700
const LOOP_URLS: Record<LoopName, string> = { street: streetUrl, fan: fanUrl }

/**
 * Plays recorded sounds. Everything here may be missing (blocked audio, a failed download): the
 * game then goes on in silence.
 */
export class Mixer {
  private ctx?: AudioContext
  private master?: GainNode
  /** The last step before the speaker. */
  private output?: AudioNode
  private bank?: AudioBuffer
  private shift = 0
  private readonly loops = new Map<LoopName, AudioBuffer>()
  private readonly running = new Map<LoopName, { source: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }>()
  private readonly last = new Map<ClipName, number>()
  /** What was last asked of each loop, also while it cannot play yet. */
  private readonly wanted = new Map<LoopName, { volume: number; pan: number }>()
  private silent = false
  private speed = 1
  private stuck = false
  private check?: ReturnType<typeof setTimeout>

  /** Downloads and unpacks everything ahead of time, so the first sound is not late. */
  async load() {
    try {
      // Unpacking works before the first touch, playing does not.
      const unpacker = new OfflineAudioContext(1, 1, 44100)
      const get = async (url: string) => {
        const response = await fetch(url)
        if (!response.ok) throw new Error(`Sound not found: ${url}`)
        return unpacker.decodeAudioData(await response.arrayBuffer())
      }
      const names = Object.keys(LOOP_URLS) as LoopName[]
      const [bank, ...loops] = await Promise.all([get(soundsUrl), ...names.map((name) => get(LOOP_URLS[name]))])
      this.shift = findShift({ sampleRate: bank.sampleRate, data: bank.getChannelData(0) }, places.mark)
      this.bank = bank
      names.forEach((name, i) => this.loops.set(name, loops[i]))
      this.startLoops()
    } catch (error) {
      console.warn('Playing without sound', error)
    }
  }

  /**
   * Starts the sound, or brings it back after a phone call, another app or a locked screen stopped
   * it. Call on every touch: a stopped player is not always allowed to continue by itself.
   * certain: the browser accepts this kind of gesture as permission.
   */
  unlock(certain: boolean) {
    try {
      if (this.stuck) this.discard()
      const ctx = (this.ctx ??= this.open())
      if (ctx.state !== 'running') this.resume()
      this.startLoops()
      if (certain) this.checkSoon(ctx)
    } catch {
      // The game works without sound.
    }
  }

  /** No street noise from a tab nobody looks at. Call whenever the page is shown or hidden. */
  followPage() {
    if (document.hidden) void this.ctx?.suspend().catch(() => {})
    else this.resume()
  }

  mute(silent: boolean) {
    this.silent = silent
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(silent ? 0 : LEVEL, this.ctx.currentTime, 0.02)
  }

  /** Returns how to stop it early, also before it starts. */
  play(name: ClipName, { volume = 1, rate = 1, pan = 0, delay = 0 }: PlayOptions = {}): (() => void) | undefined {
    const out = this.ready()
    if (!out || !this.bank || volume <= 0.01) return
    const versions = places.clips[name]
    const pick = pickOther(versions.length, this.last.get(name))
    this.last.set(name, pick)
    const [start, seconds] = versions[pick]
    const source = out.ctx.createBufferSource()
    source.buffer = this.bank
    // A few percent off each time: no two real sounds are equal.
    source.playbackRate.value = rate * this.speed * (0.96 + Math.random() * 0.08)
    const gain = out.ctx.createGain()
    gain.gain.value = volume
    const place = out.ctx.createStereoPanner()
    place.pan.value = pan
    source.connect(gain).connect(place).connect(out.master)
    source.start(out.ctx.currentTime + delay, start + this.shift, seconds)
    return () => source.stop()
  }

  /** A soft bell-like note, for feedback that is not a thing in the room. */
  note(frequency: number, { volume = 0.2, seconds = 0.5, delay = 0 } = {}) {
    const out = this.ready()
    if (!out) return
    const start = out.ctx.currentTime + delay
    // A wooden bar: a tone and a short, much higher one.
    for (const [times, share, length] of [[1, 1, seconds], [3.93, 0.25, seconds * 0.3]]) {
      const tone = out.ctx.createOscillator()
      tone.frequency.value = frequency * times
      const gain = out.ctx.createGain()
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(volume * share, start + 0.004)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
      tone.connect(gain).connect(out.master)
      tone.start(start)
      tone.stop(start + length)
    }
  }

  /** Volume and side of a sound that never stops. */
  setLoop(name: LoopName, volume: number, pan = 0) {
    this.wanted.set(name, { volume, pan })
    const loop = this.running.get(name)
    if (!loop || !this.ctx) return
    loop.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.25)
    loop.pan.pan.value = pan
  }

  /** Plays everything slower and deeper, for slow motion. 1 is normal. */
  setSpeed(speed: number) {
    if (speed === this.speed) return
    this.speed = speed
    for (const { source } of this.running.values()) source.playbackRate.value = speed
  }

  /** Everything that is heard, for a recording. Nothing without sound. Call stop when done. */
  record(): { track: MediaStreamTrack; stop: () => void } | null {
    const { output } = this
    if (!output || !this.ready()) return null
    const copy = (output.context as AudioContext).createMediaStreamDestination()
    output.connect(copy)
    return { track: copy.stream.getAudioTracks()[0], stop: () => output.disconnect(copy) }
  }

  private ready() {
    const { ctx, master } = this
    return ctx && master && ctx.state === 'running' && !this.silent ? { ctx, master } : null
  }

  private open() {
    const ctx = new AudioContext()
    // Several loud sounds at once would crackle without this.
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 8
    limiter.attack.value = 0.002
    limiter.release.value = 0.15
    this.master = ctx.createGain()
    this.master.gain.value = this.silent ? 0 : LEVEL
    this.master.connect(limiter).connect(ctx.destination)
    this.output = limiter
    return ctx
  }

  private resume() {
    void this.ctx?.resume().catch(() => {})
  }

  /** Phones can leave a player that never continues, or says it is running while its clock stands still. */
  private checkSoon(ctx: AudioContext) {
    if (this.check !== undefined) return
    const before = ctx.currentTime
    this.check = setTimeout(() => {
      this.check = undefined
      if (!document.hidden) this.stuck = ctx.state !== 'running' || ctx.currentTime === before
    }, CHECK_MS)
  }

  /** The next one starts from nothing, with the recordings that are already here. */
  private discard() {
    void this.ctx?.close().catch(() => {})
    this.ctx = undefined
    this.master = undefined
    this.output = undefined
    this.running.clear()
    this.stuck = false
  }

  private startLoops() {
    if (!this.ctx || !this.master) return
    for (const [name, buffer] of this.loops) {
      if (this.running.has(name)) continue
      const { start, seconds } = places.loops[name]
      const source = this.ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.loopStart = start
      source.loopEnd = start + seconds
      const gain = this.ctx.createGain()
      const wanted = this.wanted.get(name)
      gain.gain.value = 0
      gain.gain.setTargetAtTime(wanted?.volume ?? 0, this.ctx.currentTime, 0.25)
      const pan = this.ctx.createStereoPanner()
      pan.pan.value = wanted?.pan ?? 0
      source.playbackRate.value = this.speed
      source.connect(gain).connect(pan).connect(this.master)
      source.start(0, start)
      this.running.set(name, { source, gain, pan })
    }
  }
}

export const mixer = new Mixer()
