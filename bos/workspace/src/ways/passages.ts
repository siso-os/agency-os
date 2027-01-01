// Handbook search delegates to the single Knowledge search index (`docs/passages.ts`) so there is one search engine.
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import type { Doc } from '../base/model.ts'
import { findDocs } from '../docs/passages.ts'
import { linesOf } from '../docs/door.ts'
import { fold } from '../base/fold.ts'
import { said } from './answer.ts'

type Terms = ReturnType<typeof said>
interface Passage { block: string; quote: string; body: Terms; topic: Terms }
const cache = new WeakMap<Doc, Passage[]>()
function passages(doc: Doc) {
  const saved = cache.get(doc)
  if (saved) return saved
  const title = [doc.title, ...(doc.asked ?? [])].join(' ')
  let topic = said(title)
  const parts: Passage[] = []
  for (const { id, text, type } of linesOf(doc.body)) {
    if (!id || !text.trim()) continue
    if (type === 'heading') { topic = said(title + ' ' + text); continue }
    parts.push({ block: id, quote: text, body: said(text), topic })
  }
  cache.set(doc, parts)
  return parts
}

export interface Hit { doc: Doc; block: string; quote: string; href: string; score: number }
export function searchHandbook(box: Box, question: string): Hit[] {
  const ask = said(fold(question).replace(/\b(how long|how many|bao lau|bao nhieu)\b/g, ' '))
  if (!ask.ones.length) return []
  const hits: Hit[] = []
  // Discover candidate docs via the single Knowledge search (handles accent-free, body, handbook, and capture text).
  const foundDocs = new Set<Doc>()
  for (const hit of findDocs(box, ask.ones)) foundDocs.add(hit.doc)
  // Also allow partial multi-word question matches across handbook docs.
  if (ask.ones.length > 1) {
    for (const word of ask.ones) {
      for (const hit of findDocs(box, [word])) foundDocs.add(hit.doc)
    }
  }
  for (const doc of foundDocs) {
    for (const { body, topic, block, quote } of passages(doc)) {
      let matched = 0, direct = 0
      for (const word of ask.ones) {
        if (body.ones.includes(word)) { direct++; matched++ }
        else if (topic.ones.includes(word)) matched++
      }
      // A stray word from a longer question is not evidence for an answer.
      if (matched < Math.ceil(ask.ones.length * .5) || (!direct && matched !== ask.ones.length)) continue
      const pairs = ask.pairs.filter(pair => body.pairs.includes(pair) || topic.pairs.includes(pair)).length
      if (matched === 1 && ask.ones.length > 1 && !pairs) continue
      const score = matched + direct * .5 + pairs * .8
      hits.push({ doc, block, quote, href: to('docs', doc.id, 'block', block), score })
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 3)
}
