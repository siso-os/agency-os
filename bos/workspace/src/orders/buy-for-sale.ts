// origin: siso build. Seller-run buy-for-one-sale: pick the supplier line per item, write the price agreed with the
// customer, optionally propose a new product on the spot, and create linked supplier purchase drafts by hand from the
// sale (never waiting for a night job). Non-owners never see or enter supplier buying costs and cannot sell below cost.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Buy, BuyLine, Change, Order, OrderLine, Pair, Person, Row, Table } from '../base/model.ts'
import { newId } from '../base/model.ts'
import { nextNumber as nextBuyNumber } from '../buying/acts.ts'
import { peopleTables } from '../customers/door.ts'
import { unitCostOf } from '../making/cost.ts'
import { nextNumber as nextOrderNumber } from '../order-rules/api.ts'
import { offersIn, type TheirOffer } from '../supply/theirs.ts'
import { pairId, standsAt } from '../supply/pairs.ts'
import type { ProductProposal } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'> & Partial<Pick<Box, 'numbers'>>
export type BuyForSaleStop =
  | 'customer'
  | 'lines'
  | 'supplier'
  | 'product'
  | 'binned'
  | 'price'
  | 'count'
  | 'cost_owner'
  | 'loss'
  | 'order'
  | 'cancelled'
  | 'already_ordered'
  | 'owner'
  | 'state'
  | 'gone'
  | 'table'

const clean = (value: unknown) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')
const todayIso = (now: number) => new Date(now).toISOString().slice(0, 10)
const isOwner = (me: Person) => me.access === 'owner' && !me.agent

export interface PublicOffer {
  colour?: string
  row: string
  supplierRow: string
  supplierName: string
  code: string
  left?: number
  /** Only populated for owners; never leaked to non-owners. */
  costCents?: number
}

/** Supplier offers visible for buy-for-sale: strips supplier buying cost for non-owners. */
export function visibleSupplierOffers(here: Here, me: Person, rowFilter?: string, now = Date.now()): PublicOffer[] {
  const showCost = isOwner(me)
  const offers = offersIn(here, now)
  const out: PublicOffer[] = []
  for (const [row, list] of offers) {
    if (rowFilter && row !== rowFilter) continue
    for (const one of list) {
      out.push({
        row,
        supplierRow: one.seller,
        supplierName: one.who,
        code: one.code,
        ...(one.colour ? { colour: one.colour } : {}),
        ...(one.left !== undefined ? { left: one.left } : {}),
        ...(showCost && one.cents !== undefined ? { costCents: one.cents } : {}),
      })
    }
  }
  return out
}

export interface BuyForSaleLineInput {
  /** Existing catalogue row ID (omit when proposing a brand-new product on the spot). */
  stock?: string
  /** Propose a brand-new product inline if not yet in catalogue. */
  newProduct?: { name: string; code?: string; supplierCode?: string }
  /** Chosen supplier row ID for this line. */
  supplierRow: string
  supplierCode?: string
  supplierName?: string
  count: number
  /** Agreed selling price per unit in whole minor units. */
  sellPrice: number
  /** Optional supplier buying cost per unit (owner-only). */
  costPrice?: number
  tax?: string
  note?: string
}

export interface BuyForSaleInput {
  /** Attach linked purchases to an existing order/pre-order, OR omit to create a new sale + purchases together. */
  orderId?: string
  newOrderId?: string
  who?: string
  row?: string
  currency?: string
  channel?: string
  subSource?: string
  seller?: string
  note?: string
  lines: BuyForSaleLineInput[]
}

function knownUnitCost(here: Here, row: Row | undefined, offer: TheirOffer | undefined): number | undefined {
  if (offer?.cents !== undefined) return offer.cents
  if (!row) return undefined
  const unit = unitCostOf(here, row)
  return unit.known ? unit.total : undefined
}

