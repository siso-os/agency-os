// origin: a partner shop's loyalty card (stamps, streak with one grace week a month, tiers), taken over and turned into a book: points are
// money, so nothing here is a number somebody can set. A balance is the sum of entries, an entry carries the name of what it is for as its id,
// and an entry with that id cannot stand twice. The page asks; only the server writes.

import type { Say } from './front.ts'

export type Why = 'order' | 'back' | 'visit' | 'game' | 'gift' | 'given'
/** One line of somebody's book. `id` says what it is for (`order:o-41`), so the same thing is never counted twice. */
export interface Entry { id: string; who: string; why: Why; /** Up or down. Whole points. */ points: number; stamps?: number; /** The order, the day, the game or the gift. */ of: string; at: number; /** An order: what was paid, in cents. */ paid?: number; /** The code that is shown for a gift. */ code?: string }
export interface Tier { id: string; name: Say; /** All points ever earned, from here. */ from: number; /** What a point is worth here, in percent: 150 is half as many again. */ times: number; perks?: Say[] }
export interface Gift { id: string; name: Say; /** What it costs. */ points: number; /** Money off, in cents. Left out: a thing that is handed over. */ off?: number }
export interface Plan {
  /** Cents to be paid for one point. */ per: number
  tiers: Tier[]; gifts: Gift[]
  /** A card with so many places; a full one is worth this many points. `each`: what puts a stamp on it. */
  card?: { places: number; worth: number; each: 'order' | 'visit' }
  /** What coming by once a day is worth. */ visit?: number
  /** What a small game can give, and how often out of all of these it does. */ game?: { points: number; many: number }[]
}
export const PLAN: Plan = {
  per: 100, visit: 5, card: { places: 10, worth: 200, each: 'order' },
  tiers: [{ id: 'first', name: 'Friend', from: 0, times: 100 }, { id: 'second', name: 'Regular', from: 500, times: 125 }, { id: 'third', name: 'Family', from: 1500, times: 150 }],
  gifts: [{ id: 'small', name: '5 off', points: 100, off: 500 }, { id: 'middle', name: '12 off', points: 200, off: 1200 }, { id: 'large', name: '35 off', points: 500, off: 3500 }],
  game: [{ points: 5, many: 70 }, { points: 20, many: 25 }, { points: 100, many: 5 }],
}
const DAY = 86_400_000, whole = (n: number) => Number.isSafeInteger(n)
const mine = (book: readonly Entry[], who: string) => book.filter((one) => one.who === who)

/** Entries laid into a book. What stands there already stays as it is, whichever comes second. */
export function join(book: readonly Entry[], fresh: readonly (Entry | undefined)[]): Entry[] {
  const seen = new Set(book.map((one) => one.id)), out = [...book]
  for (const one of fresh) if (one && !seen.has(one.id)) { seen.add(one.id); out.push(one) }
  return out
}
/** What they have. It can be under nothing: they spent the points of an order that came back. */
export const balance = (book: readonly Entry[], who: string) => mine(book, who).reduce((sum, one) => sum + one.points, 0)
/** What they can spend now. */
export const free = (book: readonly Entry[], who: string) => Math.max(0, balance(book, who))
/** All they ever earned, without what they spent and without what came back. It says which tier they are in. */
export const earned = (book: readonly Entry[], who: string) => Math.max(0, mine(book, who).reduce((sum, one) => sum + (one.why === 'gift' ? 0 : one.points), 0))

export function tierOf(plan: Plan, book: readonly Entry[], who: string): { at: number; tier: Tier; next?: Tier; left: number } {
  const all = earned(book, who), at = Math.max(0, plan.tiers.findLastIndex((one) => one.from <= all)), next = plan.tiers[at + 1]
  return { at, tier: plan.tiers[at]!, ...(next ? { next } : {}), left: next ? next.from - all : 0 }
}

