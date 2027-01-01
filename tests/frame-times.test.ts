import { expect, test } from 'vitest'
import { reportFrames } from '../src/ui/frame-times'

test('no frames give no report', () => expect(reportFrames([])).toBeNull())

test('averages over time, and keeps hitches visible', () => {
  const report = reportFrames([...Array<number>(98).fill(10), 60, 160])!
  expect(report.fps).toBeCloseTo(100000 / 1200)
  expect(report.slowest).toBeCloseTo(100)
  expect(report).toMatchObject({ hitches: 2, worst: 160 })
})
