// origin: siso build. Whom to ring today, and why. Everybody we know is looked at, each reason counts what is kept anyway, and whoever has
// several is rung once, for the heaviest. The list is short on purpose: one that is finished every day is worth more than a complete one.
import { worked, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import { newId, type Call, type Letter, type Paper, type Row, type Table, type Thread } from '../base/model.ts'
import { potsOf, wordOf } from '../debts/owed.ts'
import { awayNow, owedNetInBites } from '../order-rules/index.ts'
import { openBills, tillInBites } from '../order-rules/pay.ts'
import { careOf, isDue } from '../after/care.ts'
import { failures, policyOf, prioritiesInBites } from './priority.ts'
import { answeredBy } from '../inbox/owe.ts'
import { note, tooLong, turnsOf } from '../inbox/threads.ts'
import { mainOf, unheard } from '../customers/how.ts'
import { contactIndex } from '../customers/who.ts'
import { toldOf } from '../customers/stage.ts'
import { isOver, isTheirs } from '../doors/keys.ts'
import { dayAt, dayKey, isDone, list, optionOf } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'

export type { CallPolicy } from './priority.ts'

/** So many in a day. */
export const DOSE = 8
const HOUR = 3_600_000, DAY = 24 * HOUR
/** Nobody answered: they come up again after so long. */
export const SOON = 2 * HOUR
// A queue's rank and its contact frequency are independent. An existing house keeps the previous intervals.
const rank = { waits: 140, again: 130, unhappy: 125, fresh: 115, pending: 110, after: 100, interested: 90, retry: 80,
  word: 76, winBack: 70, off: 70, late: 60, paper: 45, care: 40, still: 30, quiet: 20 }
export type Why = keyof typeof rank
const intervals: Record<Why, number> = {
  unhappy: 0, fresh: 1, retry: 1, waits: 1, again: 1, after: 1, pending: 2, interested: 3, word: 3,
  late: 5, paper: 5, off: 14, still: 14, winBack: 30, care: 30, quiet: 45,
}
type Intervals = Partial<Record<Why, number>>
declare module '../base/kind.ts' { interface HouseFields { callRestDays?: Intervals } }
export interface Due { /** The row or the talk they are. */ id: string; name: string; /** Whom to ask for, where the customer is a company. */ ask?: string; phone?: string; email?: string; row?: Row; thread?: Thread; whose?: string
  why: Why; weight: number; /** Since when. */ at: number; /** Cents, in `currency`. */ amount?: number; currency?: string; /** The invoice, the paper, the stage, or what they wrote. */ thing?: string; /** What they said of it. */ words?: string; /** They usually buy after so many days. */ usual?: number; also: Why[]
  /** The last thing that was said on the phone, and how often nobody answered since. */ last?: Call; missed: number }
type Reason = Pick<Due, 'why' | 'at' | 'amount' | 'currency' | 'thing' | 'words' | 'usual'> & { whose?: string }

const said = (table: Table, row: Row, type: 'phone' | 'email') => { const field = table.fields.find((one) => one.type === type && row.values[one.id]); return field && String(row.values[field.id]) }
const middle = (all: number[]) => [...all].sort((a, z) => a - z)[Math.floor(all.length / 2)] ?? 0
/** What somebody owes and what they promised about it is one matter. */
const matter = (why: string) => (why === 'word' ? 'late' : why)
/** When nobody rings for this again: after a talk about it, or as long as it was put off. A missed call is tried again the same day. */
export function rests(calls: Call[], why: Why, now: number, settings?: Intervals): boolean {
  const requested = settings?.[why]
  const interval = requested !== undefined && Number.isSafeInteger(requested) && requested >= 0 ? requested : intervals[why]
  const today = dayKey(now), last = calls.at(-1)
  if (last?.again && !last.word) return last.again > today
  if (why === 'waits') return false
  if (last?.how === 'later' && (last.again ? last.again > today : dayKey(last.at) === today)) return true
  if (last?.how === 'missed' && now - last.at < SOON) return true
  return calls.some((one) => matter(one.why) === matter(why) && ((one === last && (one.again ?? '') > today) || (one.how === 'spoke' && !one.again && now - one.at < interval * DAY) || (one.how === 'skip' && why !== 'unhappy' && now - one.at < Math.max(30, interval) * DAY)))
}

export const everyDue = (box: Box, now = Date.now()): Due[] => worked(box, `every due ${dayKey(now)}`, () => dueInBites(box, now))
/** Every `yield` is a place where the server lets somebody's save in (`base/bites.ts`). */
function* dueInBites(box: Box, now: number): Bites<Due[]> {
  const rest = box.one('house', 'house')?.callRestDays
  let n = 0
  const heap = new Map<string, Reason[]>(), today = dayKey(now), tables = new Map(box.all('table').map((one) => [one.id, one])), rows = new Map(box.all('row').filter((one) => !one.bin).map((one) => [one.id, one])), threads = box.all('thread'), turns = box.all('turn'), house = box.one('house', 'house')
  const talks = new Map<string, Thread[]>(), calls = new Map<string, Call[]>(), add = (id: string, one: Reason) => heap.set(id, [...(heap.get(id) ?? []), one])
  for (const one of threads) { const id = one.row && rows.has(one.row) ? one.row : one.id; talks.set(id, [...(talks.get(id) ?? []), one]) }
  // Two pages that were found to be one customer: what was said to the one was said to them.
  const home = (id: string): string => { const one = rows.has(id) ? undefined : box.one('row', id); return one?.bin && one.joined ? home(one.joined.to) : id }
  for (const one of [...box.all('call')].sort((a, z) => a.at - z.at)) { const to = home(box.one('thread', one.to)?.row ?? one.to); calls.set(to, [...(calls.get(to) ?? []), one]) }
  const words = nameOf(box), plain = (text: string) => text.replace(/@\[(\w+):([^\]]+)\]/g, (_, of: string, id: string) => words(of, id))

  const owed = new Map<string, { at: number; amount: number; currency: string; numbers: string[]; by: string }>(), bought = new Map<string, number[]>(), lateIn = new Set<string>(), late = new Map<string, number>()
  yield
  const till = yield* tillInBites(box)
  yield
  for (const one of box.all('bill')) {
    if (++n % 500 === 0) yield
    if (one.way !== 'in' || !one.row || !rows.has(one.row) || one.state === 'draft' || one.state === 'void') continue
    bought.set(one.row, [...(bought.get(one.row) ?? []), dayAt(one.sent)])
    if (one.state === 'sent' && one.due < today) { lateIn.add(one.currency); late.set(one.id, n) }
  }
  // How much of it is late is asked of the one rule for what is owed, and never added up here: an order with two late invoices is owed once, a credit is
  // off already, of an order in parts only those count whose day has gone by, and an invoice that is covered is not named. Of two currencies the one that is late the longest is rung for.
  const away = lateIn.size ? awayNow(box, today, till) : undefined
  for (const currency of lateIn) for (const { row, pieces } of (yield* owedNetInBites(box, currency, today, till, away)).customers) {
    if (!row || !rows.has(row)) continue
    const some = pieces.filter((one) => one.of === 'bill' && one.late), bills = [...new Set(some.flatMap((one) => openBills(one.pot).filter((each) => late.has(each.id))))].sort((a, z) => late.get(a.id)! - late.get(z.id)!); if (!bills.length) continue
    const at = Math.min(...bills.map((one) => dayAt(one.due))), had = owed.get(row); if (had && had.at <= at) continue
    owed.set(row, { at, amount: some.reduce((sum, one) => sum + one.owes, 0), currency, numbers: bills.map((one) => one.number), by: bills.at(-1)!.by })
  }
  for (const [id, one] of owed) {
    // Kept or broken is read from what came in since. While the money may still be under way nobody rings for it.
    const log = calls.get(id), word = log?.some((call) => call.word) ? wordOf(log, potsOf(box, id, one.currency, till), one.amount, today) : undefined; if (word?.is === 'grace') continue
    add(id, word?.is === 'missed' ? { why: 'word', at: dayAt(word.on), amount: one.amount, currency: one.currency, thing: one.numbers.join(', '), whose: word.call.by } : { why: 'late', at: one.at, amount: one.amount, currency: one.currency, thing: one.numbers.join(', '), whose: one.by })
  }
  const unsigned = box.all('letter').filter((one) => one.sign && !one.signed && !one.off && !isOver(one, today) && now - one.at > 2 * DAY), unread = (one: Paper | Letter): Reason => ({ why: 'paper', at: one.at, thing: 'sheet' in one ? one.sheet.title : one.title, whose: one.by })
  for (const [id, some] of talks) for (const one of some) {
    const heard = turns.findLast((turn) => turn.thread === one.id && turn.way === 'in')
    if (tooLong(one, house, now) && heard) add(id, { why: 'waits', at: one.since ?? heard.at, thing: plain(heard.words) || undefined })
    const paper = [...Object.values(one.papers ?? {}).filter((each) => !each.yes && now - each.at > 2 * DAY), ...unsigned.filter((each) => isTheirs(each, one))].sort((a, z) => a.at - z.at)[0]
    if (paper) add(id, unread(paper))
  }
  // Somebody who never wrote to us can have a paper too.
  for (const one of unsigned) if (one.row && rows.has(one.row) && !talks.has(one.row)) add(one.row, unread(one))
  for (const one of box.all('visit')) {
    if (one.state !== 'off' || one.gone !== 'them' || one.start < now - 14 * DAY || box.all('visit').some((other) => other.thread === one.thread && (other.state === 'yes' || other.state === 'asked') && other.start > one.start)) continue
    const thread = box.one('thread', one.thread); if (thread) add(thread.row && rows.has(thread.row) ? thread.row : thread.id, { why: 'off', at: one.start, thing: box.one('offer', one.offer)?.name, whose: one.who })
  }
  for (const [id, days] of bought) {
    if (++n % 500 === 0) yield
    const order = [...new Set(days)].sort((a, z) => a - z), gaps = order.slice(1).map((at, n) => at - order[n]!), usual = middle(gaps), since = now - order.at(-1)!
    if (gaps.length >= 2 && usual >= 7 * DAY && since > 1.8 * usual && since < 12 * usual) add(id, { why: 'quiet', at: order.at(-1)!, usual: Math.round(usual / DAY) })
  }
  yield
  const policy = policyOf(box), accounts = contactIndex(box).accounts
  yield
  for (const [id, reason] of yield* prioritiesInBites(box, calls, now)) {
    if (heap.get(id)?.some(one => ['late', 'word', 'quiet', 'unhappy'].includes(one.why))) continue
    add(id, reason)
  }
  yield
  // The care of what they bought is due: a filter, a service.
  for (const one of careOf(box, dayKey(now))) if (isDue(one) && one.row && rows.has(one.row)) add(one.row, { why: 'care', at: dayAt(one.day), thing: `${one.rule.words}, ${one.what}`, ...(one.worth ? { amount: one.worth, currency: box.one('house', 'house')!.currency } : {}) })
  // Whoever was not happy waits until somebody wrote down what came of it.
  for (const one of unheard(box)) if (rows.has(one.row!)) add(one.row!, { why: 'unhappy', at: one.asked!.got!, thing: mainOf(one), ...(one.asked!.words ? { words: one.asked!.words } : {}), ...(one.whose ? { whose: one.whose } : {}) })
  yield
  // A choice is a road only where one of its stops is the good end. What kind of customer somebody is stands still by nature.
  for (const row of rows.values()) {
    if (++n % 500 === 0) yield
    const table = tables.get(row.table), stage = table?.fields.find((one) => one.type === 'choice'), at = stage && optionOf(stage, row.values[stage.id]), quiet = Math.max(row.at, ...(talks.get(row.id) ?? []).map((one) => one.at))
    if (table && at && (at.tone === 'info' || at.tone === 'warn') && !isDone(table, row) && stage.options?.some((one) => one.tone === 'ok') && now - quiet > 14 * DAY && (said(table, row, 'phone') || said(table, row, 'email'))) add(row.id, { why: 'still', at: quiet, thing: at.label })
  }
  for (const [id, some] of calls) { const last = some.at(-1)!; if (last.again && !last.word && last.again <= today) add(id, { why: 'again', at: dayAt(last.again), thing: last.words, whose: last.by }) }

  yield
  const told = toldOf(box), out: Due[] = [], nearBy = new Map<string, Row>()
  for (const row of rows.values()) {
    const table = tables.get(row.table)
    if (!table || !said(table, row, 'phone')) continue
    for (const field of table.fields) if (field.type === 'link') for (const id of list(row.values[field.id])) {
      if (field.to === rows.get(id)?.table && !nearBy.has(id)) nearBy.set(id, row)
    }
  }
  yield
  for (const [id, all] of heap) {
    if (++n % 200 === 0) yield
    const log = calls.get(id) ?? [], left = all.filter((one) => !rests(log, one.why, now, rest)).sort((a, z) => rank[z.why] - rank[a.why] || a.at - z.at), first = left[0]
    if (!first || left.length < all.length && rests(log.filter((one) => one.how !== 'spoke' && one.how !== 'skip'), first.why, now, rest)) continue
    // Whoever said no is left in peace: nothing here brings them back by itself.
    if (told.get(id)?.startsWith('no/') || failures(log) >= policy.attempts) continue
    const row = rows.get(id), table = row && tables.get(row.table), thread = (talks.get(id) ?? []).sort((a, z) => z.at - a.at)[0]
    if (thread?.stop && first.why !== 'late' && first.why !== 'word' && first.why !== 'unhappy') continue
    // Their own number, or that of somebody whose row points at them.
    const near = nearBy.get(id)
    const asks = table?.fields.find((one) => one.type === 'text' && one.id !== 'name' && /person|contact|people|người|liên hệ/i.test(one.name)), holds = table?.fields.find((one) => one.type === 'person')
    const phone = (row && said(table!, row, 'phone')) ?? accounts.get(id)?.find(key => key.kind === 'phone')?.value ?? (near && said(tables.get(near.table)!, near, 'phone')) ?? (thread?.who.phone ? `+${thread.who.phone}` : undefined), email = (row && said(table!, row, 'email')) ?? (near && said(tables.get(near.table)!, near, 'email'))
    const name = row ? rowName(box, id) : thread?.who.name ?? '', ask = (row && asks && String(row.values[asks.id] ?? '')) || (near && rowName(box, near.id)) || (row && thread && thread.who.name !== name ? thread.who.name : undefined)
    const works = (who: string | undefined) => { const one = box.one('person', who); return one && !one.left && !one.agent ? who : undefined }, since = log.findLastIndex((one) => one.how !== 'missed')
    out.push({ ...first, id, name, ask: ask || undefined, phone, email, row, thread, whose: (first.why === 'word' || first.why === 'again' ? works(first.whose) : undefined) ?? works(thread?.whose) ?? works(holds && row ? list(row.values[holds.id])[0] : undefined) ?? works(row?.intake?.seller) ?? works(first.whose), weight: rank[first.why] + Math.min(9, Math.log10(1 + (first.amount ?? 0) / 100) + (now - first.at) / (30 * DAY)), also: [...new Set(left.slice(1).map((one) => one.why))].filter((one) => one !== first.why), last: log.findLast((one) => one.how === 'spoke'), missed: log.length - 1 - since })
  }
  // Whoever did not answer is tried again after everybody else.
  return out.sort((a, z) => rank[z.why] - rank[a.why] ||
    (a.why === 'fresh' ? z.at - a.at : a.why === 'again' || a.why === 'waits' ? a.at - z.at : Number(!!a.missed) - Number(!!z.missed) || z.weight - a.weight) || a.name.localeCompare(z.name))
}
/** Mine, or nobody's. */
export const forMe = (one: Pick<Due, 'whose'>, me: string) => !one.whose || one.whose === me
export interface Today { next: Due[]; /** What was done about somebody today. */ done: Call[]; /** Nobody answered, and it is too soon to try again. */ tries: Call[]; /** So many more would have a reason. */ more: number }
export function todayFor(box: Box, me = box.me, all = false, now = Date.now(), dose = DOSE): Today {
  const due = everyDue(box, now).filter((one) => all || forMe(one, me)), start = dayAt(dayKey(now)), latest = new Map<string, Call>()
  for (const one of [...box.all('call')].sort((a, z) => a.at - z.at)) if (one.at >= start && (all || one.by === me)) latest.set(one.to, one)
  const done = [...latest.values()].filter((one) => one.how !== 'missed'), many = Math.max(0, dose - done.length)
  return { next: due.slice(0, many), done, tries: [...latest.values()].filter((one) => one.how === 'missed' && now - one.at < SOON), more: Math.max(0, due.length - many) }
}
/** How it went. It stands on their row, or in the talk with them, for whoever is next. */
export function rang(box: Box, one: Pick<Due, 'id' | 'name' | 'why' | 'row' | 'thread'>, how: Call['how'], more: Pick<Call, 'words' | 'again' | 'word' | 'owed' | 'stage'> = {}): Call {
  const vi = box.one('house', 'house')?.lang === 'vi', at = Date.now(), again = more.again && new Intl.DateTimeFormat(vi ? 'vi-VN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(dayAt(more.again))
  const says = [more.words?.trim(), again && (more.word ? (vi ? `Hẹn xong trước ${again}.` : `They said it is done by ${again}.`) : vi ? `Gọi lại ${again}.` : `Ring again on ${again}.`)].filter(Boolean).join(' ')
  return box.together(() => {
    if (how === 'spoke') { const line = `${vi ? 'Đã gọi điện' : 'On the phone'}${says ? `: ${says}` : '.'}`; if (one.row) box.put('remark', { id: newId(), on: { of: 'row', id: one.row.id }, by: box.me, at, words: line }); else if (one.thread) note(box, one.thread, line); answeredBy(box, { row: one.row?.id, thread: one.thread?.id }, at) }
    return box.put('call', { id: newId(), to: one.id, name: one.name, why: one.why, how, by: box.me, at, ...more })
  })
}
/** What was last said by either side, for the card. */
export const lastWords = (box: Box, thread: Thread | undefined) => (thread ? turnsOf(box.all('turn'), thread.id).findLast((one) => one.way !== 'note' && one.words) : undefined)
/** The next working day, a week on, and so forth, as days. */
export const inSome = (days: number, now = Date.now()) => dayKey(daysOn(now, days))
