// Docs and the workspace palette share one scorer and one permission-filtered excerpt.
import { forgive, nearLine } from '../base/alike.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Doc } from '../base/model.ts'
import { readableDocs, readableName } from './readable.ts'
import { linesOf, mentionsOf, opening } from './write.ts'

export interface Passage { block: string; words: string[] }
export interface Visit { query: string; top: number; list: number; selected?: string; passage?: Passage }

export function findDocs(box: Box, words: string[]) {
  const docs = readableDocs(box), name = readableName(box, docs)
  return docs.flatMap(doc => {
    const title = forgive(doc.title, words)
    const lines = linesOf(doc.body, name)
    const body = title ? 0 : forgive(lines.map(one => one.text).filter(Boolean).join('\n'), words)
    if (!title && !body) return []
    // Prefer the exact passage even if an earlier paragraph has a fuzzy match.
    const full = (text: string) => words.every(word => fold(text).includes(word))
    const hit = lines.find(one => full(one.text)) ?? (title ? undefined :
      lines.find(one => forgive(one.text, words)) ?? lines.find(one => words.some(word => forgive(one.text, [word]))))
    const source = hit?.text ?? doc.title
    const marks = words.map(word => fold(source).includes(word) ? word :
      source.match(/[\p{L}\p{N}]+/gu)?.find(token => forgive(token, [word])) ?? word)
    const sentence = hit?.text.split(/(?<=[.!?。])\s+/u).find(part => marks.every(mark => fold(part).includes(fold(mark))))
    const line = hit ? nearLine(sentence ?? hit.text, marks).slice(0, 120) : opening(doc.body, 90, name)
    const worth = title ? 5 + Math.min(8, title * .6) : 2 + Math.min(4, body * .35)
    return [{ doc, line, worth, marks, passage: hit ? { block: hit.id, words: marks } : undefined }]
  })
}

// The shared read receipt is intentionally updated only once a day.
// Within this tab keep the actual order, isolated by workspace and reader.
const visits = new WeakMap<Box, Map<string, Map<string, number>>>()
export function remember(box: Box, id: string) {
  let readers = visits.get(box)
  if (!readers) visits.set(box, readers = new Map())
  let pages = readers.get(box.me)
  if (!pages) readers.set(box.me, pages = new Map())
  pages.delete(id)
  pages.set(id, Date.now())
  if (pages.size > 32) pages.delete(pages.keys().next().value!)
}

export function personal(docs: Doc[], me: string, box?: Box) {
  const pages = box && visits.get(box)?.get(me)
  const last = (doc: Doc) => pages?.get(doc.id) ?? doc.opened?.[me] ?? 0
  const newest = [...docs].sort((a, b) => b.at - a.at)
  return {
    recent: newest.filter(last).sort((a, b) => last(b) - last(a)).slice(0, 4),
    private: newest.filter(doc => doc.only?.length === 1 && doc.only[0] === me),
    named: newest.filter(doc => mentionsOf(doc.body).includes('person:' + me)),
  }
}

// Map folded letters back to UTF-16 offsets, including combining accents and surrogate pairs.
export function offsets(text: string, phrase: string, literal = false) {
  if (!phrase) return
  if (literal) {
    const start = text.indexOf(phrase)
    if (start >= 0) return { start, end: start + phrase.length }
    return
  }
  const index: number[] = []
  let plain = '', at = 0
  for (const letter of text) {
    const part = fold(letter)
    for (let i = 0; i < part.length; i++) index.push(at)
    plain += part
    at += letter.length
  }
  index.push(at)
  const needle = fold(phrase), start = plain.indexOf(needle)
  if (needle && start >= 0) return { start: index[start]!, end: index[start + needle.length]! }
}
