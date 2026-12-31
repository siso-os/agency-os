// Shared leak guards for giving changes back to the kit: keys, tenant names, emails, phones, IBANs, websites, private addresses and inline images.
import { posix } from 'node:path'
import { tenantWord } from './tenant-words.mjs'

export const KEYS = /\b(?:sk|pk|rk)[-_](?:live_|test_|proj-|ant-)?[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abpr]-[\w-]{20,}|\bAIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|\bBearer [\w.-]{20,}|\beyJ[\w-]{15,}\.[\w-]{15,}|\b(?:password|passwd|secret|token|api_?key)["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i
export const MADE_UP = /(?:^|[.@])(?:example(?:\.\w+)*|localhost|test|invalid)$/i

const OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)'
const PRIVATE_IPV4 = new RegExp(`(?<![\\d.])(?:10\\.${OCTET}|192\\.168|172\\.(?:1[6-9]|2\\d|3[01])|100\\.(?:6[4-9]|[7-9]\\d|1[01]\\d|12[0-7]))\\.${OCTET}\\.${OCTET}(?![\\d.])`)
const PRIVATE_HOST = /\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:internal|local|lan|corp|home\.arpa)\b/i

export const DATA = [
  ['somebody\'s email address', (line) => [...line.matchAll(/[\w.+-]+@([\w-]+(?:\.[\w-]+)*\.[a-z]{2,})\b/gi)].find(([, host]) => !MADE_UP.test(host))?.[0]],
  ['the address of a website', (line) => [...line.matchAll(/\b(?:https?|wss?|postgres(?:ql)?|mysql):\/\/(?:[^\s/@"'`]*@)?([\w.-]+)/gi)].find(([, host]) => !MADE_UP.test(host) && !/^(?:127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org)$/.test(host))?.[0]],
  ['a private address', (line) => PRIVATE_IPV4.exec(line)?.[0] ?? PRIVATE_HOST.exec(line)?.[0]],
  ['a phone number', (line) => /(?<![\w.#-])(?:\+\d{1,3}|0)[ .-]?\d(?:[ .()-]{0,2}\d){7,10}(?![\w.])/.exec(line)?.[0]],
  ['a bank account', (line) => /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}\b/.exec(line)?.[0]],
  ['a picture', (line) => /data:image\/[^"'`\s]{300,}/.exec(line)?.[0].slice(0, 20)],
]

/** A picture, a font, a packed file: nothing a line can be compared in. */
export const isBinary = (bytes) => bytes.subarray(0, 8000).includes(0)

/** The lines of `mine` that `was` does not hold: what this copy wrote itself. */
export const writtenLines = (mine, was) => {
  const had = new Set(was?.toString().split('\n'))
  return mine.toString().split('\n').map((line, n) => [n + 1, line]).filter(([, line]) => !had.has(line))
}

/** Extra words derived from a client or app name (accent-folded too). */
export const namesOf = (name) => {
  if (!name || typeof name !== 'string') return []
  const bare = name.replace(/^@[^/]+\//, '').trim()
  return [...new Set([bare, bare.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd')])].filter((one) => one.length > 2)
}

/** Check one added line against keys, tenant words and personal/private data. Never returns the key itself. */
export function lineLeak(line, words) {
  if (KEYS.test(line)) return { why: 'holds a key', tenant: false }
  if (words) {
    const word = tenantWord(line, words)
    if (word) return { why: `says "${word}"`, tenant: true }
  }
  for (const [what, find] of DATA) {
    const found = find(line)
    if (found) return { why: `holds ${what}: ${found}`, tenant: false }
  }
  return null
}

/** Why a file stays where it is, or undefined. The word itself is told, a key never is. */
export function staysFor(path, mine, was, words) {
  const named = words && tenantWord(path, words)
  if (named) return `its name says "${named}"`
  if (isBinary(mine)) return 'a picture or a packed file: nobody can read whose it is'
  for (const [n, line] of writtenLines(mine, was)) {
    const hit = lineLeak(line, words)
    if (hit) return `line ${n} ${hit.why}`
  }
}

/** The relative files that a file asks for, normalized from its place in the folder. */
export const asksFor = (path, bytes) => [...bytes.toString().matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|@import\s+)["'](\.{1,2}\/[^"'?]+)/g)].map(([, at]) => posix.normalize(posix.join(posix.dirname(path), at)))

/** Scan a unified git diff patch for tenant words, keys, emails, phones, IBANs and private addresses, reporting file and line. */
export function scanPatch(patch, words) {
  const hits = []
  let file = ''
  let lineNo = 0
  for (const raw of patch.split('\n')) {
    if (raw.startsWith('diff --git ')) {
      const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(raw)
      file = m ? m[2] : ''
      lineNo = 0
      const named = file && words && tenantWord(file, words)
      if (named) hits.push({ file, line: 0, why: `its name says "${named}"`, tenant: true })
      continue
    }
    if (raw.startsWith('+++ ')) {
      if (raw.startsWith('+++ b/')) file = raw.slice(6)
      continue
    }
    if (raw.startsWith('--- ')) continue
    if (raw.startsWith('@@ ')) {
      const m = /\+(\d+)/.exec(raw)
      lineNo = m ? Number(m[1]) : 0
      continue
    }
    if (raw.startsWith('+')) {
      const hit = lineLeak(raw.slice(1), words)
      if (hit) hits.push({ file: file || '(patch)', line: lineNo, why: hit.why, tenant: hit.tenant })
      lineNo += 1
    } else if (raw.startsWith(' ')) {
      lineNo += 1
    }
  }
  return hits
}
