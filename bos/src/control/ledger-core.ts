// origin: siso build (kit2-running); hash chain shape from packages/ui/ours/audit-chain
// Append-only double-entry ledger + tamper-evident SHA-256 hash chain. All amounts are whole minor units (integers).

export interface AuditRecord {
  index: number
  at: string
  actor: string
  action: string
  entity: string
  entityId: string
  summary?: string
  prevHash: string
  hash: string
}

export interface AuditEventInput {
  at: string
  actor: string
  action: string
  entity: string
  entityId: string
  summary?: string
}

export const GENESIS_HASH = '0'.repeat(64)

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function canonicalAuditPayload(record: Omit<AuditRecord, 'hash'>): string {
  return JSON.stringify([
    record.index,
    record.at,
    record.actor,
    record.action,
    record.entity,
    record.entityId,
    record.summary ?? '',
    record.prevHash,
  ])
}

/** Append a tamper-evident record chained to the previous record's SHA-256 hash. */
export async function appendAudit(log: readonly AuditRecord[], event: AuditEventInput): Promise<AuditRecord[]> {
  const prevHash = log.length ? log[log.length - 1]!.hash : GENESIS_HASH
  const body: Omit<AuditRecord, 'hash'> = {
    index: log.length,
    at: event.at,
    actor: event.actor,
    action: event.action,
    entity: event.entity,
    entityId: event.entityId,
    ...(event.summary ? { summary: event.summary } : {}),
    prevHash,
  }
  const hash = await sha256Hex(canonicalAuditPayload(body))
  return [...log, Object.freeze({ ...body, hash })]
}

export type AuditVerification =
  | { ok: true; count: number; headHash: string }
  | { ok: false; brokenAt: number; reason: 'index_mismatch' | 'prev_hash_mismatch' | 'hash_mismatch' }

/** Verify every link and hash in the chain; returns the exact index where tampering occurred. */
export async function verifyAudit(log: readonly AuditRecord[]): Promise<AuditVerification> {
  let expectedPrev = GENESIS_HASH
  for (let i = 0; i < log.length; i += 1) {
    const rec = log[i]!
    if (rec.index !== i) return { ok: false, brokenAt: i, reason: 'index_mismatch' }
    if (rec.prevHash !== expectedPrev) return { ok: false, brokenAt: i, reason: 'prev_hash_mismatch' }
    const expectedHash = await sha256Hex(canonicalAuditPayload(rec))
    if (rec.hash !== expectedHash) return { ok: false, brokenAt: i, reason: 'hash_mismatch' }
    expectedPrev = rec.hash
  }
  return { ok: true, count: log.length, headHash: expectedPrev }
}

export type LedgerSide = 'debit' | 'credit'

export interface LedgerLine {
  account: string
  side: LedgerSide
  /** Whole minor units (integer, strictly > 0). */
  amount: number
  note?: string
}

export interface LedgerEntry {
  id: string
  at: string
  actor: string
  description: string
  lines: readonly LedgerLine[]
  /** Set when this entry reverses an earlier entry. */
  reversesId?: string
  /** Set when a later entry reversed this one (derived view helper). */
  prevHash?: string
  hash?: string
}

export interface LedgerDraft {
  id: string
  at: string
  actor: string
  description: string
  lines: readonly LedgerLine[]
  reversesId?: string
}

export type LedgerWriteResult =
  | { ok: true; entries: readonly LedgerEntry[]; entry: LedgerEntry }
  | { ok: false; code: 400 | 409; reason: string }

/** Check whether a set of lines balances: sum(debit) === sum(credit) and every amount is a positive safe integer. */
export function checkEntryBalance(lines: readonly LedgerLine[]): { balanced: boolean; debit: number; credit: number; diff: number; reason?: string } {
  if (lines.length < 2) return { balanced: false, debit: 0, credit: 0, diff: 0, reason: 'Need at least two lines (debit and credit).' }
  let debit = 0
  let credit = 0
  for (const line of lines) {
    if (!Number.isSafeInteger(line.amount) || line.amount <= 0) {
      return { balanced: false, debit, credit, diff: debit - credit, reason: `Amount for "${line.account}" must be a positive integer.` }
    }
    if (line.side === 'debit') debit += line.amount
    else credit += line.amount
  }
  const diff = debit - credit
  return diff === 0
    ? { balanced: true, debit, credit, diff: 0 }
    : { balanced: false, debit, credit, diff, reason: `Unbalanced entry: debits (${debit}) != credits (${credit}).` }
}

/** Post a balanced entry to an append-only ledger. Rejects duplicate IDs, non-integer amounts, and unbalanced lines. */
export function postLedgerEntry(entries: readonly LedgerEntry[], draft: LedgerDraft): LedgerWriteResult {
  if (entries.some((e) => e.id === draft.id)) {
    return { ok: false, code: 409, reason: `Entry "${draft.id}" already exists.` }
  }
  const check = checkEntryBalance(draft.lines)
  if (!check.balanced) {
    return { ok: false, code: 400, reason: check.reason ?? 'Entry is not balanced.' }
  }
  const frozenLines = Object.freeze(draft.lines.map((l) => Object.freeze({ ...l })))
  const entry: LedgerEntry = Object.freeze({ ...draft, lines: frozenLines })
  return { ok: true, entries: Object.freeze([...entries, entry]), entry }
}

/** Append-only law: posted ledger rows can never be updated in place. */
export function refuseLedgerMutation(op: 'update' | 'delete' | 'truncate'): { ok: false; code: 409; reason: string } {
  return { ok: false, code: 409, reason: `Ledger refused ${op}: posted entries are append-only; post a reversal entry instead.` }
}

/** Reverse a posted entry by appending an offsetting entry swapping every debit and credit. */
export function reverseLedgerEntry(
  entries: readonly LedgerEntry[],
  targetId: string,
  meta: { id: string; at: string; actor: string; reason?: string },
): LedgerWriteResult {
  const target = entries.find((e) => e.id === targetId)
  if (!target) return { ok: false, code: 400, reason: `Entry "${targetId}" not found.` }
  if (entries.some((e) => e.reversesId === targetId)) {
    return { ok: false, code: 409, reason: `Entry "${targetId}" was already reversed.` }
  }
  const reversedLines: LedgerLine[] = target.lines.map((l) => ({
    account: l.account,
    side: l.side === 'debit' ? 'credit' : 'debit',
    amount: l.amount,
    note: l.note,
  }))
  return postLedgerEntry(entries, {
    id: meta.id,
    at: meta.at,
    actor: meta.actor,
    description: meta.reason ? `Reversal of ${target.id}: ${meta.reason}` : `Reversal of ${target.id}`,
    lines: reversedLines,
    reversesId: target.id,
  })
}

export function ledgerTotals(entries: readonly LedgerEntry[]): { debit: number; credit: number; diff: number; balanced: boolean } {
  let debit = 0
  let credit = 0
  for (const entry of entries) {
    for (const line of entry.lines) {
      if (line.side === 'debit') debit += line.amount
      else credit += line.amount
    }
  }
  return { debit, credit, diff: debit - credit, balanced: debit === credit }
}

export function reversedIdsOf(entries: readonly LedgerEntry[]): Set<string> {
  const out = new Set<string>()
  for (const entry of entries) {
    if (entry.reversesId) out.add(entry.reversesId)
  }
  return out
}
