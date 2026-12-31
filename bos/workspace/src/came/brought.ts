// origin: a partner's rules, taken over as code. What each advert, link, channel and product brought: what was spent, how many orders, what they sold for, and
// what is left after the goods and the advert. An order counts on the day it was handed over; what comes back later is taken off that same order.
//   What nobody knows is a line of its own, and never shared out. An advert that sold nothing keeps its spend on its own line.
//   The lines of a list always add up to all that was sold and all that was spent, to the cent.
import type { Advert, Order, Route } from '../base/model.ts'
import { sumUp, type Fact } from '../profit/earned.ts'
import { channelIn, type From } from './source.ts'

export const VIEWS = ['advert', 'link', 'channel', 'product'] as const
export type View = (typeof VIEWS)[number]
/** `spent` is not there where nothing is known to have been spent: that is not nothing. `left`: after the goods and the advert. */
export interface Line { id: string; orders: number; net: number; spent?: number; earned?: number; left?: number; /** Of the net, what no cost is known of. */ blind: number; /** Of the orders: how many by somebody's word, and how many worked out. */ said: number; guess: number }
export interface Brought { lines: Line[]; all: Line; /** Of all that was sold, so much comes from where nobody knows. */ unknown: number; /** Handed over later than this, or not yet. */ open: number }
export interface Asked { facts: readonly Fact[]; orders: readonly Order[]; adverts: readonly Advert[]; route: (id: string | undefined) => Route | undefined; from: (order: Order) => From; since: string; until: string; currency: string; costs: boolean }

/** A sum in whole cents, shared by weight, so that the parts add up to it. */
export function shared(cents: number, weights: readonly number[]): number[] {
  const all = weights.reduce((n, one) => n + one, 0); let so = 0, given = 0
  return weights.map((one) => { so += one; const upTo = all ? Math.round((cents * so) / all) : 0, mine = upTo - given; given = upTo; return mine })
}
/** Every sale of the time, each with all that ever came back of it. */
function salesIn({ facts, since, until }: Asked): Map<string, Fact[]> {
  const day = new Map<string, string>(), all = new Map<string, Fact[]>()
  for (const one of facts) if (!one.back) day.set(one.id, one.day)
  for (const one of facts) { const on = day.get(one.id); if (on === undefined || on < since || on > until) continue; const had = all.get(one.id); if (had) had.push(one); else all.set(one.id, [one]) }
  return all
}
/** An order of which everything came back is none. */
const counts = (facts: readonly Fact[]) => facts.some((one) => one.net > 0) && facts.reduce((n, one) => n + one.net, 0) > 0
export const spentIn = (one: Pick<Advert, 'days'>, since: string, until: string): number => one.days.reduce((n, day) => (day.day >= since && day.day <= until ? n + day.spent : n), 0)