type Asked = Pick<BuyForSaleLineInput, 'stock' | 'supplierRow' | 'supplierCode' | 'sellPrice'>
/** Is it sold for less than it costs? Asked of all there is, also for somebody who may not see a cost: they hear yes or no, never the number. */
export function underCost(here: Here, line: Asked, now = Date.now()): boolean {
  const row = here.one('row', clean(line.stock)), all = (offersIn(here, now).get(clean(line.stock)) ?? []).filter((one) => one.seller === clean(line.supplierRow) && (!line.supplierCode || one.code === line.supplierCode))
  const cost = knownUnitCost(here, row, all[0])
  return cost !== undefined && line.sellPrice < cost
}

/**
 * Seller-driven buy-for-sale: validates every line's supplier pick, agreed customer price, below-cost block for non-owners,
 * optional on-the-spot new-product proposals, and generates the customer order + one linked draft purchase per supplier.
 */
export function planBuyForSale(
  here: Here,
  me: Person,
  input: BuyForSaleInput,
  now = Date.now(),
  selected?: readonly TheirOffer[],
  loses: (line: Asked) => boolean = (line) => underCost(here, line, now),
): {
  ok: true
  order: Order
  buys: Buy[]
  proposals: ProductProposal[]
  changes: Change[]
} | { ok: false; stop: BuyForSaleStop } {
  const owner = isOwner(me)
  if (!Array.isArray(input.lines) || !input.lines.length) return { ok: false, stop: 'lines' }
  if (!owner && input.lines.some((line) => line.costPrice !== undefined)) return { ok: false, stop: 'cost_owner' }

  const existingOrder = input.orderId ? here.one('order', clean(input.orderId)) : undefined
  if (input.orderId && !existingOrder) return { ok: false, stop: 'order' }
  if (existingOrder?.state === 'cancelled') return { ok: false, stop: 'cancelled' }

  const who = existingOrder ? existingOrder.who : clean(input.who)
  if (!who) return { ok: false, stop: 'customer' }
  const customerRow = existingOrder ? existingOrder.row : clean(input.row) || undefined
  // Whoever is picked is one of the customers: not a product, not a supplier, and not somebody who was taken out.
  if (!existingOrder && customerRow) {
    const picked = here.one('row', customerRow)
    if (!picked || picked.bin || !peopleTables(here).some((one) => one.id === picked.table)) return { ok: false, stop: 'customer' }
  }
  const currency = existingOrder?.currency ?? (clean(input.currency) || here.one('house', 'house')?.currency || 'USD')
  const orderId = existingOrder?.id ?? (clean(input.newOrderId) || newId())

  const offers = selected ? undefined : offersIn(here, now)
  const existingBuys = selected
    ? (existingOrder?.supplierBuys ?? []).flatMap(id => { const buy = here.one('buy', id); return buy && buy.state !== 'off' ? [buy] : [] })
    : here.all('buy').filter((one) => one.order === orderId && one.state !== 'off')

  const orderLines: OrderLine[] = []
  const bySupplier = new Map<string, { supplierRow: string; supplierName: string; lines: BuyLine[] }>()
  const proposals: ProductProposal[] = []

  for (const [index, raw] of input.lines.entries()) {
    const picked = selected?.[index]
    const supplierRow = clean(raw.supplierRow)
    if (!supplierRow) return { ok: false, stop: 'supplier' }
    if (!Number.isFinite(raw.count) || raw.count <= 0) return { ok: false, stop: 'count' }
    if (!Number.isInteger(raw.sellPrice) || raw.sellPrice < 0) return { ok: false, stop: 'price' }
    if (raw.costPrice !== undefined && (!Number.isInteger(raw.costPrice) || raw.costPrice < 0)) return { ok: false, stop: 'price' }

    const supplierRec = here.one('row', supplierRow)
    const supplierName = clean(raw.supplierName) || (supplierRec ? rowName(here as Box, supplierRow) : '') || supplierRow
    const stockId = clean(raw.stock)

    if (stockId) {
      const product = here.one('row', stockId)
      if (!product) return { ok: false, stop: 'product' }
      if (product.bin) return { ok: false, stop: 'binned' }

      // Prevent duplicate manual purchase for the same SKU on the same order.
      if (existingOrder && existingBuys.some((b) => b.lines.some((l) => l.stock === stockId))) {
        return { ok: false, stop: 'already_ordered' }
      }

      const matches = (offers?.get(stockId) ?? []).filter(o => o.seller === supplierRow && (!raw.supplierCode || o.code === raw.supplierCode))
      if (!picked && (matches.length > 1 || (raw.supplierCode && !matches.length))) return { ok: false, stop: 'supplier' }
      const offer = picked ?? matches[0]
      const cost = raw.costPrice ?? knownUnitCost(here, product, offer)
      if (!picked && !owner && loses(raw)) return { ok: false, stop: 'loss' }

      const words = rowName(here as Box, stockId) || stockId
      orderLines.push({
        id: newId(),
        stock: stockId,
        ...(offer?.colour ? { colour: offer.colour } : {}),
        words,
        count: raw.count,
        price: raw.sellPrice,
        tax: clean(raw.tax) || '0',
        ...(clean(raw.note) ? { note: clean(raw.note) } : {}),
      })
      const buyPrice = picked?.cents ?? (owner ? (raw.costPrice ?? offer?.cents) : undefined)
      const group = bySupplier.get(supplierRow) ?? { supplierRow, supplierName, lines: [] }
      group.lines.push({
        id: newId(),
        stock: stockId,
        ...(offer?.colour ? { colour: offer.colour } : {}),
        words,
        count: raw.count,
        ...(offer ? { supplierCode: offer.code } : {}),
        ...(buyPrice !== undefined ? { price: buyPrice } : {}),
      })
      bySupplier.set(supplierRow, group)
    } else if (raw.newProduct) {
      const name = clean(raw.newProduct.name)
      if (!name || name.length > 160) return { ok: false, stop: 'product' }
      if (!owner && raw.costPrice !== undefined) return { ok: false, stop: 'cost_owner' }
      const propId = newId()
      const proposal: ProductProposal = {
        id: propId,
        name,
        ...(clean(raw.newProduct.code) ? { code: clean(raw.newProduct.code) } : {}),
        supplierRow,
        supplierName,
        ...(clean(raw.newProduct.supplierCode) ? { supplierCode: clean(raw.newProduct.supplierCode) } : {}),
        sellPrice: raw.sellPrice,
        currency,
        order: orderId,
        state: 'pending',
        by: me.id,
        at: now,
      }
      proposals.push(proposal)
      orderLines.push({
        id: propId,
        words: name,
        ...(picked?.colour ? { colour: picked.colour } : {}),
        count: raw.count,
        price: raw.sellPrice,
        tax: clean(raw.tax) || '0',
        ...(clean(raw.note) ? { note: clean(raw.note) } : {}),
      })
      const group = bySupplier.get(supplierRow) ?? { supplierRow, supplierName, lines: [] }
      group.lines.push({
        id: newId(),
        stock: `proposal:${propId}`,
        words: name,
        ...(picked?.colour ? { colour: picked.colour } : {}),
        count: raw.count,
        ...(picked ? { price: picked.cents, supplierCode: picked.code } : owner && raw.costPrice !== undefined ? { price: raw.costPrice } : {}),
      })
      bySupplier.set(supplierRow, group)
    } else {
      return { ok: false, stop: 'product' }
    }
  }

  const changes: Change[] = []
  let order: Order
  if (existingOrder) {
    order = existingOrder
  } else {
    const series = selected && here.numbers?.('order')
    order = {
      id: orderId,
      number: series ? String(Math.max(1000, series.highest('') ?? 0) + 1) : nextOrderNumber(here.all('order')),
      who,
      ...(customerRow ? { row: customerRow } : {}),
      lines: orderLines,
      currency,
      state: 'confirmed',
      steps: [{ id: newId(), to: 'confirmed', by: me.id, at: now }],
      ...(clean(input.channel) ? { channel: clean(input.channel) } : {}),
      ...(clean(input.subSource) ? { subSource: clean(input.subSource) } : {}),
      seller: clean(input.seller) || me.id,
      ...(clean(input.note) ? { note: clean(input.note) } : {}),
      ...(!selected ? { sellAhead: true } : {}),
      by: me.id,
      at: now,
    }
    changes.push({ id: newId(), of: 'order', item: order.id, was: null, now: order, by: me.id, at: now })
  }

  for (const proposal of proposals) {
    changes.push({ id: newId(), of: 'productProposal', item: proposal.id, was: null, now: proposal, by: me.id, at: now })
  }

  const buys: Buy[] = []
  const allBuys = selected ? [] : here.all('buy')
  const day = todayIso(now)
  const supplierCount = bySupplier.size
  for (const group of bySupplier.values()) {
    const number = selected ? 'P-' + order.number + '-' + ((order.supplierBuys?.length ?? 0) + buys.length + 1) : nextBuyNumber([...allBuys, ...buys])
    const buy: Buy = {
      id: newId(),
      number,
      from: group.supplierRow,
      who: group.supplierName,
      state: 'draft',
      day,
      currency,
      lines: group.lines,
      order: order.id,
      ...(selected ? { placed: { by: me.id, at: now } } : { sells: { by: 'list' as const, of: supplierCount } }),
      steps: [{ to: 'draft', by: me.id, at: now }],
      by: me.id,
      at: now,
    }
    buys.push(buy)
    changes.push({ id: newId(), of: 'buy', item: buy.id, was: null, now: buy, by: me.id, at: now })
  }

  return { ok: true, order, buys, proposals, changes }
}

