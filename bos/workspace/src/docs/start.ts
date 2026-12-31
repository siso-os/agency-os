// origin: siso build. A page, or a whole set of them, from a template.
import type { Box } from '../base/box.ts'
import type { Doc, Lang } from '../base/model.ts'
import { makeDoc } from './pages.ts'
import { TEMPLATES, type Template } from './templates.ts'
import { write } from './write.ts'

const partsOf = (box: Box, one: Template, lang: Lang): Partial<Doc> => { const now = Date.now(); return { title: one[lang][0], icon: one.icon, cover: one.cover, body: write(one[lang][2]), ...(one.must ? { must: now, seen: { [box.me]: now } } : {}) } }
const fill = (box: Box, one: Template, lang: Lang, parent: string) => { for (const id of one.inside ?? []) { const sub = TEMPLATES.find((other) => other.id === id); if (sub) newFrom(box, sub, lang, parent) } }
export function newFrom(box: Box, one: Template, lang: Lang, parent: string | null = null): Doc {
  return box.together(() => { const doc = makeDoc(box, { parent, ...partsOf(box, one, lang) }); fill(box, one, lang, doc.id); return doc })
}
/** The same into a page that is there and empty. What it already has (its name, its cover) stays. */
export const beginFrom = (box: Box, doc: Doc, one: Template, lang: Lang) => box.together(() => { const part = partsOf(box, one, lang); box.patch('doc', doc.id, { ...part, title: doc.title || part.title, icon: doc.icon ?? part.icon, cover: doc.cover ?? part.cover }); fill(box, one, lang, doc.id) })
