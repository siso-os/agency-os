// origin: a partner's rules, taken over as code and set on the box. Something is wrong with what somebody bought: taken in, looked at, waiting for parts,
// ready, given back. Whether it is under warranty the sale says (`sold.ts`). What is under warranty costs them nothing; what is not is mended after they
// said yes to a price, or for a reason somebody writes down. Nothing that happened is edited, and `wrongClaim` is what the server goes by.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type Claim, type ClaimEnd, type ClaimQuote, type ClaimState, type Order, type OrderLine, type UsedPart } from '../base/model.ts'
import { bring } from '../order-rules/acts.ts'
import { backOf, isFilled, nextNumber, sumOf } from '../order-rules/order.ts'
import { newOrder } from '../order-rules/new.ts'
import { potFor } from '../order-rules/pay.ts'
import { newKey } from '../doors/keys.ts'
import type { World } from '../base/line.ts'
import { costNow, goBack, goOut } from '../stock/goods.ts'
import { worth } from '../stock/lots.ts'
import { lotsOf } from '../stock/stock.ts'
import { coverOf, inCover, lineOf, pieceNow, today, type About } from './sold.ts'

export type ClaimStop = 'gone' | 'road' | 'why' | 'end' | 'quote' | 'waits' | 'covered' | 'swap' | 'back' | 'unpaid' | 'few' | 'words' | 'closed'
const NEXT: Record<ClaimState, ClaimState[]> = { asked: ['in', 'off'], in: ['seen', 'ready', 'off'], seen: ['parts', 'ready'], parts: ['seen', 'ready'], ready: ['back', 'seen'], back: [], off: [] }
export const STATES: ClaimState[] = ['asked', 'in', 'seen', 'parts', 'ready', 'back', 'off']
/** It is on its way through the house. */
export const isOpen = (one: Pick<Claim, 'state'>) => one.state !== 'back' && one.state !== 'off'
/** Is the shop holding the ball past the promised day? Pauses while waiting on the customer's quote answer or pickup (`ready`). */
export function isClaimLate(one: Pick<Claim, 'state' | 'day' | 'quote'>, on: string): boolean {
  if (!isOpen(one) || !one.day || on <= one.day) return false
  if (one.state === 'ready') return false
  if (one.quote && !one.quote.said) return false
  return true
}
export const goesTo = (one: Pick<Claim, 'state'>): ClaimState[] => NEXT[one.state]
/** The one that usually comes next: the filled button. */
export const usual: Partial<Record<ClaimState, ClaimState>> = { asked: 'in', in: 'seen', seen: 'ready', parts: 'ready', ready: 'back' }
/** The step whose turn it is, read off what is there: a price before they pay for it, their answer before it is mended, the money before it goes back. `shut`: why not yet. */
export function nextClaim(here: World, claim: Claim): { does: ClaimState | 'quote' | 'pay'; shut?: ClaimStop } | undefined {
  const to = usual[claim.state]; if (!to) return undefined
  if (to === 'ready') return inCover(claim) ? { does: to } : !claim.quote ? { does: 'quote' } : claim.quote.said ? { does: to } : { does: to, shut: 'waits' }
  return to === 'back' && mayStep(here, claim, to) === 'unpaid' ? { does: 'pay' } : { does: to }
}
export const quoteOf = (quote: Pick<ClaimQuote, 'lines'> | undefined) => (quote?.lines ?? []).reduce((n, one) => n + worth(one.count, one.price), 0)
/** The money for it went back over the order: that page asks for the yes it needs. */
export function moneyBack(here: World, claim: Pick<Claim, 'order' | 'line' | 'good' | 'piece' | 'at'>): boolean { const order = here.one('order', claim.order), line = lineOf(order, claim); return !!order && !!line && (order.back ?? []).some((one) => one.at >= claim.at && one.lines.some((each) => each.line === line.id)) }
export interface Step { why?: string; end?: ClaimEnd }
/** Why it cannot go there now. */
export function mayStep(here: World, claim: Claim, to: ClaimState, { why, end }: Step = {}): ClaimStop | undefined {
  const said = !!why?.trim(); if (!NEXT[claim.state].includes(to)) return 'road'
  if (claim.requested && claim.state === 'asked' && to === 'in') {
    const order = here.one('order', claim.order), line = order?.lines.find((each) => each.id === claim.line)
    if (!order || order.state !== 'over' || !line || stillTheirs(order, line) < claim.requested.count) return 'gone'
  }
  if (to === 'off' || (claim.state === 'ready' && to === 'seen')) return said ? undefined : 'why'
  if (to === 'parts' || to === 'ready') if (claim.quote && !claim.quote.said && end !== 'no') return 'waits'
  if (to === 'ready') {
    if (!end) return 'end'
    if (claim.state === 'in' && end !== 'no') return 'road'
    if (end === 'no') return said ? undefined : 'why'
    if (end === 'replaced' && !claim.swap && !(claim.parts ?? []).some((one) => one.row === claim.good && !one.back)) return 'swap'
    if (end === 'money' && !moneyBack(here, claim)) return claim.order ? 'back' : said ? undefined : 'why'
    // Not under warranty: they said yes to a price, or somebody says why it costs them nothing.
    return inCover(claim) || claim.quote?.said?.yes || said ? undefined : 'quote'
  }
  if (to === 'back' && claim.bill && !said && here.one('house', 'house')?.care?.payOnBack !== false && (here.one('order', claim.bill)?.state === 'cancelled' ? 0 : potFor(here as Box, { order: claim.bill })?.owes ?? 0) > 0) return 'unpaid'
}

