import { BUTTER, INK, LILAC } from '../src/ui/colors'
import { MEDAL } from '../src/ui/stickers/medal'
import { button, byId, choices, fact, icons, make, replace, shape, warning } from './dom'
import { formatAgo, formatDay, formatMoment, formatNumber, formatTime } from './format'
import type { AdminAction, AdminScore, AdminView } from './messages'

/** The checker runs every 15 minutes, but GitHub can be late. Longer than this needs a look (ms). */
const CHECK_LATE = 90 * 60_000
/** In the order of AdminView.days. */
const LISTS = ['Hari ini', 'Kemarin', 'Minggu ini', 'Minggu lalu']
const MEDALS = ['#e2604f', BUTTER, LILAC]
const FIRST_ROWS = 10

export interface Controls {
  open: (day: string) => void
  /** With a text, the owner can take it back. */
  act: (action: AdminAction, done: string, undo?: AdminAction) => void
}

let all = false
let shownDay = ''

export function showBoard(view: AdminView, controls: Controls) {
  if (view.day !== shownDay) all = false
  shownDay = view.day
  drawWarnings(view)
  drawScores(view, controls)
  drawState(view)
  drawWords(view, controls)
  drawSwitch(view, controls)
}

const isLate = ({ now, checkedAt }: AdminView) => checkedAt === null || now - checkedAt > CHECK_LATE

function drawWarnings(view: AdminView) {
  const { now, checkedAt, received, limit } = view
  replace(
    byId('board-warnings'),
    isLate(view) &&
      warning(
        checkedAt === null ? 'Pemeriksa skor belum pernah jalan' : `Pemeriksa skor berhenti sejak ${formatAgo(now - checkedAt)}`,
        'Skor palsu bisa terlihat sampai ia jalan lagi. Biasanya jalan tiap 15 menit, lihat "Check scores" di GitHub.',
      ),
    received > limit * 0.8 && warning('Skor yang masuk hampir penuh', `Setelah ${formatNumber(limit)} skor sehari, papan ini tidak menerima skor baru sampai besok.`),
  )
}

function drawScores(view: AdminView, controls: Controls) {
  const { day, days, players, shown, removed } = view
  byId('players').textContent = `${formatNumber(players)} di papan`
  choices(byId('lists'), days.map((each, i) => [each, LISTS[i], `${LISTS[i]}, ${each.startsWith('w') ? 'mulai ' : ''}${formatDay(each.replace('w', ''), { weekday: 'long', day: 'numeric', month: 'long' })}`]), day, controls.open)
  const visible = all ? shown : shown.slice(0, FIRST_ROWS)
  replace(byId('shown'), ...(shown.length > 0 ? visible.map((score, i) => row(score, i + 1, day, controls)) : [make('li', { class: 'empty' }, 'Belum ada skor di papan ini.')]))
  const more = byId<HTMLButtonElement>('more')
  more.hidden = visible.length === shown.length
  more.textContent = `Lihat ${shown.length - visible.length} lagi`
  more.onclick = () => {
    all = true
    drawScores(view, controls)
  }
  byId('removed-title').hidden = removed.length === 0
  replace(byId('removed'), ...removed.map((score) => row(score, null, day, controls)))
}

function row({ id, name, score, at, checked, hidden }: AdminScore, place: number | null, list: string, { act }: Controls) {
  const color = place ? MEDALS[place - 1] : undefined
  const medal = color !== undefined && shape('svg', { viewBox: '-3 -3 106 106', 'aria-hidden': 'true' }, shape('path', { d: MEDAL, fill: color, stroke: INK, 'stroke-width': 5 }))
  const state = checked === 2 ? 'tidak cocok dengan lemparannya' : hidden ? 'disembunyikan' : checked ? make('span', { class: 'checked' }, icons.check(), ' dicek') : 'belum dicek'
  // Only a week has more than one day.
  const when = list.startsWith('w') ? formatMoment(at * 1000) : formatTime(at * 1000)
  const word = place ? 'Sembunyikan' : 'Tampilkan'
  const change = place ? () => act({ do: 'hide', id }, `${name} disembunyikan`, { do: 'show', id }) : () => act({ do: 'show', id }, `${name} tampil lagi`, { do: 'hide', id })
  return make('li', {},
    make('div', { class: 'place' }, medal, make('span', {}, place ? String(place) : '–')),
    make('div', { class: 'who' }, make('strong', {}, name), make('small', {}, make('b', {}, formatNumber(score)), ` · ${when} · `, state)),
    button({ class: 'pill', 'aria-label': `${word} ${name}`, 'data-key': id }, change, place ? icons.eyeOff() : icons.eye(), make('span', {}, word)),
  )
}

function drawState(view: AdminView) {
  const { now, checkedAt, waiting, received, limit } = view
  const fill = make('i')
  fill.style.width = `${Math.min(100, (received / limit) * 100)}%`
  replace(
    byId('state'),
    fact('Pemeriksa jalan', checkedAt === null ? 'Belum pernah' : formatAgo(now - checkedAt)),
    fact('Belum dicek', formatNumber(waiting)),
    fact('Skor masuk sehari', formatNumber(received), make('span', { class: 'meter' }, received > 0 && fill), make('small', {}, `dari ${formatNumber(limit)}`)),
  )
}

function drawWords({ words }: AdminView, { act }: Controls) {
  replace(
    byId('words'),
    ...words.map((word) =>
      make('li', {}, word, button({ 'aria-label': `Hapus ${word}`, 'data-key': word }, () => act({ do: 'words', words: words.filter((other) => other !== word) }, `"${word}" tidak diblokir lagi`, { do: 'words', words }), '×')),
    ),
  )
}

function drawSwitch({ listOpen }: AdminView, { act }: Controls) {
  byId('list-title').textContent = listOpen ? 'Papan skor terbuka' : 'Papan skor ditutup'
  byId('list-note').textContent = listOpen ? 'Semua pemain bisa melihat dan ikut.' : 'Gamenya tetap bisa dimainkan.'
  const change = byId<HTMLButtonElement>('list-switch')
  change.textContent = listOpen ? 'Tutup papan' : 'Buka papan'
  change.className = `pill ${listOpen ? 'red' : 'butter'}`
  change.onclick = () => act({ do: 'list', open: !listOpen }, listOpen ? 'Papan skor ditutup' : 'Papan skor dibuka', { do: 'list', open: listOpen })
}
