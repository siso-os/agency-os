#!/usr/bin/env node
// Run with Node 22.18+ (native TS). All generated prices and charges are integer minor units.
// Buying posts domestic goods. The foreign freight bill has its own versioned FX evidence.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { costs, lineSum, sharesOf } from '../bos/workspace/src/buying/sums.ts'
import { allocateLandedCost } from '../bos/workspace/src/shop-rules/allocator.ts'
import { convertMinorUnits, FxLedger } from '../bos/workspace/src/shop-rules/fx-ledger.ts'

export function generateSequence(seed) {
  // Mulberry32. Include deliberately tied, reverse-ordered receipts among mixed measures.
  let state = seed
  function draw(n) {
    let x = state = (state + 0x6d2b79f5) >>> 0
    x = Math.imul(x ^ x >>> 15, x | 1)
    x ^= x + Math.imul(x ^ x >>> 7, x | 61)
    return ((x ^ x >>> 14) >>> 0) % n
  }
  const tied = seed % 5 === 1
  const size = 2 + draw(4), count = 3 + draw(6)
  const lines = Array.from({ length: size }, (_, i) => ({
    id: String.fromCharCode(65 + size - i - 1), stock: 'sku-' + (i % 3),
    count: tied ? count : 3 + draw(7), price: 1 + draw(200), kg: tied ? 2 : 1 + draw(8),
  }))
  if (!tied) for (let i = size - 1; i > 0; i--) {
    const j = draw(i + 1)
    ;[lines[i], lines[j]] = [lines[j], lines[i]]
  }
  // One USD cent buys ~250 dong. One EUR cent buys ~1.1 USD cents.
  const dong = seed % 2 === 1
  const rate = dong ? (tied ? 251 : 245 + draw(11)) : 100 + draw(21)
  const sequence = [
    { kind: 'purchase', currency: dong ? 'VND' : 'USD', freightRuleVersion: 2, lines },
    { kind: 'freight', by: tied ? 'count' : ['count', 'weight', 'value'][draw(3)],
      foreign: dong ? 'USD' : 'EUR', amount: tied ? 1 + size * draw(10) : 1 + draw(160),
      rate, scale: dong ? 1 : 100 },
  ]
  const line = lines[draw(size)]
  const first = { kind: 'return', id: 'R1', lineId: line.id, quantity: 1 + draw(line.count - 2) }
  sequence.push(first, { ...first }) // Delivery retry must have no effect.
  const left = line.count - first.quantity
  sequence.push({ kind: 'return', id: 'R2', lineId: line.id, quantity: 1 + draw(left) })
  if (draw(2)) {
    const other = lines.find(row => row.id !== line.id)
    sequence.push({ kind: 'return', id: 'R3', lineId: other.id, quantity: 1 + draw(other.count - 1) })
  }
  sequence.push({ kind: 'correction', rate: rate + (draw(2) ? 1 : -1) * (1 + draw(9)) })
  return sequence
}

// Independent oracle. Rank each remainder by counting better claims, without sorting or
// calling either allocator. Conversion chooses the closest endpoint, ties to even.
function referenceFreight(lines, charge, rate) {
  const product = BigInt(charge.amount) * BigInt(rate), scale = BigInt(charge.scale)
  const low = product / scale, down = product - low * scale, up = scale - down
  const total = down < up || (down === up && low % 2n === 0n) ? low : low + 1n
  const weights = lines.map(line => BigInt(line.count) *
    BigInt(charge.by === 'value' ? line.price : charge.by === 'weight' ? line.kg : 1))
  const denominator = weights.reduce((a, b) => a + b)
  const claims = lines.map(({ id }, i) => ({
    id, floor: total * weights[i] / denominator, rest: total * weights[i] % denominator,
  }))
  const spare = total - claims.reduce((sum, row) => sum + row.floor, 0n)
  return new Map(claims.map(row => {
    const rank = claims.filter(other => other.rest > row.rest ||
      (other.rest === row.rest && other.id < row.id)).length
    return [row.id, row.floor + (rank < spare ? 1n : 0n)]
  }))
}

