// The workspace stores only a masked summary. Full details are read separately by finance.
import { isOwner, standsFor, works, type World } from '../base/line.ts'
import { newId, type Person } from '../base/model.ts'
import { limitsOf } from '../roles/api.ts'
import type { SupplierBank } from './kinds.ts'

export interface Details { bank: string; number: string; holder: string; branch: string }
export type Action = { action: 'save'; id?: string; details: Details } | { action: 'default' | 'toggle'; id: string } | { action: 'days'; days: number }
export type Accounts = Record<string, Details>
export const finance = (world: World, me?: Person) => !!me && works(me) && (isOwner(me) ||
  world.all('person').some(p => isOwner(p) && standsFor(world, p) === me.id) ||
  limitsOf(world, me).some(({ roles }) => roles.some(r => r.opens.includes('cash') && r.parts.bills?.change && r.parts.bills.sees === 'all')))

export function recent(bank?: SupplierBank, now = Date.now()) {
  if (!bank?.changedAt || now < bank.changedAt) return
  const days = Math.floor((now - bank.changedAt) / 86400000)
  return days < bank.days ? days : undefined
}
export const emptyBank = (id: string): SupplierBank => ({ id, revision: '', days: 30, accounts: [], by: '', at: 0 })
const clean = (s: unknown) => typeof s === 'string' ? s.trim().replace(/\s+/g,' ') : ''
export function changeBank(before: SupplierBank, values: Accounts, edit: Action, by: string, at: number) {
  const bank = { ...before, by, at, revision: newId(), accounts: before.accounts.map(a => ({...a})) }
  const details = { ...values }
  if (edit.action === 'days') {
    if (!Number.isInteger(edit.days) || edit.days < 1 || edit.days > 365) return 'invalid'
    if (bank.days === edit.days) return 'same'
    bank.days = edit.days
    return { bank, details }
  }
  const account = bank.accounts.find(a => a.id === edit.id)
  if (edit.id && !account) return 'invalid'
  if (edit.action === 'save') {
    const next = { bank: clean(edit.details?.bank), number: clean(edit.details?.number).replace(/[ -]/g,'').toUpperCase(), holder: clean(edit.details?.holder), branch: clean(edit.details?.branch) }
    if (!next.bank || !next.holder || !/^[A-Z0-9]{4,64}$/.test(next.number) || Object.values(next).some(s => s.length > 160)) return 'invalid'
    if (Object.entries(values).some(([id,d]) => id !== account?.id && d.bank.toLowerCase() === next.bank.toLowerCase() && d.number === next.number)) return 'duplicate'
    const row = account ?? { id: newId(), bank: '', last: '', active: true, createdAt: at, createdBy: by }
    if (account && JSON.stringify(values[row.id]) === JSON.stringify(next)) return 'same'
    if (!account) bank.accounts.push(row)
    if (!bank.primary && row.active) bank.primary = row.id
    row.bank = next.bank
    row.last = next.number.slice(-4)
    details[row.id] = next
    bank.last = row.last
    if (before.accounts.length) bank.changedAt = at
  } else {
    if (!account) return 'invalid'
    if (edit.action === 'default') {
      if (!account.active) return 'invalid'
      if (account.id === bank.primary) return 'same'
      bank.primary = account.id
    } else if (edit.action === 'toggle') {
      if (account.id === bank.primary && bank.accounts.some(a => a.active && a !== account)) return 'default'
      account.active = !account.active
      if (account.id === bank.primary) delete bank.primary
      else if (account.active && !bank.primary) bank.primary = account.id
    } else return 'invalid'
    bank.last = account.last
    bank.changedAt = at
  }
  return { bank, details }
}
