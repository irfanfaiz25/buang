import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { download } from '../src/boot/download'
import { FILES } from '../src/boot/files'
import { Progress } from '../src/boot/progress'

describe('progress', () => {
  it('weighs files by size and keeps 100 for the finished game', () => {
    const progress = new Progress({ big: 900, small: 100 })
    expect(progress.percent).toBe(0)
    progress.set('big', 450)
    expect(progress.percent).toBe(45)
    progress.set('big', 900)
    progress.set('small', 100)
    expect(progress.percent).toBe(99)
  })
  it('never goes back when a file starts again', () => {
    const progress = new Progress({ a: 100 })
    progress.set('a', 60)
    expect(progress.percent).toBe(60)
    progress.set('a', 0)
    expect(progress.percent).toBe(60)
  })
  it('knows the size of every file', () => {
    for (const name of Object.keys(FILES)) expect(__FILE_SIZES__[name].bytes, name).toBeGreaterThan(0)
    expect(Object.keys(__FILE_SIZES__).sort()).toEqual(Object.keys(FILES).sort())
  })
})

describe('download', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const good = () => new Response(new Uint8Array([1, 2, 3]))

  it('tries again after a lost connection', async () => {
    const answers = [() => Promise.reject(new TypeError('offline')), async () => new Response('', { status: 503 }), async () => good()]
    vi.stubGlobal('fetch', () => answers.shift()!())
    const seen: number[] = []
    const file = download('x', (bytes) => seen.push(bytes))
    await vi.runAllTimersAsync()
    expect([...new Uint8Array(await file)]).toEqual([1, 2, 3])
    expect(seen.at(-1)).toBe(3)
  })
  it('gives up in the end', async () => {
    const fetch = vi.fn(() => Promise.reject(new TypeError('offline')))
    vi.stubGlobal('fetch', fetch)
    const result = expect(download('x', () => {})).rejects.toThrow('offline')
    await vi.runAllTimersAsync()
    await result
    expect(fetch).toHaveBeenCalledTimes(4)
  })
  it('does not wait forever for a silent connection', async () => {
    let calls = 0
    vi.stubGlobal('fetch', (_: string, { signal }: RequestInit) =>
      ++calls > 1 ? Promise.resolve(good()) : new Promise((_, reject) => signal!.addEventListener('abort', () => reject(signal!.reason))),
    )
    const file = download('x', () => {})
    await vi.runAllTimersAsync()
    expect((await file).byteLength).toBe(3)
  })
})
