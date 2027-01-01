// The server sends a scoped box. Local workspaces may also hold pages outside the current role.
import type { Box } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { seenBy } from '../base/seen.ts'
import { allows, limitsOf } from '../roles/rights.ts'
import { shown } from './pages.ts'
import { canHideSellingNote } from './selling.ts'

export function readableDocs(box: Box, includeStored = false) {
  const me = box.one('person', box.me)
  if (!me || me.left || me.talent) return []
  const limits = limitsOf(box, me)
  return (includeStored ? box.all('doc') : shown(box.all('doc'))).filter(doc =>
    !!box.one('doc', doc.id) &&
    (!doc.selling?.hiddenBy || canHideSellingNote(box, me, doc)) &&
    seenBy((of, id) => box.one(of, id), me.id, 'doc', doc) &&
    allows(box, limits, 'doc', doc, (of, item) => !!box.one(of, item.id)))
}

// A readable paragraph may mention a page the reader cannot open.
export function readableName(box: Box, docs = readableDocs(box)) {
  const titles = new Map(docs.map(doc => [doc.id, doc.title])), other = nameOf(box)
  return (of: string, id: string) => of === 'doc' ? titles.get(id) ?? '' : other(of, id)
}
