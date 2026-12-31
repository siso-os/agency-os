// Publish before the database. A receiver or operator hold is never ours to remove.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
export const HOLD = 'OUTBOUND_PAUSED.json'
export function localHold(file) {
  try {
    const note = JSON.parse(readFileSync(file, 'utf8'))
    if (note.source === 'local-restore' && typeof note.id === 'string' && /^[a-f0-9-]{36}$/.test(note.id)) return note.id
  } catch { /* a foreign or damaged hold stays closed */ }
  return null
}
export function pauseRestore(data) {
  const file = join(data, HOLD)
  if (existsSync(file) && !localHold(file)) return
  const id = randomUUID(), next = file + '.' + id
  writeFileSync(next, JSON.stringify({ source: 'local-restore', id }), { flag: 'wx', mode: 0o600, flush: true })
  renameSync(next, file)
}
