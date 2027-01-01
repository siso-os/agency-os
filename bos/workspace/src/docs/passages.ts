// One scorer, one cached folded index, and one permission-filtered excerpt over all knowledge: notes, company pages, handbook, and saved files.
import { forgive, nearLine } from '../base/alike.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Doc, Kept, Lang } from '../base/model.ts'
import { seenBy } from '../base/seen.ts'
import { readableDocs, readableName } from './readable.ts'
import { linesOf, mentionsOf, opening } from './write.ts'

export type DocSource = 'note' | 'handbook' | 'file' | 'page'
export interface Passage { block: string; words: string[] }
export interface Visit { query: string; top: number; list: number; selected?: string; passage?: Passage }
export interface DocHit {
  doc: Doc
  line: string
  worth: number
  marks: string[]
  passage?: Passage
  source: DocSource
  at: number
}
export interface KnowledgeFileHit {
  file: Kept
  source: 'file'
  at: number
  worth: number
}

export function docSource(doc: Doc): DocSource {
  if (doc.capture && doc.capture.kind !== 'type') return 'file'
  if (doc.way !== undefined || doc.must) return 'handbook'
  if (doc.only?.length === 1) return 'note'
  return 'page'
}

export function sourceLabel(source: DocSource, lang: Lang): string {
  if (lang === 'vi') {
    if (source === 'note') return 'Ghi chú riêng'
    if (source === 'handbook') return 'Sổ tay'
    if (source === 'file') return 'Tệp đã lưu'
    return 'Trang công ty'
  }
  if (source === 'note') return 'Private note'
  if (source === 'handbook') return 'Handbook'
  if (source === 'file') return 'Saved file'
  return 'Company page'
}

export function captureSearchText(doc: Doc): string {
  const c = doc.capture
  if (!c) return ''
  return [c.fileName, c.sourceUrl, c.extracted].filter(Boolean).join('\n')
}

const FOLD_CODE = new Map<number, number>()
for (const [lo, hi] of [[0x00c0, 0x024f], [0x1e00, 0x1eff]] as const) {
  for (let c = lo; c <= hi; c++) {
    const mapped = fold(String.fromCharCode(c))
    if (mapped.length === 1 && mapped.charCodeAt(0) < 128) FOLD_CODE.set(c, mapped.charCodeAt(0))
  }
}

function fastFold(text: string): string {
  const n = text.length
  let upper = false, nonAscii = false
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i)
    if (c >= 128) { nonAscii = true; break }
    if (c >= 65 && c <= 90) upper = true
  }
  if (!nonAscii) return upper ? text.toLowerCase() : text
  const out = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i)
    if (c < 128) out[i] = c >= 65 && c <= 90 ? c + 32 : c
    else {
      const mapped = FOLD_CODE.get(c)
      if (mapped === undefined) return fold(text)
      out[i] = mapped
    }
  }
  return String.fromCharCode(...out)
}

function maskOf(word: string): number {
  let mask = 0
  for (let i = 0; i < word.length; i++) {
    const c = word.charCodeAt(i)
    if (c >= 97 && c <= 122) mask |= 1 << (c - 97)
    else if (c >= 48 && c <= 57) mask |= 1 << (26 + ((c - 48) % 6))
  }
  return mask
}

// Intrinsic per-revision cache only: never caches viewer rights, hit lists, or resolved titles of other mentioned docs.
interface CachedDoc {
  titleFolded: string
  askedFolded: string
  rawBodyText: string
  rawBodyFolded: string
  captureText: string
  captureFolded: string
  allFolded: string
  mask: number
  hasMentions: boolean
}
const docCache = new WeakMap<Doc, CachedDoc>()

function hasMentionIn(body: unknown[]): boolean {
  for (const raw of body) {
    if (!raw || typeof raw !== 'object') continue
    const block = raw as { type?: string; content?: unknown; children?: unknown[] }
    if (block.type === 'page') return true
    if (Array.isArray(block.content)) {
      for (const bit of block.content) {
        if (bit && typeof bit === 'object' && (bit as { type?: string }).type === 'mention') return true
      }
    }
    if (Array.isArray(block.children) && hasMentionIn(block.children)) return true
  }
  return false
}

function cacheOf(doc: Doc): CachedDoc {
  const saved = docCache.get(doc)
  if (saved) return saved
  const titleFolded = fastFold(doc.title)
  const askedFolded = doc.asked?.length ? fastFold(doc.asked.join(' ')) : ''
  const rawBodyText = linesOf(doc.body).map(one => one.text).filter(Boolean).join('\n')
  const rawBodyFolded = rawBodyText ? fastFold(rawBodyText) : ''
  const captureText = captureSearchText(doc)
  const captureFolded = captureText ? fastFold(captureText) : ''
  const allFolded = [titleFolded, askedFolded, rawBodyFolded, captureFolded].filter(Boolean).join('\n')
  const entry: CachedDoc = {
    titleFolded,
    askedFolded,
    rawBodyText,
    rawBodyFolded,
    captureText,
    captureFolded,
    allFolded,
    mask: maskOf(allFolded),
    hasMentions: hasMentionIn(doc.body),
  }
  docCache.set(doc, entry)
  return entry
}

