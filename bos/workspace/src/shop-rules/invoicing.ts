import { allocateDiscount, currency, ensure, identifier, minor, OrderError } from "./money.ts"

export type Item = { lineId?: string; sku: string; quantity: bigint }
export type QuoteRequest = {
  id: string
  currency: string
  items: Item[]
  discountMinor?: bigint
}

export type Line = Item & {
  cost_basis_minor?: bigint
  unitMinor: bigint
  discountMinor: bigint
  netMinor: bigint
  taxMinor: bigint
  discount_floor_minor: bigint
}

export type Invoice = {
  id: string
  currency: string
  lines: Line[]
  subtotalMinor: bigint
  discountMinor: bigint
  taxMinor: bigint
  totalMinor: bigint
}

export class FloorRefusal extends OrderError {}

export function validateItems(items: Item[]) {
  ensure(Array.isArray(items) && items.length > 0, "items required")
  const seen = new Map<string, Set<string | undefined>>()
  return items.map(item => {
    const sku = identifier(item?.sku)
    const lineId = item.lineId === undefined ? undefined : identifier(item.lineId)
    const ids = seen.get(sku) ?? new Set<string | undefined>()
    ensure(!ids.size || (lineId !== undefined && !ids.has(undefined) && !ids.has(lineId)),
      "duplicate SKU requires distinct line IDs")
    ids.add(lineId)
    seen.set(sku, ids)
    return { sku, quantity: minor(item.quantity, 1n), ...(lineId && { lineId }) }
  })
}

export type Pricing = {
  // Facts supplied by the host at quote time, independent of the buyer's request.
  price(item: Item, currency: string): { unitMinor: bigint; floorMinor: bigint; costMinor?: bigint }
  tax(line: Item & { currency: string; netMinor: bigint }): bigint
}

export function priceQuote(
  request: QuoteRequest, adapters: Pricing, overrideFloor = false,
): Invoice {
  const id = identifier(request.id)
  const code = currency(request.currency)
  const items = validateItems(request.items)
  const discountMinor = request.discountMinor === undefined ? 0n : minor(request.discountMinor)
  const priced = items.map(item => {
    const { unitMinor, floorMinor, costMinor } = adapters.price(item, code)
    return { ...item, unitMinor: minor(unitMinor), discount_floor_minor: minor(floorMinor),
      ...(costMinor == null ? {} : { cost_basis_minor: minor(costMinor) }) }
  })
  const gross = priced.map(line => line.quantity * line.unitMinor)
  const subtotalMinor = minor(gross.reduce((sum, n) => sum + n, 0n))
  const discounts = allocateDiscount(discountMinor, gross)
  const lines = priced.map((line, index) => {
    const netMinor = gross[index]! - discounts[index]!
    // An override may waive margin only when we know the actual cost.
    const cost = line.cost_basis_minor ?? line.discount_floor_minor
    if (netMinor < cost * line.quantity || (!overrideFloor && netMinor < line.discount_floor_minor * line.quantity))
      throw new FloorRefusal("below price floor")
    const taxMinor = minor(adapters.tax({ sku: line.sku, quantity: line.quantity, currency: code, netMinor }))
    return { ...line, discountMinor: discounts[index]!, netMinor, taxMinor }
  })
  const taxMinor = lines.reduce((sum, line) => sum + line.taxMinor, 0n)
  const totalMinor = minor(subtotalMinor - discountMinor + taxMinor)
  return { id, currency: code, lines, subtotalMinor, discountMinor, taxMinor, totalMinor }
}

export type CreditNote = {
  id: string
  invoiceId: string
  currency: string
  lines: (Item & { netMinor: bigint; taxMinor: bigint })[]
  totalMinor: bigint
}

export function creditNote(invoice: Invoice, previous: CreditNote[], id: string, items: Item[]): CreditNote {
  identifier(id)
  ensure(!previous.some(note => note.id === id), "duplicate credit")
  const lines = validateItems(items).map(item => {
    const { sku, quantity, lineId } = item
    const matches = (l: Item) => l.sku === sku && l.lineId === lineId
    const line = invoice.lines.find(matches)
    ensure(line, "unknown SKU")
    const before = previous.reduce((sum, note) =>
      sum + (note.lines.find(matches)?.quantity ?? 0n), 0n)
    const after = before + quantity
    ensure(after <= line.quantity, "return exceeds invoice quantity")
    // Differences of cumulative shares telescope to the original net and tax.
    const share = (amount: bigint) => amount * after / line.quantity - amount * before / line.quantity
    return { ...item, netMinor: share(line.netMinor), taxMinor: share(line.taxMinor) }
  })
  const totalMinor = lines.reduce((sum, l) => sum + l.netMinor + l.taxMinor, 0n)
  return { id, invoiceId: invoice.id, currency: invoice.currency, lines, totalMinor }
}
