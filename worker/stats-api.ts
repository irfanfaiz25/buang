import { fromGame, mayAsk, type Database, type Limit } from './cloudflare'
import { ADD_SQL, addValues, dayOf, readCounts } from './stats'

export interface StatsEnv {
  DB: Pick<Database, 'prepare'>
  LIMIT: Limit
}

const answer = (status: number) => new Response(null, { status })

/** Counts visits. */
export async function answerStats(request: Request, env: StatsEnv): Promise<Response> {
  if (request.method !== 'POST') return answer(405)
  if (!fromGame(request)) return answer(403)
  if (!(await mayAsk(request, env.LIMIT))) return answer(429)
  const counts = readCounts(await request.text())
  if (!counts) return answer(400)
  try {
    await env.DB.prepare(ADD_SQL).bind(...addValues(dayOf(Date.now()), counts)).run()
  } catch (error) {
    console.error(error)
    return answer(503)
  }
  return answer(204)
}
