// origin: a partner's rules, taken over and set on the box. The next thirteen weeks of money: what customers owe on the day they usually pay, what we owe on
// the day it is due, and what goes out every month. What was promised counts before what is usual; what is late counts for this week. Sales that are still to
// come are not in it, so it says what happens if nothing more is sold. Pure.
import type { World } from '../base/line.ts'
import { payables } from '../cash/payables.ts'
import { debtors } from '../debts/owed.ts'
import { onTheWay, PATIENCE } from '../debts/way.ts'
import { standingIn } from '../order-rules/pay.ts'
import { hoursOf } from '../rota/plan.ts'
import { dayKey } from '../fields/values.ts'
import { dayOn, monthOn, periodOf } from './period.ts'
import type { Pieces } from './statement.ts'
import { insteadIn } from '../money/moved.ts'

export const WEEKS = 13, PAYDAY = 5
/** `usual`: they pay so many days after they were billed. `due`: nobody knows them yet, so the day on the paper. */
export interface Coming { key: string; day: string; cents: number; is: 'invoice' | 'way' | 'buy' | 'bill' | 'usual' | 'wages'; by: 'promise' | 'usual' | 'due' | 'late'; id: string; name: string; number: string }
export interface Week { from: string; until: string; in: number; out: number; ends: number; rows: Coming[] }
export interface Ahead { opening: number; weeks: Week[]; /** The first that ends below nothing, else the lowest. */ tight: number; short: boolean; /** What it takes for granted. */ takes: { habits: number; house?: number; late: number; costs: number; wages: 'paid' | 'plan' | 'none' } }

const middle = (list: number[]) => { const all = [...list].sort((a, z) => a - z); return all[Math.floor((all.length - 1) / 2)] }
const apart = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
const inMonth = (month: string, day: number) => `${month}-${String(Math.min(day, Number(periodOf(month)!.until.slice(8)))).padStart(2, '0')}`

/** Days from the bill to the money, by who pays; and of everybody together. Three times is a habit. */
export function habitsOf(here: Pick<World, 'all' | 'one'>, today: string): { by: Map<string, number>; house?: number } {
  const all = new Map<string, number[]>(), since = dayOn(today, -365), instead = insteadIn(here)
  for (const one of standingIn(here.all('payment'))) {
    const bill = one.bill ? here.one('bill', one.bill) : here.all('bill').find((each) => !!one.order && each.order === one.order && each.way === 'in' && each.state !== 'void'), day = one.on ?? dayKey(one.at)
    // Paid at the counter says nothing of how long somebody takes with a bill.
    if (!bill || instead(one) || one.dir !== 'in' || day < since || (bill.due === bill.sent && day === bill.sent)) continue
    const who = bill.row ?? bill.who; all.set(who, [...(all.get(who) ?? []), Math.max(0, apart(bill.sent, day))])
  }
  const every = [...all.values()].flat(), house = every.length >= 3 ? middle(every) : undefined
  return { by: new Map([...all].flatMap(([who, days]) => (days.length >= 3 ? [[who, middle(days)!] as const] : []))), ...(house === undefined ? {} : { house }) }
}

