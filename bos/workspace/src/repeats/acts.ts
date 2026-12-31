// origin: siso build. What is done with a bill that repeats: begin it, change it, let it rest, end it, and write the bills whose day has come. A bill gets its name from
// its rhythm and its day, so the same one is never written twice, however often the server looks or how long it slept.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Bill, type House } from '../base/model.ts'
import { dayAfter, dayIn, zoneOf } from '../calendar/times.ts'
import { asSent, lettersOf, send } from '../print/letters.ts'
import { newBill } from '../money/sums.ts'
import { tillOf } from '../order-rules/pay.ts'
import type { Every, Repeat, RepeatStep } from './kinds.ts'
import { priced, differs, isPart, monthly, nextAfter, nextFrom, partOf, shareOf, spanOf } from './terms.ts'

type Lines = Bill['lines']
type World = Pick<Box, 'one' | 'all'>
/** A server that slept for a year writes a year of monthly bills, and no more in one go. */
const MOST = 60
export const todayIn = (box: World, now = Date.now()) => dayIn(now, zoneOf(box as Box))
const fresh = (lines: Lines): Lines => lines.map((one) => ({ ...one, id: newId() }))
const step = (box: Box, one: Repeat, to: RepeatStep['to'], why?: string, now = Date.now(), customer = false): RepeatStep[] => [...one.steps, { to, ...(customer ? { customer: true as const } : {}), by: customer ? '' : box.me, at: Math.max(now, (one.steps.at(-1)?.at ?? 0) + 1), month: to === 'on' || to === 'changed' ? monthly(one) : 0, ...(why?.trim() ? { why: why.trim() } : {}) }]

export interface NewRepeat extends Pick<Repeat, 'who' | 'lines' | 'every' | 'due' | 'send'>, Partial<Pick<Repeat, 'row' | 'email' | 'address' | 'tax' | 'currency' | 'off' | 'taxIn' | 'note' | 'behind' | 'once' | 'until' | 'stopAt'>> {
  /** The day they begin. */ begins: string
  /** The first day of the rhythm, when that is another one: from the 17th, and then on the 1st. */ from?: string
  /** The day the first bill goes out, when the rhythm began before: an invoice that is out already is the first of them. */ next?: string
  /** The days before the rhythm begins are paid for as a part of the time. Otherwise the first bill waits for the first day of the rhythm. */ part?: boolean
}
/** What it will be, before anybody has said yes to it. */
export function planned(box: Box, { begins, from = begins, next, part, ...said }: NewRepeat, now = Date.now()): Repeat {
  const own = box.one('house', 'house')!.currency, early = from > begins && !!part
  return {
    tax: box.all('bill').filter((bill) => bill.way === 'in' && !bill.order && bill.state !== 'draft').sort((a, z) => z.at - a.at)[0]?.tax ?? '0', currency: own, ...said, who: said.who.trim(), id: newId(),
    // A bill for the time that has passed waits until some has.
    from, next: next ?? (said.behind ? (early ? from : nextAfter(from, said.every, from)) : early ? begins : from), ...(early ? { part: { from: begins, until: dayAfter(from, -1) } } : {}), state: 'on', steps: [], by: box.me, at: now,
  }
}
export function writeRepeat(box: Box, said: NewRepeat): Repeat {
  const now = Date.now(), one = planned(box, said, now)
  return box.put('repeat', { ...one, steps: step(box, one, 'on', undefined, now) })
}
/** The same bill again, from the next time on. The one it is made from is the first of them. */
export function repeatBill(box: Box, bill: Bill, every: Every, now = Date.now()): Repeat {
  const today = todayIn(box, now), from = bill.state === 'draft' ? today : bill.sent, next = nextAfter(from, every, from > today ? from : today), mail = bill.email?.trim()
  return box.together(() => {
    const one = writeRepeat(box, {
      who: bill.who, ...(bill.row ? { row: bill.row } : {}), ...(mail ? { email: mail } : {}), ...(bill.address ? { address: bill.address } : {}), lines: fresh(bill.lines), tax: bill.tax, currency: bill.currency, ...(bill.off ? { off: bill.off } : {}), ...(bill.taxIn ? { taxIn: true } : {}),
      every, begins: from, next, due: Math.max(0, Math.round((Date.parse(bill.due) - Date.parse(bill.sent)) / 86_400_000)), send: !!mail,
    })
    box.patch('bill', bill.id, { repeat: one.id })
    return one
  })
}

