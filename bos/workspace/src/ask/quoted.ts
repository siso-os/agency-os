// origin: siso build. Which lines of the handbook an answer shows: those that were found, and where one is a step of a list, the list it stands in. Read anew each
// time, so what was corrected since is right here too, and a page that is closed to them is gone.
import type { Box } from '../base/box.ts'
import { linesOf, readableDocs } from './from.ts'

type Line = ReturnType<typeof linesOf>[number]
const LIST: Record<string, 'ol' | 'ul'> = { numberedListItem: 'ol', bulletListItem: 'ul', checkListItem: 'ul' }, MOST = 8
/** One step out of a list says nothing by itself, so the list it stands in comes with it. */
function whole(lines: readonly Line[], asked: ReadonlySet<string>): { is: 'ol' | 'ul' | 'p'; lines: Line[] }[] {
  const out: { is: 'ol' | 'ul' | 'p'; lines: Line[] }[] = []
  for (let n = 0; n < lines.length;) {
    const is = LIST[lines[n]!.type]; let end = n + 1; if (is) while (end < lines.length && lines[end]!.type === lines[n]!.type) end += 1
    const some = lines.slice(n, end).filter((one) => one.id && one.text.trim()); if (some.some((one) => asked.has(one.id!))) out.push({ is: is ?? 'p', lines: some.length > MOST ? some.filter((one) => asked.has(one.id!)) : some }); n = end
  }
  return out
}
/** Each page once, with what it says; one that says nothing of it any more is left out. */
export function quotesOf(box: Box, all: readonly { doc: string; block: string }[]) {
  const docs = new Map(readableDocs(box).map((one) => [one.id, one]))
  return [...new Set(all.map((one) => one.doc))].flatMap((id) => { const doc = docs.get(id); if (!doc) return []; const quotes = whole(linesOf(doc.body), new Set(all.filter((one) => one.doc === id).map((one) => one.block))); return quotes.length ? [{ doc, quotes }] : [] })
}