function findGoodsTable(here: Here): Table | undefined {
  return here.all('table').find((t) => Boolean(t.sell)) ?? here.all('table')[0]
}

/** Owner approves or refuses an on-the-spot new product proposal; approval creates the catalogue Row atomically. */
export function planDecideProductProposal(
  here: Here,
  me: Person,
  input: { id: string; approved: boolean; note?: string; table?: string },
  now = Date.now(),
): { ok: true; proposal: ProductProposal; changes: Change[] } | { ok: false; stop: BuyForSaleStop } {
  if (!isOwner(me)) return { ok: false, stop: 'owner' }
  const was = here.one('productProposal', clean(input.id))
  if (!was) return { ok: false, stop: 'gone' }
  if (was.state !== 'pending') return { ok: false, stop: 'state' }
  const note = clean(input.note).slice(0, 500) || undefined

  if (!input.approved) {
    const next: ProductProposal = { ...was, state: 'refused', decidedBy: me.id, decidedAt: now, ...(note ? { note } : {}) }
    return {
      ok: true,
      proposal: next,
      changes: [{ id: newId(), of: 'productProposal', item: was.id, was, now: next, by: me.id, at: now }],
    }
  }

  // A different proposal or a manual pairing may have won while this one waited.
  const pair = was.supplierCode ? here.one('pair', pairId(was.supplierRow, was.supplierCode))
    ?? here.all('pair').find(one => one.seller === was.supplierRow && one.code === was.supplierCode) : undefined
  const held = standsAt(pair).held, rowId = held?.row ?? newId()
  const changes: Change[] = []
  if (held) {
    const product = here.one('row', rowId)
    if (!product || product.bin) return { ok: false, stop: 'product' }
  } else {
    const table = input.table ? here.one('table', clean(input.table)) : findGoodsTable(here)
    if (!table) return { ok: false, stop: 'table' }
    const nameField = table.fields.find((f) => f.type === 'text')?.id ?? table.fields[0]?.id ?? 'name'
    const values: Record<string, unknown> = { [nameField]: was.name }
    if (table.sell?.price) values[table.sell.price] = was.sellPrice
    if (table.sell?.code && was.code) values[table.sell.code] = was.code

    const maxOrder = here.all('row').filter((r) => r.table === table.id).reduce((n, r) => Math.max(n, r.order), 0)
    const row: Row = { id: rowId, table: table.id, order: maxOrder + 1, values, by: me.id, at: now, made: now }
    changes.push({ id: newId(), of: 'row', item: rowId, was: null, now: row, by: me.id, at: now })
    if (was.supplierCode) {
      const step = { id: newId(), to: 'held' as const, row: rowId, by: me.id, at: now, how: 'hand' as const }
      const next: Pair = pair ? { ...pair, steps: [...pair.steps, step] } :
        { id: pairId(was.supplierRow, was.supplierCode), seller: was.supplierRow, code: was.supplierCode, steps: [step], by: me.id, at: now }
      changes.push({ id: newId(), of: 'pair', item: next.id, was: pair ?? null, now: next, by: me.id, at: now })
    }
  }
  const next: ProductProposal = {
    ...was,
    state: 'approved',
    createdRow: rowId,
    decidedBy: me.id,
    decidedAt: now,
    ...(note ? { note } : {}),
  }
  return {
    ok: true,
    proposal: next,
    changes: [
      ...changes,
      { id: newId(), of: 'productProposal', item: was.id, was, now: next, by: me.id, at: now },
      ...leadTo(here, me, was, rowId, now),
    ],
  }
}

