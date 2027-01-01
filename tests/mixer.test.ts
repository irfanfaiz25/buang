import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Mixer } from '../src/audio/mixer'

const param = () => ({ value: 0, setTargetAtTime(value: number) { this.value = value } })
const made: FakeContext[] = []

/** Only as much of the browser's player as the mixer uses. */
class FakeContext {
  state = 'suspended'
  currentTime = 0
  allowed = true
  destination = {}
  gains: ReturnType<typeof param>[] = []
  sources = 0
  constructor() { made.push(this) }
  async resume() { if (this.allowed) this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
  node(extra: object) { return { connect: (next: object) => next, ...extra } }
  createDynamicsCompressor() { return this.node({ threshold: param(), ratio: param(), attack: param(), release: param() }) }
  createGain() {
    const gain = param()
    this.gains.push(gain)
    return this.node({ gain })
  }
  createStereoPanner() { return this.node({ pan: param() }) }
  createBufferSource() {
    this.sources++
    return this.node({ playbackRate: param(), start() {} })
  }
}

const page = { hidden: false }

beforeEach(() => {
  made.length = 0
  page.hidden = false
  vi.useFakeTimers()
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal('document', page)
  vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }))
  vi.stubGlobal('OfflineAudioContext', class {
    async decodeAudioData() {
      return { sampleRate: 44100, getChannelData: () => new Float32Array(44100).fill(0.8, 2205) }
    }
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Lets time pass for the page, and for the player if its clock works. */
async function wait(ms: number, clockWorks = true) {
  if (clockWorks) for (const ctx of made) if (ctx.state === 'running') ctx.currentTime += ms / 1000
  await vi.advanceTimersByTimeAsync(ms)
}

it('tries again when the first touch was not allowed to start the sound', async () => {
  const mixer = new Mixer()
  mixer.unlock(false)
  made[0].state = 'suspended'
  mixer.unlock(true)
  await wait(0)
  expect(made[0].state).toBe('running')
  expect(made).toHaveLength(1)
})

it('plays loops at the asked volume when they arrive after the first touch', async () => {
  const mixer = new Mixer()
  mixer.setLoop('street', 0.22)
  mixer.unlock(true)
  await mixer.load()
  expect(made[0].gains.map((gain) => gain.value)).toContain(0.22)
})

it('continues after an interruption at the next touch', async () => {
  const mixer = new Mixer()
  mixer.unlock(true)
  await wait(1000)
  made[0].state = 'interrupted'
  mixer.unlock(true)
  await wait(1000)
  expect(made[0].state).toBe('running')
  expect(made).toHaveLength(1)
})

it.each(['stands still', 'never continues'])('replaces a player that %s, loops included', async (problem) => {
  const mixer = new Mixer()
  mixer.setLoop('street', 0.22)
  await mixer.load()
  mixer.unlock(true)
  await wait(1000)
  if (problem === 'never continues') Object.assign(made[0], { state: 'interrupted', allowed: false })
  mixer.unlock(true)
  await wait(1000, false)
  mixer.unlock(true)
  await wait(1000)
  expect(made).toHaveLength(2)
  expect(made[0].state).toBe('closed')
  expect(made[1].state).toBe('running')
  expect(made[1].sources).toBe(2)
  expect(made[1].gains.map((gain) => gain.value)).toContain(0.22)
  mixer.unlock(true)
  await wait(1000)
  expect(made).toHaveLength(2)
})

it('is quiet while the page is hidden, and does not take that for a fault', async () => {
  const mixer = new Mixer()
  mixer.unlock(true)
  page.hidden = true
  mixer.followPage()
  await wait(1000)
  expect(made[0].state).toBe('suspended')
  page.hidden = false
  mixer.followPage()
  mixer.unlock(true)
  await wait(1000)
  expect(made[0].state).toBe('running')
  expect(made).toHaveLength(1)
})
