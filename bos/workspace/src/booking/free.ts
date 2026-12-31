// origin: siso build. The times a customer can have. Free means free: the hours it is offered, whoever does it, the room it needs, the
// time in between, and what somebody else took a moment ago.
import { weekdayOf } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Day, House, Offer, Person, Visit } from '../base/model.ts'
import { both, hoursOf, isIn, joined, offOn, without, type Span } from '../calendar/free.ts'
import { isLive } from '../outside/asks.ts'
import { DAY, HOUR, MINUTE, dayAfter, dayIn, fromWall, timesOf, wall, wallOf, zoneOf } from '../calendar/times.ts'
import { openSpans } from '../inbox/opening.ts'

export { openSpans }
type Here = Pick<Box, 'one' | 'all'>
export interface Slot { at: number; who?: string; book?: string; /** The class it joins. */ day?: string; left: number }
export const isOpenNow = (house: House | undefined, now: number) => openSpans(house, now, now + 1).find((one) => one.from <= now && one.until > now)
export const nextOpen = (house: House | undefined, now: number) => openSpans(house, now, now + 14 * DAY).find((one) => one.from > now)

/** When somebody is there for customers: on their own days, else as the house works, else while the doors are open. Never on a day off, which is a day where they are. */
const spans = (box: Here, one: Person, open: Span[], from: number, until: number, now: number): Span[] => {
  const house = box.one('house', 'house'), zone = one.zone || zoneOf(box), today = dayIn(now, zone), off: Span[] = []
  for (let day = dayIn(from, zone), last = dayIn(until, zone), n = 0; day <= last && n < 400; day = dayAfter(day), n++) if (offOn(box, one, day, today)) off.push({ from: fromWall(wallOf(day), zone), until: fromWall(wallOf(dayAfter(day)), zone) })
  const there = one.work ? both(open, openSpans(house && { ...house, zone, hours: undefined }, from, until, one.work)) : house?.work ? both(open, hoursOf(box, one, from, until)) : open
  return without(there, off)
}
export interface Asked { now: number; /** Only with this person. */ who?: string; /** A visit that does not count: the one being moved. */ not?: string }
export function timesFor(box: Here, offer: Offer, from: number, until: number, { now, who, not }: Asked): Slot[] {
  const house = box.one('house', 'house'), zone = zoneOf(box), long = offer.minutes * MINUTE, step = Math.max(5, offer.step ?? (offer.minutes < 30 ? 15 : 30)) * MINUTE
  // The last day ahead is a whole day.
  const first = Math.max(from, now + offer.soon * HOUR), last = Math.min(until, fromWall(wallOf(dayAfter(dayIn(now, zone), offer.ahead + 1)), zone))
  if (last <= first || long <= 0) return []
  const open = joined(openSpans(house, first, last, offer.hours)), lo = first - DAY, hi = last + long + DAY
  const all = box.all('visit').filter((one) => one.id !== not), visits = all.filter(isLive), byDay = new Map<string, Visit[]>()
  // A time that came free is kept for whoever was asked first, for as long as they were given.
  const held = all.filter((one) => one.state === 'waits' && one.held && one.held.until > now)
  for (const one of visits) byDay.set(one.day, [...(byDay.get(one.day) ?? []), one])
  const own = box.one('visit', not)?.day, days = timesOf(box.all('day').filter((one) => one.id !== own || byDay.has(one.id)), lo, hi, zone)
  const heldFor = (at: number) => held.filter((one) => one.offer === offer.id && one.held!.at === at).length
  const shared = days.filter((one) => offer.seats > 1 && byDay.get(one.root)?.some((each) => each.offer === offer.id)), full = new Set<number>(), seats = new Map<number, Slot>()
  for (const one of shared) { const left = offer.seats - byDay.get(one.root)!.length - heldFor(one.start), host = byDay.get(one.root)![0]!; if (left > 0 && (!who || host.who === who)) seats.set(one.start, { at: one.start, day: one.root, left, ...(host.who ? { who: host.who } : {}), ...(host.book ? { book: host.book } : {}) }); else full.add(one.start) }
  // Between two of them: the longer of the times in between, and the time to get ready for the one that comes after.
  const room = (start: number, end: number, offers: string[]): Span => { const some = offers.flatMap((id) => box.one('offer', id) ?? []), gap = Math.max(offer.gap, ...some.map((one) => one.gap)); return { from: start - (gap + Math.max(0, ...some.map((one) => one.ready ?? 0))) * MINUTE, until: end + (gap + (offer.ready ?? 0)) * MINUTE } }
  const lengthOf = (one: Visit) => (one.offer === offer.id ? long : (box.one('offer', one.offer)?.minutes ?? 0) * MINUTE)
  const taken = (test: (one: { people: string[]; says?: Day['says']; books?: string[]; root?: string; offer?: string }) => boolean) => [
    ...days.filter(test).map((one) => room(one.start, one.end, (byDay.get(one.root) ?? []).map((each) => each.offer))),
    ...held.filter((one) => test({ people: one.held!.who ? [one.held!.who] : [], books: one.held!.book ? [one.held!.book] : [], offer: one.offer })).filter((one) => offer.seats < 2 || one.offer !== offer.id).map((one) => room(one.held!.at, one.held!.at + lengthOf(one), [one.offer])),
  ]
  const people = offer.who.filter((id) => !who || id === who).flatMap((id) => { const one = box.one('person', id); return one && !one.left && !one.agent ? [one] : [] })
  if (offer.who.length && !people.length) return []
  const mine = (id: string) => (one: { people: string[]; says?: Day['says'] }) => one.people.includes(id) && one.says?.[id] !== 'no'
  const hosts: { who?: string; free: Span[]; many: number; last: number; on: Map<string, number> }[] = offer.who.length
    ? people.map((one) => {
      const on = new Map<string, number>(), theirs = visits.filter((each) => each.who === one.id && each.start > now - 30 * DAY)
      for (const day of days) if (isIn(day, one.id)) { const key = dayIn(day.start, zone); on.set(key, (on.get(key) ?? 0) + 1) }
      return { who: one.id, on, many: theirs.length, last: Math.max(0, ...theirs.map((each) => each.at)), free: without(both(open, spans(box, one, open, lo, hi, now)), taken(mine(one.id))) }
    })
    // Nobody and nothing named: the thing itself is taken.
    : [{ on: new Map(), many: 0, last: 0, free: offer.books.length ? open : without(open, taken((day) => day.offer === offer.id || !!byDay.get(day.root ?? '')?.some((one) => one.offer === offer.id))) }]
  const rooms: { book?: string; free: Span[] }[] = offer.books.length ? offer.books.filter((id) => box.one('row', id) && !box.one('row', id)!.bin).map((id) => ({ book: id, free: without(open, taken((day) => !!day.books?.includes(id))) })) : [{ free: open }]
  // Each time counts once, however many come to it.
  const weekOf = (day: string) => dayAfter(day, 1 - weekdayOf(day)), used = new Map<string, Set<string>>(), count = (key: string, id: string) => used.set(key, (used.get(key) ?? new Set()).add(id))
  if (offer.most) for (const one of [...visits, ...held.map((each) => ({ ...each, start: each.held!.at, day: `held ${each.held!.at}` }))]) if (one.offer === offer.id) { const day = dayIn(box.one('day', one.day)?.start ?? one.start, zone); count(day, one.day); count(`week ${weekOf(day)}`, one.day) }
  const may = (day: string) => !offer.most || ((used.get(day)?.size ?? 0) < (offer.most.day ?? Infinity) && (used.get(`week ${weekOf(day)}`)?.size ?? 0) < (offer.most.week ?? Infinity))
  const fits = (free: Span[], at: number) => free.some((one) => one.from <= at && one.until >= at + long), out: Slot[] = []
  for (const span of open) for (let at = span.from; at + long <= span.until; at += step) {
    if (at < first || at <= now || at >= last) continue
    const joins = seats.get(at)
    if (joins) { out.push(joins); continue }
    if (full.has(at)) continue
    const left = offer.seats - (offer.seats > 1 ? heldFor(at) : 0), day = dayIn(at, zone)
    if (left < 1 || !may(day)) continue
    // Whoever has least that day, then lately, then whoever was chosen longest ago.
    const host = hosts.filter((one) => fits(one.free, at)).sort((a, z) => (a.on.get(day) ?? 0) - (z.on.get(day) ?? 0) || a.many - z.many || a.last - z.last)[0], place = host && rooms.find((one) => fits(one.free, at))
    if (host && place) out.push({ at, left, ...(host.who ? { who: host.who } : {}), ...(place.book ? { book: place.book } : {}) })
  }
  return out
}
export const slotAt = (box: Here, offer: Offer, at: number, asked: Asked) => timesFor(box, offer, at, at + 1, asked)[0]
/** The nearest others, in the order of the clock. */
export const nearest = (box: Here, offer: Offer, at: number, asked: Asked, many = 3) => timesFor(box, offer, asked.now, at + 21 * DAY, asked).filter((one) => one.at !== at).sort((a, z) => Math.abs(a.at - at) - Math.abs(z.at - at)).slice(0, many).sort((a, z) => a.at - z.at)
export const mayChange = (offer: Offer | undefined, visit: Visit, now: number) => isLive(visit) && !!offer && visit.start - now >= offer.until * HOUR
/** What can be booked now: switched on, and somebody or something is there for it. */
export const offered = (box: Here) => box.all('offer').filter((one) => one.on && !one.bin).sort((a, z) => a.order - z.order)

