// origin: siso build. Bring a list in from paste, CSV file, or photo-of-card text, with fuzzy duplicate and opt-out detection.
import type { Box } from '../base/box.ts'
import { newId, type ReachLead, type Row } from '../base/model.ts'
import { digits } from '../base/phones.ts'
import { buyersOf, peopleTables } from '../customers/who.ts'
import { findOptout } from './check.ts'
import { guessZone } from './clock.ts'

export interface ImportRow {
  tempId: string
  name: string
  phone?: string
  email?: string
  handle?: string
  source?: string
  zone?: string
  note?: string
  photoId?: string
}

export type DupStatus = 'new' | 'dup_batch' | 'dup_known' | 'stopped'

export interface CheckedImportRow extends ImportRow {
  status: DupStatus
  matchName?: string
  matchId?: string
}

/** Fold accents, case, punctuation, and "Last, First" swaps so duplicates written differently still match. */
export function normalizeName(raw: string): string {
  const clean = raw
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|dr|prof)\.?\s+/g, '')
    .trim()
  // "Doe, Jon" -> "doe jon" -> sorted tokens "doe jon" so "Jon Doe" matches too.
  const tokens = clean
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
  return tokens.join(' ')
}

/** Simple CSV/TSV line splitter handling quoted commas. */
function splitLine(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i += 1 }
      else q = !q
    } else if (ch === sep && !q) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  out.push(cur.trim())
  return out
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
const PHONE_RE = /(?:\+|00)?[\d][\d\s().-]{6,}\d/
const HANDLE_RE = /(?:^|\s)@([a-zA-Z0-9._]{2,})/

/** Parse pasted text, CSV/TSV, or freeform lines into candidate import rows. */
export function parseList(text: string, defaultSource = ''): ImportRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (!lines.length) return []
  const first = lines[0]!
  const sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ','
  const cols = splitLine(first, sep).map((c) => c.toLowerCase())
  const hasHeader = cols.some((c) => /^(name|full name|person|tên|email|e-mail|phone|tel|số điện thoại|source|nguồn|handle|ig|note|ghi chú)$/.test(c))
  if (hasHeader) {
    const idx = (re: RegExp) => cols.findIndex((c) => re.test(c))
    const iName = idx(/^(name|full name|person|tên)$/)
    const iEmail = idx(/email|e-mail|thư/)
    const iPhone = idx(/phone|tel|mobile|điện thoại|số/)
    const iHandle = idx(/handle|ig|social|user|tài khoản/)
    const iSource = idx(/source|from|nguồn/)
    const iNote = idx(/note|ghi chú|about|role/)
    const iZone = idx(/zone|tz|city|timezone|múi giờ/)
    return lines.slice(1).flatMap((line) => {
      const cells = splitLine(line, sep)
      const name = (iName >= 0 ? cells[iName] : cells[0])?.trim() ?? ''
      if (!name) return []
      return [{
        tempId: newId(),
        name,
        ...(iPhone >= 0 && cells[iPhone] ? { phone: cells[iPhone] } : {}),
        ...(iEmail >= 0 && cells[iEmail] ? { email: cells[iEmail] } : {}),
        ...(iHandle >= 0 && cells[iHandle] ? { handle: cells[iHandle] } : {}),
        source: (iSource >= 0 && cells[iSource]) || defaultSource || undefined,
        ...(iZone >= 0 && cells[iZone] ? { zone: cells[iZone] } : {}),
        ...(iNote >= 0 && cells[iNote] ? { note: cells[iNote] } : {}),
      }]
    })
  }
  // Freeform lines: "Jane Smith, jane@example.com, +1-555-0123" or "Jane Smith <jane@example.com>"
  return lines.flatMap((line) => {
    const email = EMAIL_RE.exec(line)?.[0]
    const phone = PHONE_RE.exec(line)?.[0]?.trim()
    const handle = HANDLE_RE.exec(line)?.[1]
    let name = line
    if (email) name = name.replace(email, ' ')
    if (phone) name = name.replace(phone, ' ')
    if (handle) name = name.replace(`@${handle}`, ' ')
    name = name.replace(/[<>(),;|\t]+/g, ' ').replace(/\s+/g, ' ').trim()
    if (!name && (email || handle)) name = email?.split('@')[0] ?? handle!
    if (!name) return []
    return [{
      tempId: newId(),
      name,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
      ...(handle ? { handle } : {}),
      ...(defaultSource ? { source: defaultSource } : {}),
    }]
  })
}