export interface Told extends About { who: string; row?: string; phone?: string; email?: string; what?: string; words: string; photos?: string[]; day?: string; whose?: string; lies?: string; /** It lies on the counter already. */ here?: boolean }
/** Written down as it is said. What it is about is filled in from the piece or the order. */
export function newClaim(box: Box, told: Told, now = Date.now()): Claim {
  const at = pieceNow(box, told.piece), order = box.one('order', told.order ?? at?.order), line = lineOf(order, { ...told, good: told.good ?? at?.piece.row }), good = told.good ?? at?.piece.row ?? line?.stock, piece = told.piece ?? (line?.pieces?.length === 1 ? line.pieces[0] : undefined), row = told.row ?? order?.row, state: ClaimState = told.here ? 'in' : 'asked'
  const about = { ...(piece ? { piece } : {}), ...(good ? { good } : {}), ...(order ? { order: order.id } : {}), ...(line ? { line: line.id } : {}) }, table = box.one('table', box.one('row', good)?.table), named = good && table ? String(box.one('row', good)!.values[table.fields[0]!.id] ?? '') : ''
  return { id: newId(), number: nextNumber(box.all('claim')), who: told.who.trim() || order?.who || at?.who || '', ...(row ? { row } : {}), ...(told.phone?.trim() ? { phone: told.phone.trim() } : {}), ...(told.email?.trim() ? { email: told.email.trim() } : {}), what: told.what?.trim() || line?.words || named, ...about, words: told.words.trim(), ...(told.photos?.length ? { photos: told.photos } : {}),
    state, steps: [{ id: newId(), to: state, by: box.me, at: now }], cover: coverOf(box, about, today(box, now)), ...(told.day ? { day: told.day } : {}), ...(told.whose ? { whose: told.whose } : {}), ...(told.lies?.trim() ? { lies: told.lies.trim() } : {}), key: newKey(), by: box.me, at: now }
}
export function open(box: Box, told: Told): ClaimStop | Claim { const claim = newClaim(box, told); return !claim.words || !claim.what ? 'words' : box.put('claim', claim) }
export function step(box: Box, id: string, to: ClaimState, { why, end }: Step = {}): ClaimStop | undefined {
  const claim = box.one('claim', id); if (!claim) return 'gone'
  const stop = mayStep(box, claim, to, { why, end }); if (stop) return stop
  box.together(() => {
    // What they pay for is handed over with it.
    if (to === 'back' && claim.bill) for (const next of ['ready', 'over'] as const) bring(box, claim.bill, next)
    if (to === 'ready' && end === 'no' && claim.bill) bring(box, claim.bill, 'cancelled', why)
    box.patch('claim', id, { state: to, ...(to === 'ready' ? { end } : {}), ...(claim.state === 'ready' && to === 'seen' ? { end: undefined } : {}), steps: [...claim.steps, { id: newId(), to, by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}), ...(to === 'ready' ? { end } : {}) }] })
  })
}
/** Looked at, and it is no fault of ours: dropped, wet, opened by somebody else. */
export function theirFault(box: Box, id: string, why: string | undefined): ClaimStop | undefined {
  const claim = box.one('claim', id); if (!claim) return 'gone'
  if (!isOpen(claim) || claim.state === 'ready') return 'closed'
  if (why !== undefined && !why.trim()) return 'why'
  if (why === undefined && claim.quote) return 'quote'
  box.patch('claim', id, { fault: why === undefined ? undefined : { why: why.trim(), by: box.me, at: Date.now() } })
}

