import { showBoard } from './board'
import { button, byId } from './dom'
import type { AdminAction, AdminError, AdminView, StatsView } from './messages'
import { showStatistics } from './statistics'

const PROBLEMS: Record<AdminError | 'offline', string> = {
  signin: 'Kamu belum masuk, atau sesinya sudah habis. Buka ulang halaman ini.',
  origin: 'Perubahan ini ditolak karena tidak datang dari halaman panel.',
  missing: 'Panel ini sudah lebih baru. Buka ulang halaman ini.',
  method: 'Permintaan ini tidak dikenal.',
  invalid: 'Permintaan ini tidak bisa dijalankan. Muat ulang, lalu coba lagi.',
  word: 'Tulis satu kata saja, 3 sampai 16 huruf.',
  busy: 'Terlalu banyak permintaan. Tunggu sebentar ya.',
  unavailable: 'Server atau databasenya sedang bermasalah. Coba lagi nanti.',
  offline: 'Server tidak bisa dihubungi. Cek internetmu, atau buka ulang halaman ini untuk masuk lagi.',
}
/** How long an action can be taken back (ms). */
const UNDO_MS = 7000

const TABS = { papan: 'board', statistik: 'stats' } as const
type Tab = keyof typeof TABS
const tabNow = (): Tab => (location.hash === '#statistik' ? 'statistik' : 'papan')

let view: AdminView | undefined
/** Only the newest answer counts, whatever order they arrive in. */
let latest = 0

/** Undefined when it did not work, and then the page says why. */
async function ask<T>(path: string, action?: AdminAction): Promise<T | undefined> {
  const mine = ++latest
  document.body.setAttribute('aria-busy', 'true')
  let problem: AdminError | 'offline' | undefined
  let body: unknown
  try {
    const answer = await fetch(`/admin/api${path}`, action && { method: 'POST', body: JSON.stringify(action) })
    body = await answer.json()
    if (!answer.ok) problem = (body as { error: AdminError }).error
  } catch {
    problem = 'offline'
  }
  if (mine !== latest) return
  document.body.removeAttribute('aria-busy')
  const notice = byId('notice')
  notice.textContent = problem ? (PROBLEMS[problem] ?? PROBLEMS.unavailable) : ''
  notice.hidden = !problem
  if (!problem) return body as T
  // After midnight the day on the screen may be too old to ask for.
  if (problem === 'invalid' && !action) view = undefined
}

async function load() {
  const tab = tabNow()
  if (tab === 'statistik') {
    const next = await ask<StatsView>('/stats')
    if (next) reveal(tab, () => showStatistics(next))
  } else await loadBoard(view?.day)
}

async function loadBoard(day?: string, action?: AdminAction): Promise<boolean> {
  const next = await ask<AdminView>(day ? `?day=${day}` : '', action)
  if (!next) return false
  view = next
  reveal('papan', () => showBoard(next, { open: (day) => void loadBoard(day), act: (...what) => void act(next.day, ...what) }))
  return true
}

/** Undoing works on the list it was about, also when another one is on the screen by then. */
async function act(day: string, action: AdminAction, done: string, undo?: AdminAction) {
  if (await loadBoard(day, action)) say(done, undo && (() => void act(day, undo, 'Dibatalkan')))
}

/** First what is in it, so that it never shows empty. */
function reveal(tab: Tab, draw: () => void) {
  draw()
  byId(TABS[tab]).classList.add('ready')
}

let silence = 0
function say(text: string, undo?: () => void) {
  clearTimeout(silence)
  const toast = byId('toast')
  const close = () => toast.replaceChildren()
  toast.replaceChildren(text)
  if (undo) toast.append(button({}, () => (close(), undo()), 'Batalkan'))
  silence = window.setTimeout(close, UNDO_MS)
}

function showTab() {
  const now = tabNow()
  for (const tab of Object.keys(TABS) as Tab[]) {
    byId(TABS[tab]).hidden = tab !== now
    byId(`tab-${tab}`).setAttribute('aria-pressed', String(tab === now))
  }
  scrollTo(0, 0)
  void load()
}

for (const tab of Object.keys(TABS) as Tab[]) byId(`tab-${tab}`).onclick = () => (location.hash = tab)
window.addEventListener('hashchange', showTab)
byId('refresh').onclick = () => void load()
byId('add-word').onsubmit = async (event) => {
  event.preventDefault()
  const input = byId<HTMLInputElement>('word')
  const word = input.value.trim()
  if (!view || !(await loadBoard(view.day, { do: 'words', words: [...view.words, word] }))) return
  input.value = ''
  // Taking the word off again would not bring back the names it hid.
  say(`"${word}" diblokir`)
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void load()
})
showTab()
