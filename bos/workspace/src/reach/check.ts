// origin: siso build. Pure opt-out, lint, and server-side write validation for Outreach (`reach/`).
// Who said no is never written to again, by anybody, on any channel, and the server refuses it.
import type { Box } from '../base/box.ts'
import type { Chase, Optout, Person, ReachLead, ReachChannel, Turn } from '../base/model.ts'
import { digits } from '../base/phones.ts'

type Here = Pick<Box, 'one' | 'all'>

/** Normalize email/handle/phone into comparable opt-out keys. */
export function optoutKeys(input: { row?: string; phone?: string; email?: string; handle?: string }): string[] {
  const keys = new Set<string>()
  if (input.row?.trim()) keys.add(`row:${input.row.trim()}`)
  if (input.email?.trim()) keys.add(`email:${input.email.trim().toLowerCase()}`)
  if (input.handle?.trim()) keys.add(`handle:${input.handle.trim().toLowerCase().replace(/^@/, '')}`)
  if (input.phone?.trim()) {
    const d = digits(input.phone).replace(/^00/, '')
    if (d.length >= 7) {
      keys.add(`phone:${d}`)
      // Also match last 9 digits so local vs country-code formats cannot bypass a stop.
      if (d.length > 9) keys.add(`tail:${d.slice(-9)}`)
    }
  }
  return [...keys]
}

/** Pulls phone, email, and handle from a row in any table without duplicating fields. */
export function rowContact(here: Here, rowId: string): { name: string; phone?: string; email?: string; handle?: string; source?: string } {
  const row = here.one('row', rowId)
  if (!row) return { name: '' }
  const table = here.one('table', row.table)
  const fields = table?.fields ?? []
  const first = fields[0]
  const name = first ? String(row.values[first.id] ?? '').trim() : ''
  const phoneField = fields.find((f) => f.type === 'phone')
  const emailField = fields.find((f) => f.type === 'email')
  const handleField = fields.find((f) => f.type === 'text' && /handle|user|ig|social|tài khoản/i.test(f.name))
  const sourceField = fields.find((f) => f.type === 'text' && /source|from|nguồn/i.test(f.name))
  return {
    name,
    phone: phoneField && row.values[phoneField.id] ? String(row.values[phoneField.id]) : undefined,
    email: emailField && row.values[emailField.id] ? String(row.values[emailField.id]) : undefined,
    handle: handleField && row.values[handleField.id] ? String(row.values[handleField.id]) : undefined,
    source: sourceField && row.values[sourceField.id] ? String(row.values[sourceField.id]) : undefined,
  }
}

/** Returns the matching opt-out record (or synthetic thread-stop record) if writing to this person is refused. */
export function findOptout(
  here: Here,
  who: { row?: string; phone?: string; email?: string; handle?: string },
): Optout | undefined {
  const wanted = new Set(optoutKeys(who))
  if (!wanted.size) return undefined
  for (const one of here.all('optout')) {
    if (one.row && who.row && one.row === who.row) return one
    if (one.keys.some((k) => wanted.has(k))) return one
  }
  // Respect inbox thread.stop across all channels too.
  for (const thread of here.all('thread')) {
    if (!thread.stop) continue
    if (who.row && thread.row === who.row) {
      return { id: `thread:${thread.id}`, keys: [...wanted], row: who.row, name: thread.who.name, channel: 'any', reason: 'Stopped in Inbox', by: '', at: thread.stop }
    }
    const tk = optoutKeys({ phone: thread.who.phone, handle: thread.who.handle })
    if (tk.some((k) => wanted.has(k))) {
      return { id: `thread:${thread.id}`, keys: tk, row: thread.row, name: thread.who.name, channel: 'any', reason: 'Stopped in Inbox', by: '', at: thread.stop }
    }
  }
  return undefined
}

export const isOptedOut = (here: Here, who: { row?: string; phone?: string; email?: string; handle?: string }): boolean =>
  !!findOptout(here, who)

/** NFKD + basic confusable flattening so obfuscated promises cannot sneak past the lint. */
const flatten = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[0]/g, 'o')
    .replace(/[1|!]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[4@]/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/\s+/g, ' ')

const BLANK_RE = /\{\{[^}]*\}\}|\[[A-Z][A-Z0-9_\s]{1,24}\]|\{[a-z_][a-z0-9_]*\}/g
const BANNED_PROMISES: { term: string; test: RegExp }[] = [
  { term: 'guaranteed income', test: /\bguarante\w*\s+(income|money|profit|return|earning|pay|client|sale)/ },
  { term: 'risk-free', test: /\brisk[\s-]*free\b|\bno[\s-]*risk\b/ },
  { term: 'easy money', test: /\beasy\s+money\b|\bget\s+rich\b|\bno\s+work\b/ },
  { term: '100% promise', test: /\b100%\s+(guarantee|sure|profit|return|success)/ },
  { term: 'cam kết thu nhập', test: /\bcam\s+ket\s+(thu\s+nhap|loi\s+nhuan|kiem\s+tien|chac\s+chan)/ },
  { term: 'không rủi ro', test: /\bkhong\s+rui\s+ro\b|\bchac\s+chan\s+thang\b/ },
]

