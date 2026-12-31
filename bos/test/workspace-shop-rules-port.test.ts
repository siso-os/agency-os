// Synthetic fixtures. IDs follow inside/shop-rules.md, including the four already passing safeguards.
import assert from "node:assert/strict"
import { DatabaseSync } from "node:sqlite"
import { describe, test } from "vitest"
import * as rules from "../workspace/src/shop-rules/index.ts"
import { allocateLandedCost, convertMinorUnits, FxLedger, Receipt,
  type Basis, type Charge, type ReceiptLine } from "../workspace/src/shop-rules/index.ts"

describe("landed-cost / allocator", () => {
  const lot = { lineId: "A", valueMinor: 10n, quantity: 1n, weight: 3n, volume: 7n }
  const freight: Charge = { kind: "freight", amountMinor: 1n, basis: "value" }
  const bases: Basis[] = ["value", "quantity", "weight", "volume"]

  for (const count of [3, 7, 11, 13]) {
    for (const basis of bases) {
      test(`${count} lots by ${basis} conserve each charge and respect both quotas`, () => {
        const key = basis === "value" ? "valueMinor" : basis
        for (let seed = 0; seed < 20; seed++) {
          const lines = Array.from({ length: count }, (_, i) => ({
            ...lot, lineId: String(i), [key]: BigInt(1 + (i * seed) % 17),
          }))
          const divisor = lines.reduce((sum, line) => sum + line[key], 0n)
          if (seed === 0) assert.equal(divisor, BigInt(count))
          for (const amountMinor of [1n, 2n, 17n, 103n, 2n ** 80n + 19n]) {
            const charges = [{ ...freight, basis, amountMinor }]
            const { lines: shares } = allocateLandedCost(lines, charges)
            assert.equal(shares.reduce((a, b) => a + b.allocatedMinor, 0n), amountMinor)
            for (const [i, share] of shares.entries()) {
              const product = lines[i]![key] * amountMinor
              assert.ok(share.allocatedMinor >= product / divisor)
              assert.ok(share.allocatedMinor <= (product + divisor - 1n) / divisor)
            }
            const reversed = allocateLandedCost(lines.toReversed(), charges)
            assert.deepEqual(reversed.lines.toReversed(), shares)
          }
        }
      })
    }
  }

  test("largest remainders win before line ID, ties are independent of input order", () => {
    const lines = ["Z", "A", "B"].map(lineId => ({ ...lot, lineId }))
    const shares = (rows: ReceiptLine[]) => allocateLandedCost(rows, [freight]).lines.map(l => l.allocatedMinor)
    assert.deepEqual(shares(lines), [0n, 1n, 0n])
    lines[0]!.valueMinor = 11n
    assert.deepEqual(shares(lines), [1n, 0n, 0n])
  })

  test("each invoice rounds separately and recoverable VAT reconciles outside inventory by default", () => {
    const lines = [lot, { ...lot, lineId: "B" }]
    const charges: Charge[] = [
      freight, { ...freight, kind: "customs_duty" }, { ...freight, kind: "insurance" },
      { ...freight, kind: "brokerage" }, { ...freight, kind: "handling" },
      { ...freight, kind: "import_vat", amountMinor: 7n },
    ]
    const excluded = allocateLandedCost(lines, charges)
    assert.deepEqual(excluded.lines.map(l => l.allocatedMinor), [5n, 0n])
    assert.equal(excluded.excludedChargesMinor, 7n)
    assert.equal(excluded.capitalizedMinor, 5n)
    const included = allocateLandedCost(lines, charges, { capitalizeImportVat: true })
    assert.deepEqual(included.lines.map(l => l.allocatedMinor), [9n, 3n])
    assert.equal(included.excludedChargesMinor, 0n)
    assert.equal(included.capitalizedMinor, 12n)
  })

  test("invalid or missing measures, duplicate IDs and invalid charges fail closed", () => {
    assert.throws(() => allocateLandedCost([], []), /EMPTY_RECEIPT/)
    assert.throws(() => allocateLandedCost([lot, lot], [freight]), /INVALID_LINE_ID/)
    for (const key of ["valueMinor", "quantity", "weight", "volume"]) {
      for (const n of [0n, -1n, 1.5]) {
        assert.throws(() => allocateLandedCost([{ ...lot, [key]: n }], []), /INVALID_LINE_MEASURE/)
      }
    }
    assert.throws(() => allocateLandedCost([{ ...lot, volume: undefined }], [
      { ...freight, basis: "volume" },
    ]), /INVALID_LINE_MEASURE/)
    assert.throws(() => allocateLandedCost([lot], [{ ...freight, amountMinor: -1n }]), /INVALID_CHARGE/)
  })
})

