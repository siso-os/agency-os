// origin: siso build. Automatic payment reminders for invoices: before, on, and after the due day, in the owner's words.
// Goes out through `send` with its switches, quiet hours and stop list; stops at once when paid, promised, disputed or muted.
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { newId, type Bill, type BillChaseStep, type ChaseRules, type House, type Lang } from '../base/model.ts'
import { samePhone, sureOf } from '../base/phones.ts'
import { dayKey } from '../fields/values.ts'
import { minor } from '../money/sums.ts'
import { dueOn } from '../order-rules/api.ts'
import { customerKeyOf, onBill, orderThread, tillOf } from '../order-rules/pay.ts'
import { potsOf, wordOf } from './owed.ts'
import { daysFrom } from './way.ts'
import { unevenDebts } from './uneven.ts'

export type BillChase = NonNullable<Bill['chase']>
export type ChaseSent = NonNullable<BillChase['sent']>[number]
export type { BillChaseStep, ChaseRules }
export type ChaseStop = 'paid' | 'promised' | 'disputed' | 'stopped' | 'not-sent'
export interface ChaseItem {
  bill: Bill
  step: BillChaseStep
  /** Unique key per firing (step id, or `${step.id}.r${n}` when repeating). */
  key: string
  days: number
  owes: number
  way: 'email' | 'sms'
  to: string
  head: string
  words: string
  once: string
}
/** After the last step it is written this often again; then a person has to ring. */
export const MOST_AGAIN = 3
/** The name of one reminder in the line: the step, and the sum it speaks of. A sum that changed is another reminder. */
export const chaseName = (bill: string, key: string, owes: number) => `chase.${bill}.${key}.${owes}`
export function readChaseName(bill: string, once: string): { key: string; owes: number } {
  const rest = once.slice(`chase.${bill}.`.length), cut = rest.lastIndexOf('.')
  return { key: rest.slice(0, cut), owes: Number(rest.slice(cut + 1)) }
}

const DEFAULT_STEPS: Record<Lang, BillChaseStep[]> = {
  en: [
    { id: 'before-3', days: -3, words: 'Hello {who}, a friendly note that invoice {number} for {sum} is due on {due}. Thank you, {house}.' },
    { id: 'on-day', days: 0, words: 'Hello {who}, invoice {number} for {sum} is due today ({due}). Thank you, {house}.' },
    { id: 'after-7', days: 7, words: 'Hello {who}, invoice {number} for {sum} was due on {due} and is now overdue. Please let us know when payment will arrive. {house}.' },
    { id: 'after-14', days: 14, words: 'Hello {who}, invoice {number} for {sum} has been due since {due}. Please pay it, or tell us if something is wrong with it. {house}.' },
  ],
  vi: [
    { id: 'before-3', days: -3, words: 'Chào {who}, xin nhắc nhẹ hoá đơn {number} số tiền {sum} sẽ đến hạn vào ngày {due}. Cảm ơn bạn, {house}.' },
    { id: 'on-day', days: 0, words: 'Chào {who}, hoá đơn {number} số tiền {sum} đến hạn thanh toán hôm nay ({due}). Cảm ơn bạn, {house}.' },
    { id: 'after-7', days: 7, words: 'Chào {who}, hoá đơn {number} số tiền {sum} (hạn {due}) đã quá hạn. Nhờ bạn báo giúp khi nào thanh toán. {house}.' },
    { id: 'after-14', days: 14, words: 'Chào {who}, hoá đơn {number} số tiền {sum} đã quá hạn từ ngày {due}. Nhờ bạn thanh toán, hoặc nhắn lại nếu có nhầm lẫn. {house}.' },
  ],
}
export const defaultChase = (lang: Lang = 'en'): ChaseRules => ({
  on: false,
  every: 3,
  repeat: false,
  ways: ['email', 'sms'],
  steps: DEFAULT_STEPS[lang].map((one) => ({ ...one })),
})
/** Ready to send on its own: switched on AND an owner has seen and confirmed the first round. */
export const chaseReady = (house: Pick<House, 'chase'> | undefined): boolean => !!(house?.chase?.on && house.chase.yes)

type Here = Pick<World, 'all' | 'one'>