export type Change = Partial<Pick<Repeat, 'who' | 'row' | 'email' | 'address' | 'lines' | 'tax' | 'off' | 'note' | 'every' | 'next' | 'until' | 'due' | 'send' | 'stopAt' | 'behind' | 'once'>>
/** A change counts from the next bill on. `now`: the rest of the time that is paid for already counts too, as one line on the next bill. */
export function changeRepeat(box: Box, id: string, part: Change & Pick<Repeat, 'proposal'>, { now: soon, words }: { now?: boolean; /** What that line says. */ words?: string } = {}, at = Date.now()): void {
  const was = box.one('repeat', id); if (!was || was.state === 'end') return
  const gap = soon && part.lines ? differs(was, part.lines, todayIn(box, at)) : 0
  // Another day or another rhythm is counted from the next bill: what went out before stays as it was.
  const turns = part.next !== undefined || part.every !== undefined, next = part.next ?? was.next
  const now: Repeat = { ...was, ...part, ...(turns ? { from: next, next, part: undefined } : {}), ...(gap ? { once: [...(part.once ?? was.once ?? []), { id: newId(), words: words ?? '', count: 1, price: gap }] } : {}) }
  const moved = monthly(now) !== monthly(was) && was.state === 'on'
  const { id: _id, by: _by, at: _at, state: _state, steps: _steps, ...rest } = now
  box.patch('repeat', id, { ...rest, ...(moved ? { steps: step(box, now, 'changed', undefined, at) } : {}) })
}
export const restRepeat = (box: Box, id: string, why?: string, at = Date.now(), customer = false) => { const one = box.one('repeat', id); if (one?.state === 'on') box.patch('repeat', id, { state: 'rest', steps: step(box, one, 'rest', why, at, customer) }) }
/** It goes on with the next day of its rhythm. The time it rested is not asked for. */
export function wakeRepeat(box: Box, id: string, at = Date.now(), customer = false) {
  const one = box.one('repeat', id), today = todayIn(box, at)
  if (!one || one.state === 'on') return
  // A pause must not reinstate a skipped bill or turn a part month into a whole one.
  const keep = customer && one.next >= today
  const next = keep ? one.next : nextFrom(one.from, one.every, today)
  if (customer && (one.state !== 'rest' || !one.steps.at(-1)?.customer || (one.until && next > one.until))) return
  box.patch('repeat', id, { state: 'on', next, part: keep ? one.part : undefined, ...(one.until && one.until < today ? { until: undefined } : {}), steps: step(box, one, 'on', undefined, at, customer) })
}
export const endRepeat = (box: Box, id: string, why?: string, at = Date.now(), customer = false) => { const one = box.one('repeat', id); if (one && one.state !== 'end') box.patch('repeat', id, { state: 'end', steps: step(box, one, 'end', why, at, customer) }) }
/** The next one does not go out, the ones after it do. */
export const skipRepeat = (box: Box, id: string) => { const one = box.one('repeat', id); if (one) box.patch('repeat', id, { next: nextAfter(one.from, one.every, one.next), part: undefined }) }

export const billsOf = (box: World, id: string) => box.all('bill').filter((one) => one.repeat === id).sort((a, z) => (z.span?.from ?? z.sent).localeCompare(a.span?.from ?? a.sent) || z.at - a.at)
/** What they had to have paid by now and have not. */
export const lateOf = (box: World, id: string, today = todayIn(box)) => { const till = tillOf(box as Box); return billsOf(box, id).filter((one) => one.state === 'sent' && one.due < today && till.bill(one).owes > 0) }

