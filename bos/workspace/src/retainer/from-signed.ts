// origin: siso build. One flow from a signed price (`bespoke` or `outside`) to work agreed by the month,
// its bills and the client's onboarding checklist in one step, with a safe way back.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Bill, type Commission, type House, type Letter, type Order, type Round } from '../base/model.ts'
import { dayAfter, dayIn, zoneOf } from '../calendar/times.ts'
import { roundOf } from '../checks/rounds.ts'
import { addBuyer } from '../customers/who.ts'
import { newKey } from '../doors/keys.ts'
import { billFor } from '../order-rules/acts.ts'
import { sumOf } from '../order-rules/order.ts'
import { isOn } from '../own/block.ts'
import { changed, lettersOf } from '../print/letters.ts'
import { billsOf } from '../repeats/acts.ts'
import type { Repeat } from '../repeats/kinds.ts'
import { monthly, nextAfter, spanOf } from '../repeats/terms.ts'
import { fieldFor, wrongTerms } from './acts.ts'
import type { Monthly, MonthlyTerm, MonthlyUnit } from './kinds.ts'

export type SignedSource = { of: 'letter'; id: string } | { of: 'commission'; id: string }
export type StartSignedStop = 'gone' | 'unsigned' | 'state' | 'price' | 'who' | 'lead' | 'day' | 'many'
export type UndoSignedStop = 'gone' | 'who' | 'billed' | 'settled'

export interface StartSignedOptions {
  /** First day of the retainer and billing rhythm (YYYY-MM-DD). Defaults to today in the house zone. */
  from?: string
  unit?: MonthlyUnit
  /** Minutes for hours, count for pieces/visits; ignored (0) for care. */
  many?: number
  word?: string
  rest?: MonthlyTerm['rest']
  more?: number
  notice?: number
  due?: number
  whose?: string
  now?: number
}

export interface StartedFromSigned {
  deal: Monthly
  repeat: Repeat
  bill: Bill | undefined
  already: boolean
}

export interface ResolvedSigned {
  source: SignedSource
  order: Order
  letter?: Letter
  commission?: Commission
  who: string
  row?: string
  email?: string
  phone?: string
  worth: number
  currency: string
  label: string
  signedBy?: string
}

export interface ReadySignedItem extends ResolvedSigned {
  orderId: string
}

const DEFAULT_MANY: Record<MonthlyUnit, number> = { hours: 1200, pieces: 12, visits: 4, care: 0 }

/** Deterministic ids anchored on the priced order so doing this twice happens once, even across letter + commission. */
export const dealIdFor = (orderId: string) => `from-${orderId}`
export const repeatIdFor = (orderId: string) => `from-${orderId}`

function orderIdOf(box: Pick<Box, 'one'>, source: SignedSource): string | undefined {
  if (source.of === 'letter') {
    const letter = box.one('letter', source.id)
    return letter?.on.of === 'order' ? letter.on.id : undefined
  }
  return box.one('commission', source.id)?.order
}

/** Resolves a signed outside letter or agreed bespoke piece to its priced order, or says why it cannot start. */
export function resolveSigned(box: Box, source: SignedSource): ResolvedSigned | StartSignedStop {
  if (source.of === 'letter') {
    const letter = box.one('letter', source.id)
    if (!letter || letter.on.of !== 'order') return 'gone'
    if (!letter.signed || letter.off || !['quote', 'order'].includes(letter.sheet.kind)) return 'unsigned'
    const order = box.one('order', letter.on.id)
    if (!order) return 'gone'
    if (order.state === 'cancelled' || order.back?.length || order.currency !== box.one('house', 'house')?.currency) return 'state'
    if (changed(box, letter)) return 'price'
    const worth = sumOf(order).all
    if (!Number.isSafeInteger(worth) || worth <= 0) return 'price'
    const commission = box.all('commission').find((one) => one.order === order.id)
    const who = (order.who || letter.who || commission?.who || '').trim()
    if (!who) return 'who'
    return {
      source, order, letter, commission, who,
      row: order.row ?? letter.row ?? commission?.row,
      email: letter.email ?? commission?.email,
      phone: commission?.phone,
      worth, currency: order.currency,
      label: letter.sheet.title || order.number,
      signedBy: letter.signed.name,
    }
  }
  const commission = box.one('commission', source.id)
  if (!commission) return 'gone'
  if (commission.state === 'asked' || commission.state === 'off') return 'state'
  if (!commission.order || commission.free) return 'price'
  const order = box.one('order', commission.order)
  if (!order) return 'gone'
  if (order.state === 'cancelled' || order.back?.length || order.currency !== box.one('house', 'house')?.currency) return 'state'
  const worth = sumOf(order).all
  if (!Number.isSafeInteger(worth) || worth <= 0) return 'price'
  const letter = lettersOf(box, 'order', order.id).find((one) => !!one.signed && !one.off && ['quote', 'order'].includes(one.sheet.kind) && !changed(box, one))
  const who = (commission.who || order.who || letter?.who || '').trim()
  if (!who) return 'who'
  return {
    source, order, letter, commission, who,
    row: commission.row ?? order.row ?? letter?.row,
    email: commission.email ?? letter?.email,
    phone: commission.phone,
    worth, currency: order.currency,
    label: commission.title || order.number,
    signedBy: letter?.signed?.name,
  }
}

