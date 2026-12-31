// origin: a partner's rules, taken over and told again. What everybody is paid for a month: hours by the clock, a fixed sum, a share of what they sold. Nothing is
// kept until somebody proposes a month; an owner agrees only to what still comes to the same when it is counted again, and from then on it stands. What was wrong is
// put right by another run, which pays the difference. Pure: the page counts, and the server counts it over.
import type { PayLine, PayOnce, PayPart, PayRun, PayRunPayment, Share, Shift, Terms, Week } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { DAY, MINUTE, dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../calendar/times.ts'
import { kindOf } from '../customers/who.ts'
import { textIn } from '../goods/list.ts'
import { allocate, collected, later, portion, sourceOwner, stamped } from './commission.ts'
import { isOwner, works, type World } from '../base/line.ts'
import { earnedOf, type Fact } from '../profit/earned.ts'
import { dayKey } from '../fields/values.ts'
import { limitsOf, raises } from '../roles/rights.ts'
import { minutesOf } from '../time/hours.ts'
import { WORKS, paidOffDays } from '../time/allow.ts'
import { mondayOn } from '../rota/plan.ts'
import { paidIn, ratesOf } from './abroad.ts'
import { paidLines, runBalance } from './due.ts'

export { paidLines, runBalance, standsOf, sumDue, type PersonPayBalance, type RunBalance, type Stands } from './due.ts'

type Here = Pick<World, 'all' | 'one'>
/** Half a cent goes up, and for what is given back it goes the same way, so that a return takes back just what its sale gave. */
export const half = (sum: number, by: number) => Math.sign(sum) * Math.floor((Math.abs(sum) * 2 + by) / (by * 2))
export const shareOf = (base: number, bps: number) => portion(base, bps, 10_000)
export const lastDay = (month: string) => dayAfter(`${month}-01`, new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate() - 1)
export const monthOf = (day: string) => day.slice(0, 7)

// ---- a share of what was sold

/** One line that was sold, as a rule sees it. `day` is when it counts. */
export interface Sold { invoice?: boolean; day: string; who: string; channel: string; group: string; kind: string; net: number; earned?: number }
const reach = (one: Share) => [one.invoice ? 'invoice' : '*', one.who, one.channel, one.group, one.kind].map((each) => each ?? '*').join('|')
const near = (one: Share) => (one.invoice ? 16 : 0) + (one.who ? 8 : 0) + (one.group ? 4 : 0) + (one.kind ? 2 : 0) + (one.channel ? 1 : 0)
const dimensions = ['who', 'channel', 'group', 'kind'] as const
export function ruleFor(rules: readonly Share[], sold: Sold): Share | undefined {
  return standing(rules, sold.day).find(rule => (!rule.invoice || sold.invoice) &&
    dimensions.every(key => !rule[key] || rule[key] === sold[key]))
}

function revision(a: Share, b: Share) {
  if (a.from !== b.from) return a.from > b.from ? 1 : -1
  return a.at - b.at || (a.id === b.id ? 0 : a.id > b.id ? 1 : -1)
}
export function standing(rules: readonly Share[], day: string): Share[] {
  const scopes = new Map<string, Share>()
  for (const rule of rules) {
    if (rule.from > day) continue
    const key = reach(rule), previous = scopes.get(key)
    // A cancellation supersedes the rate that used to apply to this scope.
    if (!previous || revision(rule, previous) > 0) scopes.set(key, rule)
  }
  const active = Array.from(scopes.values()).filter(rule => rule.bps !== undefined)
  return active.sort((a, b) => near(b) - near(a) || (a.id > b.id ? -1 : 1))
}
export function bpsFor(rule: Share, base: number) {
  let threshold = -1, rate = rule.bps ?? 0
  for (const tier of rule.steps ?? []) {
    if (tier.over > threshold && tier.over <= base) { threshold = tier.over; rate = tier.bps }
  }
  return rate
}

export interface Part extends Fact { split?: PayPart['split']; trial?: number; counts: string; share: Share; bps: number; base: number; cents: number; group: string; kind: string; /** On profit, and nobody knows what it cost. */ unknown?: boolean }
/** Every line somebody earns a share of. What came back takes its share back on the day it came, at what its own sale was paid. A share that was set for one week
 *  of somebody takes the place of every rule for what they sold in it. */
export function sharesOf(here: Here, rules: readonly Share[] = here.all('share'), weeks: readonly Week[] = here.all('week'), now = Date.now()): Part[] {
  const set = new Map(weeks.flatMap((one) => (one.bps === undefined ? [] : [[one.id, one] as const])))
  if (!set.size && !rules.some((one) => one.bps !== undefined)) return []
  const { facts } = earnedOf(here, { costs: rules.some((one) => one.earned) }), today = dayIn(now,zoneOf(here)), paid = collected(here,today), marked = stamped(here,today), house = here.one('house', 'house'), first = new Map(facts.filter((one) => !one.back).map((one) => [`${one.of} ${one.id} ${one.line}`, one])), kinds = new Map<string, string>(), groups = new Map<string, string>()
  const groupOf = (row: string | undefined) => { if (!row) return ''; let had = groups.get(row); if (had === undefined) { const one = here.one('row', row), table = one && here.one('table', one.table); had = (one && table?.sell?.group ? textIn(table, one, table.sell.group) : table?.name) ?? ''; groups.set(row, had) } return had }
  const buyer = (row: string | undefined): string => { if (!row) return ''; let had = kinds.get(row); if (had === undefined) { const one = here.one('row', row), table = one && here.one('table', one.table); had = (one && table && kindOf(table, one)?.id) || ''; kinds.set(row, had) } return had }
  const worth = (one: Fact, by: Share) => (by.earned ? Math.sign(one.net) * Math.max(0, Math.sign(one.net) * (one.net - (one.cost ?? one.net))) : one.net)
  const returned = new Map<string,number>(), starts = new Map<string,string>()
  for (const rule of rules) if (rule.bps !== undefined) {
    const key = reach(rule), start = starts.get(key)
    if (!start || rule.from < start) starts.set(key,rule.from)
  }
  return facts.flatMap((one): Part[] => {
    if (!one.seller || !house) return []
    const key = `${one.of} ${one.id} ${one.line}`, sale = one.back ? first.get(key) : one
    const order = one.of === 'order' ? here.one('order',one.id) : undefined, bill = one.of === 'bill' ? here.one('bill',one.id) : undefined
    const banked = order ? paid(order) : bill ? paid(bill) : undefined, receipt = banked ?? (bill && marked(bill))
    if (!sale || !receipt) return []
    const began = later(sale.day,receipt), group = groupOf(sale.row), kind = buyer(order?.row ?? bill?.row)
    const rule = ruleFor(rules,{ invoice: !!bill, day:sale.day, who:one.seller, channel:sale.channel, group, kind, net:sale.net })
    if (!banked && rule?.invoice) return []
    const seller = rule?.recipient ?? one.seller
    const week = set.size ? set.get(`${seller} ${mondayOn(began)}`) : undefined, share = week ? ownShare(week,rule) : rule
    if (!share) return []
    const whole = worth(sale,share), bps = bpsFor(share,whole), base = worth(one,share), unknown = !!share.earned && (sale.cost === undefined || !!sale.blind)
    const total = shareOf(whole,bps), units = Math.round(sale.n * 1000)
    // Return exactly the original recipients' shares, even across multiple fractional returns.
    const prior = returned.get(key) ?? 0, next = Math.min(units,prior + Math.round(-one.n * 1000))
    if (one.back) returned.set(key,next)
    const before = one.back && units ? -portion(total,prior,units) : 0, after = one.back && units ? -portion(total,next,units) : total
    const partner = rule && sourceOwner(here,rule,order,bill), from = rule && starts.get(reach(rule))
    return allocate(rule ?? share,from ?? share.from,began,seller,partner,before,after).map(split =>
      ({ ...one, counts: one.back ? later(one.day,began) : began, share, bps, base, group, kind, ...split, ...(unknown ? { unknown:true } : {}) }))
  })
}
/** The share of one week, on what the rule it replaces was on. */
const FOR_WEEK = 'week '
const ownShare = (week: Week, rule: Share | undefined): Share => ({ id: `${FOR_WEEK}${week.id}`, from: week.monday, who: week.who, bps: week.bps!, ...(rule?.earned ? { earned: true as const } : {}), by: week.by ?? week.who, at: week.at })

// ---- a stretch of days: a month, or a week

/** What wants a look before a month is proposed. */
export type Look = { is: 'none' | 'clock'; who: string } | { is: 'week'; who: string; monday: string; minutes: number } | { is: 'cost'; many: number } | { is: 'rate'; who: string; currency: string } | { is: 'moved'; who: string; monday: string }
export type LookKind = Look['is']
export interface LookGroup { id: string; is: LookKind; many: number; grouped: boolean; who: string[]; first: Look }
export const LOOK_LIMIT = 5
const LOOK_RANK: Record<LookKind, number> = { rate: 0, none: 1, cost: 2, moved: 3, week: 4, clock: 5 }
/** Groups more than two looks of the same kind into one line, sorted with wrong money and unagreed weeks first and running clocks last. */
export function lookGroups(all: readonly Look[]): LookGroup[] {
  const out: LookGroup[] = []
  const byKind = new Map<LookKind, Look[]>()
  for (const one of all) {
    const list = byKind.get(one.is)
    if (list) list.push(one)
    else byKind.set(one.is, [one])
  }
  const order: LookKind[] = ['rate', 'none', 'cost', 'moved', 'week', 'clock']
  for (const kind of order) {
    const items = byKind.get(kind)
    if (!items?.length) continue
    if (kind === 'cost') {
      const first = items[0] as Extract<Look, { is: 'cost' }>
      out.push({ id: 'cost', is: 'cost', many: first.many, grouped: false, who: [], first })
      continue
    }
    if (kind === 'week') {
      const perPerson = new Map<string, { count: number; first: Extract<Look, { is: 'week' }> }>()
      for (const one of items as Extract<Look, { is: 'week' }>[]) {
        const had = perPerson.get(one.who)
        if (had) had.count += 1
        else perPerson.set(one.who, { count: 1, first: one })
      }
      const entries = [...perPerson.entries()]
      if (entries.length > 2) {
        out.push({ id: 'g-week', is: 'week', many: entries.length, grouped: true, who: entries.map(([who]) => who), first: entries[0]![1].first })
      } else {
        for (const [who, { count, first }] of entries) out.push({ id: `w ${who}`, is: 'week', many: count, grouped: false, who: [who], first })
      }
      continue
    }
    const typed = items as (Extract<Look, { is: 'rate' | 'none' | 'moved' | 'clock' }>)[]
    if (typed.length > 2) {
      const who = [...new Set(typed.map((one) => one.who))]
      out.push({ id: `g-${kind}`, is: kind, many: typed.length, grouped: true, who, first: typed[0]! })
    } else {
      for (const one of typed) {
        const id = one.is === 'moved' ? `m ${one.who} ${one.monday}` : `${one.is[0]} ${one.who}`
        out.push({ id, is: kind, many: 1, grouped: false, who: [one.who], first: one })
      }
    }
  }
  return out.sort((a, z) => LOOK_RANK[a.is] - LOOK_RANK[z.is])
}
/** Caps the visible looks to five unless expanded, returning how many remain hidden. */
export function visibleLooks(groups: readonly LookGroup[], expanded: boolean): { shown: readonly LookGroup[]; more: number } {
  return expanded || groups.length <= LOOK_LIMIT ? { shown: groups, more: 0 } : { shown: groups.slice(0, LOOK_LIMIT), more: groups.length - LOOK_LIMIT }
}
export interface Count { month: string; n: number; lines: PayLine[]; looks: Look[] }
export const runsOf = (here: Here, month: string) => here.all('payrun').filter((one) => one.month === month).sort((a, z) => a.n - z.n)
export const agreedIn = (here: Here, month: string) => runsOf(here, month).filter((one) => one.state === 'yes')
/** What went out in the press that ended it. */
export const paidAt = (run: Pick<PayRun, 'id' | 'lines' | 'paid' | 'payments'>) => (run.paid ? paidLines(run).filter((one) => one.at === run.paid!.at && one.cents > 0) : [])
/** The agreed ones the last press paid: they carry the same moment. None where somebody wrote a line after it, which is put right for each person by itself. */
export function paidLast(agreed: readonly PayRun[]): PayRun[] {
  const paid = agreed.filter((one) => one.paid), at = Math.max(...paid.map((one) => one.paid!.at)), last = paid.filter((one) => one.paid!.at === at)
  return last.every((one) => !one.payments?.length || one.payments.at(-1)!.at === at) ? last : []
}
/** The last month that was agreed: no rule about shares begins in it or before it. */
export const lastAgreed = (here: Here) => here.all('payrun').reduce((most, one) => (one.state === 'yes' && one.month > most ? one.month : most), '')
export const openFrom = (here: Here) => { const last = lastAgreed(here); return last ? dayAfter(lastDay(last)) : '' }
export const termsOf = (here: Here, who: string): Terms[] => here.all('terms').filter((one) => one.who === who).sort((a, z) => (a.from < z.from ? -1 : a.from > z.from ? 1 : a.at - z.at))
/** What holds for somebody on a day. */
export const termsOn = (here: Here, who: string, day: string) => termsOf(here, who).findLast((one) => one.from <= day)

/** A stretch of days cut where somebody's terms change: the first and the last day of each piece. A piece begins with them and ends when they leave. */
export interface Piece { terms: Terms; from: string; until: string }
export function pieces(here: Here, who: string, first: string, last: string): Piece[] {
  const person = here.one('person', who), zone = zoneOf(here), since = /^\d{4}-\d{2}-\d{2}/.exec(person?.since ?? '')?.[0], left = person?.left ? dayIn(person.left, zone) : undefined, begin = later(first, since ?? ''), end = left && left < last ? left : last, all = termsOf(here, who)
  return all.flatMap((terms, n) => { const next = all[n + 1], from = later(terms.from, begin), stop = next && next.from <= end ? dayAfter(next.from, -1) : end; return from <= stop ? without([{ terms, from, until: stop }], person?.gaps ?? []) : [] })
}
/** Without the days somebody was gone before they came back. */
const without = <T extends { from: string; until: string }>(all: T[], gaps: readonly { from: string; until: string }[]): T[] => gaps.reduce((some, gap) => some.flatMap((one) => (gap.until < one.from || gap.from > one.until ? [one] : [...(one.from < gap.from ? [{ ...one, until: dayAfter(gap.from, -1) }] : []), ...(one.until > gap.until ? [{ ...one, from: dayAfter(gap.until) }] : [])])), all)
const daysIn = (from: string, until: string) => Math.round((wallOf(until) - wallOf(from)) / DAY) + 1

/** Their shifts as they count: one that is long and has no break written down loses the break they agreed to. */
export function rested(here: Here, who: string, shifts: Shift[]): Shift[] {
  const all = termsOf(here, who), zone = zoneOf(here); if (!all.some((one) => one.pause)) return shifts
  return shifts.map((one) => { if (one.rest !== undefined || one.end === undefined) return one; const day = dayIn(one.start, zone), pause = all.findLast((each) => each.from <= day)?.pause; return pause && (one.end - one.start) / MINUTE > pause.over ? { ...one, rest: pause.takes } : one })
}
const hundredths = (minutes: number) => half(minutes * 100, 60)
/** What the clock and a fixed sum give, piece by piece. `shifts`: all of theirs that ended, for the hours past the usual ones are counted from the Monday on. */
export function worked(here: Here, who: string, own: readonly Piece[], shifts: Shift[], now: number): PayPart[] {
  const zone = zoneOf(here), moment = (day: string) => fromWall(wallOf(day), zone), counts = rested(here, who, shifts)
  return own.flatMap(({ terms: agreed, from, until }): PayPart[] => {
    // Nobody said what an hour is worth: the hours stand there, and they are worth nothing yet.
    const terms = Number.isFinite(agreed.cents) ? agreed : { ...agreed, cents: 0 }
    if (terms.is === 'hour') {
      const start = moment(from), stop = moment(dayAfter(until)), all = Math.max(0, minutesOf(counts, start, stop, now)), off = minutesOf(shifts, start, stop, now) - all
      let past = 0
      if (terms.over) for (let monday = mondayOn(from); monday <= until; monday = dayAfter(monday, 7)) { const begin = moment(monday), beyond = (at: number) => Math.max(0, minutesOf(counts, begin, at, now) - terms.over!.after * 60); past += beyond(Math.min(stop, moment(dayAfter(monday, 7)))) - beyond(Math.max(start, begin)) }
      const more = hundredths(Math.min(all, past)), n = hundredths(all) - more
      const workedDays = new Set(counts.filter((s) => s.end !== undefined && s.start < stop && s.end > start).map((s) => dayIn(s.start, zone)))
      const house = here.one('house', 'house'), person = here.one('person', who)
      const paidOff = paidOffDays(here, who, from, until, workedDays)
      const workCount = Math.max(1, (house?.work?.days ?? WORKS).length), dayHours = (person?.hours ?? 40) / workCount
      const offHundredths = Math.round(paidOff.paidDays * dayHours * 100)
      const offPart: PayPart[] = offHundredths > 0 && terms.cents > 0 ? [{ is: 'off', n: offHundredths, rate: terms.cents, cents: half(offHundredths * terms.cents, 100) }] : []
      return [...(n ? [{ is: 'hours' as const, n, rate: terms.cents, cents: half(n * terms.cents, 100), ...(off ? { off } : {}) }] : []), ...(more ? [{ is: 'over' as const, n: more, rate: terms.cents, bps: terms.over!.bps, cents: half(more * terms.cents * terms.over!.bps, 1_000_000) }] : []), ...offPart]
    }
    if (terms.is !== 'month' || !terms.cents) return []
    const parts: PayPart[] = []
    for (let day = from; day <= until; day = dayAfter(lastDay(monthOf(day)))) { const end = lastDay(monthOf(day)), n = daysIn(day, end < until ? end : until), of = Number(end.slice(8)); parts.push({ is: 'month', rate: terms.cents, ...(n < of ? { n, of } : {}), cents: half(terms.cents * n, of) }) }
    return parts
  })
}
/** Lines that were sold, put together by the rule they came under. */
export function heaped(sold: readonly Part[]): PayPart[] {
  const heaps = new Map<string, PayPart>()
  for (const { share, bps, base, cents, back, kind, split, trial } of sold) {
    const key = `${back ? 'back' : 'share'} ${share.id} ${bps} ${split?.role ?? ''} ${split?.percent ?? ''} ${trial !== undefined}`, had = heaps.get(key)
    if (had) { had.base! += base; had.cents += cents; had.many! += 1; if (trial !== undefined) had.trial! += trial }
    else heaps.set(key, { is: back ? 'back' : 'share', share: share.id, bps, base, cents, many: 1,
      ...(share.channel ? { channel:share.channel } : {}), ...(share.group ? { group:share.group } : {}), ...(share.kind ? { kind } : {}),
      ...(split ? { split } : {}), ...(trial !== undefined ? { trial } : {}), ...(share.earned ? { earned:true } : {}) })
  }
  return [...heaps.entries()].sort(([a], [z]) => (a < z ? 1 : -1)).map(([, one]) => one)
}
/** The Sunday of a week: what is put on or taken off in it belongs to the month of that day. */
export const sundayOf = (week: Pick<Week, 'monday'>) => dayAfter(week.monday, 6)

/** The pay of a month, counted from what stands there now. `once`: what somebody added for this month that is not agreed yet. */
export function countMonth(here: Here, month: string, once: readonly PayOnce[] = [], now = Date.now()): Count {
  const zone = zoneOf(here), agreed = agreedIn(here, month), weeks = here.all('week'), all = [...agreed.flatMap((one) => one.once), ...weeks.flatMap((one) => (one.once && monthOf(sundayOf(one)) === month ? one.once : [])), ...once], shifts = here.all('shift'), looks: Look[] = [], start = `${month}-01`, end = lastDay(month), moment = (day: string) => fromWall(wallOf(day), zone)
  const sold = new Map<string, Part[]>(); let blind = 0
  for (const one of sharesOf(here,here.all('share'),weeks,now)) if (one.counts >= start && one.counts <= end) { if (one.unknown) blind++; const had = sold.get(one.seller); if (had) had.push(one); else sold.set(one.seller, [one]) }
  const before = new Map<string, number>(); for (const run of agreed) for (const one of run.lines) before.set(one.who, (before.get(one.who) ?? 0) + one.due)
  const byWeek = new Map<string, number>()
  for (const one of weeks) {
    const cents = one.payments?.length ? one.payments.reduce((n, p) => n + (p.of[month] ?? 0), 0) : one.paid?.of[month]
    if (cents) byWeek.set(one.who, (byWeek.get(one.who) ?? 0) + cents)
  }
  // An agreed sale claim goes onto the first pay that is agreed after it: once, in the house's money, under its own reference.
  const elsewhere = new Set(here.all('payrun').filter((run) => run.state === 'yes' && run.month !== month).flatMap((run) => run.lines.flatMap((line) => line.parts.flatMap((part) => part.claim ?? [])))), house = here.one('house', 'house')
  const claimed = here.all('saleclaim').filter((one) => one.state === 'approved' && one.currency === house?.currency && one.yes!.at < moment(dayAfter(end)) && !elsewhere.has(one.id))
  const lines = here.all('person').filter((one) => !one.agent && one.access !== 'guest').flatMap((person): PayLine[] => {
    const own = pieces(here, person.id, start, end), his = shifts.filter((one) => one.who === person.id), mine = his.filter((one) => one.start < moment(dayAfter(end)) && (one.end ?? now) > moment(start)), ended = mine.filter((one) => one.end !== undefined)
    const parts: PayPart[] = worked(here, person.id, own, his.filter((one) => one.end !== undefined), now)
    for (const one of own.at(-1)?.terms.always ?? []) parts.push({ is: 'always', words: one.words, cents: one.cents })
    parts.push(...heaped(sold.get(person.id) ?? []))
    for (const one of all) if (one.who === person.id) parts.push({ is: 'once', words: one.words, cents: one.cents })
    for (const one of claimed) if (one.by === person.id) parts.push({ is: 'once', words: `${house?.lang === 'vi' ? 'Đơn bán ngoài' : 'Sale claim'} ${one.ref}`, cents: one.amount, claim: one.id })
    const hourly = own.some((one) => one.terms.is === 'hour')
    if (hourly && mine.some((one) => one.end === undefined)) looks.push({ is: 'clock', who: person.id })
    if (hourly) for (const key of new Set(ended.map((one) => mondayOn(dayIn(one.start, zone))))) { const monday = moment(key), weekEnd = moment(dayAfter(key, 7)), week = here.one('week', `${person.id} ${key}`); if (weekEnd <= now && week?.state !== 'yes') looks.push({ is: 'week', who: person.id, monday: key, minutes: minutesOf(ended, Math.max(monday, moment(start)), Math.min(weekEnd, moment(dayAfter(end))), now) }) }
    for (const one of weeks) if (one.who === person.id && one.state === 'yes' && one.monday <= end && sundayOf(one) >= start && one.minutes !== minutesIn7(his, one.monday, moment, now)) looks.push({ is: 'moved', who: person.id, monday: one.monday })
    if (works(person) && !isOwner(person) && !own.length) looks.push({ is: 'none', who: person.id })
    const sum = parts.reduce((n, one) => n + one.cents, 0), had = before.get(person.id) ?? 0, gone = byWeek.get(person.id) ?? 0, due = sum - had - gone, money = own.at(-1)?.terms.in, there = paidIn({ ...here.one('house', 'house')!, rates: ratesOf(here) }, money, due, end)
    if (money && money !== here.one('house', 'house')?.currency && !there) looks.push({ is: 'rate', who: person.id, currency: money })
    return parts.length || had || gone ? [{ who: person.id, parts, sum, before: had, ...(gone ? { weeks: gone } : {}), due, ...(there ? { in: there } : {}) }] : []
  })
  if (blind) looks.push({ is: 'cost', many: blind })
  return { month, n: agreed.length + 1, lines, looks }
}
/** The minutes of a week, day by day, Monday first; what was on the clock, before anything is taken off. */
export const daysOf = (shifts: Shift[], monday: string, moment: (day: string) => number, now: number) => Array.from({ length: 7 }, (_, n) => minutesOf(shifts, moment(dayAfter(monday, n)), moment(dayAfter(monday, n + 1)), now))
const minutesIn7 = (shifts: Shift[], monday: string, moment: (day: string) => number, now: number) => daysOf(shifts, monday, moment, now).reduce((n, one) => n + one, 0)

export type Wrong = 'early' | 'nobody' | 'same' | 'why' | 'own' | 'owner' | 'state' | 'moved' | 'over' | 'amount' | 'under' | 'role' | 'raced'

/** Check whether appending one payment, advance, correction or refund line to a pay run is allowed. */
export function wrongRunPayment(run: Pick<PayRun, 'id' | 'state' | 'lines' | 'paid' | 'payments'>, line: PayRunPayment): Wrong | 'fixed' | undefined {
  if (run.state !== 'yes') return 'state'
  if (!Number.isSafeInteger(line.cents) || line.cents === 0) return 'amount'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(line.on)) return 'fixed'
  const bal = runBalance(run).byPerson.get(line.who)
  if (!bal) return 'fixed'
  if (line.kind === 'advance' || line.kind === 'part') {
    if (line.cents < 0) return 'amount'
    if (line.cents > bal.left) return 'over'
    return undefined
  }
  if (!line.note?.trim()) return 'why'
  if (line.kind === 'refund') {
    if (line.cents > 0) return 'amount'
    if (Math.abs(line.cents) > bal.paid) return 'under'
    return undefined
  }
  if (bal.paid + line.cents < 0) return 'under'
  if (line.cents > 0 && line.cents > bal.left) return 'over'
  return undefined
}
/** Why this month cannot be proposed as it stands. */
export function wrongAsk(here: Here, count: Count, why: string | undefined, today: string, own?: string): Wrong | undefined {
  if (count.month > monthOf(today)) return 'early'
  if (!count.lines.length) return 'nobody'
  if (runsOf(here, count.month).some((one) => one.state === 'asked' && one.id !== own)) return 'state'
  if (count.n > 1) return count.lines.every((one) => !one.due) ? 'same' : why?.trim() ? undefined : 'why'
}
/** An owner agrees, and never to what they proposed, unless there is no other owner. It has to come to the same as when it was proposed. */
export function wrongYes(here: Here, run: PayRun, me: string, now = Date.now()): Wrong | undefined {
  const owners = here.all('person').filter((one) => isOwner(one) && !one.left)
  if (!owners.some((one) => one.id === me)) return 'owner'
  if (run.by === me && owners.length > 1) return 'own'
  if (run.state !== 'asked') return 'state'
  const count = countMonth(here, run.month, run.once, now)
  return count.n === run.n && same(count.lines, run.lines) ? undefined : 'moved'
}

