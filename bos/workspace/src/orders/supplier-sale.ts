// Shop only. Resolve the seller's short-lived picks inside the server's write
// turn. Supplier identity and prices never make a round trip through the form.
import type { Box } from '../base/box.ts'
import { isOwner, works, type World } from '../base/line.ts'
import { fold } from '../base/fold.ts'
import { fill } from '../base/money-say.ts'
import { rowName } from '../base/links.ts'
import { same } from '../base/merge.ts'
import { newId, type Buy, type Change, type Notice, type Order } from '../base/model.ts'
import type { ModuleCall, ModuleReply } from '../base/server-kind.ts'
import { isDay } from '../fields/comes.ts'
import { sumOf, conversionKey, customerOf, quoteDay, reviewOf, supplierAsk, priceMessage, priceStop, withPurchaseCosts } from '../order-rules/api.ts'
import { groupFor } from '../trade/terms.ts'
import { refused } from '../people/refused.ts'
import { follows, sellers, hiddenSupplier, limitsOf, noSupplierPrices } from '../roles/api.ts'
import { fingerprint } from '../server/effect.ts'
import type { Keep } from '../server/sql.ts'
import { mayWrite, sees, signed } from '../server/sight.ts'
import { LIST_FOR, offersIn, type SupplierLine } from '../supply/theirs.ts'
import { isAhead, newest, taken, versionOf } from '../trade/versions.ts'
import { change } from '../yes/gate.ts'
import { findBuyForSaleByKey, parseBuyForSalePayments, planBuyForSale, planSaleBillAndPayments, type BuyForSaleLineInput } from './buy-for-sale.ts'
import type { ProductProposal } from './kinds.ts'
import { supplierWords, type OfferChoice, type SupplierTerms } from './supplier-words.ts'

type Choice = { who: string; expires: number; line: SupplierLine }
const choices = new WeakMap<Box, Map<string, Choice>>()
const lifetime = 15 * 60_000
const text = (s: unknown) => typeof s === 'string' ? s.trim() : ''
const key = (line: SupplierLine) => JSON.stringify([line.seller, line.code])

// Follow only the purchase links of the lines being offered. Partial receipts
// split one purchase across several records but still reserve the original sum.
// `sold`: also the lines other sales have used up, so whoever picked one hears that.
function available(box: Box, who: string, now: number, match: Parameters<typeof offersIn>[3], limit: number, sold = false) {
  const lines = new Map<string, SupplierLine>()
  offersIn(box, now, line => {
    if (lines.size >= limit || line.cents === undefined || !Number.isSafeInteger(line.cents) || line.cents < 0) return
    const row = box.one('row', line.row)
    if (line.row && (!row || row.bin || !sees(box, who, 'row', row))) return
    if (line.left !== undefined) {
      for (const reservation of box.one('supply', line.list)?.reservations ?? []) {
        if (reservation.at < line.read || reservation.code !== line.code) continue
        let buy = box.one('buy', reservation.buy)
        const seen = new Set<string>()
        while (buy && !seen.has(buy.id)) {
          seen.add(buy.id)
          if (buy.state !== 'off' && buy.placed && buy.from === line.seller) {
            for (const item of buy.lines) if (item.supplierCode === line.code) line.left -= item.count
          }
          buy = box.one('buy', buy.remainingBuy)
        }
      }
      line.left = Math.max(0, line.left)
      if (!line.left && !sold) return
    }
    lines.set(key(line), line)
  }, match)
  return lines
}

// An order may be years older than this purchase. Look up recent writes by the
// seller, then check the current order (a cancellation or undo must still count).
async function madeFrom(box: Box, keep: Keep, who: string, ids: Set<string>, now: number) {
  const recent = await keep.beside(run => [...run(
    "SELECT DISTINCT item FROM log INDEXED BY log_at WHERE at > ? AND kind = 'order' AND who = ?",
    now - lifetime, who,
  )])
  for (const { item } of recent) {
    const order = box.one('order', String(item))
    if (!order?.supplierPicks || order.state === 'cancelled') continue
    const picks = order.supplierPicks.filter(pick => pick.by === who && ids.has(pick.id) && (pick.expires ?? 0) > now)
    if (picks.length && sees(box, who, 'order', order)) return { order, picks }
  }
}

