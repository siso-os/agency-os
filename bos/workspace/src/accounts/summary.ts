// origin: siso build. Deduplicate by Spend commitment, never sum different currencies.
import type { Login } from '../base/model.ts'
import type { AccountsRecord } from './kinds.ts'
import type { Cost } from './contract.ts'
import { costOf } from './price.ts'

export interface Line { id: string; login: Login; meta?: AccountsRecord; cost?: Cost; idle: boolean; since: number }
export function lines(logins: Login[], records: AccountsRecord[], costs: Cost[], now: number) {
  const today = new Date(now).toISOString().slice(0, 10), meta = new Map(records.map(row => [row.id, row])), linked = new Map(costs.map(c => [c.id, c]))
  const rows = logins.map((login): Line => {
    const row = meta.get(login.id), since = row?.last ?? login.set?.at ?? login.at
    return { id: login.id, login, meta: row, since, idle: now - since >= 60 * 86400000, cost: (row?.commitment ? linked.get(row.commitment) : undefined) ?? (row?.price ? costOf(login.id, row.price, today) : undefined) }
  })
  const active = rows.flatMap(row => row.cost ? [row.cost] : [])
  const next = active.filter(c => c.renew).sort((a, b) => a.renew!.localeCompare(b.renew!))[0]
  return { rows, next: next && rows.find(row => row.cost === next), idle: rows.filter(row => row.idle), seats: rows.filter(row => row.meta?.seat) }
}
export function totals(rows: Line[]) {
  const used = new Set<string>(), sums = new Map<string, number>()
  for (const { cost } of rows) {
    if (!cost || used.has(cost.id)) continue
    sums.set(cost.currency, (sums.get(cost.currency) ?? 0) + cost.monthly)
    used.add(cost.id)
  }
  return sums
}