/** Several services in one visit: one after the other, by one person who does them all, in a room that is right for all. Nobody does them all: nothing. */
export function together(offer: Offer, more: Offer[]): Offer | undefined {
  if (!more.length) return offer
  const all = [offer, ...more], sum = (of: (one: Offer) => number) => all.reduce((n, one) => n + of(one), 0), meet = (of: (one: Offer) => string[]) => { const some = all.map(of).filter((each) => each.length); return some.length ? some.reduce((a, z) => a.filter((id) => z.includes(id))) : [] }
  const who = meet((one) => one.who), books = meet((one) => one.books), price = all.every((one) => one.price !== undefined) ? sum((one) => one.price!) : undefined, { price: _price, ...rest } = offer
  if ((!who.length && all.some((one) => one.who.length)) || (!books.length && all.some((one) => one.books.length))) return
  return { ...rest, name: all.map((one) => one.name).join(' + '), minutes: sum((one) => one.minutes), ...(price === undefined ? {} : { price }), who, books, seats: 1, gap: Math.max(...all.map((one) => one.gap)), soon: Math.max(...all.map((one) => one.soon)), until: Math.max(...all.map((one) => one.until)), step: offer.step ?? (offer.minutes < 30 ? 15 : 30), ...(all.some((one) => one.asks) ? { asks: true } : {}), ...(all.some((one) => one.deposit) ? { deposit: sum((one) => one.deposit ?? 0) } : {}), questions: all.flatMap((one) => one.questions ?? []) }
}
/** What else can be taken with it now. */
export const addable = (box: Here, offer: Offer): Offer[] => (offer.seats > 1 ? [] : (offer.with ?? []).flatMap((id) => { const one = box.one('offer', id); return one?.on && !one.bin && one.seats < 2 && one.id !== offer.id && together(offer, [one]) ? [one] : [] }))
/** The offer as it is booked: with what they added, when all of that can be had. */
export function chosen(box: Here, offer: Offer, more: string[] = []): Offer | undefined { const can = addable(box, offer), some = [...new Set(more)].map((id) => can.find((one) => one.id === id)); return some.every((one) => !!one) ? together(offer, some as Offer[]) : undefined }
/** What a visit is for, as it was booked, also when an offer was shut since. */
export function offerOf(box: Here, visit: Visit): Offer | undefined { const offer = box.one('offer', visit.offer), more = (visit.more ?? []).flatMap((id) => box.one('offer', id) ?? []); return offer && (together(offer, more) ?? offer) }
/** The same hour on the clock of the house, every so many weeks: each with its time, or without one where somebody else was faster. */
export function runOf(box: Here, offer: Offer, at: number, many: number, asked: Asked): { at: number; slot?: Slot }[] {
  const zone = zoneOf(box), shown = wall(at, zone), first = slotAt(box, offer, at, asked), far = { ...offer, ahead: Math.max(offer.ahead, many * (offer.again ?? 1) * 7 + 7) }
  return Array.from({ length: many }, (_, n) => { const when = fromWall(shown + n * (offer.again ?? 1) * 7 * DAY, zone); if (!n) return { at, slot: first }; const slot = (first?.who && slotAt(box, far, when, { ...asked, who: first.who })) || slotAt(box, far, when, asked); return { at: when, ...(slot ? { slot } : {}) } })
}
