import { cleanName } from './challenge'
import { parseRecord, type DailyRecord } from './daily'
import { parseWeekly, type WeeklyRecord } from './weekly'

/** Storage can be blocked, for example in some in-app browsers. What could not be stored lasts until the page closes. */
const unsaved = new Map<string, string>()

function read(key: string): string | null {
  try {
    return unsaved.get(key) ?? localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    unsaved.delete(key)
  } catch {
    unsaved.set(key, value)
  }
}

const BEST = 'buang.best.v1'
const NAME = 'buang.name.v1'
const MUTED = 'buang.muted.v1'
const DAILY = 'buang.daily.v2'
const WEEKLY = 'buang.weekly.v1'
const PICTURE = 'buang.picture.v1'
/** After this the device is judged again: it may only have been busy or hot (ms). */
const PICTURE_LASTS = 7 * 24 * 60 * 60 * 1000

export function loadBest(): number {
  const value = Number(read(BEST))
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}
export const saveBest = (score: number) => write(BEST, String(score))

export const loadMuted = () => read(MUTED) === 'yes'
export const saveMuted = (muted: boolean) => write(MUTED, muted ? 'yes' : 'no')

export const loadName = () => cleanName(read(NAME) ?? '')
export const saveName = (name: string) => write(NAME, cleanName(name))

export const loadDaily = () => parseRecord(read(DAILY))
export const saveDaily = (record: DailyRecord) => write(DAILY, JSON.stringify(record))
export const loadWeekly = () => parseWeekly(read(WEEKLY))
export const saveWeekly = (record: WeeklyRecord) => write(WEEKLY, JSON.stringify(record))

/** Rounds in which a lighter picture helped this device, see src/ui/picture-quality.ts. */
export function loadPictureProof(now = Date.now()): number {
  const [proof, since] = (read(PICTURE) ?? '').split('@').map(Number)
  const age = now - since
  return Number.isSafeInteger(proof) && proof > 0 && age >= 0 && age < PICTURE_LASTS ? proof : 0
}
export const savePictureProof = (proof: number, now = Date.now()) => write(PICTURE, `${proof}@${now}`)
