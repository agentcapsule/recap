import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import sample from '../examples/sample.json'
import { model, parseJson, encode, decode, MAX_BYTES } from '../src/model'

test('portable gzip UTF-8 fragment, including symbols and newlines', () => {
  const data = model.parse(sample)
  data.cover.subtitle = 'Écho # % + / 📚\n中文'
  const hash = encode(data)
  assert.match(hash, /^#v1:[a-zA-Z0-9_-]+$/)
  assert.deepEqual(decode(hash), data)
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(hash.slice(4), 'base64url')).toString()), data)
  assert.equal(encode(decode(hash)), hash)
})
test('unsupported versions, truncation and damaged gzip', () => {
  const hash = encode(model.parse(sample))
  const buf = Buffer.from(hash.slice(4), 'base64url')
  buf[buf.length - 8] ^= 1
  for (const h of [
    hash.slice(0, -16),
    '#v2:' + hash.slice(4),
    '#v1:' + buf.toString('base64url'),
    '#v1:abc!',
  ])
    assert.throws(() => decode(h))
})
test('reject invalid comparisons, empty titles and oversized documents', () => {
  assert.throws(() =>
    model.parse({ ...sample, chapters: [{ type: 'comparison', title: '对照', items: [] }] }),
  )
  assert.throws(() => model.parse({ ...sample, cover: { title: '   ' } }))
  assert.throws(() => parseJson(' '.repeat(MAX_BYTES + 1)))
})
test('arbitrary order and repeated chapter kinds', () => {
  const data = model.parse({
    ...sample,
    chapters: [sample.chapters[3], sample.chapters[3], sample.chapters[1]],
  })
  assert.deepEqual(decode(encode(data)), data)
})