/** Extract one person from business card text. */
export function parseCardText(text: string, defaultSource = 'Business card', photoId?: string): ImportRow | undefined {
  const email = EMAIL_RE.exec(text)?.[0]
  const phone = PHONE_RE.exec(text)?.[0]?.trim()
  const handle = HANDLE_RE.exec(text)?.[1]
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const nameLine = lines.find((l) => !EMAIL_RE.test(l) && !PHONE_RE.test(l) && !l.startsWith('@') && !/^https?:\/\//i.test(l))
  const noteLines = lines.filter((l) => l !== nameLine && !EMAIL_RE.test(l) && !PHONE_RE.test(l))
  const name = nameLine || email?.split('@')[0] || handle || ''
  if (!name) return undefined
  return {
    tempId: newId(),
    name,
    ...(email ? { email } : {}),
    ...(phone ? { phone } : {}),
    ...(handle ? { handle } : {}),
    source: defaultSource,
    ...(noteLines.length ? { note: noteLines.join(' · ').slice(0, 120) } : {}),
    ...(photoId ? { photoId } : {}),
  }
}

const phoneTail = (p?: string): string => {
  const d = p ? digits(p).replace(/^00/, '') : ''
  return d.length >= 7 ? d.slice(-9) : ''
}

/** Flag duplicates within the batch, people already in the customers/leads table, and opted-out people. */
export function dedupeImport(box: Box, candidates: ImportRow[]): CheckedImportRow[] {
  const known = buyersOf(box)
  const knownByEmail = new Map(known.filter((b) => b.email).map((b) => [b.email.toLowerCase(), b]))
  const knownByPhone = new Map(known.filter((b) => phoneTail(b.phone)).map((b) => [phoneTail(b.phone), b]))
  const knownByName = new Map(known.map((b) => [normalizeName(b.name), b]))
  const seenEmail = new Map<string, string>()
  const seenPhone = new Map<string, string>()
  const seenName = new Map<string, string>()
  return candidates.map((row): CheckedImportRow => {
    const email = row.email?.toLowerCase()
    const tail = phoneTail(row.phone)
    const norm = normalizeName(row.name)
    const stop = findOptout(box, { phone: row.phone, email: row.email, handle: row.handle })
    if (stop) return { ...row, status: 'stopped', matchName: stop.name, matchId: stop.id }
    const hit = (email && knownByEmail.get(email)) || (tail && knownByPhone.get(tail)) || (norm && knownByName.get(norm))
    if (hit) return { ...row, status: 'dup_known', matchName: hit.name, matchId: hit.id }
    const batchHit = (email && seenEmail.get(email)) || (tail && seenPhone.get(tail)) || (norm && seenName.get(norm))
    if (batchHit) return { ...row, status: 'dup_batch', matchName: batchHit }
    if (email) seenEmail.set(email, row.name)
    if (tail) seenPhone.set(tail, row.name)
    if (norm) seenName.set(norm, row.name)
    return { ...row, status: 'new' }
  })
}

/** Commit new rows into the existing customers/leads table + attach `reach` records. Zero second lead list. */
export function commitImport(
  box: Box,
  rows: CheckedImportRow[],
  options: { source: string; chaseId?: string; finder?: string },
): Row[] {
  const table = peopleTables(box)[0]
  if (!table) return []
  const head = table.fields.find((f) => f.type === 'text')
  if (!head) return []
  const phoneField = table.fields.find((f) => f.type === 'phone')
  const emailField = table.fields.find((f) => f.type === 'email')
  const noteField = table.fields.find((f) => f.type === 'long' || (f.type === 'text' && /note|ghi chú|about|role/i.test(f.name)))
  const baseOrder = Math.max(0, ...box.all('row').filter((r) => r.table === table.id).map((r) => r.order))
  const now = Date.now()
  const toAdd = rows.filter((r) => r.status === 'new')
  if (!toAdd.length) return []
  return box.together(() =>
    toAdd.map((item, i) => {
      const id = newId()
      const values: Record<string, unknown> = { [head.id]: item.name.trim() }
      if (phoneField && item.phone) values[phoneField.id] = item.phone.trim()
      if (emailField && item.email) values[emailField.id] = item.email.trim()
      if (noteField && item.note) values[noteField.id] = item.note.trim()
      const row = box.put('row', { id, table: table.id, order: baseOrder + i + 1, by: box.me, at: now, made: now, values } as Row)
      const guessed = guessZone(item.phone, item.zone)
      const src = item.source?.trim() || options.source.trim()
      box.put('reach', {
        id,
        state: 'open',
        whose: options.finder ?? box.me,
        finder: options.finder ?? box.me,
        ...(src ? { source: src } : {}),
        ...(guessed.zone ? { zone: guessed.zone, zoneConfirmed: !!item.zone } : {}),
        ...(options.chaseId ? { chase: options.chaseId, stepAt: 0 } : {}),
        log: item.photoId ? [{ id: newId(), at: now, by: box.me, channel: 'dm', opener: '', words: `Card photo attached (${item.photoId})`, status: 'note' }] : [],
        ver: 1,
        by: box.me,
        at: now,
      } as ReachLead)
      return row
    }),
  )
}
