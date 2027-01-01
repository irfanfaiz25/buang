import { ADD_SQL, addValues, dayOf, readCounts } from './stats'

/** Only the parts of Cloudflare's interface used here. */
interface Env {
  DB: { prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<unknown> } } }
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const answer = (status: number) => new Response(null, { status })

/** Counts visits. The game itself is static files, which never pass through here: see wrangler.jsonc. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname !== '/api/stats') return answer(404)
    if (request.method !== 'POST') return answer(405)
    if (request.headers.get('origin') !== url.origin) return answer(403)
    // The address only limits how often somebody can send. It is not stored.
    const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? '' })
    if (!success) return answer(429)
    const counts = readCounts(await request.text())
    if (!counts) return answer(400)
    try {
      await env.DB.prepare(ADD_SQL).bind(...addValues(dayOf(Date.now()), counts)).run()
    } catch (error) {
      console.error(error)
      return answer(503)
    }
    return answer(204)
  },
}
