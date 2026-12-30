import defaultSample from '../../examples/sample.json'
import { model, type Capsule } from '../model'
import { PERSONA_AZHOU } from './personas'
import type { RecapReportV3 } from './recap-v3-types'
import {
  ALL_SCENE_IDS,
  decodeV3HashToReport,
  encodeV3ShareUrl,
  hydrateCapsule,
  parseCapsuleJson,
  resolveSceneIds,
  type SceneId,
} from './hydrator'

export { ALL_SCENE_IDS, encodeV3ShareUrl, hydrateCapsule, resolveSceneIds, type SceneId }

/**
 * Unified data loader supporting:
 * 1. window.__RECAP_DATA__  — server-injected Capsule v3 payload
 * 2. ?api=<url>             — remote Capsule v3 JSON endpoint
 * 3. #v3:<gzip-base64url>   — official Capsule v3 compressed share hash
 * 4. ?persona=azhou/#azhou  — built-in second sample persona preview
 * 5. ?skip=05,06            — simulate missing optional chapters for QA
 */
export async function loadReport(): Promise<{ report: RecapReportV3; skipped: Set<string>; sourceLabel: string }> {
  const params = new URLSearchParams(window.location.search)
  const hash = window.location.hash || ''
  const skipped = new Set<string>(
    (params.get('skip') || '')
      .split(',')
      .map(s => s.trim().padStart(2, '0'))
      .filter(s => /^\d\d$/.test(s)),
  )

  const injected = (window as unknown as { __RECAP_DATA__?: unknown }).__RECAP_DATA__
  if (injected) {
    try {
      return { report: hydrateCapsule(model.parse(injected)), skipped, sourceLabel: 'injected' }
    } catch (err) {
      console.warn('[adapter] Invalid window.__RECAP_DATA__:', err)
    }
  }

  const apiUrl = params.get('api')
  if (apiUrl) {
    try {
      const resp = await fetch(apiUrl, { headers: { Accept: 'application/json' } })
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const json = await resp.json()
      return { report: hydrateCapsule(model.parse(json)), skipped, sourceLabel: 'api' }
    } catch (err) {
      console.warn('[adapter] Failed to fetch ?api= report, falling back to sample:', err)
    }
  }

  if (hash.startsWith('#v3:')) {
    try {
      return { report: decodeV3HashToReport(hash), skipped, sourceLabel: 'hash-v3' }
    } catch (err) {
      console.warn('[adapter] Invalid #v3: payload, falling back to sample:', err)
    }
  }

  const isAzhou = params.get('persona') === 'azhou' || hash === '#azhou' || hash.includes('azhou')
  const raw: Capsule = isAzhou ? PERSONA_AZHOU : model.parse(defaultSample)
  const report = hydrateCapsule(raw)
  if (isAzhou) report.id = 'azhou'
  else report.id = 'xiaoman'
  return { report, skipped, sourceLabel: isAzhou ? 'persona:azhou' : 'persona:xiaoman' }
}

export function getSceneLabel(id: SceneId, report: RecapReportV3): string {
  switch (id) {
    case '01': return report.opening.sealedTitle
    case '02': return `这一年，我们聊了 ${report.rhythm?.activeDays ?? 0} 天`
    case '03': return report.clock?.titleLines.join('') ?? '生物钟'
    case '04': return '这一年，念头的变化'
    case '05': return '听见你的口头禅'
    case '06': return report.project?.title || '今年，最在意的项目'
    case '07': return '年初的你，和现在不一样了'
    case '08': return '我眼里的你'
    case '09': return report.letter.heading
    case '10': return `封存 ${report.year}`
  }
}

export function parseImportedJson(text: string): RecapReportV3 {
  return parseCapsuleJson(text)
}
