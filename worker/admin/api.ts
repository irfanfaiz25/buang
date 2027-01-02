import { MAX_WORDS, type AdminAction, type AdminError } from '../../admin/messages'
import { listOf } from '../../src/game/lists'
import { toBlocked } from '../../src/game/names'
import { fromGame, mayAsk, type Context, type Database, type Limit } from '../cloudflare'
import { forgetBoard } from '../daily/cache'
import { checkedLists } from '../daily/check'
import { isOwner, type SignInEnv } from './sign-in'
import { readStats } from './stats'
import { blockWords, hide, openList, readView, show } from './store'

export interface AdminEnv extends SignInEnv {
  /** The statistics, see stats/README.md. */
  DB: Database
  DAILY_DB: Database
  DAILY_LIMIT: Limit
}

const MAX_BODY = 10_000
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const STATUS: Record<AdminError, number> = { invalid: 400, signin: 401, origin: 403, missing: 404, method: 405, word: 422, busy: 429, unavailable: 503 }
const refuse = (error: AdminError) => json({ error }, STATUS[error])

/** For the admin panel: the lists and what the owner changes about them, and the statistics. See daily/README.md. */
export async function answerAdmin(request: Request, env: AdminEnv, context: Context): Promise<Response> {
  try {
    if (!(await mayAsk(request, env.DAILY_LIMIT))) return refuse('busy')
    const now = Date.now()
    if (!(await isOwner(request, env, now))) return refuse('signin')
    switch (new URL(request.url).pathname) {
      case '/admin/api':
        return await answerLists(request, env, context, now)
      case '/admin/api/stats':
        return request.method === 'GET' ? json(await readStats(env.DB, now)) : refuse('method')
    }
    return refuse('missing')
  } catch (error) {
    console.error(error)
    return refuse('unavailable')
  }
}

/** GET shows a list, POST changes something and then shows it. */
async function answerLists(request: Request, env: AdminEnv, context: Context, now: number): Promise<Response> {
  const lists = checkedLists(now)
  const day = new URL(request.url).searchParams.get('day') ?? listOf('day', now)
  if (!lists.includes(day)) return refuse('invalid')
  if (request.method === 'POST') {
    // The browser sends the sign-in along with requests from any website.
    if (!fromGame(request)) return refuse('origin')
    const problem = await change(env.DAILY_DB, day, readAction(await request.text()), now)
    if (problem) return refuse(problem)
    context.waitUntil(Promise.all(lists.map((each) => forgetBoard(request, each))))
  } else if (request.method !== 'GET') return refuse('method')
  return json(await readView(env.DAILY_DB, day, now))
}

function readAction(text: string): Partial<Record<'do' | 'id' | 'words' | 'open', unknown>> {
  try {
    return text.length <= MAX_BODY ? (JSON.parse(text) ?? {}) : {}
  } catch {
    return {}
  }
}

async function change(db: Database, day: string, action: ReturnType<typeof readAction>, now: number): Promise<AdminError | undefined> {
  const { id, words, open } = action
  switch (action.do as AdminAction['do']) {
    case 'hide':
    case 'show':
      if (typeof id !== 'string') return 'invalid'
      await (action.do === 'hide' ? hide : show)(db, day, id)
      return
    case 'words': {
      if (!Array.isArray(words) || words.length > MAX_WORDS) return 'invalid'
      const blocked = words.map((word) => toBlocked(String(word)))
      if (blocked.includes(null)) return 'word'
      await blockWords(db, [...new Set(blocked as string[])].sort(), now)
      return
    }
    case 'list':
      if (typeof open !== 'boolean') return 'invalid'
      await openList(db, open)
      return
    default:
      return 'invalid'
  }
}