describe("landed-cost / fx-ledger", () => {
  const rate = {
    pair: "EUR/USD", rateScaled: 1125n, scale: 1000n, effectiveDate: "2026-01-01",
    source: "Daily quote", recordedAt: "2026-01-01T11:00:00Z",
  }
  const lookup = { lineId: "beans", pair: rate.pair, asOf: "2026-01-08" }
  const override = {
    ...lookup, rateScaled: 111n, scale: 100n, actorId: "buyer",
    reason: "Contract rate", recordedAt: "2026-01-08T09:00:00Z",
  }

  test("append snapshots inputs and keeps the full chain of explicit daily corrections", () => {
    const ledger = new FxLedger()
    const input = { ...rate }
    const original = ledger.append(input)
    input.rateScaled = 1n
    assert.equal(original.rateScaled, 1125n)
    assert.throws(() => Object.assign(original, { rateScaled: 2n }), TypeError)
    assert.throws(() => Object.assign(ledger.entries, { 0: input }), TypeError)
    for (const duplicate of [rate, input]) assert.throws(() => ledger.append(duplicate), /FX_RATE_DUPLICATE/)
    assert.throws(() => ledger.append(input, { supersedes: original, reason: " " }), /FX_INVALID_CORRECTION/)
    const correction = ledger.append({ ...rate, rateScaled: 1126n }, {
      supersedes: original, reason: "Corrected source rate",
    })
    assert.equal(ledger.lookup(lookup), correction)
    assert.equal(correction.revision, 2)
    assert.equal(correction.reason, "Corrected source rate")
    assert.throws(() => ledger.append(rate, { supersedes: original, reason: "Stale edit" }), /FX_INVALID_CORRECTION/)
    assert.deepEqual(ledger.entries, [original, correction])
  })

  test("select by pair and latest effective date, never a future quote, with inclusive UTC age", () => {
    const ledger = new FxLedger()
    ledger.append({ ...rate, effectiveDate: "2026-01-09" })
    ledger.append({ ...rate, pair: "GBP/USD" })
    assert.throws(() => ledger.lookup(lookup), /FX_RATE_MISSING/)
    const current = ledger.append(rate)
    ledger.append({ ...rate, effectiveDate: "2025-12-31" })
    assert.equal(ledger.lookup(lookup), current)
    assert.equal(ledger.lookup({ ...lookup, pair: "GBP/USD" }).pair, "GBP/USD")
    assert.throws(() => ledger.lookup({ ...lookup, maxAgeDays: 6 }), /FX_RATE_STALE/)
    assert.throws(() => ledger.lookup({ ...lookup, asOf: "2026-01-17" }), /FX_RATE_STALE/)
    assert.throws(() => ledger.lookup({ ...lookup, asOf: "2026-02-29" }), /FX_INVALID_DATE/)
    assert.throws(() => ledger.lookup({ ...lookup, maxAgeDays: NaN }), /FX_INVALID_LOOKUP/)
    assert.throws(() => ledger.append({ ...rate, scale: 0n }), /FX_INVALID_RATE/)
  })

  test("override covers only one line, date and pair, leaving missing and stale quotes unchanged", () => {
    const ledger = new FxLedger()
    assert.deepEqual(ledger.lookup({ ...lookup, override }), override)
    assert.equal(ledger.entries.length, 0)
    ledger.append(rate)
    assert.deepEqual(ledger.lookup({ ...lookup, maxAgeDays: 0, override }), override)
    assert.throws(() => ledger.lookup({ ...lookup, maxAgeDays: 0 }), /FX_RATE_STALE/)
    for (const change of [{ lineId: "other" }, { pair: "GBP/USD" }, { actorId: "" },
      { asOf: "2026-01-09" }, { reason: " " }]) {
      assert.throws(() => ledger.lookup({ ...lookup, override: { ...override, ...change } }), /FX_INVALID_OVERRIDE/)
    }
  })

  test("half-even conversion handles signed ties and products far above safe integers", () => {
    for (const sign of [-1n, 1n]) {
      for (const [n, expected] of [[1n, 0n], [3n, 2n], [5n, 2n], [7n, 4n]] as const) {
        assert.equal(convertMinorUnits(n * sign, 1n, 2n), expected * sign)
      }
    }
    const huge = 2n ** 96n
    assert.equal(convertMinorUnits(huge + 1n, 3n, 2n), huge * 3n / 2n + 2n)
    assert.equal(convertMinorUnits(51n, 1n, 100n), 1n)
    assert.equal(convertMinorUnits(49n, 1n, 100n), 0n)
  })
})

describe("landed-cost / receipt", () => {
  const line = { lineId: "kettle", valueMinor: 1000n, quantity: 2n }
  const freight: Charge = { kind: "freight", basis: "quantity", amountMinor: 100n }
  const draft = { lines: [line], charges: [freight] }
  const fx = { pair: "GBP/USD", asOf: "2026-05-03" }
  const quote = {
    pair: fx.pair, effectiveDate: fx.asOf, rateScaled: 125n, scale: 100n,
    source: "Market", recordedAt: "2026-05-03T10:00:00Z",
  }

  test("draft edits recalculate from original units and retain the audited override at posting", () => {
    const ledger = new FxLedger()
    ledger.append(quote)
    const receipt = new Receipt({ lines: [{ ...line, fx }], charges: [] }, ledger)
    assert.equal(receipt.status, "draft")
    assert.equal(receipt.snapshot.lots[0]!.unitCostMinor, 625n)
    assert.throws(() => receipt.propose("P", "buyer", [freight]), /RECEIPT_NOT_POSTED/)
    const override = {
      ...fx, lineId: line.lineId, rateScaled: 120n, scale: 100n,
      actorId: "buyer", recordedAt: quote.recordedAt, reason: "Agreed quote",
    }
    const edited = receipt.edit({ ...draft, lines: [{ ...line, fx: { ...fx, override } }] }, ledger)
    assert.equal(edited.lots[0]!.unitCostMinor, 650n)
    assert.equal(edited.lots[0]!.originalValueMinor, 1000n)
    assert.equal(edited.lots[0]!.valueMinor, 1200n)
    assert.throws(() => receipt.edit({ ...draft, lines: [{ ...line, fx }] }), /FX_RATE_MISSING/)
    assert.equal(receipt.snapshot, edited)
    assert.deepEqual(receipt.post().lots[0]!.fxRate, override)
    override.reason = "changed"
    assert.equal(receipt.snapshot.lots[0]!.fxRate?.reason, "Agreed quote")
    assert.throws(() => receipt.edit(draft), /RECEIPT_IMMUTABLE/)
  })

  test("posted lots are snapshots even after source mutation and a daily rate correction", () => {
    const ledger = new FxLedger()
    const first = ledger.append(quote)
    const input = { ...line, fx }
    const charge = { ...freight }
    const receipt = new Receipt({ lines: [input], charges: [charge] }, ledger)
    const posted = receipt.post()
    input.quantity = 1n
    charge.amountMinor = 0n
    ledger.append({ ...quote, rateScaled: 111n }, { supersedes: first, reason: "Revised quote" })
    assert.equal(receipt.status, "posted")
    assert.equal(posted.lots[0]!.fxRate, first)
    assert.equal(posted.lots[0]!.unitCostMinor, 675n)
    assert.equal(posted.charges[0]!.amountMinor, 100n)
    assert.throws(() => Object.assign(posted.lots[0]!, { unitCostMinor: 1n }), TypeError)
    assert.throws(() => receipt.post(), /RECEIPT_IMMUTABLE/)
    assert.throws(() => receipt.edit(draft, ledger), /RECEIPT_IMMUTABLE/)
  })

  test("only a second actor can approve and only application changes margin, exactly once", () => {
    const receipt = new Receipt(draft)
    const posted = receipt.post()
    const late = { ...freight, amountMinor: 101n }
    const pending = receipt.propose("P", "buyer", [late])
    late.amountMinor = 1n
    assert.equal(pending.status, "pending")
    assert.throws(() => receipt.propose("P", "buyer", [late]), /INVALID_PROPOSAL/)
    assert.throws(() => receipt.approve("P", "buyer"), /SELF_APPROVAL/)
    assert.throws(() => receipt.approve("P", " buyer "), /SELF_APPROVAL/)
    assert.throws(() => receipt.approve("P", " "), /INVALID_APPROVAL/)
    assert.throws(() => receipt.apply("P"), /INVALID_TRANSITION/)
    assert.throws(() => Object.assign(pending, { status: "approved" }), TypeError)
    assert.throws(() => Object.assign(pending.allocation.lines[0]!, { allocatedMinor: 1n }), TypeError)
    const approved = receipt.approve("P", "controller")
    assert.equal(approved.status, "approved")
    assert.equal(approved.approverId, "controller")
    assert.equal(receipt.margin("kettle", 900n).grossMarginMinor, 700n)
    assert.throws(() => receipt.approve("P", "controller"), /INVALID_TRANSITION/)
    assert.equal(receipt.apply("P").status, "applied")
    assert.throws(() => receipt.apply("P"), /INVALID_TRANSITION/)
    assert.throws(() => receipt.approve("P", "controller"), /INVALID_TRANSITION/)
    assert.deepEqual(receipt.margin("kettle", 900n), {
      overlayMinor: 101n, effectiveCostMinor: 1201n, effectiveUnitCostMinor: 600n,
      revenueMinor: 1800n, grossMarginMinor: 599n, unitMarginMinor: 300n,
    })
    assert.equal(receipt.snapshot, posted)
    assert.equal(posted.lots[0]!.totalCostMinor, 1100n)
    assert.equal(pending.status, "pending")
  })

  test("late invoices stack by lot, with recoverable tax kept outside gross margin", () => {
    const receipt = new Receipt({ lines: [line, { ...line, lineId: "pan", quantity: 3n }], charges: [] })
    receipt.post()
    for (const id of ["first", "second"]) {
      const proposal = receipt.propose(id, "buyer", [freight, { ...freight, kind: "import_vat" }])
      assert.equal(proposal.allocation.excludedChargesMinor, 100n)
      receipt.approve(id, "reviewer")
      receipt.apply(id)
    }
    assert.equal(receipt.proposals.length, 2)
    assert.equal(receipt.margin("kettle", 800n).overlayMinor, 80n)
    assert.equal(receipt.margin("pan", 800n).overlayMinor, 120n)
    assert.throws(() => receipt.margin("other", 800n), /INVALID_SALE/)
  })
})

