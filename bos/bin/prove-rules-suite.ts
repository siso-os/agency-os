// Core rule checks and Bedrock DST runs for Agency OS money, payments, refunds, rounding,
// stock counts/holds, month-closing, and send-once invariants.
// Imports real workspace modules via @workspace/* (resolved by prove-rules.mjs) and vendored
// Bedrock DST + Vaccines from ./verify/dst/ and ./verify/vaccines/.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { DatabaseSync } from 'node:sqlite'

import { VClock } from './verify/dst/clock.ts'
import { everyOrder } from './verify/dst/every-order.ts'
import { AnswerLost, everyStop, type Life, type Program } from './verify/dst/every-stop.ts'
import { forAll, gen } from './verify/dst/property.ts'
import { SeededRng, Xoshiro256 } from './verify/dst/rng.ts'
import { runChaosSweep, shrinkTrace, type ChaosWorld } from './verify/dst/runner.ts'
import { VNet } from './verify/dst/vnet.ts'
import { runVaccineSuite, type ScarVaccine } from './verify/vaccines/vaccine.ts'

import {
  addMinor,
  allocateMinor,
  convertCurrency,
  divHalfUp,
  mulRate,
  parseMajorToMinor,
  proportionalReversal,
  roundHalfUpDiv,
  splitChain,
  splitLargestRemainder,
  splitMinor,
  sumMinor,
  taxFromExclusive,
  taxFromInclusive,
  taxMinor,
} from '@siso-blocks/bos'

// Real Agency OS workspace modules (same code that runs in every client app)
import { billSum } from '@workspace/base/bill-sum.ts'
import { add, cutOf, half, rateOf, sumOf } from '@workspace/base/order-sum.ts'
import type { Batch, Bill, Change, Closing, House, Kind, Kinds, Order, OrderLine, Payment, Person, Row, Table, Trip } from '@workspace/base/model.ts'
import { share, sharesOf, sumOf as buySumOf } from '@workspace/buying/sums.ts'
import { missing, nextRuns, trialOf } from '@workspace/books/journal.ts'
import { balances, balance, bookOf, trial } from '@workspace/order-rules/book.ts'
import { mayReturn, returned, worthBack, worthOf } from '@workspace/order-rules/order.ts'
import { owedOf, standingIn, tillOf, wrongPay } from '@workspace/order-rules/pay.ts'
import { debtors, spread as spreadDebt } from '@workspace/debts/owed.ts'
import { closedUntil, lastClosed, openDay } from '@workspace/profit/closed.ts'
import { answerClose, askClose, markOf, nextToClose, printOf, reopen } from '@workspace/profit/closing.ts'
import { wrongBook } from '@workspace/profit/gate.ts'
import { piecesOf } from '@workspace/profit/statement.ts'
import { goBack, goOut, holds as stockHolds, keepFor, keptFor, release, takeIn } from '@workspace/stock/goods.ts'
import { freeIn, pick, round3, shelfOf } from '@workspace/stock/lots.ts'
import { levelOf, standOf } from '@workspace/stock/stock.ts'
import { roundTo } from '@workspace/till/cash.ts'
import { changeOf, inCash, inDrawer, leftToPay, paidBy, takeCash, takeOther, wayBack } from '@workspace/till/pay.ts'
import { partsOf as splitPartsOf, WAYS as SPLIT_WAYS, whole as wholeSplit, wrongSplit, type Split } from '@workspace/till/split.ts'
import { partsOf as planPartsOf, spreadOf, standOf as standOfParts } from '@workspace/trade/parts.ts'
import { bind, claim, confirmRefund, currentRefund, finish, reserveRefund, RefundConflict, type Intent } from '@workspace/server/effect.ts'
import { answered, keepAnswer } from '@workspace/server/once.ts'
import { openSend } from '@workspace/server/send.ts'
import { sqlKeep, TABLES, type Keep, type Run } from '@workspace/server/sql.ts'
import { raise } from '@workspace/server/steps.ts'

export interface CheckResult {
  id: string
  category: 'vaccine' | 'property' | 'dst'
  rule: string
  files: string[]
  cases: number
  ms: number
  ok: boolean
  seed: number
  detail?: string
}

export interface SuiteReport {
  ok: boolean
  seed: number
  long: boolean
  passed: number
  total: number
  totalCases: number
  totalMs: number
  results: CheckResult[]
}

/** Lightweight in-memory World + Box implementation backed by plain Maps (zero React dependency). */
class MemBox {
  private stores = new Map<string, Map<string, Record<string, unknown>>>()
  me: string
  constructor(initial: Partial<Record<Kind, Record<string, unknown>[]>> = {}, me = 'owner-1') {
    this.me = me
    for (const [kind, rows] of Object.entries(initial)) {
      const m = new Map<string, Record<string, unknown>>()
      for (const row of rows ?? []) m.set(String(row.id), structuredClone(row))
      this.stores.set(kind, m)
    }
  }
  one<K extends Kind>(kind: K, id: string | undefined): Kinds[K] | undefined {
    if (!id) return undefined
    return this.stores.get(kind)?.get(id) as Kinds[K] | undefined
  }
  all<K extends Kind>(kind: K): Kinds[K][] {
    return [...(this.stores.get(kind)?.values() ?? [])] as Kinds[K][]
  }
  put<K extends Kind>(kind: K, item: Kinds[K]): Kinds[K] {
    let m = this.stores.get(kind)
    if (!m) { m = new Map(); this.stores.set(kind, m) }
    const copy = structuredClone(item) as Record<string, unknown>
    m.set(String(copy.id), copy)
    return copy as Kinds[K]
  }
  patch<K extends Kind>(kind: K, id: string, part: Partial<Kinds[K]>): Kinds[K] {
    const existing = this.one(kind, id)
    if (!existing) throw new Error(`missing ${kind}/${id}`)
    const merged = { ...(existing as Record<string, unknown>), ...(part as Record<string, unknown>) }
    for (const [k, v] of Object.entries(part as Record<string, unknown>)) if (v === undefined) delete merged[k]
    return this.put(kind, merged as Kinds[K])
  }
  together<T>(fn: () => T): T { return fn() }
}

