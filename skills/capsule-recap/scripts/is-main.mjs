import { existsSync, realpathSync } from 'node:fs'

export function isMain(meta) {
  if (meta.main !== undefined) return meta.main
  // Before Node 22.18, compare the resolved entry path even for linked installations.
  const entry = process.argv[1]
  return !!entry && existsSync(entry) && realpathSync(entry) === meta.filename
}