const at = "2026-05-01T00:00:00Z", until = "2026-05-01T00:35:00Z"
const books = { day: "2026-05-01", actor: "clerk" }
const here = { sku: "A", warehouse: "east" }
const incoming = { ...here, kind: "receipt", id: "r", qty: 3n, currency: "VND", cost: 60n, lot: "batch" } as const
const issue = { ...here, kind: "issue", id: "i", qty: 1n } as const
const hold = { ...issue, kind: "hold", id: "h", until } as const
const promise = { ...issue, kind: "promise", supplier: "S", currency: "VND", revenue: 201n, qty: 2n } as const
const stock = (...cmd: rules.Movement[]) => rules.stockDocument(rules.emptyStock(), cmd, at, books)
const post = (s: rules.Stock, ...cmd: rules.Movement[]) => rules.stockDocument(s, cmd, at, books)
const levels = (s: rules.Stock, warehouse = "east") => rules.levels(s, { ...here, warehouse }, "VND", at)

test("VND FX before value allocation, per-invoice rounding and exact partial reversals", () => {
  const ledger = new FxLedger()
  const fx = { pair: "USD/VND", asOf: books.day }
  ledger.append({ pair: fx.pair, effectiveDate: books.day, rateScaled: 251n, scale: 1n, source: "daily", recordedAt: at })
  for (let count = 1n; count <= 31n; count++) {
    const receipt = new Receipt({ lines: [
      { lineId: "z", valueMinor: 3n, quantity: count, fx }, { lineId: "a", valueMinor: 250n, quantity: 1n },
    ], charges: [{ kind: "freight", basis: "value", amountMinor: 107n }] }, ledger)
    assert.throws(() => rules.receiptFloor(receipt, "z", "A", "VND", 1n))
    const lot = receipt.post().lots[0]!
    assert.equal(lot.totalCostMinor, 833n)
    assert.equal(rules.receiptFloor(receipt, "z", "A", "VND", 1n).floor_minor, (833n + count - 1n) / count + 1n)
    let cost = 0n, credit = 0n, expense = 0n
    for (let before = 0n; before < count; before++) {
      const step = rules.returnCost(lot, before, 1n)
      cost += step.cost
      credit += step.credit
      expense += step.expense
      assert.deepEqual({ cost, credit, expense }, rules.returnCost(lot, 0n, before + 1n))
      for (const revised of [0n, 80n, 111n]) {
        const change = rules.costCorrection(lot, before + 1n, revised)
        assert.equal(change.expense + change.inventory + change.payable, 0n)
        if (before + 1n === count) assert.equal(change.inventory, 0n)
      }
    }
    assert.deepEqual([cost, credit, expense], [833n, 753n, 80n])
    assert.throws(() => rules.returnCost(lot, count, 1n))
    assert.throws(() => rules.returnCost(lot, 0n, 0n))
    assert.throws(() => rules.costCorrection(lot, count + 1n, 0n))
  }
})

test("01 supplier opt-in, last known cost, no double promise across showrooms and FIFO covering", () => {
  const physical = stock({ ...incoming, qty: 1n })
  assert.throws(() => post(physical, promise), /local/)
  const empty = post(physical, issue)
  const sell = { ...promise, id: "first" }
  for (const supplierCount of [undefined, null, 1n])
    assert.throws(() => rules.stockDocument(empty, [sell], at, { ...books, supplierCount }), /supplier/)
  const one = rules.stockDocument(empty, [sell], at, { ...books, supplierCount: 2n })
  assert.throws(() => rules.stockDocument(one, [{ ...sell, warehouse: "west", id: "other" }], at,
    { ...books, supplierCount: 2n }), /supplier/)
  const two = rules.stockDocument(one, [{ ...sell, id: "second" }], at, { ...books, supplierCount: 4n })
  const receipt = { ...incoming, id: "cover", qty: 1n, supplier: "S", cost: 55n }
  assert.throws(() => post(two, { ...receipt, cost: 0n }), /priced/)
  const covered = post(two, receipt, { ...receipt, id: "later", cost: 80n })
  assert.deepEqual(covered.promises.map(p => p.outstanding), [0n, 2n])
  assert.deepEqual(covered.journal.map(r => r.profit), [81n, 81n, 5n, -20n])
  assert.equal(levels(covered).onHand, 0n)
  assert.throws(() => post(covered, { kind: "reverseReceipt", id: "undo", target: "cover" }))
})

