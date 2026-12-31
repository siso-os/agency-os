// Synthetic fixtures. Each rule is shown working, then shown refusing a planted violation.
import assert from "node:assert/strict"
import { describe, test } from "vitest"
import * as rules from "../workspace/src/shop-rules/index.ts"

const at = "2026-05-10T09:00:00+07:00", later = "2026-05-10T10:00:00+07:00", until = "2026-05-11T09:00:00+07:00"
const manager: rules.Access = { actor: "manager-1", grants: ["purchasing.approve"] }

/** Runs `act`, and hands back the refusal so its detail can be checked. */
function refusal<T extends Error>(kind: new (...args: never[]) => T, act: () => unknown): T {
  try { act() } catch (error) {
    assert.ok(error instanceof kind, String(error))
    return error
  }
  return assert.fail("expected a refusal")
}

describe("G3 bulk import price-swing hold", () => {
  const cost = (unitCostMinor: bigint, currency = "VND") => ({ currency, unitCostMinor })
  const active = new Map([["A", cost(100000n)], ["B", cost(200000n)], ["C", cost(3n)]])
  const stage = (rows: rules.CostRow[], limit?: bigint) =>
    rules.stageCostImport({ id: "import-1", maker: "buyer-1", at, rows }, active, limit)
  const row = (sku: string, unitCostMinor: bigint, currency = "VND") => ({ sku, unitCostMinor, currency, qty: 5n })
  const decide = { sku: "A", release: true, reason: "Supplier confirmed the new list", at: later }

  test("30% exactly passes both ways, and one minor unit more is held both ways", () => {
    for (const [next, status, bps] of [[130000n, "ready", 3000n], [70000n, "ready", -3000n], [100000n, "ready", 0n],
      [130001n, "held_for_review", 3001n], [69999n, "held_for_review", -3001n],
      [131000n, "held_for_review", 3100n], [69000n, "held_for_review", -3100n], [0n, "held_for_review", -10000n]] as const) {
      const line = stage([row("A", next)]).lines[0]!
      assert.deepEqual([line.status, line.deltaBps, line.referenceMinor], [status, bps, 100000n])
    }
  })

  test("amounts beyond the range of a float are still compared exactly", () => {
    const reference = 10n ** 17n, costs = new Map([["A", cost(reference)]]), limit = reference * 13n / 10n
    const status = (n: bigint) => rules.stageCostImport({ id: "i", maker: "m", at, rows: [row("A", n)] }, costs).lines[0]!.status
    assert.deepEqual([status(limit), status(limit + 1n)], ["ready", "held_for_review"])
  })

  test("planted 31% jump: the good row posts, the held row leaves cost and stock alone until a manager releases it", () => {
    const batch = stage([row("A", 131000n), row("B", 210000n)])
    const first = rules.applyCostImport(batch, active)
    assert.deepEqual(first.applied.map(l => l.sku), ["B"])
    assert.deepEqual([first.costs.get("A"), first.costs.get("B")], [cost(100000n), cost(210000n)])
    assert.equal(active.get("B")!.unitCostMinor, 200000n)

    const released = rules.reviewHeldCost(first.batch, manager, decide)
    const second = rules.applyCostImport(released, first.costs)
    assert.deepEqual(second.applied.map(l => [l.sku, l.checker, l.reason, l.decidedAt, l.deltaBps]),
      [["A", "manager-1", decide.reason, later, 3100n]])
    assert.deepEqual(second.costs.get("A"), cost(131000n))
    assert.deepEqual(rules.applyCostImport(second.batch, second.costs).applied, [])
  })

  test("release needs a different, granted person, a reason and a held row", () => {
    const batch = stage([row("A", 131000n), row("B", 210000n)])
    assert.throws(() => rules.reviewHeldCost(batch, null, decide), /denied/)
    assert.throws(() => rules.reviewHeldCost(batch, { ...manager, grants: [] }, decide), /missing grant/)
    assert.throws(() => rules.reviewHeldCost(batch, { ...manager, actor: "buyer-1" }, decide), /self approval/)
    assert.throws(() => rules.reviewHeldCost(batch, manager, { ...decide, reason: "  " }), /reason/)
    assert.throws(() => rules.reviewHeldCost(batch, manager, { ...decide, at: "2026-05-09T09:00:00+07:00" }), /before import/)
    assert.throws(() => rules.reviewHeldCost(batch, manager, { ...decide, sku: "B" }), /not held/)
    const rejected = rules.reviewHeldCost(batch, manager, { ...decide, release: false })
    assert.deepEqual(rules.applyCostImport(rejected, active).costs.get("A"), cost(100000n))
    assert.throws(() => rules.reviewHeldCost(rejected, manager, decide), /not held/)
  })

  test("what cannot be compared is held: a new SKU, a free reference and another currency", () => {
    const costs = new Map([["free", cost(0n)], ["A", cost(100n)]])
    const batch = rules.stageCostImport({ id: "i", maker: "m", at,
      rows: [row("new", 5n), row("free", 5n), row("A", 100n, "USD")] }, costs)
    assert.deepEqual(batch.lines.map(l => [l.status, l.hold, l.deltaBps]), [["held_for_review", "no-reference", null],
      ["held_for_review", "no-reference", null], ["held_for_review", "currency-changed", null]])
    assert.deepEqual(rules.applyCostImport(batch, costs).costs, costs)
  })

  test("a looser limit, a repeated SKU, an edited status and a stale reference are refused", () => {
    assert.throws(() => stage([row("A", 1n)], 3001n), /too wide/)
    assert.equal(stage([row("A", 111000n)], 1000n).lines[0]!.status, "held_for_review")
    assert.throws(() => stage([row("A", 125000n), row("A", 150000n)]), /duplicate/)
    assert.throws(() => stage([]), /rows required/)
    const batch = stage([row("A", 131000n)])
    const edited = (change: Partial<rules.ImportLine>) => ({ ...batch, lines: [{ ...batch.lines[0]!, ...change }] })
    assert.throws(() => rules.applyCostImport(edited({ status: "ready" }), active), /unreviewed/)
    assert.throws(() => rules.applyCostImport(edited({ status: "ready", hold: undefined }), active), /stale/)
    assert.throws(() => rules.applyCostImport(edited({ status: "released" }), active), /unreviewed/)
    assert.throws(() => rules.applyCostImport(edited({ status: "released", checker: "buyer-1" }), active), /unreviewed/)
    const released = rules.reviewHeldCost(batch, manager, decide)
    assert.throws(() => rules.applyCostImport(released, new Map([["A", cost(120000n)]])), /stale/)
  })
})

