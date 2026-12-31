// origin: siso build. What may be done to work agreed by the month, and what may never be: begun, given new terms from a day on, a piece of work that does not count,
// a month sent with the draft of its bill, an answer to something new, an end. Terms and months are only ever added. Pure but for the box it writes in.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Bill, type House, type Person, type Row, type Table } from '../base/model.ts'
import type { Monthly, MonthlyAsk, MonthlyDid, MonthlySent, MonthlyTerm } from './kinds.ts'
import { KEY, newKey } from '../doors/keys.ts'
import { above, isOwner, type World } from '../base/line.ts'
import { inDays, newBill } from '../money/sums.ts'
import { doneOf, makeRow } from '../fields/values.ts'
import { closing, firstOf, lastOf, lastSent, monthAfter, monthOf, sentOf, startOf, tallyOf, termOn, todayOf, type Here } from './deal.ts'
import { linesOf, workFor } from './work.ts'

export type DealStop = 'gone' | 'who' | 'many' | 'money' | 'day' | 'past' | 'unit' | 'sent' | 'early' | 'empty' | 'why' | 'said' | 'over' | 'moved' | 'tasks'
/** Whoever leads it, those above them, the owners; an agent that works for one of these. */
export function leadsDeal(world: World, me: Person | undefined, one: Pick<Monthly, 'whose'>): boolean {
  if (!me || me.left || me.access === 'guest') return false
  if (me.agent) return !!me.boss && leadsDeal(world, world.one('person', me.boss), one)
  return isOwner(me) || me.id === one.whose || above(world, one.whose).some((each) => each.id === me.id)
}

export type Terms = Omit<MonthlyTerm, 'id' | 'by' | 'at'>
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, whole = (n: number, most: number) => Number.isSafeInteger(n) && n >= 0 && n <= most
export function wrongTerms(one: Terms): DealStop | undefined {
  if (!DAY.test(one.from) || Number.isNaN(Date.parse(one.from))) return 'day'
  if (one.unit === 'care' ? one.many !== 0 || one.more !== undefined : !whole(one.many, one.unit === 'hours' ? 600_000 : 10_000) || !one.many) return 'many'
  if (!whole(one.cents, 1e12) || (one.more !== undefined && (!whole(one.more, 1e12) || !one.more))) return 'money'
  return whole(one.notice, 3650) ? undefined : 'day'
}
const termsOf = ({ word, more, ...rest }: Terms, by: string, at: number): MonthlyTerm => ({ id: newId(), ...rest, ...(word?.trim() ? { word: word.trim().slice(0, 30) } : {}), ...(more === undefined ? {} : { more }), by, at })
export function open(box: Box, { who, row, whose, until, ...terms }: Terms & { who: string; row?: string; whose: string; until?: string }, now = Date.now()): DealStop | Monthly {
  const wrong = !who.trim() || !row || !box.one('person', whose) ? 'who' as const : wrongTerms(terms) ?? (until && until < terms.from ? 'day' as const : undefined); if (wrong) return wrong
  let made!: Monthly
  box.together(() => { fieldFor(box, row!); made = box.put('deal', { id: newId(), who: who.trim(), row: row!, whose, terms: [termsOf(terms, box.me, now)], aside: [], months: [], asks: [], ...(until ? { ends: { day: until, by: box.me, at: now } } : {}), key: newKey(), by: box.me, at: now }) })
  return made
}
/** Why these cannot follow the ones before: what is over, and what was sent, stays as it was. */
export function wrongNext(one: Monthly, next: Terms): DealStop | undefined {
  const last = lastSent(one), was = one.terms.at(-1)!
  return wrongTerms(next) ?? (next.from <= was.from || (last && next.from <= lastOf(last)) ? 'past' : one.ends && next.from > one.ends.day ? 'over' : next.unit !== was.unit && !next.from.endsWith('-01') ? 'unit' : undefined)
}
export function newTerms(box: Box, id: string, terms: Terms, now = Date.now()): DealStop | undefined {
  const one = box.one('deal', id); if (!one) return 'gone'
  const wrong = wrongNext(one, terms); if (wrong) return wrong
  box.patch('deal', id, { terms: [...one.terms, termsOf(terms, box.me, now)] })
}
export function leaveOut(box: Box, id: string, item: string, why: string): DealStop | undefined {
  const one = box.one('deal', id); if (!one) return 'gone'
  if (!why.trim()) return 'why'
  if (one.months.some((each) => each.items.includes(item))) return 'sent'
  if (!one.aside.some((each) => each.item === item && !each.back)) box.patch('deal', id, { aside: [...one.aside, { id: newId(), item, why: why.trim().slice(0, 200), by: box.me, at: Date.now() }] })
}
export function takeIn(box: Box, id: string, item: string): void { const one = box.one('deal', id); if (one) box.patch('deal', id, { aside: one.aside.map((each) => (each.item === item && !each.back ? { ...each, back: { by: box.me, at: Date.now() } } : each)) }) }
export function endOn(box: Box, id: string, day: string, why: string): DealStop | undefined {
  const one = box.one('deal', id), last = one && lastSent(one); if (!one) return 'gone'
  if (!DAY.test(day) || day < startOf(one) || (last && day < lastOf(last))) return 'past'
  if (!why.trim()) return 'why'
  box.patch('deal', id, { ends: { day, why: why.trim(), by: box.me, at: Date.now() } })
}
/** The first day it may end on when somebody says so today. */
export const soonestEnd = (one: Monthly, today: string) => { const { notice } = termOn(one, today), at = new Date(`${today}T12:00:00Z`); at.setUTCDate(at.getUTCDate() + notice); return at.toISOString().slice(0, 10) }

