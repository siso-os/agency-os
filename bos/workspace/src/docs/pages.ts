// origin: siso build. Making, moving, copying and binning pages. Every one is a single step of undo.
import type { Box } from '../base/box.ts'
import { newId, type Doc, type Person } from '../base/model.ts'
import { isNamed, lessFor } from '../base/seen.ts'
import { works } from '../base/line.ts'

export const live = (docs: Doc[]) => docs.filter((one) => !one.bin)
/** Neither thrown away nor on the shelf: what lists and the tree show. */
export const shown = (docs: Doc[]) => docs.filter((one) => !one.bin && !one.shelf)
const byOrder = (a: Doc, z: Doc) => a.order - z.order || a.made - z.made || (a.id < z.id ? -1 : 1), heaps = new WeakMap<Doc[], Map<string | null, Doc[]>>()
/** The pages by the page they stand in. One whose page is gone, or that two people put inside each other, stands at the top: none is ever lost. */
function treeOf(docs: Doc[]): Map<string | null, Doc[]> {
  const had = heaps.get(docs)
  if (had) return had
  const here = new Map(shown(docs).map((one) => [one.id, one])), tree = new Map<string | null, Doc[]>()
  for (const one of here.values()) {
    const been = new Set([one.id]); let at = one.parent, round = false
    while (at !== null && here.has(at)) { if (been.has(at)) { round = at === one.id && one.id === [...been].sort()[0]; break } been.add(at); at = here.get(at)!.parent }
    const parent = round || (one.parent !== null && !here.has(one.parent)) ? null : one.parent, heap = tree.get(parent)
    if (heap) heap.push(one); else tree.set(parent, [one])
  }
  for (const heap of tree.values()) heap.sort(byOrder)
  heaps.set(docs, tree)
  return tree
}
export const under = (docs: Doc[], parent: string | null): Doc[] => treeOf(docs).get(parent) ?? []
export function trail(box: Box, doc: Doc): Doc[] { const out: Doc[] = []; for (let at = box.one('doc', doc.parent); at && !out.includes(at); at = box.one('doc', at.parent)) out.unshift(at); return out }
export function makeDoc(box: Box, part: Partial<Doc> = {}): Doc {
  // A role may show only what is shared with somebody: what they write themselves stays theirs, whoever writes in it last.
  const now = Date.now(), last = under(box.all('doc'), part.parent ?? null).at(-1), only = box.one('doc', part.parent)?.only, held = !!box.one('person', box.me)?.roles?.length
  return box.put('doc', { id: newId(), parent: null, order: (last?.order ?? 0) + 1, title: '', body: [], by: box.me, at: now, made: now, ...(only ? { only } : {}), ...(held ? { with: [box.me] } : {}), ...part })
}
/** Everything in a page, however deep. */
export function inside(box: Box, id: string): Doc[] { const all = box.all('doc'), been = new Set([id]), out: Doc[] = []; for (let next = [id]; next.length;) { const some = all.filter((one) => one.parent !== null && next.includes(one.parent) && !been.has(one.id)); for (const one of some) been.add(one.id); out.push(...some); next = some.map((one) => one.id) } return out }
export const fits = (box: Box, id: string, parent: string | null) => id !== parent && !inside(box, id).some((one) => one.id === parent)
/** Puts a page under another, before one of its pages or at the end. A page can never go inside itself. */
export function moveDoc(box: Box, id: string, parent: string | null, before: string | null) {
  if (id === before || !fits(box, id, parent)) return false
  const beside = under(box.all('doc'), parent).filter((one) => one.id !== id), found = before ? beside.findIndex((one) => one.id === before) : -1, at = found < 0 ? beside.length : found
  const prev = beside[at - 1]?.order ?? (beside[at]?.order ?? 1) - 1, next = beside[at]?.order ?? prev + 2, order = (prev + next) / 2
  box.together(() => {
    box.patch('doc', id, { parent, order })
    // Between two numbers that touch there is no third: then all of them are counted anew.
    if (order <= prev || order >= next) [...beside.slice(0, at), box.one('doc', id)!, ...beside.slice(at)].forEach((one, n) => { if (one.order !== n + 1) box.patch('doc', one.id, { order: n + 1 }) })
  })
  return true
}
export type How = 'before' | 'in' | 'after'
/** Beside a page or into it, the way it is shown. */
export function placeDoc(box: Box, id: string, on: string, how: How) {
  const at = box.one('doc', on)
  if (!at || id === on) return false
  if (how === 'in') return moveDoc(box, id, on, null)
  const parent = at.parent && box.one('doc', at.parent) ? at.parent : null, beside = under(box.all('doc'), parent).filter((one) => one.id !== id)
  return moveDoc(box, id, parent, how === 'before' ? on : beside[beside.findIndex((one) => one.id === on) + 1]?.id ?? null)
}
/** One step with the arrow keys: up, down, into the page above it, or out beside the page it is in. */
export function stepDoc(box: Box, id: string, way: 'up' | 'down' | 'in' | 'out') {
  const doc = box.one('doc', id), beside = doc ? under(box.all('doc'), doc.parent) : [], n = beside.findIndex((one) => one.id === id)
  if (!doc || n < 0) return false
  if (way === 'out') return !!doc.parent && placeDoc(box, id, doc.parent, 'after')
  const other = beside[n + (way === 'down' ? 1 : -1)]
  return !!other && placeDoc(box, id, other.id, way === 'in' ? 'in' : way === 'up' ? 'before' : 'after')
}
/** Marks a page and all in it with one moment, so they come back together. What was marked before keeps its own. */
const mark = (box: Box, id: string, how: 'bin' | 'shelf') => box.together(() => { const at = Date.now(); for (const one of [box.one('doc', id), ...inside(box, id)]) if (one && !one[how]) box.patch('doc', one.id, { [how]: at }) })
const unmark = (box: Box, id: string, how: 'bin' | 'shelf') => box.together(() => {
  const doc = box.one('doc', id)
  if (!doc) return
  for (const one of [doc, ...inside(box, id).filter((sub) => sub[how] === doc[how])]) box.patch('doc', one.id, { [how]: undefined })
  if (doc.parent && box.one('doc', doc.parent)?.[how]) box.patch('doc', id, { parent: null })
})
export const binDoc = (box: Box, id: string) => mark(box, id, 'bin')
export const fetchDoc = (box: Box, id: string) => unmark(box, id, 'bin')
export const shelveDoc = (box: Box, id: string) => mark(box, id, 'shelf')
export const unshelveDoc = (box: Box, id: string) => unmark(box, id, 'shelf')
/** A copy is a new page: nobody has read it, locked it or shown it to the world. */
const FRESH = { must: undefined, seen: undefined, opened: undefined, locked: undefined, web: undefined, look: undefined, back: undefined, also: undefined, keeper: undefined, way: undefined, guide: undefined, course: undefined } satisfies Partial<Doc>
export function copyDoc(box: Box, id: string, name: string): Doc | undefined {
  const doc = box.one('doc', id)
  if (!doc) return
  return box.together(() => { const copy = makeDoc(box, { ...doc, ...FRESH, id: newId(), title: name, star: false, by: box.me, at: Date.now(), made: Date.now(), order: doc.order + .5 }); for (const one of under(box.all('doc'), id)) { const sub = copyDoc(box, one.id, one.title); if (sub) box.patch('doc', sub.id, { parent: copy.id }) } return copy })
}

/** Who is asked to read a page: everybody who works here, or those it is for: a team, or the few who see it. */
export const readers = (people: Person[], doc?: Doc) => people.filter((one) => works(one) && (!doc?.only || isNamed(doc.only, one.id, one)) && lessFor(doc?.less, one.id, one) !== 'none' && (!doc?.way || doc.way === one.team))
export const hasRead = (doc: Doc, who: string) => (doc.seen?.[who] ?? 0) >= (doc.must ?? 0)
/** Everybody should read the page as it is now. Whoever asks has. `words` is what the others are told, before its name. */
export const askToRead = (box: Box, doc: Doc, words: string) => box.together(() => {
  const at = Date.now()
  box.patch('doc', doc.id, { must: at, seen: { ...doc.seen, [box.me]: at } })
  for (const one of readers(box.all('person'), doc)) if (one.id !== box.me) box.put('notice', { id: newId(), to: one.id, by: box.me, at, words: `${words} ${doc.title}`, on: { of: 'doc', id: doc.id } })
})
