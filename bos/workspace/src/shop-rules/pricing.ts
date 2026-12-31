import { currency, ensure, identifier, minor } from "./money.ts"
import { day } from "./time.ts"
import type { CostFloor } from "./floor.ts"

type Offer = {
  id: string; book: string; sku: string; currency: string; price: bigint
  start: string; end: string; maker: string
}
export type Proposal = Offer & { status: "pending" | "approved" | "rejected"; checker?: string }

function live(offer: Offer, floor?: CostFloor) {
  ensure(floor && floor.sku === identifier(offer.sku) && floor.currency === currency(offer.currency)
    && minor(floor.floor_minor) >= minor(floor.landed_minor) && minor(offer.price) >= floor.floor_minor,
  "missing or stale floor")
  minor(floor.buy_minor)
}

export function propose(offer: Offer, floor?: CostFloor): Proposal {
  identifier(offer.maker)
  identifier(offer.id)
  identifier(offer.book)
  ensure(day(offer.start) < day(offer.end), "invalid price interval")
  live(offer, floor)
  return { ...offer, status: "pending" }
}

export function review(prices: readonly Proposal[], id: string, actor: string, approve: boolean, floor?: CostFloor) {
  const row = prices.find(p => p.id === id)
  ensure(row?.status === "pending" && row.maker !== identifier(actor), "invalid review")
  if (approve) {
    live(row, floor)
    ensure(!prices.some(p => p.status === "approved" && p.sku === row.sku && p.book === row.book
      && p.start < row.end && row.start < p.end), "overlapping price")
  }
  return prices.map((p): Proposal => p !== row ? p : { ...p, checker: actor, status: approve ? "approved" : "rejected" })
}

export function quotePrice(prices: readonly Proposal[], book: string, sku: string, on: string, floor?: CostFloor) {
  day(on)
  const rows = prices.filter(p => p.status === "approved" && p.book === book && p.sku === sku && p.start <= on && on < p.end)
  if (rows.length !== 1) return null
  live(rows[0]!, floor)
  return rows[0]!.price
}
