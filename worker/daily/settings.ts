import type { Database } from '../cloudflare'

export interface Settings {
  /** Blocked in names, next to those in src/game/names.ts. */
  words: string[]
  /** False while the owner keeps the list closed. The round itself goes on. */
  listOpen: boolean
  /** When the score checker last finished (ms). Null before the first time. */
  checkedAt: number | null
}

const DEFAULTS: Settings = { words: [], listOpen: true, checkedAt: null }

export async function readSettings(db: Database): Promise<Settings> {
  const [{ results }] = await db.batch([db.prepare('SELECT name, value FROM settings')])
  const stored = (results as { name: string; value: string }[]).map(({ name, value }) => [name, JSON.parse(value)])
  return { ...DEFAULTS, ...Object.fromEntries(stored) }
}

export const saveSetting = <Name extends keyof Settings>(db: Database, name: Name, value: Settings[Name]) =>
  db
    .prepare('INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = excluded.value')
    .bind(name, JSON.stringify(value))