// Rebuild the expected state from facts, independent of posting order and carried residuals.
// The supplier credits goods only. Freight on returned units goes to expense. A correction
// splits the change between stock still on hand and expense, leaving the returns as posted.
function reference([purchase, ...events]) {
  const freight = events.find(op => op.kind === 'freight')
  const fix = events.find(op => op.kind === 'correction')
  const original = freight && referenceFreight(purchase.lines, freight, freight.rate)
  const current = fix ? referenceFreight(purchase.lines, freight, fix.rate) : original
  const returns = new Map(events.filter(op => op.kind === 'return').map(op => [op.id, op]))
  return new Map(purchase.lines.map(({ id, count, price, stock }) => {
    const quantity = BigInt(count), goods = quantity * BigInt(price)
    const posted = goods + (original?.get(id) ?? 0n), freight = current?.get(id) ?? 0n
    let taken = 0n
    for (const op of returns.values()) if (op.lineId === id) taken += BigInt(op.quantity)
    const part = total => (2n * total * taken + quantity) / (2n * quantity)
    const returned = part(posted), gone = part(goods + freight), units = quantity - taken
    const value = goods + freight - gone
    return [id, { stock, count: quantity, units, posted, freight, returned, value,
      suppliers: -units * BigInt(price) - freight, expense: gone - taken * BigInt(price) }]
  }))
}

const day = '2026-05-01'
function allocate(book, op) {
  const { purchase, fx } = book
  const correcting = op.kind === 'correction'
  if (!correcting) book.charge = op
  const { by, foreign, amount, scale } = book.charge
  const pair = foreign + '/' + purchase.currency
  fx.append({ pair, effectiveDate: day, source: 'synthetic', rateScaled: BigInt(op.rate), scale: BigInt(scale),
    recordedAt: correcting ? '2026-05-03T12:00:00Z' : '2026-05-01T12:00:00Z' },
  correcting ? { supersedes: fx.entries.at(-1), reason: 'corrected freight quote' } : undefined)
  const rate = fx.lookup({ lineId: 'freight', pair, asOf: day })
  const cents = convertMinorUnits(BigInt(amount), rate.rateScaled, rate.scale)
  const buy = { ...purchase, tops: [{ id: 'freight', by, cents: Number(cents) }], extra: Number(cents) }
  const { tops, rest } = sharesOf(buy)
  const unitCosts = costs(buy)
  const landed = allocateLandedCost(buy.lines.map(line => ({
    lineId: line.id, valueMinor: BigInt(lineSum(line)), quantity: BigInt(line.count),
    weight: BigInt(line.kg * line.count),
  })), [{ kind: 'freight', amountMinor: cents, basis: by === 'count' ? 'quantity' : by }])
  const byId = new Map(landed.lines.map(line => [line.lineId, line.allocatedMinor]))
  buy.lines.forEach((line, i) => {
    const lot = book.lots.get(line.id)
    const freight = BigInt(tops[0].parts[i] + rest[i]), total = BigInt(lineSum(line)) + freight
    lot.landed = byId.get(line.id)
    lot.unitCost = unitCosts[i]
    const change = freight - lot.freight
    lot.freight = freight
    const gone = (total * (lot.count - lot.units) + lot.count / 2n) / lot.count
    const delta = total - gone - lot.value
    if (correcting) lot.adjustment = delta
    else lot.posted = total
    lot.value += delta
    book.journal.push({ kind: op.kind, lineId: line.id, value: delta, suppliers: -change,
      expense: change - delta, rate })
  })
}

// In-memory posting adapter. Carry the division remainder between returns so that even a
// series of one-piece returns exhausts the exact lot cost. Never multiply a rounded unit cost.
function apply(book, op) {
  if (op.kind === 'purchase') {
    book.purchase = op
    for (const line of op.lines) {
      const value = BigInt(lineSum(line)), count = BigInt(line.count)
      book.lots.set(line.id, { stock: line.stock, count, units: count, price: BigInt(line.price),
        posted: value, value, returned: 0n, carry: count / 2n, adjustment: 0n, freight: 0n })
      book.journal.push({ kind: op.kind, lineId: line.id, value, suppliers: -value, expense: 0n })
    }
  } else if (op.kind === 'return') {
    if (book.seen.has(op.id)) return
    book.seen.add(op.id)
    const lot = book.lots.get(op.lineId), quantity = BigInt(op.quantity)
    const numerator = lot.posted * quantity + lot.carry
    const cost = numerator / lot.count, credit = lot.price * quantity
    lot.carry = numerator % lot.count
    lot.units -= quantity
    lot.value -= cost
    lot.returned += cost
    book.journal.push({ kind: op.kind, lineId: op.lineId, id: op.id,
      value: -cost, suppliers: credit, expense: cost - credit })
  } else {
    allocate(book, op)
  }
}

const opening = { kind: 'opening', lineId: 'control', reserve: 41n, clearing: -41n }
const json = value => JSON.stringify(value, (_, n) => typeof n === 'bigint' ? Number(n) : n)
const diff = (lineId, expected, actual) => ({ lineId, expected, actual: actual ?? null })

