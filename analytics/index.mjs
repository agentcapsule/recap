import dashboard from './dashboard.html'
import { handle } from './worker.mjs'
import { expireTraffic } from './traffic.mjs'

export default {
  async scheduled(controller, env) {
    await expireTraffic(env.DB, controller.scheduledTime)
  },
  async fetch(request, env) {
    try {
      return await handle(request, env, dashboard)
    } catch {
      return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
    }
  },
}
