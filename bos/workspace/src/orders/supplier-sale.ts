// Shop only. Resolve the seller's short-lived picks inside the server's write
// turn. Supplier identity and prices never make a round trip through the form.
import type { Box } from '../base/box.ts'
import { isOwner, works, type World } from '../base/line.ts'
import { fold } from '../base/fold.ts'
import { fill } from '../base/money-say.ts'
import { rowName } from '../base/links.ts'
import { same } from '../base/merge.ts'
import { newId, type Buy, type Change, type Notice, type Off, type Order, type OrderLine } from '../base/model.ts'
import type { ModuleCall, ModuleReply } from '../base/server-kind.ts'
import { isDay } from '../fields/comes.ts'
import { sumOf, conversionKey, customerOf, quoteDay, reviewOf, supplierAsk, priceMessage, priceStop, withPurchaseCosts } from '../order-rules/api.ts'
import { sellersOf } from '../buying/find.ts'
import { unitCostOf } from '../making/cost.ts'
import { groupFor } from '../trade/terms.ts'
import { refused } from '../people/refused.ts'
import { follows, sellers, hiddenSupplier, limitsOf, noSupplierPrices } from '../roles/api.ts'
import { fingerprint } from '../server/effect.ts'
import type { Keep } from '../server/sql.ts'
import { mayWrite, sees, signed } from '../server/sight.ts'
import { freshFor, offersIn, type SupplierLine } from '../supply/theirs.ts'
import { isAhead, newest, taken, versionOf } from '../trade/versions.ts'
import { change } from '../yes/gate.ts'
import { findBuyForSaleByKey, parseBuyForSalePayments, planBuyForSale, planSaleBillAndPayments, type BuyForSaleLineInput } from './buy-for-sale.ts'
import type { ProductProposal } from './kinds.ts'
import { supplierWords, type OfferChoice, type SupplierTerms } from './supplier-words.ts'

