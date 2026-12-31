import { currency, ensure, identifier, minor } from "./money.ts"
import { day, instant } from "./time.ts"
import { available, findLayer, move, pick, type Condition, type Demand, type Incoming, type Layer, type Slice } from "./layers.ts"
import { cover, promiseStock, returnPromise, type Books, type Shortage, type Supply } from "./supplier.ts"

type Issue = { warehouse: string; parts: Slice[] }
type Revision = {
  layer: string; revision: number; oldCost: bigint; oldQty: bigint; cost: bigint; qty: bigint
  reason: string; actor: string; issuedDelta: bigint
}
export type Stock = Supply & {
  codes: Map<string, string>; issues: Map<string, Issue>; transfers: Map<string, Issue & { destination: string }>
  revisions: Revision[]; commands: Map<string, string>; epoch: bigint
}
export function emptyStock(): Stock {
  return { layers: [], holds: new Map(), transfers: new Map(), issues: new Map(), codes: new Map(),
    promises: [], journal: [], revisions: [], commands: new Map(), epoch: 0n }
}

type Correction = { kind: "correct"; layer: string; revision: number; qty: bigint; cost: bigint; reason: string }
export type Movement = { id: string } & (
  | ({ kind: "receipt" | "adjustIn" } & Incoming)
  | ({ kind: "found" } & Omit<Incoming, "cost" | "serial" | "supplier" | "expires">)
  | ({ kind: "issue" | "damage" | "adjustOut" } & Demand)
  | ({ kind: "hold"; until: string } & Demand)
  | ({ kind: "transfer"; destination: string } & Demand)
  | { kind: "receive" | "cancel" | "release" | "commit" | "reverseReceipt"; target: string }
  | { kind: "return" | "returnPromise"; target: string; qty: bigint }
  | { kind: "condition"; layer: string; warehouse: string; condition: Condition; price: bigint; qty: bigint }
  | { kind: "merge"; from: string; into: string }
  | { kind: "barcode"; sku: string; code: string }
  | ({ kind: "promise" } & Shortage)
  | Correction
)

function correct(s: Stock, cmd: Correction, now: number, books: Books) {
  const l = findLayer(s, cmd.layer)
  ensure(l.receipt && l.revision === cmd.revision && l.cost !== null, "stale receipt revision")
  ensure(!books.closedThrough || l.day > books.closedThrough, "receipt month closed")
  const reason = cmd.reason.trim(), qty = minor(cmd.qty, 1n), cost = minor(cmd.cost)
  const delta = qty - l.qty
  ensure(reason.length >= 3 && reason.length <= 500 && (delta || cost !== l.cost), "invalid correction")
  ensure(!(l.serial && delta) && !(l.split && cost !== l.cost), "serial or split layer")
  ensure(qty * cost >= minor(books.paid ?? 0n), "below amount paid")
  const issued = [...s.issues.values(), ...s.promises].flatMap(row => row.parts)
    .reduce((n, p) => p.layer === l.id ? n + p.qty : n, 0n)
  ensure(qty >= issued && available(s, l, l.warehouse, now) + delta >= 0n, "held or consumed")
  s.revisions.push({ layer: l.id, revision: ++l.revision, oldQty: l.qty, oldCost: l.cost, qty, cost,
    issuedDelta: issued * (cost - l.cost), actor: books.actor, reason })
  l.cost = cost
  l.qty = qty
  l.balances.set(l.warehouse, (l.balances.get(l.warehouse) ?? 0n) + delta)
  if (delta > 0n && l.supplier) cover(s, l, delta, books)
}

function bind(s: Stock, code: string, sku: string) {
  const owner = s.codes.get(identifier(code))
  ensure(!owner || owner === sku, "code already owned")
  s.codes.set(code, sku)
}

function merge(s: Stock, from: string, into: string, now: number) {
  ensure(from !== into && s.codes.get(from) === from && s.codes.get(into) === into, "invalid merge")
  const retiring = (p: Slice) => findLayer(s, p.layer).sku === from
  ensure(![...s.holds.values()].some(h => h.until > now && h.parts.some(retiring)) &&
    ![...s.transfers.values()].some(t => t.parts.some(retiring)) &&
    !s.promises.some(p => p.sku === from && p.outstanding), "pending stock")
  const serials = new Set(s.layers.filter(l => l.sku === into && l.serial).map(l => l.serial))
  for (const l of s.layers) if (l.sku === from) {
    ensure(!l.serial || !serials.has(l.serial), "overlapping serials")
    l.sku = into
  }
  for (const [code, sku] of s.codes) if (sku === from) s.codes.set(code, into)
}

function restore(s: Stock, target: string, qty: bigint) {
  const issue = s.issues.get(target)
  ensure(issue && minor(qty, 1n) <= issue.parts.reduce((n, p) => n + p.qty, 0n), "excess return")
  while (qty) {
    const part = issue.parts.at(-1)!
    const take = qty < part.qty ? qty : part.qty
    move(s, [{ ...part, qty: take }], issue.warehouse, 1n)
    qty -= take
    part.qty -= take
    if (!part.qty) issue.parts.pop()
  }
}