const books = { actor: "cashier-1", day: "2026-05-10" }
const goods = { sku: "A", warehouse: "east" }
const shelf = (qty = 10n) => rules.stockDocument(rules.emptyStock(),
  [{ ...goods, kind: "receipt", id: "lot-1", lot: "L1", qty, cost: 60n, currency: "VND" }], at, books)

describe("G5 reservation-aware stock", () => {
  const held = rules.stockDocument(shelf(), [{ ...goods, kind: "hold", id: "hold-1", qty: 6n, until }], at, books)

  test("available is on hand less reserved less damaged, and an expired hold frees its pieces", () => {
    const position = rules.stockPosition(held, goods, at, 1n)
    assert.deepEqual(position, { ...goods, onHand: 10n, reserved: 6n, damagedHold: 1n })
    assert.equal(rules.availableToSell(position), 3n)
    rules.requireAvailable([position], [{ ...goods, qty: 3n }])
    assert.equal(rules.availableToSell(rules.stockPosition(held, goods, until, 1n)), 9n)
  })

  test("planted oversell of reserved stock is refused with the exact shortage", () => {
    const position = rules.stockPosition(held, goods, at, 1n)
    const error = refusal(rules.StockShortage, () => rules.requireAvailable([position], [{ ...goods, qty: 4n }]))
    assert.deepEqual(error.shortages, [{ ...position, requested: 4n, available: 3n, short: 1n }])
  })

  test("split lines add up, every shortage is listed, and an unknown item or place has none", () => {
    const position = rules.stockPosition(held, goods, at)
    const error = refusal(rules.StockShortage, () => rules.requireAvailable([position],
      [{ ...goods, qty: 2n }, { ...goods, qty: 3n }, { ...goods, warehouse: "west", qty: 1n }, { ...goods, sku: "Z", qty: 1n }]))
    assert.deepEqual(error.shortages.map(s => [s.sku, s.warehouse, s.requested, s.available, s.short]),
      [["A", "east", 5n, 4n, 1n], ["A", "west", 1n, 0n, 1n], ["Z", "east", 1n, 0n, 1n]])
  })

  test("a shelf promised beyond its count stays negative, and bad facts are refused", () => {
    const position = { ...goods, onHand: 2n, reserved: 2n, damagedHold: 1n }
    assert.equal(rules.availableToSell(position), -1n)
    assert.equal(refusal(rules.StockShortage, () => rules.requireAvailable([position], [{ ...goods, qty: 1n }])).shortages[0]!.short, 2n)
    assert.throws(() => rules.availableToSell({ ...position, damagedHold: -1n }))
    assert.throws(() => rules.requireAvailable([position, position], [{ ...goods, qty: 1n }]), /duplicate/)
    assert.throws(() => rules.requireAvailable([position], []), /items required/)
    assert.throws(() => rules.requireAvailable([position], [{ ...goods, qty: 0n }]))
  })

  test("a display piece is counted apart from new stock", () => {
    const split = rules.stockDocument(shelf(), [{ kind: "condition", id: "show-1", layer: "lot-1", warehouse: "east",
      condition: "display", price: 50n, qty: 1n }], at, books)
    assert.equal(rules.stockPosition(split, goods, at).onHand, 9n)
    assert.equal(rules.stockPosition(split, { ...goods, condition: "display" }, at).onHand, 1n)
  })
})

