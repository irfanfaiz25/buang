import type { AdminScore, AdminView } from '../../admin/messages'
import { CHALLENGE_VERSION } from '../../src/game/challenge-link'
import { isWeek, listBefore, listOf } from '../../src/game/lists'
import { nameProblem } from '../../src/game/names'
import type { Database } from '../cloudflare'
import { checkedLists } from '../daily/check'
import { readSettings, saveSetting } from '../daily/settings'
import { MAX_RECEIVED, MAX_RECEIVED_WEEK, SHOWN, readWaiting } from '../daily/store'
import { dayOf } from '../stats'

const LISTED = 50
/** Names looked at when a word is added. Only the first twenty are public, so this leaves plenty. */
const SEARCHED = 200
const COLUMNS = 'id, name, score, at, checked, hidden'

export async function readView(db: Database, day: string, now: number): Promise<AdminView> {
  const lists = checkedLists(now)
  const [settings, waiting, [shown, removed, count, players]] = await Promise.all([
    readSettings(db),
    readWaiting(db, lists, CHALLENGE_VERSION),
    db.batch([
      db.prepare(`SELECT ${COLUMNS} FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT ${LISTED}`).bind(day),
      db.prepare(`SELECT ${COLUMNS} FROM scores WHERE day = ?1 AND NOT (${SHOWN}) ORDER BY score DESC, at LIMIT ${LISTED}`).bind(day),
      db.prepare('SELECT received FROM days WHERE day = ?1').bind(isWeek(day) ? dayOf(now) : day),
      db.prepare('SELECT coalesce(sum(players), 0) AS players FROM steps WHERE day = ?1').bind(day),
    ]),
  ])
  return {
    ...settings,
    now,
    day,
    days: [listOf('day', now), listOf('week', now)].flatMap((list) => [list, listBefore(list)]),
    waiting: waiting.length,
    received: (count.results as { received: number }[])[0]?.received ?? 0,
    limit: isWeek(day) ? MAX_RECEIVED_WEEK : MAX_RECEIVED,
    players: (players.results as { players: number }[])[0].players,
    shown: shown.results as AdminScore[],
    removed: removed.results as AdminScore[],
  }
}

/** A player stays hidden on that list, also with a better score or another name. */
export const hide = (db: Database, day: string, id: string) =>
  db.batch([db.prepare('UPDATE scores SET hidden = 1 WHERE day = ?1 AND id = ?2').bind(day, id)])

/** The owner has the last word, also about a score the checker found wrong. */
export const show = (db: Database, day: string, id: string) =>
  db.batch([
    db.prepare('UPDATE scores SET hidden = 0, checked = CASE WHEN checked = 2 THEN 1 ELSE checked END WHERE day = ?1 AND id = ?2').bind(day, id),
  ])

export async function blockWords(db: Database, words: string[], now: number) {
  const lists = checkedLists(now)
  const [, ...found] = await db.batch([
    saveSetting(db, 'words', words),
    ...lists.map((day) => db.prepare(`SELECT id, name FROM scores WHERE day = ?1 AND ${SHOWN} ORDER BY score DESC, at LIMIT ${SEARCHED}`).bind(day)),
  ])
  await db.batch(
    lists.map((day, i) => {
      const ids = (found[i].results as AdminScore[]).filter(({ name }) => nameProblem(name, words) === 'rude').map(({ id }) => id)
      return db.prepare('UPDATE scores SET hidden = 1 WHERE day = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(day, JSON.stringify(ids))
    }),
  )
}

export const openList = (db: Database, open: boolean) => db.batch([saveSetting(db, 'listOpen', open)])
