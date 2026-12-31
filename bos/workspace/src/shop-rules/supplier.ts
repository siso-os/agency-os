import { currency, ensure, identifier, minor } from "./money.ts"
import { available, move, type Layer, type Layers, type Place, type Slice } from "./layers.ts"

export type Books = { actor: string; day: string; closedThrough?: string; paid?: bigint; supplierCount?: bigint | null }
type PromiseSale = Place & {
  id: string; qty: bigint; supplier: string; currency: string; sold: string; revenue?: bigint
  estimate: bigint | null; outstanding: bigint; returned: bigint; parts: Slice[]
}
type Posting = {
  issue: string; actor: string; recorded: string; booked: string; qty: bigint
  revenue: bigint | null; awaiting: bigint | null; profit: bigint | null
}
export type Supply = Layers & { promises: PromiseSale[]; journal: Posting[] }
export type Shortage = Place & { supplier: string; currency: string; qty: bigint; revenue?: bigint }

function post(state: Supply, sale: PromiseSale, books: Books, action: "sell" | "cover" | "return",
              qty: bigint, cost: bigint | null) {
  const { sold, revenue, estimate } = sale
  const end = action === "cover" ? sale.qty - sale.returned - sale.outstanding + qty : sale.qty - sale.returned
  const share = (n: bigint) => ((revenue ?? 0n) * n + sale.qty / 2n) / sale.qty
  const sign = action === "return" ? -1n : 1n
  const amount = revenue === undefined ? null : sign * (share(end) - share(end - qty))
  const correction = action === "cover" && estimate !== null
  const profit = cost === null ? 0n : correction ? (estimate - cost) * qty :
    amount === null ? null : amount - sign * qty * cost
  const awaiting = cost === null ? amount : action === "cover" && !correction && amount !== null ? -amount : 0n
  state.journal.push({ issue: sale.id, actor: books.actor, recorded: books.day,
    booked: books.closedThrough && sold <= books.closedThrough ? books.day : sold,
    qty, revenue: cost === null || correction ? 0n : amount, awaiting, profit })
}

export function promiseStock(state: Supply, id: string, request: Shortage, books: Books, now: number) {
  const { sku, warehouse, supplier, qty, revenue } = request
  identifier(supplier)
  currency(request.currency)
  minor(qty, 1n)
  if (revenue !== undefined) minor(revenue)
  ensure(!state.layers.some(l => l.sku === sku && available(state, l, warehouse, now)), "issue local stock separately")
  const owed = state.promises.filter(p => p.sku === sku && p.supplier === supplier)
    .reduce((n, p) => n + p.outstanding, 0n)
  ensure(books.supplierCount != null && minor(books.supplierCount) >= owed + qty, "insufficient supplier stock")
  const estimate = state.layers.findLast(l => l.sku === sku && l.currency === request.currency && l.cost)?.cost ?? null
  const sale = { ...request, id, sold: books.day, estimate, outstanding: qty, returned: 0n, parts: [] }
  state.promises.push(sale)
  post(state, sale, books, "sell", qty, estimate)
}

export function cover(state: Supply, layer: Layer, left: bigint, books: Books) {
  for (const sale of state.promises) {
    if (!left) break
    if (!sale.outstanding || sale.sku !== layer.sku || sale.supplier !== layer.supplier ||
        sale.warehouse !== layer.warehouse || sale.currency !== layer.currency) continue
    ensure(layer.cost, "priced receipt required")
    const qty = left < sale.outstanding ? left : sale.outstanding
    const part = { layer: layer.id, qty, cost: layer.cost }
    move(state, [part], sale.warehouse, -1n)
    layer.covered = true
    sale.parts.push(part)
    post(state, sale, books, "cover", qty, layer.cost)
    sale.outstanding -= qty
    left -= qty
  }
}

// Release outstanding promises first, then undo newest deliveries at their original posted costs.
export function returnPromise(state: Supply, id: string, qty: bigint, books: Books) {
  const sale = state.promises.find(p => p.id === id)
  ensure(sale && minor(qty, 1n) <= sale.qty - sale.returned, "excess supplier return")
  if (sale.outstanding) {
    const open = qty < sale.outstanding ? qty : sale.outstanding
    post(state, sale, books, "return", open, sale.estimate)
    sale.returned += open
    sale.outstanding -= open
    qty -= open
  }
  while (qty) {
    const part = sale.parts.at(-1)!
    const units = qty < part.qty ? qty : part.qty
    move(state, [{ ...part, qty: units }], sale.warehouse, 1n)
    post(state, sale, books, "return", units, part.cost)
    sale.returned += units
    qty -= units
    part.qty -= units
    if (!part.qty) sale.parts.pop()
  }
}
