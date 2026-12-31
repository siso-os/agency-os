// Deletion groups point at the existing history. A private field never needs another copy.
import type { Kind, Kinds } from '../base/model.ts'

export const DAY = 86_400_000
export interface BinPolicy { days: number; team: boolean; automatic: boolean }
export interface BinRow {
  id: string; of: Kind; item: string; title: string; at: number; by: string; owner?: string
  state: 'waiting' | 'asked' | 'restored' | 'purged'; asked?: string; left: number; count: number; direct: boolean
}
export interface BinView { rows: BinRow[]; policy?: BinPolicy }
export type BinCommand = { action: 'restore' | 'approve' | 'reject' | 'ask'; id: string } | { action: 'purge' } | { action: 'settings'; policy: BinPolicy }
export const defaults: BinPolicy = { days: 30, team: false, automatic: true }
export const daysLeft = (at: number, days: number, now: number) => Math.max(0, Math.ceil((at + days * DAY - now) / DAY))

// Positive list only. In particular invoices, journals, payroll, approvals and delivery queues never enter here.
export const recoverable = new Set<Kind>(['board','doc','list','round','day','table','row','file','folder','screen','part','panel','card','flow','case','post','clip','offer'])
export type Item = Kinds[Kind]
export const mark = (one?: Item | null) => one && 'bin' in one ? one.bin : undefined
export function financial(of: Kind, one: Item) {
  if (!recoverable.has(of)) return true
  if (of === 'row') { const row = one as Kinds['row']; return !!(row.joined || row.slips?.length || row.lots || row.coming) }
  if (of === 'table') { const table = one as Kinds['table']; return !!(table.stock || table.sell) }
  return false
}
export const titleOf = (one: Item) => String(('title' in one && one.title) || ('name' in one && one.name) || one.id).slice(0, 300)
export function parent(of: Kind, one: Item): [Kind, string] | undefined {
  switch (of) {
    case 'doc': { const id = (one as Kinds['doc']).parent; if (id) return ['doc', id]; break }
    case 'day': { const id = (one as Kinds['day']).of?.day; if (id) return ['day', id]; break }
    case 'row': return ['table', (one as Kinds['row']).table]
    case 'round': return ['list', (one as Kinds['round']).list]
    case 'case': return ['flow', (one as Kinds['case']).flow]
    case 'part': return ['screen', (one as Kinds['part']).screen]
    case 'card': return ['panel', (one as Kinds['card']).panel]
    case 'file': { const id = (one as Kinds['file']).folder; if (id) return ['folder', id] }
  }
}
