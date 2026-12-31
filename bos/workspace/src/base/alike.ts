// origin: siso build; scoring idea from MiniSearch (MIT, lucaong/minisearch), written small for Vietnamese and typos.
// A word typed a little wrong, without accents, or only in part still finds what you meant; the newest and the often-opened come first.
import { fold } from './fold.ts'

const DAY = 86_400_000, SPLIT = /[^\p{L}\p{N}]+/u, CACHE_LIMIT = 180_000

const FOLD_CODE = new Map<number, number>()
for (const [lo, hi] of [[0x00c0, 0x024f], [0x1e00, 0x1eff]] as const) {
  for (let c = lo; c <= hi; c++) {
    const mapped = fold(String.fromCharCode(c))
    if (mapped.length === 1 && mapped.charCodeAt(0) < 128) FOLD_CODE.set(c, mapped.charCodeAt(0))
  }
}

let foldBuf = new Uint16Array(256)

function fastFold(text: string): string {
  const n = text.length
  let upper = false, nonAscii = false
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i)
    if (c >= 128) { nonAscii = true; break }
    if (c >= 65 && c <= 90) upper = true
  }
  if (!nonAscii) return upper ? text.toLowerCase() : text
  if (n > foldBuf.length) foldBuf = new Uint16Array(Math.max(n, foldBuf.length * 2))
  for (let i = 0; i < n; i++) {
    const c = text.charCodeAt(i)
    if (c < 128) foldBuf[i] = c >= 65 && c <= 90 ? c + 32 : c
    else {
      const mapped = FOLD_CODE.get(c)
      if (mapped === undefined) return fold(text)
      foldBuf[i] = mapped
    }
  }
  return String.fromCharCode.apply(null, foldBuf.subarray(0, n) as unknown as number[])
}

