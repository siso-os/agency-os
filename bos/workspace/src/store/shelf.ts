// origin: siso build. A single product may have batches in several ages.
import { numberSeries } from '@siso-blocks/bos/ui'
import type { Box } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { cancel, orderThem } from '../buying/acts.ts'
import { lastCost } from '../buying/find.ts'
import { dayOn, soldBy } from '../stock/shelf.ts'
import { flowsOf, tidy } from '../stock/stock.ts'
import { mayBuy } from '../buying/use.ts'
import { planOf, type Plan } from '../stock/plan.ts'
import { round3 } from '../stock/lots.ts'
import type { Lying } from './lying.ts'
import { shelfSummary } from './still.ts'

const groups: { id: 'moving' | 'slow' | 'standing'; colour: string; indexes: number[] }[] = [
  { id: 'moving', colour: 'var(--sys-action)', indexes: [0, 1] },
  { id: 'slow', colour: 'var(--sys-warn)', indexes: [2] },
  { id: 'standing', colour: 'var(--sys-crit)', indexes: [3] },
]

export function shelfOf(all: Lying[], prices: boolean, labels: Record<typeof groups[number]['id'], string>) {
  const { here, total, ages, money } = shelfSummary(all, prices)
  const parts = groups.map(({ id, colour, indexes }) => {
    const rows = here.filter(one => indexes.some(i => one.ages[i]! > 0))
    const pieces = round3(indexes.reduce<number>((n, i) => n + ages[i]!.n, 0))
    const value = money ? indexes.reduce<number>((n, i) => n + ages[i]!.cents, 0) : pieces
    return { id, colour, label: labels[id], rows, pieces, value, indexes }
  })
  const series = numberSeries(parts, parts, one => ({ part: one.id, day: 'shelf', value: one.value }), money ? total.value : total.pieces)
  return { series, money, here, total, parts }
}

const supplier = (plan: Plan) => plan.from ?? '?' + (plan.who || plan.row.id)
export interface Group { key: string; name: string; rows: Lying[]; wants: Plan[]; cost?: number }
export function estimate(box: Box, wants: Plan[]) {
  let sum = 0
  for (const plan of wants) {
    const price = lastCost(box, plan.table, plan.row)
    if (price === undefined) return
    sum += Math.round(price * plan.n)
  }
  return sum
}

/** Plans are already ordered by time until stock runs out. Keep the first occurrence of each supplier. */
export function groupsOf(box: Box, rows: Lying[], plans: Plan[], shortages: boolean, prices: boolean) {
  const left = new Map(rows.map(one => [one.id, one])), groups = new Map<string, Group>()
  const route = new Map<string, Group>(), other: Lying[] = []
  for (const plan of plans) {
    const one = left.get(plan.row.id)
    if (!one) continue
    left.delete(one.id)
    const due = plan.stage === 'order' && plan.n > 0
    if (shortages && !due && !(plan.level <= plan.held || one.low || one.thing.item?.runningOut)) continue
    const key = (due ? 'need-' : 'rest-') + supplier(plan)
    const section = due ? groups : route
    const group: Group = section.get(key) ?? { key, name: plan.who, rows: [], wants: [] }
    group.rows.push(one)
    if (due) group.wants.push(plan)
    section.set(key, group)
  }
  for (const one of left.values()) if (!shortages || one.low || one.thing.item?.runningOut || (one.level ?? Infinity) <= one.held) other.push(one)
  if (prices) for (const group of groups.values()) group.cost = estimate(box, group.wants)
  const pending = [...route.values()].flatMap(group => group.rows)
  const way = pending.filter(one => one.coming > 0).length
  const need = [...groups.values()].reduce((n, group) => n + group.rows.length, 0)
  const list = [...groups.values(), ...route.values()]
  if (other.length) list.push({ key: 'other', name: '', rows: other, wants: [] })
  return { list, need, way, rest: pending.length - way + other.length }
}

export function draftFor(box: Box, group: Group) {
  if (!group.wants.length || !mayBuy(box).write) return
  const wants: Plan[] = []
  for (const plan of group.wants) {
    const row = box.one('row', plan.row.id), table = box.one('table', plan.table.id)
    if (!row || row.bin || !table || row.table !== table.id) return
    const fresh = planOf(box, table, row)
    if (fresh?.stage !== 'order' || fresh.n <= 0 || fresh.n !== plan.n || supplier(fresh) !== supplier(group.wants[0]!)) return
    wants.push(fresh)
  }
  if (group.cost !== undefined && estimate(box, wants) !== group.cost) return
  return orderThem(box, wants.map(plan => ({ plan, n: plan.n })))[0]
}

export function undoDraft(box: Box, made: Buy) {
  const current = box.one('buy', made.id)
  return !!current && current === made && current.state === 'draft' && !current.placed && mayBuy(box).write && !cancel(box, made.id)
}

export function soldInMonth(box: Box, one: Lying, today: string) {
  const since = dayOn(today, -29)
  const { gone } = flowsOf(box, one.thing.table, one.thing.row, today)
  const sales = gone.filter(flow => !flow.trip?.order || !box.one('slip', flow.trip.order))
  const sold = [...soldBy(sales)].reduce((n, [day, qty]) => day >= since && day <= today ? n + qty : n, 0)
  return gone.length ? tidy(sold) : undefined
}

export function promised(buys: Buy[]) {
  const due = new Map<string, Buy[]>()
  for (const buy of buys) {
    if (buy.state !== 'draft' || !(buy.placed || (buy.order && !buy.sells))) continue
    for (const id of new Set(buy.lines.map(line => line.stock))) {
      const list = due.get(id) ?? []
      list.push(buy)
      due.set(id, list)
    }
  }
  for (const list of due.values()) list.sort((a, b) => (a.placed?.for ?? '~').localeCompare(b.placed?.for ?? '~'))
  return due
}

/** Keep the completed group mounted so the exact action that wrote it can reverse it. */
export function displayed(list: Group[], saved: Map<string, { group: Group; draft: Buy; product?: string; scope: string }>, context: string, limit: number, buys: Buy[], source: Lying[]) {
  const ids = new Set(source.map(one => one.id))
  const active = new Map([...saved].filter(([, one]) => one.scope === context && buys.includes(one.draft) && one.group.rows.every(row => ids.has(row.id))))
  const pinned = [...active.values()].map(one => one.group)
  const ordered = new Set(pinned.flatMap(group => group.rows.map(one => one.id)))
  const groups = [...pinned]
  let shown = 0
  for (const group of list) {
    const rows = group.rows.filter(one => !ordered.has(one.id))
    if (!rows.length || active.has(group.key)) continue
    if (shown >= limit) return { groups, more: true, active }
    groups.push({ ...group, rows })
    shown += rows.length
  }
  return { groups, more: false, active }
}

export function statusOf(need: number, way: number, rest: number, saved: Map<string, { draft: Buy }>, t: { due: string; coming: string; inDraft: string; other: string }) {
  const drafts = [...saved.values()].reduce((n, item) => n + item.draft.lines.length, 0)
  if (drafts) return [need + ' ' + t.due, drafts + ' ' + t.inDraft].join(' · ')
  return [need + ' ' + t.due, way + ' ' + t.coming, rest ? rest + ' ' + t.other : ''].filter(Boolean).join(' · ')
}
