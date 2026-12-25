import { z } from 'zod'
import { gzipSync, gunzipSync, strToU8 } from 'fflate'

const short = (max: number) => z.string().trim().min(1).max(max)
const entry = z.strictObject({ label: short(20), text: short(85) })
const title = short(38)
const note = short(150).optional()
const chapter = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('overview'), title, items: z.array(entry).min(1).max(5), note }),
  z.strictObject({
    type: z.literal('timeline'),
    title,
    items: z.array(entry).min(2).max(12),
    note,
  }),
  z.strictObject({ type: z.literal('comparison'), title, items: z.array(entry).length(2), note }),
  z.strictObject({
    type: z.literal('quote'),
    title,
    label: short(30).optional(),
    quote: short(100),
    note,
  }),
  z.strictObject({
    type: z.literal('conversation'),
    title,
    messages: z
      .array(
        z.strictObject({
          role: z.enum(['reader', 'author']),
          text: short(120),
        }),
      )
      .min(1)
      .max(6),
    note,
  }),
  z.strictObject({
    type: z.literal('narrative'),
    title,
    paragraphs: z.array(short(200)).min(1).max(6),
    note,
  }),
])

export const model = z.strictObject({
  version: z.literal(1),
  locale: z.literal('zh-CN').optional(),
  year: z.number().int().min(1900).max(2200),
  recipient: z.strictObject({ name: short(36) }),
  author: z.strictObject({ name: short(36) }),
  appearance: z
    .strictObject({
      seed: z.number().int().min(0).max(2147483647),
      accent: z.enum(['azure', 'jade', 'amber']),
    })
    .optional(),
  cover: z.strictObject({ title: short(20), subtitle: short(52).optional() }),
  chapters: z.array(chapter).min(1).max(24),
  letter: z.strictObject({
    date: z.iso.date(),
    salutation: short(64),
    paragraphs: z.array(short(3000)).min(1).max(200),
    signature: short(96),
  }),
  posters: z
    .array(z.strictObject({ text: short(88) }))
    .min(1)
    .max(6),
})
export type Capsule = z.infer<typeof model>
export type Chapter = Capsule['chapters'][number]
export const MAX_BYTES = 256 * 1024
export const MAX_FRAGMENT = 384 * 1024

export function parseJson(json: string) {
  if (strToU8(json).length > MAX_BYTES) throw Error('文件超过 256 KB')
  return model.parse(JSON.parse(json))
}
export function encode(input: Capsule) {
  const bytes = strToU8(JSON.stringify(model.parse(input)))
  if (bytes.length > MAX_BYTES) throw Error('内容超过 256 KB')
  const zip = gzipSync(bytes, { level: 9, mtime: 0 })
  let raw = ''
  for (let p = 0; p < zip.length; p += 8192)
    raw += String.fromCharCode(...zip.subarray(p, p + 8192))
  return '#v1:' + btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function crc32(buf: Uint8Array) {
  let crc = -1
  for (const b of buf) {
    crc ^= b
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return (crc ^ -1) >>> 0
}
export function decode(hash: string) {
  if (hash.length > MAX_FRAGMENT || !/^#v1:[\w-]+$/.test(hash)) throw Error('无法识别链接版本')
  const data = Uint8Array.from(atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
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