describe("D52 minimum margin floor", () => {
  const line = { lineId: "1", sku: "A", currency: "VND", quantity: 2n, netPriceMinor: 220000n, landedUnitMinor: 100000n }
  const boss: rules.Access = { actor: "manager-1", verified: "orders-pos.price.override",
    grants: ["orders-pos.read", "orders-pos.write", "orders-pos.price.override"] }
  const override = { access: boss, reason: "Matched a written quote", at }
  const enforce = (netPriceMinor: bigint, given?: rules.MarginOverride) =>
    rules.enforceMarginFloor("sale-1", [{ ...line, netPriceMinor }], 1000n, given)

  test("the floor rounds up per unit and stays exact on large amounts", () => {
    assert.equal(rules.minAllowedPrice(100000n, 1000n), 110000n)
    assert.equal(rules.minAllowedPrice(101n, 1n), 102n)
    assert.equal(rules.minAllowedPrice(101n, 1n, 3n), 306n)
    assert.equal(rules.minAllowedPrice(100n, 0n), 100n)
    assert.equal(rules.minAllowedPrice(10n ** 17n + 1n, 1000n), 110000000000000002n)
  })

  test("planted price 1 VND below the floor is refused, and the floor itself passes", () => {
    assert.deepEqual(enforce(220000n), [])
    const error = refusal(rules.MarginRefusal, () => enforce(219999n))
    assert.ok(error instanceof rules.FloorRefusal)
    assert.deepEqual(error.lines, [{ ...line, netPriceMinor: 219999n, minAllowedPriceMinor: 220000n, shortMinor: 1n }])
  })

  test("a manager override leaves an audit row for each line below the floor", () => {
    const rows = rules.enforceMarginFloor("sale-1", [{ ...line, netPriceMinor: 219999n }, { ...line, lineId: "2" }], 1000n, override)
    assert.deepEqual(rows, [{ ...line, netPriceMinor: 219999n, minAllowedPriceMinor: 220000n, shortMinor: 1n,
      sale: "sale-1", floorBps: 1000n, actor: "manager-1", reason: override.reason, at }])
  })

  test("an override without a grant, step-up or reason is refused, and none reaches below landed cost", () => {
    assert.throws(() => enforce(219999n, { ...override, access: null }), /denied/)
    assert.throws(() => enforce(219999n, { ...override, access: { ...boss, grants: [] } }), /missing grant/)
    assert.throws(() => enforce(219999n, { ...override, access: { ...boss, verified: undefined } }), /step-up/)
    assert.throws(() => enforce(219999n, { ...override, reason: " " }), /reason/)
    assert.equal(enforce(200000n, override).length, 1)
    refusal(rules.MarginRefusal, () => enforce(199999n, override))
    refusal(rules.MarginRefusal, () => rules.enforceMarginFloor("sale-1", [{ ...line, landedUnitMinor: null }], 0n, override))
    assert.throws(() => rules.enforceMarginFloor("sale-1", [], 0n), /lines required/)
    assert.throws(() => rules.enforceMarginFloor("sale-1", [line, line], 0n), /distinct/)
  })
})