const NOBODY: From = { how: 'none' }
export function broughtBy(asked: Asked, view: View): Brought {
  const { adverts, orders, route, from, since, until, currency, costs } = asked, sales = salesIn(asked), byId = new Map(orders.map((one) => [one.id, one])), running = adverts.filter((one) => !one.off && one.currency === currency), spends = new Map(running.map((one) => [one.id, spentIn(one, since, until)] as const).filter(([, cents]) => cents)), nets = new Map(running.map((one) => [one.id, one.net]))
  const heaps = new Map<string, { facts: Fact[]; ids: Set<string>; said: number; guess: number }>(), heap = (id: string) => { const had = heaps.get(id); if (had) return had; const made = { facts: [] as Fact[], ids: new Set<string>(), said: 0, guess: 0 }; heaps.set(id, made); return made }
  const sources = new Map([...sales.keys()].map((id) => { const order = byId.get(id); return [id, order ? from(order) : NOBODY] as const })), spent = new Map<string, number>(), spend = (id: string, cents: number) => { if (cents) { spent.set(id, (spent.get(id) ?? 0) + cents); heap(id) } }
  const lineFor = (one: From): string => (one.how === 'none' ? '' : view === 'channel' ? channelIn(one, route(one.route)) : view === 'advert' ? (one.advert ? `advert/${one.advert}` : one.net && !one.evening && !one.route ? `net/${one.net}` : 'other') : one.pitch ? `pitch/${one.pitch}` : one.route ? `route/${one.route}` : one.evening ? `evening/${one.evening}` : 'other')
  for (const [id, facts] of sales) {
    const one = sources.get(id)!, real = counts(facts), put = (key: string, some: Fact[]) => { const to = heap(key), fresh = real && !to.ids.has(id); to.facts.push(...some); if (fresh) { to.ids.add(id); if (one.how === 'said') to.said += 1; if (one.how === 'guess') to.guess += 1 } }
    if (view === 'product') for (const fact of facts) put(fact.row ?? '~', [fact]); else put(lineFor(one), facts)
  }
  if (view === 'advert') for (const [id, cents] of spends) spend(`advert/${id}`, cents)
  else if (view === 'channel') for (const [id, cents] of spends) spend(nets.get(id)!, cents)
  else if (view === 'link') {
    // An advert has one line here only when one link of ours was made for it; what the others cost stands in one line.
    const only = new Map<string, string | undefined>(); for (const one of heaps.keys()) { const link = one.startsWith('route/') ? route(one.slice(6)) : undefined; if (link?.advert) only.set(link.advert, only.has(link.advert) ? undefined : one) }
    for (const [id, cents] of spends) spend(only.get(id) ?? 'other', cents)
  } else for (const one of running) {
    const cents = spends.get(one.id); if (!cents) continue
    // Made for one product: that is where it went. Else it is shared by what the orders it brought sold for; it brought none, and it stays by itself.
    if (one.good) { spend(one.good, cents); continue }
    const by = new Map<string, number>(); for (const [id, facts] of sales) if (sources.get(id)!.advert === one.id) for (const fact of facts) by.set(fact.row ?? '~', (by.get(fact.row ?? '~') ?? 0) + fact.net)
    const some = [...by].filter(([, net]) => net > 0).sort(([a], [z]) => (a < z ? -1 : 1)); if (!some.length) { spend('', cents); continue }
    shared(cents, some.map(([, net]) => net)).forEach((part, n) => spend(some[n]![0], part))
  }
  const line = (id: string, facts: readonly Fact[], ids: number, cost: number | undefined, said: number, guess: number): Line => { const sum = sumUp(facts, costs); return { id, orders: ids, net: sum.net, blind: sum.blind, said, guess, ...(cost === undefined ? {} : { spent: cost }), ...(costs ? { earned: sum.earned ?? 0, left: (sum.earned ?? 0) - (cost ?? 0) } : {}) } }
  const lines = [...heaps].map(([id, one]) => line(id, one.facts, one.ids.size, spent.get(id), one.said, one.guess)), every = [...sales.values()].flat(), real = [...sales].filter(([, facts]) => counts(facts)), how = (is: From['how']) => real.filter(([id]) => sources.get(id)!.how === is).length, total = [...spends.values()].reduce((n, one) => n + one, 0)
  // Nobody knows: the line is there even with nothing in it, and always the last.
  if (view !== 'product' && !heaps.has('')) lines.push(line('', [], 0, undefined, 0, 0))
  const last = (one: Line) => (one.id === '' ? 2 : one.id === 'other' || one.id === '~' ? 1 : 0)
  return {
    lines: lines.sort((a, z) => last(a) - last(z) || (z.left ?? z.net) - (a.left ?? a.net) || z.net - a.net || (a.id < z.id ? -1 : 1)),
    all: line('*', every, real.length, total, how('said'), how('guess')),
    unknown: [...sales].reduce((n, [id, facts]) => (sources.get(id)!.how === 'none' ? n + facts.reduce((so, one) => so + one.net, 0) : n), 0),
    open: orders.filter((one) => (one.state === 'confirmed' || one.state === 'ready') && !one.quote && from(one).advert).length,
  }
}

/** Who sold what, by where it came from, beside the time before. */
export interface SellerLine { seller: string; net: number; was: number; from: { id: string; net: number; was: number; orders: number }[] }
export function sellersBy(now: readonly Fact[], was: readonly Fact[], channel: (sale: string) => string): SellerLine[] {
  const out = new Map<string, SellerLine>(), ids = new Map<string, Set<string>>()
  const add = (facts: readonly Fact[], is: 'net' | 'was') => { for (const one of facts) {
    const line = out.get(one.seller) ?? { seller: one.seller, net: 0, was: 0, from: [] }, id = channel(one.id), part = line.from.find((each) => each.id === id) ?? { id, net: 0, was: 0, orders: 0 }; out.set(one.seller, line); if (!line.from.includes(part)) line.from.push(part)
    line[is] += one.net; part[is] += one.net; if (is === 'net' && !one.back) { const key = `${one.seller}/${id}`, had = ids.get(key) ?? new Set<string>(); ids.set(key, had); had.add(one.id); part.orders = had.size }
  } }
  add(now, 'net'); add(was, 'was')
  return [...out.values()].map((one) => ({ ...one, from: one.from.sort((a, z) => Number(a.id === '') - Number(z.id === '') || z.net - a.net || z.was - a.was) })).sort((a, z) => z.net - a.net || (a.seller < z.seller ? -1 : 1))
}
