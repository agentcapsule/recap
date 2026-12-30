import { z } from 'zod'
import { gzipSync, gunzipSync, strToU8 } from 'fflate'
import {
  FRAGMENT_PREFIX,
  MAX_BYTES,
  MAX_FRAGMENT,
  reportIssues,
} from '../skills/capsule-recap/scripts/report-rules.mjs'

const short = (max: number) => z.string().trim().min(1).max(max)
const isoDate = z.iso.date()
const nightTime = z.string().regex(/^0[0-4]:[0-5]\d$/, '深夜时刻须在 00:00 至 04:59 之间')
const nonNegInt = z.number().int().min(0)
const posInt = z.number().int().min(1)

const sourcesSchema = z.strictObject({
  tools: z.array(short(32)).max(12),
  deviceCount: posInt.max(99).optional(),
})

const openingSchema = z.strictObject({
  firstDate: isoDate.optional(),
  quote: short(56),
  highlight: short(18).optional(),
  echo: short(56),
  fragments: z.array(short(8)).min(3).max(10).optional(),
})

const rhythmSchema = z.strictObject({
  activeDays: posInt.max(366),
  sessions: posInt,
  turns: posInt.optional(),
  streak: z
    .strictObject({
      days: posInt.max(366),
      start: isoDate,
      end: isoDate,
    })
    .nullable(),
  gap: z
    .strictObject({
      days: posInt.max(365),
      after: isoDate,
      before: isoDate,
    })
    .nullable(),
  monthDays: z.array(nonNegInt.max(31).nullable()).length(12),
  note: short(96).optional(),
})

const clockSchema = z.strictObject({
  hours: z.array(nonNegInt).length(24),
  night: z.strictObject({
    days: nonNegInt.max(366),
    latest: z
      .strictObject({
        date: isoDate,
        time: nightTime,
        story: short(48).optional(),
      })
      .nullable(),
  }),
  busiestDay: z
    .strictObject({
      date: isoDate,
      turns: posInt,
    })
    .nullable(),
  bands: z
    .strictObject({
      peak: short(72).optional(),
      morning: short(72).optional(),
      afternoon: short(72).optional(),
      evening: short(72).optional(),
    })
    .optional(),
})

const tracksSchema = z.strictObject({
  early: short(40),
  middle: short(40),
  later: short(36),
  accent: short(14).optional(),
  note: short(48),
  revisit: z
    .strictObject({
      label: short(12),
      date: short(18),
      detail: short(52),
    })
    .optional(),
})

const phrasesSchema = z.strictObject({
  items: z
    .array(
      z.strictObject({
        text: short(32),
        highlight: short(12).optional(),
      }),
    )
    .min(1)
    .max(3),
  note: short(90),
  emphasis: short(28).optional(),
})

const projectSchema = z.strictObject({
  title: short(16).optional(),
  name: short(28),
  span: short(20),
  stamp: short(4).optional(),
  items: z
    .array(
      z.strictObject({
        text: short(18),
        cut: z.boolean().optional(),
      }),
    )
    .min(3)
    .max(5),
  stages: z
    .array(
      z.strictObject({
        label: short(6),
        period: short(18),
        text: short(72),
        highlight: short(22).optional(),
      }),
    )
    .min(2)
    .max(4),
  summary: short(68).optional(),
})

const shiftSchema = z.strictObject({
  before: z.strictObject({
    period: short(10),
    code: short(12),
    quote: short(64),
    echo: short(18),
  }),
  after: z.strictObject({
    period: short(10),
    code: short(12),
    quote: short(64),
    highlight: short(20).optional(),
    echo: short(18),
  }),
  headline: short(40),
  reflection: short(56),
})

const portraitSchema = z.strictObject({
  titleLines: z.array(short(12)).length(2),
  subtitle: short(40),
  tags: z
    .array(
      z.strictObject({
        label: short(8),
        evidence: short(160),
      }),
    )
    .min(2)
    .max(4),
  mbti: z
    .strictObject({
      code: z.string().regex(/^[EI][NS][TF][JP]$/),
      evidence: short(160),
    })
    .optional(),
})