describe("G6 two-person refund and void", () => {
  const grants = ["orders-pos.read", "orders-pos.write", "orders-pos.void", "orders-pos.credit.issue"]
  const person = (actor: string, action: "void" | "credit"): rules.Access =>
    ({ actor, grants, verified: action === "void" ? "orders-pos.void" : "orders-pos.credit.issue" })
  const request: rules.ReversalRequest = { key: "rev-1", kind: "refund", sale: "sale-1", amountMinor: 500n, currency: "VND",
    requesterId: "clerk-1", cashierId: "cashier-1", creatorId: "seller-1", reason: "Wrong size", at }
  const code = (act: () => unknown) => refusal(rules.DutyRefusal, act).code

  test("a second person approves a refund, a return and a void", () => {
    for (const kind of ["refund", "return", "void"] as const) {
      const log = rules.approveReversal([], { ...request, kind }, person("manager-1", kind === "void" ? "void" : "credit"))
      assert.deepEqual(log, [{ ...request, kind, approverId: "manager-1" }])
      assert.ok(Object.isFrozen(log[0]))
    }
  })

  test("planted self-approval is refused for requester, cashier and, when asked for, the order's creator", () => {
    for (const kind of ["refund", "return", "void"] as const) for (const who of ["clerk-1", "cashier-1"])
      assert.equal(code(() => rules.approveReversal([], { ...request, kind }, person(who, kind === "void" ? "void" : "credit"))), "self-approval")
    const seller = person("seller-1", "credit"), strict = { separateCreator: true }
    assert.equal(rules.approveReversal([], request, seller).length, 1)
    assert.equal(code(() => rules.approveReversal([], request, seller, strict)), "self-approval")
    assert.equal(code(() => rules.approveReversal([], { ...request, creatorId: undefined }, person("manager-1", "credit"), strict)), "missing-creator")
  })

  test("no approver, no reason, no grant, no step-up and a used key are refused", () => {
    const boss = person("manager-1", "credit")
    assert.equal(code(() => rules.approveReversal([], { ...request, amountMinor: 1n }, null)), "missing-approver")
    assert.equal(code(() => rules.approveReversal([], { ...request, reason: "  " }, boss)), "missing-reason")
    assert.throws(() => rules.approveReversal([], request, { ...boss, grants: [] }), /missing grant/)
    assert.throws(() => rules.approveReversal([], { ...request, kind: "void" }, boss), /step-up/)
    const log = rules.approveReversal([], request, boss)
    assert.equal(code(() => rules.approveReversal(log, request, boss)), "duplicate-key")
    assert.equal(code(() => rules.approveReversal(log, { ...request, key: "rev-2", currency: "USD" }, boss)), "invalid-request")
  })

  test("a threshold lets one person refund up to it, and slices of one sale add up", () => {
    const policy = { thresholds: { refund: 500n } }
    const log = rules.approveReversal([], request, null, policy)
    assert.equal(log[0]!.approverId, null)
    assert.equal(code(() => rules.approveReversal([], { ...request, amountMinor: 501n }, null, policy)), "missing-approver")
    assert.equal(code(() => rules.approveReversal(log, { ...request, key: "rev-2", amountMinor: 1n }, null, policy)), "missing-approver")
    assert.equal(code(() => rules.approveReversal([], { ...request, kind: "void" }, null, policy)), "missing-approver")
    assert.equal(rules.approveReversal(log, { ...request, key: "rev-2", sale: "sale-2" }, null, policy).length, 2)
  })

  const pricing: rules.Pricing = { price: () => ({ unitMinor: 100n, costMinor: 60n, floorMinor: 80n }), tax: ({ netMinor }) => netMinor / 10n }
  const ctx = (action: "void" | "credit"): rules.SaleContext => ({ ...books, at, pricing, access: person("cashier-1", action) })
  const reserved = rules.changeSale(rules.shop(shelf()), "sale-1", { action: "reserve", stage: "order", warehouse: "east", until,
    request: { id: "sale-1", currency: "VND", items: [{ sku: "A", quantity: 3n }] } }, ctx("void"))
  const why = { key: "rev-1", requesterId: "clerk-1", reason: "Customer changed their mind" }

  test("reverseSale voids an order with two people and leaves it standing when the cashier approves", () => {
    const undo = (approver: rules.Access | null) =>
      rules.reverseSale(reserved, [], "sale-1", { action: "void" }, ctx("void"), why, approver)
    const done = undo(person("manager-1", "void"))
    assert.deepEqual([done.shop.sales.get("sale-1")!.stage, done.approvals[0]!.amountMinor, done.approvals[0]!.cashierId], ["void", 330n, "cashier-1"])
    assert.equal(rules.stockPosition(done.shop.stock, goods, at).reserved, 0n)
    assert.equal(code(() => undo(person("cashier-1", "void"))), "self-approval")
    assert.equal(code(() => undo(null)), "missing-approver")
    assert.equal(reserved.sales.get("sale-1")!.stage, "order")
    assert.equal(rules.stockPosition(reserved.stock, goods, at).reserved, 3n)
  })

  test("reverseSale reads a return's amount from its credit note", () => {
    const billed = rules.changeSale(reserved, "sale-1", { action: "invoice", invoiceId: "bill-1" }, ctx("credit"))
    const give = (key: string, log: readonly rules.ReversalApproval[], from: rules.Shop, approver: rules.Access | null) =>
      rules.reverseSale(from, log, "sale-1", { action: "credit", creditId: "note-" + key, items: [{ sku: "A", quantity: 1n }] },
        ctx("credit"), { ...why, key }, approver, { thresholds: { return: 110n } })
    const first = give("k1", [], billed, null)
    assert.deepEqual([first.approvals[0]!.kind, first.approvals[0]!.amountMinor], ["return", 110n])
    assert.equal(code(() => give("k2", first.approvals, first.shop, null)), "missing-approver")
    assert.equal(give("k2", first.approvals, first.shop, person("manager-1", "credit")).approvals.length, 2)
  })
})

