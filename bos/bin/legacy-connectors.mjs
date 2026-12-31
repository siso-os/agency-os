// Whole connector fingerprints from kit tree a8ff311da327947a, before these files appeared
// in the lock. Config is always local. An added, edited or missing file protects the whole block.
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hash } from './laid.mjs'
import { sha256 } from './three.mjs'

const originals = {
  'client-desk': '45bac21bf7e2c3808d36b3bc2340800e7e444e402cee26343f99e22562bce7d5',
  'task-os': '45f82757933b17f93665a7230e4ddc23ad72c313b4f24da26c30118df0a371e1',
  whatsapp: 'f2d6f49d85e908d3deafeca84d23227e4fa8fc26c8c577434456b1509ef768f7',
}
const current = fileURLToPath(new URL('../workspace/connect/', import.meta.url))
const directory = path => existsSync(path) && lstatSync(path).isDirectory()
const fingerprint = entries => sha256(entries.map(([name, bytes]) => name + ':' + sha256(bytes) + '\n').join(''))

export function legacyConnectors(folder, lock) {
  if (lock?.only || !directory(join(folder, 'own'))) return []
  const found = []
  for (const [name, original] of Object.entries(originals)) {
    const prefix = 'own/' + name + '/', dir = join(folder, prefix)
    if (!directory(dir)) continue
    const names = readdirSync(dir).filter(p => p !== 'config.ts').sort()
    if (!names.includes('block.tsx') && !names.includes('server.ts')) continue
    const regular = names.every(p => lstatSync(join(dir, p)).isFile())
    const entries = regular ? names.map(p => [p, readFileSync(join(dir, p))]) : []
    const digest = fingerprint(entries)
    const tracked = Object.keys(lock?.files ?? {}).filter(p => p.startsWith(prefix) && p !== prefix + 'config.ts')
    const matchesLock = tracked.length === names.length && entries.every(([p, bytes]) =>
      [hash(bytes), sha256(bytes)].includes(lock.files[prefix + p]))
    const matchesCurrent = entries.every(([p, bytes]) => {
      const file = join(current, name, p)
      return existsSync(file) && lstatSync(file).isFile() && readFileSync(file).equals(bytes)
    }) && directory(join(current,name)) && readdirSync(join(current,name)).filter(p => p !== 'config.ts').length === entries.length
    const known = regular && names.includes('block.tsx') && names.includes('server.ts') &&
      (digest === original || digest === lock?.defaults?.[name] || matchesLock || matchesCurrent)
    found.push({ name, known, digest, files: names.map(p => prefix + p) })
  }
  return found
}
