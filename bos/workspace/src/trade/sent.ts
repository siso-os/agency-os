// origin: a partner's rules, taken over as code and set on the box. Who sent us a customer: another customer, a partner, or a name somebody typed, and never
// themselves. A partner has links or a spoken code of ours and gets a share of what an order sold for, once it is handed over and paid, and never more than it earned us:
// what comes back or is called off takes its share back. Nothing of it is kept as a sum; it is added up from orders and from what was asked for already, so
// nothing is paid twice. Off until an owner switches it on. Pure.
import type { Bill, Buyer, Change, Known, Lang, Order, Partner, PartnerLevel, PartnerTerms, Route, Row, Sender } from '../base/model.ts'
import { WINDOW } from '../came/source.ts'
import { bothOf, lastOf } from '../came/touch.ts'
import { hasPhone } from '../base/phones.ts'
import { billSum } from '../money/sums.ts'
import { checkSeen, seenChangedSays } from '../pay/seen.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import { returned } from '../order-rules/order.ts'
import { after } from '../debts/limit.ts'
import { earnedOf, sumUp, type Fact } from '../profit/earned.ts'
import { dayKey } from '../fields/values.ts'
import { buyerOf, type Here } from './price.ts'

const DAY_MS = 86_400_000
export const areOn = (here: Here) => !!here.one('house', 'house')?.partners
export const openOf = (buyer: Pick<Buyer, 'sent'> | undefined): Sender | undefined => buyer?.sent?.find((one) => one.until === undefined)
/** The page a row was put together with stands for it. */
export const nowOf = (here: Here, row: string | undefined, deep = 9): string | undefined => { const one = here.one('row', row); return one?.bin && one.joined && deep ? nowOf(here, one.joined.to, deep - 1) : row }
/** The house's partner terms in force at a timestamp. */
export const termsAt = (here: Here, at = Date.now()): Omit<PartnerTerms, 'before'> | undefined => {
  const root = here.one('house', 'house')?.partners; if (!root) return
  const past = root.before?.find((each) => at < each.until); if (past) { const { until: _u, ...rest } = past; return rest }
  const { before: _b, ...rest } = root; return rest
}
/** Partner state in force at a timestamp. Legacy partners without `state` are `'active'` until `until`. */
export const stateAt = (one: Partner | undefined, at = Date.now()): NonNullable<Partner['state']> | undefined => {
  if (!one) return
  const past = one.stateBefore?.find((each) => at < each.until); if (past) return past.state
  if (one.until !== undefined && at >= one.until) return 'ended'
  return one.state ?? 'active'
}
/** Their share on a day: another share counts from the day it was agreed, and a day without one stays without one. */
export const rateAt = (one: Partner | undefined, at: number) => (!one ? 0 : one.before?.find((each) => at < each.until)?.bps ?? (one.until !== undefined && at >= one.until ? 0 : stateAt(one, at) === 'asked' || stateAt(one, at) === 'paused' || stateAt(one, at) === 'ended' ? 0 : one.bps))
export function agreed(was: Partner | undefined, bps: number, at = Date.now()): Partner {
  const before = !was ? [{ bps: 0, until: at }] : was.until !== undefined ? [...(was.before ?? []), { bps: was.bps, until: was.until }, { bps: 0, until: at }] : [...(was.before ?? []), { bps: was.bps, until: at }]
  const { until: _u, ...keep } = was ?? {}
  return { ...keep, bps, ...(was?.state === 'paused' || was?.state === 'asked' ? { state: 'active' as const } : {}), ...(was?.route ? { route: was.route } : {}), before }
}
const phonesOf = (here: Here, row: string) => { const one = here.one('row', row), table = one && here.one('table', one.table); return table?.fields.flatMap((field) => { const value = one!.values[field.id]; return field.type === 'phone' && typeof value === 'string' && value.trim() ? [value] : [] }) ?? [] }
/** Whose link brought it: the last one they came over within the month, where that link is somebody's. */
function linkOf(here: Here, order: Order): Route | undefined {
  const talk = here.one('thread', order.placed?.thread ?? order.thread)?.came, row = order.row ? here.one('row', order.row)?.came : undefined, came = order.came ?? bothOf([...(talk ? [talk] : []), ...(row ? [row] : [])]); if (!came) return
  const inTime = [came.first, lastOf(came)].filter((one) => one.at <= order.at + 60_000 && order.at - one.at <= WINDOW * DAY_MS).at(-1), route = here.one('route', inTime?.route); return route?.partner ? route : undefined
}
/** Who registered this buyer (`known` kind), earliest valid registration still held at order time. */
function knownOf(here: Here, order: Order): Known | undefined {
  const buyerRow = nowOf(here, order.row); if (!buyerRow) return
  return here.all('known').filter((one) => nowOf(here, one.lead) === buyerRow && one.at <= order.at && order.at <= one.until).sort((a, z) => a.at - z.at)[0]
}
/** Which partner owns a spoken code (case-insensitive). */
export function codeOwner(here: Here, raw: string | undefined): { row: string; code: string } | undefined {
  const code = raw?.trim().toUpperCase(); if (!code) return
  const hit = here.all('buyer').find((one) => one.partner?.code?.trim().toUpperCase() === code)
  return hit ? { row: nowOf(here, hit.id) ?? hit.id, code } : undefined
}
/** Buyer discount in whole cents for a spoken partner code, capped so no line falls below its lowest allowed price. */
export function codeOffCents(here: Here, order: Pick<Order, 'partnerCode' | 'lines' | 'at'>, floorOf?: (stockId: string | undefined, line: Order['lines'][number]) => number | undefined): number {
  const owner = codeOwner(here, order.partnerCode), terms = termsAt(here, order.at), bps = terms?.codeOffBps ?? 0
  if (!owner || bps <= 0) return 0
  let total = 0
  for (const line of order.lines) {
    const gross = Math.max(0, Math.round(line.count * line.price))
    const rawOff = Number((BigInt(gross) * BigInt(bps)) / 10_000n)
    const floorUnit = floorOf?.(line.stock, line)
    const maxOff = floorUnit === undefined ? rawOff : Math.max(0, gross - Math.round(line.count * floorUnit))
    total += Math.min(rawOff, maxOff)
  }
  return total
}
/** Whether a colleague's own order or their own firm is involved. */
function isColleagueOwn(here: Here, partnerId: string, order: Order): boolean {
  const p = buyerOf(here, partnerId)?.partner; if (!p?.person) return false
  const orderRow = nowOf(here, order.row); if (orderRow && orderRow === p.person) return true
  const staff = here.one('person', p.person); if (!staff) return false
  if (order.placed?.phone && staff.phone && hasPhone(here, order.placed.phone)(staff.phone)) return true
  if (order.placed?.email && staff.email && order.placed.email.trim().toLowerCase() === staff.email.trim().toLowerCase()) return true
  return false
}
/** Whether this order qualifies under dated goods/groups and first-order / months window terms. */
function orderQualifies(here: Here, partnerId: string, order: Order): boolean {
  const partner = buyerOf(here, partnerId)?.partner, house = termsAt(here, order.at)
  const own = partner?.own && (partner.own.until === undefined || order.at < partner.own.until) ? partner.own : undefined
  const goods = own?.goods ?? house?.goods, groups = own?.groups ?? house?.groups
  if (goods?.length || groups?.length) {
    const match = order.lines.some((line) => {
      if (line.stock && goods?.includes(line.stock)) return true
      if (line.stock && groups?.length) { const row = here.one('row', line.stock); if (row && groups.includes(row.table)) return true }
      return false
    })
    if (!match) return false
  }
  const scope = own?.scope ?? house?.scope ?? 'all', months = own?.months ?? house?.months
  if (scope === 'first' || (scope === 'months' && months && months > 0)) {
    const buyerId = nowOf(here, order.row)
    if (buyerId) {
      const earlier = here.all('order').filter((one) => one.id !== order.id && one.state !== 'draft' && one.state !== 'cancelled' && nowOf(here, one.row) === buyerId && one.at <= order.at).sort((a, z) => a.at - z.at || a.id.localeCompare(z.id))
      if (scope === 'first' && earlier.length > 0 && (earlier[0]!.at < order.at || (earlier[0]!.at === order.at && earlier[0]!.id < order.id))) return false
      if (scope === 'months' && months && earlier.length > 0) {
        const first = earlier[0]!, limit = first.at + months * 30 * DAY_MS
        if (order.at > limit) return false
      }
    }
  }
  return true
}
export type CreditRule = 'said' | 'known' | 'code' | 'link'
export interface Credit { row: string; bps: number; fixed?: number; rule: CreditRule; route?: string; code?: string; known?: string }
/** One rule in one function: (1) what a person wrote down, (2) who registered them, (3) spoken code, (4) last link within 30 days. */
export function partnerCredit(here: Here, order: Order): Credit | undefined {
  if (!areOn(here)) return
  const said = buyerOf(here, order.row)?.sent?.find((one) => one.at <= order.at && (one.until === undefined || order.at < one.until))
  const reg = said ? undefined : knownOf(here, order)
  const spoken = said || reg ? undefined : codeOwner(here, order.partnerCode)
  const link = said || reg || spoken ? undefined : linkOf(here, order)
  const rule: CreditRule | undefined = said ? 'said' : reg ? 'known' : spoken ? 'code' : link ? 'link' : undefined
  const id = nowOf(here, said ? said.row : reg ? reg.partner : spoken ? spoken.row : link?.partner)
  if (!id || !rule) return
  if (id === nowOf(here, order.row)) return
  if (isColleagueOwn(here, id, order)) return
  if (order.placed && phonesOf(here, id).some(hasPhone(here, order.placed.phone))) return
  const partner = buyerOf(here, id)?.partner, st = stateAt(partner, order.at)
  if (!partner || st === 'asked' || st === 'paused' || st === 'ended') return
  const bps = rateAt(partner, order.at)
  const house = termsAt(here, order.at), own = partner.own && (partner.own.until === undefined || order.at < partner.own.until) ? partner.own : undefined
  const fixed = own?.fixed ?? house?.fixed
  if (!bps && !fixed) return
  if (!orderQualifies(here, id, order)) return
  return { row: id, bps, ...(fixed && fixed > 0 && !bps ? { fixed } : {}), rule, ...(link ? { route: link.id } : {}), ...(spoken ? { code: spoken.code } : {}), ...(reg ? { known: reg.id } : {}) }
}
/** Which partner an order counts for, and for how much of it (in hundredths of a percent). Exact legacy shape. */
export function partnerFor(here: Here, order: Order): { row: string; bps: number } | undefined {
  const hit = partnerCredit(here, order)
  return hit ? { row: hit.row, bps: hit.bps } : undefined
}
/** A share in whole cents: of what it sold for without the tax, never more than it earned, and never less than nothing. */
export const shareOf = (net: number, earned: number, bps: number) => Math.max(0, Math.min(Number((BigInt(Math.max(0, net)) * BigInt(bps)) / 10_000n), earned))
/** Fixed share in whole cents, clamped to what the order earned. */
export const fixedShareOf = (earned: number, fixed: number) => Math.max(0, Math.min(Math.max(0, fixed), earned))
/** Difference in whole cents if the partner had been at `next` level for this order. */
export const nextLevelDelta = (net: number, earned: number, currentBps: number, next: Pick<PartnerLevel, 'bps' | 'fixed'>): number => {
  const cur = shareOf(net, earned, currentBps)
  const up = next.fixed && next.fixed > 0 && !next.bps ? fixedShareOf(earned, next.fixed) : shareOf(net, earned, next.bps)
  return Math.max(0, up - cur)
}
export type ShareStatus = 'waiting_payment' | 'blind' | 'holding' | 'disputed' | 'taken_back' | 'due' | 'asked' | 'paid'
export interface Share { order: Order; cents: number; /** Nobody knows what its goods cost, so nobody knows its share. */ blind?: true; /** Handed over or not, it is not paid yet. */ waits?: true }
export interface ShareLine extends Share { rule: CreditRule; status: ShareStatus; /** YYYY-MM-DD when the order became paid & handed over. */ paidOn?: string; /** YYYY-MM-DD when hold ends and money becomes due. */ availableOn?: string; /** What share would have been before returns. */ returned?: boolean; /** Open query id pausing this line. */ queryId?: string; /** Net revenue & earned margin in whole cents. */ net: number; earned: number }
export interface Account { row: string; /** So many people came of theirs. */ came: number; shares: Share[]; /** What they earned, what was asked for or paid already, and what is still theirs. Less than nothing: they were paid for something that came back. */ earned: number; had: number; paid: number; owes: number; blind: number; waits: number }
export interface Ledger extends Account { lines: ShareLine[]; /** Eligible earned minus paid/asked minus still holding minus disputed. Computed, never stored. */ due: number; /** Sum waiting for hold period to finish. */ holding: number; /** Sum paused on disputed lines. */ disputed: number; /** Negative balance or below minPay carries over to next month. */ carryOver: number; minPay: number; belowMin: boolean; nextPayDay?: string; hasTax: boolean; needTax: boolean }
const hadBy = (here: Here, row: string, but?: string) => here.all('bill').filter((one) => one.shares && one.way === 'out' && one.id !== but && (one.state === 'sent' || one.state === 'paid') && nowOf(here, one.row) === row)
/** When the order was both handed over and paid in full (timestamp). */
function settledAtOf(order: Order, pot: ReturnType<ReturnType<typeof tillOf>['order']>): number | undefined {
  const overAt = order.steps.findLast((one) => one.to === 'over')?.at
  const payAt = standingIn(pot.entries).map((one) => (one.on ? Date.parse(`${one.on}T00:00:00Z`) : one.at)).sort((a, z) => z - a)[0]
  if (overAt === undefined && payAt === undefined) return order.at
  return Math.max(overAt ?? 0, payAt ?? 0)
}
/** Next pay day as YYYY-MM-DD given a day-of-month (1..28). */
export function nextPayDayFor(payDay: number | undefined, now = Date.now()): string | undefined {
  if (!payDay || payDay < 1 || payDay > 28) return
  const d = new Date(now), day = d.getUTCDate()
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + (day > payDay ? 1 : 0)
  return dayKey(Date.UTC(y, m, payDay, 12, 0, 0))
}
export function ledgerOf(here: Here, row: string, now = Date.now(), but?: string): Ledger {
  const currency = here.one('house', 'house')!.currency, till = tillOf(here), partner = buyerOf(here, row)?.partner, house = termsAt(here, now)
  const own = partner?.own && (partner.own.until === undefined || now < partner.own.until) ? partner.own : undefined
  const holdDays = own?.holdDays ?? house?.holdDays ?? 0, minPay = house?.minPay ?? 0, needTax = !!house?.needTax, hasTax = !!partner?.tax?.at
  const orders = here.all('order').filter((one) => one.state !== 'draft' && one.state !== 'cancelled' && one.currency === currency).flatMap((order) => { const to = partnerCredit(here, order); return to?.row === row ? [{ order, credit: to }] : [] })
  const facts = new Map<string, Fact[]>(); if (orders.length) for (const one of earnedOf(here).facts) if (one.of === 'order') facts.set(one.id, [...(facts.get(one.id) ?? []), one])
  const openQueries = new Map(here.all('query').filter((q) => nowOf(here, q.partner) === row && q.state === 'open').map((q) => [q.order, q.id]))
  const some = hadBy(here, row, but), sumBills = (list: Bill[]) => list.reduce((n, one) => n + billSum(one).all, 0)
  const had = sumBills(some), paid = sumBills(some.filter((one) => one.state === 'paid'))
  let paidBudget = paid, askedBudget = had - paid
  const lines: ShareLine[] = orders.sort((a, z) => a.order.at - z.order.at).map(({ order, credit }): ShareLine => {
    const pot = till.order(order), sum = sumUp(facts.get(order.id) ?? []), net = sum.net, earned = sum.earned ?? 0
    const back = returned(order).all > 0
    if (order.state !== 'over' || pot.owes > 0) return { order, cents: 0, waits: true, rule: credit.rule, status: 'waiting_payment', net, earned }
    if (sum.blind) return { order, cents: 0, blind: true, rule: credit.rule, status: 'blind', net, earned }
    const cents = credit.fixed ? fixedShareOf(earned, credit.fixed) : shareOf(net, earned, credit.bps)
    if (back && cents === 0) return { order, cents: 0, rule: credit.rule, status: 'taken_back', returned: true, net, earned }
    const settled = settledAtOf(order, pot) ?? order.at, paidOn = dayKey(settled)
    const availAt = settled + holdDays * DAY_MS, availableOn = dayKey(availAt)
    const queryId = openQueries.get(order.id)
    if (queryId) return { order, cents, rule: credit.rule, status: 'disputed', paidOn, availableOn, queryId, ...(back ? { returned: true } : {}), net, earned }
    if (holdDays > 0 && now < availAt) return { order, cents, rule: credit.rule, status: 'holding', paidOn, availableOn, ...(back ? { returned: true } : {}), net, earned }
    let status: ShareStatus = 'due'
    if (cents > 0 && paidBudget >= cents) { paidBudget -= cents; status = 'paid' }
    else if (cents > 0 && askedBudget >= cents) { askedBudget -= cents; status = 'asked' }
    return { order, cents, rule: credit.rule, status, paidOn, availableOn, ...(back ? { returned: true } : {}), net, earned }
  })
  const shares: Share[] = lines.map(({ order, cents, blind, waits }) => ({ order, cents, ...(blind ? { blind } : {}), ...(waits ? { waits } : {}) }))
  const sent = here.all('buyer').filter((one) => nowOf(here, openOf(one)?.row) === row).map((one) => nowOf(here, one.id)!)
  const reg = here.all('known').filter((one) => nowOf(here, one.partner) === row).map((one) => nowOf(here, one.lead) ?? one.id)
  const earnedTotal = lines.reduce((n, one) => n + one.cents, 0)
  const holding = lines.filter((one) => one.status === 'holding').reduce((n, one) => n + one.cents, 0)
  const disputed = lines.filter((one) => one.status === 'disputed').reduce((n, one) => n + one.cents, 0)
  const owes = earnedTotal - had
  const rawDue = earnedTotal - holding - disputed - had
  const due = rawDue
  const belowMin = rawDue > 0 && rawDue < minPay
  const carryOver = rawDue < 0 ? rawDue : belowMin ? rawDue : 0
  return {
    row, came: new Set([...sent, ...reg, ...orders.map(({ order }) => nowOf(here, order.row) ?? order.placed?.thread ?? order.id)]).size,
    shares, lines, earned: earnedTotal, had, paid, owes, due, holding, disputed, carryOver, minPay, belowMin,
    ...(house?.payDay ? { nextPayDay: nextPayDayFor(house.payDay, now) } : {}),
    hasTax, needTax, blind: shares.filter((one) => one.blind).length, waits: shares.filter((one) => one.waits).length,
  }
}
export function accountOf(here: Here, row: string, but?: string): Account {
  const full = ledgerOf(here, row, Date.now(), but)
  return { row: full.row, came: full.came, shares: full.shares, earned: full.earned, had: full.had, paid: full.paid, owes: full.owes, blind: full.blind, waits: full.waits }
}
/** A new sender closes the one before. */
export const withSender = (had: Sender[] | undefined, next: Sender | undefined, at: number): Sender[] => [...(had ?? []).map((one) => (one.until === undefined ? { ...one, until: at } : one)), ...(next ? [next] : [])]