// ---- what it costs them

export const mayQuote = (claim: Claim): ClaimStop | undefined => (inCover(claim) ? 'covered' : !['in', 'seen', 'parts'].includes(claim.state) ? 'road' : claim.quote?.said?.yes ? 'closed' : undefined)
/** Validate quote lines against the house repair price list when `house.care.lockQuote` is enabled. */
export function quoteMatchesRates(here: World, lines: ClaimQuote['lines']): boolean {
  const care = here.one('house', 'house')?.care
  if (!care?.lockQuote || !care.rates?.length) return true
  const active = new Map(care.rates.filter((one) => !one.off).map((one) => [one.id, one]))
  return lines.every((line) => {
    const rate = line.rate ? active.get(line.rate) : undefined
    return !!rate && line.price === rate.price && line.words.trim() === rate.name.trim()
  })
}
/** What it will cost, for them to say yes to. A new one takes the place of one they have not said yes to.
 *  When `house.care.lockQuote` is on, every line must come from the repair price list at its listed price. */
export function offer(box: Box, id: string, lines: ClaimQuote['lines']): ClaimStop | undefined {
  const claim = box.one('claim', id), stop = claim ? mayQuote(claim) : 'gone'; if (!claim || stop) return stop
  const good = lines.filter((one) => one.words.trim() && one.count > 0); if (!good.length || good.some((one) => !Number.isSafeInteger(one.price) || one.price < 0) || !(quoteOf({ lines: good }) > 0)) return 'words'
  if (!quoteMatchesRates(box, good)) return 'quote'
  box.patch('claim', id, { quote: { lines: good, currency: claim.quote?.currency ?? box.one('house', 'house')!.currency, by: box.me, at: Date.now() } })
}
/** The order a yes makes: its lines name no goods, for the parts went out with the claim. */
export function orderFor(box: Box, claim: Claim, by: string, now: number): Order {
  const tax = lineOf(box.one('order', claim.order), claim)?.tax ?? box.one('house', 'house')?.till?.tax ?? '0', lines = claim.quote!.lines.map((one): OrderLine => ({ id: one.id, words: one.words, count: one.count, price: one.price, tax }))
  const order = newOrder(box, { who: claim.who, ...(claim.row ? { row: claim.row } : {}), lines, currency: claim.quote!.currency, state: 'confirmed', by, at: now, note: `${claim.what} (${claim.number})`, steps: [{ id: newId(), to: 'confirmed', by, at: now }] }); return { ...order, taxIn: true }
}
/** Their answer, written down by whoever heard it. On their own page they give it themselves (`outside/after.ts`). */
export function answered(box: Box, id: string, yes: boolean, why?: string): ClaimStop | undefined {
  const claim = box.one('claim', id); if (!claim?.quote) return 'gone'
  if (claim.quote.said || !isOpen(claim)) return 'closed'
  box.together(() => { const now = Date.now(), order = yes ? orderFor(box, claim, box.me, now) : undefined; if (order && isFilled(order)) box.put('order', order); box.patch('claim', id, { quote: { ...claim.quote!, said: { yes, at: now, by: box.me, ...(why?.trim() ? { why: why.trim() } : {}) } }, ...(order ? { bill: order.id } : {}) }) })
}