const letterSchema = z.strictObject({
  date: isoDate,
  salutation: short(36).optional(),
  paragraphs: z.array(short(3000)).min(1).max(200),
  emphasis: z.array(short(36)).min(1).max(2).optional(),
  ps: short(180).optional(),
})

const sealSchema = z.strictObject({
  sampleNote: short(48).optional(),
  posterQuote: short(40).optional(),
})

const documentSchema = z.strictObject({
  version: z.literal(3),
  year: z.number().int().min(1900).max(2200),
  recipient: short(36).optional(),
  observed: z
    .strictObject({
      first: isoDate,
      last: isoDate,
    })
    .optional(),
  sources: sourcesSchema.optional(),
  opening: openingSchema.optional(),
  rhythm: rhythmSchema.optional(),
  clock: clockSchema.optional(),
  tracks: tracksSchema.optional(),
  phrases: phrasesSchema.optional(),
  project: projectSchema.optional(),
  shift: shiftSchema.optional(),
  portrait: portraitSchema.optional(),
  letter: letterSchema,
  seal: sealSchema.optional(),
})

export type Capsule = z.infer<typeof documentSchema>

export const model = documentSchema.superRefine((doc, ctx) => {
  for (const issue of reportIssues(doc)) ctx.addIssue({ code: 'custom', ...issue })
})

export { MAX_BYTES, MAX_FRAGMENT, FRAGMENT_PREFIX }

export function getPeakMonths(monthDays: readonly (number | null)[]): number[] {
  let peak = 0
  for (const d of monthDays) if (d !== null && d > peak) peak = d
  if (peak === 0) return []
  return monthDays.flatMap((d, idx) => (d === peak ? [idx + 1] : []))
}

export function getPeakHours(hours: readonly number[]): number[] {
  const peak = Math.max(0, ...hours)
  if (peak === 0) return []
  return hours.flatMap((n, h) => (n === peak ? [h] : []))
}

export function getActiveDays(capsule: Capsule): number | null {
  return capsule.rhythm ? capsule.rhythm.activeDays : null
}

export function getRecipientName(capsule: Capsule): string {
  return capsule.recipient ?? '你'
}

export function getLetterSalutation(capsule: Capsule): string {
  return capsule.letter.salutation ?? `${getRecipientName(capsule)}，`
}

export function parseJson(json: string): Capsule {
  if (strToU8(json).length > MAX_BYTES) throw Error('文件超过 256 KB')
  return model.parse(JSON.parse(json))
}

export function encode(input: Capsule): string {
  const bytes = strToU8(JSON.stringify(model.parse(input)))
  if (bytes.length > MAX_BYTES) throw Error('内容超过 256 KB')
  const zip = gzipSync(bytes, { level: 9, mtime: 0 })
  let raw = ''
  for (let p = 0; p < zip.length; p += 8192)
    raw += String.fromCharCode(...zip.subarray(p, p + 8192))
  return FRAGMENT_PREFIX + btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function crc32(buf: Uint8Array): number {
  let crc = -1
  for (const b of buf) {
    crc ^= b
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ -1) >>> 0
}

export function decode(hash: string): Capsule {
  if (hash.length > MAX_FRAGMENT || !/^#v3:[\w-]+$/.test(hash)) throw Error('无法识别链接版本（需要 #v3: 链接）')
  const data = Uint8Array.from(
    atob(hash.slice(FRAGMENT_PREFIX.length).replaceAll('-', '+').replaceAll('_', '/')),
    (c) => c.charCodeAt(0),
  )
  if (data.length < 18) throw Error('链接不完整')
  const tail = new DataView(data.buffer)
  const length = tail.getUint32(data.length - 4, true)
  if (length > MAX_BYTES) throw Error('内容过长')
  const unpacked = gunzipSync(data, { out: new Uint8Array(length + 1) })
  if (unpacked.length !== length || crc32(unpacked) !== tail.getUint32(data.length - 8, true))
    throw Error('数据损坏')
  return parseJson(new TextDecoder('utf-8', { fatal: true }).decode(unpacked))
}