// ---- who may, and what may change

/** Whoever sees and counts everybody's pay: an owner, or somebody whose role shows all wages. Never an agent. */
export const pays = (here: Here, who: string) => { const me = here.one('person', who); return isOwner(me) || (!!me && !me.agent && !me.left && raises(limitsOf(here, me), me, 'payrun')) }
/** An agreed run as somebody in it reads it: their own line. A run that only put others right is not theirs. */
export const ownLine = (run: PayRun, who: string) => (run.state === 'yes' ? run.lines.find((one) => one.who === who && (run.n === 1 || !!one.due)) : undefined)
const CHANGES: Record<PayRun['state'], PayRun['state'][]> = { draft: ['draft', 'asked'], asked: ['draft', 'asked', 'yes', 'no'], no: ['draft', 'asked'], yes: ['yes'] }
/** Why a run may not go from what it was to this. */
export function wrongRun(here: Here, was: PayRun | null, now: PayRun | null, me: string, at = Date.now()): Wrong | 'fixed' | 'name' | undefined {
  if (!now) return was!.state === 'yes' ? 'fixed' : undefined
  if (now.id !== `${now.month}.${now.n}` || !/^\d{4}-\d{2}$/.test(now.month) || (was && (was.month !== now.month || was.n !== now.n))) return 'fixed'
  if (was?.state === 'yes') {
    const { paid: _wasPaid, payments: _wasPay, ...stood } = was, { paid, payments, ...stands } = now
    if (!same(stood, stands)) return 'fixed'
    const after = payments ?? []
    if (!same(was.payments ?? [], after)) {
      const before = paidLines(was)
      if (after.length < before.length) return 'fixed'
      const prefixBad = before.some((one, n) => !same(one, after[n]))
      if (prefixBad) {
        const raced = before.some((one) => !after.some((each) => each.id === one.id)) && after.some((one) => !before.some((each) => each.id === one.id))
        return raced ? 'raced' : 'fixed'
      }
      if (after.length === before.length) return 'fixed'
      let running: PayRun = { ...was, payments: [...before] }
      for (const entry of after.slice(before.length)) {
        if (entry.by !== me) return 'name'
        const wrong = wrongRunPayment(running, entry); if (wrong) return wrong
        running = { ...running, payments: [...(running.payments ?? []), entry] }
      }
      const nextBal = runBalance(running)
      if (paid) {
        if (!same(paid, was.paid) && paid.by !== me) return 'name'
        if (nextBal.left > 0) return 'amount'
      } else if (was.paid && nextBal.left === 0) {
        return 'fixed'
      }
      return undefined
    }
    if (!same(paid, was.paid)) {
      if (paid && paid.by !== me) return 'name'
      if (was.payments?.length) {
        const bal = runBalance(was)
        if (paid && bal.left > 0) return 'amount'
        if (!paid && bal.left === 0) return 'fixed'
      }
    }
    return undefined
  }
  if (now.paid || now.payments?.length || !(CHANGES[was?.state ?? 'draft']).includes(now.state) || now.n !== agreedIn(here, now.month).length + 1) return 'fixed'
  if (now.state === 'draft') return now.said || now.lines.length ? 'fixed' : now.by === me || now.by === was?.by ? undefined : 'name'
  if (now.state === 'asked') { if (now.said) return 'fixed'; if (now.by !== me) return 'name'; const count = countMonth(here, now.month, now.once, at); return wrongAsk(here, count, now.why, dayKey(at), now.id) ?? (same(count.lines, now.lines) ? undefined : 'moved') }
  const { state: _state, said: _said, ...asked } = was!, { state: _next, said, ...left } = now
  if (!same(asked, left)) return 'fixed'
  if (said?.by !== me) return 'name'
  if (now.state === 'no') return !isOwner(here.one('person', me)) ? 'owner' : said.why?.trim() ? undefined : 'why'
  return wrongYes(here, was!, me, at)
}