// ---- what goes into it

type Uses = 'claim' | 'errand'
/** So many of something off our shelf, for this job. */
export function usePart(box: Box, of: Uses, id: string, row: string, n: number): 'gone' | 'few' | 'closed' | undefined {
  const job = box.one(of, id); if (!job) return 'gone'
  if (['back', 'off', 'done', 'missed', 'ready', 'asked'].includes(job.state)) return 'closed'
  const vi = box.one('house', 'house')?.lang === 'vi'; let out: 'gone' | 'few' | undefined
  box.together(() => { const done = goOut(box, row, n, { order: id, who: job.who, why: `${vi ? 'Sửa chữa' : 'Repair'} ${job.number}` }); if (!done.ok) { out = done.why === 'few' ? 'few' : 'gone'; return } box.patch(of, id, { parts: [...(job.parts ?? []), { id: newId(), row, n, by: box.me, at: Date.now() }] }) })
  return out
}
/** Not needed after all: back to where it lay. */
export function putPart(box: Box, of: Uses, id: string, part: string): boolean {
  const job = box.one(of, id), one = job?.parts?.find((each) => each.id === part); if (!job || !one || one.back || ['back', 'off', 'done', 'missed'].includes(job.state)) return false
  box.together(() => { goBack(box, id, { row: one.row, n: one.n }); box.patch(of, id, { parts: job.parts!.map((each) => (each.id === part ? { ...each, back: { by: box.me, at: Date.now() } } : each)) }) }); return true
}
/** What the parts cost us, for whoever sees what goods cost; nothing where somebody does not, or nobody said. */
export function partsCost(here: World, id: string, parts: UsedPart[] | undefined): number | undefined {
  let sum = 0
  for (const rowId of new Set((parts ?? []).filter((one) => !one.back).map((one) => one.row))) {
    const row = here.one('row', rowId), table = row && here.one('table', row.table); if (!row || !table) return
    const shelf = lotsOf(here, table, row), n = parts!.reduce((all, one) => (one.row === rowId && !one.back ? all + one.n : all), 0)
    if (shelf) { const went = shelf.went.filter((one) => one.order === id); if (!went.length || went.some((one) => one.batch.cents === undefined)) return; sum += went.reduce((all, one) => all + one.cents, 0); continue }
    const cents = costNow(here as Box, table, row); if (cents === undefined) return; sum += worth(n, cents)
  }
  return Math.abs(sum)
}
/** Another of the same goes to them in its place. `piece`: which one, where each has a number. */
export function swapFor(box: Box, id: string, piece?: string): ClaimStop | undefined {
  const claim = box.one('claim', id); if (!claim?.good) return 'gone'
  if (!['seen', 'parts'].includes(claim.state)) return 'road'
  if (claim.swap) return 'closed'
  const vi = box.one('house', 'house')?.lang === 'vi'; let done = false
  box.together(() => { done = goOut(box, claim.good!, 1, { order: id, who: claim.who, why: `${vi ? 'Đổi bảo hành' : 'Replacement'} ${claim.number}`, ...(piece ? { pieces: [piece], any: true } : {}) }).ok; if (done) box.patch('claim', id, { ...(piece ? { swap: piece } : {}), parts: [...(claim.parts ?? []), { id: newId(), row: claim.good!, n: 1, by: box.me, at: Date.now() }] }) })
  return done ? undefined : 'few'
}

// ---- what may be written