/** What this signed price has already made, if anything. */
export function startedFor(box: Pick<Box, 'one' | 'all'>, source: SignedSource): Omit<StartedFromSigned, 'already'> | undefined {
  const orderId = orderIdOf(box, source)
  if (!orderId) return undefined
  const deal = box.one('deal', dealIdFor(orderId))
  const repeat = box.one('repeat', repeatIdFor(orderId))
  if (!deal || !repeat) return undefined
  const bill = box.one('bill', `${repeat.id}.${repeat.from}`)
  return { deal, repeat, bill }
}

/** The onboarding round this retainer began with, while it is still there. Its address is the list, then the deal. */
export function onboardingOf(box: Pick<Box, 'one'>, deal: Monthly): { list: string; key: string } | undefined {
  const list = box.one('list', 'onboarding')
  return list && !list.bin && box.one('round', `${list.id}.${deal.id}`) ? { list: list.id, key: deal.id } : undefined
}

/** Signed outside quotes and agreed bespoke pieces that have not yet been turned into a retainer and repeating bill. */
export function readyFromSigned(box: Box): ReadySignedItem[] {
  const seen = new Set<string>(), out: ReadySignedItem[] = []
  const consider = (source: SignedSource) => {
    const resolved = resolveSigned(box, source)
    if (typeof resolved === 'string') return
    if (seen.has(resolved.order.id)) return
    seen.add(resolved.order.id)
    if (occupied(box, resolved.order.id)) return
    out.push({ ...resolved, orderId: resolved.order.id })
  }
  const letters = box.all('letter').filter((one) => !!one.signed && one.on.of === 'order').sort((a, z) => (z.signed?.at ?? z.at) - (a.signed?.at ?? a.at))
  for (const letter of letters) consider({ of: 'letter', id: letter.id })
  const commissions = box.all('commission').filter((one) => !!one.order && !one.free && one.state !== 'asked' && one.state !== 'off').sort((a, z) => z.at - a.at)
  for (const commission of commissions) consider({ of: 'commission', id: commission.id })
  return out
}

// A partial setup or an order already invoiced elsewhere must never be overwritten.
export function occupied(box: Box, id: string) {
  return box.one('deal', dealIdFor(id)) || box.one('repeat', repeatIdFor(id)) ||
    box.all('bill').some(bill => bill.order === id || bill.repeat === repeatIdFor(id))
}

/** A one-off round of the agency's own list. Its address must start with the list id for Checklists to open it. */
function onboarding(box: Box, dealId: string, row: string, at: number): Round | undefined {
  const list = box.one('list', 'onboarding')
  if (!list || list.bin || !list.steps.length) return
  return {
    ...roundOf(list, dayIn(at, zoneOf(box))), id: `${list.id}.${dealId}`,
    on: { of: 'row', id: row }, at,
  }
}

/** A retry can find work kept by a previous undo. Never adopt that round as ours to delete. */
function untouchedOnboarding(box: Box, deal: Monthly) {
  if (!deal.onboarding || !deal.row) return
  const original = onboarding(box, deal.id, deal.row, deal.at)
  if (original?.id === deal.onboarding && same(box.one('round', original.id), original)) return original.id
}