function pop32(x: number): number {
  x = x - ((x >>> 1) & 0x55555555)
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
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

interface Prepared { round: number; folded: string; tokens: string[]; masks: number[]; allMask: number }
// Each search still visits only visible records. Share tokenization, never hits or
// rank. Keys belong to the current permission projection, not a process-wide list.
type Index = { entries: Map<string, Prepared>; round: number; dirty: boolean; lastCalls: number }
const indexes = new WeakMap<object, Index>()
const pendingDirty = new WeakSet<object>()
let activeWords: readonly string[] | null = null
let activeEntries: Map<string, Prepared> | null = null
let activeRound = 0
let activeSweep = false
let activeCalls = 0
let activeTouched = 0
let activeMisses = 0

/** Marks a permission projection's search tokenization cache so the next search drops deleted or edited text. */
export function markSearchDirty(projection: object): void {
  const index = indexes.get(projection)
  if (index) index.dirty = true
  else pendingDirty.add(projection)
}

/** `warm`: reads the texts of one part ahead of the first letter. It says nothing of what is gone, so it drops nothing. */
export function withSearchIndex<T>(projection: object, words: string[], run: () => T, warm = false): T {
  let index = indexes.get(projection)
  if (!index) {
    index = { entries: new Map(), round: 0, dirty: pendingDirty.has(projection), lastCalls: -1 }
    pendingDirty.delete(projection)
    indexes.set(projection, index)
  }
  const prevWords = activeWords, prevEntries = activeEntries, prevRound = activeRound
  const prevSweep = activeSweep, prevCalls = activeCalls, prevTouched = activeTouched, prevMisses = activeMisses
  const sweep = !warm && index.dirty && index.entries.size > 0
  if (sweep) index.round++
  activeWords = words
  activeEntries = index.entries
  activeRound = index.round
  activeSweep = sweep
  activeCalls = 0
  activeTouched = 0
  activeMisses = 0
  try { return run() } finally {
    const calls = activeCalls, touched = activeTouched, misses = activeMisses, round = activeRound
    activeWords = prevWords
    activeEntries = prevEntries
    activeRound = prevRound
    activeSweep = prevSweep
    activeCalls = prevCalls
    activeTouched = prevTouched
    activeMisses = prevMisses
    if (sweep) {
      index.dirty = false
      // Drop deleted, edited and no longer searched text without flushing the rest.
      if (touched < index.entries.size) {
        for (const [text, entry] of index.entries) if (entry.round !== round) index.entries.delete(text)
      }
      index.lastCalls = calls
    } else if (warm) {
      // The first search that is asked for counts the texts.
    } else if (index.lastCalls < 0) {
      index.lastCalls = calls
    } else if (misses > 0 || calls !== index.lastCalls) {
      // A standalone caller (outside Box) changed the searched text; sweep on next search.
      index.dirty = true
      index.lastCalls = calls
    }
  }
}

function prepare(text: string, words: readonly string[]): Prepared {
  const entries = words === activeWords ? activeEntries : null
  if (entries) {
    activeCalls++
    const hit = entries.get(text)
    if (hit) {
      if (activeSweep && hit.round !== activeRound) { hit.round = activeRound; activeTouched++ }
      return hit
    }
    activeMisses++
  }
  const folded = fastFold(text)
  const tokens: string[] = [], masks: number[] = []
  let allMask = 0, ascii = true
  for (let i = 0; i < folded.length; i++) if (folded.charCodeAt(i) >= 128) { ascii = false; break }
  if (ascii) {
    let start = -1, m = 0
    for (let i = 0; i <= folded.length; i++) {
      const c = i < folded.length ? folded.charCodeAt(i) : 0
      const isAlpha = c >= 97 && c <= 122, isDigit = c >= 48 && c <= 57
      if (isAlpha || isDigit) {
        if (start < 0) { start = i; m = 0 }
        m |= isAlpha ? 1 << (c - 97) : 1 << (26 + ((c - 48) % 6))
      } else if (start >= 0) {
        tokens.push(folded.slice(start, i))
        masks.push(m)
        allMask |= m
        start = -1
      }
    }
  } else {
    for (const tok of folded.split(SPLIT)) {
      if (!tok) continue
      const m = maskOf(tok)
      tokens.push(tok)
      masks.push(m)
      allMask |= m
    }
  }
  const entry: Prepared = { round: activeRound, folded, tokens, masks, allMask }
  if (entries && entries.size < CACHE_LIMIT && text.length <= 4096) {
    entries.set(text, entry)
    if (activeSweep) activeTouched++
  }
  return entry
}

function far1Range(a: string, z: string, lz: number): number {
  const la = a.length, diff = la - lz
  if (diff > 1 || diff < -1) return 2
  let i = 0
  while (i < la && i < lz && a.charCodeAt(i) === z.charCodeAt(i)) i++
  if (i === la && i === lz) return 0
  if (diff === 0) {
    let k = i + 1
    while (k < la && a.charCodeAt(k) === z.charCodeAt(k)) k++
    if (k === la) return 1
    if (i + 1 < la && a.charCodeAt(i) === z.charCodeAt(i + 1) && a.charCodeAt(i + 1) === z.charCodeAt(i)) {
      k = i + 2
      while (k < la && a.charCodeAt(k) === z.charCodeAt(k)) k++
      if (k === la) return 1
    }
    return 2
  }
  if (diff === 1) {
    let k = i
    while (k < lz && a.charCodeAt(k + 1) === z.charCodeAt(k)) k++
    return k === lz ? 1 : 2
  }
  let k = i
  while (k < la && a.charCodeAt(k) === z.charCodeAt(k + 1)) k++
  return k === la ? 1 : 2
}

let dBuf0 = new Int32Array(64), dBuf1 = new Int32Array(64), dBuf2 = new Int32Array(64)

/** Letters left out, too many, wrong or swapped, up to `most` (Damerau-Levenshtein with cutoff). */
export function far(a: string, z: string, most: number): number {
  const la = a.length, lz = z.length
  if (Math.abs(la - lz) > most) return most + 1
  if (most === 1) return far1Range(a, z, lz)
  if (lz + 1 > dBuf0.length) {
    const cap = Math.max(lz + 1, dBuf0.length * 2)
    dBuf0 = new Int32Array(cap); dBuf1 = new Int32Array(cap); dBuf2 = new Int32Array(cap)
  }
  let before = dBuf0, row = dBuf1, next = dBuf2
  for (let j = 0; j <= lz; j++) row[j] = j
  for (let i = 1; i <= la; i++) {
    next[0] = i
    let rowMin = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= lz; j++) {
      const cz = z.charCodeAt(j - 1)
      let v = row[j]! + 1
      const ins = next[j - 1]! + 1
      if (ins < v) v = ins
      const sub = row[j - 1]! + (ca === cz ? 0 : 1)
      if (sub < v) v = sub
      if (i > 1 && j > 1 && ca === z.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cz) {
        const tr = before[j - 2]! + 1
        if (tr < v) v = tr
      }
      next[j] = v
      if (v < rowMin) rowMin = v
    }
    if (rowMin > most) return most + 1
    const tmp = before; before = row; row = next; next = tmp
  }
  return row[lz]!
}