test("01 unknown cost defers revenue, closed periods stay closed, returns release open then newest", () => {
  const initial = rules.stockDocument(stock(), [{ ...promise, qty: 4n }], at, { ...books, supplierCount: 4n })
  const june = { ...books, day: "2026-06-01", closedThrough: "2026-05-31" }
  const receipt = { ...incoming, supplier: "S", qty: 1n }
  const s = rules.stockDocument(initial, [receipt, { ...receipt, id: "later", cost: 61n }], at, june)
  assert.deepEqual(s.journal.map(j => [j.booked, j.revenue, j.awaiting]), [
    [books.day, 0n, 201n], [june.day, 50n, -50n], [june.day, 51n, -51n],
  ])
  const back = { kind: "returnPromise", target: "i", id: "ret", qty: 3n } as const
  const partial = rules.stockDocument(s, [back, back], at, june)
  assert.deepEqual(partial.layers.map(l => l.balances.get("east")), [0n, 1n])
  assert.throws(() => post(partial, { ...back, id: "over", qty: 2n }))
  const all = rules.stockDocument(partial, [{ ...back, id: "end", qty: 1n }], at, june)
  for (const key of ["revenue", "awaiting", "profit"] as const)
    assert.equal(all.journal.reduce((n, row) => n + row[key]!, 0n), 0n)
})

test("01 receipt revisions preserve issued slices and reject stale, underpaid, held or closed changes", () => {
  const s = stock(incoming, issue, hold)
  const correction = { kind: "correct", layer: "r", revision: 0, id: "c", qty: 4n, cost: 65n, reason: "vendor bill" } as const
  const revised = post(s, correction, correction)
  assert.equal(revised.revisions[0]!.issuedDelta, 5n)
  assert.equal(revised.issues.get("i")!.parts[0]!.cost, 60n)
  assert.equal(levels(revised).value, 195n)
  assert.throws(() => post(revised, { ...correction, id: "stale" }), /stale/)
  assert.throws(() => post(s, { ...correction, qty: 1n }), /held/)
  assert.throws(() => rules.stockDocument(s, [correction], at, { ...books, paid: 261n }), /paid/)
  assert.throws(() => rules.stockDocument(s, [correction], at, { ...books, day: "2026-06-01", closedThrough: books.day }), /closed/)
  const owed = rules.stockDocument(stock(), [promise, { ...incoming, supplier: "S", qty: 1n }], at,
    { ...books, supplierCount: 2n })
  const fixed = post(owed, correction)
  assert.equal(levels(fixed).free, 2n)
  assert.deepEqual(fixed.promises[0]!.parts.map(p => p.cost), [60n, 65n])
})

test("02 atomic last piece, retry, altered replay, stale epoch and rollback on a later shortage", async () => {
  let s = stock({ ...incoming, qty: 1n })
  const place = async (id: string) => { s = post(s, { ...hold, id }) }
  const results = await Promise.allSettled([place("a"), place("b"), place("a")])
  assert.deepEqual(results.map(r => r.status), ["fulfilled", "rejected", "fulfilled"])
  assert.deepEqual([s.holds.size, levels(s).free, levels(s).reorder], [1, 0n, true])
  assert.throws(() => post(s, { ...hold, id: "a", qty: 2n }), /conflict/)
  assert.throws(() => post(s, { kind: "release", id: "free", target: "a" }, { ...issue, qty: 2n }))
  assert.equal(s.holds.size, 1)
  const released = post(s, { kind: "release", id: "free", target: "a" })
  assert.equal(levels(released).free, 1n)
  assert.throws(() => post(released, { kind: "commit", id: "late", target: "a" }))
  const fenced = rules.stockDocument(released, [issue], at, books, 2n)
  assert.throws(() => post(fenced, issue), /stale/)
})

test("03 merge keeps lots, barcode redirects, cost, FIFO and FEFO, with pending work blocking retirement", () => {
  const old = { ...incoming, sku: "B", qty: 1n }
  const other = { ...incoming, id: "other", cost: 100n, expires: until }
  const merge = { kind: "merge", id: "merge", from: "B", into: "A" } as const
  const both = stock(old, other, { kind: "barcode", id: "code", sku: "B", code: "old" })
  assert.throws(() => post(both, { ...hold, sku: "B" }, merge), /pending/)
  const s = post(both, merge)
  assert.equal(s.codes.get("old"), "A")
  assert.throws(() => post(s, old), /stale/)
  assert.deepEqual([levels(s).value, levels(s).average], [360n, 90n])
  assert.deepEqual(rules.pick(s, { ...issue, qty: 2n }, Date.parse(at)).map(p => p.cost), [60n, 100n])
  assert.equal(rules.pick(s, { ...issue, method: "FEFO" }, Date.parse(at))[0]!.cost, 100n)
})

test("04 display and opened prices, serial continuity and pinned-layer condition are independent", () => {
  const split = { kind: "condition", condition: "display", layer: "r", warehouse: "east", qty: 1n, price: 77n, id: "show" } as const
  const s = stock({ ...incoming, qty: 1n, serial: "serial" }, split)
  assert.deepEqual([levels(s).free, levels(s).value, s.layers[1]!.price, s.layers[1]!.serial], [1n, 60n, 77n, "serial"])
  assert.throws(() => post(s, { ...split, id: "twice" }))
  assert.throws(() => post(s, { ...issue, layer: "show" }))
  const opened = post(s, { ...split, condition: "opened", layer: "show", price: 65n, id: "open" })
  assert.throws(() => post(opened, { ...issue, condition: "display", layer: "open" }))
  assert.equal(levels(post(opened, { ...issue, condition: "opened", serial: "serial" })).free, 0n)
})