/** Start billing and onboarding together, once per priced order. */
export function startFromSigned(box: Box, source: SignedSource, options: StartSignedOptions = {}): StartedFromSigned | StartSignedStop {
  const me = box.one('person', box.me)
  if (!me || me.left || me.access === 'guest' || me.agent) return 'lead'
  const had = startedFor(box, source)
  if (had) return { ...had, already: true }
  const resolved = resolveSigned(box, source)
  if (typeof resolved === 'string') return resolved
  if (occupied(box, resolved.order.id)) return 'state'

  const house = box.one('house', 'house') as House
  const now = options.now ?? Date.now()
  const today = dayIn(now, zoneOf(box))
  const startDay = options.from ?? today
  const unit: MonthlyUnit = options.unit ?? 'care'
  const many = unit === 'care' ? 0 : (options.many ?? DEFAULT_MANY[unit])
  const notice = options.notice ?? 30
  const every = 'month'
  const due = options.due ?? house.days ?? 14
  const whose = options.whose ?? resolved.order.whose ?? me.id
  if (!Number.isSafeInteger(due) || due < 0 || due > 365) return 'day'
  const lead = box.one('person', whose)
  if (!lead || lead.left || lead.agent || lead.access === 'guest') return 'lead'

  const termInput = {
    from: startDay, unit, many, cents: resolved.worth,
    rest: unit === 'care' ? 'gone' as const : (options.rest ?? 'gone' as const),
    notice,
    ...(unit === 'pieces' && options.word?.trim() ? { word: options.word.trim().slice(0, 30) } : {}),
    ...(unit !== 'care' && options.more !== undefined ? { more: options.more } : {}),
  }
  const termStop = wrongTerms(termInput)
  if (termStop) return termStop === 'money' ? 'price' : termStop === 'many' ? 'many' : 'day'

  const dealId = dealIdFor(resolved.order.id)
  const existingRow = box.one('row', resolved.row) ?? box.one('row', dealId)
  if (existingRow?.bin) return 'who'
  const rowId = existingRow?.id ?? dealId
  const round = isOn(house, 'checks') ? onboarding(box, dealId, rowId, now) : undefined
  const kept = round && box.one('round', round.id)
  if (kept && !same(kept.on, round?.on)) return 'state'
  const repeatId = repeatIdFor(resolved.order.id)
  const billId = `${repeatId}.${startDay}`
  const first = billFor(box, resolved.order)
  const { tax, lines } = first
  const noteParts = [resolved.order.number, resolved.signedBy ? (house.lang === 'vi' ? `Đã ký: ${resolved.signedBy}` : `Signed by ${resolved.signedBy}`) : ''].filter(Boolean)
  const note = noteParts.join(' · ') || undefined

  return box.together(() => {
    if (!existingRow && !addBuyer(box, { name: resolved.who, email: resolved.email, phone: resolved.phone }, rowId)) return 'who'
    fieldFor(box, rowId)
    const deal = box.put('deal', {
      id: dealId, repeat: repeatId, who: resolved.who, row: rowId, whose,
      ...(round && !kept ? { onboarding: round.id } : {}),
      terms: [{ id: newId(), ...termInput, by: me.id, at: now }],
      aside: [], months: [], asks: [], key: newKey(), by: me.id, at: now,
    })
    const draftRepeat: Repeat = {
      id: repeatId, who: resolved.who, row: rowId,
      ...(resolved.email ? { email: resolved.email } : {}),
      lines: lines.map(line => ({ ...line, id: newId() })), tax,
      ...(resolved.order.off ? { off: resolved.order.off } : {}),
      ...(resolved.order.taxIn ? { taxIn: true as const } : {}),
      currency: resolved.currency,
      ...(note ? { note } : {}),
      every, from: startDay, next: nextAfter(startDay, every, startDay),
      due, send: false, state: 'on', steps: [], by: me.id, at: now,
    }
    const repeat = box.put('repeat', {
      ...draftRepeat,
      steps: [{ to: 'on', by: me.id, at: now, month: monthly(draftRepeat) }],
    })
    const bill = box.put('bill', {
      ...first, id: billId, who: resolved.who, row: rowId,
      ...(resolved.email ? { email: resolved.email } : {}), ...(note ? { note } : {}),
      sent: today, due: dayAfter(today, due), repeat: repeatId, span: spanOf(repeat, startDay), at: now,
    })
    if (round && !kept) box.put('round', round)
    return { deal, repeat, bill, already: false }
  })
}

/** Says why the retainer, repeating bill and first bill cannot be taken back, or undefined when undo is safe. */
export function mayUndoFromSigned(box: Pick<Box, 'one' | 'all' | 'me'>, source: SignedSource, now = Date.now()): UndoSignedStop | undefined {
  const started = startedFor(box, source)
  if (!started) return 'gone'
  const me = box.one('person', box.me)
  if (!me || me.left || me.agent || me.access === 'guest' || started.deal.by !== me.id || started.repeat.by !== me.id) return 'who'
  const { bill, deal } = started
  if (!bill || bill.state !== 'draft' || box.all('payment').some(one => one.bill === bill.id || (bill.order && one.order === bill.order))) return 'billed'
  if (deal.open || deal.asks.length || deal.aside.length || deal.ends || deal.crew || deal.terms.length > 1 || deal.months.length || now - deal.at >= 3_600_000) return 'settled'
  if (started.repeat.steps.length >= 2 || billsOf(box, started.repeat.id).some((one) => one.id !== started.bill?.id)) return 'settled'
  return undefined
}

/** Take back the billing setup and only the untouched round created with it. */
export function undoFromSigned(box: Box, source: SignedSource, now = Date.now()): UndoSignedStop | undefined {
  const stop = mayUndoFromSigned(box, source, now)
  if (stop) return stop
  const started = startedFor(box, source)!
  const roundId = untouchedOnboarding(box, started.deal)
  box.together(() => {
    if (roundId) box.drop('round', roundId)
    if (started.bill) box.drop('bill', started.bill.id)
    box.drop('repeat', started.repeat.id)
    box.drop('deal', started.deal.id)
  })
  return undefined
}