// ---- the month

export interface Ready { month: string; figures: Omit<MonthlySent, 'id' | 'by' | 'at' | 'note' | 'bill'>; /** Left out, for it waits for a yes. */ waits: number; early: boolean }
/** A month as it would go to them now: what was agreed to, read as they would read it. */
export function readyMonth(here: Here, one: Monthly, month: string, now: number): Ready | DealStop {
  const last = lastSent(one), today = todayOf(here, now); if (sentOf(one, month) || (last && month <= last)) return 'sent'
  if (month > monthOf(today) || month < monthOf(startOf(one)) || (one.ends && firstOf(month) > one.ends.day)) return 'early'
  const { term } = tallyOf(one, [], month)!, tally = tallyOf(one, workFor(here, one, term.unit, now), month)!, end = closing(tally), good = tally.work.filter((each) => each.is === 'ok' && !each.aside)
  const did = linesOf(good).map(({ words, day, many }): MonthlyDid => ({ words, day, ...(many ? { many } : {}) }))
  return { month, figures: { month, unit: term.unit, base: tally.base, came: tally.came, ...end, cents: tally.cents, items: good.map((each) => each.id).sort(), did }, waits: tally.waits, early: today <= lastOf(month) }
}
export interface BillWords { /** The line of what is agreed. */ base: string; /** The line of what was over. */ extra: string }
/** The draft of its bill: what is agreed for it, and what was over where that is billed. Whoever keeps the money sends it. */
export function billOf(box: Box, one: Monthly, ready: Ready, words: BillWords): Bill {
  const { figures } = ready, house = box.one('house', 'house') as House, line = (say: string, price: number) => ({ id: newId(), words: say, count: 1, price })
  return newBill(box.all('bill'), 'in', house.currency, box.me, { who: one.who, ...(one.row ? { row: one.row } : {}), lines: [...(one.repeat ? [] : [line(words.base, figures.cents)]), ...(figures.extra ? [line(words.extra, figures.extra)] : [])], due: inDays(house.days ?? 14) })
}
/** The month goes to their page as it stands, with the draft of its bill beside it. One act: both, or neither. */
export function sendMonth(box: Box, id: string, month: string, { note, words, shown }: { note?: string; words: BillWords; /** The figures whoever sends it had before them. */ shown?: Ready['figures'] }, now = Date.now()): DealStop | MonthlySent {
  const one = box.one('deal', id); if (!one) return 'gone'
  const ready = readyMonth(box, one, month, now); if (typeof ready === 'string') return ready
  if (shown && !same(shown, ready.figures)) return 'moved'
  const { figures } = ready, bill = (one.repeat ? 0 : figures.cents) + figures.extra > 0 ? billOf(box, one, ready, words) : undefined
  const sent: MonthlySent = { id: newId(), ...figures, ...(note?.trim() ? { note: note.trim().slice(0, 1000) } : {}), ...(bill ? { bill: bill.id } : {}), by: box.me, at: now }
  box.together(() => { if (bill) box.put('bill', bill); box.patch('deal', id, { months: [...one.months, sent], open: true }) })
  return sent
}

// ---- something new