test("stock conservation across transfers, cancellation, damage, adjustments and unpriced counts", () => {
  const send = { ...issue, kind: "transfer", destination: "west", qty: 2n } as const
  const s = stock(incoming, send)
  assert.equal(levels(s).free, 1n)
  assert.equal(levels(post(s, { kind: "cancel", target: "i", id: "cancel" })).free, 3n)
  const received = post(s, { kind: "receive", target: "i", id: "arrive" })
  assert.equal(levels(received, "west").value, 120n)
  assert.throws(() => post(received, { kind: "cancel", target: "i", id: "twice" }))
  assert.throws(() => stock(incoming, { ...send, destination: "east" }))
  const changed = post(received, { ...issue, kind: "damage", id: "broken" },
    { ...issue, kind: "adjustOut", id: "lost", warehouse: "west" },
    { ...here, id: "found", kind: "found", qty: 2n, currency: "VND", lot: "count" })
  assert.equal(levels(changed).unpriced, 2n)
  assert.equal(levels(changed).value, 0n)
  assert.equal(levels(changed, "west").value, 60n)
  assert.throws(() => post(changed, { ...issue, id: "short", qty: 3n }))
})

test("05 inclusive VAT rounds net first, with signed reversals", () => {
  assert.deepEqual([3n, -3n, 9n, -9n].map(n => rules.inclusiveVat(n, 2000n)), [0n, 0n, 1n, -1n])
  for (let n = 0n; n < 500n; n++) assert.equal(rules.inclusiveVat(n, 800n), -rules.inclusiveVat(-n, 800n))
})

const pricing: rules.Pricing = {
  price: ({ lineId }) => ({ unitMinor: 100n, costMinor: lineId === "two" ? 70n : 60n, floorMinor: 80n }),
  tax: ({ netMinor }) => netMinor / 10n,
}
const access = { actor: books.actor, grants: ["orders-pos.read", "orders-pos.write", "orders-pos.credit.issue",
  "orders-pos.void", "orders-pos.price.override"] }
const ctx = { ...books, at, pricing, access }
const reserve = {
  action: "reserve", stage: "preorder", warehouse: "east", until,
  request: { id: "sale", currency: "VND", items: [{ sku: "A", quantity: 3n }] },
} satisfies rules.SaleCommand
const invoice = { action: "invoice", invoiceId: "bill" } as const
const tender = { source: "till", source_id: "deposit", method: "card", capturedAt: at, currency: "VND", amountMinor: 100n } as const
const create = () => rules.shop(stock(incoming))
const change = (s: rules.Shop, command: rules.SaleCommand, context: rules.SaleContext = ctx) =>
  rules.changeSale(s, "sale", command, { ...context, access: { ...context.access,
    verified: command.action === "credit" ? "orders-pos.credit.issue" :
      command.action === "void" ? "orders-pos.void" : "orders-pos.price.override" } })
const sale = (s: rules.Shop) => s.sales.get("sale")!

test("03 repeated SKU line costs survive credits, refund due and exact stock restoration", () => {
  const items = [{ sku: "A", lineId: "one", quantity: 1n }, { sku: "A", lineId: "two", quantity: 2n }]
  const request = { ...reserve.request, discountMinor: 5n, items }
  assert.throws(() => rules.priceQuote({ ...request, items: [items[0]!, items[0]!] }, pricing), /distinct/)
  const reserved = change(create(), { ...reserve, request })
  const paid = change(reserved, { action: "capture", tender: { ...tender, amountMinor: 323n } })
  const issued = change(paid, invoice)
  const bill = sale(issued).invoice!
  assert.deepEqual(bill.lines.map(l => l.cost_basis_minor), [60n, 70n])
  const credit = { action: "credit", creditId: "one", items: [{ ...items[1]!, quantity: 1n }] } as const
  const partial = change(issued, { ...credit, items: [...credit.items] })
  assert.equal(levels(partial.stock).free, 1n)
  assert.throws(() => change(partial, { ...credit, items: [...credit.items] }), /duplicate/)
  assert.throws(() => change(partial, { action: "credit", creditId: "over", items }), /exceeds/)
  const all = change(partial, { action: "credit", creditId: "last", items: [items[0]!, ...credit.items] })
  assert.equal(sale(all).stage, "returned")
  assert.equal(rules.totals(sale(all)).refundMinor, bill.totalMinor)
  assert.equal(levels(all.stock).value, 180n)
  assert.deepEqual(sale(all).invoice, bill)
})

test("06 competing invoice attempts publish only one immutable snapshot and one dispatch", async () => {
  let current = change(create(), reserve)
  const issue = async (invoiceId: string) => { current = change(current, { ...invoice, invoiceId }) }
  const attempts = await Promise.allSettled([issue("one"), issue("two")])
  assert.equal(attempts.filter(a => a.status === "fulfilled").length, 1)
  assert.equal(current.outbox.length, 1)
  assert.throws(() => Object.assign(sale(current).invoice!.lines[0]!, { quantity: 0n }), TypeError)
  assert.throws(() => Object.assign(sale(current).invoice!, { totalMinor: 0n }), TypeError)
  assert.throws(() => change(current, { action: "void" }), /issued/)
  assert.equal(levels(current.stock).onHand, 0n)
})

test("06 timeout survives restore, stale claims cannot send and a nonmatching probe never settles", () => {
  const row = change(change(create(), reserve), invoice).outbox[0]!
  const fence = { epoch: 0n, paused: false }, claim = { kind: "claim", token: "claim" } as const
  const send = { kind: "send", token: claim.token } as const
  const claimed = rules.dispatch(row, fence, claim)
  assert.throws(() => rules.dispatch(claimed, fence, { ...send, token: "wrong" }))
  assert.equal(rules.restoreWriter(claimed, 1n).state, "queued")
  const pending = rules.restoreWriter(rules.dispatch(claimed, fence, send), 1n)
  const fresh = { ...fence, epoch: 1n }
  const proof = { kind: "probe", observed: row.effect } as const
  for (const invalid of [fence, { ...fresh, paused: true }, { ...fresh, zeroEgress: true }])
    assert.throws(() => rules.dispatch(pending, invalid, proof), /fenced/)
  assert.throws(() => rules.dispatch(pending, fresh, claim))
  assert.throws(() => rules.dispatch(pending, fresh, send))
  for (const observed of [null, { ...row.effect, amount: 1n }, { ...row.effect, payload: {} },
    { ...row.effect, currency: "GBP" }, { ...row.effect, id: "other" }])
    assert.equal(rules.dispatch(pending, fresh, { kind: "probe", observed }).state, "pending")
  assert.equal(rules.dispatch(pending, fresh, proof).state, "verified")
})