/** The points of an order that was paid. By the tier they stood in before it, and never a part of a point. */
export function earn(plan: Plan, book: readonly Entry[], { order, who, paid, at }: { order: string; who: string; paid: number; at: number }): Entry | undefined {
  if (!whole(paid) || paid <= 0 || !who) return
  const points = Math.floor(paid * tierOf(plan, book, who).tier.times / (plan.per * 100))
  return { id: `order:${order}`, who, why: 'order', points, ...(plan.card?.each === 'order' ? { stamps: 1 } : {}), of: order, at, paid }
}
/** Part of an order came back: its share of the points goes with it, and all of them once all the money has. `id` is that of the return. */
export function takeBack(book: readonly Entry[], { order, back, cents, at }: { order: string; back: string; cents: number; at: number }): Entry | undefined {
  const from = book.find((one) => one.id === `order:${order}`)
  if (!from?.paid || !whole(cents) || cents <= 0) return
  const before = book.filter((one) => one.why === 'back' && one.of === order && one.id !== `back:${back}`), had = before.reduce((sum, one) => sum + (one.paid ?? 0), 0), gone = Math.min(from.paid, had + cents)
  const points = Math.floor(from.points * gone / from.paid) + before.reduce((sum, one) => sum + one.points, 0), all = gone === from.paid && had < from.paid
  return { id: `back:${back}`, who: from.who, why: 'back', points: points ? -points : 0, ...(all && from.stamps ? { stamps: -from.stamps } : {}), of: order, at, paid: gone - had }
}

export type Spent = { entry: Entry } | { short: number } | { had: Entry }
/** A gift for points. `ask` is the id of the asking: sent twice, it is the same gift and the same code. */
export function spend(plan: Plan, book: readonly Entry[], { who, gift, ask, code, at }: { who: string; gift: string; ask: string; code: string; at: number }): Spent | undefined {
  const had = book.find((one) => one.id === `gift:${ask}`), one = plan.gifts.find((each) => each.id === gift)
  if (had) return had.who === who ? { had } : undefined
  if (!one || !whole(one.points) || one.points <= 0) return
  const short = one.points - free(book, who)
  return short > 0 ? { short } : { entry: { id: `gift:${ask}`, who, why: 'gift', points: -one.points, of: gift, at, code } }
}

/** The card: places filled on the one they hold, and how many were filled before it. */
export function cardOf(plan: Plan, book: readonly Entry[], who: string): { filled: number; places: number; full: number } | undefined {
  if (!plan.card) return
  const all = Math.max(0, mine(book, who).reduce((sum, one) => sum + (one.stamps ?? 0), 0)), { places } = plan.card
  return { filled: all % places, places, full: Math.floor(all / places) }
}
/** Full cards that nobody has written down yet, or that are not full any more because an order came back. Ask after every stamp, up or down:
 *  the name is the how-manieth of its kind, so two that ask at once write the same line. */
export function fullCards(plan: Plan, book: readonly Entry[], who: string, at: number): Entry[] {
  const card = cardOf(plan, book, who); if (!card) return []
  const given = mine(book, who).filter((one) => one.why === 'given' && one.id.startsWith('card:')), up = given.filter((one) => one.points > 0), down = given.filter((one) => one.points < 0), off = card.full - (up.length - down.length)
  return Array.from({ length: Math.abs(off) }, (_, n) => ({ id: off > 0 ? `card:${who}:${up.length + n + 1}` : `card:${who}:back:${down.length + n + 1}`, who, why: 'given' as const, points: off > 0 ? plan.card!.worth : -plan.card!.worth, of: 'card', at }))
}

