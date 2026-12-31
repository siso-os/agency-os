import type { World } from '../../base/line.ts'
import type { Advert } from '../../base/model.ts'
import { accountOf, campaignOf } from './identity.ts'
import { ledger } from './ledger.ts'
import { addDays } from './stats.ts'
import { mayReview } from './access.ts'

export interface CampaignDay { day: string; spent: number; sales: number; orders: number; results: number; margin?: number }
export interface Campaign { id: string; name: string; net: Advert['net']; platform?: string; days: CampaignDay[]; until: string }

/** One observation per campaign per calendar day, even for product exports.
 * Only orders credited to that advert can supply sales. Never use platform claims. */
export function campaigns(here: World, who: string, length: number, end: string, window: 'latest' | 'fixed' = 'latest') {
  if (!mayReview(here, here.one('person', who))) return
  const currency = here.one('house', 'house')!.currency
  const ads = here.all('advert').filter(one => one.currency === currency && !one.off)
  const ends = new Map<string, string>()
  for (const ad of ads) for (const { day } of ad.days) if (day <= end && day > (ends.get(accountOf(ad)) ?? '')) ends.set(accountOf(ad), window === 'fixed' ? end : day)
  const first = addDays([...ends.values()].sort()[0] ?? end, 1 - length)
  const report = ledger(here, who, { since: first, until: end, period: 'day', model: '30' })
  if (!report?.credits) return
  const credits = new Map<string, typeof report.credits>(), grouped = new Map<string, typeof report.credits>()
  for (const credit of report.credits) {
    const index = credit.campaign ? grouped : credits
    const list = index.get(credit.id) ?? []
    list.push(credit)
    index.set(credit.id, list)
  }
  const groups = new Map<string, { campaign: Campaign; days: Map<string, CampaignDay> }>()
  for (const ad of ads) {
    const until = ends.get(accountOf(ad))
    if (!until) continue
    const id = campaignOf(ad)
    const name = ad.report?.title || ad.name
    const group = groups.get(id) ?? { campaign: { id, name, net: ad.net, platform: ad.report?.platform, days: [], until }, days: new Map<string, CampaignDay>() }
    groups.set(id, group)
    const since = addDays(until, 1 - length)
    const daily = (date: string) => {
      const day: CampaignDay = group.days.get(date) ?? { day: date, spent: 0, sales: 0, orders: 0, results: 0, ...(report.total.margin !== undefined ? { margin: 0 } : {}) }
      group.days.set(date, day)
      return day
    }
    for (const row of ad.days) {
      if (row.day > until || row.day < since) continue
      const day = daily(row.day)
      day.spent += row.spent
      day.results += row.got
    }
    for (const credit of [...(credits.get(ad.id) ?? []), ...(grouped.get(id) ?? [])]) {
      if (credit.day > until || credit.day < since) continue
      const day = daily(credit.day)
      day.sales += credit.sales
      day.orders += credit.orders
      if (credit.margin === undefined) delete day.margin
      else if (day.margin !== undefined) day.margin += credit.margin
    }
    grouped.delete(id)
  }
  return [...groups.values()].map(({ campaign, days }) => ({ ...campaign, days: [...days.values()].sort((a,b) => a.day.localeCompare(b.day)) }))
}