test("07 bank promises, forged amounts and noncash overpayment fail, exact replays settle once", () => {
  const s = change(create(), reserve)
  const transfer = { ...tender, source: "bank", method: "bank_transfer" } as const
  const capture = { action: "capture", tender: transfer } as const
  assert.throws(() => change(s, capture), /confirmed/)
  const verified = { ...ctx, bank: new Map([[transfer.source_id, transfer]]) }
  assert.throws(() => change(s, { ...capture, tender: { ...transfer, amountMinor: 99n } }, verified), /confirmed/)
  const paid = change(s, capture, verified)
  assert.equal(sale(change(paid, capture, verified)).captures.length, 1)
  assert.throws(() => change(paid, { ...capture, tender: { ...transfer, amountMinor: 101n } }, verified), /conflict/)
  const excess = { ...transfer, source_id: "other", amountMinor: 231n }
  assert.throws(() => change(paid, { action: "capture", tender: excess },
    { ...ctx, bank: new Map([["other", excess]]) }), /cash/)
})

test("09 trade-in pays face value without changing VAT or cash and only cash yields change", () => {
  const s = change(create(), reserve)
  const partial = change(s, { action: "capture", tender: { ...tender, method: "trade_in" } })
  assert.equal(sale(partial).quote.taxMinor, 30n)
  const paid = change(partial, { action: "capture", tender: { ...tender, source_id: "other", method: "cash", amountMinor: 250n } })
  assert.deepEqual(rules.totals(sale(paid)), { cashMinor: 230n, paidMinor: 330n, changeMinor: 20n, balanceMinor: 0n, refundMinor: 0n })
})

test("10 failed preorder conversion leaves a historical deposit and reservation untouched for retry", () => {
  const capturedAt = "2026-04-30T23:50:00+07:00"
  const s = change(change(create(), reserve), { action: "capture", tender: { ...tender, capturedAt } })
  assert.throws(() => change(s, invoice, { ...ctx, closedThrough: books.day }), /closed/)
  assert.equal(sale(s).stage, "preorder")
  assert.equal(levels(s.stock).reserved, 3n)
  const done = change(s, invoice, { ...ctx, closedThrough: "2026-04-30" })
  assert.equal(rules.totals(sale(done)).balanceMinor, 230n)
  assert.deepEqual(sale(done).captures.map(c => [c.capturedAt, c.method]), [[capturedAt, "card"]])
  assert.equal(rules.totals(sale(change(s, { action: "void" }))).refundMinor, 100n)
})

test("14 one draft per supplier follows shrink and void, approved purchases block the entire edit", () => {
  const source = { ...ctx, demand: (items: rules.Item[]) => items.map((l, i) => ({
    supplier: i < 2 ? "S" : "T", sku: l.sku, lineId: l.lineId!, qty: l.quantity, buy: 50n,
  })) }
  const items = ["a", "b", "c"].map(lineId => ({ sku: "A", lineId, quantity: 1n }))
  const s = change(create(), { ...reserve, request: { ...reserve.request, items } }, source)
  assert.deepEqual(s.purchases.map(p => p.lines.length), [2, 1])
  const shrink = { action: "shrink", items: items.slice(0, 1) } as const
  const smaller = change(s, shrink, source)
  assert.equal(levels(smaller.stock).free, 2n)
  assert.deepEqual(smaller.purchases.map(p => p.status), ["draft", "cancelled"])
  const cancelled = change(smaller, { action: "void" }, source)
  assert.equal(levels(cancelled.stock).free, 3n)
  assert.ok(cancelled.purchases.every(p => p.status === "cancelled"))
  s.purchases[0] = rules.purchase(s.purchases[0]!, { action: "approve", actor: "checker" })
  assert.throws(() => change(s, shrink, source), /approved/)
  assert.equal(levels(s.stock).reserved, 3n)
})

test("14 partial purchase receipts cannot exceed demand, reopen a terminal order or change on retry", () => {
  const draft = rules.syncDrafts([], "sale", "VND", "buyer",
    [{ supplier: "S", sku: "A", qty: 3n, buy: 10n, lineId: "line" }])[0]!
  assert.throws(() => rules.purchase(draft, { action: "approve", actor: "buyer" }))
  const sent = rules.purchase(rules.purchase(draft, { action: "approve", actor: "checker" }), { action: "send" })
  const receive = { action: "receive", lineId: "line", id: "R", qty: 2n } as const
  const partial = rules.purchase(sent, receive)
  assert.equal(partial.status, "partial")
  assert.equal(rules.purchase(partial, receive), partial)
  assert.throws(() => rules.purchase(partial, { ...receive, qty: 1n }))
  assert.throws(() => rules.purchase(partial, { ...receive, id: "over" }))
  assert.throws(() => rules.purchase(partial, { action: "cancel" }))
  const done = rules.purchase(partial, { ...receive, qty: 1n, id: "last" })
  assert.equal(rules.purchase(done, { action: "close" }).status, "closed")
})

test("15 and 22 unknown is distinct from zero, strict one-fifth drift and predecode sheet limits", () => {
  const encode = (s: string) => new TextEncoder().encode(s)
  const sheet = encode("A\t\r\nB\t0\r\nC\t4\r\nD\t9\r\n")
  const previous = ["A", "B", "C", "D", "E"]
  const parsed = rules.supplierSheet(sheet, previous)
  assert.deepEqual(parsed.rows.map(r => r.stock), [null, 0n, 4n, 9n])
  assert.equal(parsed.review, false)
  assert.equal(rules.supplierSheet(sheet, [...previous, "F"]).review, true)
  for (const bad of ["A\t1\nA\t2", "A\t1.5", "A\t-1", "A", "A\t9223372036854775808"])
    assert.throws(() => rules.supplierSheet(encode(bad), []))
  assert.throws(() => rules.supplierSheet(new Uint8Array([255]), []))
  assert.throws(() => rules.supplierSheet(new Uint8Array(1048577).fill(255), []), /byte limit/)
  assert.throws(() => rules.supplierSheet(encode("A\t1\t1"), []), /column limit/)
  assert.throws(() => rules.supplierSheet(encode("A\t1\n".repeat(10000) + "B\t1"), []), /row limit/)
})

const bills: rules.Bill[] = ["A", "B"].map(id => ({
  id, party: "buyer", currency: "VND", issued: books.day, side: "AR", amount: 100n,
}))
const statement: rules.Statement = {
  source: "BANK", sourceId: "payment", reference: "A, B", amount: 200n, currency: "VND", account: "bank", booked: books.day,
}
const blank = { payments: [], matched: [] }

