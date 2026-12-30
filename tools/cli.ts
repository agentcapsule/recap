import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { z } from 'zod'
import { model, parseJson, encode, decode } from '../src/model'
import { hydrateCapsule, resolveSceneIds } from '../src/data/hydrator'
import assert from 'node:assert/strict'

const [task, input, base = 'https://recap.agent-capsule.ai/'] = process.argv.slice(2)
if (task === 'schema') {
  const schema = JSON.stringify(z.toJSONSchema(model), null, 2) + '\n'
  await mkdir('schema', { recursive: true })
  await writeFile('schema/capsule-v3.schema.json', schema)
  await writeFile('skills/capsule-recap/references/capsule-v3.schema.json', schema)
} else if (input && (task === 'demo' || task === 'encode')) {
  const capsule = parseJson(await readFile(input, 'utf-8'))
  const hash = encode(capsule)
  assert.deepEqual(decode(hash), capsule)
  const url = new URL(base)
  url.hash = hash
  if (task === 'encode') console.log(url.href)
  else {
    const html = await readFile('dist/index.html', 'utf-8')
    const demo = html.replace(
      '<head>',
      '<head><script>if(!location.hash) location.replace("' + hash + '")</script>',
    )
    assert.notEqual(html, demo)
    await mkdir('local', { recursive: true })
    await writeFile('local/demo.html', demo)
    await writeFile('local/link.txt', url.href + '\n')
    const screens = resolveSceneIds(hydrateCapsule(capsule)).length
    console.log(
      'local/demo.html · ' +
        hash.length +
        ' fragment characters · ' +
        screens +
        ' screens',
    )
  }
} else throw Error('pnpm <demo|encode> <file.json> [base URL]')