/** Why no automatic reminder should go out for this bill right now, or null when it may go. */
export function chaseStopReason(world: Here, bill: Bill, today: string): ChaseStop | null {
  if (bill.way !== 'in') return 'not-sent'
  if (bill.state === 'paid') return 'paid'
  if (bill.state !== 'sent') return 'not-sent'
  const till = tillOf(world), pot = till.bill(bill)
  // Of this invoice, not of the whole order: another one of it may still be open.
  if (onBill(till, bill).left <= 0) return 'paid'
  // What they sent us is on its way, or a carrier holds it: nobody is reminded of that.
  if (dueOn(world, bill, today, till).now <= 0) return 'promised'
  if (bill.chase?.off) return 'stopped'
  if (bill.chase?.disputed) return 'disputed'
  const to = customerKeyOf(pot.order ?? bill, orderThread(pot.order)).key
  const calls = world.all('call').filter((one) => one.to === to).sort((a, z) => a.at - z.at)
  const pots = bill.row ? potsOf(world, bill.row, bill.currency, till) : [pot]
  const word = wordOf(calls, pots, pot.owes, today)
  if (word && (word.is === 'waits' || word.is === 'today' || word.is === 'grace')) return 'promised'
  // A customer who disputed or refused payment on a recent call stops automatic chasing until resolved.
  const latest = calls.at(-1)
  if (latest && (latest.owed?.went === 'refused' || latest.owed?.went === 'wrong') && dayKey(latest.at) >= bill.sent) return 'disputed'
  // Respect customer stop list from inbox threads as well (send.ts also checks out_to).
  const dest = reachOf(world, bill)
  if (dest.email && world.all('thread').some((one) => one.stop && one.who.handle?.toLowerCase() === dest.email)) return 'stopped'
  if (dest.phone && world.all('thread').some((one) => one.stop && one.who.phone && samePhone(one.who.phone, dest.phone!))) return 'stopped'
  return null
}

/** Customer's email and phone (from the bill or their customer row). */
function reachOf(world: Here, bill: Bill): { email?: string; phone?: string } {
  const row = bill.row ? world.one('row', bill.row) : undefined
  const table = row ? world.one('table', row.table) : undefined
  const field = (type: 'email' | 'phone') => {
    const one = table?.fields.find((each) => each.type === type && row?.values[each.id])
    return one ? String(row!.values[one.id]).trim() : undefined
  }
  const email = (bill.email?.trim() || field('email'))?.toLowerCase()
  const rawPhone = field('phone'), digits = rawPhone ? sureOf(world as unknown as Box, rawPhone) : undefined
  return { ...(email && email.includes('@') ? { email } : {}), ...(digits ? { phone: `+${digits}` } : {}) }
}

const dayInZone = (at: number, zone = 'UTC'): string => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at)) }
  catch { return dayKey(at) }
}

/** Which reminder step is due for this bill today, respecting `every` spacing, never twice on one day, and never re-sending old steps. */
export function nextChaseStep(rules: ChaseRules, bill: Bill, today: string, zone = 'UTC'): { step: BillChaseStep; key: string; days: number } | null {
  if (!rules.steps.length) return null
  const diff = daysFrom(bill.due, today), sent = bill.chase?.sent ?? [], every = Math.max(1, Math.round(rules.every || 1))
  if (sent.length) {
    if (sent.some((one) => dayInZone(one.at, zone) === today)) return null
    const lastAt = Math.max(...sent.map((one) => one.at))
    if (daysFrom(dayInZone(lastAt, zone), today) < every) return null
  }
  const sorted = [...rules.steps].sort((a, z) => a.days - z.days)
  const sentKeys = new Set(sent.map((one) => one.step))
  const highestSentDays = sent.length ? Math.max(...sent.map((one) => one.days)) : -Infinity
  // Eligible steps whose day has arrived, not yet sent, and strictly newer than anything already sent.
  const eligible = sorted.filter((one) => one.days <= diff && !sentKeys.has(one.id) && one.days > highestSentDays)
  if (eligible.length) {
    // Pick the most timely (latest) step due today so a bill already 10 days late does not burst earlier steps.
    const step = eligible.at(-1)!
    return { step, key: step.id, days: step.days }
  }
  // Optional repeat after the final overdue step every `every` days.
  const lastStep = sorted.at(-1)!
  if (rules.repeat && diff > lastStep.days && sent.length) {
    const repeats = sent.filter((one) => one.step.startsWith(`${lastStep.id}.r`)).length
    if (repeats < MOST_AGAIN) return { step: lastStep, key: `${lastStep.id}.r${repeats + 1}`, days: diff }
  }
  return null
}

