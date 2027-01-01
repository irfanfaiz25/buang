/** Finds the pieces of sounds.mp3, made by sound/build.mjs. */

export interface Samples {
  sampleRate: number
  data: Float32Array
}

/**
 * How many seconds later than written the sound really is. MP3 adds silence at the start and
 * browsers remove different amounts of it, so the file begins with a click at a known moment.
 */
export function findShift({ sampleRate, data }: Samples, mark: number): number {
  const end = Math.min(data.length, Math.round((mark + 0.09) * sampleRate))
  let loudest = 0
  for (let i = 0; i < end; i++) loudest = Math.max(loudest, Math.abs(data[i]))
  if (loudest < 0.1) throw new Error('Sound file has no start mark')
  for (let i = 0; i < end; i++) if (Math.abs(data[i]) > loudest / 2) return i / sampleRate - mark
  return 0
}

/** Picks one of several, but never the same twice in a row. */
export function pickOther(count: number, last: number | undefined, random = Math.random): number {
  if (last === undefined || count < 2) return Math.floor(random() * count)
  const pick = Math.floor(random() * (count - 1))
  return pick >= last ? pick + 1 : pick
}
