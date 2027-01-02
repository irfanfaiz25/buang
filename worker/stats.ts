/**
 * What is counted, per day and for everybody together. Nothing here says who or where somebody is.
 * The game and the server both use this list. A new name also needs a column, see stats/README.md.
 */
export const COUNTERS = {
  /** The page was opened. */
  visits: 1,
  /** Opened on a device that has a best score already. */
  came_back: 1,
  /** Opened through a friend's challenge. */
  invited: 1,
  /** The room was on screen. */
  loaded: 1,
  /** Seconds until then, only for visits that got there. */
  load_seconds: 120,
  /** The loading screen gave up, mostly because of the connection. */
  failed: 1,
  /** The device or browser cannot show 3D. */
  no_3d: 1,
  /** Threw something. */
  played: 1,
  /** Rounds played to the end. */
  rounds: 100,
  /** Challenges sent to a friend. */
  shares: 50,
  /** Opened through the link of a shared daily result. */
  daily_invited: 1,
  /** Devices that started their first try of the day. */
  daily_players: 1,
  /** Those that also played the day before. */
  daily_again: 1,
  /** Those on their seventh day in a row, or a later one. */
  daily_week: 1,
  /** Tries started, up to three per device and day. */
  daily_tries: 3,
  /** Chose a name for the list of the day. */
  board_joined: 1,
  /** Chose a name for the list of the week. */
  weekly_joined: 1,
  /** Looked at a public list. */
  board_opened: 1,
  /** Daily results shared, with or without the picture. */
  daily_shares: 50,
  /** Videos shared or saved. */
  videos: 50,
} as const

export type Counter = keyof typeof COUNTERS
export type Counts = Partial<Record<Counter, number>>

export const NAMES = Object.keys(COUNTERS) as Counter[]
const MAX_BODY = 500

/** Anyone can send anything here. Returns null for what the game itself would never send. */
export function readCounts(body: string): Counts | null {
  if (body.length > MAX_BODY) return null
  let sent: unknown
  try {
    sent = JSON.parse(body)
  } catch {
    return null
  }
  if (typeof sent !== 'object' || sent === null || Array.isArray(sent)) return null
  const counts: Counts = {}
  for (const [name, value] of Object.entries(sent)) {
    // The values are the most that one report can hold.
    if (!Object.hasOwn(COUNTERS, name) || !Number.isInteger(value) || value < 1 || value > COUNTERS[name as Counter]) return null
    counts[name as Counter] = value
  }
  return Object.keys(counts).length > 0 ? counts : null
}

/** Days start at midnight in Jakarta (UTC+7). */
export const dayOf = (time: number) => new Date(time + 7 * 3_600_000).toISOString().slice(0, 10)

/**
 * The database allowance is shared with the other projects of the same Cloudflare account. After
 * this many reports in a day, counting stops and the rest stays available for them.
 */
export const MAX_REPORTS = 40_000

/** Adds to the one row of the day. */
export const ADD_SQL =
  `INSERT INTO daily (day, reports, ${NAMES.join(', ')}) VALUES (?, 1, ${NAMES.map(() => '?').join(', ')}) ` +
  `ON CONFLICT (day) DO UPDATE SET reports = reports + 1, ${NAMES.map((name) => `${name} = ${name} + excluded.${name}`).join(', ')} ` +
  `WHERE reports < ${MAX_REPORTS}`

export const addValues = (day: string, counts: Counts) => [day, ...NAMES.map((name) => counts[name] ?? 0)]