type OfferEntry = { kind?: 'offer'; who: string; expires: number; line: SupplierLine }
type ManualEntry = { kind: 'manual'; who: string; expires: number; seller: string; sellerName: string; row?: string }
type Choice = OfferEntry | ManualEntry
const choices = new WeakMap<Box, Map<string, Choice>>()
const lifetime = 15 * 60_000
const text = (s: unknown) => typeof s === 'string' ? s.trim() : ''
const key = (line: Pick<SupplierLine, 'seller' | 'code' | 'row'>) => JSON.stringify([line.seller, line.code, line.row])
// Several colours may be sold from one line of theirs: what it has left is for all of them together.
const lineOf = (line: SupplierLine) => JSON.stringify([line.seller, line.code])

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
    const reservations = (list.reservations ?? []).filter(r => at - r.at <= freshFor(list))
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
  const fail = (status: number, why: string, more?: object) => ({ response: Response.json({ why, ...more }, { status }) })
  const stale = (why = t.changed) => ({ response: Response.json({ why, refresh: true }, { status: 409 }) })
  // What the seller does next is on the quote, so the answer leads there.
  const toQuote = (order: Order, why: string, more: object = {}) => ({ response: Response.json({ why, order: order.id, quote: true, ...more }, { status: 409 }) })
  const answerOn = (order: Order) => { const said = reviewOf(box, order)?.result; return !said ? t.pendingAsk : said.approved ? t.approved : t.declinedAsk }
  const allowed = house.settings?.rules?.buyToSell
  const whoNames = () => allowed ? box.all('role').filter(r => allowed.includes(r.id)).map(r => r.name).filter(Boolean) : []
  if (!me || me.left || me.agent || me.access === 'guest' || !allowed || (!isOwner(me) && !me.roles?.some(id => allowed.includes(id)))) return fail(403, t.denied, { who: whoNames() })
  const limits = limitsOf(box, me)
  if (limits.some(limit => limit.withheld?.includes('orders.add') || !limit.roles.some(role => role.parts.orders?.add))) return fail(403, t.denied, { who: whoNames() })
  const cache = choices.get(box) ?? new Map<string, Choice>()
  choices.set(box, cache)
  if (body.action === 'suppliers') {
    if (hiddenSupplier(limits)) return { value: { suppliers: [] } }
    const search = fold(text(body.query)).split(/\s+/).filter(Boolean)
    const suppliers = sellersOf(box).filter(one => {
      const row = box.one('row', one.id)
      if (!row || row.bin || !sees(box, who, 'row', row)) return false
      if (!search.length) return true
      const label = fold(one.name)
      return search.every(word => label.includes(word))
    }).slice(0, 50).map(({ id, name }) => ({ id, name }))
    return { value: { suppliers } }
  }
  if (body.action === 'manual-choice') {
    if (hiddenSupplier(limits)) return fail(403, t.denied)
    const sellerId = text(body.seller), rowId = text(body.row)
    const sellerRow = sellersOf(box).some(one => one.id === sellerId) ? box.one('row', sellerId) : undefined
    if (!sellerRow || sellerRow.bin || !sees(box, who, 'row', sellerRow)) return fail(400, t.missing)
    const productRow = rowId ? box.one('row', rowId) : undefined
    if (rowId && (!productRow || productRow.bin || !sees(box, who, 'row', productRow))) return fail(400, t.missing)
    for (const [id, entry] of cache) if (entry.expires <= now) cache.delete(id)
    const id = crypto.randomUUID(), sellerName = rowName(box, sellerRow.id)
    cache.set(id, { kind: 'manual', who, expires: now + lifetime, seller: sellerRow.id, sellerName, ...(productRow ? { row: productRow.id } : {}) })
    return { value: { choice: { id, manual: true as const, ...(productRow ? { row: productRow.id } : {}), name: productRow ? rowName(box, productRow.id) : '', supplier: sellerName, read: now } satisfies OfferChoice } }
  }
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
      else if (choice.who === who && choice.kind !== 'manual') prior.set(key(choice.line), id)
    }
    for (const line of lines.values()) {
      const previous = prior.get(key(line)), row = line.row
      const existing = previous ? cache.get(previous) : undefined
      const id = existing && existing.kind !== 'manual' && same(existing.line, line) ? previous! : crypto.randomUUID()
      if (id !== previous) cache.set(id, { kind: 'offer', who, expires: now + lifetime, line })
      const supplier = names && box.one('row', line.seller)
      offers.push({ id, ...(row ? { row } : {}), name: row ? rowName(box, row) : line.name,
        ...(line.colour ? { colour: line.colour } : {}), ...(line.unit ? { unit: line.unit } : {}), ...(isDay(line.due) ? { due: line.due } : {}), ...(line.ask ? { ask: line.ask } : line.left !== undefined ? { left: line.left } : {}), read: line.read,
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
  const press = fingerprint([body.action, orderId, text(body.who), ...(customer ? [customer] : []), makeBill, payParsed.payments, ...(body.editLines ? [true, body.removedLines ?? []] : []), ...(requestKey ? [requestKey] : []), picks.map(pick => [pick.choice, pick.line, pick.count, pick.sellPrice, pick.off ?? null, text(pick.name)])])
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
    if (choice.kind !== 'manual') wanted.add(key(choice.line))
  }
  const lines = wanted.size ? available(box, who, now, (seller, code, row) => wanted.has(key({ seller, code, row })), wanted.size, true) : new Map<string, SupplierLine>()
  const old = box.one('order', orderId)
  if (orderId && (!old || !sees(box, who, 'order', old))) return fail(403, t.denied)
  const buyer = box.one('row', customer)
  if (customer && (!buyer || !sees(box, who, 'row', buyer))) return fail(400, t.missing)
  if (old && (!['draft','confirmed','ready'].includes(old.state) || old.currency !== house.currency)) return fail(409, t.denied)
  // A concurrent purchase changes the available amount too. Report the purchase first.
  if (old?.supplierBuys?.length) {
    const rows = new Set(resolved.flatMap(entry => {
      const row = entry.kind === 'manual' ? entry.row : entry.line.row
      return row ? [row] : []
    }))
    for (const id of old.supplierBuys) {
      const buy = box.one('buy', id)
      if (buy && buy.state !== 'off' && buy.lines.some(line => rows.has(line.stock))) return duplicate(old)
    }
  }
  const selected: (SupplierLine | undefined)[] = [], input: BuyForSaleLineInput[] = [], ids: string[] = []
  const allowedSellers = resolved.some(entry => entry.kind === 'manual') ? new Set(sellersOf(box).map(one => one.id)) : undefined
  const allowEditLines = Boolean(old && body.editLines === true && old.state === 'draft' && !old.supplierReview && !old.quote)
  const removedSet = new Set<string>(allowEditLines && Array.isArray(body.removedLines) ? body.removedLines.filter((v: unknown): v is string => typeof v === 'string') : [])
  const quantities = new Map<string, number>(), targeted = new Set<string>(), editPatches = new Map<string, Partial<OrderLine>>(), addedLines: OrderLine[] = []
  const cleanOff = (raw: unknown, count: number, sellPrice: number): Off | undefined | 'bad' => {
    if (raw === undefined || raw === null) return undefined
    if (typeof raw !== 'object') return 'bad'
    const rec = raw as { percent?: unknown; cents?: unknown }
    if ('percent' in rec && rec.percent !== undefined) {
      const p = Number(rec.percent)
      return typeof rec.percent === 'string' && Number.isFinite(p) && p > 0 && p <= 100 ? { percent: rec.percent } : 'bad'
    }
    if ('cents' in rec && rec.cents !== undefined) {
      return typeof rec.cents === 'number' && Number.isSafeInteger(rec.cents) && rec.cents >= 0 && rec.cents <= count * sellPrice ? (rec.cents > 0 ? { cents: rec.cents } : undefined) : 'bad'
    }
    return undefined
  }
  for (const [index, pick] of picks.entries()) {
    const choice = resolved[index]!, { count, sellPrice } = pick
    if (choice.kind === 'manual') {
      if (hiddenSupplier(limits)) return fail(403, t.denied)
      const sellerRow = allowedSellers?.has(choice.seller) ? box.one('row', choice.seller) : undefined
      if (!sellerRow || sellerRow.bin || !sees(box, who, 'row', sellerRow)) return stale()
      const productRow = choice.row ? box.one('row', choice.row) : undefined
      if (choice.row && (!productRow || productRow.bin || !sees(box, who, 'row', productRow))) return stale()
      if (!Number.isSafeInteger(count) || count <= 0 || !Number.isSafeInteger(sellPrice) || sellPrice < 0 || !Number.isSafeInteger(count * sellPrice)) return fail(400, t.missing)
      const off = allowEditLines ? cleanOff(pick.off, count, sellPrice) : undefined
      if (off === 'bad') return fail(400, t.missing)
      if (old && !allowEditLines) {
        const item = old.lines.find(l => l.id === pick.line)
        if (!item || !choice.row || item.stock !== choice.row || item.count !== count || item.price !== sellPrice || targeted.has(item.id)) return stale()
        targeted.add(item.id)
      } else if (old && allowEditLines) {
        if (pick.line) {
          const item = old.lines.find(l => l.id === pick.line)
          if (!item || targeted.has(item.id) || removedSet.has(item.id)) return stale()
          targeted.add(item.id)
          const words = choice.row ? (rowName(box, choice.row) || item.words) : text(pick.name)
          if (!words) return fail(400, t.missing)
          editPatches.set(item.id, { ...(choice.row ? { stock: choice.row } : { stock: undefined }), words, count, price: sellPrice, off })
        } else {
          const words = choice.row ? rowName(box, choice.row) : text(pick.name)
          if (!words) return fail(400, t.missing)
          addedLines.push({ id: newId(), ...(choice.row ? { stock: choice.row } : {}), words, count, price: sellPrice, tax: '0', ...(off ? { off } : {}) })
        }
      } else if (!choice.row && !text(pick.name)) return fail(400, t.missing)
      ids.push(pick.choice)
      selected.push(undefined)
      input.push({ supplierRow: choice.seller, supplierName: rowName(box, choice.seller) || choice.sellerName, count, sellPrice,
        ...(choice.row ? { stock: choice.row } : { newProduct: { name: text(pick.name) } }) })
      continue
    }
    const id = lineOf(choice.line), line = lines.get(key(choice.line))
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
    if (!Number.isSafeInteger(count) || count <= 0 || !Number.isSafeInteger(sellPrice) || sellPrice < 0 ||
        !Number.isSafeInteger(count * sellPrice) || !Number.isSafeInteger(count * line.cents!)) return fail(400, t.missing)
    const off = allowEditLines ? cleanOff(pick.off, count, sellPrice) : undefined
    if (off === 'bad') return fail(400, t.missing)
    const total = (quantities.get(id) ?? 0) + count
    quantities.set(id, total)
    if (old && !allowEditLines) {
      const item = old.lines.find(l => l.id === pick.line)
      if (!item || !line.row || item.stock !== line.row || item.count !== count || item.price !== sellPrice || targeted.has(item.id)) return stale()
      targeted.add(item.id)
    } else if (old && allowEditLines) {
      if (pick.line) {
        const item = old.lines.find(l => l.id === pick.line)
        if (!item || targeted.has(item.id) || removedSet.has(item.id)) return stale()
        targeted.add(item.id)
        const words = line.row ? (rowName(box, line.row) || item.words) : text(pick.name)
        if (!words) return fail(400, t.missing)
        editPatches.set(item.id, { ...(line.row ? { stock: line.row } : { stock: undefined }), words, count, price: sellPrice, off })
      } else {
        const words = line.row ? rowName(box, line.row) : text(pick.name)
        if (!words) return fail(400, t.missing)
        addedLines.push({ id: newId(), ...(line.row ? { stock: line.row } : {}), words, count, price: sellPrice, tax: '0', ...(off ? { off } : {}) })
      }
    } else if (!line.row && !text(pick.name)) return fail(400, t.missing)
    ids.push(pick.choice)
    selected.push(line)
    input.push({ supplierRow: line.seller, supplierName: line.who, count, sellPrice,
      ...(line.row ? { stock: line.row } : { newProduct: { name: text(pick.name), supplierCode: line.code } }) })
  }
  const plan = planBuyForSale(box, me, { orderId, who: text(body.who), row: customer, lines: input }, now, selected)
  if (!plan.ok) return fail(409, plan.stop === 'already_ordered' ? t.duplicate : t.missing)
  let order = plan.order
  const addedIdByPick = new Map<number, string>()
  if (old && allowEditLines) {
    let pIdx = 0
    const proposalIdByPick = new Map<number, string>()
    for (let i = 0; i < selected.length; i++) {
      const entry = resolved[i]!
      const row = entry.kind === 'manual' ? entry.row : selected[i]?.row
      if (!row) proposalIdByPick.set(i, plan.proposals[pIdx++]?.id ?? '')
    }
    let addedCursor = 0
    const nextAdded = addedLines.map((line) => {
      const idx = picks.findIndex((p, pi) => !p.line && pi >= addedCursor && (addedCursor = pi + 1) > 0)
      const propId = proposalIdByPick.get(idx)
      const id = propId || line.id
      if (idx >= 0) addedIdByPick.set(idx, id)
      return { ...line, id }
    })
    const kept = old.lines.filter((l) => !removedSet.has(l.id)).map((l) => {
      const patch = editPatches.get(l.id)
      if (!patch) return l
      const { off, stock, ...rest } = patch
      const base: OrderLine = { ...l, ...rest }
      if (stock) base.stock = stock; else delete base.stock
      if (off) base.off = off; else delete base.off
      return base
    })
    const nextLines = [...kept, ...nextAdded]
    if (!nextLines.length) return fail(400, t.missing)
    order = { ...order, lines: nextLines }
  }
  if (old?.state === 'draft') {
    const last = newest(old)
    if (last && isAhead(old, house.plans)) {
      return toQuote(old, supplierAsk(old) && !reviewOf(box, old)?.approved ? answerOn(old) : t.ahead)
    }
    order = { ...order, state: 'confirmed', steps: [...old.steps, { id: newId(), to: 'confirmed', by: who, at: now }],
      ...(old.quote ? { quote: { ...old.quote, step: 'yes', conversion: conversionKey(old) } } : {}),
      ...(last ? taken(last, quoteDay(box)) : {}) }
  }
  order = signed(who, 'order', old ?? null, order, box) as Order
  if (mayWrite(box, who, { of: 'order', was: old ?? null, now: order }) !== true) return fail(403, t.denied)
  const targetLineId = (i: number) => old ? (allowEditLines ? (picks[i].line ?? addedIdByPick.get(i) ?? '') : picks[i].line) : order.lines[i]!.id
  const costs = new Map(selected.flatMap((line, i) => line?.cents !== undefined ? [[targetLineId(i), line.cents]] as const : []))
  const book = withPurchaseCosts(box, costs), why = priceStop(book, order, who, 'preview')
  const reviewed = old && !isAhead(old, house.plans) && reviewOf(book, old)
  const summary = sumOf(order)
  const terms: SupplierTerms = selected.flatMap((line, i) => {
    const id = targetLineId(i), index = order.lines.findIndex(l => l.id === id)
    if (index < 0) return []
    const item = order.lines[index]!
    const entry = resolved[i]!
    const cost = line?.cents ?? (item.stock ? (u => u.known ? u.total : undefined)(unitCostOf(box, box.one('row', item.stock)!)) : undefined)
    if (cost === undefined) return []
    const source = line ? key(line) : 'manual:' + (entry.kind === 'manual' ? entry.seller : '')
    return [{ id, source, cost, price: item.price, profit: (summary.lines[index]?.net ?? 0) - item.count * cost }]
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
      line: targetLineId(i) as string })),
  ]
  const audit = () => {
    // Record who and which products only — never prices or amounts.
    const words = [t.refused, me.name, old ? order.number : t.newSale, ...order.lines.map(l => l.words)].join(' · ')
    for (const owner of owners) box.put('notice', { id: 'sale-audit-' + newId(), to: owner.id, by: owner.id, at: now, words, ...(old ? { on: { of: 'order', id: old.id } } : {}) })
  }
  const reject = async (status: number, whyText: string) => {
    if (why) { audit(); await box.settled() }
    return fail(status, whyText)
  }
  // Another line may be refused first, for a price nobody knows. A loss on what is bought now still counts.
  const loss = why === 'loss' || !!why && terms.some(one => one.profit < 0)
  const canReview = owners.length > 0 && (house.till?.agreedPrices === 'downToCost' || house.till?.agreedByRole?.[me.roles?.[0] ?? ''] === 'downToCost' || (me.roles ?? []).some(id => house.till?.agreedByRole?.[id] === 'downToCost') || house.sellingPolicy?.allowUnknownCost === true) && (!old || old.state === 'draft') && !plan.proposals.length && !isOwner(me)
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
    const line = index < 0 ? 0 : Math.max(0, order.lines.findIndex(l => l.id === terms[index]!.id))
    return { response: Response.json({ why: priceMessage(book, why), line: house.till?.agreedPrices === 'downToCost' ? line : 0,
      review: canReview && loss }, { status: 403 }) }
  }
  const linked = { ...order, supplierBuys: [...(order.supplierBuys ?? []), ...plan.buys.map(b => b.id)], supplierPicks: picksOf(order) }
  const billPay = planSaleBillAndPayments(box, me, linked, { makeBill, payments: payParsed.payments, requestKey, orderIsNew: !old }, now)
  if (!billPay.ok) return fail(billPay.stop === 'duplicate' ? 409 : 400, billPay.stop === 'duplicate' ? t.duplicate : t.missing)
  if (billPay.changes.some((c) => mayWrite(box, who, { of: c.of, was: c.was, now: c.now }) !== true)) return fail(403, t.denied)
  const offerLines = selected.filter((line): line is SupplierLine => !!line)
  const changes: Change[] = [change('order', old ?? null, linked, who, now), ...plan.changes.filter(c => c.of !== 'order'), ...reserve(box, offerLines, plan.buys, who, now), ...billPay.changes]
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
  const byItself = !!house?.sellingPolicy?.buyShort
  if (!house || (!house.settings?.rules?.buyToSell && !byItself)) return
  const events = step.filter(({ of, had, whole }) =>
    of === 'buy' && (had as Buy)?.state === 'draft' && (whole as Buy)?.state === 'in' ||
    byItself && of === 'buy' && !!(whole as Buy)?.sells?.itself && !(had as Buy)?.placed && !!(whole as Buy).placed && (whole as Buy).state === 'draft' ||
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
      if (!order) continue
      let first = buy
      const seen = new Set<string>()
      while (first.rest && !seen.has(first.id)) {
        seen.add(first.id)
        const parent = box.one('buy', first.rest)
        if (!parent || parent.remainingBuy !== first.id) break
        first = parent
      }
      // A purchase the shop wrote by itself is told of once somebody ordered it. Before that nothing happened for whoever sold.
      const own = byItself && !!first.sells?.itself
      if (!own && !order.supplierBuys?.includes(first.id)) continue
      const people = recipients(order, first.by)
      if (own && buy.state === 'draft' && event.whole) {
        for (const to of people) tell('ordered-' + buy.id, order, to, [t.ordered, order.number, items(buy)].join(' · '))
        continue
      }
      if (own && buy.state !== 'in' && !(event.had as Buy | null)?.placed) continue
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