describe("G7 D53 recomputed debt", () => {
  const customer = { side: "AR", party: "Customer 1", currency: "VND" } as const
  const supplier = { side: "AP", party: "Supplier 1", currency: "VND" } as const
  const events: rules.DebtEvent[] = [
    { ...customer, id: "inv-1", kind: "invoice", day: "2026-05-01", amountMinor: 1000000n },
    { ...customer, id: "pay-1", kind: "payment", day: "2026-05-02", amountMinor: 400000n },
    { ...customer, id: "cn-1", kind: "credit", day: "2026-05-03", amountMinor: 100000n },
    { ...customer, id: "rev-1", kind: "reversal", day: "2026-05-04", amountMinor: 400000n, target: "pay-1" },
    { ...supplier, id: "bill-1", kind: "invoice", day: "2026-05-01", amountMinor: 700n },
    { ...supplier, id: "out-1", kind: "payment", day: "2026-05-05", amountMinor: 900n },
  ]
  const cached = [{ ...customer, balanceMinor: 900000n }, { ...supplier, balanceMinor: -200n }]

  test("both sides are recomputed from events in any order and as of any day", () => {
    const balances = rules.verifyDebtConservation(events, cached)
    assert.deepEqual(balances, [
      { ...supplier, invoicedMinor: 700n, paidMinor: 900n, creditedMinor: 0n, reversedMinor: 0n, balanceMinor: -200n },
      { ...customer, invoicedMinor: 1000000n, paidMinor: 400000n, creditedMinor: 100000n, reversedMinor: 400000n, balanceMinor: 900000n }])
    assert.deepEqual(rules.deriveDebts(events.toReversed()), balances)
    assert.deepEqual(rules.deriveDebts(events, "2026-05-03").map(b => b.balanceMinor), [700n, 500000n])
  })

  test("planted 1 VND change to a cached balance is caught in both directions", () => {
    for (const off of [1n, -1n]) {
      const error = refusal(rules.DebtDriftError, () =>
        rules.verifyDebtConservation(events, [{ ...customer, balanceMinor: 900000n + off }, cached[1]!]))
      assert.deepEqual(error.drift, [{ ...customer, recomputedMinor: 900000n, cachedMinor: 900000n + off, driftMinor: off }])
    }
  })

  test("a missing, invented or repeated cached row is refused, and a settled account needs none", () => {
    const missing = refusal(rules.DebtDriftError, () => rules.verifyDebtConservation(events, [cached[0]!]))
    assert.deepEqual(missing.drift, [{ ...supplier, recomputedMinor: -200n, cachedMinor: null, driftMinor: 200n }])
    const ghost = { ...customer, party: "Nobody", balanceMinor: 1n }
    assert.equal(refusal(rules.DebtDriftError, () => rules.verifyDebtConservation(events, [...cached, ghost])).drift[0]!.driftMinor, 1n)
    assert.throws(() => rules.verifyDebtConservation(events, [...cached, cached[0]!]), /duplicate cached/)
    const paid = { ...supplier, id: "paid", kind: "payment", day: "2026-05-05", amountMinor: 700n } as const
    rules.verifyDebtConservation([events[4]!, paid], [])
  })

  test("a repeated event and a reversal that does not fit its target are refused", () => {
    const undo = (change: object) => () => rules.deriveDebts([...events.slice(0, 3),
      { ...events[3]!, ...change } as rules.DebtEvent])
    undo({})()
    assert.throws(() => rules.deriveDebts([...events, events[0]!]), /duplicate debt event/)
    for (const change of [{ target: "gone" }, { target: "inv-1" }, { target: "rev-1" }, { amountMinor: 400001n },
      { day: "2026-05-01" }, { party: "Customer 2" }, { side: "AP" }, { currency: "USD" }])
      assert.throws(undo(change), /invalid reversal/)
    assert.throws(() => rules.deriveDebts([...events, { ...events[3]!, id: "rev-2", amountMinor: 1n }]), /invalid reversal/)
    for (const amountMinor of [0n, -1n]) assert.throws(undo({ amountMinor }))
    assert.throws(undo({ kind: "gift" }), /invalid debt event/)
  })
})