function reserve(box: Box, selected: SupplierLine[], buys: Buy[], by: string, at: number): Change[] {
  return [...new Set(selected.map(line => line.list))].map(id => {
    const list = box.one('supply', id)!
    const reservations = (list.reservations ?? []).filter(r => at - r.at <= LIST_FOR)
    for (const line of selected) {
      if (line.list !== id) continue
      const buy = buys.find(b => b.from === line.seller)!
      if (!reservations.some(r => r.buy === buy.id && r.code === line.code)) reservations.push({ code: line.code, buy: buy.id, at })
    }
    return change('supply', list, { ...list, reservations }, by, at)
  })
}

export async function supplierSale(box: Box, keep: Keep, who: string, body: ModuleCall['body'], commit: ModuleCall['commit'], filter?: string): Promise<ModuleReply> {
  const house = box.one('house', 'house')!, me = box.one('person', who), now = Date.now()
  const t = supplierWords(house.lang)
  const fail = (status: number, why: string) => ({ response: Response.json({ why }, { status }) })
  const stale = (why = t.changed) => ({ response: Response.json({ why, refresh: true }, { status: 409 }) })
  // What the seller does next is on the quote, so the answer leads there.
  const toQuote = (order: Order, why: string, more: object = {}) => ({ response: Response.json({ why, order: order.id, quote: true, ...more }, { status: 409 }) })
  const answerOn = (order: Order) => { const said = reviewOf(box, order)?.result; return !said ? t.pendingAsk : said.approved ? t.approved : t.declinedAsk }
  const allowed = house.settings?.rules?.buyToSell
  if (!me || me.left || me.agent || me.access === 'guest' || !allowed || (!isOwner(me) && !me.roles?.some(id => allowed.includes(id)))) return fail(403, t.denied)
  const limits = limitsOf(box, me)
  if (limits.some(limit => limit.withheld?.includes('orders.add') || !limit.roles.some(role => role.parts.orders?.add))) return fail(403, t.denied)
  const cache = choices.get(box) ?? new Map<string, Choice>()
  choices.set(box, cache)
  if (body.action === 'options') {
    const offers: OfferChoice[] = [], costs = !noSupplierPrices(box, limits), names = !hiddenSupplier(limits)
    const rows = new Set<string>(filter ? [filter] : Array.isArray(body.rows) ? body.rows.filter((v: unknown) => typeof v === 'string') : [])
    const search = fold(text(body.query)).split(/\s+/).filter(Boolean)
    const lines = available(box, who, now, (_seller, _code, row, name) => {
      if (rows.size) return !!row && rows.has(row)
      if (typeof body.propose === 'boolean' && body.propose === !!row) return false
      if (!search.length) return true
      const label = fold(row ? rowName(box, row) : name)
      return search.every(word => label.includes(word))
    }, rows.size ? Infinity : 20)
    const prior = new Map<string, string>()
    for (const [id, choice] of cache) {
      if (choice.expires <= now) cache.delete(id)
      else if (choice.who === who) prior.set(key(choice.line), id)
    }
    for (const line of lines.values()) {
      const previous = prior.get(key(line)), row = line.row
      const id = previous && same(cache.get(previous)?.line, line) ? previous : crypto.randomUUID()
      if (id !== previous) cache.set(id, { who, expires: now + lifetime, line })
      const supplier = names && box.one('row', line.seller)
      offers.push({ id, ...(row ? { row } : {}), name: row ? rowName(box, row) : line.name,
        ...(line.colour ? { colour: line.colour } : {}), ...(line.unit ? { unit: line.unit } : {}), ...(isDay(line.due) ? { due: line.due } : {}), ...(line.left !== undefined ? { left: line.left } : {}), read: line.read,
        ...(supplier && sees(box, who, 'row', supplier) ? { supplier: line.who } : {}),
        ...(costs ? { costCents: line.cents } : {}) })
    }
    return { value: { offers } }
  }
  if (!commit || (body.action !== 'check' && body.action !== 'place' && body.action !== 'review') || !Array.isArray(body.lines) || !body.lines.length) return fail(400, t.missing)
  const picks = body.lines, orderId = text(body.orderId), customer = text(body.row)
  for (const pick of picks) {
    if (!pick || typeof pick !== 'object' || typeof pick.choice !== 'string' || 'costPrice' in pick || 'supplierRow' in pick) return fail(400, t.missing)
  }
  // Preserve multiplicity and the target of each line without saving another copy of the customer's name.
  const requestKey = typeof body.requestKey === 'string' && body.requestKey.trim() ? body.requestKey.trim() : undefined
  const makeBill = Boolean(body.makeBill)
  const payParsed = parseBuyForSalePayments(body.payments)
  if (!payParsed.ok) return fail(400, t.missing)
  const press = fingerprint([body.action, orderId, text(body.who), ...(customer ? [customer] : []), makeBill, payParsed.payments, ...(requestKey ? [requestKey] : []), picks.map(pick => [pick.choice, pick.line, pick.count, pick.sellPrice, text(pick.name)])])
  const duplicate = (order: Order) => ({ response: Response.json({ why: t.duplicate, order: order.id }, { status: 409 }) })
  const priorByKey = requestKey ? findBuyForSaleByKey(box, requestKey) : undefined
  if (priorByKey?.order && sees(box, who, 'order', priorByKey.order)) {
    const sameBill = !makeBill || Boolean(priorByKey.bill)
    const samePays = priorByKey.payments.length === payParsed.payments.length && priorByKey.payments.every((p, i) => p.way === payParsed.payments[i]!.way && p.amount === payParsed.payments[i]!.amount)
    if (!sameBill || !samePays) return duplicate(priorByKey.order)
    return { value: { order: priorByKey.order.id, duplicate: true, ...(priorByKey.bill ? { bill: priorByKey.bill.id } : {}), ...(priorByKey.payments.length ? { payments: priorByKey.payments.map(p => p.id) } : {}) } }
  }
  const made = await madeFrom(box, keep, who, new Set(picks.map(pick => pick.choice)), now)
  if (made) {
    const { order, picks: used } = made
    if (used.some(pick => pick.press === press)) {
      const existingBill = box.all('bill').find(b => b.order === order.id && b.way === 'in' && b.state !== 'void')
      const existingPays = box.all('payment').filter(p => p.order === order.id && p.dir === 'in')
      return { value: { order: order.id, duplicate: true, ...(existingBill ? { bill: existingBill.id } : {}), ...(existingPays.length ? { payments: existingPays.map(p => p.id) } : {}), ...(body.action === 'review' ? { pending: true } : {}) } }
    }
    if (used.some(pick => !pick.review)) return duplicate(order)
    // The approved quote may proceed to placement with its original unexpired choices.
    if (orderId !== order.id) return toQuote(order, answerOn(order))
  }
  const wanted = new Set<string>(), resolved: Choice[] = []
  for (const pick of picks) {
    const choice = cache.get(pick.choice)
    if (!choice || choice.who !== who || choice.expires <= now) return stale()
    resolved.push(choice)
    wanted.add(key(choice.line))
  }
  const lines = available(box, who, now, (seller, code) => wanted.has(JSON.stringify([seller, code])), wanted.size, true)
  const old = box.one('order', orderId)
  if (orderId && (!old || !sees(box, who, 'order', old))) return fail(403, t.denied)
  const buyer = box.one('row', customer)
  if (customer && (!buyer || !sees(box, who, 'row', buyer))) return fail(400, t.missing)
  if (old && (!['draft','confirmed','ready'].includes(old.state) || old.currency !== house.currency)) return fail(409, t.denied)
  // A concurrent purchase changes the available amount too. Report the purchase first.
  if (old?.supplierBuys?.length) {
    const rows = new Set(resolved.flatMap(({ line }) => line.row ? [line.row] : []))
    for (const id of old.supplierBuys) {
      const buy = box.one('buy', id)
      if (buy && buy.state !== 'off' && buy.lines.some(line => rows.has(line.stock))) return duplicate(old)
    }
  }
  const selected: SupplierLine[] = [], input: BuyForSaleLineInput[] = [], ids: string[] = []
  const quantities = new Map<string, number>(), targeted = new Set<string>()
  for (const [index, pick] of picks.entries()) {
    const choice = resolved[index]!, id = key(choice.line), line = lines.get(id)
    // Less is left than they saw, at the price they saw.
    const short = line && line.left !== undefined && Number.isSafeInteger(pick.count) && (quantities.get(id) ?? 0) + pick.count > line.left && same({ ...line, left: 0 }, { ...choice.line, left: 0 })
    if (short) {
      const why = line.left ? fill(t.short, { n: line.left }) : t.soldOut
      return same(line, choice.line) ? { response: Response.json({ why, line: index }, { status: 409 }) } : stale(why)
    }
    if (!line || !same(line, choice.line)) {
      const changed = old?.supplierReview && line && line.cents !== choice.line.cents
      return stale(changed ? t.reviewChanged : t.changed)
    }
    const { count, sellPrice } = pick
    if (!Number.isSafeInteger(count) || count <= 0 || !Number.isSafeInteger(sellPrice) || sellPrice < 0 ||
        !Number.isSafeInteger(count * sellPrice) || !Number.isSafeInteger(count * line.cents!)) return fail(400, t.missing)
    const total = (quantities.get(id) ?? 0) + count
    quantities.set(id, total)
    if (old) {
      const item = old.lines.find(l => l.id === pick.line)
      if (!item || !line.row || item.stock !== line.row || item.count !== count || item.price !== sellPrice || targeted.has(item.id)) return stale()
      targeted.add(item.id)
    } else if (!line.row && !text(pick.name)) return fail(400, t.missing)
    ids.push(pick.choice)
    selected.push(line)
    input.push({ supplierRow: line.seller, supplierName: line.who, count, sellPrice,
      ...(line.row ? { stock: line.row } : { newProduct: { name: text(pick.name), supplierCode: line.code } }) })
  }
  const plan = planBuyForSale(box, me, { orderId, who: text(body.who), row: customer, lines: input }, now, selected)
  if (!plan.ok) return fail(409, plan.stop === 'already_ordered' ? t.duplicate : t.missing)
  let order = plan.order
  if (old?.state === 'draft') {
    const last = newest(old)
    if (last && isAhead(old, house.plans)) {
      return toQuote(old, supplierAsk(old) && !reviewOf(box, old)?.approved ? answerOn(old) : t.ahead)
    }
    order = { ...old, state: 'confirmed', steps: [...old.steps, { id: newId(), to: 'confirmed', by: who, at: now }],
      ...(old.quote ? { quote: { ...old.quote, step: 'yes', conversion: conversionKey(old) } } : {}),
      ...(last ? taken(last, quoteDay(box)) : {}) }
  }
  order = signed(who, 'order', old ?? null, order, box) as Order
  if (mayWrite(box, who, { of: 'order', was: old ?? null, now: order }) !== true) return fail(403, t.denied)
  const costs = new Map(selected.map((line, i) => [old ? picks[i].line : order.lines[i]!.id, line.cents!]))
  const book = withPurchaseCosts(box, costs), why = priceStop(book, order, who, 'preview')
  const reviewed = old && !isAhead(old, house.plans) && reviewOf(book, old)
  const summary = sumOf(order)
  const terms: SupplierTerms = selected.map((line, i) => {
    const id = old ? picks[i].line : order.lines[i]!.id, index = order.lines.findIndex(l => l.id === id)
    const item = order.lines[index]!, cost = line.cents!
    return { id, source: key(line), cost, price: item.price, profit: summary.lines[index]!.net - item.count * cost }
  }).sort((a, b) => a.id.localeCompare(b.id))
  const owners = box.all('person').filter(isOwner)
  const requested = old?.supplierReview, latest = old && newest(old)
  const prior = requested && requested.n === latest?.n ? requested : undefined
  const moved = prior && prior.customer !== customerOf(old!)
  const matches = prior && !moved && owners.some(owner => {
    const note = box.one('notice', prior.request + '-' + owner.id) as (Notice & { supplierTerms?: SupplierTerms }) | undefined
    return note?.to === owner.id && note.by === owner.id && same(note.supplierTerms, terms)
  })
  const expires = Math.min(...resolved.map(choice => choice.expires))
  const picksOf = (sale: Order) => [
    ...(sale.supplierPicks ?? []).filter(pick => pick.colour || (pick.expires ?? 0) > now),
    ...ids.map((id, i) => ({ id, by: who, press, expires, ...(body.action === 'review' ? { review: true as const } : {}),
      ...(old && body.action !== 'review' && selected[i]?.colour ? { colour: selected[i]!.colour, stock: selected[i]!.row } : {}),
      line: old ? picks[i].line as string : sale.lines[i]!.id })),
  ]
  const audit = () => {
    const words = [t.refused, me.name, (old ? order.number : t.newSale) + ' (' + order.who + ')', ...order.lines.map(l => l.words + ' · ' + l.count + ' × ' + l.price), order.currency].join(' · ')
    for (const owner of owners) box.put('notice', { id: 'sale-audit-' + newId(), to: owner.id, by: owner.id, at: now, words, ...(old ? { on: { of: 'order', id: old.id } } : {}) })
  }
  const reject = async (status: number, whyText: string) => {
    if (why) { audit(); await box.settled() }
    return fail(status, whyText)
  }
  // Another line may be refused first, for a price nobody knows. A loss on what is bought now still counts.
  const loss = why === 'loss' || !!why && terms.some(one => one.profit < 0)
  const canReview = owners.length > 0 && house.till?.agreedPrices === 'downToCost' && (!old || old.state === 'draft') && !plan.proposals.length && !isOwner(me)
  if (body.action === 'review') {
    if (!canReview || (!loss && !(prior && !matches))) return reject(403, t.denied)
    if (prior && matches) {
      if (why) { audit(); await box.settled() }
      return toQuote(old!, answerOn(old!))
    }
    const draft: Order = old ?? { ...order, state: 'draft', steps: [] }
    const version = versionOf(draft, who, now, quoteDay(box), house.plans), group = groupFor(box, draft.row)
    if (group) version.group = group.id
    const quote = { ...draft.quote, step: 'talk' as const, at: now, versions: [...(draft.quote?.versions ?? []), version] }
    const base = signed(who, 'order', old ?? null, { ...draft, quote }, box) as Order
    if (mayWrite(box, who, { of: 'order', was: old ?? null, now: base }) !== true) return fail(403, t.denied)
    const request = newId(), waiting = { ...base, supplierReview: { n: version.n, request, customer: customerOf(base) }, supplierPicks: picksOf(base) }
    const changes = [change('order', old ?? null, waiting, who, now)]
    for (const owner of owners) {
      const note: Notice & { supplierTerms: SupplierTerms } = { id: request + '-' + owner.id, by: owner.id, to: owner.id, at: now,
        on: { of: 'order', id: waiting.id }, words: t.pending + ' · ' + waiting.number, supplierTerms: terms }
      changes.push(change('notice', null, note, owner.id, now))
    }
    // Each owner already gets the attempted prices in this transaction.
    const problem = refused(book, changes, () => {})
    if (problem) return fail(409, problem)
    if (!await commit(changes)) return fail(409, t.waiting)
    // A repeated tap on a new quote must not create another draft.
    if (!old) for (const id of ids) cache.delete(id)
    return { value: { order: waiting.id, pending: true } }
  }
  if (prior && (!matches || !reviewed || !reviewed.approved)) {
    if (why) { audit(); await box.settled() }
    const reason = moved ? t.customerChanged : !matches ? t.reviewChanged : answerOn(old!)
    return toQuote(old!, reason, { review: canReview && !matches })
  }
  // Below what it costs, the yes counts only where the owner saw that supplier's price. Of anything else a quote's own yes is enough.
  const agreed = reviewed && reviewed.approved && (matches || !loss && (why === 'limit' || isOwner(box.one('person', reviewed.result?.by))))
  if (why && !agreed) {
    audit()
    await box.settled()
    const index = terms.findIndex(one => one.profit < 0)
    const line = index < 0 ? 0 : [...costs.keys()].indexOf(terms[index]!.id)
    return { response: Response.json({ why: priceMessage(book, why), line: house.till?.agreedPrices === 'downToCost' ? line : 0,
      review: canReview && loss }, { status: 403 }) }
  }
  const linked = { ...order, supplierBuys: [...(order.supplierBuys ?? []), ...plan.buys.map(b => b.id)], supplierPicks: picksOf(order) }
  const billPay = body.action === 'check'
    ? planSaleBillAndPayments(box, me, linked, { makeBill, payments: payParsed.payments, requestKey, orderIsNew: !old }, now)
    : planSaleBillAndPayments(box, me, linked, { makeBill, payments: payParsed.payments, requestKey, orderIsNew: !old }, now)
  if (!billPay.ok) return fail(billPay.stop === 'duplicate' ? 409 : 400, billPay.stop === 'duplicate' ? t.duplicate : t.missing)
  if (billPay.changes.some((c) => mayWrite(box, who, { of: c.of, was: c.was, now: c.now }) !== true)) return fail(403, t.denied)
  const changes: Change[] = [change('order', old ?? null, linked, who, now), ...plan.changes.filter(c => c.of !== 'order'), ...reserve(box, selected, plan.buys, who, now), ...billPay.changes]
  const problem = refused(book, changes, audit)
  if (problem) {
    await box.settled()
    return fail(409, problem)
  }
  if (body.action === 'check') return { value: { allowed: true } }
  if (!await commit(changes)) return fail(409, t.waiting)
  for (const id of ids) cache.delete(id)
  return { value: { order: order.id, ...(billPay.bill ? { bill: billPay.bill.id } : {}), ...(billPay.payments.length ? { payments: billPay.payments.map(p => p.id) } : {}) } }
}

