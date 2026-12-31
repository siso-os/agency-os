import { ensure, identifier, minor } from "./money.ts"
import { authorize, type Access } from "./policy.ts"
import { instant } from "./time.ts"
import { FloorRefusal, creditNote, priceQuote, validateItems, type CreditNote, type Invoice, type Item, type Pricing, type QuoteRequest } from "./invoicing.ts"
import { capturePayment, settlement, type BankLine, type Capture, type Tender } from "./tenders.ts"
import { stockDocument, type Movement, type Stock } from "./stock.ts"
import type { Books } from "./supplier.ts"
import { syncDrafts, type DemandLine, type Purchase } from "./purchases.ts"
import { enqueue, type Dispatch } from "./outbox.ts"

export type Delivery = { id: string; price: bigint }
type Sale = {
  stage: "preorder" | "order" | "invoice" | "partial-return" | "returned" | "void"
  quote: Invoice; warehouse: string; until: string; version: number; delivery?: Delivery
  captures: Capture[]; invoice?: Invoice; credits: CreditNote[]
}
export type SaleContext = Books & { at: string; pricing: Pricing; access: Access; delivery?: Delivery; demand?: (items: Item[]) => DemandLine[]; bank?: ReadonlyMap<string, BankLine> }

export function totals(sale: Sale) {
  const credit = sale.credits.reduce((n, c) => n + c.totalMinor, 0n)
  return settlement(sale.stage === "void" ? 0n : sale.quote.totalMinor, sale.captures, credit)
}

function withDelivery(quote: Invoice, delivery?: Delivery) {
  if (!delivery) return quote
  identifier(delivery.id)
  return { ...quote, totalMinor: minor(quote.totalMinor + minor(delivery.price)) }
}

function holds(sale: Sale, action: "hold" | "commit" | "release"): Movement[] {
  return sale.quote.lines.map(({ sku, quantity }, i) => {
    const key = sale.quote.id + "/" + sale.version + "/" + i
    const id = action + "/" + key
    return action === "hold" ? { kind: action, id, sku, qty: quantity, until: sale.until, warehouse: sale.warehouse }
      : { kind: action, id, target: "hold/" + key }
  })
}

function shrink(sale: Sale, items: Item[], pricing: Pricing) {
  const quote = sale.quote
  const lines = validateItems(items).map(item => {
    const old = quote.lines.find(l => l.sku === item.sku && l.lineId === item.lineId)
    ensure(old && item.quantity <= old.quantity, "can only shrink existing lines")
    const discountMinor = old.discountMinor * item.quantity / old.quantity
    const netMinor = old.unitMinor * item.quantity - discountMinor
    const taxMinor = minor(pricing.tax({ ...item, currency: quote.currency, netMinor }))
    return { ...old, ...item, discountMinor, netMinor, taxMinor }
  })
  ensure(lines.reduce((n, l) => n + l.quantity, 0n) < quote.lines.reduce((n, l) => n + l.quantity, 0n), "unchanged order")
  const subtotalMinor = lines.reduce((n, l) => n + l.unitMinor * l.quantity, 0n)
  const discountMinor = lines.reduce((n, l) => n + l.discountMinor, 0n)
  const taxMinor = lines.reduce((n, l) => n + l.taxMinor, 0n)
  const totalMinor = minor(subtotalMinor - discountMinor + taxMinor)
  const next = withDelivery({ ...quote, lines, subtotalMinor, discountMinor, taxMinor, totalMinor }, sale.delivery)
  ensure(next.totalMinor >= totals(sale).paidMinor, "refund deposit first")
  return next
}

export type SaleCommand =
  | { action: "reserve"; request: QuoteRequest; stage: "preorder" | "order"; warehouse: string; until: string; delivery?: Delivery; override?: boolean }
  | { action: "shrink"; items: Item[] }
  | { action: "void" }
  | { action: "capture"; tender: Tender }
  | { action: "invoice"; invoiceId: string }
  | { action: "credit"; creditId: string; items: Item[] }

export type Shop = {
  stock: Stock; sales: Map<string, Sale>; purchases: Purchase[]; refusals: { sale: string; actor: string; at: string }[]
  outbox: Dispatch[]
}
export function shop(stock: Stock): Shop {
  return { stock, sales: new Map(), purchases: [], refusals: [], outbox: [] }
}