function buildHit(doc: Doc, words: string[], foldedWords: string[], name: (of: string, id: string) => string, titleHit: boolean, captureHit: boolean, fuzzyScore: number): DocHit {
  const lines = linesOf(doc.body, name)
  const full = (text: string) => {
    const f = fastFold(text)
    return foldedWords.every(word => f.includes(word))
  }
  const hit = lines.find(one => one.text && full(one.text)) ?? (titleHit ? undefined :
    lines.find(one => one.text && forgive(one.text, words)) ?? lines.find(one => one.text && words.some(word => forgive(one.text, [word]))))
  const captureText = captureSearchText(doc)
  const captureLine = !hit && (captureHit || !titleHit) && captureText
    ? captureText.split(/\n+/).find(part => full(part)) ?? captureText.split(/\n+/).find(part => foldedWords.some(word => fastFold(part).includes(word)))
    : undefined
  const sourceText = hit?.text ?? captureLine ?? doc.title
  const foldedSource = fastFold(sourceText)
  const marks = words.map((word, i) => foldedSource.includes(foldedWords[i]!) ? word :
    sourceText.match(/[\p{L}\p{N}]+/gu)?.find(token => forgive(token, [word])) ?? word)
  const textForSnippet = hit?.text ?? captureLine
  const sentence = textForSnippet?.split(/(?<=[.!?。])\s+/u).find(part => {
    const f = fastFold(part)
    return marks.every(mark => f.includes(fastFold(mark)))
  })
  const line = textForSnippet ? nearLine(sentence ?? textForSnippet, marks).slice(0, 120) : opening(doc.body, 90, name)
  const worth = titleHit ? 5 + Math.min(8, (fuzzyScore || words.length) * .6) : captureHit && !hit ? 3.5 + Math.min(4, words.length * .35) : 2 + Math.min(4, (fuzzyScore || words.length) * .35)
  return {
    doc,
    line,
    worth,
    marks,
    passage: hit ? { block: hit.id, words: marks } : undefined,
    source: docSource(doc),
    at: doc.at,
  }
}

export function findDocs(box: Box, words: string[]): DocHit[] {
  const foldedWords = words.map(w => fastFold(w)).filter(Boolean)
  if (!foldedWords.length) return []
  const queryMask = foldedWords.reduce((m, w) => m | maskOf(w), 0)
  const docs = readableDocs(box)
  let nameCache: ((of: string, id: string) => string) | undefined
  const getName = () => nameCache ??= readableName(box, docs)
  const matchedIds = new Set<string>()
  const exact: DocHit[] = []

  // Fast exact / accent-free pass over the cached per-doc folded index.
  for (const doc of docs) {
    const entry = cacheOf(doc)
    let titleHit = false, allHit = false, captureHit = false
    if ((entry.mask & queryMask) === queryMask) {
      titleHit = foldedWords.every(w => entry.titleFolded.includes(w))
      if (titleHit) {
        allHit = true
      } else if (foldedWords.every(w => entry.allFolded.includes(w))) {
        allHit = true
        captureHit = !!entry.captureFolded && foldedWords.every(w => entry.captureFolded.includes(w))
      }
    }
    if (!allHit && entry.hasMentions) {
      const mentionedText = fastFold(linesOf(doc.body, getName()).map(one => one.text).filter(Boolean).join('\n'))
      if (foldedWords.every(w => mentionedText.includes(w))) allHit = true
    }
    if (!allHit) continue
    matchedIds.add(doc.id)
    exact.push(buildHit(doc, words, foldedWords, getName(), titleHit, captureHit, 0))
  }

  if (exact.length >= 5) return exact

  // Typo-forgiving fallback when direct accent-free matches are scarce.
  for (const doc of docs) {
    if (matchedIds.has(doc.id)) continue
    const entry = cacheOf(doc)
    const titleScore = forgive(entry.titleFolded, foldedWords)
    const bodyText = entry.hasMentions
      ? [linesOf(doc.body, getName()).map(one => one.text).filter(Boolean).join('\n'), entry.captureText].filter(Boolean).join('\n')
      : [entry.askedFolded, entry.rawBodyFolded, entry.captureFolded].filter(Boolean).join('\n')
    const bodyScore = titleScore ? 0 : forgive(bodyText, foldedWords)
    if (!titleScore && !bodyScore) continue
    exact.push(buildHit(doc, words, foldedWords, getName(), titleScore > 0, !titleScore && !!entry.captureFolded && forgive(entry.captureFolded, foldedWords) > 0, titleScore || bodyScore))
  }

  return exact
}

/** Readable standalone knowledge files (excludes trashed files and files bound to another record such as receipts, leave, consent, or doc attachments). */
export function readableKnowledgeFiles(box: Box): Kept[] {
  const me = box.one('person', box.me)
  if (!me || me.left || me.talent || me.access === 'guest') return []
  return box.all('file').filter(file =>
    !file.bin && !file.of && seenBy((of, id) => box.one(of, id), me.id, 'file', file))
}

export function findKnowledgeFiles(box: Box, words: string[]): KnowledgeFileHit[] {
  const foldedWords = words.map(w => fastFold(w)).filter(Boolean)
  if (!foldedWords.length) return []
  const queryMask = foldedWords.reduce((m, w) => m | maskOf(w), 0)
  const out: KnowledgeFileHit[] = []
  for (const file of readableKnowledgeFiles(box)) {
    const f = fastFold(file.name)
    if ((maskOf(f) & queryMask) !== queryMask) continue
    if (!foldedWords.every(w => f.includes(w))) continue
    out.push({ file, source: 'file', at: file.at, worth: 4 + Math.min(4, foldedWords.length * .4) })
  }
  return out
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
