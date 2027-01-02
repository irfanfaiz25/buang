import { drawBars } from './chart'
import { byId, choices, fact, make, replace, warning } from './dom'
import { formatDay, formatNumber, formatTime } from './format'
import { STATS_DAYS, type StatsDay, type StatsView } from './messages'
import { METRICS, emptyDay, failing, lastDays, percent, sum, type Metric } from './numbers'

const LABELS: Record<Metric, string> = { opened: 'Dibuka', played: 'Main', daily: 'Harian', joined: 'Masuk papan', shared: 'Dibagikan' }
const TILES: Record<Metric, string> = { ...LABELS, opened: 'Game dibuka hari ini', daily: 'Tantangan harian' }
/** True for what a visit does once. The others can happen more often, so a share of the visits would mislead. */
const STEPS: [Metric, string, boolean][] = [
  ['opened', 'Buka game', true], ['played', 'Main', true], ['daily', 'Ikut tantangan harian', true], ['joined', 'Masuk papan skor', false], ['shared', 'Bagikan', false],
]
const RANGES = [14, STATS_DAYS]
const metrics = Object.keys(METRICS) as Metric[]

let view: StatsView | undefined
let range = RANGES[0]
let metric: Metric = 'opened'

export function showStatistics(next: StatsView) {
  view = next
  draw()
}

function draw() {
  if (!view) return
  const all = lastDays(view.days, view.today, STATS_DAYS)
  const today = all.at(-1)!
  const days = all.slice(-range)
  drawWarnings(today, view.limit)
  drawToday(today, all.at(-2) ?? emptyDay(''), view.now)
  choices(byId('ranges'), RANGES.map((days) => [days, `${days} hari`]), range, (next) => (range = next, draw()))
  choices(byId('metrics'), metrics.map((each) => [each, LABELS[each]]), metric, (next) => (metric = next, draw()))
  drawChart()
  drawTable(days)
  drawSteps(days)
  drawFacts(days, today)
}

function drawWarnings(today: StatsDay, limit: number) {
  const failed = failing(today)
  replace(
    byId('stats-warnings'),
    failed !== null && warning(`${failed}% gagal memuat hari ini`, 'Coba buka gamenya dari HP. Kalau memang macet, situsnya perlu dicek.'),
    today.reports > limit * 0.75 && warning('Hari ini ramai sekali', `Setelah ${formatNumber(limit)} laporan, statistik hari ini berhenti menghitung. Gamenya tetap jalan.`),
  )
}

function drawToday(today: StatsDay, yesterday: StatsDay, now: number) {
  replace(
    byId('today'),
    ...metrics.map((each) =>
      make('div', { class: 'tile' }, make('span', {}, TILES[each]), make('b', {}, formatNumber(METRICS[each](today))), make('small', {}, `kemarin ${formatNumber(METRICS[each](yesterday))}`)),
    ),
  )
  // No percentages here: a part of a day against a whole one would always look like bad news.
  byId('today-note').textContent = `Hari ini baru sampai ${formatTime(now)}, kemarin sehari penuh`
}

function drawChart() {
  const parent = byId('chart')
  // Without a width the tab is not shown, and the observer below draws it later.
  if (view && parent.clientWidth > 0) drawBars(parent, lastDays(view.days, view.today, range), METRICS[metric], LABELS[metric])
}
let drawn = 0
new ResizeObserver(([{ contentRect }]) => {
  if (contentRect.width !== drawn) drawChart()
  drawn = contentRect.width
}).observe(byId('chart'))

function drawTable(days: StatsDay[]) {
  const rows = [...days].reverse().map((day) => make('tr', {}, make('th', { scope: 'row' }, formatDay(day.day)), ...metrics.map((each) => make('td', {}, formatNumber(METRICS[each](day))))))
  replace(byId('table'), make('thead', {}, make('tr', {}, make('th', { scope: 'col' }, 'Hari'), ...metrics.map((each) => make('th', { scope: 'col' }, LABELS[each])))), make('tbody', {}, ...rows))
}

function drawSteps(days: StatsDay[]) {
  byId('steps-range').textContent = `${days.length} hari`
  const opened = sum(days, METRICS.opened)
  replace(
    byId('steps'),
    ...STEPS.map(([each, label, once]) => {
      const count = sum(days, METRICS[each])
      const share = percent(count, opened) ?? 0
      const bar = make('i')
      bar.style.width = `${share}%`
      return make('li', {}, make('p', {}, make('span', {}, label, ' ', make('small', {}, once ? `${share}%` : 'kali')), make('b', {}, formatNumber(count))), make('div', { class: 'track' }, count > 0 && bar))
    }),
  )
}

function drawFacts(days: StatsDay[], today: StatsDay) {
  const players = sum(days, METRICS.daily)
  const share = (count: number) => (count > 0 ? `${percent(count, players)}%` : 'Belum ada')
  replace(byId('returning'), fact('Kemarin juga main harian', share(sum(days, (day) => day.daily_again))), fact('Tujuh hari beruntun atau lebih', share(sum(days, (day) => day.daily_week))))
  const seconds = today.loaded > 0 ? `${(today.load_seconds / today.loaded).toLocaleString('id-ID', { maximumFractionDigits: 1 })} detik` : 'Belum ada'
  const failed = percent(today.failed, today.visits)
  replace(byId('loading'), fact('Rata-rata waktu memuat', seconds), fact('Gagal memuat', failed === null ? 'Belum ada' : `${failed}%`))
}
