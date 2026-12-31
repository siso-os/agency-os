// Regional adapters own their bank directory, layouts and whole-unit parsing. The workspace owns writes.
import type { Change, Entry, Statement } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { whole } from './sheet.ts'

export type RowIssue = 'file' | 'size' | 'rows' | 'header' | 'reference' | 'amount' | 'date' | 'duplicate'
export interface Preview {
  lines: { row: number; day: string; externalId: string; note: string; amount: bigint }[]
  errors: { row: number; reason: RowIssue }[]
}
export interface BankRegion {
  currency: string
  layouts: string[]
  maxBytes: number
  binOfGateway(name: unknown): string | null
  preview(layout: string, bytes: Uint8Array): Preview
}

export function regionalSheet(preview: Preview, currency: string, layout: string, existing: Entry[]) {
  const known = new Map(existing.flatMap(one => one.mark ? [[one.mark, one] as const] : []))
  const errors = preview.errors.slice()
  const lines = preview.lines.map(({ row, day: on, externalId: mark, note: words, amount }) => {
    const cents = Number(amount), had = known.get(mark)
    if (!Number.isSafeInteger(cents) || !cents) errors.push({ row, reason: 'amount' })
    if (had && (had.cents !== cents || had.on !== on || (!had.fed && had.words !== words))) errors.push({ row, reason: 'duplicate' })
    return { mark, words, cents, on }
  })
  const sheet = { ...whole({ format: 'csv', currency, lines, left: [] }), layout }
  return { sheet, errors }
}

type Edit = Pick<Change, 'of' | 'was' | 'now'>
// The account and statement header are metadata. They must travel in the same transaction as all their rows.
export function oneStatement(changes: Edit[], limit: number) {
  if (changes.length > limit + 2 || changes.some(one => one.was || !one.now)) return false
  const headers = changes.filter(one => one.of === 'statement'), accounts = changes.filter(one => one.of === 'account')
  const header = headers[0]?.now as Statement | undefined
  return !!header?.layout && headers.length === 1 && accounts.length <= 1 && (!accounts.length || accounts[0]!.now?.id === header.account)
    && header.many <= limit && changes.length === header.many + 1 + accounts.length
    && changes.every(one => one.of === 'account' || one.of === 'statement' || (one.of === 'entry' && (one.now as Entry).statement === header.id && (one.now as Entry).account === header.account))
}

export function wrongStatement(held: World, changes: Edit[]) {
  const imported = changes.find(one => one.of === 'statement' && !one.was && (one.now as Statement | null)?.layout)
  if (!imported) return false
  if (!oneStatement(changes, 2000)) return true
  const statement = imported.now as Statement
  const used = new Set(held.all('entry').filter(one => one.account === statement.account).map(one => one.mark))
  for (const change of changes) if (change.of === 'entry') {
    const row = change.now as Entry
    if (typeof row.mark !== 'string' || !row.mark.trim() || row.mark.length > 120 || used.has(row.mark) || !Number.isSafeInteger(row.cents) || !row.cents || row.did) return true
    used.add(row.mark)
  }
  return false
}