export interface LintIssue {
  kind: 'empty' | 'blank' | 'promise'
  match: string
}

/** Check outgoing message text for empty body, unfilled template blanks, and banned promises. */
export function lintMessage(text: string): LintIssue[] {
  const trimmed = text.trim()
  if (!trimmed) return [{ kind: 'empty', match: '' }]
  const issues: LintIssue[] = []
  for (const m of trimmed.matchAll(BLANK_RE)) issues.push({ kind: 'blank', match: m[0] })
  const flat = flatten(trimmed)
  for (const rule of BANNED_PROMISES) {
    if (rule.test.test(flat)) issues.push({ kind: 'promise', match: rule.term })
  }
  return issues
}

export const isBlockedText = (text: string): boolean => lintMessage(text).length > 0

const CHANNELS: readonly ReachChannel[] = ['email', 'whatsapp', 'dm', 'call']

/** Server validator for `chase` (sequence templates). */
export function wrongChase(me: Person, was: Chase | null, now: Chase | null): 'name' | 'fixed' | null {
  if (!now) return was && (was.by === me.id || me.access === 'owner') ? null : 'name'
  if (!was && now.by !== me.id) return 'name'
  if (now.dailyCap < 0 || now.dailyCap > 500 || !Number.isInteger(now.dailyCap)) return 'fixed'
  if (!now.name.trim() || !CHANNELS.includes(now.channel)) return 'fixed'
  for (const step of now.steps) {
    if (!CHANNELS.includes(step.channel) || step.waitDays < 0 || step.waitDays > 365 || !Number.isInteger(step.waitDays)) return 'fixed'
  }
  return null
}

/** Server validator for `optout`. Nobody can silently delete an opt-out (only an owner, never an agent). */
export function wrongOptout(me: Person, was: Optout | null, now: Optout | null): 'name' | 'agent' | 'owner' | 'fixed' | null {
  if (!now) {
    if (me.agent) return 'agent'
    return me.access === 'owner' ? null : 'owner'
  }
  if (!was) {
    if (now.by !== me.id) return 'name'
    return now.keys.length > 0 || !!now.row ? null : 'fixed'
  }
  if (me.agent) return 'agent'
  return me.access === 'owner' ? null : 'owner'
}

/** Server validator for `reach`. Enforces opt-out refusal, pitch watched->sent rule, and append-only sent history. */
export function wrongReach(
  here: Here,
  me: Person,
  was: ReachLead | null,
  now: ReachLead | null,
): 'name' | 'fixed' | 'stopped' | 'agent' | 'stepped' | null {
  if (!now) return me.access === 'owner' ? null : 'fixed'
  if (!was && now.by !== me.id) return 'name'
  // Optimistic version check: a stale write cannot clobber a newer version.
  if (was && now.ver !== undefined && was.ver !== undefined && now.ver < was.ver) return 'stepped'
  // Watched requires sent; clearing sent clears watched.
  if (now.pitchWatched && !now.pitchSent) return 'fixed'
  for (const entry of now.log) {
    if (entry.watched && entry.status !== 'sent') return 'fixed'
  }
  // Sent and reply history is append-only (cannot be silently deleted or edited out).
  if (was) {
    for (const prev of was.log) {
      if (prev.status === 'sent' || prev.status === 'reply') {
        const match = now.log.find((e) => e.id === prev.id)
        if (!match || match.words !== prev.words || match.by !== prev.by || match.at !== prev.at) return 'fixed'
      }
    }
  }
  // Check any newly sent outreach message.
  const prevSent = new Set((was?.log ?? []).filter((e) => e.status === 'sent').map((e) => e.id))
  const newSends = now.log.filter((e) => e.status === 'sent' && !prevSent.has(e.id))
  if (newSends.length > 0) {
    // Agents draft; a person sends or lets it send.
    if (me.agent) return 'agent'
    // Hard server wall: opted-out person can NEVER be written to on any channel by anybody.
    const contact = rowContact(here, now.id)
    if (isOptedOut(here, { row: now.id, phone: contact.phone, email: contact.email, handle: contact.handle })) {
      return 'stopped'
    }
    if (now.state === 'stopped' || was?.state === 'stopped') return 'stopped'
  }
  return null
}

/** Also wired into WRITES.turn in server/sight.ts so Inbox cannot message an opted-out person either. */
export function isStoppedTurn(here: Here, now: Turn): boolean {
  if (now.way !== 'out') return false
  const thread = here.one('thread', now.thread)
  if (!thread) return false
  const contact = thread.row ? rowContact(here, thread.row) : undefined
  return isOptedOut(here, {
    row: thread.row,
    phone: thread.who.phone ?? contact?.phone,
    email: contact?.email,
    handle: thread.who.handle ?? contact?.handle,
  })
}