// Calculate a new snapshot before publishing anything, including the outbox and stock postings.
export function changeSale(current: Shop, id: string, cmd: SaleCommand, ctx: SaleContext): Shop {
  identifier(id)
  instant(ctx.at)
  ensure(ctx.access?.actor === ctx.actor && ctx.access.grants.includes("orders-pos.read") &&
    ctx.access.grants.includes("orders-pos.write"), "denied")
  if (cmd.action === "credit" || cmd.action === "void") authorize(ctx.access, cmd.action)
  if (cmd.action === "reserve" && cmd.override) authorize(ctx.access, "override")
  const next = { ...current, sales: new Map(current.sales) }
  const previous = current.sales.get(id)
  const move = (commands: Movement[]) => {
    next.stock = stockDocument(next.stock, commands, ctx.at, ctx, next.stock.epoch)
  }
  const sync = (quote: Invoice, cancel = false) => {
    ensure(cancel || ctx.demand || !current.purchases.some(p => p.sale === id && p.status === "draft"), "missing demand source")
    const demand = cancel ? [] : ctx.demand?.(quote.lines) ?? []
    next.purchases = syncDrafts(next.purchases, id, quote.currency, ctx.actor, demand)
  }
  if (cmd.action === "reserve") {
    ensure(!previous && id === cmd.request.id && ["order", "preorder"].includes(cmd.stage), "invalid order")
    try {
      const quote = withDelivery(priceQuote(cmd.request, ctx.pricing, cmd.override), cmd.delivery)
      const sale: Sale = { stage: cmd.stage, quote, warehouse: cmd.warehouse, until: cmd.until,
        delivery: structuredClone(cmd.delivery), version: 0, credits: [], captures: [] }
      move(holds(sale, "hold"))
      sync(quote)
      next.sales.set(id, sale)
    } catch (error) {
      if (!(error instanceof FloorRefusal)) throw error
      return { ...current, refusals: [...current.refusals, { sale: id, actor: ctx.actor, at: ctx.at }] }
    }
    return next
  }
  ensure(previous, "missing sale")
  const sale = { ...previous }
  next.sales.set(id, sale)
  const reserved = sale.stage === "order" || sale.stage === "preorder"
  const confirm = () => {
    ensure(instant(ctx.at) < instant(sale.until), "late payment requires review")
    if (sale.delivery) {
      ensure(ctx.delivery?.id === sale.delivery.id && ctx.delivery.price === sale.delivery.price &&
        sale.quote.lines.every(l => ctx.pricing.price(l, sale.quote.currency).unitMinor === l.unitMinor),
      "changed checkout terms")
    }
  }
  switch (cmd.action) {
    case "shrink": case "void": {
      ensure(reserved, "issued sale")
      move(holds(sale, "release"))
      if (cmd.action === "void") sale.stage = "void"
      else {
        sale.quote = shrink(sale, cmd.items, ctx.pricing)
        sale.version++
        move(holds(sale, "hold"))
      }
      sync(sale.quote, cmd.action === "void")
      break
    }
    case "capture": {
      const tender = cmd.tender
      const replay = sale.captures.some(p => p.source === tender.source && p.source_id === tender.source_id)
      if (!replay) {
        ensure(sale.stage !== "void" && sale.stage !== "returned", "closed sale")
        if (reserved) confirm()
      }
      for (const [other, row] of next.sales) if (other !== id)
        ensure(!row.captures.some(c => c.source === tender.source && c.source_id === tender.source_id), "payment already used")
      sale.captures = capturePayment(totals(sale).balanceMinor, sale.quote.currency, sale.captures,
        tender, ctx.bank?.get(tender.source_id))
      break
    }
    case "invoice": {
      ensure(reserved && ![...next.sales.values()].some(s => s.invoice?.id === cmd.invoiceId), "duplicate invoice")
      confirm()
      move(holds(sale, "commit"))
      sale.invoice = { ...structuredClone(sale.quote), id: identifier(cmd.invoiceId) }
      sale.invoice.lines.forEach(line => Object.freeze(line))
      Object.freeze(sale.invoice.lines)
      Object.freeze(sale.invoice)
      sale.stage = "invoice"
      next.outbox = [...next.outbox, enqueue({ id, payload: { invoice: sale.invoice.id }, amount: sale.invoice.totalMinor,
        currency: sale.invoice.currency }, next.stock.epoch)]
      break
    }
    case "credit": {
      ensure(sale.invoice && (sale.stage === "invoice" || sale.stage === "partial-return"), "not an open invoice")
      const note = creditNote(sale.invoice, sale.credits, cmd.creditId, cmd.items)
      move(note.lines.map(item => {
        const i = sale.invoice!.lines.findIndex(l => l.sku === item.sku && l.lineId === item.lineId)
        return { kind: "return", id: "credit/" + id.length + "/" + id + "/" + note.id + "/" + i, qty: item.quantity,
          target: "commit/" + id + "/" + sale.version + "/" + i }
      }))
      sale.credits = [...sale.credits, note]
      const returned = sale.credits.flatMap(c => c.lines).reduce((n, l) => n + l.quantity, 0n)
      sale.stage = returned === sale.invoice.lines.reduce((n, l) => n + l.quantity, 0n) ? "returned" : "partial-return"
      break
    }
    default: throw Error("unknown action")
  }
  return next
}