let strict = false
/** Only what holds the words as they were typed, no letter forgiven: what somebody means when it is there to be found. */
export function exactly<T>(run: () => T): T { const was = strict; strict = true; try { return run() } finally { strict = was } }

interface PrepWord { word: string; mask: number; maxEdit: number }
let lastWordsRef: readonly string[] | null = null
let lastWordsPrep: { items: PrepWord[]; phrase: string } = { items: [], phrase: '' }

function prepareWords(words: readonly string[]): { items: PrepWord[]; phrase: string } {
  if (words === lastWordsRef) return lastWordsPrep
  const items: PrepWord[] = []
  for (let i = 0; i < words.length; i++) {
    const word = fastFold(words[i]!).trim()
    if (word) items.push({ word, mask: maskOf(word), maxEdit: /^\d+$/.test(word) ? 0 : word.length >= 7 ? 2 : word.length >= 3 ? 1 : 0 }) // 1033 is not nearly 1034
  }
  const phrase = items.length > 1 ? items.map((w) => w.word).join(' ') : ''
  lastWordsRef = words
  lastWordsPrep = { items, phrase }
  return lastWordsPrep
}

/** How well one folded query word matches one folded token: exact > prefix > substring > 1-edit typo > 2-edit typo. */
function tokenScore(word: string, wMask: number, maxEdit: number, token: string, tMask: number): number {
  const miss = wMask & ~tMask
  const wl = word.length, tl = token.length
  if (miss === 0 && tl >= wl) {
    if (tl === wl && token === word) return 10
    if (token.startsWith(word)) return 7
    if (token.includes(word)) return 4
  }
  if (wl < 3) return 0
  const missing = miss ? pop32(miss) : 0
  if (missing > maxEdit) return 0
  // For 3-letter words require same first letter so noise stays out; 4+ letters forgive a typo anywhere including letter 1.
  if (wl === 3 && token.charCodeAt(0) !== word.charCodeAt(0)) return 0
  if (Math.abs(wl - tl) <= maxEdit) {
    const dFull = maxEdit === 1 ? far1Range(word, token, tl) : far(word, token, maxEdit)
    if (dFull <= maxEdit) return dFull === 1 ? 3 : 1.5
  }
  // Fuzzy prefix (e.g. "handbk" -> "handbook", "ngyue" -> "nguyen") for words of 4+ chars.
  if (maxEdit && wl >= 4 && tl > wl && missing <= 1) {
    if (far1Range(word, token, wl) <= 1) return 2.5
    if (far1Range(word, token, wl + 1) <= 1) return 2.5
  }
  return 0
}