/** Fills the owner's template with the bill's live figures. */
export function chaseWords(house: Pick<House, 'name' | 'lang'>, bill: Bill, owes: number, step: BillChaseStep, page?: string): string {
  const sum = minor(owes, bill.currency, undefined, true)
  const said = step.words
    .replaceAll('{who}', bill.who)
    .replaceAll('{number}', bill.number || bill.sent)
    .replaceAll('{sum}', sum)
    .replaceAll('{due}', new Intl.DateTimeFormat(house.lang === 'vi' ? 'vi-VN' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${bill.due}T00:00:00Z`)))
    .replaceAll('{house}', house.name)
  return page ? `${said}\n${page}` : said
}
/** The bill's own page, when it was sent as a letter that is still open: there they read it and pay. */
export function pageOfBill(world: Here, bill: Bill, today: string, link?: (key: string) => string): string | undefined {
  if (!link) return undefined
  const letter = world.all('letter').filter((one) => one.on.of === 'bill' && one.on.id === bill.id && !one.off && !(one.until && one.until < today)).sort((a, z) => z.at - a.at)[0]
  return letter && link(letter.key)
}

/** Every reminder due today. Without `preview`, returns nothing until `house.chase.on` AND `house.chase.yes` are set. */
export function chaseDue(world: Here, today: string, options?: { preview?: boolean; on?: Partial<Record<'email' | 'sms', boolean>>; link?: (key: string) => string }): ChaseItem[] {
  const house = world.one('house', 'house')
  if (!house) return []
  const rules = house.chase ?? (options?.preview ? defaultChase(house.lang) : undefined)
  if (!rules) return []
  if (!options?.preview && (!rules.on || !rules.yes)) return []
  const ways = rules.ways?.length ? rules.ways : (['email', 'sms'] as const)
  const on = options?.on
  const till = tillOf(world), vi = house.lang === 'vi'
  const out: ChaseItem[] = []
  for (const bill of world.all('bill')) {
    if (chaseStopReason(world, bill, today) !== null) continue
    const next = nextChaseStep(rules, bill, today, house.zone)
    if (!next) continue
    const dest = reachOf(world, bill)
    const picked = ways.find((way) => (way === 'email' ? !!dest.email : !!dest.phone) && (!on || on[way] === true))
    if (!picked) continue
    const to = picked === 'email' ? dest.email! : dest.phone!
    const owes = dueOn(world, bill, today, till).now
    const head = vi ? `${house.name}: Nhắc hoá đơn ${bill.number || bill.sent}` : `${house.name}: Reminder for invoice ${bill.number || bill.sent}`
    out.push({
      bill,
      step: next.step,
      key: next.key,
      days: next.days,
      owes,
      way: picked,
      to,
      head,
      words: chaseWords(house, bill, owes, next.step, pageOfBill(world, bill, today, options?.link)),
      once: chaseName(bill.id, next.key, owes),
    })
  }
  // Nobody is reminded of a sum their own payments do not come to.
  const odd = new Set(out.length ? unevenDebts(world, { till, only: new Set(out.map(({ bill }) => bill.id)) }).map((one) => one.id) : [])
  return out.filter(({ bill }) => !odd.has(bill.id) && !odd.has(bill.order ?? '')).sort((a, z) => a.bill.due.localeCompare(z.bill.due) || a.bill.id.localeCompare(z.bill.id))
}

/** Records on the bill that an automatic reminder went out. Idempotent per step key. */
export function recordChaseSent(box: Box, billId: string, sent: Omit<ChaseSent, 'id'>): void {
  const bill = box.one('bill', billId)
  if (!bill) return
  const prev = bill.chase?.sent ?? []
  if (prev.some((one) => one.step === sent.step)) return
  box.patch('bill', billId, { chase: { ...bill.chase, sent: [...prev, { id: newId(), ...sent }] } })
}

/** Mute or unmute automatic reminders on one bill. */
export function setBillChaseOff(box: Box, billId: string, off: boolean): void {
  const bill = box.one('bill', billId)
  if (!bill) return
  const next: BillChase = { ...bill.chase }
  if (off) next.off = { by: box.me, at: Date.now() }
  else delete next.off
  box.patch('bill', billId, { chase: next })
}

/** Mark or clear a dispute on one bill, stopping automatic reminders at once. */
export function setBillDisputed(box: Box, billId: string, disputed: boolean, why?: string): void {
  const bill = box.one('bill', billId)
  if (!bill) return
  const next: BillChase = { ...bill.chase }
  if (disputed) next.disputed = { by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) }
  else delete next.disputed
  box.patch('bill', billId, { chase: next })
}
