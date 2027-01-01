import { answerAdmin, type AdminEnv } from './admin/api'
import type { Context } from './cloudflare'
import { answerDaily, type DailyEnv } from './daily/api'
import { answerStats, type StatsEnv } from './stats-api'

/** The game itself is static files, which never pass through here: see wrangler.jsonc. */
export default {
  async fetch(request: Request, env: StatsEnv & DailyEnv & AdminEnv, context: Context): Promise<Response> {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/stats') return answerStats(request, env)
    if (pathname === '/api/daily' || pathname.startsWith('/api/daily/')) return answerDaily(request, env, context)
    if (pathname === '/admin/api') return answerAdmin(request, env, context)
    return new Response(null, { status: 404 })
  },
}