/** The lines of the bill of that day: the part of the time they had, and what is asked for only once. */
export function linesOn(one: Repeat, day: string): Lines {
  const part = one.part && isPart(one, day) ? shareOf(one, one.part) : undefined
  return fresh([...(part ? partOf(one.lines, part.days, part.of) : one.lines), ...(one.once ?? [])])
}
const said = (house: House, en: string, vi: string) => (house.lang === 'vi' ? vi : en)
const tell = (box: Box, one: Repeat, key: string, words: string, now: number, on?: { of: 'bill' | 'repeat'; id: string }) => {
  const by = box.one('person', one.by), to = by && !by.left && !by.agent ? [by.id] : box.all('person').filter((each) => each.access === 'owner' && !each.agent && !each.left).map((each) => each.id)
  for (const who of to) { const id = `${one.id}.${key}.${who}`; if (!box.one('notice', id)) box.put('notice', { id, to: who, by: one.by, at: now, words, on: on ?? { of: 'repeat', id: one.id } }) }
}
/** One bill, for its day. `mails`: mail can leave by itself. Without it, or without an address, the bill lies ready and somebody is told. */
function writeOne(box: Box, one: Repeat, day: string, { now, mails }: { now: number; mails: boolean }): Bill {
  const id = `${one.id}.${day}`, had = box.one('bill', id); if (had) return had
  const house = box.one('house', 'house')!, today = todayIn(box, now), goes = one.send && mails && !!one.email
  const bill = box.put('bill', newBill(box.all('bill'), 'in', one.currency, one.by, {
    id, who: one.who, ...(one.row ? { row: one.row } : {}), ...(one.email ? { email: one.email } : {}), ...(one.address ? { address: one.address } : {}), lines: linesOn(one, day), tax: one.tax, ...(one.off ? { off: one.off } : {}), ...(one.taxIn ? { taxIn: true } : {}),
    ...(one.note ? { note: one.note } : {}), sent: today, due: dayAfter(today, one.due), repeat: one.id, span: spanOf(one, day), at: now, ...(goes ? asSent(house) : {}),
  }))
  if (goes) send(box, { of: 'bill', id, who: one.who, email: one.email!, ...(one.row ? { row: one.row } : {}), by: one.by }, now)
  else tell(box, one, `ready.${day}`, one.send && !one.email ? said(house, `The bill for ${one.who} is ready, but there is no address to send it to`, `Hoá đơn của ${one.who} đã sẵn sàng nhưng chưa có email để gửi`) : said(house, `The bill for ${one.who} is ready to send`, `Hoá đơn của ${one.who} đã sẵn sàng để gửi`), now, { of: 'bill', id })
  return bill
}
/** Every bill whose day has come. Returns how many were written. */
export function goRound(box: Box, { now = Date.now(), mails = false }: { now?: number; mails?: boolean } = {}): number {
  const today = todayIn(box, now), house = box.one('house', 'house')!
  let many = 0
  for (const { id } of box.all('repeat')) box.quietly(() => {
    for (let n = 0; n < MOST; n += 1) {
      const one = box.one('repeat', id)
      if (!one || one.state !== 'on') return
      if (one.until && one.next > one.until) { box.patch('repeat', id, { state: 'end', steps: step(box, one, 'end', undefined, now) }); tell(box, one, `end.${one.until}`, said(house, `The last bill of ${one.who} has gone out: it was agreed until then`, `Hoá đơn cuối của ${one.who} đã gửi: thoả thuận đến đây là hết`), now); return }
      if (one.next > today) return
      const late = one.stopAt ? lateOf(box, id, today).length : 0
      if (one.stopAt && late >= one.stopAt) { box.patch('repeat', id, { state: 'rest', steps: step(box, one, 'rest', said(house, `${late} bills are not paid`, `${late} hoá đơn chưa trả`), now) }); tell(box, one, `rest.${one.next}`, said(house, `${one.who} has not paid ${late} bills. The next ones wait until you say so`, `${one.who} chưa trả ${late} hoá đơn. Các kỳ sau tạm dừng đến khi bạn cho phép`), now); return }
      writeOne(box, one, one.next, { now, mails })
      box.patch('repeat', id, { next: nextAfter(one.from, one.every, one.next), ...(one.part ? { part: undefined } : {}), ...(one.once ? { once: undefined } : {}) })
      many += 1
    }
  })
  return many
}
/** Its next bill goes out now and not on its day. */
export const billNow = (box: Box, id: string, mails: boolean, now = Date.now()): Bill | undefined => box.together(() => {
  const one = box.one('repeat', id); if (!one || one.state === 'end') return undefined
  const bill = writeOne(box, one, one.next, { now, mails })
  box.patch('repeat', id, { next: nextAfter(one.from, one.every, one.next), part: undefined, once: undefined })
  return bill
})

export interface ByMail { bill: Bill; to: string; link: string }
/** What has to leave by mail: bills this wrote and sent, whose letter is not older than two days and whose money is not here yet. */
export function toMail(box: World, link: (key: string) => string, now = Date.now()): ByMail[] {
  const till = tillOf(box as Box), all: ByMail[] = []
  for (const bill of box.all('bill')) {
    if (!bill.repeat || !bill.span || bill.state !== 'sent' || !bill.email || now - bill.at > 2 * 86_400_000 || till.bill(bill).owes <= 0) continue
    const letter = lettersOf(box as Box, 'bill', bill.id).find((one) => !one.off)
    if (letter) all.push({ bill, to: bill.email, link: link(letter.key) })
  }
  return all
}

/** An old approval button cannot accept a newer request or overwrite a price changed in the meantime. */
export function decidePrice(box: Box, id: string, request: string, yes: boolean) {
  const one = box.one('repeat', id), ask = one?.proposal
  if (!one || !ask || ask.id !== request || ask.answer || one.row !== ask.row || one.state === 'end' || !isOwner(box.one('person', box.me))) return
  if (yes && (one.state !== 'on' || !one.lines.some((line) => line.id === ask.line && line.price === ask.was))) return
  const proposal = { ...ask, answer: { yes, by: box.me, at: Date.now() } }
  changeRepeat(box, id, { proposal, ...(yes ? { lines: priced(one, ask) } : {}) })
}