/** The sale and the purchases still under way are for the product itself from now on, so what comes in lands on its stock. */
function leadTo(here: Here, me: Person, asked: ProductProposal, row: string, now: number): Change[] {
  const out: Change[] = [], order = asked.order ? here.one('order', asked.order) : undefined
  // New proposals use the proposal id on the sale line. Only older records need a name match.
  const exact = order?.lines.findIndex(line => line.id === asked.id && !line.stock) ?? -1
  const at = order?.state === 'cancelled' ? -1 : exact >= 0 ? exact :
    order?.lines.findIndex(line => !line.stock && line.words === asked.name && line.price === asked.sellPrice) ?? -1
  if (order && at >= 0) out.push({ id: newId(), of: 'order', item: order.id, was: order, now: { ...order, lines: order.lines.map((line, n) => (n === at ? { ...line, stock: row } : line)) }, by: me.id, at: now })
  for (const buy of here.all('buy')) {
    if (buy.state === 'in' || buy.state === 'off' || !buy.lines.some((line) => line.stock === `proposal:${asked.id}`)) continue
    out.push({ id: newId(), of: 'buy', item: buy.id, was: buy, now: { ...buy, lines: buy.lines.map((line) => (line.stock === `proposal:${asked.id}` ? { ...line, stock: row } : line)) }, by: me.id, at: now })
  }
  return out
}

export function wrongProductProposal(
  me: Person,
  was: ProductProposal | null,
  now: ProductProposal | null,
): 'fixed' | 'name' | 'owner' | undefined {
  if (!now) return 'fixed'
  if (!was) {
    if (now.by !== me.id) return 'name'
    if (now.state !== 'pending' || !clean(now.name) || !clean(now.supplierRow) || !Number.isInteger(now.sellPrice) || now.sellPrice < 0) return 'fixed'
    if (now.decidedBy || now.decidedAt || now.createdRow) return 'fixed'
    return undefined
  }
  if (
    was.by !== now.by ||
    was.at !== now.at ||
    was.name !== now.name ||
    was.supplierRow !== now.supplierRow ||
    was.sellPrice !== now.sellPrice ||
    was.currency !== now.currency ||
    was.order !== now.order
  ) {
    return 'fixed'
  }
  if (was.state === 'pending' && (now.state === 'approved' || now.state === 'refused')) {
    if (!isOwner(me)) return 'owner'
    if (now.decidedBy !== me.id || typeof now.decidedAt !== 'number') return 'name'
    return undefined
  }
  return 'fixed'
}