type Pending = Change & { had: Change['was']; whole: Change['now'] }

// Add notices to the transaction that actually received or cancelled the goods.
// A partial receipt creates a new purchase. Follow its reverse link once here
// so a later cancellation only needs the purchases named on that order.
export function supplierNotices(box: World, step: Pending[], after: () => World) {
  const house = box.one('house', 'house')
  if (!house?.settings?.rules?.buyToSell) return
  const events = step.filter(({ of, had, whole }) =>
    of === 'buy' && (had as Buy)?.state === 'draft' && (whole as Buy)?.state === 'in' ||
    of === 'buy' && had && (had as Buy).state !== 'off' && (whole ? (whole as Buy).state === 'off' : (had as Buy).state === 'draft') ||
    of === 'productProposal' && (had as ProductProposal)?.state === 'pending' && (whole as ProductProposal)?.state === 'refused' ||
    of === 'order' && (had as Order)?.state !== 'cancelled' && (whole as Order)?.state === 'cancelled')
  if (!events.length) return
  const next = after(), t = supplierWords(house.lang)
  const edits = new Map(step.filter(s => s.of === 'buy').map(s => [s.item, s]))
  const buyOf = (id: string) => next.one('buy', id)
  function recipients(order: Order, by: string): string[] {
    const row = next.one('row', order.row), rule = row && follows(next, row, 'orders')
    const allowed = (id: string) => {
      const person = next.one('person', id)
      return !!person && works(person) && sees(next, id, 'order', order)
    }
    const assigned = rule ? sellers(next, row.values[rule.field]) : []
    const active = [...new Set(assigned)].filter(allowed)
    if (active.length) return active
    if (order.whose && allowed(order.whose)) return [order.whose]
    if (allowed(by)) return [by]
    return next.all('person').filter(isOwner).map(owner => owner.id).filter(allowed)
  }
  function tell(event: string, order: Order, to: string, words: string) {
    const id = event + '-' + to
    if (box.one('notice', id)) return
    const notice: Notice = { id, to, by: to, words, at: Date.now(), on: { of: 'order', id: order.id } }
    step.push({ ...change('notice', null, notice, to, notice.at), had: null, whole: notice })
  }
  const items = (buy: Buy) => buy.lines.map(line => line.count + ' × ' + line.words).join(', ')
  for (const event of events) {
    if (event.of === 'productProposal') {
      const asked = event.whole as ProductProposal, order = next.one('order', asked.order)
      if (order) for (const to of recipients(order, asked.by)) tell('refused-' + asked.id, order, to, [t.productRefused, order.number, asked.name].join(' · '))
    } else if (event.of === 'buy') {
      const buy = (event.whole ?? event.had) as Buy, order = next.one('order', buy.order)
      if (!order?.supplierBuys) continue
      let first = buy
      const seen = new Set<string>()
      while (first.rest && !seen.has(first.id)) {
        seen.add(first.id)
        const parent = box.one('buy', first.rest)
        if (!parent || parent.remainingBuy !== first.id) break
        first = parent
      }
      if (!order.supplierBuys.includes(first.id)) continue
      const people = recipients(order, first.by)
      if (buy.state !== 'in' || !event.whole) {
        // Taking back a partial receipt removes the purchase of the rest. Nothing was called off then.
        const undone = !event.whole && buy.rest && (edits.get(buy.rest)?.whole as Buy | null | undefined)?.state === 'draft'
        if (!undone) for (const to of people) tell('calledoff-' + buy.id, order, to, [t.calledOff, order.number, items(buy)].join(' · '))
        continue
      }
      // The change survives a retry. Receiving again after undo has a new change id.
      const rest = buy.remainingBuy && buyOf(buy.remainingBuy)
      for (const to of people) tell('received-' + event.id, order, to, [rest ? t.part : t.arrived, order.number, items(buy)].join(' · '))
    } else {
      const order = event.whole as Order, pending = new Map<string, string[]>()
      for (const id of order.supplierBuys ?? []) {
        const root = buyOf(id)
        if (!root) continue
        let buy = root
        const seen = new Set<string>()
        while (buy.remainingBuy && !seen.has(buy.id)) {
          seen.add(buy.id)
          const next = buyOf(buy.remainingBuy)
          if (!next || next.rest !== buy.id) break
          buy = next
        }
        if (buy.order === order.id && buy.state === 'draft' && buy.placed) for (const to of recipients(order, root.by)) pending.set(to, [...(pending.get(to) ?? []), items(buy)])
      }
      for (const [to, due] of pending) tell('cancelled-' + order.id, order, to, [t.cancelled, order.number, ...due].join(' · '))
    }
  }
}
