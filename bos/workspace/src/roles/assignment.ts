// Keep departed staff ids on the row. Only active sellers and their team
// leads count. A missing or invalid reference never opens a customer pool.
import { works, type World } from '../base/line.ts'
import { assignedTeam, ledBy, TEAM } from '../base/teams.ts'
import type { Bill, Row, Table } from '../base/model.ts'

type Rule = Exclude<Table['assignment'], false | undefined>
export function sellers(here: World, value: unknown, teams = false): string[] | null {
  const ids = Array.isArray(value) ? value : value == null || value === '' ? [] : [value]
  const active: string[] = []
  for (const id of ids) {
    if (teams && typeof id === 'string' && id.startsWith(TEAM)) {
      if (!here.one('house', 'house')?.teams?.some(team => team.id && TEAM + team.id === id)) return null
      active.push(id)
      continue
    }
    const person = typeof id === 'string' && here.one('person', id)
    if (!person || person.agent || person.access === 'guest') return null
    if (works(person)) active.push(id)
  }
  return active
}

/** A self-claim requires exactly one person. Multiple sellers are not free. */
export function assignee(here: World, value: unknown): string | undefined | null {
  const ids = sellers(here, value)
  return !ids || ids.length > 1 ? null : ids[0]
}

export function assigned(here: World, who: string, row: Row, rule: Rule) {
  const ids = sellers(here, row.values[rule.field], rule.teamScoped)
  if (!ids) return false
  if (rule.teamScoped) {
    const person = here.one('person', who)
    return !!person && works(person) && ids.some(id => id.startsWith(TEAM) ? assignedTeam(here, id, person) : id === who)
  }
  if (!ids.length) return !!rule.unassigned
  return ids.includes(who) || ids.some(id => ledBy(here, who).has(id))
}

export function follows(here: World, row: Row, kind: 'orders' | 'bills') {
  const rule = here.one('table', row.table)?.assignment
  return rule && (rule.teamScoped || !rule.follows || rule.follows.includes(kind)) ? rule : undefined
}

export function billCustomer(here: World, bill: Bill) {
  const row = here.one('row', bill.row ?? here.one('order', bill.order)?.row)
  const rule = row && follows(here, row, 'bills')
  return row && rule ? { row, rule } : undefined
}