test("08 exact named open balances once, else human review without a partial posting", async () => {
  let s: rules.Reconciliation = blank
  const apply = async () => { s = rules.match(s, bills, statement)! }
  await Promise.all([apply(), apply()])
  assert.deepEqual(s.payments.map(p => [p.invoice, p.amount]), [["A", 100n], ["B", 100n]])
  assert.throws(() => rules.match(s, bills, { ...statement, amount: 199n }), /conflict/)
  assert.equal(rules.match(s, bills, { ...statement, sourceId: "again" }), null)
  for (const bad of [{ amount: 199n }, { reference: "A,A" }, { reference: "A,Z" }, { currency: "GBP" },
    { booked: "2026-04-30" }, { reference: "A, B," }])
    assert.equal(rules.match(blank, bills, { ...statement, ...bad }), null)
  for (const bad of [{ party: "someone" }, { side: "AP" as const }])
    assert.equal(rules.match(blank, [bills[0]!, { ...bills[1]!, ...bad }], statement), null)
  assert.equal(blank.payments.length, 0)
})

test("12 dated evidence and unambiguous matches only, even with posting lag", () => {
  const row = { ...statement, reference: "INV-1" }
  const payment = { invoice: "A", account: "bank", reference: "inv1", amount: 200n, booked: "2026-05-02", currency: "VND" }
  const s = { payments: [payment], matched: [] }
  assert.equal(rules.match(s, bills, row), null)
  assert.equal(rules.match(s, bills, row, 1)!.matched.length, 1)
  assert.equal(rules.match({ ...s, payments: [payment, payment] }, bills, row, 1), null)
  assert.equal(rules.match(s, bills, { ...row, amount: 201n }, 1), null)
  for (const booked of ["", "2026-02-29"]) assert.throws(() => rules.match(s, bills, { ...row, booked }))
  assert.throws(() => rules.match(s, bills, row, 32))
})

test("13 separate COD delivery, fees, deposit and hidden shortfalls, no netting exceptions", () => {
  const due = rules.codDue(120000n, 20000n, 10000n)
  assert.equal(due, 110000n)
  assert.throws(() => rules.codDue(120000n, 120001n, 0n))
  const expected = new Map([["A", due], ["B", due]])
  const first = { reference: "A", collected: due, fee: 10000n, remitted: 100000n }
  const report = rules.reconcileCod([{ ...first, remitted: 98000n }, { ...first, reference: "B", remitted: 102000n }], expected)
  assert.deepEqual(report.exceptions.map(e => e.difference), [-2000n, 2000n])
  assert.equal(report.statements.length, 0)
  assert.equal(rules.reconcileCod([{ ...first, collected: due - 1n }], expected).exceptions.length, 1)
  assert.equal(rules.reconcileCod([first], expected).statements.length, 1)
  assert.throws(() => rules.reconcileCod([first, first], expected))
  assert.throws(() => rules.reconcileCod([first], new Map()))
})

test("16 live floors are checked at proposal, independent review and quote, even after landed costs change", () => {
  const floor = { sku: "A", currency: "VND", buy_minor: 60n, landed_minor: 70n, floor_minor: 80n }
  const offer = { id: "offer", book: "retail", sku: "A", currency: "VND", maker: "buyer",
    price: 80n, start: books.day, end: "2026-06-01" }
  const stale = { ...floor, floor_minor: 81n }
  assert.throws(() => rules.propose(offer, stale))
  const proposed = [rules.propose(offer, floor)]
  assert.throws(() => rules.review(proposed, "offer", "buyer", true, floor))
  assert.throws(() => rules.review(proposed, "offer", "clerk", true, stale))
  const approved = rules.review(proposed, "offer", "clerk", true, floor)
  assert.equal(rules.quotePrice(approved, "retail", "A", books.day, floor), 80n)
  assert.equal(rules.quotePrice(approved, "retail", "A", offer.end, floor), null)
  assert.throws(() => rules.quotePrice(approved, "retail", "A", books.day, stale))
  const overlap = rules.propose({ ...offer, id: "new" }, floor)
  assert.throws(() => rules.review([...approved, overlap], "new", "clerk", true, floor), /overlap/)
})

test("16 discounts conserve every penny and a margin override cannot bypass actual cost or erase refusal", () => {
  for (let i = 1n; i < 128n; i++) {
    const weights = [i, i + 2n, 4n, 0n]
    const parts = rules.allocateDiscount(i + 1n, weights)
    assert.equal(parts.reduce((a, b) => a + b), i + 1n)
    assert.ok(parts.every((n, index) => n >= 0n && n <= weights[index]!))
  }
  let s = create()
  for (const override of [false, true])
    s = change(s, { ...reserve, override, request: { ...reserve.request, discountMinor: 121n } })
  assert.deepEqual([s.sales.size, s.refusals.length, levels(s.stock).free], [0, 2, 3n])
  assert.equal(s.refusals[0]!.actor, books.actor)
  assert.equal(rules.priceQuote({ ...reserve.request, discountMinor: 120n }, pricing, true).taxMinor, 18n)
})

test("17 allowlists omit costs, nested metadata and unknown fields on every wire projection", () => {
  for (const [area, field] of [["inventory", "unit_cost_minor"], ["pricing", "floor_minor"],
    ["purchasing", "buy_minor"], ["orders-pos", "cost_basis_minor"]] as const) {
    const row = { sku: "A", [field]: 52n, status: { cost: 99n }, secretCost: 80n }
    const grants = [area + ".read", "*"]
    assert.throws(() => rules.project(area, row, null))
    assert.deepEqual(rules.project(area, row, { ...books, grants }), { sku: "A" })
    grants.push(area === "orders-pos" ? "orders-pos.margin.read" : area + ".cost.read")
    assert.deepEqual(rules.project(area, row, { ...books, grants }), { sku: "A", [field]: "52" })
  }
})

