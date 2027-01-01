/** A frame this long is felt as a hitch, whatever the average says. */
export const HITCH_MS = 50

export type FrameReport = { fps: number; slowest: number; hitches: number; worst: number }

/** Sums up the time between frames, in milliseconds. Null without frames. */
export function reportFrames(times: readonly number[]): FrameReport | null {
  if (times.length === 0) return null
  const sorted = [...times].sort((a, b) => a - b)
  const total = sorted.reduce((sum, ms) => sum + ms, 0)
  // The pace of the slowest 5%: what the stutter feels like next to the average.
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
  return {
    fps: (1000 * sorted.length) / total,
    slowest: 1000 / p95,
    hitches: sorted.filter((ms) => ms > HITCH_MS).length,
    worst: sorted[sorted.length - 1],
  }
}
