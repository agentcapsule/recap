import dashboard from './dashboard.html'
import { handle } from './worker.mjs'

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env, dashboard)
    } catch {
      return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
