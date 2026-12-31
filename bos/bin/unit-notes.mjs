// A unit's old numbered lines stay on its page. New lines sort by generation, then by a unique name
// within that generation. The number is for display and lookup, never the identity of a change.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const NOTES = 'unit-notes'
export const isNote = (path) => /^unit-notes\/[^/]+\.json$/.test(path)

export function notesIn(folder) {
  const dir = join(folder, NOTES)
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter(name => name.endsWith('.json')).sort().map(name => {
    const path = join(dir, name), note = JSON.parse(readFileSync(path, 'utf8'))
    if (!/^\d{8}-[\da-f-]+\.json$/.test(name) || !note?.what || !note.on || !/^[\da-f]{16}$/.test(note.seal)) throw new Error(`Invalid change note in ${path}`)
    return { ...note, name }
  })
}

export function versionsOf(legacy, notes) {
  const versions = legacy.map(one => ({ ...one }))
  for (const { on, what, why, seal, repair } of notes) {
    const last = versions.at(-1)
    // A repair belongs to the version it was made against, never to a sibling that happened to sort first.
    if (last && repair === last.seal && repair) {
      last.what = `${last.what.replace(/\.$/, '')}; ${what}`
      if (why) last.why = why
      last.seal = seal
      delete last.at
    } else versions.push({ n: (last?.n ?? 0) + 1, on, what, ...(why && { why }), seal })
  }
  return versions
}
