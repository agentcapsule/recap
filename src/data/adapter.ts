import defaultSample from '../../examples/sample.json'
import { model } from '../model'
import { PERSONA_AZHOU, PERSONA_XIAOMAN } from './personas'
import type { RecapReportV3 } from './recap-v3-types'
import {
  ALL_SCENE_IDS,
  capsuleV2ToRecapReport,
  decodeV2HashToReport,
  encodeV2ShareUrl,
  parseAnyReportJson,
  resolveSceneIds,
  type SceneId,
} from './v2-adapter'

export { ALL_SCENE_IDS, encodeV2ShareUrl, resolveSceneIds, type SceneId }

function decodeBase64Json(b64: string): unknown {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(padded)
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
  const json = new TextDecoder().decode(bytes)
  return JSON.parse(json)
}

function normalizePartialReport(raw: unknown): RecapReportV3 | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (obj.version === 2) {
    return capsuleV2ToRecapReport(model.parse(obj))
  }
  const partial = obj as Partial<RecapReportV3>
  const base = partial.id === 'azhou' ? PERSONA_AZHOU : PERSONA_XIAOMAN
  if (!partial.rhythm && !partial.opening && !partial.portrait && !partial.letter) return null
  return {
    ...base,
    ...partial,
    version: 3,
    observed: { ...base.observed, ...(partial.observed ?? {}) },
    opening: { ...base.opening, ...(partial.opening ?? {}) },
    rhythm: { ...base.rhythm, ...(partial.rhythm ?? {}) },
    clock: { ...base.clock, ...(partial.clock ?? {}) },
    tracks: { ...base.tracks, ...(partial.tracks ?? {}) },
    phrases: partial.phrases === null ? null : { ...base.phrases!, ...(partial.phrases ?? {}) },
    deepDive: partial.deepDive === null ? null : { ...base.deepDive!, ...(partial.deepDive ?? {}) },
    shift: partial.shift === null ? null : { ...base.shift!, ...(partial.shift ?? {}) },
    portrait: { ...base.portrait, ...(partial.portrait ?? {}) },
    letter: { ...base.letter, ...(partial.letter ?? {}) },
    seal: { ...base.seal, ...(partial.seal ?? {}) },
  }
}

/**
 * Unified backend/data loader supporting:
 * 1. window.__RECAP_DATA__  — server-injected Capsule v2 or RecapReportV3 payload
 * 2. ?api=<url>             — remote JSON endpoint (Capsule v2 or RecapReportV3)
 * 3. #v2:<gzip-base64url>   — official Capsule v2 compressed share hash
 * 4. #v3:<base64url-json>   — local dev share hash
 * 5. ?persona=azhou/#azhou  — built-in developer persona preview
 * 6. ?skip=05,06            — simulate missing optional chapters for QA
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

  // 1. Server-injected payload
  const injected = (window as unknown as { __RECAP_DATA__?: unknown }).__RECAP_DATA__
  if (injected) {
    try {
      const parsed = normalizePartialReport(injected)
      if (parsed) return { report: parsed, skipped, sourceLabel: 'injected' }
    } catch (err) {
      console.warn('[adapter] Invalid window.__RECAP_DATA__:', err)
    }
  }

  // 2. Remote backend API URL
  const apiUrl = params.get('api')
  if (apiUrl) {
    try {
      const resp = await fetch(apiUrl, { headers: { Accept: 'application/json' } })
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const json = await resp.json()
      const parsed = normalizePartialReport(json)
      if (parsed) return { report: parsed, skipped, sourceLabel: 'api' }
    } catch (err) {
      console.warn('[adapter] Failed to fetch ?api= report, falling back to built-in sample:', err)
    }
  }

  // 3. Official upstream Capsule v2 hash (#v2:...)
  if (hash.startsWith('#v2:')) {
    try {
      const parsed = decodeV2HashToReport(hash)
      return { report: parsed, skipped, sourceLabel: 'hash-v2' }
    } catch (err) {
      console.warn('[adapter] Invalid #v2: payload, falling back to built-in sample:', err)
    }
  }

  // 4. Local dev #v3: hash
  if (hash.startsWith('#v3:')) {
    try {
      const parsed = normalizePartialReport(decodeBase64Json(hash.slice(4)))
      if (parsed) return { report: parsed, skipped, sourceLabel: 'hash-v3' }
    } catch (err) {
      console.warn('[adapter] Invalid #v3: payload:', err)
    }
  }

  // 5. Built-in showcase persona (default: full-fidelity Xiaoman paired with upstream sample v2 for sharing)
  const isAzhou = params.get('persona') === 'azhou' || hash === '#azhou' || hash.includes('azhou')
  const base = isAzhou ? structuredClone(PERSONA_AZHOU) : structuredClone(PERSONA_XIAOMAN)
  if (!isAzhou) {
    base.rawV2 = model.parse(defaultSample)
  }
  if (skipped.has('05')) base.phrases = null
  if (skipped.has('06')) base.deepDive = null
  if (skipped.has('07')) base.shift = null
  return { report: base, skipped, sourceLabel: isAzhou ? 'persona:azhou' : 'persona:xiaoman' }
}

export function getSceneLabel(id: SceneId, report: RecapReportV3): string {
  switch (id) {
    case '01': return report.opening.sealedTitle
    case '02': return `这一年，我们聊了 ${report.rhythm.activeDays} 天`
    case '03': return report.clock.titleLines.join('')
    case '04': return '这一年，念头的变化'
    case '05': return '这三句话，一听就知道是你'
    case '06': return report.deepDive?.title || '今年，最上心的作品'
    case '07': return '年初的你，和现在不一样了'
    case '08': return '我眼里的你'
    case '09': return report.letter.heading
    case '10': return `封存 ${report.year}`
  }
}

export function parseImportedJson(text: string): RecapReportV3 {
  try {
    return parseAnyReportJson(text)
  } catch {
    const raw = JSON.parse(text)
    const parsed = normalizePartialReport(raw)
    if (!parsed) throw new Error('JSON 缺少必要的年度胶囊字段')
    return parsed
  }
}
