import { ensure, minor } from "./money.ts"
import { instant } from "./time.ts"

export type Place = { sku: string; warehouse: string }
export type Condition = "opened" | "display"
export type Demand = Place & {
  qty: bigint; layer?: string; lot?: string; serial?: string; condition?: Condition; method?: "FIFO" | "FEFO"
}
export type Incoming = Place & {
  qty: bigint; lot: string; serial?: string; expires?: string; cost: bigint; currency: string; supplier?: string
}
export type Layer = Omit<Incoming, "cost"> & {
  id: string; cost: bigint | null; condition?: Condition; price?: bigint; day: string
  balances: Map<string, bigint>; receipt: boolean; covered?: boolean; split?: boolean; revision: number
}
export type Slice = { layer: string; qty: bigint; cost: bigint | null }
export type Hold = { warehouse: string; until: number; parts: Slice[] }
export type Layers = { layers: Layer[]; holds: Map<string, Hold> }

export function findLayer(state: Layers, id: string) {
  const layer = state.layers.find(l => l.id === id)
  ensure(layer, "missing layer")
  return layer
}

export function available(state: Layers, layer: Layer, warehouse: string, now: number) {
  let left = layer.balances.get(warehouse) ?? 0n
  for (const hold of state.holds.values()) {
    if (hold.warehouse === warehouse && hold.until > now)
      for (const part of hold.parts) if (part.layer === layer.id) left -= part.qty
  }
  return minor(left)
}

export function pick(state: Layers, demand: Demand, now: number) {
  const { sku, warehouse, condition, method = "FIFO", lot, serial, layer } = demand
  ensure(method === "FIFO" || method === "FEFO", "invalid method")
  const candidates = state.layers.filter(l => l.sku === sku && l.condition === condition &&
    (lot === undefined || l.lot === lot) && (layer === undefined || layer === l.id) &&
    (serial === undefined || serial === l.serial))
  const expiry = (l: Layer) => l.expires ? instant(l.expires) : Infinity
  if (method === "FEFO") candidates.sort((a, b) => expiry(a) - expiry(b))
  const parts: Slice[] = []
  let left = minor(demand.qty, 1n)
  for (const l of candidates) {
    const free = available(state, l, warehouse, now)
    const qty = free < left ? free : left
    if (qty) parts.push({ layer: l.id, qty, cost: l.cost })
    left -= qty
    if (!left) return parts
  }
  throw Error("insufficient available stock")
}

export function move(state: Layers, parts: Slice[], warehouse: string, sign: 1n | -1n) {
  for (const { layer, qty } of parts) {
    const balances = findLayer(state, layer).balances
    balances.set(warehouse, minor((balances.get(warehouse) ?? 0n) + sign * minor(qty, 1n)))
  }
}

// Current valuation follows remaining physical lots. Count estimates use all priced receipts.
export function levels(state: Layers, place: Place, code: string, at: string, threshold = 0n) {
  const now = instant(at)
  let onHand = 0n, free = 0n, value = 0n, units = 0n, total = 0n, unpriced = 0n
  for (const l of state.layers) {
    if (l.sku !== place.sku) continue
    const here = l.balances.get(place.warehouse) ?? 0n
    onHand += here
    free += available(state, l, place.warehouse, now)
    if (l.cost === null) unpriced += here
    else if (l.currency === code) {
      value += here * l.cost
      if (l.receipt) {
        total += l.cost * l.qty
        units += l.qty
      }
    }
  }
  return { onHand, reserved: onHand - free, free, reorder: free <= minor(threshold),
    value, unpriced, average: units ? (total + units / 2n) / units : null }
}
