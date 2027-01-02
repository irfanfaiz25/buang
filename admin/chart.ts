import { make, shape } from './dom'
import { formatDay, formatNumber } from './format'
import type { StatsDay } from './messages'
import { niceMax } from './numbers'

const HEIGHT = 190
const SPACE = { left: 38, top: 20, bottom: 24 }
const ROUND = 4
const WIDEST = 24

/** One bar per day. The last is today, which is not over. */
export function drawBars(parent: HTMLElement, days: StatsDay[], valueOf: (day: StatsDay) => number, name: string) {
  const width = parent.clientWidth
  const base = HEIGHT - SPACE.bottom
  const values = days.map(valueOf)
  const max = niceMax(Math.max(...values))
  const y = (value: number) => base - (value / max) * (base - SPACE.top)
  const slot = (width - SPACE.left) / days.length
  const thick = Math.min(WIDEST, slot * 0.78)
  const highest = values.indexOf(Math.max(...values))
  const every = days.length > 14 ? 7 : days.length > 7 ? 3 : 1

  const tip = make('div', { class: 'tip', hidden: true })
  const levels = [0, max / 2, max].map((value) =>
    shape('g', {},
      shape('line', { class: value ? 'level' : 'base', x1: SPACE.left, x2: width, y1: y(value), y2: y(value) }),
      shape('text', { x: SPACE.left - 7, y: y(value) + 4, 'text-anchor': 'end' }, formatNumber(value)),
    ),
  )
  const columns = days.map((day, i) => {
    const left = SPACE.left + slot * i
    const middle = left + slot / 2
    const top = y(values[i])
    const fromToday = days.length - 1 - i
    const column = shape('g', { class: 'column' },
      values[i] > 0 && shape('path', { class: fromToday ? 'bar' : 'bar unfinished', d: barPath(middle - thick / 2, top, thick, base) }),
      i === highest && values[i] > 0 && shape('text', { class: 'highest', x: middle, y: top - 6, 'text-anchor': 'middle' }, formatNumber(values[i])),
      fromToday % every === 0 && shape('text', { x: fromToday ? middle : width, y: HEIGHT - 5, 'text-anchor': fromToday ? 'middle' : 'end' }, fromToday ? formatDay(day.day) : 'Hari ini'),
      // Easier to hit than the bar.
      shape('rect', { class: 'hit', x: left, y: 0, width: slot, height: base }),
    )
    const point = () => {
      for (const other of columns) other.classList.toggle('on', other === column)
      tip.replaceChildren(make('b', {}, formatNumber(values[i])), formatDay(day.day, { weekday: 'long', day: 'numeric', month: 'short' }))
      tip.hidden = false
      const half = tip.offsetWidth / 2
      tip.style.left = `${Math.min(width - half, Math.max(half, middle))}px`
      tip.style.top = `${top}px`
    }
    column.onpointerenter = column.onpointerdown = point
    return column
  })
  parent.onpointerleave = () => {
    tip.hidden = true
    for (const column of columns) column.classList.remove('on')
  }
  const label = `${name} per hari, ${days.length} hari terakhir. Semua angkanya ada di tabel di bawah.`
  parent.replaceChildren(shape('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, role: 'img', 'aria-label': label }, ...levels, ...columns), tip)
}

/** Round at the top, straight on the line. */
function barPath(x: number, top: number, width: number, base: number): string {
  const r = Math.min(ROUND, base - top, width / 2)
  return `M${x} ${base}V${top + r}q0-${r} ${r}-${r}h${width - 2 * r}q${r} 0 ${r} ${r}V${base}Z`
}
