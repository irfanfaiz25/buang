import type { ItemKind } from './config'
import type { Surface } from './sim'

/** Placeholder sounds made from filtered noise. Recorded sounds replace them in step 4. */
let ctx: AudioContext | undefined
let noise: AudioBuffer | undefined

/** Browsers only allow audio after a user gesture, so call this from one. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  } catch {
    // The game works without sound.
  }
}

interface Burst {
  frequency: number
  seconds: number
  volume: number
  delay?: number
  /** Higher values ring more. */
  ring?: number
}

function burst({ frequency, seconds, volume, delay = 0, ring = 1 }: Burst) {
  if (!ctx || ctx.state !== 'running' || volume <= 0) return
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const start = ctx.currentTime + delay
  const source = ctx.createBufferSource()
  source.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = frequency
  filter.Q.value = ring
  const gain = ctx.createGain()
  // A narrow filter lets less noise through, so make up for it.
  gain.gain.setValueAtTime(volume * Math.sqrt(ring), start)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(start, Math.random() * 0.4, seconds)
}

const SQUEEZE: Record<ItemKind, Omit<Burst, 'delay'>> = {
  paper: { frequency: 3800, seconds: 0.04, volume: 0.35 },
  can: { frequency: 1900, seconds: 0.06, volume: 0.3, ring: 8 },
  bag: { frequency: 6200, seconds: 0.07, volume: 0.22 },
}

export const sound = {
  squeeze(kind: ItemKind) {
    const base = SQUEEZE[kind]
    for (let i = 0; i < 4; i++) {
      burst({ ...base, frequency: base.frequency * (0.7 + Math.random() * 0.6), delay: i * 0.03 + Math.random() * 0.02 })
    }
  },
  throw: () => burst({ frequency: 900, seconds: 0.18, volume: 0.25 }),
  impact(kind: ItemKind, surface: Surface, speed: number) {
    const force = Math.min(speed / 6, 1)
    if (surface === 'soft') return burst({ frequency: 240, seconds: 0.12, volume: force * 0.7 })
    if (kind === 'can') burst({ frequency: 2400, seconds: 0.16, volume: force * 0.5, ring: 14 })
    else burst({ frequency: kind === 'bag' ? 2600 : 1300, seconds: 0.07, volume: force * (kind === 'bag' ? 0.25 : 0.5) })
    if (surface === 'furniture') burst({ frequency: 260, seconds: 0.1, volume: force * 0.6, ring: 4 })
    if (surface === 'bin') burst({ frequency: 420, seconds: 0.16, volume: force * 0.6 })
  },
  hit() {
    burst({ frequency: 300, seconds: 0.25, volume: 0.8 })
    burst({ frequency: 3200, seconds: 0.12, volume: 0.3, delay: 0.05 })
  },
  binMoved: () => burst({ frequency: 200, seconds: 0.2, volume: 0.7 }),
  knock() {
    for (const delay of [0, 0.18, 0.36]) burst({ frequency: 170, seconds: 0.12, volume: 1.4, ring: 3, delay })
  },
  tick: () => burst({ frequency: 1500, seconds: 0.04, volume: 0.4, ring: 10 }),
  timeUp: () => burst({ frequency: 500, seconds: 0.6, volume: 0.7, ring: 12 }),
}
