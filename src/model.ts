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
const monthNum = z.number().int().min(1).max(12)
const nonNegInt = z.number().int().min(0)
const posInt = z.number().int().min(1)

const narrativeParagraphs = z.array(short(260)).min(1).max(4)
const emphasis = z.array(short(36)).min(1).max(2).optional()

const rhythmChapter = z.strictObject({
  type: z.literal('rhythm'),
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
  note: short(140).optional(),
})

const topicsChapter = z.strictObject({
  type: z.literal('topics'),
  items: z
    .array(
      z.strictObject({
        name: short(24),
        summary: short(90),
      }),
    )
    .min(1)
    .max(5),
  note: short(140).optional(),
})

const clockChapter = z.strictObject({
  type: z.literal('clock'),
  hours: z.array(nonNegInt).length(24),
  night: z.strictObject({
    days: nonNegInt.max(366),
    latest: z
      .strictObject({
        date: isoDate,
        time: nightTime,
      })
      .nullable(),
  }),
  busiestDay: z
    .strictObject({
      date: isoDate,
      turns: posInt,
      story: short(160),
    })
    .nullable(),
})

const seasonsChapter = z.strictObject({
  type: z.literal('seasons'),
  series: z
    .array(
      z.strictObject({
        name: short(24),
        months: z.array(monthNum).min(1).max(12),
      }),
    )
    .min(1)
    .max(4),
  milestones: z
    .array(
      z.strictObject({
        label: short(20),
        text: short(100),
      }),
    )
    .min(1)
    .max(6),
  note: short(140).optional(),
})

const phrasesChapter = z.strictObject({
  type: z.literal('phrases'),
  phrases: z.array(short(60)).min(1).max(4),
  note: short(220),
  emphasis: z.array(short(36)).length(1).optional(),
})

const deepestChapter = z.strictObject({
  type: z.literal('deepest'),
  topic: short(36),
  date: short(20).optional(),
  rounds: z.number().int().min(2),
  paragraphs: z.array(short(240)).min(1).max(4),
  emphasis,
})

const changeChapter = z.strictObject({
  type: z.literal('change'),
  paragraphs: narrativeParagraphs,
  emphasis,
})

const portraitChapter = z.strictObject({
  type: z.literal('portrait'),
  summary: short(90).optional(),
  tags: z.array(z.strictObject({ label: short(8), evidence: short(160) })).min(2).max(4),
  mbti: z.strictObject({
    guess: z.string().regex(/^[EI][NS][TF][JP]$/),
    evidence: short(160),
  }).optional(),
  title: short(18),
})

const momentsChapter = z.strictObject({
  type: z.literal('moments'),
  items: z.array(z.strictObject({ phrase: short(16), text: short(72) })).min(2).max(4),
})

// Older v2 reports can still open their trait and wish chapters.
const traitChapter = z.strictObject({
  type: z.literal('trait'),
  paragraphs: narrativeParagraphs,
})

const pushbackChapter = z.strictObject({
  type: z.literal('pushback'),
  paragraphs: narrativeParagraphs,
  emphasis,
})

const wishChapter = z.strictObject({
  type: z.literal('wish'),
  paragraphs: narrativeParagraphs,
})

const unfinishedChapter = z.strictObject({
  type: z.literal('unfinished'),
  paragraphs: narrativeParagraphs,
})

export const chapterSchema = z.discriminatedUnion('type', [
  rhythmChapter,
  topicsChapter,
  clockChapter,
  seasonsChapter,
  phrasesChapter,
  deepestChapter,
  changeChapter,
  portraitChapter,
  momentsChapter,
  traitChapter,
  pushbackChapter,
  wishChapter,
  unfinishedChapter,
])

const documentSchema = z.strictObject({
  version: z.literal(2),
  year: z.number().int().min(1900).max(2200),
  recipient: short(36).optional(),
  observed: z
    .strictObject({
      first: isoDate,
      last: isoDate,
    })
    .optional(),
  chapters: z.array(chapterSchema).min(1).max(11),
  letter: z.strictObject({
    date: isoDate,
    salutation: short(64).optional(),
    paragraphs: z.array(short(3000)).min(1).max(200),
    emphasis,
  }),
  posters: z.array(short(88)).max(6).optional(),
})

export type Capsule = z.infer<typeof documentSchema>
export type Chapter = Capsule['chapters'][number]
export type ChapterType = Chapter['type']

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
  const rhythm = capsule.chapters.find((c) => c.type === 'rhythm')
  return rhythm ? rhythm.activeDays : null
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
  if (hash.length > MAX_FRAGMENT || !/^#v2:[\w-]+$/.test(hash)) throw Error('无法识别链接版本')
  const data = Uint8Array.from(
    atob(hash.slice(FRAGMENT_PREFIX.length).replaceAll('-', '+').replaceAll('_', '/')),
    (c) => c.charCodeAt(0),
  )
  if (data.length < 18) throw Error('链接不完整')
  const tail = new DataView(data.buffer)
  const length = tail.getUint32(data.length - 4, true)
  if (length > MAX_BYTES) throw Error('内容过长')
  // Bound the inflate buffer even when a corrupted trailer understates the size.
  const unpacked = gunzipSync(data, { out: new Uint8Array(length + 1) })
  if (unpacked.length !== length || crc32(unpacked) !== tail.getUint32(data.length - 8, true))
    throw Error('数据损坏')
  return parseJson(new TextDecoder('utf-8', { fatal: true }).decode(unpacked))
}