const FIXED = ['number', 'key', 'web', 'by', 'at', 'requested'] as const, ABOUT = ['who', 'row', 'what', 'good', 'piece', 'order', 'line', 'words'] as const
/** Why a claim may not turn from the one into the other: in the name of whoever wrote it, one step after another, and what they agreed to stays. */
export function wrongClaim(here: World, was: Claim | null, now: Claim | null, me: string): 'fixed' | 'name' | 'step' | undefined {
  if (!now) return was && was.by === me && !was.web && was.steps.length === 1 && !was.parts?.length && !was.quote && Date.now() - was.at < 3_600_000 ? undefined : 'fixed'
  const had = was?.steps ?? [], added = now.steps.slice(had.length)
  if (added.some((one) => one.by !== me)) return 'name'
  if (!same(now.steps.slice(0, had.length), had)) return 'fixed'
  if (!was) return now.by !== me ? 'name' : now.web || now.requested || now.fault || now.quote || now.bill || now.end || now.swap || now.parts?.length || added.length !== 1 || !['asked', 'in'].includes(now.state) || added[0]!.to !== now.state || !now.words.trim() || !now.what.trim() ? 'fixed' : undefined
  if (FIXED.some((key) => !same(was[key], now[key]))) return 'fixed'
  if (!isOpen(was)) return same(was, now) ? undefined : 'fixed'
  if ((was.requested || !['asked', 'in'].includes(was.state)) && ABOUT.some((key) => !same(was[key], now[key]))) return 'fixed'
  if (!same(was.fault, now.fault) && (was.state === 'ready' || (now.fault && now.fault.by !== me))) return now.fault && now.fault.by !== me ? 'name' : 'fixed'
  if (!same(was.quote, now.quote)) {
    if (was.quote?.said?.yes || !now.quote || inCover(now)) return 'fixed'
    if (now.quote.said ? now.quote.said.by !== me : now.quote.by !== me) return 'name'
    if (!now.quote.said && !quoteMatchesRates(here, now.quote.lines)) return 'fixed'
    if (now.quote.said && !same({ ...now.quote, said: undefined }, { ...was.quote, said: undefined })) return 'fixed'
  }
  if (!same(was.bill, now.bill) && (was.bill || !now.quote?.said?.yes)) return 'fixed'
  if (!same(was.swap, now.swap) && was.swap) return 'fixed'
  const wrong = wrongParts(was.parts, now.parts, me); if (wrong) return wrong
  if (added.length > 1) return 'step'
  const last = added[0]; if (!last) return was.state === now.state && same(was.end, now.end) ? undefined : 'step'
  return last.to !== now.state || (last.to === 'ready' ? last.end !== now.end : last.to === 'back' ? was.end !== now.end : !!now.end) || mayStep(here, { ...now, state: was.state }, last.to, last) ? 'step' : undefined
}
/** Parts are only added, and one is put back once. */
export function wrongParts(was: UsedPart[] = [], now: UsedPart[] = [], me: string): 'fixed' | 'name' | undefined {
  if (now.length < was.length || was.some((one, n) => { const { back: a, ...had } = one, { back: z, ...has } = now[n]!; return !same(had, has) || (!!a && !same(a, z)) })) return 'fixed'
  return now.slice(was.length).some((one) => one.by !== me || one.back) || was.some((one, n) => !one.back && !!now[n]!.back && now[n]!.back!.by !== me) ? 'name' : undefined
}
/** Warranty is what the sale says, whoever writes it down; once it was asked it stays, unless the claim turns out to be about something else. */
export function sealedClaim(here: World, was: Claim | null, now: Claim): Claim {
  const cover = was && (['piece', 'good', 'order', 'line'] as const).every((key) => same(was[key], now[key])) ? was.cover : coverOf(here, now, was?.cover.on ?? today(here, now.at)); return same(cover, now.cover) ? now : { ...now, cover }
}
/** How many of a line they still have: what came back is not theirs to complain about. */
export const stillTheirs = (order: Order, line: OrderLine) => line.count - backOf(order, line.id)
export const billSum = (here: World, claim: Claim) => { const order = here.one('order', claim.bill); return order ? sumOf(order).all : quoteOf(claim.quote) }
