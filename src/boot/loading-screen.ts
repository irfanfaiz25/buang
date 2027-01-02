import { strings } from '../ui/strings'

const SLOW_MS = 10_000
/** Nothing moved for this long: whoever is waiting may start again. What is going on still goes on. */
const STILL_MS = 25_000

const part = (name: string) => document.querySelector<HTMLElement>(`#loading .${name}`)!
const root = document.getElementById('loading')!
const bar = part('bar')
const percentText = part('percent')
const step = part('step')
const note = part('note')
const retry = part('retry')

const slow = setTimeout(() => (note.textContent = strings.slow), SLOW_MS)
retry.textContent = strings.retry
let still = 0
function moving() {
  clearTimeout(still)
  still = window.setTimeout(() => {
    note.textContent = strings.stuck
    retry.hidden = false
  }, STILL_MS)
}
moving()
// Files that did arrive are kept by the browser, so this continues more than it repeats.
retry.addEventListener('click', () => location.reload())

/** The screen in index.html, which is there before any code. It lies over the game until the first picture is drawn. */
export const loadingScreen = {
  progress(percent: number) {
    moving()
    bar.style.setProperty('--done', `${percent}%`)
    bar.setAttribute('aria-valuenow', String(percent))
    percentText.textContent = `${percent}%`
  },
  /** Everything has arrived; what is left is work for the device. */
  preparing() {
    clearTimeout(slow)
    moving()
    note.textContent = strings.hint
    step.textContent = strings.preparing
  },
  done() {
    clearTimeout(slow)
    clearTimeout(still)
    root.hidden = true
  },
  fail() {
    clearTimeout(slow)
    clearTimeout(still)
    root.hidden = false
    root.classList.add('failed')
    step.textContent = strings.failed
    note.textContent = ''
    retry.hidden = false
  },
}