function check(book, before, op, previous, expected) {
  const { journal, lots } = book
  const fail = (code, field, ...diffs) => ({ code, operation: op.kind, field, diff: diffs })
  for (const [i, old] of before.entries()) {
    const now = journal[i]
    if (!isDeepStrictEqual(old, now)) {
      const field = Object.keys({ ...old, ...now }).find(key => !isDeepStrictEqual(old[key], now?.[key]))
      return fail('HISTORY_MUTATED', field, diff(old.lineId, old[field], now?.[field]))
    }
  }
  const added = journal.slice(before.length)
  for (const field of ['reserve', 'clearing']) {
    const balance = journal.reduce((sum, row) => sum + (row[field] ?? 0n), 0n)
    if (balance !== opening[field]) {
      return fail('UNRELATED_BALANCE', field, diff(added.find(row => row[field])?.lineId, opening[field], balance))
    }
  }
  const retry = op.kind === 'return' && before.some(row => row.id === op.id)
  if (retry && added.length) return fail('DUPLICATE_RETURN', op.id, diff(op.lineId, 0, added.length))
  for (const row of added) {
    const net = row.value + row.suppliers + row.expense
    if (net !== 0n) return fail('LEDGER_IMBALANCE', 'net', diff(row.lineId, 0n, net))
  }
  if (op.kind === 'freight' || op.kind === 'correction') {
    for (const field of ['freight', 'landed']) {
      const differences = []
      for (const [id, want] of expected) {
        const got = lots.get(id)?.[field]
        if (got !== want.freight) differences.push(diff(id, want.freight, got))
      }
      if (differences.length) return fail('LINE_ALLOCATION', field, ...differences)
    }
    for (const row of added) {
      if (row.rate?.rateScaled !== BigInt(op.rate)) {
        return fail('FX_RATE', 'rate', diff(row.lineId, op.rate, row.rate?.rateScaled))
      }
    }
  }
  const ids = op.kind === 'return' ? (retry ? [] : [op.lineId]) : [...expected.keys()]
  if (added.length !== ids.length || lots.size !== expected.size) {
    return fail('LINE_COUNT', 'lines', diff(op.lineId ?? ids[0], [ids.length, expected.size], [added.length, lots.size]))
  }
  for (const id of ids) {
    const row = added.find(entry => entry.lineId === id)
    if (!row || row.kind !== op.kind || row.id !== op.id) {
      return fail('POSTING_ID', 'id', diff(id, op.id ?? op.kind, row?.id ?? row?.kind))
    }
    for (const field of ['value', 'suppliers', 'expense']) {
      const delta = expected.get(id)[field] - (previous.get(id)?.[field] ?? 0n)
      if (delta !== row[field]) return fail('POSTING_AMOUNT', field, diff(id, delta, row[field]))
    }
  }
  for (const [id, want] of expected) {
    const lot = lots.get(id)
    for (const field of ['stock', 'count', 'units', 'value']) {
      if (lot?.[field] !== want[field]) return fail('INVENTORY', field, diff(id, want[field], lot?.[field]))
    }
    const restored = lot.returned + lot.value - lot.adjustment
    if (restored !== want.posted) return fail('RESIDUAL_DRIFT', 'total', diff(id, want.posted, restored))
    if (lot.posted !== want.posted) return fail('RESIDUAL_DRIFT', 'posted', diff(id, want.posted, lot.posted))
    if (lot.returned !== want.returned) return fail('RESIDUAL_DRIFT', 'returned', diff(id, want.returned, lot.returned))
    const count = want.count
    const residual = want.posted * (count - want.units) - want.returned * count
    if (lot.carry - count / 2n !== residual) return fail('RESIDUAL_DRIFT', 'carry', diff(id, residual, lot.carry - count / 2n))
    if (book.charge) {
      const unit = Number((lot.price * count + want.freight + count / 2n) / count)
      if (lot.unitCost !== unit) return fail('UNIT_COST', 'unitCost', diff(id, unit, lot.unitCost))
    }
  }
}

// A deletion must still describe a legal transaction. Retrying a return is legal only with
// the identical payload. A purchase may have no freight, or a correction before any return.
function valid([purchase, ...events]) {
  if (purchase?.kind !== 'purchase' || !purchase.lines.length) return false
  const left = new Map(purchase.lines.map(line => [line.id, line.count]))
  const seen = new Map()
  let freight
  for (const op of events) {
    if (op.kind === 'return') {
      if (seen.has(op.id)) {
        if (!isDeepStrictEqual(seen.get(op.id), op)) return false
        continue
      }
      const line = purchase.lines.find(line => line.id === op.lineId)
      if (!line || op.quantity >= line.count || op.quantity > left.get(line.id)) return false
      seen.set(op.id, op)
      left.set(line.id, left.get(line.id) - op.quantity)
    } else if (op.kind === 'freight') {
      freight = op
    } else if (op.kind !== 'correction' || !freight || op.rate === freight.rate) return false
    if (op.kind !== 'return' && 2 * freight.amount * op.rate <= freight.scale) return false
  }
  return true
}