/** Forgiving relevance score (> 0 on match, 0 on miss). Handles Vietnamese without accents, parts of words, and typos. */
export function forgive(text: string, words: readonly string[]): number {
  if (!words.length || !text) return 0
  const { items, phrase } = prepareWords(words)
  if (!items.length) return 0
  const { folded, tokens, masks, allMask } = prepare(text, words)
  const tn = tokens.length
  if (!tn) return 0
  let total = 0
  for (let wi = 0; wi < items.length; wi++) {
    const { word, mask } = items[wi]!, maxEdit = strict ? 0 : items[wi]!.maxEdit
    const allMiss = mask & ~allMask
    if (allMiss && (maxEdit === 0 || pop32(allMiss) > maxEdit)) return 0
    let best = 0
    for (let ti = 0; ti < tn; ti++) {
      const s = tokenScore(word, mask, maxEdit, tokens[ti]!, masks[ti]!)
      if (s > best) best = s
      if (best === 10) break
    }
    if (!best) return 0
    total += best
  }
  if (phrase && folded.includes(phrase)) total += 3
  return total
}

/** Are all of these (folded) words in there, give or take a letter or missing accents? */
export const alike = (text: string, words: readonly string[]): boolean => forgive(text, words) > 0

/** The line of a page that best holds the words, forgiving typos and missing accents. A long one begins shortly before them, so whoever shows only its start shows why. */
export function nearLine(text: string, words: readonly string[]): string {
  const lines = text.split('\n').filter((one) => one.trim())
  return fromWords(lines.find((line) => forgive(line, words) > 0) ?? lines.find((line) => words.some((word) => forgive(line, [word]) > 0)) ?? '', words)
}
const BEFORE = 24
function fromWords(line: string, words: readonly string[]): string {
  const plain = fold(line), at = plain.length === line.length ? Math.min(...words.map((word) => plain.indexOf(fold(word))).filter((one) => one >= 0)) : 0
  if (!Number.isFinite(at) || at <= BEFORE * 2) return line
  const from = line.indexOf(' ', at - BEFORE)
  return from >= 0 && from < at ? `… ${line.slice(from + 1)}` : line
}

export interface OpenedMark { count: number; at: number }
const opened = new Map<string, OpenedMark>()
const STORAGE_KEY = 'ws-find-opened'

function loadOpened(): void {
  if (opened.size || typeof localStorage === 'undefined') return
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const parsed = JSON.parse(raw) as Record<string, OpenedMark>
    for (const [href, mark] of Object.entries(parsed)) if (mark && typeof mark.count === 'number' && typeof mark.at === 'number') opened.set(href, mark)
  } catch { /* ignore storage errors */ }
}

/** Remembers that somebody opened this address from search, so often-opened items rise to the top. */
export function noteOpened(href: string, now = Date.now()): void {
  if (!href) return
  loadOpened()
  const prev = opened.get(href)
  opened.set(href, { count: (prev?.count ?? 0) + 1, at: now })
  if (opened.size > 200) {
    const oldest = [...opened.entries()].sort((a, z) => a[1].at - z[1].at).slice(0, opened.size - 200)
    for (const [key] of oldest) opened.delete(key)
  }
  if (typeof localStorage !== 'undefined') {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(opened))) } catch { /* ignore */ }
  }
}

export function forgetOpened(): void {
  opened.clear()
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
  }
}

export function openedBoost(href: string, now = Date.now(), marks: ReadonlyMap<string, OpenedMark> = opened): number {
  if (marks === opened) loadOpened()
  const mark = marks.get(href)
  if (!mark || mark.count <= 0) return 0
  return Math.min(8, Math.log2(1 + mark.count) * 2.5 + (now - mark.at < 7 * DAY ? 1.5 : 0))
}

export function freshBoost(at: number | undefined, now = Date.now()): number {
  if (!at || at <= 0) return 0
  const age = Math.max(0, now - at)
  return Math.max(0, 3 * (1 - age / (90 * DAY)))
}

/** Orders found items by match quality, newest, and often-opened first. */
export function rankFound<T extends { href: string; worth?: number; at?: number }>(items: readonly T[], now = Date.now(), marks?: ReadonlyMap<string, OpenedMark>): T[] {
  const scoreOf = (one: T) => (one.worth ?? 0) + freshBoost(one.at, now) + openedBoost(one.href, now, marks)
  return [...items].sort((a, z) => scoreOf(z) - scoreOf(a) || (z.at ?? 0) - (a.at ?? 0))
}