export type NoSent = 'self' | 'nobody' | 'fixed' | 'two' | 'part' | 'much' | 'off' | 'tax' | 'stale' | 'own_yes'
const same = (a: unknown, z: unknown) => JSON.stringify(a) === JSON.stringify(z)
/** The page that goes says who sent it, and the one it is put together with said nothing: it comes along as it stood. */
const comesAlong = (here: Here, id: string, sent: Sender[], pages: (Row | null)[]) => pages.some((one) => !!one?.bin && one.joined?.to === id && same(buyerOf(here, one.id)?.sent, sent)) && sent.every((one) => nowOf(here, one.row) !== id)
function wrongSender(here: Here, was: Buyer | null, now: Buyer, by: string, rows: { was: Row | null; now: Row | null }[]): NoSent | undefined {
  const a = was?.sent ?? [], z = now.sent ?? []; if (same(a, z) || (!a.length && comesAlong(here, now.id, z, rows.map((one) => one.now))) || (!z.length && comesAlong(here, now.id, a, rows.filter((one) => !one.now?.joined).map((one) => one.was)))) return
  if (z.length < a.length || a.some((one, n) => { const { until: _a, ...had } = one, { until, ...has } = z[n]!; return !same(had, has) || (one.until !== undefined && one.until !== until) })) return 'fixed'
  if (z.filter((one) => one.until === undefined).length > 1 || z.length > a.length + 1) return 'two'
  const made = z[a.length]; if (!made) return
  if (made.by !== by || made.until !== undefined) return 'fixed'
  if (made.row ? !here.one('row', made.row) || !!made.words : !made.words?.trim()) return 'nobody'
  if (made.row && nowOf(here, made.row) === nowOf(here, now.id)) return 'self'
}
/** Detailed check for partner sender & share bill edits, returning the live payable sum when stale so callers can show it. */
export function wrongSentDetail(here: Here, changes: Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>[]): { no: NoSent; now?: number; currency?: string } | undefined {
  for (const { of, was, now, by } of changes) {
    if (of === 'buyer' && now) {
      const no = wrongSender(here, was as Buyer | null, now as Buyer, by, changes.flatMap((one) => (one.of === 'row' ? [{ was: one.was as Row | null, now: one.now as Row | null }] : []))); if (no) return { no }
      const { partner } = now as Buyer, oldPartner = (was as Buyer | null)?.partner
      if (partner && !same(partner, oldPartner)) {
        if (!(Number.isInteger(partner.bps) && partner.bps >= 0 && partner.bps <= 10_000)) return { no: 'part' }
        // Colleague who is also a partner cannot set their own terms.
        if ((oldPartner?.person || partner.person) === by && (oldPartner?.bps !== partner.bps || oldPartner?.level !== partner.level || !same(oldPartner?.own, partner.own))) return { no: 'own_yes' }
      }
    }
    if (of !== 'bill') continue
    const a = was as Bill | null, z = now as Bill | null; if (!a?.shares && !z?.shares) continue
    const counts = (one: Bill | null) => !!one?.shares && (one.state === 'sent' || one.state === 'paid'); if (!counts(z) || counts(a)) continue
    const next = after(here, changes), row = nowOf(next, z!.row); if (!row || z!.way !== 'out' || z!.currency !== here.one('house', 'house')?.currency) return { no: 'fixed' }
    if (!areOn(next)) return { no: 'off' }
    const partner = buyerOf(next, row)?.partner
    // Colleague who is also a partner cannot approve their own payment.
    if (partner?.person && partner.person === by) return { no: 'own_yes' }
    const house = termsAt(next, Date.now())
    if (house?.needTax && !partner?.tax?.at) return { no: 'tax' }
    const ledger = ledgerOf(next, row, Date.now(), z!.id)
    const billTotal = billSum(z!).all
    const maxPayable = ledger.disputed > 0 || ledger.holding > 0 ? Math.max(0, ledger.due) : ledger.owes
    if (z!.shareRun) {
      const seen = z!.shareRun.yes?.seen ?? z!.shareRun.seen
      if (!checkSeen(z!.shareRun.seen, billTotal).ok || !checkSeen(seen, billTotal).ok || !checkSeen(seen, maxPayable).ok) return { no: 'stale', now: maxPayable, currency: z!.currency }
    }
    if (billTotal > maxPayable) return { no: 'much', now: maxPayable, currency: z!.currency }
  }
}
/** Why these edits may not be written: somebody sent themselves, a share that is no part of a whole, or more asked for than was earned. */
export const wrongSent = (here: Here, changes: Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>[]): NoSent | undefined => wrongSentDetail(here, changes)?.no
/** Plain refusal in the house's language, including the new sum when a share payout changed after it was seen. */
export function sentStop(here: Here, changes: Pick<Change, 'of' | 'item' | 'was' | 'now' | 'by'>[], lang: Lang): string | undefined {
  const hit = wrongSentDetail(here, changes); if (!hit) return undefined
  if (hit.no === 'stale' && hit.now !== undefined && hit.currency) return seenChangedSays(hit.now, hit.currency, lang)
  return sentSays(hit.no, lang)
}
const SAYS: Record<NoSent, [en: string, vi: string]> = {
  self: ['Nobody sends themselves.', 'Không ai tự giới thiệu chính mình.'], nobody: ['Pick who it was, or type a name.', 'Hãy chọn người giới thiệu hoặc ghi tên.'], fixed: ['Who sent them before stays as it was written down. Write a new one.', 'Người giới thiệu trước giữ nguyên. Hãy ghi người mới.'],
  two: ['One sender at a time.', 'Mỗi lần chỉ một người giới thiệu.'], part: ['A share is between 0 and 100 percent, and the one agreed with them.', 'Phần chia từ 0 đến 100 phần trăm và đúng mức đã thoả thuận.'], much: ['That is more than their paid orders earned them. Some of it may be asked for already.', 'Số này nhiều hơn phần họ được từ các đơn đã trả tiền. Có thể một phần đã được đề nghị.'], off: ['Shares for partners are switched off.', 'Phần chia cho người giới thiệu đang tắt.'],
  tax: ['Tax paper must be on file before the first payment.', 'Cần có giấy thuế trước lần thanh toán đầu tiên.'],
  stale: ['The sum changed after it was seen. Review the new sum and confirm again.', 'Số tiền đã thay đổi sau khi xem. Hãy kiểm tra số mới rồi xác nhận lại.'],
  own_yes: ['You cannot set your own terms or approve your own payment.', 'Bạn không thể tự đặt mức chia hoặc tự duyệt khoản trả của mình.'],
}
export const sentSays = (no: NoSent, lang: Lang) => SAYS[no][lang === 'vi' ? 1 : 0]