/** The day on the wall of the shop, "2026-12-23". */
export const dayAt = (at: number, zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
export const daysOn = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
export const weekOf = (day: string) => daysOn(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
/** They came by today: once a day, by the clock of the shop. */
export const visit = (plan: Plan, { who, day, at }: { who: string; day: string; at: number }): Entry | undefined =>
  (plan.visit || plan.card?.each === 'visit') && who ? { id: `visit:${who}:${day}`, who, why: 'visit', points: plan.visit ?? 0, ...(plan.card?.each === 'visit' ? { stamps: 1 } : {}), of: day, at } : undefined
/** Which of these days they came, for the row of dots. */
export const cameOn = (book: readonly Entry[], who: string) => new Set(mine(book, who).filter((one) => one.why === 'visit').map((one) => one.of))
/** Weeks in a row with a visit, back from this one or from the last while this one is still open. One empty week a month is bridged. */
export function streakOf(days: Iterable<string>, today: string): { weeks: number; grace: boolean } {
  const came = new Set([...days].map(weekOf)), now = weekOf(today), used = new Set<string>(), first = [...came].sort()[0]
  let weeks = 0
  for (let at = came.has(now) ? now : daysOn(now, -7); first && at >= first; at = daysOn(at, -7)) {
    if (came.has(at)) { weeks += 1; continue }
    if (used.has(at.slice(0, 7))) break
    used.add(at.slice(0, 7))
  }
  return { weeks, grace: !used.has(now.slice(0, 7)) }
}

/** A game gives something once a day. `luck` is a number from 0 up to 1 that the server draws; the page never sends one. Asked again, the same
 *  entry comes back, so nobody can draw until it suits them. */
export function play(plan: Plan, book: readonly Entry[], { who, game, day, luck, at }: { who: string; game: string; day: string; luck: number; at: number }): { entry: Entry; again: boolean } | undefined {
  const id = `game:${game}:${who}:${day}`, had = book.find((one) => one.id === id), prizes = (plan.game ?? []).filter((one) => one.many > 0)
  if (had) return { entry: had, again: true }
  if (!prizes.length || !who || !(luck >= 0 && luck < 1)) return
  let left = luck * prizes.reduce((sum, one) => sum + one.many, 0)
  const won = prizes.find((one) => (left -= one.many) < 0) ?? prizes.at(-1)!
  return { entry: { id, who, why: 'game', points: won.points, of: game, at }, again: false }
}

/** What a game can bring and how often, out of a hundred turns, the rarest first: what a page says of it, and what is drawn by. */
export const oddsOf = (plan: Plan): { points: number; of: number }[] => { const all = (plan.game ?? []).filter((one) => one.many > 0), sum = all.reduce((n, one) => n + one.many, 0); return all.map((one) => ({ points: one.points, of: one.many * 100 / sum })).sort((a, z) => z.points - a.points) }

/** What stands on their card, ready to be drawn. The server sends this and nothing else of the book. */
export interface Card { points: number; tier: number; left: number; card?: { filled: number; places: number; full: number }; streak: { weeks: number; grace: boolean }; days: { day: string; came: boolean }[]; /** Newest first. */ last: { why: Why; points: number; at: number }[]; code?: string }
export function cardFor(plan: Plan, book: readonly Entry[], who: string, today: string): Card {
  const tier = tierOf(plan, book, who), card = cardOf(plan, book, who), came = cameOn(book, who)
  return { points: free(book, who), tier: tier.at, left: tier.left, ...(card ? { card } : {}), streak: streakOf(came, today), days: Array.from({ length: 7 }, (_, n) => daysOn(today, n - 6)).map((day) => ({ day, came: came.has(day) })), last: mine(book, who).filter((one) => one.points).sort((a, z) => z.at - a.at).slice(0, 5).map(({ why, points, at }) => ({ why, points, at })) }
}
/** A plan as it may be kept: whole points, tiers from nothing upwards, nothing that gives money for nothing. */
export function plainPlan(plan: Plan): Plan {
  const count = (n: number, least = 0) => Math.max(least, Math.round(Number.isFinite(n) ? n : 0)), tiers = [...plan.tiers].map((one) => ({ ...one, from: count(one.from), times: count(one.times, 100) })).sort((a, z) => a.from - z.from)
  return { ...plan, per: count(plan.per, 1), tiers: (tiers.length ? tiers : PLAN.tiers).map((one, n) => (n ? one : { ...one, from: 0 })), gifts: plan.gifts.map((one) => ({ ...one, points: count(one.points, 1), ...(one.off === undefined ? {} : { off: count(one.off) }) })), ...(plan.card ? { card: { ...plan.card, places: count(plan.card.places, 2), worth: count(plan.card.worth) } } : {}), ...(plan.visit === undefined ? {} : { visit: count(plan.visit) }), ...(plan.game ? { game: plan.game.map((one) => ({ points: count(one.points), many: count(one.many) })) } : {}) }
}
