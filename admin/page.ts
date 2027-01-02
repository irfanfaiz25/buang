import type { AdminAction, AdminError, AdminScore, AdminView } from './messages'

/** The checker runs every 15 minutes, but GitHub can be late. Longer than this needs a look (ms). */
const CHECK_LATE = 90 * 60_000

const PROBLEMS: Record<AdminError | 'offline', string> = {
  signin: 'Kamu belum masuk, atau sesinya sudah habis. Buka ulang halaman ini.',
  origin: 'Perubahan ini ditolak karena tidak datang dari halaman panel.',
  method: 'Permintaan ini tidak dikenal.',
  invalid: 'Permintaan ini tidak bisa dijalankan. Muat ulang, lalu coba lagi.',
  word: 'Tulis satu kata saja, 3 sampai 16 huruf.',
  busy: 'Terlalu banyak permintaan. Tunggu sebentar ya.',
  unavailable: 'Server atau databasenya sedang bermasalah. Coba lagi nanti.',
  offline: 'Server tidak bisa dihubungi. Cek internetmu, atau buka ulang halaman ini untuk masuk lagi.',
}

/** In the order of AdminView.days. */
const LISTS = ['Hari ini', 'Kemarin', 'Minggu ini', 'Minggu lalu']

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const notice = byId('notice')
const number = new Intl.NumberFormat('id-ID')
const clock = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', hour: '2-digit', minute: '2-digit' })
const date = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })

/** Text always goes in as text: names come from strangers. */
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  element.textContent = text
  element.className = className
  return element
}

function button(text: string, label: string, onClick: () => void) {
  const element = make('button', text)
  element.type = 'button'
  if (label) element.setAttribute('aria-label', label)
  element.onclick = onClick
  return element
}

let view: AdminView | undefined
/** Only the newest answer counts, whatever order they arrive in. */
let latest = 0

async function load(day = view?.day, action?: AdminAction): Promise<boolean> {
  const mine = ++latest
  document.body.setAttribute('aria-busy', 'true')
  let problem: AdminError | 'offline' | undefined
  let next: AdminView | undefined
  try {
    const answer = await fetch(`/admin/api${day ? `?day=${day}` : ''}`, action && { method: 'POST', body: JSON.stringify(action) })
    const body = await answer.json()
    if (answer.ok) next = body
    else problem = body.error
  } catch {
    problem = 'offline'
  }
  if (mine !== latest) return !problem
  document.body.removeAttribute('aria-busy')
  notice.textContent = problem ? (PROBLEMS[problem] ?? PROBLEMS.unavailable) : ''
  notice.className = problem ? 'problem' : ''
  // After midnight the day on the screen may be too old to ask for.
  if (problem === 'invalid' && view && !action) view = undefined
  if (next) draw((view = next))
  return !problem
}

const act = (action: AdminAction) => load(view?.day, action)

function draw(now: AdminView) {
  byId('content').hidden = false
  drawState(now)
  byId('days').replaceChildren(
    ...now.days.map((day, i) => {
      const choice = button(LISTS[i], `${LISTS[i]}, ${day.startsWith('w') ? 'mulai ' : ''}${date.format(Date.parse(day.replace('w', '')))}`, () => void load(day))
      choice.setAttribute('aria-pressed', String(day === now.day))
      return choice
    }),
  )
  byId('shown').replaceChildren(...(now.shown.length > 0 ? now.shown.map((score) => row(score)) : [make('li', 'Belum ada skor.', 'empty')]))
  byId('removed').replaceChildren(...now.removed.map((score) => row(score)))
  byId('removed-title').hidden = now.removed.length === 0
  byId('words').replaceChildren(
    ...now.words.map((word) => {
      const item = make('li', word)
      item.append(button('×', `Hapus ${word}`, () => void act({ do: 'words', words: now.words.filter((other) => other !== word) })))
      return item
    }),
  )
}

function drawState({ now, checkedAt, waiting, received, limit, players, listOpen }: AdminView) {
  const late = checkedAt === null || now - checkedAt > CHECK_LATE
  const facts: [string, string, boolean][] = [
    ['Pemeriksa terakhir jalan', checkedAt === null ? 'Belum pernah' : ago(now - checkedAt), late],
    ['Belum dicek', number.format(waiting), false],
    ['Pemain', number.format(players), false],
    ['Skor diterima sehari', `${number.format(received)} dari ${number.format(limit)}`, received > limit * 0.8],
  ]
  byId('state').replaceChildren(
    ...facts.map(([label, value, attention]) => {
      const fact = make('div', '', attention ? 'attention' : '')
      fact.append(make('dt', label), make('dd', value))
      return fact
    }),
  )
  byId('list-state').textContent = listOpen ? 'Papan skor terbuka untuk semua orang.' : 'Papan skor ditutup. Gamenya tetap bisa dimainkan.'
  const change = byId<HTMLButtonElement>('list-switch')
  change.textContent = listOpen ? 'Tutup papan skor' : 'Buka papan skor'
  change.className = listOpen ? 'danger' : ''
  change.onclick = () => void act({ do: 'list', open: !listOpen })
}

function ago(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000))
  if (minutes < 1) return 'Baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  return hours < 48 ? `${hours} jam lalu` : `${Math.floor(hours / 24)} hari lalu`
}

function row({ id, name, score, at, checked, hidden }: AdminScore) {
  const item = make('li')
  const removed = hidden === 1 || checked === 2
  const state = checked === 2 ? 'tidak cocok' : hidden ? 'disembunyikan' : checked ? '✓ dicek' : 'belum dicek'
  const who = make('div')
  const details = make('small')
  details.append(make('b', number.format(score)), ` · ${clock.format(at * 1000)} · ${state}`)
  who.append(make('strong', name), details)
  item.append(
    who,
    button(removed ? 'Tampilkan' : 'Sembunyikan', `${removed ? 'Tampilkan' : 'Sembunyikan'} ${name}`, () => void act({ do: removed ? 'show' : 'hide', id })),
  )
  return item
}

byId('refresh').onclick = () => void load()
byId('add-word').onsubmit = async (event) => {
  event.preventDefault()
  const input = byId<HTMLInputElement>('word')
  if (view && (await act({ do: 'words', words: [...view.words, input.value] }))) input.value = ''
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})
void load()
