import type { Board } from '../../src/game/board'

/** Everybody may see a list this old (seconds). Saves most reads of the database. */
const BOARD_LASTS = 60

/** Cloudflare's own copy, one in every data centre. Missing in tests. */
const cache = () => (globalThis.caches as unknown as { default?: Cache } | undefined)?.default
const keyFor = (request: Request, day: string) => `${new URL(request.url).origin}/api/daily/board?day=${day}`

export async function keptBoard(request: Request, day: string): Promise<Board | undefined> {
  const kept = await cache()?.match(keyFor(request, day))
  return kept && ((await kept.json()) as Board)
}

/** Also after a new score, so that player finds it in the list at once. */
export async function keepBoard(request: Request, board: Board) {
  const copy = Response.json(board, { headers: { 'cache-control': `public, max-age=${BOARD_LASTS}` } })
  await cache()?.put(keyFor(request, board.day), copy).catch(console.error)
}

/** Only in this data centre. The copies elsewhere end by themselves. */
export async function forgetBoard(request: Request, day: string) {
  await cache()?.delete(keyFor(request, day)).catch(console.error)
}