test("18 exact expiry frees web stock once, changed terms at equal totals and late payments require review", () => {
  const delivery = { id: "post", price: 5n }
  const s = change(create(), { ...reserve, delivery })
  assert.equal(rules.levels(s.stock, here, "VND", "2026-05-01T00:34:59.999Z").free, 0n)
  assert.equal(rules.levels(s.stock, here, "VND", until).free, 3n)
  assert.throws(() => change(s, invoice, { ...ctx, delivery, at: until }), /late/)
  assert.throws(() => change(s, { action: "capture", tender }, { ...ctx, at: until }), /late/)
  assert.throws(() => change(s, invoice), /changed/)
  const raised = { ...pricing, price: () => ({ unitMinor: 101n, floorMinor: 80n }) }
  assert.throws(() => change(s, invoice, { ...ctx, delivery, pricing: raised }), /changed/)
  assert.throws(() => change(s, invoice, { ...ctx, delivery: { ...delivery, price: 2n }, pricing: raised }), /changed/)
  assert.throws(() => change(s, { action: "capture", tender }, { ...ctx, delivery, pricing: raised }), /changed/)
  const done = change(s, invoice, { ...ctx, delivery })
  assert.equal(rules.levels(done.stock, here, "VND", until).free, 0n)
})

test("20 SQLite STRICT signed 64-bit round trip, schema and wire reject planted violations", () => {
  const db = new DatabaseSync(":memory:")
  try {
    db.exec("CREATE TABLE receipts(amount INTEGER NOT NULL, booked TEXT NOT NULL) STRICT")
    const columns = db.prepare("PRAGMA table_info(receipts)").all()
    rules.checkColumns(columns.map(col => ({ name: String(col.name), type: String(col.type),
      kind: col.name === "amount" ? "money" : "instant" })))
    const insert = db.prepare("INSERT INTO receipts VALUES(?, ?)")
    const select = db.prepare("SELECT amount FROM receipts ORDER BY rowid")
    select.setReadBigInts(true)
    const edge = 2n ** 63n
    const amounts = [-edge, 9007199254740993n, edge - 1n]
    for (const n of amounts) insert.run(rules.signedMinor(n), at)
    assert.deepEqual(select.all().map(row => row.amount), amounts)
    assert.throws(() => insert.run(1.5, at))
    for (const invalid of [1.1, 1, -edge - 1n, edge, "12"]) assert.throws(() => rules.signedMinor(invalid))
    for (const type of ["REAL", "INT", "NUMERIC", "TEXT"])
      assert.throws(() => rules.checkColumns([{ name: "amount", kind: "money", type }]))
    assert.throws(() => rules.checkColumns([{ name: "booked", kind: "instant", type: "TIMESTAMP" }]))
    assert.throws(() => rules.priceQuote(reserve.request, { ...pricing, price: () => ({ unitMinor: edge - 1n, floorMinor: 0n }) }))
  } finally { db.close() }
})

test("21 shop midnight changes the local day without changing the instant", () => {
  const time = "2026-01-31T17:30:00Z"
  assert.equal(rules.saleDay(time, "Asia/Ho_Chi_Minh"), "2026-02-01")
  assert.equal(rules.saleDay(time, "America/New_York"), "2026-01-31")
  assert.equal(rules.instant("2026-02-01T00:30:00+07:00"), rules.instant(time))
  for (const bad of ["2026-02-30T00:00:00Z", "2026-02-01T00:00:00", "2026-02-01T24:00:00Z"])
    assert.throws(() => rules.instant(bad))
})

test("23 each missing grant, session or step-up independently denies elevated operations", () => {
  for (const [action, grants, verified] of [
    ["adjust", ["inventory.adjust", "inventory.adjust.write"], "inventory.adjust.write"],
    ["correct", ["inventory.adjust", "inventory.adjust.write", "inventory.cost.read"], "inventory.adjust.write"],
    ["damage", ["inventory.writeoff"], "inventory.writeoff"],
    ["credit", ["orders-pos.read", "orders-pos.write", "orders-pos.credit.issue"], "orders-pos.credit.issue"],
    ["override", ["orders-pos.read", "orders-pos.write", "orders-pos.price.override"], "orders-pos.price.override"],
    ["void", ["orders-pos.read", "orders-pos.write", "orders-pos.void"], "orders-pos.void"],
  ] as const) {
    const session = { actor: "clerk", grants, verified }
    assert.equal(rules.authorize(session, action), "clerk")
    assert.throws(() => rules.authorize(null, action))
    assert.throws(() => rules.authorize({ ...session, verified: "*" }, action))
    for (const omit of grants)
      assert.throws(() => rules.authorize({ ...session, grants: grants.filter(g => g !== omit) }, action))
  }
})

test("24 daily AR drift is read-only, dated, currency scoped and covers both missing sides", () => {
  const matched = rules.match(blank, bills, { ...statement, booked: "2026-05-02" })!
  const before = structuredClone(matched)
  const reported = new Map([["missing", 10n]])
  const rows = [...bills, { ...bills[0]!, id: "C", currency: "GBP" }, { ...bills[0]!, id: "D", side: "AP" as const }]
  assert.deepEqual(rules.dailyBalances(rows, matched.payments, "VND", books.day, reported),
    [{ party: "buyer", reported: 0n, actual: 200n }, { party: "missing", reported: 10n, actual: 0n }])
  assert.deepEqual(rules.dailyBalances(rows, matched.payments, "VND", "2026-05-02", new Map()), [])
  assert.deepEqual(matched, before)
})

test("02 and 06 stale decisions cannot publish a second sale after racing from the same revision", async () => {
  const book = new rules.MemoryBook(change(create(), reserve))
  const compete = async (invoiceId: string) => {
    const { revision, value } = book.read()
    const decision = change(value, { ...invoice, invoiceId })
    await Promise.resolve()
    book.publish(revision, decision)
    decision.outbox.length = 0
  }
  const result = await Promise.allSettled([compete("first"), compete("second")])
  assert.deepEqual(result.map(r => r.status), ["fulfilled", "rejected"])
  const snapshot = book.read()
  assert.equal(snapshot.revision, 1n)
  assert.equal(snapshot.value.outbox.length, 1)
  assert.equal(sale(snapshot.value).invoice!.id, "first")
  assert.equal(levels(snapshot.value.stock).free, 0n)
})

test("23 command fields cannot substitute for an authenticated override or credit grant", () => {
  assert.throws(() => rules.changeSale(create(), "sale", { ...reserve, override: true }, ctx), /step-up/)
  const s = change(change(create(), reserve), invoice)
  assert.throws(() => rules.changeSale(s, "sale", { action: "credit", creditId: "c", items: reserve.request.items },
    { ...ctx, access: { ...access, verified: "orders-pos.void" } }), /step-up/)
  assert.equal(levels(s.stock).free, 0n)
})
