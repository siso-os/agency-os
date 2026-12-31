// Derive one referral index per workspace from existing inbox identities. No copy
// of a phone, a customer or an individual order belongs in a report.
import { isOwner, type World } from '../../base/line.ts'
import type { Net, Order, Touch } from '../../base/model.ts'
import { linesOf } from '../../base/phones.ts'
import { sourcesOf } from '../../came/source.ts'
import { sumOf } from '../../order-rules/order.ts'
import { earnedOf } from '../../profit/earned.ts'
import { DAY, addDays } from './stats.ts'
import { campaignTags } from './identity.ts'
import { mayReview } from './access.ts'

export type Attribution = '7' | '30' | 'all'
export type Period = 'day' | 'month'
export interface Channel {
  net: Net | 'unknown' | 'total'; platform?: string; period: string; partial: boolean
  spent: number; claimed?: number; orders: number; sales: number; returns: number
  cancelled: number; lost: number; matched: number; roas?: number
  margin?: number; profit?: number; poas?: number
}
export interface Credit { id: string; campaign?: true; day: string; sales: number; orders: number; margin?: number }
export interface Ledger { rows: Channel[]; total: Channel; credits?: Credit[]; currency: string }
export interface Query { since: string; until: string; period: Period; model: Attribution }

function phoneOf(here: World, rowId?: string) {
  const row = here.one('row', rowId), table = here.one('table', row?.table)
  return row && table ? table.fields.filter(field => field.type === 'phone').map(field => String(row.values[field.id] ?? '')).join(' / ') : ''
}
export function attribution(here: World, model: Attribution) {
  const window = model === 'all' ? Infinity : Number(model), reader = sourcesOf(here, 'last', window)
  const unique = new Map<string, { phone: string; touch: Touch }>()
  for (const thread of here.all('thread')) {
    const phone = thread.who.phone || phoneOf(here, thread.row)
    for (const touch of [thread.came?.first, thread.came?.last]) {
      if (!phone || !touch?.ad) continue
      const key = JSON.stringify([touch.net, thread.wire, thread.line, thread.who.user ?? thread.id, touch.ad])
      if ((unique.get(key)?.touch.at ?? -Infinity) < touch.at) unique.set(key, { phone, touch })
    }
  }
  const referrals = new Map<string, Touch[]>()
  for (const { phone, touch } of unique.values()) for (const number of linesOf(here, phone)) {
    const contacts = referrals.get(number) ?? []
    contacts.push(touch)
    referrals.set(number, contacts)
  }
  return (order: Order) => {
    const direct = reader.of(order)
    if (direct.how !== 'none') return { ...direct, phone: false }
    const phone = order.placed?.phone || phoneOf(here, order.row) || here.one('thread', order.thread)?.who.phone
    const candidates = linesOf(here, phone ?? '').flatMap(number => referrals.get(number) ?? [])
      .filter(touch => touch.at <= order.at && order.at - touch.at <= window * DAY).sort((a,b) => b.at - a.at)
    for (const touch of candidates) {
      const match = reader.touch({ at: touch.at, net: touch.net, ad: touch.ad })
      if (match.advert) return { ...match, phone: true }
    }
    return { ...direct, phone: false }
  }
}
const channel = (net: Channel['net'], period: string, partial = false): Channel => ({
  net, period, partial, spent: 0, orders: 0, sales: 0, returns: 0, cancelled: 0, lost: 0, matched: 0,
})
export function ledger(here: World, who: string, { since, until, period, model }: Query): Ledger | undefined {
  const me = here.one('person', who)
  if (!mayReview(here, me, true)) return
  const owner = isOwner(me), currency = here.one('house', 'house')!.currency
  const rows = new Map<string, Channel>(), total = channel('total', ''), credits = new Map<string, Credit>(), blind = new Set<Channel | Credit>()
  const include = (day: string) => day >= since && day <= until
  const get = (net: Net | 'unknown', day: string, platform?: string) => {
    const date = period === 'day' ? day : day.slice(0, 7), key = JSON.stringify([date, net, platform?.toLowerCase()])
    const partial = period === 'month' && (date + '-01' < since || date === addDays(until, 1).slice(0, 7))
    if (!rows.has(key)) rows.set(key, { ...channel(net, date, partial), platform })
    const row = rows.get(key)!
    return net === 'unknown' ? [row] : [row, total]
  }
  const active = here.all('advert').filter(ad => ad.currency === currency && !ad.off)
  for (const ad of active) for (const day of ad.days) if (include(day.day)) for (const row of get(ad.net, day.day, ad.report?.platform)) {
    row.spent += day.spent
    if (day.earned !== undefined) row.claimed = (row.claimed ?? 0) + day.earned
  }
  const facts = earnedOf(here, { costs: owner }).facts, sales = new Map<string, typeof facts>()
  for (const fact of facts) if (fact.of === 'order') {
    const list = sales.get(fact.id) ?? []
    list.push(fact)
    sales.set(fact.id, list)
  }
  const read = attribution(here, model), match = campaignTags(active)
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: here.one('house', 'house')!.zone, year: 'numeric', month: '2-digit', day: '2-digit' })
  for (const order of here.all('order')) {
    if (order.currency !== currency || (order.state !== 'over' && order.state !== 'cancelled')) continue
    const day = date.format(order.at)
    if (!include(day)) continue
    const source = read(order)
    const campaign = !source.advert && source.campaign ? match(source.campaign, source.net) : undefined
    const targets = get(source.net ?? campaign?.net ?? 'unknown', day, campaign?.platform ?? here.one('advert', source.advert)?.report?.platform)
    if (order.state === 'cancelled') {
      const amount = sumOf(order).net
      for (const row of targets) { row.cancelled++; row.lost += amount }
      continue
    }
    const lines = sales.get(order.id) ?? []
    const net = lines.reduce((sum, line) => sum + line.net, 0), returns = lines.reduce((sum, line) => line.back ? sum - line.net : sum, 0)
    const margin = net - lines.reduce((sum, line) => sum + (line.cost ?? 0), 0)
    const add = (row: Credit | Channel) => {
      row.sales += net
      if (net > 0) row.orders++
      if (owner) {
        if (lines.some(line => line.blind || line.cost === undefined)) blind.add(row)
        else row.margin = (row.margin ?? 0) + margin
      }
    }
    for (const row of targets) {
      add(row)
      row.returns += returns
      if (source.phone && net > 0) row.matched++
    }
    const id = source.advert ?? campaign?.id
    if (id) {
      const key = JSON.stringify([!!campaign, id, day])
      const credit: Credit = credits.get(key) ?? { id, ...(campaign ? { campaign: true } : {}), day, sales: 0, orders: 0 }
      add(credit)
      credits.set(key, credit)
    }
  }
  for (const row of blind) delete row.margin
  for (const row of [...rows.values(), total]) {
    if (row.spent) row.roas = row.sales / row.spent
    if (owner && !blind.has(row)) {
      row.margin ??= 0
      row.profit = row.margin - row.spent
      if (row.spent) row.poas = row.margin / row.spent
    }
  }
  return { rows: [...rows.values()].sort((a,b) => Number(a.net === 'unknown') - Number(b.net === 'unknown') || b.period.localeCompare(a.period) || b.spent - a.spent),
    total, currency, ...(mayReview(here, me) ? { credits: [...credits.values()] } : {}) }
}