export const waiting = (one: Pick<Monthly, 'asks'>) => one.asks.filter((each) => !each.said)
export const newAsk = (words: string, many: number, by: string, now: number): MonthlyAsk => ({ id: newId(), words: words.trim().slice(0, 1000), many, by, at: now })
function taskTableFor(box: Pick<Box, 'one' | 'all'>, row: string): { theirs: string; table: Table } | undefined {
  const client = box.one('row', row); if (!client || client.bin) return
  const theirs = client.table, all = box.all('table')
  const table = all.find((each) => each.use === 'tasks') ?? all.find((each) => each.id === 'tasks') ?? all.find((each) => !!doneOf(each) && each.id !== theirs)
  if (!table || table.id === theirs || !table.fields[0]) return
  return { theirs, table }
}
/** Which field of the tasks says whose they are; it is made the first time a customer has work by the month. */
export function fieldFor(box: Box, row: string): { table: string; field: string } | undefined {
  const found = taskTableFor(box, row); if (!found) return
  const { theirs, table: tasks } = found
  const had = tasks.fields.find((each) => each.type === 'link' && each.to === theirs); if (had) return { table: tasks.id, field: had.id }
  const id = newId(), name = box.one('house', 'house')?.lang === 'vi' ? 'Khách' : 'Customer'
  box.patch('table', tasks.id, { fields: [...tasks.fields, { id, name, type: 'link', to: theirs }], by: box.me, at: Date.now() }); return { table: tasks.id, field: id }
}
/** A yes makes a task of it, with whoever leads it as the one who does it. */
export function answerAsk(box: Box, id: string, ask: string, yes: boolean, why?: string): DealStop | undefined {
  const one = box.one('deal', id), had = one?.asks.find((each) => each.id === ask); if (!one || !had) return 'gone'
  if (had.said) return 'said'
  if (!yes && !why?.trim()) return 'why'
  if (yes && (!one.row || !taskTableFor(box, one.row))) return 'tasks'
  box.together(() => {
    let row: Row | undefined
    const at = yes && one.row ? fieldFor(box, one.row) : undefined, table = box.one('table', at?.table), name = table?.fields[0], who = table?.fields.find((each) => each.type === 'person')
    if (at && table && name) row = box.put('row', makeRow(box, table, { [name.id]: had.words.split('\n')[0]!.slice(0, 160), [at.field]: [one.row], ...(who ? { [who.id]: [one.whose] } : {}) }))
    box.patch('deal', id, { asks: one.asks.map((each) => (each.id === ask ? { ...each, said: { yes, by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) }, ...(row ? { row: row.id } : {}) } : each)) })
  })
}

// ---- what may be written

const grows = <T,>(was: readonly T[], now: readonly T[], alike: (a: T, z: T) => boolean = same) => now.length >= was.length && was.every((one, n) => alike(one, now[n]!))
/** Why one may not turn from the one into the other. A month that is sent has to be what the server counts at that moment. */
export function wrongDeal(here: World & Here, was: Monthly | null, now: Monthly | null, me: Person, at = Date.now()): 'fixed' | 'name' | 'lead' | 'recount' | 'unfilled' | undefined {
  if (!leadsDeal(here, me, was ?? now!) && !(!was && me.id === now?.by && !me.agent)) return 'lead'
  if (!now) return was!.by === me.id && !was!.months.length && at - was!.at < 3_600_000 ? undefined : 'fixed'
  const added = now.terms.slice(was?.terms.length ?? 0)
  if (!was) return now.by !== me.id || added.some((one) => one.by !== me.id) ? 'name' : now.terms.length !== 1 || wrongTerms(added[0]!) || !now.who.trim() || !now.row || !here.one('person', now.whose) || !KEY.test(now.key) ? 'unfilled' : now.months.length || now.asks.length || now.aside.length ? 'fixed' : undefined
  if ((['by', 'at', 'key', 'row', 'repeat', 'onboarding'] as const).some((key) => !same(was[key], now[key])) || !grows(was.terms, now.terms) || !grows(was.months, now.months)) return 'fixed'
  if (added.length > 1 || (added.length && wrongNext(was, added[0]!))) return 'fixed'
  if (!here.one('person', now.whose) || Object.values(now.crew ?? {}).some((n) => !whole(n, 14))) return 'unfilled'
  if (!grows(was.aside, now.aside, (a, z) => same({ ...a, back: undefined }, { ...z, back: undefined }) && (!a.back || same(a.back, z.back)))) return 'fixed'
  if (!grows(was.asks, now.asks, (a, z) => same({ ...a, said: undefined, row: undefined }, { ...z, said: undefined, row: undefined }) && (!a.said || same(a, z)))) return 'fixed'
  if (now.ends && !same(was.ends, now.ends) && (now.ends.by !== me.id || !DAY.test(now.ends.day) || (lastSent(was) && now.ends.day < lastOf(lastSent(was)!)))) return now.ends.by === me.id ? 'fixed' : 'name'
  const months = now.months.slice(was.months.length)
  const mine = [...added, ...months, ...now.aside.slice(was.aside.length), ...now.asks.slice(was.asks.length), ...now.aside.flatMap((one, n) => (one.back && !was.aside[n]?.back ? [one.back] : [])), ...now.asks.flatMap((one, n) => (one.said && !was.asks[n]?.said ? [one.said] : []))]
  if (mine.some((one) => one.by !== me.id)) return 'name'
  if (months.length > 1) return 'fixed'
  for (const { id: _id, by: _by, at: when, note: _note, bill: _bill, ...figures } of months) { const ready = readyMonth(here, was, figures.month, Math.min(when, at)); if (typeof ready === 'string') return 'fixed'; if (!same(ready.figures, figures)) return 'recount' }
}
/** The month a new one would hold from without cutting one in two. */
export const nextStart = (one: Monthly, today: string) => { const last = lastSent(one), next = firstOf(monthAfter(monthOf(today))), after = last ? firstOf(monthAfter(last)) : ''; return [next, after, firstOf(monthAfter(monthOf(one.terms.at(-1)!.from)))].sort().at(-1)! }