export function aheadOf(here: World, { pieces, book, costs }: Pick<Pieces, 'pieces' | 'book' | 'costs'>, today: string): Ahead | undefined {
  if (!book.now) return undefined
  const currency = here.one('house', 'house')!.currency, end = dayOn(today, WEEKS * 7 - 1), rows: Coming[] = [], habits = habitsOf(here, today), used = new Set<string>()
  // What is late is taken for the first week: by then it was called for.
  const put = (one: Coming) => { if (one.cents) rows.push(one.day < today ? { ...one, day: today, by: one.by === 'promise' ? 'promise' : 'late' } : one) }
  const ways = onTheWay(here, today)
  for (const { transit, left, who, number } of ways) if (transit.currency === currency) put({ key: `way/${transit.id}`, day: dayOn(transit.on, PATIENCE[transit.how]), cents: left, is: 'way', by: 'usual', id: transit.order ?? transit.bill ?? '', name: who, number })
  for (const one of debtors(here, today, ways)) if (one.currency === currency) {
    let promised = one.word && one.word.is !== 'missed' ? one.word.cents : 0
    for (const piece of one.pieces) {
      const own = habits.by.get(one.row?.id ?? one.name), usual = own ?? habits.house; if (own !== undefined) used.add(one.id)
      const some = Math.min(promised, piece.owes), base = { is: 'invoice' as const, id: piece.id, name: one.name, number: piece.number }; promised -= some
      put({ ...base, key: `promise/${piece.id}`, day: one.word?.on ?? today, cents: some, by: 'promise' })
      // Without a day, and with nothing known of how long they take, it is in no week: a guess would be money on paper only.
      const by = usual === undefined ? piece.due : dayOn(piece.on, usual)
      if (by) put({ ...base, key: `owes/${piece.id}`, day: by, cents: piece.owes - some, by: usual === undefined ? 'due' : 'usual' })
    }
  }
  const bills = new Set<string>()
  for (const one of payables(here, today)) if (one.currency === currency) { if (one.bill) bills.add(`${costs.of(one.bill.heap, one.due ?? today).id} ${(one.due ?? today).slice(0, 7)}`); put({ key: `${one.of}/${one.id}`, day: one.due ?? today, cents: -one.owes, is: one.of, by: 'due', id: one.id, name: one.who, number: one.number }) }

  // What went out in each of the last three months goes on: the middle amount, on the day it usually goes.
  const month = today.slice(0, 7), last = [3, 2, 1].map((back) => monthOn(month, -back)), by = new Map<string, Map<string, { cents: number; day: number }>>(); let regular = 0
  for (const one of pieces) if (one.part === 'spend' && one.cost && one.day.slice(0, 7) >= last[0]!) { const own = by.get(one.cost) ?? new Map<string, { cents: number; day: number }>(), at = one.day.slice(0, 7), had = own.get(at), day = Number(one.day.slice(8)); own.set(at, had ? { cents: had.cents + one.cents, day: Math.min(had.day, day) } : { cents: one.cents, day }); by.set(one.cost, own) }
  const months = Array.from({ length: 5 }, (_, n) => monthOn(month, n))
  for (const [cost, own] of by) {
    const past = last.map((one) => own.get(one)).filter((one) => !!one); if (past.length < 3) continue
    regular += 1; const cents = middle(past.map((one) => one.cents))!, day = middle(past.map((one) => one.day))!
    for (const one of months) { const on = inMonth(one, day); if ((one === month && own.has(one)) || bills.has(`${cost} ${one}`) || on > end) continue; put({ key: `usual/${cost}/${one}`, day: on < today ? today : on, cents, is: 'usual', by: 'usual', id: cost, name: costs.name(cost), number: '' }) }
  }
  // Wages nobody wrote down as paid are read from the plan: the hours of a month, on the pay day of the next.
  const wage = new Map(here.all('wage').map((one) => [one.id, one.cents])), paid = last.every((one) => by.get('wages')?.has(one)), plan = new Map<string, number>()
  if (!paid) for (const one of here.all('duty')) if (one.who && wage.has(one.who)) { const at = dayKey(one.start).slice(0, 7); plan.set(at, (plan.get(at) ?? 0) + hoursOf(one) * wage.get(one.who)!) }
  if (plan.size) { const most = Math.round(Math.max(...plan.values())); for (const one of months) { const on = inMonth(one, PAYDAY); if (on >= today && on <= end) put({ key: `wages/${one}`, day: on, cents: -Math.round(plan.get(monthOn(one, -1)) ?? most), is: 'wages', by: 'usual', id: one, name: '', number: '' }) } }

  let ends = book.now.cash + book.now.bank; const opening = ends
  const weeks = Array.from({ length: WEEKS }, (_, n): Week => {
    const from = dayOn(today, n * 7), until = dayOn(from, 6), own = rows.filter((one) => one.day >= from && one.day <= until).sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : z.cents - a.cents)), sum = (way: 1 | -1) => own.reduce((all, one) => (one.cents * way > 0 ? all + one.cents : all), 0)
    ends += sum(1) + sum(-1); return { from, until, in: sum(1), out: sum(-1), ends, rows: own }
  })
  const below = weeks.findIndex((one) => one.ends < 0), lowest = weeks.reduce((low, one, n) => (one.ends < weeks[low]!.ends ? n : low), 0)
  return { opening, weeks, tight: below < 0 ? lowest : below, short: below >= 0, takes: { habits: used.size, ...(habits.house === undefined ? {} : { house: habits.house }), late: rows.filter((one) => one.by === 'late').length, costs: regular, wages: paid ? 'paid' : plan.size ? 'plan' : 'none' } }
}