// The optional fault injector sees only the adapter, never the oracle or the replay input.
export function replay(sequence, inject) {
  if (!valid(sequence)) throw new RangeError('Invalid transaction sequence')
  const book = { journal: [{ ...opening }], lots: new Map(), seen: new Set(), fx: new FxLedger() }
  let previous = new Map()
  for (const [i, op] of sequence.entries()) {
    const before = structuredClone(book.journal)
    const expected = reference(sequence.slice(0, i + 1))
    const input = structuredClone(op)
    apply(book, input)
    inject?.(book, input)
    const failure = check(book, before, op, previous, expected)
    if (failure) return { operations_checked: i + 1, failure: JSON.parse(json(failure)) }
    previous = expected
  }
  return { operations_checked: sequence.length, failure: null }
}

// Bounded traces have at most six events after purchase and five lines. Try shorter
// subsequences first, including non-adjacent deletions that remove a dependent pair.
function* subsets(items, size, start = 0) {
  if (!size) { yield []; return }
  for (let i = start; i <= items.length - size; i++) {
    for (const rest of subsets(items, size - 1, i + 1)) yield [items[i], ...rest]
  }
}

function* reductions([purchase, ...events]) {
  for (let n = 0; n < events.length; n++) {
    for (const subset of subsets(events, n)) yield [purchase, ...subset]
  }
  const { lines } = purchase
  for (let n = 1; n < lines.length; n++) {
    for (const subset of subsets(lines, n)) yield [{ ...purchase, lines: subset }, ...events]
  }
  // Shrink all deliveries of one return together. Try every smaller bounded integer:
  // rounding, unlike a threshold predicate, need not fail monotonically.
  for (const op of events) {
    for (const field of ['quantity', 'amount', 'rate']) {
      for (let n = 1; n < op[field]; n++) {
        yield [purchase, ...events.map(row => row === op || (op.id && row.id === op.id)
          ? { ...row, [field]: n } : row)]
      }
    }
  }
  for (const field of ['count', 'price', 'kg']) {
    // Equal claims may need to shrink in lockstep to preserve the original tie.
    if (lines.some(line => line[field] > 1)) {
      yield [{ ...purchase, lines: lines.map(line => ({ ...line, [field]: 1 })) }, ...events]
    }
    for (const line of lines) {
      for (let n = 1; n < line[field]; n++) {
        yield [{ ...purchase, lines: lines.map(row => row === line ? { ...row, [field]: n } : row) }, ...events]
      }
    }
  }
}

export function shrink(sequence, inject) {
  const { failure } = replay(sequence, inject)
  if (!failure) throw new Error('Cannot shrink a passing sequence')
  const preserves = candidate => {
    if (!valid(candidate)) return false
    const got = replay(candidate, inject).failure
    return got?.code === failure.code && got.operation === failure.operation &&
      got.field === failure.field && got.diff[0].lineId === failure.diff[0].lineId
  }
  // A fixed point is minimal under all of the reductions above, including after a
  // smaller quantity makes a previously necessary operation or line redundant.
  let minimal = sequence
  for (;;) {
    const smaller = reductions(minimal).find(preserves)
    if (!smaller) return minimal
    minimal = smaller
  }
}

export function runAudit({ seeds = 500, seed = 1, inject } = {}) {
  if (!Number.isSafeInteger(seeds) || seeds < 1 || !Number.isSafeInteger(seed) || seed < 0 ||
      seed + seeds > 2 ** 32) throw new RangeError('Expected a nonempty range of unsigned 32-bit seeds')
  const report = { schema: 'agency-os.transaction-invariants/1', sequences_run: 0,
    operations_checked: 0, passed: true, failures: [] }
  for (let i = seed; i < seed + seeds; i++) {
    const sequence = generateSequence(i)
    const result = replay(sequence, inject)
    report.sequences_run++
    report.operations_checked += result.operations_checked
    if (result.failure) {
      const minimal = shrink(sequence, inject)
      report.passed = false
      report.failures.push({ seed: i, original_length: sequence.length, minimal_sequence: minimal,
        ...replay(minimal, inject).failure })
      break
    }
  }
  return report
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({ options: {
    seeds: { type: 'string', default: '500' }, seed: { type: 'string', default: '1' }, json: { type: 'boolean' },
  } })
  const report = runAudit({ seeds: Number(values.seeds), seed: Number(values.seed) })
  console.log(JSON.stringify(report, null, values.json ? 0 : 2))
  if (!report.passed) process.exitCode = 1
}
