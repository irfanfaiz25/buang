import { COUNTERS, type Counter, type Counts } from '../../worker/stats'

/** Counts what happens in this visit until it is sent. */
export class Tally {
  private counts: Counts = {}
  private readonly seen = new Set<Counter>()

  add(name: Counter, amount = 1) {
    const most = COUNTERS[name]
    // Things that are true or not count once per visit, also after a report was sent.
    if (most === 1 && this.seen.has(name)) return
    this.seen.add(name)
    this.counts[name] = Math.min(most, (this.counts[name] ?? 0) + amount)
  }

  /** Hands over what is new. Keeps it when send says it did not work. */
  flush(send: (body: string) => boolean) {
    if (Object.keys(this.counts).length === 0) return
    if (send(JSON.stringify(this.counts))) this.counts = {}
  }
}

const tally = new Tally()

/** Anonymous: no cookie, no id, no name. Only daily totals are stored, see stats/README.md. */
export const count = (name: Counter, amount?: number) => tally.add(name, amount)

/**
 * Sends one report when the player leaves or switches apps, not one per event: requests to the
 * server are limited per day, and shared with other projects.
 */
export function startStats() {
  if (!import.meta.env.PROD || navigator.webdriver || new URLSearchParams(location.search).has('debug')) return
  const send = () => tally.flush((body) => navigator.sendBeacon('/api/stats', body))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) send()
  })
  // Some browsers close a page without hiding it first.
  window.addEventListener('pagehide', send)
}