function apply(s: Stock, cmd: Movement, now: number, books: Books) {
  const id = identifier(cmd.id)
  if ("sku" in cmd) bind(s, cmd.sku, cmd.sku)
  if ("warehouse" in cmd) identifier(cmd.warehouse)
  switch (cmd.kind) {
    case "barcode": return bind(s, cmd.code, cmd.sku)
    case "merge": return merge(s, cmd.from, cmd.into, now)
    case "promise": return promiseStock(s, id, cmd, books, now)
    case "returnPromise": return returnPromise(s, cmd.target, cmd.qty, books)
    case "correct": return correct(s, cmd, now, books)
    case "return": return restore(s, cmd.target, cmd.qty)
    case "receipt": case "adjustIn": case "found": {
      const qty = minor(cmd.qty, 1n)
      identifier(cmd.lot)
      currency(cmd.currency)
      if ("serial" in cmd && cmd.serial !== undefined) {
        const serial = identifier(cmd.serial)
        ensure(qty === 1n && !s.layers.some(l => l.sku === cmd.sku && l.serial === serial), "invalid serial")
      }
      if ("expires" in cmd && cmd.expires !== undefined) instant(cmd.expires)
      const layer: Layer = { ...cmd, receipt: cmd.kind === "receipt", revision: 0, day: books.day,
        cost: cmd.kind === "found" ? null : minor(cmd.cost), balances: new Map([[cmd.warehouse, qty]]) }
      s.layers.push(layer)
      if (layer.receipt && layer.supplier) cover(s, layer, qty, books)
      return
    }
    case "reverseReceipt": {
      const l = findLayer(s, cmd.target)
      ensure(l.receipt && !l.split && available(s, l, l.warehouse, now) === l.qty &&
        !l.covered, "receipt already used")
      s.layers.splice(s.layers.indexOf(l), 1)
      return
    }
    case "condition": {
      const l = findLayer(s, cmd.layer), qty = minor(cmd.qty, 1n)
      ensure(["display", "opened"].includes(cmd.condition) && available(s, l, cmd.warehouse, now) >= qty, "invalid split")
      move(s, [{ layer: l.id, cost: l.cost, qty }], cmd.warehouse, -1n)
      l.split = true
      s.layers.push({ ...l, id, qty, warehouse: cmd.warehouse, receipt: false, price: minor(cmd.price),
        condition: cmd.condition, balances: new Map([[cmd.warehouse, qty]]) })
      return
    }
    case "hold":
      ensure(instant(cmd.until) > now, "expired hold")
      s.holds.set(id, { warehouse: cmd.warehouse, parts: pick(s, cmd, now), until: instant(cmd.until) })
      return
    case "release": case "commit": {
      const hold = s.holds.get(cmd.target)
      ensure(hold && hold.until > now, "missing or expired hold")
      s.holds.delete(cmd.target)
      if (cmd.kind === "commit") {
        move(s, hold.parts, hold.warehouse, -1n)
        s.issues.set(id, hold)
      }
      return
    }
    case "transfer": case "issue": case "damage": case "adjustOut": {
      const parts = pick(s, cmd, now), warehouse = cmd.warehouse
      move(s, parts, warehouse, -1n)
      if (cmd.kind === "transfer") {
        ensure(identifier(cmd.destination) !== warehouse, "same warehouse")
        s.transfers.set(id, { warehouse, parts, destination: cmd.destination })
      } else s.issues.set(id, { warehouse, parts })
      return
    }
    case "receive": case "cancel": {
      const transfer = s.transfers.get(cmd.target)
      ensure(transfer, "missing transfer")
      move(s, transfer.parts, cmd.kind === "receive" ? transfer.destination : transfer.warehouse, 1n)
      s.transfers.delete(cmd.target)
      return
    }
    default: throw Error("unknown stock movement")
  }
}

// A document is all-or-nothing. The host serializes the read, decision and publish in one write transaction.
export function stockDocument(current: Stock, commands: readonly Movement[], at: string, books: Books, epoch = 0n) {
  const now = instant(at), next = structuredClone(current)
  ensure(minor(epoch) >= current.epoch, "stale writer")
  next.epoch = epoch
  identifier(books.actor)
  day(books.day)
  for (const cmd of commands) {
    if ("sku" in cmd) ensure(!next.codes.has(cmd.sku) || next.codes.get(cmd.sku) === cmd.sku, "stale writer")
    const fields = Object.entries(cmd)
    ensure(fields.every(([, v]) => typeof v === "string" || typeof v === "bigint" || Number.isSafeInteger(v)), "invalid command field")
    const body = JSON.stringify(fields.sort(([a], [b]) => a < b ? -1 : 1)
      .map(([key, value]) => [key, typeof value, String(value)]))
    const prior = next.commands.get(cmd.id)
    if (prior) {
      ensure(prior === body, "idempotency conflict")
      continue
    }
    ensure(!books.closedThrough || books.day > day(books.closedThrough), "accounting period closed")
    apply(next, cmd, now, books)
    next.commands.set(cmd.id, body)
  }
  return next
}
