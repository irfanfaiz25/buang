import { cleanName } from './challenge'

/** Storage can be blocked, for example in some in-app browsers. The game then plays without memory. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Nothing to do: the value lasts until the page closes.
  }
}

const BEST = 'buang.best.v1'
const NAME = 'buang.name.v1'
const MUTED = 'buang.muted.v1'

export function loadBest(): number {
  const value = Number(read(BEST))
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}
export const saveBest = (score: number) => write(BEST, String(score))

export const loadMuted = () => read(MUTED) === 'yes'
export const saveMuted = (muted: boolean) => write(MUTED, muted ? 'yes' : 'no')

export const loadName = () => cleanName(read(NAME) ?? '')
export const saveName = (name: string) => write(NAME, cleanName(name))