/** Opens a real in-memory SQLite Keep with full Agency OS schema + Bedrock foundation tables + migrations. */
function openMemSqlKeep(): { keep: Keep; db: DatabaseSync; run: Run } {
  const db = new DatabaseSync(':memory:')
  db.exec(TABLES)
  const run: Run = (sql, ...given) => {
    const stmt = db.prepare(sql)
    if (/^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
      return stmt.all(...(given as never[])) as Record<string, unknown>[]
    }
    stmt.run(...(given as never[]))
    return []
  }
  const whole = (fn: () => void) => {
    db.exec('BEGIN IMMEDIATE')
    try { fn(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
  }
  whole(() => { raise(run) })
  const keep = sqlKeep({ run, whole, close: () => db.close() })
  return { keep, db, run }
}

function makeHouse(currency = 'GBP', overrides: Partial<House> = {}): House {
  return { id: 'house', name: 'Meridian Studio', currency, lang: 'en', zone: 'UTC', me: 'owner-1', ...overrides } as House
}

function makeOwner(id = 'owner-1', access: Person['access'] = 'owner', extra: Partial<Person> = {}): Person {
  return { id, name: id, email: `${id}@example.test`, access, at: 1, by: id, ...extra } as Person
}

// ============================================================================
// PART 1: Self-testing Vaccines (Bedrock verify/vaccines/vaccine.ts)
// ============================================================================
function checkVaccines(seed: number): CheckResult {
  const t0 = performance.now()
  const vaccines: ScarVaccine<unknown>[] = [
    {
      id: 'order-conservation',
      scarOrigin: 'base/order-sum.ts',
      invariant: 'Order line totals always sum to net + tax = all in whole minor units',
      brokenFixture: { lines: [{ id: 'a', count: 1, price: 100 }], net: 100, tax: 20, all: 121 },
      fixedFixture: sumOf({ lines: [{ id: 'a', count: 1, price: 100, tax: '20' }] }),
      check(state) {
        const s = state as { net: number; tax: number; all: number }
        return s.net + s.tax === s.all && Number.isSafeInteger(s.all)
          ? { ok: true }
          : { ok: false, detail: `net(${s.net}) + tax(${s.tax}) !== all(${s.all})` }
      },
    },
    {
      id: 'split-no-negative',
      scarOrigin: 'till/split.ts',
      invariant: 'A split payment rejects negative or fractional legs that inflate another rail',
      brokenFixture: { acceptedNegative: true, acceptedFraction: false },
      fixedFixture: { acceptedNegative: false, acceptedFraction: false },
      check(state) {
        const s = state as { acceptedNegative: boolean; acceptedFraction: boolean }
        if (s.acceptedNegative || s.acceptedFraction) return { ok: false, detail: 'invalid split leg was accepted' }
        return { ok: true }
      },
    },
    {
      id: 'no-negative-batch-stock',
      scarOrigin: 'stock/lots.ts',
      invariant: 'Batch stock never goes negative and free stock never exceeds left minus held',
      brokenFixture: { level: -1, free: 2, kept: 3, left: 1 },
      fixedFixture: { level: 5, free: 2, kept: 3, left: 5 },
      check(state) {
        const s = state as { level: number; free: number; kept: number; left: number }
        return s.level >= 0 && s.left >= 0 && s.kept <= s.left && s.free <= s.left - s.kept
          ? { ok: true }
          : { ok: false, detail: `broken stock invariant: ${JSON.stringify(s)}` }
      },
    },
    {
      id: 'double-entry-zero-trial',
      scarOrigin: 'order-rules/book.ts',
      invariant: 'Cash book trial balance is always zero',
      brokenFixture: { trial: 1 },
      fixedFixture: { trial: 0 },
      check(state) {
        const s = state as { trial: number }
        return s.trial === 0 ? { ok: true } : { ok: false, detail: `trial=${s.trial}` }
      },
    },
  ]
  const healthyTarget = {
    net: 100, tax: 20, all: 120,
    acceptedNegative: wrongSplit(1000, { cash: -500, card: 1500, transfer: 0, debt: 0 }, { coins: 0 }) === undefined,
    acceptedFraction: wrongSplit(1000, { cash: 999.5, card: 0.5, transfer: 0, debt: 0 }, { coins: 1000 }) === undefined,
    level: 5, free: 2, kept: 3, left: 5,
    trial: 0,
  }
  const report = runVaccineSuite(vaccines, healthyTarget)
  const bad = report.rows.filter((r) => !r.ok)
  return {
    id: 'vaccines:self-test',
    category: 'vaccine',
    rule: 'Every core invariant vaccine fails on its broken fixture and passes on its healthy fixture.',
    files: ['bos/bin/verify/vaccines/vaccine.ts', 'bos/workspace/src/till/split.ts', 'bos/workspace/src/base/order-sum.ts'],
    cases: report.total * 3,
    ms: Math.round(performance.now() - t0),
    ok: report.ok,
    seed,
    ...(bad.length ? { detail: bad.map((r) => `${r.id}: ${r.detail}`).join('; ') } : {}),
  }
}

// ============================================================================
// PART 2: Property Rules (thousands of generated cases via Bedrock dst/property)
// ============================================================================

function checkRuleOwedAndOrders(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const runs = 2000 * mult
  const TAX_RATES = ['0', '5', '7.5', '8', '10', '12.5', '20']
  try {
    forAll(
      (rng) => {
        const lineCount = rng.int(1, 6)
        const taxIn = rng.chance(0.5)
        const lines: OrderLine[] = Array.from({ length: lineCount }, (_, i) => {
          const price = rng.int(0, 250_000)
          const fractional = rng.chance(0.25)
          const count = fractional ? rng.int(1, 5000) / 1000 : rng.int(1, 25)
          const offKind = rng.int(0, 2)
          const off = offKind === 0 ? undefined : offKind === 1 ? { percent: String(rng.int(0, 50)) } : { cents: rng.int(0, 10_000) }
          return {
            id: `l${i}`,
            words: `Item ${i}`,
            price,
            count,
            tax: rng.pick(TAX_RATES),
            ...(off ? { off } : {}),
          }
        })
        const orderOffKind = rng.int(0, 2)
        const off = orderOffKind === 0 ? undefined : orderOffKind === 1 ? { percent: String(rng.int(0, 40)) } : { cents: rng.int(0, 50_000) }
        return { lines, off, taxIn }
      },
      ({ lines, off, taxIn }) => {
        const s = sumOf({ lines, off, taxIn })
        // 1. Every amount is a non-negative safe integer
        for (const n of [s.full, s.off, s.net, s.tax, s.all]) {
          assert.ok(Number.isSafeInteger(n) && n >= 0, `non-integer or negative summary: ${n}`)
        }
        // 2. Conservation: net + tax === all
        assert.equal(s.net + s.tax, s.all, 'net + tax must equal all')
        // 3. Discount never exceeds full
        assert.ok(s.off <= s.full, `off ${s.off} > full ${s.full}`)
        // 4. Line totals add up to order totals
        assert.equal(add(s.lines.map((l) => l.all)), s.all, 'sum(line.all) !== all')
        assert.equal(add(s.lines.map((l) => l.net)), s.net, 'sum(line.net) !== net')
        assert.equal(add(s.lines.map((l) => l.tax)), s.tax, 'sum(line.tax) !== tax')
        assert.equal(add(s.lines.map((l) => l.full)), s.full, 'sum(line.full) !== full')
        assert.equal(add(s.lines.map((l) => l.cut + l.share)), s.off, 'sum(line.off) !== off')
        for (const l of s.lines) {
          assert.equal(l.net + l.tax, l.all, `line ${l.id}: net + tax !== all`)
          assert.ok(l.cut + l.share <= l.full, `line ${l.id}: discount > full`)
        }
        // 5. Tax breakdown by rate matches grand totals
        assert.equal(add(s.rates.map((r) => r.net)), s.net, 'sum(rates.net) !== net')
        assert.equal(add(s.rates.map((r) => r.tax)), s.tax, 'sum(rates.tax) !== tax')
        // 6. Tax-exclusive vs tax-inclusive relation
        if (taxIn) assert.equal(s.full - s.off, s.all, 'taxIn: full - off !== all')
        else assert.equal(s.full - s.off, s.net, 'taxEx: full - off !== net')
        // 7. billSum agrees with sumOf for single-rate integer-price bills
        const flatTax = lines[0]!.tax ?? '0'
        const bill = { lines: lines.map((l) => ({ ...l, tax: flatTax })), tax: flatTax, off, taxIn }
        const bs = billSum(bill)
        const os = sumOf({ lines: bill.lines, off, taxIn })
        assert.equal(bs.net, os.net, 'billSum.net !== sumOf.net')
        assert.equal(bs.tax, os.tax, 'billSum.tax !== sumOf.tax')
        assert.equal(bs.all, os.all, 'billSum.all !== sumOf.all')
      },
      { runs, seed },
    )
    return {
      id: 'rule:owed-order-bill',
      category: 'property',
      rule: 'Order and bill totals conserve whole minor units (net + tax = all, lines and tax buckets sum to total, billSum = sumOf).',
      files: ['bos/workspace/src/base/order-sum.ts', 'bos/workspace/src/base/bill-sum.ts'],
      cases: runs,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed,
    }
  } catch (e) {
    return {
      id: 'rule:owed-order-bill',
      category: 'property',
      rule: 'Order and bill totals conserve whole minor units.',
      files: ['bos/workspace/src/base/order-sum.ts', 'bos/workspace/src/base/bill-sum.ts'],
      cases: runs,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

async function checkRulePaymentOrderAndOwed(seed: number, mult: number): Promise<CheckResult> {
  const t0 = performance.now()
  const runs = 1500 * mult
  let cases = 0
  try {
    forAll(
      (rng) => {
        const worth = rng.int(100, 100_000)
        const payCount = rng.int(1, 5)
        const ways = ['cash', 'card', 'transfer'] as const
        const payments: Payment[] = []
        let paidSoFar = 0
        for (let i = 0; i < payCount; i += 1) {
          const isRefund = paidSoFar > 0 && rng.chance(0.25)
          if (isRefund) {
            const amount = rng.int(1, paidSoFar)
            paidSoFar -= amount
            payments.push({ id: `p${i}`, order: 'ord-1', dir: 'back', way: rng.pick(ways), amount, currency: 'GBP', at: 1000 + i * 10, by: 'owner-1' })
          } else {
            const maxPay = Math.max(1, worth - paidSoFar)
            const over = rng.chance(0.15)
            const amount = over ? maxPay + rng.int(1, 500) : rng.int(1, maxPay)
            paidSoFar += amount
            const way = rng.pick(ways)
            const round = way === 'cash' ? rng.int(-2, 2) : 0
            payments.push({
              id: `p${i}`,
              order: 'ord-1',
              dir: 'in',
              way,
              amount,
              ...(round ? { round } : {}),
              ...(over ? { over: true } : {}),
              currency: 'GBP',
              at: 1000 + i * 10,
              by: 'owner-1',
            })
          }
        }
        return { worth, payments }
      },
      ({ worth, payments }) => {
        cases += 1
        const order: Order = {
          id: 'ord-1',
          number: '1001',
          who: 'North Quay Co',
          lines: [{ id: 'l1', words: 'Service', count: 1, price: worth, tax: '0' }],
          currency: 'GBP',
          state: 'over',
          steps: [{ to: 'confirmed', at: 100, by: 'owner-1' }, { to: 'over', at: 200, by: 'owner-1' }],
          at: 100,
          by: 'owner-1',
        }
        const box = new MemBox({ house: [makeHouse('GBP')], order: [order], payment: payments })
        const pot = tillOf(box).order(order)
        assert.equal(trial(pot.book), 0, 'double-entry trial balance must be 0')
        assert.equal(pot.owes, Math.max(0, pot.worth - pot.paid), 'owes = max(0, worth - paid)')
        assert.equal(pot.spare, Math.max(0, pot.paid - pot.worth), 'spare = max(0, paid - worth)')
        assert.equal(pot.owes - pot.spare, pot.worth - pot.paid, 'balance equation broken')

        // Check owedOf conservation
        const summary = owedOf(box, 'GBP', '2026-12-27')
        assert.equal(summary.total, summary.late + summary.soon, 'owedOf: total !== late + soon')
        assert.equal(summary.total, summary.customers.reduce((n, c) => n + c.owes, 0), 'owedOf: total !== sum(customers)')
        assert.equal(summary.total, pot.owes, 'owedOf single-order total !== pot.owes')

        // Reversing payment order must produce identical balance & ledger
        const revBox = new MemBox({ house: [makeHouse('GBP')], order: [order], payment: [...payments].reverse() })
        const revPot = tillOf(revBox).order(order)
        assert.equal(revPot.paid, pot.paid, 'reordered payments changed paid')
        assert.equal(revPot.owes, pot.owes, 'reordered payments changed owes')
        assert.equal(revPot.spare, pot.spare, 'reordered payments changed spare')
        assert.equal(trial(revPot.book), 0)
        for (const acct of ['cash', 'card', 'transfer', 'customers', 'rounding'] as const) {
          assert.equal(balance(revPot.book, acct), balance(pot.book, acct), `account ${acct} changed under reordering`)
        }
      },
      { runs, seed: seed + 101 },
    )

    // Exhaustive permutation check on a 4-payment mixed cash/card/refund stream via Bedrock everyOrder
    const samplePays: Payment[] = [
      { id: 'e1', order: 'o1', dir: 'in', way: 'card', amount: 400, currency: 'GBP', at: 1, by: 'u' },
      { id: 'e2', order: 'o1', dir: 'in', way: 'cash', amount: 300, round: 2, currency: 'GBP', at: 2, by: 'u' },
      { id: 'e3', order: 'o1', dir: 'back', way: 'card', amount: 150, currency: 'GBP', at: 3, by: 'u' },
      { id: 'e4', order: 'o1', dir: 'in', way: 'transfer', amount: 250, currency: 'GBP', at: 4, by: 'u' },
    ]
    const baseBook = bookOf(samplePays, 'GBP')
    const permRes = await everyOrder((pickOne) => {
      cases += 1
      const pool = [...samplePays]
      const ordered: Payment[] = []
      while (pool.length) {
        const idx = pickOne(pool.length)
        ordered.push(pool.splice(idx, 1)[0]!)
      }
      const b = bookOf(ordered, 'GBP')
      assert.equal(trial(b), 0)
      for (const acct of ['cash', 'card', 'transfer', 'customers', 'rounding'] as const) {
        assert.equal(balance(b, acct), balance(baseBook, acct))
      }
    })
    assert.equal(permRes, 24)

    return {
      id: 'rule:payment-order-owed',
      category: 'property',
      rule: 'Same payments and refunds in any order produce identical pot balances, zero trial balance, and conserved owedOf.',
      files: ['bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/order-rules/book.ts', 'bos/workspace/src/debts/owed.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 101,
    }
  } catch (e) {
    return {
      id: 'rule:payment-order-owed',
      category: 'property',
      rule: 'Same payments and refunds in any order produce identical balances and zero trial balance.',
      files: ['bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/order-rules/book.ts', 'bos/workspace/src/debts/owed.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 101,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function checkRuleSplitsAndPartPayments(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const runs = 2000 * mult
  let cases = 0
  try {
    // 2a. Split tender conservation & negative/non-integer rejection
    forAll(
      (rng) => {
        const due = rng.int(1, 500_000)
        const step = rng.pick([1, 5, 10, 50, 100, 500, 1000])
        const attack = rng.int(0, 5)
        let split: Split
        if (attack === 0) {
          // Valid non-negative split summing to due
          const a = rng.int(0, due)
          const b = rng.int(0, due - a)
          const c = rng.int(0, due - a - b)
          const d = due - a - b - c
          split = { cash: a, card: b, transfer: c, debt: d }
        } else if (attack === 1) {
          // Adversarial negative leg balanced by inflated card leg!
          const neg = -rng.int(1, 10_000)
          split = { cash: neg, card: due - neg, transfer: 0, debt: 0 }
        } else if (attack === 2) {
          // Adversarial negative debt leg balanced by inflated transfer leg!
          const neg = -rng.int(1, 5_000)
          split = { cash: 0, card: 0, transfer: due - neg, debt: neg }
        } else if (attack === 3) {
          // Fractional cent split
          split = { cash: due - 0.5, card: 0.5, transfer: 0, debt: 0 }
        } else if (attack === 4) {
          // Underpay
          split = { cash: Math.max(0, due - rng.int(1, due)), card: 0, transfer: 0, debt: 0 }
        } else {
          // Overpay
          split = { cash: due, card: rng.int(1, 500), transfer: 0, debt: 0 }
        }
        const who = rng.chance(0.7) ? 'Customer A' : ''
        const coins = inCash(Math.max(0, split.cash), step).cash
        const given = split.cash > 0 ? (rng.chance(0.8) ? coins + rng.int(0, 5000) : Math.max(1, coins - 1)) : 0
        return { due, step, split, who, coins, given }
      },
      ({ due, step, split, who, coins, given }) => {
        cases += 1
        const err = wrongSplit(due, split, { who, given, coins })
        const hasNegOrBad = SPLIT_WAYS.some((w) => !Number.isSafeInteger(split[w]) || split[w] < 0)
        if (hasNegOrBad) {
          assert.ok(err !== undefined, `wrongSplit accepted negative or non-integer leg: due=${due} split=${JSON.stringify(split)}`)
          return
        }
        const sum = SPLIT_WAYS.reduce((n, w) => n + split[w], 0)
        if (sum < due) { assert.equal(err, 'rest'); return }
        if (sum > due) { assert.equal(err, 'over'); return }
        if (split.debt > 0 && !who.trim()) { assert.equal(err, 'who'); return }
        if (given > 0 && split.cash > 0 && given < (split.debt ? split.cash : coins)) { assert.equal(err, 'given'); return }
        assert.equal(err, undefined, `valid split rejected: ${err}`)

        const parts = splitPartsOf(split, given, step)
        assert.equal(paidBy(parts) + split.debt, due, 'paidBy(parts) + debt !== due')
        assert.equal(leftToPay(due, parts), split.debt, 'leftToPay !== debt')
        for (const p of parts) {
          assert.ok(Number.isSafeInteger(p.amount) && p.amount > 0, `bad part amount ${p.amount}`)
          if (p.way === 'cash') {
            const round = p.round ?? 0
            assert.ok(Math.abs(round) * 2 <= step, `cash rounding ${round} exceeds half step ${step}`)
            if (p.given !== undefined) {
              assert.equal(changeOf(p), Math.max(0, p.given - p.amount - round))
            }
            assert.equal(inDrawer({ way: 'cash', dir: 'in', amount: p.amount, round }), p.amount + round)
          }
        }
      },
      { runs, seed: seed + 201 },
    )

    // 2b. Installment schedules (trade/parts.ts) & proportional splits (exact.ts)
    forAll(
      (rng) => {
        const currency = rng.pick(['GBP', 'USD', 'VND', 'KWD'])
        const total = currency === 'VND' ? rng.int(100_000, 50_000_000) : rng.int(500, 1_000_000)
        const months = rng.int(1, 18)
        const first = String(rng.int(0, 40))
        const fee = String(rng.int(0, 20))
        const weights = Array.from({ length: rng.int(1, 8) }, () => rng.int(0, 1000))
        if (weights.every((w) => w === 0)) weights[0] = 1
        return { currency, total, months, first, fee, weights }
      },
      ({ currency, total, months, first, fee, weights }) => {
        cases += 1
        const plan = { id: 'p1', name: 'Plan', first, months, fee }
        const sp = spreadOf(total, plan, currency)
        if (sp) {
          assert.equal(sp.first + sp.each * (months - 1) + sp.last, sp.all, 'spreadOf sum !== all')
          assert.equal(sp.all, total + sp.fee, 'spreadOf all !== total + fee')
          assert.ok(sp.last > 0 && sp.each > 0, 'installments must be positive')
          const parts = planPartsOf(sp.all, plan, currency, '2026-01-31', sp.fee)
          assert.ok(parts, 'partsOf returned undefined for valid spreadOf')
          assert.equal(parts.reduce((n, p) => n + p.cents, 0), sp.all, 'partsOf sum !== all')
          const owes = Math.floor(sp.all / 2)
          const st = standOfParts(parts, owes)
          assert.equal(st.reduce((n, s) => n + s.left, 0), owes, 'standOf left sum !== owes')
        }
        // exact.ts splitMinor / allocateMinor / splitLargestRemainder conservation
        const equalShares = splitMinor(total, months)
        assert.equal(sumMinor(equalShares), total, 'splitMinor sum !== total')
        const alloc = allocateMinor(total, weights)
        assert.equal(sumMinor(alloc), total, 'allocateMinor sum !== total')
        const lr = splitLargestRemainder(total, weights)
        assert.equal(sumMinor(lr), total, 'splitLargestRemainder sum !== total')
        assert.deepEqual(alloc, lr, 'allocateMinor !== splitLargestRemainder')
      },
      { runs: Math.floor(runs / 2), seed: seed + 202 },
    )

    return {
      id: 'rule:splits-part-payments',
      category: 'property',
      rule: 'Split tenders, installment plans, and proportional splits conserve exact whole units and reject negative/bad legs.',
      files: ['bos/workspace/src/till/split.ts', 'bos/workspace/src/till/pay.ts', 'bos/workspace/src/trade/parts.ts', 'bos/src/money/exact.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 201,
    }
  } catch (e) {
    return {
      id: 'rule:splits-part-payments',
      category: 'property',
      rule: 'Split tenders, installment plans, and proportional splits conserve exact whole units and reject negative/bad legs.',
      files: ['bos/workspace/src/till/split.ts', 'bos/workspace/src/till/pay.ts', 'bos/workspace/src/trade/parts.ts', 'bos/src/money/exact.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 201,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function checkRuleRefunds(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const runs = 2000 * mult
  let cases = 0
  try {
    forAll(
      (rng) => {
        const lineCount = rng.int(1, 5)
        const taxIn = rng.chance(0.5)
        const lines: OrderLine[] = Array.from({ length: lineCount }, (_, i) => ({
          id: `r${i}`,
          words: `Good ${i}`,
          count: rng.int(1, 12),
          price: rng.int(10, 50_000),
          tax: rng.pick(['0', '5', '8', '10', '20']),
          ...(rng.chance(0.3) ? { off: { percent: String(rng.int(1, 30)) } } : {}),
        }))
        const off = rng.chance(0.4) ? { cents: rng.int(1, 2000) } : undefined
        const cardPaid = rng.int(0, 50_000)
        const transferPaid = rng.int(0, 50_000)
        const cashPaid = rng.int(0, 50_000)
        const step = rng.pick([1, 5, 10, 100])
        return { lines, off, taxIn, cardPaid, transferPaid, cashPaid, step }
      },
      ({ lines, off, taxIn, cardPaid, transferPaid, cashPaid, step }) => {
        cases += 1
        // 3a. Incremental partial returns of every unit sum strictly to full order worth (zero cent drift)
        let order: Order = {
          id: 'ord-r',
          number: '1002',
          who: 'Harbour Goods',
          lines,
          ...(off ? { off } : {}),
          taxIn,
          currency: 'GBP',
          state: 'over',
          steps: [{ to: 'confirmed', at: 1, by: 'u' }, { to: 'over', at: 2, by: 'u' }],
          back: [],
          at: 1,
          by: 'u',
        }
        const full = sumOf(order).all
        let refundedTotal = 0
        for (const line of lines) {
          let remaining = line.count
          while (remaining > 0) {
            const chunk = remaining > 2 ? Math.ceil(remaining / 2) : 1
            assert.equal(mayReturn(order, [{ line: line.id, count: chunk }]), undefined)
            const delta = worthBack(order, [{ line: line.id, count: chunk }])
            assert.ok(Number.isSafeInteger(delta) && delta >= 0)
            refundedTotal += delta
            order = { ...order, back: [...(order.back ?? []), { id: `b-${order.back!.length}`, at: 10, by: 'u', lines: [{ line: line.id, count: chunk }] }] }
            remaining -= chunk
          }
          // Returning one more after exhaustion MUST be refused
          assert.equal(mayReturn(order, [{ line: line.id, count: 1 }]), 'count')
        }
        assert.equal(refundedTotal, full, `partial returns summed to ${refundedTotal} !== full ${full}`)
        assert.equal(worthOf(order), 0, 'fully returned order worthOf !== 0')

        // 3b. proportionalReversal sums strictly to original net/discount/tax/commission
        const qty = lines[0]!.count
        const s0 = sumOf({ lines: [lines[0]!], taxIn })
        const orig = { id: 'l0', qty, net: s0.net, discount: s0.off, tax: s0.tax, commission: Math.floor(s0.net / 10) }
        let prior = { qty: 0, net: 0, discount: 0, tax: 0, commission: 0 }
        for (let q = 0; q < qty; q += 1) {
          const rev = proportionalReversal(orig, prior, 1)
          prior = { qty: prior.qty + rev.qty, net: prior.net + rev.net, discount: prior.discount + rev.discount, tax: prior.tax + rev.tax, commission: prior.commission + rev.commission }
        }
        assert.deepEqual(prior, { qty, net: orig.net, discount: orig.discount, tax: orig.tax, commission: orig.commission })

        // 3c. wayBack returns card/transfer before cash and sums to exact refund sum
        const totalPaid = cardPaid + transferPaid + cashPaid
        if (totalPaid > 0) {
          const entries: Pick<Payment, 'way' | 'dir' | 'amount'>[] = [
            ...(cardPaid > 0 ? [{ way: 'card' as const, dir: 'in' as const, amount: cardPaid }] : []),
            ...(transferPaid > 0 ? [{ way: 'transfer' as const, dir: 'in' as const, amount: transferPaid }] : []),
            ...(cashPaid > 0 ? [{ way: 'cash' as const, dir: 'in' as const, amount: cashPaid }] : []),
          ]
          const refundSum = Math.max(1, Math.floor(totalPaid * 0.7))
          const backParts = wayBack(entries, refundSum, step)
          assert.equal(paidBy(backParts), refundSum, 'wayBack sum !== refundSum')
          const cardBack = backParts.find((p) => p.way === 'card')?.amount ?? 0
          const transferBack = backParts.find((p) => p.way === 'transfer')?.amount ?? 0
          assert.ok(cardBack <= cardPaid, 'wayBack refunded more to card than paid')
          assert.ok(transferBack <= transferPaid, 'wayBack refunded more to transfer than paid')
        }

        // 3d. wrongPay refuses refund > paid and double reversal; valid reversal cancels book to 0
        if (full > 0) {
          const p1: Payment = { id: 'pay-1', order: 'ord-w', dir: 'in', way: 'card', amount: full, currency: 'GBP', at: 50, by: 'u' }
          const freshOrder: Order = { ...order, id: 'ord-w', back: [] }
          const box = new MemBox({ house: [makeHouse('GBP')], order: [freshOrder], payment: [p1] })
          const overRefund: Payment = { id: 'ref-over', order: 'ord-w', dir: 'back', way: 'card', amount: full + 1, currency: 'GBP', at: 60, by: 'u' }
          assert.equal(wrongPay(box, overRefund), 'more', 'wrongPay allowed refund exceeding paid')
          const exactRev: Payment = { id: 'rev-1', order: 'ord-w', dir: 'back', way: 'card', amount: full, currency: 'GBP', turns: 'pay-1', why: 'mistake', at: 70, by: 'u' }
          assert.equal(wrongPay(box, exactRev), undefined, 'valid reversal refused')
          assert.equal(balances(exactRev, (id) => (id === 'pay-1' ? p1 : undefined)), true)
          box.put('payment', exactRev)
          const dupRev: Payment = { ...exactRev, id: 'rev-2', at: 80 }
          assert.equal(wrongPay(box, dupRev), 'turned', 'double reversal allowed')
        }
      },
      { runs, seed: seed + 301 },
    )
    return {
      id: 'rule:refunds',
      category: 'property',
      rule: 'Partial returns sum to exact order total, wayBack respects paid rails, over-refunds and double reversals are refused.',
      files: ['bos/workspace/src/order-rules/order.ts', 'bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/till/pay.ts', 'bos/src/docs/money-math.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 301,
    }
  } catch (e) {
    return {
      id: 'rule:refunds',
      category: 'property',
      rule: 'Partial returns sum to exact order total, wayBack respects paid rails, over-refunds and double reversals are refused.',
      files: ['bos/workspace/src/order-rules/order.ts', 'bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/till/pay.ts', 'bos/src/docs/money-math.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 301,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function checkRuleRounding(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const runs = 2000 * mult
  let cases = 0
  try {
    forAll(
      (rng) => {
        const num = rng.int(-500_000, 500_000)
        const den = rng.int(1, 10_000)
        const amount = rng.int(0, 1_000_000)
        const step = rng.pick([1, 2, 5, 10, 25, 50, 100, 500, 1000])
        const rateStr = `${rng.int(0, 30)}.${rng.int(0, 999)}`
        const buyLines = Array.from({ length: rng.int(2, 5) }, (_, i) => ({
          id: `L${i}`,
          stock: `s${i}`,
          count: rng.int(1, 20),
          price: rng.int(1, 50_000),
          kg: rng.int(1, 50),
        }))
        const freightCents = rng.int(0, 20_000)
        const freightBy = rng.pick(['count', 'weight', 'value'] as const)
        return { num, den, amount, step, rateStr, buyLines, freightCents, freightBy }
      },
      ({ num, den, amount, step, rateStr, buyLines, freightCents, freightBy }) => {
        cases += 1
        // 4a. roundHalfUpDiv exact midpoint & odd symmetry
        const q = roundHalfUpDiv(BigInt(num), BigInt(den))
        const qNeg = roundHalfUpDiv(BigInt(-num), BigInt(den))
        assert.equal(qNeg, -q, `roundHalfUpDiv not odd-symmetric for ${num}/${den}`)
        if (num >= 0) {
          assert.equal(q, divHalfUp(BigInt(num), BigInt(den)))
          // Exact midpoint check: 2 * |q*den - num| <= den
          const err = q * BigInt(den) - BigInt(num)
          const absErr = err < 0n ? -err : err
          assert.ok(absErr * 2n <= BigInt(den), `rounding error > 0.5 ULP for ${num}/${den}`)
        }
        // Exact half boundary rounds away from zero
        const halfNum = BigInt(amount) * BigInt(2 * den) + BigInt(den)
        assert.equal(roundHalfUpDiv(halfNum, BigInt(2 * den)), BigInt(amount) + 1n)

        // 4b. Tax exclusive & inclusive conservation
        const rateNum = Number(rateStr) / 100
        const ex = taxFromExclusive(amount, rateNum)
        assert.equal(ex.net + ex.tax, ex.total)
        const inc = taxFromInclusive(amount, rateNum)
        assert.equal(inc.net + inc.tax, inc.total)
        assert.equal(inc.total, amount)

        // 4c. Cash coin rounding (roundTo)
        const r = roundTo(amount, step)
        assert.ok(Number.isSafeInteger(r))
        assert.equal(r % step, 0, `roundTo(${amount}, ${step}) = ${r} not multiple of ${step}`)
        assert.ok(Math.abs(r - amount) * 2 <= step, `roundTo error > step/2`)
        // Monotonicity
        assert.ok(roundTo(amount + 1, step) >= r, 'roundTo not monotonic')
        // Large safe integer near 2^52 must not overflow 2 * amount in float! (Regression for roundTo(4503599627370497, 5))
        for (const [big, bigStep] of [[4_503_599_627_370_497, 5], [5_000_000_000_000_005, 10]] as const) {
          const rBig = roundTo(big, bigStep)
          assert.ok(Number.isSafeInteger(rBig) && rBig % bigStep === 0 && Math.abs(rBig - big) * 2 <= bigStep, `roundTo overflowed on large safe int ${big} step ${bigStep}: got ${rBig}`)
        }

        // 4d. Currency conversion identity & exact integer output
        assert.equal(convertCurrency(amount, 'GBP', 'GBP', '1.25'), amount)
        const conv = convertCurrency(amount, 'USD', 'VND', '25450.5')
        assert.ok(Number.isSafeInteger(conv) && conv >= 0)

        // 4e. Buying freight share conservation & permutation invariance under freightRuleVersion: 2
        const sh = share(freightCents, buyLines.map((l) => l.count))
        assert.ok(sh)
        assert.equal(sh.reduce((a, b) => a + b, 0), freightCents, 'buying share sum !== freightCents')
        const buy1 = { lines: buyLines, tops: [{ id: 'f1', by: freightBy, cents: freightCents }], extra: freightCents, freightRuleVersion: 2 as const }
        const buy2 = { ...buy1, lines: [...buyLines].reverse() }
        const s1 = sharesOf(buy1)
        const s2 = sharesOf(buy2)
        assert.ok(s1 && s2)
        const map1 = new Map(buy1.lines.map((l, i) => [l.id, s1.tops[0]!.parts[i]!]))
        const map2 = new Map(buy2.lines.map((l, i) => [l.id, s2.tops[0]!.parts[i]!]))
        assert.deepEqual(map1, map2, 'freightRuleVersion: 2 not permutation-invariant')
      },
      { runs, seed: seed + 401 },
    )
    return {
      id: 'rule:rounding',
      category: 'property',
      rule: 'Exact integer half-up division, tax, cash coin rounding (including large safe ints), FX, and freight shares have zero drift.',
      files: ['bos/src/money/exact.ts', 'bos/src/docs/money-math.ts', 'bos/workspace/src/till/cash.ts', 'bos/workspace/src/buying/sums.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 401,
    }
  } catch (e) {
    return {
      id: 'rule:rounding',
      category: 'property',
      rule: 'Exact integer half-up division, tax, cash coin rounding, FX, and freight shares have zero drift.',
      files: ['bos/src/money/exact.ts', 'bos/src/docs/money-math.ts', 'bos/workspace/src/till/cash.ts', 'bos/workspace/src/buying/sums.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 401,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function checkRuleStockCountsAndHolds(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const runs = 1500 * mult
  let cases = 0
  try {
    forAll(
      (rng) => {
        const batchCount = rng.int(1, 3)
        const batches: Batch[] = Array.from({ length: batchCount }, (_, i) => ({
          id: `b${i}`,
          row: 'sku-1',
          code: `LOT-${i}`,
          came: `2026-0${i + 1}-01`,
          ...(rng.chance(0.4) ? { until: rng.pick(['2026-06-01', '2026-12-31', '2027-06-01']) } : {}),
          cents: rng.int(100, 20_000),
          by: 'owner-1',
          at: 100 + i,
        }))
        const opCount = rng.int(4, 14)
        const ops = Array.from({ length: opCount }, () => ({
          kind: rng.pick(['in', 'keep', 'free', 'out', 'stop', 'go', 'count'] as const),
          batchIdx: rng.int(0, batchCount - 1),
          order: rng.pick(['ord-a', 'ord-b', 'ord-c']),
          n: rng.int(1, 15),
        }))
        return { batches, ops, rule: rng.pick(['first', 'soon'] as const) }
      },
      ({ batches, ops, rule }) => {
        cases += 1
        const trips: Trip[] = []
        let seq = 1
        // Initial receipt into every batch
        for (const b of batches) {
          trips.push({ id: `t${seq++}`, row: 'sku-1', batch: b.id, do: 'in', n: 10, on: b.came, at: 200 + seq, by: 'owner-1' })
        }
        const today = '2026-10-01'
        for (const op of ops) {
          const shelf = shelfOf({ rule, batches, trips, today })
          // Invariants hold after EVERY step
          for (const lot of shelf.lots) {
            assert.ok(lot.left >= 0, `lot ${lot.batch.id} left < 0: ${lot.left}`)
            assert.ok(lot.kept >= 0 && lot.kept <= lot.left, `lot ${lot.batch.id} kept=${lot.kept} > left=${lot.left}`)
            assert.ok(lot.free >= 0 && lot.free <= round3(lot.left - lot.kept), `lot free out of bounds`)
            if (lot.stopped || lot.past) assert.equal(lot.free, 0, 'stopped or expired lot must have free === 0')
          }
          assert.equal(shelf.level, round3(shelf.lots.reduce((n, l) => n + l.left, 0) - shelf.short))

          const b = batches[op.batchIdx]!
          if (op.kind === 'in') {
            trips.push({ id: `t${seq++}`, row: 'sku-1', batch: b.id, do: 'in', n: op.n, on: today, at: 300 + seq, by: 'owner-1' })
          } else if (op.kind === 'keep') {
            const parts = pick(shelf, rule, { n: op.n })
            if (parts) {
              assert.equal(round3(parts.reduce((s, p) => s + p.n, 0)), op.n)
              for (const p of parts) {
                const lot = shelf.lots.find((l) => l.batch.id === p.batch.id)!
                assert.ok(!lot.stopped && !lot.past, 'pick selected stopped/past batch without any')
                trips.push({ id: `t${seq++}`, row: 'sku-1', batch: p.batch.id, place: p.place, do: 'keep', n: p.n, order: op.order, on: today, at: 300 + seq, by: 'owner-1' })
              }
            }
          } else if (op.kind === 'free') {
            trips.push({ id: `t${seq++}`, row: 'sku-1', batch: b.id, do: 'free', n: op.n, order: op.order, on: today, at: 300 + seq, by: 'owner-1' })
          } else if (op.kind === 'out') {
            const parts = pick(shelf, rule, { n: op.n, order: op.order })
            if (parts) {
              assert.equal(round3(parts.reduce((s, p) => s + p.n, 0)), op.n)
              for (const p of parts) {
                trips.push({ id: `t${seq++}`, row: 'sku-1', batch: p.batch.id, place: p.place, do: 'out', n: p.n, order: op.order, on: today, at: 300 + seq, by: 'owner-1' })
              }
            }
          } else if (op.kind === 'stop') {
            trips.push({ id: `t${seq++}`, row: 'sku-1', batch: b.id, do: 'stop', n: 0, why: 'qc', on: today, at: 300 + seq, by: 'owner-1' })
          } else if (op.kind === 'go') {
            trips.push({ id: `t${seq++}`, row: 'sku-1', batch: b.id, do: 'go', n: 0, on: today, at: 300 + seq, by: 'owner-1' })
          } else if (op.kind === 'count') {
            trips.push({ id: `t${seq++}`, row: 'sku-1', batch: b.id, do: 'count', n: op.n, on: today, at: 300 + seq, by: 'owner-1' })
          }
        }
        // Final conservation: zero short when every out was picked via pick()
        const finalShelf = shelfOf({ rule, batches, trips, today })
        assert.equal(finalShelf.short, 0, 'guarded batch dispatches produced short stock')

        // Full dispatch + full return on a prime-count total-cost batch must conserve exact cents
        const table: Table = { id: 'tbl-s', name: 'Goods', fields: [{ id: 'f-qty', name: 'Qty', type: 'number' }], stock: { field: 'f-qty' }, views: [], at: 1, by: 'owner-1' } as unknown as Table
        const row: Row = { id: 'sku-c', table: 'tbl-s', values: { 'f-qty': 0 }, lots: { by: 'first', at: 1, on: '2026-01-01' }, at: 1, made: 1, by: 'owner-1' } as unknown as Row
        const box = new MemBox({ house: [makeHouse('GBP')], table: [table], row: [row] })
        const initTotal = 1000
        const initQty = 3
        const tin = takeIn(box as never, 'sku-c', { n: initQty, code: 'P3', total: initTotal, came: '2026-01-02' })
        assert.equal(tin.ok, true)
        const out1 = goOut(box as never, 'sku-c', 1, { order: 'o-ret' })
        const out2 = goOut(box as never, 'sku-c', 2, { order: 'o-ret' })
        assert.equal(out1.ok && out2.ok, true)
        if (out1.ok && out2.ok) assert.equal((out1.cents ?? 0) + (out2.cents ?? 0), initTotal, 'prime-count dispatch lost cents')
        // Dispatching 1 more when empty MUST be refused
        const overOut = goOut(box as never, 'sku-c', 1, { order: 'o-over' })
        assert.equal(overOut.ok, false)
        // Non-finite quantities must be refused (regression for Infinity poisoning shelf)
        assert.equal(takeIn(box as never, 'sku-c', { n: Infinity, code: 'INF', cents: 100 }).ok, false)
        assert.equal(goOut(box as never, 'sku-c', Infinity, { order: 'o-inf' }).ok, false)
        const back = goBack(box as never, 'o-ret', { row: 'sku-c' })
        assert.equal(back.n, initQty)
        assert.equal(back.cents, initTotal, 'full return did not restore exact batch value')
        assert.equal(levelOf(box as never, table, box.one('row', 'sku-c')!), initQty)
      },
      { runs, seed: seed + 501 },
    )
    return {
      id: 'rule:stock-counts-holds',
      category: 'property',
      rule: 'Batch stock never goes below zero, holds never exceed stock, expired/stopped lots are never picked, and returns conserve value.',
      files: ['bos/workspace/src/stock/lots.ts', 'bos/workspace/src/stock/stock.ts', 'bos/workspace/src/stock/goods.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 501,
    }
  } catch (e) {
    return {
      id: 'rule:stock-counts-holds',
      category: 'property',
      rule: 'Batch stock never goes below zero, holds never exceed stock, and returns conserve value.',
      files: ['bos/workspace/src/stock/lots.ts', 'bos/workspace/src/stock/stock.ts', 'bos/workspace/src/stock/goods.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 501,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function checkRuleCloseMonth(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const runs = 1500 * mult
  let cases = 0
  try {
    forAll(
      (rng) => {
        const year = rng.int(2024, 2026)
        const monthNum = rng.int(1, 11)
        const closedMonth = `${year}-${String(monthNum).padStart(2, '0')}`
        const dayInClosed = `${closedMonth}-${String(rng.int(1, 28)).padStart(2, '0')}`
        const openMonth = `${year}-${String(monthNum + 1).padStart(2, '0')}`
        const dayInOpen = `${openMonth}-${String(rng.int(1, 28)).padStart(2, '0')}`
        const amount = rng.int(100, 50_000)
        const rows = Array.from({ length: rng.int(2, 8) }, (_, i) => `k${i}|sale|${rng.int(1, 9999)}|`)
        return { closedMonth, dayInClosed, openMonth, dayInOpen, amount, rows }
      },
      ({ closedMonth, dayInClosed, openMonth, dayInOpen, amount, rows }) => {
        cases += 1
        // 6a. markOf is permutation-invariant (must not mutate caller's order inconsistently)
        const m1 = markOf([...rows])
        const m2 = markOf([...rows].reverse())
        assert.equal(m1, m2, 'markOf changed on reversed rows')

        const ownerA = makeOwner('owner-a', 'owner')
        const ownerB = makeOwner('owner-b', 'owner')
        const agent = makeOwner('agent-1', 'member', { agent: true })
        const closedRec: Closing = {
          id: closedMonth,
          state: 'closed',
          print: m1,
          sums: { in: amount, out: 0, profit: amount },
          by: 'owner-a',
          at: 1000,
          steps: [
            { to: 'asked', by: 'owner-a', at: 1000, print: m1 },
            { to: 'closed', by: 'owner-b', at: 2000, print: m1 },
          ],
        }
        const box = new MemBox({
          house: [makeHouse('GBP')],
          person: [ownerA, ownerB, agent],
          closing: [closedRec],
        }, 'owner-a')

        const until = closedUntil(box)!
        assert.ok(dayInClosed <= until)
        assert.ok(dayInOpen > until)

        // 6b. openDay always pushes closed-month dates strictly past closedUntil
        const shifted = openDay(box, dayInClosed)
        assert.ok(shifted.day > until, `openDay(${dayInClosed}) = ${shifted.day} <= ${until}`)
        assert.equal(shifted.of, closedMonth)
        assert.equal(openDay(box, dayInOpen).day, dayInOpen)

        // 6c. wrongBook refuses any financial mutation in a closed month
        const latePay: Payment = { id: 'p-closed', dir: 'in', way: 'cash', amount, currency: 'GBP', on: dayInClosed, at: Date.parse(`${dayInClosed}T10:00:00Z`), by: 'owner-a' }
        const payChange: Change = { id: 'c1', of: 'payment', item: 'p-closed', was: null, now: latePay, at: 3000, by: 'owner-a' }
        assert.equal(wrongBook(box, [payChange], dayInOpen), 'closed', 'wrongBook allowed payment in closed month')

        // Open-month payment is allowed
        const openPay: Payment = { ...latePay, id: 'p-open', on: dayInOpen, at: Date.parse(`${dayInOpen}T10:00:00Z`) }
        const openChange: Change = { id: 'c2', of: 'payment', item: 'p-open', was: null, now: openPay, at: 3000, by: 'owner-a' }
        assert.equal(wrongBook(box, [openChange], dayInOpen), undefined, 'wrongBook rejected open-month payment')

        // 6d. Self-approval and agent approval of month close are refused
        const todayAfter = `${openMonth === `${closedMonth.slice(0, 4)}-12` ? Number(closedMonth.slice(0, 4)) + 1 : closedMonth.slice(0, 4)}-${openMonth.slice(5) === '12' ? '01' : String(Number(openMonth.slice(5)) + 1).padStart(2, '0')}-15`
        const askedPieces = piecesOf(box)
        const asked = askClose(box as never, askedPieces, openMonth, todayAfter)
        assert.ok(typeof asked === 'object', `askClose failed: ${String(asked)}`)
        // Same person cannot approve
        assert.equal(answerClose(box as never, askedPieces, openMonth, true), 'own')
        // Agent cannot approve through wrongBook
        const agentApprove: Closing = { ...asked, state: 'closed', steps: [...asked.steps, { to: 'closed', by: 'agent-1', at: 5000, print: asked.print }] }
        const agentChange: Change = { id: 'c3', of: 'closing', item: openMonth, was: asked, now: agentApprove, at: 5000, by: 'agent-1' }
        assert.equal(wrongBook(box, [agentChange], todayAfter), 'own', 'wrongBook allowed agent to approve month close')

        // 6e. Journal sealing & zero trial balance
        const runsBefore = nextRuns(box, dayInOpen, 'owner-a', 4000, dayInOpen)
        for (const r of runsBefore) box.put('journal', r)
        const latePaper = [{ key: `payment/late-${amount}`, day: dayInClosed, lines: [['cash', amount] as [string, number], ['sales', -amount] as [string, number]] }]
        const added = missing(box, latePaper, dayInOpen)
        assert.ok(added.length === 1)
        assert.ok(added[0]!.day > until, `journal posted late paper into sealed closed month: ${added[0]!.day} <= ${until}`)
        const tb = trialOf(box, added, { from: '2020-01-01', until: '2099-12-31' })
        assert.equal(tb.off, 0, 'journal trial balance off !== 0')
      },
      { runs, seed: seed + 601 },
    )
    return {
      id: 'rule:close-month',
      category: 'property',
      rule: 'Closed months refuse backdated edits, reject self/agent close approval, seal journal postings, and keep trial balance 0.',
      files: ['bos/workspace/src/profit/closed.ts', 'bos/workspace/src/profit/closing.ts', 'bos/workspace/src/profit/gate.ts', 'bos/workspace/src/books/journal.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 601,
    }
  } catch (e) {
    return {
      id: 'rule:close-month',
      category: 'property',
      rule: 'Closed months refuse backdated edits, reject self/agent approval, and seal journal postings.',
      files: ['bos/workspace/src/profit/closed.ts', 'bos/workspace/src/profit/closing.ts', 'bos/workspace/src/profit/gate.ts', 'bos/workspace/src/books/journal.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 601,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

async function checkRuleSendOnceAndEffects(seed: number, mult: number): Promise<CheckResult> {
  const t0 = performance.now()
  const runs = 1000 * mult
  let cases = 0
  const rng = new SeededRng(seed + 701)
  const { keep, db, run } = openMemSqlKeep()
  try {
    const owner = makeOwner('owner-1', 'owner')
    const box = new MemBox({ house: [makeHouse('GBP')], person: [owner] }, 'owner-1')

    for (let i = 0; i < runs; i += 1) {
      cases += 1
      // 7a. once.ts: idempotency key replays same fingerprint and returns 'other' on tampered fingerprint
      const key = `k-${seed}-${String(i).padStart(16, '0')}`
      const fp1 = `fp-a-${rng.int(1, 1_000_000)}`
      const fp2 = `fp-b-${rng.int(1, 1_000_000)}`
      const answerVal = { ok: true, amount: rng.int(1, 100_000) }
      assert.equal(await answered(keep, { key, fingerprint: fp1 }), null)
      await keep.beside(keepAnswer({ key, fingerprint: fp1 }, answerVal))
      const replayed = await answered<typeof answerVal>(keep, { key, fingerprint: fp1 })
      assert.deepEqual(replayed, { kept: answerVal })
      const tampered = await answered(keep, { key, fingerprint: fp2 })
      assert.equal(tampered, 'other', 'different payload with same once-key was not rejected')

      // 7b. effect.ts: bind + claim transitions ready -> unknown once only; second claim fails
      const now = 1_700_000_000_000 + i * 1000
      const intent: Intent = { id: `eff-${i}`, digest: fp1, actor: 'owner-1', expires: now + 60_000 }
      await keep.beside((r) => {
        assert.equal(bind(r, intent), true)
        assert.equal(bind(r, intent), false, 'duplicate bind succeeded')
        assert.equal(claim(r, undefined, box, intent, now), true)
        assert.equal(claim(r, undefined, box, intent, now), false, 'second claim succeeded while unknown')
        finish(r, intent.id, 'confirmed')
        assert.equal(claim(r, undefined, box, intent, now), false, 'claim succeeded after confirmed')
      })

      // 7c. Stripe reserveRefund never allocates more than capture amount across multiple refunds
      const capAmt = rng.int(100, 10_000)
      const capId = `pi_${i}`
      const payIn: Payment = { id: `in-${i}`, order: `o-${i}`, dir: 'in', way: 'card', amount: capAmt, currency: 'GBP', key: `stripe/${capId}`, at: now, by: 'owner-1' }
      box.put('payment', payIn)
      const r1Amt = rng.int(1, capAmt)
      const r2Amt = capAmt - r1Amt + 1 // guarantees over-refund by 1
      const ref1: Payment = { id: `rf1-${i}`, order: `o-${i}`, dir: 'back', way: 'card', amount: r1Amt, currency: 'GBP', at: now + 10, by: 'owner-1' }
      const ref2: Payment = { id: `rf2-${i}`, order: `o-${i}`, dir: 'back', way: 'card', amount: r2Amt, currency: 'GBP', at: now + 20, by: 'owner-1' }
      box.put('payment', ref1)
      await keep.beside((r) => reserveRefund(r, box, ref1, 'owner-1', now + 60_000))
      box.put('payment', ref2)
      let threw = false
      try {
        await keep.beside((r) => reserveRefund(r, box, ref2, 'owner-1', now + 60_000))
      } catch (err) {
        if (err instanceof RefundConflict) threw = true
        else throw err
      }
      assert.equal(threw, true, `reserveRefund allowed over-refund (${r1Amt} + ${r2Amt} > ${capAmt})`)
      const reserved = Number([...run('SELECT COALESCE(SUM(amount), 0) AS s FROM effect WHERE capture = ?', capId)][0]?.s ?? 0)
      assert.equal(reserved, r1Amt, 'failed over-refund left partial reservation')
    }
    return {
      id: 'rule:send-once-effects',
      category: 'property',
      rule: 'Idempotency keys replay once and reject tampering; effects claim once; Stripe refund reservations never exceed capture.',
      files: ['bos/workspace/src/server/once.ts', 'bos/workspace/src/server/effect.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 701,
    }
  } catch (e) {
    return {
      id: 'rule:send-once-effects',
      category: 'property',
      rule: 'Idempotency keys replay once; effects claim once; refund reservations never exceed capture.',
      files: ['bos/workspace/src/server/once.ts', 'bos/workspace/src/server/effect.ts'],
      cases,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 701,
      detail: e instanceof Error ? e.message : String(e),
    }
  } finally {
    db.close()
  }
}

// ============================================================================
// PART 3: Bedrock DST Simulations (crashes, lost/dup/late messages, concurrency, clock jumps)
// ============================================================================

async function dstCrashBetweenSteps(seed: number): Promise<CheckResult> {
  const t0 = performance.now()
  let runs = 0
  try {
    // DST-1a: Crash between claim -> external Stripe refund -> confirmRefund (including lost answer + 2 consecutive crashes)
    interface RefundWorld {
      keep: Keep
      db: DatabaseSync
      box: MemBox
      providerRefunds: Map<string, { id: string; paymentIntentId: string; amount: number; currency: string; metadata: Record<string, string>; status: string }>
      providerCalls: number
      payIn: Payment
      refund: Payment
    }
    const refundProg: Program<RefundWorld> = {
      world() {
        const { keep, db } = openMemSqlKeep()
        const owner = makeOwner('owner-1', 'owner')
        const payIn: Payment = { id: 'p-in', order: 'o1', dir: 'in', way: 'card', amount: 5000, currency: 'GBP', key: 'stripe/pi_crash', at: 1000, by: 'owner-1' }
        const refund: Payment = { id: 'p-ref', order: 'o1', dir: 'back', way: 'card', amount: 3000, currency: 'GBP', at: 2000, by: 'owner-1' }
        const box = new MemBox({ house: [makeHouse('GBP')], person: [owner], payment: [payIn, refund] }, 'owner-1')
        return { keep, db, box, providerRefunds: new Map(), providerCalls: 0, payIn, refund }
      },
      async start(w, life) {
        const ports = life.on({
          reserve: async () => {
            await w.keep.beside((r) => {
              const have = [...r('SELECT id FROM effect WHERE refund = ?', w.refund.id)]
              if (!have.length) reserveRefund(r, w.box, w.refund, 'owner-1', 99_999)
            })
          },
          claimPart: async () => w.keep.beside((r) => {
            const parts = [...r('SELECT * FROM effect WHERE refund = ?', w.refund.id)] as unknown as Array<Intent & { capture: string; refund: string; amount: number; currency: string; state: string }>
            const part = parts[0]!
            if (part.state === 'confirmed') return { status: 'done' as const, part }
            if (part.state === 'unknown') return { status: 'reconcile' as const, part }
            const ok = currentRefund(w.box, w.refund, part, 3000) && claim(r, undefined, w.box, part, 3000)
            return ok ? { status: 'send' as const, part } : { status: 'done' as const, part }
          }),
          providerRefund: async (key: string, capture: string, amount: number) => {
            w.providerCalls += 1
            // Provider honors idempotency key (just like Stripe idempotency-key)
            const existing = w.providerRefunds.get(key)
            if (existing) return existing
            const rec = { id: `re_${key}`, paymentIntentId: capture, amount, currency: 'GBP', metadata: { payment: w.refund.id }, status: 'succeeded' }
            w.providerRefunds.set(key, rec)
            return rec
          },
          confirm: async (part: Intent & { capture: string; refund: string; amount: number; currency: string; state: string }, res: { id: string; paymentIntentId: string; amount: number; currency: string; metadata: Record<string, string>; status: string }) => {
            await w.keep.beside((r) => { confirmRefund(r, part, res) })
          },
        }, 'stripe')

        await ports.reserve()
        const step = await ports.claimPart()
        if (step.status === 'done') return
        // Both 'send' and 'reconcile' (after crash with lost answer) use the exact deterministic idempotency key part.id
        const res = await ports.providerRefund(step.part.id, step.part.capture, step.part.amount)
        await ports.confirm(step.part, res)
      },
      holds(w) {
        try {
          assert.equal(w.providerRefunds.size, 1, 'provider must hold exactly 1 refund')
          const postings = [...w.db.prepare('SELECT * FROM refund_posting').all()] as Array<{ debit: number; credit: number }>
          assert.equal(postings.length, 1, 'exactly 1 balanced refund_posting row')
          assert.equal(postings[0]!.debit, 3000)
          assert.equal(postings[0]!.credit, 3000)
          const eff = [...w.db.prepare('SELECT state FROM effect WHERE refund = ?').all(w.refund.id)] as Array<{ state: string }>
          assert.equal(eff[0]!.state, 'confirmed')
        } finally {
          w.db.close()
        }
      },
    }
    const r1 = await everyStop(refundProg)
    runs += r1.runs

    // DST-1b: Crash mid-payment save with once.ts idempotency key
    interface SaveWorld { keep: Keep; db: DatabaseSync; applied: number }
    const saveProg: Program<SaveWorld> = {
      world() {
        const { keep, db } = openMemSqlKeep()
        return { keep, db, applied: 0 }
      },
      async start(w, life) {
        const ask = { key: 'twice', fingerprint: 'the same order' }
        const p: Payment = { id: 'p-crash-1', order: 'o1', dir: 'in', way: 'card', amount: 5000, currency: 'GBP', at: 1000, by: 'owner-1' }
        const store = life.on({
          checkOnce: async () => answered<{ id: string }>(w.keep, ask),
          commitWithOnce: async () => {
            await w.keep.write(
              [{ n: 1, id: 'ch-1', of: 'payment', item: p.id, by: 'owner-1', at: 1000, was: null, now: p, whole: p }],
              keepAnswer(ask, { id: p.id }),
            )
            w.applied += 1
          },
        }, 'store')
        const prior = await store.checkOnce()
        if (prior && prior !== 'other') return
        await store.commitWithOnce()
      },
      holds(w) {
        try {
          const rows = [...w.db.prepare("SELECT value FROM items WHERE kind='payment'").all()] as Array<{ value: string }>
          assert.equal(rows.length, 1, 'exactly one payment row after any crash/retry')
          const parsed = JSON.parse(rows[0]!.value) as Payment
          assert.equal(parsed.amount, 5000)
          assert.equal(balances(parsed, () => undefined), true)
        } finally {
          w.db.close()
        }
      },
    }
    const r2 = await everyStop(saveProg)
    runs += r2.runs

    return {
      id: 'dst:crash-every-stop',
      category: 'dst',
      rule: 'Crashing or losing answers between any two steps (including two crashes in a row) never double-refunds or double-posts.',
      files: ['bos/bin/verify/dst/every-stop.ts', 'bos/workspace/src/server/effect.ts', 'bos/workspace/src/server/once.ts', 'bos/workspace/src/server/sql.ts'],
      cases: runs,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed,
    }
  } catch (e) {
    return {
      id: 'dst:crash-every-stop',
      category: 'dst',
      rule: 'Crashing or losing answers between any two steps never double-refunds or double-posts.',
      files: ['bos/bin/verify/dst/every-stop.ts', 'bos/workspace/src/server/effect.ts', 'bos/workspace/src/server/once.ts'],
      cases: runs,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function dstChaoticPaymentsSweep(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const seedCount = 500 * mult
  const seeds = Array.from({ length: seedCount }, (_, i) => BigInt(seed + i))
  try {
    interface PayMsg { key: string; id: string; dir: 'in' | 'back'; way: 'card' | 'cash' | 'transfer'; amount: number }
    interface PayState {
      order: Order
      box: MemBox
      seenKeys: Map<string, string>
      appliedIds: Set<string>
      totalIn: number
      totalBack: number
    }
    const report = runChaosSweep<PayState, PayMsg>({
      seeds,
      faults: { drop: 0.2, duplicate: 0.45, reorder: 0.6, delayMs: 25 },
      maxEvents: 400,
      step({ clock, net, rng, record }: ChaosWorld<PayMsg>) {
        const worth = 1000 + Number(rng.nextU64() % 9000n)
        const order: Order = {
          id: 'ord-dst',
          number: '2001',
          who: 'Tideworks',
          lines: [{ id: 'l1', words: 'Kit', count: 1, price: worth, tax: '0' }],
          currency: 'GBP',
          state: 'over',
          steps: [{ to: 'confirmed', at: 1, by: 'u' }, { to: 'over', at: 2, by: 'u' }],
          at: 1,
          by: 'u',
        }
        const state: PayState = {
          order,
          box: new MemBox({ house: [makeHouse('GBP')], order: [order] }),
          seenKeys: new Map(),
          appliedIds: new Set(),
          totalIn: 0,
          totalBack: 0,
        }
        const receive = (msg: PayMsg) => {
          record(msg)
          const fp = `${msg.dir}:${msg.way}:${msg.amount}`
          if (state.seenKeys.has(msg.key)) {
            if (state.seenKeys.get(msg.key) !== fp) return
            return // idempotent replay
          }
          const payment: Payment = {
            id: msg.id,
            order: order.id,
            dir: msg.dir,
            way: msg.way,
            amount: msg.amount,
            currency: 'GBP',
            at: 100 + clock.now(),
            by: 'u',
          }
          if (wrongPay(state.box, payment)) return
          state.seenKeys.set(msg.key, fp)
          state.appliedIds.add(payment.id)
          state.box.put('payment', payment)
          if (msg.dir === 'in') state.totalIn += msg.amount
          else state.totalBack += msg.amount
        }
        const ways = ['card', 'cash', 'transfer'] as const
        const count = 4 + Number(rng.nextU64() % 5n)
        for (let i = 0; i < count; i += 1) {
          const isBack = i > 0 && rng.chance(0.3)
          const msg: PayMsg = {
            key: `wh-${i}`,
            id: `p-${i}`,
            dir: isBack ? 'back' : 'in',
            way: ways[Number(rng.nextU64() % 3n)]!,
            amount: 100 + Number(rng.nextU64() % 3000n),
          }
          net.send('gateway', 'ledger', msg, receive)
          // Schedule late retry after clock leap (simulating provider retry 1h later)
          if (rng.chance(0.5)) {
            clock.schedule(3_600_000, () => net.send('gateway', 'ledger', msg, receive))
          }
        }
        return state
      },
      invariant(s) {
        const pot = tillOf(s.box).order(s.order)
        if (trial(pot.book) !== 0) return false
        if (pot.paid !== s.totalIn - s.totalBack) return false
        if (pot.paid < 0) return false
        if (pot.owes < 0 || pot.spare < 0) return false
        if (pot.owes - pot.spare !== pot.worth - pot.paid) return false
        if (s.totalBack > s.totalIn) return false
        return true
      },
    })
    if (report.failures.length > 0) {
      const f = report.failures[0]!
      return {
        id: 'dst:chaotic-payments',
        category: 'dst',
        rule: 'Dropped, duplicated, reordered, and delayed payment/refund webhooks never break trial balance or over-refund.',
        files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/order-rules/book.ts'],
        cases: report.runs,
        ms: Math.round(performance.now() - t0),
        ok: false,
        seed: Number(f.seed),
        detail: `seed=${f.seed} at=${f.at} traceLen=${f.trace.length}`,
      }
    }
    return {
      id: 'dst:chaotic-payments',
      category: 'dst',
      rule: 'Dropped, duplicated, reordered, and delayed payment/refund webhooks never break trial balance or over-refund.',
      files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/order-rules/book.ts'],
      cases: report.runs,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed,
    }
  } catch (e) {
    return {
      id: 'dst:chaotic-payments',
      category: 'dst',
      rule: 'Dropped, duplicated, reordered, and delayed payment/refund webhooks never break trial balance or over-refund.',
      files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/order-rules/pay.ts', 'bos/workspace/src/order-rules/book.ts'],
      cases: seedCount,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

async function dstChaoticOpenSend(seed: number, mult: number): Promise<CheckResult> {
  const t0 = performance.now()
  const seedCount = 150 * mult
  let checked = 0
  try {
    for (let s = 0; s < seedCount; s += 1) {
      checked += 1
      const currentSeed = BigInt(seed + 1000 + s)
      const rng = new Xoshiro256(currentSeed)
      const clock = new VClock()
      const baseTime = 1_750_000_000_000 // mid-day UTC
      const now = () => baseTime + clock.now()
      const { keep, db } = openMemSqlKeep()
      try {
        const owner = makeOwner('owner-1', 'owner')
        const box = new MemBox({ house: [makeHouse('GBP')], person: [owner] }, 'owner-1')
        const vault = {
          get: async (way: string) => (way === 'email' ? { key: 're_test_key', from: 'ops@meridian.test' } : null),
          list: async () => [],
        }
        // Mock Resend API honoring idempotency-key, injecting 503, network drops (unsure), and 200 OK
        const deliveredByIdemKey = new Map<string, number>()
        const deliveredOnceKeys = new Map<string, number>()
        const idToOnce = new Map<string, string>()
        const mockFetch: typeof fetch = async (_url, init) => {
          const headers = (init?.headers ?? {}) as Record<string, string>
          const idemKey = headers['idempotency-key'] ?? ''
          const roll = rng.float()
          if (roll < 0.2) throw new Error('ETIMEDOUT') // unsure!
          if (roll < 0.4) return new Response(JSON.stringify({ message: 'busy' }), { status: 429 })
          // Provider accepts (deduplicating on idempotency-key as Resend does within 23h)
          if (!deliveredByIdemKey.has(idemKey)) {
            deliveredByIdemKey.set(idemKey, 1)
            const once = idToOnce.get(idemKey) ?? idemKey
            deliveredOnceKeys.set(once, (deliveredOnceKeys.get(once) ?? 0) + 1)
          }
          // Half the time simulate lost response after provider accepted!
          if (rng.chance(0.25)) throw new Error('ECONNRESET')
          return new Response(JSON.stringify({ id: `em_${idemKey}` }), { status: 200, headers: { 'content-type': 'application/json' } })
        }

        const send = await openSend({ keep, box: box as never, vault, fetch: mockFetch })
        await send.setRules({
          on: { email: true, sms: false, telegram: false, whatsapp: false },
          day: { email: 500, sms: 50, telegram: 50, whatsapp: 50 },
          each: 10,
          quiet: { from: '22:00', until: '07:00' },
        }, now())

        // Enqueue 3 distinct messages, each submitted 2-3 times with duplicate `once` keys, plus 1 already-expired message
        for (let m = 0; m < 3; m += 1) {
          const onceKey = `inv-notice-${s}-${m}`
          const res1 = await send.add({
            once: onceKey,
            way: 'email',
            to: `client${m}@meridian.test`,
            head: `Invoice ${m}`,
            words: `Your invoice #${m} is ready.`,
            kind: 'order',
            about: `o-${m}`,
            by: 'owner-1',
            alone: false,
            until: now() + 12 * 3_600_000,
          }, now())
          assert.ok('id' in res1, `first add failed: ${JSON.stringify(res1)}`)
          idToOnce.set(res1.id, onceKey)
          // Duplicate add MUST be refused with { not: 'twice' }
          const dup = await send.add({
            once: onceKey,
            way: 'email',
            to: `client${m}@meridian.test`,
            head: `Invoice ${m}`,
            words: `Your invoice #${m} is ready.`,
            kind: 'order',
            about: `o-${m}`,
            by: 'owner-1',
            alone: false,
            until: now() + 12 * 3_600_000,
          }, now())
          assert.deepEqual(dup, { not: 'twice' }, `seed=${currentSeed}: duplicate once accepted`)
        }
        // Expired message must never be delivered
        const expOnce = `expired-${s}`
        const expRes = await send.add({
          once: expOnce,
          way: 'email',
          to: 'late@meridian.test',
          head: 'Expired',
          words: 'Too late',
          kind: 'order',
          about: 'o-exp',
          by: 'owner-1',
          alone: false,
          until: now() + 500,
        }, now())
        if ('id' in expRes) idToOnce.set(expRes.id, expOnce)

        // Advance VClock with random leaps (including past expired message's `until`, lease expirations, and retry backoffs)
        clock.schedule(1000, () => {})
        clock.step() // jump to +1000ms: expired message is now past `until`
        for (let tick = 0; tick < 8; tick += 1) {
          await send.look(now)
          const jump = 60_000 + Number(rng.nextU64() % 600_000n)
          clock.schedule(jump, () => {})
          clock.step()
        }

        // Invariants:
        // 1. Expired message was NEVER delivered
        assert.equal(deliveredOnceKeys.get(expOnce) ?? 0, 0, `seed=${currentSeed}: expired message delivered`)
        // 2. Every distinct once key was delivered AT MOST ONCE
        for (const [k, cnt] of deliveredOnceKeys) {
          assert.ok(cnt <= 1, `seed=${currentSeed}: message ${k} delivered ${cnt} times`)
        }
      } finally {
        db.close()
      }
    }
    return {
      id: 'dst:chaotic-open-send',
      category: 'dst',
      rule: 'Under retries, lost responses, 429s, duplicates, and clock jumps, openSend delivers each once-key at most once and drops expired mail.',
      files: ['bos/bin/verify/dst/clock.ts', 'bos/bin/verify/dst/rng.ts', 'bos/workspace/src/server/send.ts', 'bos/workspace/src/server/effect.ts'],
      cases: checked,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 1000,
    }
  } catch (e) {
    return {
      id: 'dst:chaotic-open-send',
      category: 'dst',
      rule: 'openSend delivers each once-key at most once and never sends expired messages.',
      files: ['bos/workspace/src/server/send.ts', 'bos/workspace/src/server/effect.ts'],
      cases: checked,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 1000,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function dstConcurrentStockRace(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const seedCount = 300 * mult
  const seeds = Array.from({ length: seedCount }, (_, i) => BigInt(seed + 2000 + i))
  try {
    interface StockEvt { actor: 'alice' | 'bob'; op: 'hold' | 'out' | 'release' | 'back'; qty: number }
    interface StockState {
      box: MemBox
      table: Table
      initialQty: number
      dispatched: number
      returned: number
    }
    const report = runChaosSweep<StockState, StockEvt>({
      seeds,
      faults: { drop: 0.1, duplicate: 0.25, reorder: 0.7, delayMs: 15 },
      maxEvents: 300,
      step({ net, rng, record }: ChaosWorld<StockEvt>) {
        const initialQty = 3 + Number(rng.nextU64() % 10n)
        const table: Table = { id: 't-st', name: 'Stock', fields: [{ id: 'f-q', name: 'Qty', type: 'number' }], stock: { field: 'f-q' }, views: [], at: 1, by: 'owner-1' } as unknown as Table
        const row: Row = { id: 'sku-race', table: 't-st', values: { 'f-q': 0 }, lots: { by: 'first', at: 1, on: '2026-01-01' }, at: 1, made: 1, by: 'owner-1' } as unknown as Row
        const box = new MemBox({ house: [makeHouse('GBP')], table: [table], row: [row] }, 'owner-1')
        takeIn(box as never, 'sku-race', { n: initialQty, code: 'RACE-1', cents: 500, came: '2026-01-02' })
        const state: StockState = { box, table, initialQty, dispatched: 0, returned: 0 }
        const apply = (evt: StockEvt) => {
          record(evt)
          const orderId = `ord-${evt.actor}`
          if (evt.op === 'hold') {
            keepFor(state.box as never, 'sku-race', evt.qty, orderId)
          } else if (evt.op === 'release') {
            release(state.box as never, 'sku-race', orderId, evt.qty)
          } else if (evt.op === 'out') {
            const res = goOut(state.box as never, 'sku-race', evt.qty, { order: orderId })
            if (res.ok) state.dispatched += evt.qty
          } else if (evt.op === 'back') {
            const back = goBack(state.box as never, orderId, { row: 'sku-race', n: evt.qty })
            state.returned += back.n
          }
        }
        const ops = ['hold', 'out', 'release', 'back'] as const
        for (let i = 0; i < 10; i += 1) {
          const actor = i % 2 === 0 ? 'alice' : 'bob'
          const evt: StockEvt = {
            actor,
            op: ops[Number(rng.nextU64() % 4n)]!,
            qty: 1 + Number(rng.nextU64() % 4n),
          }
          net.send(actor, 'warehouse', evt, apply)
        }
        return state
      },
      invariant(s) {
        const row = s.box.one('row', 'sku-race')!
        const lvl = levelOf(s.box as never, s.table, row) ?? 0
        const st = standOf(s.box as never, s.table, row)
        if (lvl < 0) return false
        if (st.held < 0 || st.held > lvl) return false
        if (s.dispatched - s.returned > s.initialQty) return false
        if (lvl !== s.initialQty - (s.dispatched - s.returned)) return false
        return true
      },
    })
    if (report.failures.length > 0) {
      const f = report.failures[0]!
      return {
        id: 'dst:concurrent-stock-holds',
        category: 'dst',
        rule: 'Two sellers racing to hold, release, dispatch, and return the same SKU never oversell or drive batch stock below zero.',
        files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/stock/goods.ts', 'bos/workspace/src/stock/lots.ts'],
        cases: report.runs,
        ms: Math.round(performance.now() - t0),
        ok: false,
        seed: Number(f.seed),
        detail: `seed=${f.seed} at=${f.at} trace=${JSON.stringify(f.trace)}`,
      }
    }
    return {
      id: 'dst:concurrent-stock-holds',
      category: 'dst',
      rule: 'Two sellers racing to hold, release, dispatch, and return the same SKU never oversell or drive batch stock below zero.',
      files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/stock/goods.ts', 'bos/workspace/src/stock/lots.ts'],
      cases: report.runs,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 2000,
    }
  } catch (e) {
    return {
      id: 'dst:concurrent-stock-holds',
      category: 'dst',
      rule: 'Two sellers racing to hold, release, dispatch, and return the same SKU never oversell.',
      files: ['bos/workspace/src/stock/goods.ts', 'bos/workspace/src/stock/lots.ts'],
      cases: seedCount,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 2000,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

function dstConcurrentCloseAndClockJump(seed: number, mult: number): CheckResult {
  const t0 = performance.now()
  const seedCount = 300 * mult
  const seeds = Array.from({ length: seedCount }, (_, i) => BigInt(seed + 3000 + i))
  try {
    interface CloseEvt { actor: 'owner-a' | 'owner-b' | 'clerk'; op: 'ask' | 'approve' | 'edit-in-month' | 'clock-jump-back' }
    interface CloseState {
      box: MemBox
      month: string
      today: string
      editAcceptedAfterClose: boolean
    }
    const report = runChaosSweep<CloseState, CloseEvt>({
      seeds,
      faults: { drop: 0.05, duplicate: 0.25, reorder: 0.75, delayMs: 20 },
      maxEvents: 200,
      step({ net, rng, record }: ChaosWorld<CloseEvt>) {
        const month = '2026-08'
        const today = '2026-09-15'
        const ownerA = makeOwner('owner-a', 'owner')
        const ownerB = makeOwner('owner-b', 'owner')
        const clerk = makeOwner('clerk', 'member')
        const box = new MemBox({ house: [makeHouse('GBP')], person: [ownerA, ownerB, clerk] }, 'owner-a')
        const state: CloseState = { box, month, today, editAcceptedAfterClose: false }
        let editSeq = 0
        const apply = (evt: CloseEvt) => {
          record(evt)
          if (evt.op === 'ask') {
            state.box.me = 'owner-a'
            askClose(state.box as never, piecesOf(state.box), state.month, state.today)
          } else if (evt.op === 'approve') {
            state.box.me = 'owner-b'
            answerClose(state.box as never, piecesOf(state.box), state.month, true)
          } else if (evt.op === 'edit-in-month') {
            editSeq += 1
            const pay: Payment = { id: `pm-${editSeq}`, dir: 'in', way: 'cash', amount: 500 + editSeq, currency: 'GBP', on: '2026-08-20', at: Date.parse('2026-08-20T12:00:00Z'), by: 'clerk' }
            const ch: Change = { id: `ch-${editSeq}`, of: 'payment', item: pay.id, was: null, now: pay, at: Date.parse('2026-09-15T12:00:00Z'), by: 'clerk' }
            const wasClosed = lastClosed(state.box) === state.month
            const stop = wrongBook(state.box, [ch], state.today)
            if (!stop) {
              if (wasClosed) state.editAcceptedAfterClose = true
              state.box.put('payment', pay)
            }
          } else if (evt.op === 'clock-jump-back') {
            // Backward clock jump into August must NOT allow editing a closed August
            const backToday = '2026-08-25'
            const pay: Payment = { id: `pm-back-${++editSeq}`, dir: 'in', way: 'cash', amount: 777, currency: 'GBP', on: '2026-08-18', at: Date.parse('2026-08-18T12:00:00Z'), by: 'clerk' }
            const ch: Change = { id: `ch-b-${editSeq}`, of: 'payment', item: pay.id, was: null, now: pay, at: Date.parse('2026-08-25T12:00:00Z'), by: 'clerk' }
            const wasClosed = lastClosed(state.box) === state.month
            const stop = wrongBook(state.box, [ch], backToday)
            if (!stop) {
              if (wasClosed) state.editAcceptedAfterClose = true
              state.box.put('payment', pay)
            }
          }
        }
        const events: CloseEvt[] = [
          { actor: 'owner-a', op: 'ask' },
          { actor: 'clerk', op: 'edit-in-month' },
          { actor: 'owner-b', op: 'approve' },
          { actor: 'clerk', op: 'edit-in-month' },
          { actor: 'clerk', op: 'clock-jump-back' },
          { actor: 'owner-a', op: 'ask' },
          { actor: 'owner-b', op: 'approve' },
        ]
        for (const e of events) net.send(e.actor, 'books', e, apply)
        return state
      },
      invariant(s) {
        if (s.editAcceptedAfterClose) return false
        const closed = s.box.one('closing', s.month)
        if (closed?.state === 'closed') {
          const livePrint = printOf(piecesOf(s.box), s.month, undefined).print
          if (livePrint !== closed.print) return false
          // openDay must NEVER place an August entry into August once closed
          const moved = openDay(s.box, '2026-08-15')
          if (moved.day <= '2026-08-31') return false
        }
        return true
      },
    })
    if (report.failures.length > 0) {
      const f = report.failures[0]!
      return {
        id: 'dst:concurrent-close-clock',
        category: 'dst',
        rule: 'Racing month-close against edits and backward clock jumps never lets a closed month diverge from its signed print.',
        files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/profit/closing.ts', 'bos/workspace/src/profit/gate.ts', 'bos/workspace/src/profit/closed.ts'],
        cases: report.runs,
        ms: Math.round(performance.now() - t0),
        ok: false,
        seed: Number(f.seed),
        detail: `seed=${f.seed} at=${f.at} trace=${JSON.stringify(f.trace)}`,
      }
    }
    return {
      id: 'dst:concurrent-close-clock',
      category: 'dst',
      rule: 'Racing month-close against edits and backward clock jumps never lets a closed month diverge from its signed print.',
      files: ['bos/bin/verify/dst/runner.ts', 'bos/workspace/src/profit/closing.ts', 'bos/workspace/src/profit/gate.ts', 'bos/workspace/src/profit/closed.ts'],
      cases: report.runs,
      ms: Math.round(performance.now() - t0),
      ok: true,
      seed: seed + 3000,
    }
  } catch (e) {
    return {
      id: 'dst:concurrent-close-clock',
      category: 'dst',
      rule: 'Racing month-close against edits and backward clock jumps never lets a closed month diverge from its signed print.',
      files: ['bos/workspace/src/profit/closing.ts', 'bos/workspace/src/profit/gate.ts'],
      cases: seedCount,
      ms: Math.round(performance.now() - t0),
      ok: false,
      seed: seed + 3000,
      detail: e instanceof Error ? e.message : String(e),
    }
  }
}

export async function runSuite({ long = false, seed = 20261227, only = [] }: { long?: boolean; seed?: number; only?: string[]; workspaceSrc?: string }): Promise<SuiteReport> {
  const start = performance.now()
  const mult = long ? 10 : 1
  const allChecks: Array<{ id: string; run: () => CheckResult | Promise<CheckResult> }> = [
    { id: 'vaccines:self-test', run: () => checkVaccines(seed) },
    { id: 'rule:owed-order-bill', run: () => checkRuleOwedAndOrders(seed, mult) },
    { id: 'rule:payment-order-owed', run: () => checkRulePaymentOrderAndOwed(seed, mult) },
    { id: 'rule:splits-part-payments', run: () => checkRuleSplitsAndPartPayments(seed, mult) },
    { id: 'rule:refunds', run: () => checkRuleRefunds(seed, mult) },
    { id: 'rule:rounding', run: () => checkRuleRounding(seed, mult) },
    { id: 'rule:stock-counts-holds', run: () => checkRuleStockCountsAndHolds(seed, mult) },
    { id: 'rule:close-month', run: () => checkRuleCloseMonth(seed, mult) },
    { id: 'rule:send-once-effects', run: () => checkRuleSendOnceAndEffects(seed, mult) },
    { id: 'dst:crash-every-stop', run: () => dstCrashBetweenSteps(seed) },
    { id: 'dst:chaotic-payments', run: () => dstChaoticPaymentsSweep(seed, mult) },
    { id: 'dst:chaotic-open-send', run: () => dstChaoticOpenSend(seed, mult) },
    { id: 'dst:concurrent-stock-holds', run: () => dstConcurrentStockRace(seed, mult) },
    { id: 'dst:concurrent-close-clock', run: () => dstConcurrentCloseAndClockJump(seed, mult) },
  ]
  const selected = only.length ? allChecks.filter((c) => only.some((pat) => c.id.includes(pat))) : allChecks
  const results: CheckResult[] = []
  for (const check of selected) {
    results.push(await check.run())
  }
  const passed = results.filter((r) => r.ok).length
  const totalCases = results.reduce((n, r) => n + r.cases, 0)
  return {
    ok: passed === results.length && results.length > 0,
    seed,
    long,
    passed,
    total: results.length,
    totalCases,
    totalMs: Math.round(performance.now() - start),
    results,
  }
}
