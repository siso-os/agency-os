// Zero-dependency, 100%-reproducible Seeded Property & Invariant DST Suite.
// Verifies 1,500+ adversarial random trials and 500-step stateful command sequences across:
// 1. shop-rules (discount & landed-cost conservation, currency/minor validators)
// 2. books/journal.ts (exact BigInt double-entry zero-sum wall & wrongJournal)
// 3. pos-hardware/shift-recon.ts (POS cash drawer & marketplace/COD payout conservation)
// 4. sync/conflict.ts & sync/outbox.ts (HLC semilattice convergence & idempotent replay)
// 5. ai-billing/wallet.ts (prepaid wallet BigInt conservation & zero-overdraft wall)
// 6. Planted-bug meta-check & seeded-random lint guard (zero unseeded PRNG calls).

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  AiBillingError,
  authorizeReserve,
  emptyBillingLedger,
  evaluateAutoTopUp,
  registerClientAccount,
  releaseReserve,
  settleUsage,
  topUpPrepaidWallet,
  verifyWalletConservation,
  type BillingLedgerState,
} from '../../workspace/src/ai-billing/index.ts'
import type { Change, Journal, JournalEntry } from '../../workspace/src/base/model.ts'
import { assertBalanced, isBalanced, wrongJournal } from '../../workspace/src/books/journal.ts'
import type { Here } from '../../workspace/src/profit/earned.ts'
import {
  PosHardwareError,
  STANDARD_VND_DENOMINATIONS,
  closePosShift,
  countCashDenominations,
  openPosShift,
  reconcileMarketplacePayouts,
  recordShiftMovement,
  type CashDenominationCount,
  type MarketplaceChannel,
  type MarketplaceOrderExpected,
  type MarketplaceSettlementRow,
  type ShiftMovementType,
} from '../../workspace/src/pos-hardware/index.ts'
import {
  OrderError,
  allocateDiscount,
  allocateLandedCost,
  currency,
  inclusiveVat,
  minor,
  type Basis,
  type Charge,
  type ChargeKind,
  type ReceiptLine,
} from '../../workspace/src/shop-rules/index.ts'
import {
  MemorySyncStore,
  SyncError,
  applyAppendOnlyLedgerEntry,
  applyFieldLwwWrite,
  createHlc,
  createIdempotentSyncReceiver,
  createWorkspaceOutbox,
  emptyAppendOnlyLedgerState,
  emptyFieldLwwState,
  mergeAppendOnlyLedgers,
  mergeFieldLwwStates,
  mergeServerAuthoritativeStates,
  sha256Canonical,
  verifySemilatticeConvergence,
  type AppendOnlyLedgerState,
  type FieldLwwState,
  type FieldLwwWrite,
  type LedgerEntryRecord,
  type ServerAuthoritativeState,
  type SyncEntityKind,
  type SyncScope,
} from '../../workspace/src/sync/index.ts'
import {
  PropertyFailureError,
  createRng,
  resolveDstSeed,
  runSeededProperty,
  runSeededPropertyAsync,
  shrinkSequence,
  type SeededRng,
} from './prng.ts'

const BASE_SEED = resolveDstSeed()
const PROPERTIES_DIR = import.meta.dirname
const PRIME_WEIGHTS: readonly bigint[] = [3n, 7n, 11n, 13n, 17n, 29n, 37n, 97n, 199n, 997n, 10_007n, 1_000_003n]

function sumBigInt(values: readonly bigint[]): bigint {
  let acc = 0n
  for (const v of values) acc += v
  return acc
}

/** Strips JS/TS comments and string/template literals so static guards inspect executable code only. */
function stripCommentsAndStrings(source: string): string {
  let out = ''
  let i = 0
  while (i < source.length) {
    const ch = source[i]!
    const next = source[i + 1]
    if (ch === '/' && next === '/') {
      i += 2
      while (i < source.length && source[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1
      i += 2
      out += ' '
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch
      i += 1
      while (i < source.length) {
        if (source[i] === '\\') {
          i += 2
          continue
        }
        if (source[i] === quote) {
          i += 1
          break
        }
        i += 1
      }
      out += '""'
      continue
    }
    out += ch
    i += 1
  }
  return out
}

const UNSEEDED_RANDOM_CALL_RE = new RegExp(`\\b${'Math'}\\s*\\.\\s*${'random'}\\s*\\(`, 'g')

function findUnseededRandomCalls(source: string): string[] {
  const code = stripCommentsAndStrings(source)
  const hits: string[] = []
  const lines = code.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!
    UNSEEDED_RANDOM_CALL_RE.lastIndex = 0
    if (UNSEEDED_RANDOM_CALL_RE.test(line)) {
      hits.push(`line ${i + 1}: ${line.trim()}`)
    }
  }
  return hits
}

function listTsFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...listTsFiles(full))
    } else if (entry.isFile() && /\.(?:ts|tsx|mts|mjs|js)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out.sort()
}

function decomposeIntoVndDenominations(amountMinor: bigint): CashDenominationCount[] {
  let remaining = amountMinor
  const out: CashDenominationCount[] = []
  for (const denom of STANDARD_VND_DENOMINATIONS) {
    const qty = Number(remaining / denom)
    remaining = remaining % denom
    if (qty > 0) {
      out.push({ denominationMinor: denom, quantity: qty })
    }
  }
  if (remaining > 0n) {
    out.push({ denominationMinor: 1n, quantity: Number(remaining) })
  }
  return out
}

describe('Seeded Property & Invariant DST Suite (100% reproducible)', () => {
  describe('0. Seeded-random lint guard & PRNG determinism', () => {
    it('proves zero unseeded random calls exist in bos/test/properties/ and catches planted ones', () => {
      const files = listTsFiles(PROPERTIES_DIR)
      expect(files.length).toBeGreaterThanOrEqual(2)
      const violations: string[] = []
      for (const file of files) {
        const text = readFileSync(file, 'utf8')
        for (const hit of findUnseededRandomCalls(text)) {
          violations.push(`${file}:${hit}`)
        }
      }
      expect(violations).toEqual([])

      // Planted-bug check for the lint guard itself.
      const plantedSource = `export function bad() { return ${'Math'}.${'random'}() }`
      expect(findUnseededRandomCalls(plantedSource).length).toBe(1)
    })

    it('produces byte-for-byte identical streams for identical seeds and diverges across seeds', () => {
      const a = createRng(BASE_SEED)
      const b = createRng(BASE_SEED)
      const c = createRng((BASE_SEED + 1) >>> 0)
      const seqA = Array.from({ length: 256 }, () => a.nextUint32())
      const seqB = Array.from({ length: 256 }, () => b.nextUint32())
      const seqC = Array.from({ length: 256 }, () => c.nextUint32())
      expect(seqA).toEqual(seqB)
      expect(seqA).not.toEqual(seqC)
    })
  })

  describe('1. shop-rules: discount & landed-cost conservation (550 seeded trials)', () => {
    it('proves sum(allocatedLines) === totalDiscount with 0 minor-unit loss across 250 adversarial baskets', () => {
      const result = runSeededProperty({
        name: 'shop-rules.allocateDiscount.conservation',
        trials: 250,
        seed: createRng(BASE_SEED).fork('shop-rules-discount').seed,
        generate(rng) {
          const count = rng.int(1, 50)
          const mode = rng.int(0, 4)
          const weights: bigint[] = []
          for (let i = 0; i < count; i += 1) {
            if (mode === 0) {
              // Prime denominator torture
              weights.push(rng.pick(PRIME_WEIGHTS))
            } else if (mode === 1) {
              // Extreme dynamic range 0..10^9 minor units
              weights.push(rng.bool(0.15) ? 0n : rng.bigint(1n, 1_000_000_000n))
            } else if (mode === 2) {
              // All identical weights forcing pure tie-breaking
              weights.push(1n)
            } else if (mode === 3) {
              // Large uniform minor units
              weights.push(rng.bigint(100_000_000n, 1_000_000_000n))
            } else {
              weights.push(rng.bigint(0n, 25_000n))
            }
          }
          const subtotal = sumBigInt(weights)
          let discount: bigint
          if (subtotal === 0n) {
            discount = 0n
          } else {
            const pickKind = rng.int(0, 4)
            if (pickKind === 0) discount = 0n
            else if (pickKind === 1) discount = 1n
            else if (pickKind === 2) discount = subtotal
            else if (pickKind === 3) {
              const prime = rng.pick(PRIME_WEIGHTS)
              discount = prime <= subtotal ? prime : subtotal / 2n
            }
            else discount = rng.bigint(0n, subtotal)
          }
          return { weights, discount }
        },
        verify({ weights, discount }) {
          const subtotal = sumBigInt(weights)
          const allocated = allocateDiscount(discount, weights)
          expect(allocated.length).toBe(weights.length)
          expect(sumBigInt(allocated)).toBe(discount)

          for (let i = 0; i < weights.length; i += 1) {
            const w = weights[i]!
            const share = allocated[i]!
            expect(share).toBeGreaterThanOrEqual(0n)
            expect(share).toBeLessThanOrEqual(w)
            if (w === 0n) {
              expect(share).toBe(0n)
            } else if (subtotal > 0n) {
              const floorShare = (w * discount) / subtotal
              expect(share === floorShare || share === floorShare + 1n).toBe(true)
            }
          }

          // Fail-closed: discount exceeding subtotal must always throw OrderError.
          expect(() => allocateDiscount(subtotal + 1n, weights)).toThrow(OrderError)
        },
        *shrink({ weights, discount }) {
          if (weights.length > 1) {
            const shrunkWeights = weights.slice(0, Math.max(1, Math.floor(weights.length / 2)))
            const newSub = sumBigInt(shrunkWeights)
            yield { weights: shrunkWeights, discount: discount > newSub ? newSub : discount }
          }
        },
      })
      expect(result.trials).toBe(250)
    })

    it('proves sum(landedCostSplits) === totalFreight & charge conservation across 200 adversarial receipts', () => {
      const bases: readonly Basis[] = ['value', 'quantity', 'weight', 'volume']
      const kinds: readonly ChargeKind[] = [
        'freight',
        'customs_duty',
        'insurance',
        'brokerage',
        'handling',
        'import_vat',
      ]

      const result = runSeededProperty({
        name: 'shop-rules.allocateLandedCost.conservation',
        trials: 200,
        seed: createRng(BASE_SEED).fork('shop-rules-landed-cost').seed,
        generate(rng) {
          const lineCount = rng.int(1, 50)
          const usePrimes = rng.bool(0.35)
          const lines: ReceiptLine[] = Array.from({ length: lineCount }, (_, idx) => ({
            lineId: `line-${String(idx + 1).padStart(3, '0')}`,
            valueMinor: usePrimes ? rng.pick(PRIME_WEIGHTS) : rng.bigint(1n, 1_000_000_000n),
            quantity: usePrimes ? rng.pick(PRIME_WEIGHTS) : rng.bigint(1n, 10_000n),
            weight: usePrimes ? rng.pick(PRIME_WEIGHTS) : rng.bigint(1n, 500_000n),
            volume: usePrimes ? rng.pick(PRIME_WEIGHTS) : rng.bigint(1n, 250_000n),
          }))

          const chargeCount = rng.int(1, 6)
          const charges: Charge[] = Array.from({ length: chargeCount }, () => ({
            kind: rng.pick(kinds),
            basis: rng.pick(bases),
            amountMinor: rng.bool(0.1) ? 0n : rng.bigint(1n, 1_000_000_000n),
          }))

          const capitalizeImportVat = rng.bool(0.5)
          return { lines, charges, capitalizeImportVat }
        },
        verify({ lines, charges, capitalizeImportVat }) {
          const allocation = allocateLandedCost(lines, charges, { capitalizeImportVat })
          expect(allocation.lines.length).toBe(lines.length)

          const splitSum = sumBigInt(allocation.lines.map((l) => l.allocatedMinor))
          const totalInvoiced = sumBigInt(charges.map((c) => c.amountMinor))
          const expectedExcluded = capitalizeImportVat
            ? 0n
            : sumBigInt(charges.filter((c) => c.kind === 'import_vat').map((c) => c.amountMinor))
          const expectedCapitalized = totalInvoiced - expectedExcluded

          expect(splitSum).toBe(allocation.capitalizedMinor)
          expect(allocation.capitalizedMinor).toBe(expectedCapitalized)
          expect(allocation.excludedChargesMinor).toBe(expectedExcluded)
          expect(splitSum + allocation.excludedChargesMinor).toBe(totalInvoiced)

          for (const line of allocation.lines) {
            expect(line.allocatedMinor).toBeGreaterThanOrEqual(0n)
          }

          // Pure freight subset must always conserve 100% into capitalized line splits.
          const freightOnly = charges.map((c) => ({ ...c, kind: 'freight' as const }))
          const totalFreight = sumBigInt(freightOnly.map((c) => c.amountMinor))
          const freightAlloc = allocateLandedCost(lines, freightOnly)
          expect(sumBigInt(freightAlloc.lines.map((l) => l.allocatedMinor))).toBe(totalFreight)
          expect(freightAlloc.excludedChargesMinor).toBe(0n)
        },
      })
      expect(result.trials).toBe(200)
    })

    it('enforces currency, minor-unit bounds, and inclusive VAT symmetry across 100 trials', () => {
      const validCodes = ['VND', 'USD', 'EUR', 'GBP', 'JPY', 'SGD', 'AUD', 'CAD'] as const
      const invalidCodes = ['vn', 'VNDD', 'usd', '123', '', 'ZZZ', 'XXX9'] as const

      const result = runSeededProperty({
        name: 'shop-rules.money.validators',
        trials: 100,
        seed: createRng(BASE_SEED).fork('shop-rules-money').seed,
        generate(rng) {
          return {
            validCode: rng.pick(validCodes),
            invalidCode: rng.pick(invalidCodes),
            amount: rng.bigint(0n, 1_000_000_000n),
            vatBps: rng.bigint(0n, 2_500n),
          }
        },
        verify({ validCode, invalidCode, amount, vatBps }) {
          expect(currency(validCode)).toBe(validCode)
          expect(() => currency(invalidCode)).toThrow(OrderError)

          expect(minor(amount)).toBe(amount)
          expect(() => minor(-1n - amount)).toThrow(OrderError)
          expect(() => minor(2n ** 63n)).toThrow(OrderError)
          expect(() => minor(12.34)).toThrow(OrderError)

          const posVat = inclusiveVat(amount, vatBps)
          const negVat = inclusiveVat(-amount, vatBps)
          expect(posVat).toBeGreaterThanOrEqual(0n)
          expect(posVat).toBeLessThanOrEqual(amount)
          expect(negVat).toBe(-posVat)
        },
      })
      expect(result.trials).toBe(100)
    })
  })

  describe('2. books/journal.ts: BigInt zero-sum wall (250 seeded trials)', () => {
    const ACCOUNTS = ['cash', 'bank', 'sales', 'cogs', 'inventory', 'vat', 'ar', 'ap', 'discount', 'freight'] as const
    const EMPTY_HERE: Here = {
      all: () => [] as never,
      one: () => undefined as never,
    }

    it('accepts every balanced entry and refuses 100% of +/-1 perturbed entries fail-closed', () => {
      const result = runSeededProperty({
        name: 'books.journal.zero-sum-wall',
        trials: 250,
        seed: createRng(BASE_SEED).fork('books-journal').seed,
        generate(rng) {
          const lineCount = rng.int(2, 30)
          const lines: [string, number][] = []
          let runningSum = 0n
          for (let i = 0; i < lineCount - 1; i += 1) {
            const sign = rng.bool(0.5) ? 1 : -1
            const magnitude = rng.int(1, 1_000_000_000)
            const signed = sign * magnitude
            lines.push([rng.pick(ACCOUNTS), signed])
            runningSum += BigInt(signed)
          }
          // Close the double-entry loop exactly to 0n (safe integer bounded by 30 * 10^9 < 2^53).
          const closing = Number(-runningSum)
          lines.push([rng.pick(ACCOUNTS), closing])

          const perturbIndex = rng.int(0, lines.length - 1)
          const perturbDelta = rng.bool(0.5) ? 1 : -1
          return { lines, perturbIndex, perturbDelta }
        },
        verify({ lines, perturbIndex, perturbDelta }, trial) {
          const entry: JournalEntry = {
            paper: `sale:dst-${trial}`,
            day: '2026-06-15',
            lines,
          }

          expect(isBalanced(entry)).toBe(true)
          expect(() => assertBalanced(entry)).not.toThrow()

          const perturbedLines: [string, number][] = lines.map(([acct, amt], idx) =>
            idx === perturbIndex ? [acct, amt + perturbDelta] : [acct, amt],
          )
          const perturbedEntry: JournalEntry = {
            ...entry,
            lines: perturbedLines,
          }

          // 100% of +/-1 minor-unit perturbations must fail closed.
          expect(isBalanced(perturbedEntry)).toBe(false)
          expect(() => assertBalanced(perturbedEntry)).toThrow(/Unbalanced journal entry/)

          const badJournal: Journal = {
            id: '1',
            upto: '2026-06-16',
            entries: [perturbedEntry],
            by: 'auditor',
            at: 1_750_000_000_000,
          }
          const badChange: Change = {
            id: `chg-${trial}`,
            of: 'journal',
            item: '1',
            now: badJournal,
            was: null,
            by: 'auditor',
            at: 1_750_000_000_000,
          }
          expect(wrongJournal(EMPTY_HERE, [badChange], '2026-06-16')).toBe(true)

          // Non-safe-integer / float posting lines must also fail closed.
          const floatEntry: JournalEntry = {
            paper: `float:dst-${trial}`,
            day: '2026-06-15',
            lines: [
              ['cash', 100.5],
              ['sales', -100.5],
            ],
          }
          expect(isBalanced(floatEntry)).toBe(false)
          expect(() => assertBalanced(floatEntry)).toThrow(/non-integer/)
        },
      })
      expect(result.trials).toBe(250)
    })
  })

  describe('3. pos-hardware/shift-recon.ts: cash drawer & COD conservation (300 seeded trials)', () => {
    it('proves exact shift drawer conservation & fails closed on unapproved shortage across 150 trials', () => {
      const movementTypes: readonly ShiftMovementType[] = [
        'cash_sale',
        'cash_topup',
        'cash_refund',
        'cash_payout',
        'non_cash_sale',
        'non_cash_refund',
      ]

      const result = runSeededProperty({
        name: 'pos-hardware.shift.drawer-conservation',
        trials: 150,
        seed: createRng(BASE_SEED).fork('pos-shift').seed,
        generate(rng) {
          const openingFloatMinor = BigInt(rng.int(100, 10_000)) * 500n
          const stepCount = rng.int(1, 35)
          const movements: {
            readonly movementId: string
            readonly type: ShiftMovementType
            readonly amountMinor: bigint
            readonly duplicateReplay: boolean
          }[] = []
          for (let i = 0; i < stepCount; i += 1) {
            const type = rng.pick(movementTypes)
            const amountMinor = BigInt(rng.int(1, 2_000)) * 500n
            movements.push({
              movementId: `mv-${i + 1}`,
              type,
              amountMinor,
              duplicateReplay: rng.bool(0.25),
            })
          }
          const plantedShortage = rng.bool(0.5) ? 500n : 1n
          return { openingFloatMinor, movements, plantedShortage }
        },
        verify({ openingFloatMinor, movements, plantedShortage }, trial) {
          let shift = openPosShift({
            shiftId: `shift-${trial}`,
            tillId: 'till-01',
            cashierId: 'cashier-01',
            currency: 'VND',
            openingDenominations: decomposeIntoVndDenominations(openingFloatMinor),
            openedAtIso: '2026-06-15T08:00:00Z',
          })

          let cashSales = 0n
          let cashTopups = 0n
          let cashRefunds = 0n
          let cashPayouts = 0n
          let nonCashSales = 0n
          let nonCashRefunds = 0n

          for (let i = 0; i < movements.length; i += 1) {
            const m = movements[i]!
            const atIso = `2026-06-15T09:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}Z`
            const recorded = recordShiftMovement(shift, {
              movementId: m.movementId,
              type: m.type,
              amountMinor: m.amountMinor,
              atIso,
            })
            expect(recorded.duplicateSkipped).toBe(false)
            shift = recorded.state

            // Duplicate idempotent replay must be skipped with zero balance change.
            if (m.duplicateReplay) {
              const replay = recordShiftMovement(shift, {
                movementId: m.movementId,
                type: m.type,
                amountMinor: m.amountMinor,
                atIso,
              })
              expect(replay.duplicateSkipped).toBe(true)
              expect(replay.state.movements.length).toBe(shift.movements.length)
            }

            switch (m.type) {
              case 'cash_sale':
                cashSales += m.amountMinor
                break
              case 'cash_topup':
                cashTopups += m.amountMinor
                break
              case 'cash_refund':
                cashRefunds += m.amountMinor
                break
              case 'cash_payout':
                cashPayouts += m.amountMinor
                break
              case 'non_cash_sale':
                nonCashSales += m.amountMinor
                break
              case 'non_cash_refund':
                nonCashRefunds += m.amountMinor
                break
            }
          }

          // Top up if random refunds/payouts drove net drawer below plantedShortage so physical counting is valid.
          let expectedDrawer = openingFloatMinor + cashSales + cashTopups - cashRefunds - cashPayouts
          if (expectedDrawer < plantedShortage) {
            const rescue = plantedShortage - expectedDrawer + 5_000n
            const topupRes = recordShiftMovement(shift, {
              movementId: 'mv-rescue-topup',
              type: 'cash_topup',
              amountMinor: rescue,
              atIso: '2026-06-15T16:59:00Z',
            })
            shift = topupRes.state
            cashTopups += rescue
            expectedDrawer += rescue
          }

          const exactDenoms = decomposeIntoVndDenominations(expectedDrawer)
          expect(countCashDenominations(exactDenoms).totalMinor).toBe(expectedDrawer)

          // Exact drawer count balances to 0 variance.
          const balancedReport = closePosShift(shift, {
            countedDenominations: exactDenoms,
            closedAtIso: '2026-06-15T17:00:00Z',
          })
          expect(balancedReport.expectedCashDrawerMinor).toBe(
            openingFloatMinor + cashSales + cashTopups - cashRefunds - cashPayouts,
          )
          expect(balancedReport.countedCashMinor).toBe(expectedDrawer)
          expect(balancedReport.varianceMinor).toBe(0n)
          expect(balancedReport.varianceStatus).toBe('BALANCED')
          expect(balancedReport.totalNetSalesMinor).toBe(cashSales - cashRefunds + nonCashSales - nonCashRefunds)
          expect(balancedReport.closedShift.status).toBe('CLOSED')

          // Planted shortage on the still-open shift must fail closed without manager approval.
          const shortDenoms = decomposeIntoVndDenominations(expectedDrawer - plantedShortage)
          let caughtCode: string | null = null
          try {
            closePosShift(shift, {
              countedDenominations: shortDenoms,
              closedAtIso: '2026-06-15T17:00:00Z',
              varianceToleranceMinor: 0n,
            })
          } catch (err: unknown) {
            if (err instanceof PosHardwareError) caughtCode = err.code
          }
          expect(caughtCode).toBe('VARIANCE_MANAGER_REASON_REQUIRED')

          const approvedShort = closePosShift(shift, {
            countedDenominations: shortDenoms,
            closedAtIso: '2026-06-15T17:00:00Z',
            varianceToleranceMinor: 0n,
            managerApproval: { managerId: 'mgr-01', reason: 'Verified physical register count discrepancy' },
          })
          expect(approvedShort.varianceMinor).toBe(-plantedShortage)
          expect(approvedShort.varianceStatus).toBe('SHORT')
        },
      })
      expect(result.trials).toBe(150)
    })

    it('proves marketplace/COD payout conservation and flags 100% of planted 1-VND underpayments across 150 trials', () => {
      const channels: readonly MarketplaceChannel[] = [
        'pos',
        'storefront',
        'shopee',
        'tiktok_shop',
        'carrier_cod',
        'bank_transfer',
      ]

      const result = runSeededProperty({
        name: 'pos-hardware.marketplace.cod-conservation',
        trials: 150,
        seed: createRng(BASE_SEED).fork('pos-marketplace-cod').seed,
        generate(rng) {
          const orderCount = rng.int(1, 20)
          const orders: MarketplaceOrderExpected[] = []
          const cleanSettlements: MarketplaceSettlementRow[] = []
          const noisySettlements: MarketplaceSettlementRow[] = []

          for (let i = 0; i < orderCount; i += 1) {
            const channel = rng.pick(channels)
            const grossMinor = rng.bigint(10_000n, 50_000_000n)
            const expectedFeeMinor = rng.bigint(0n, grossMinor / 4n)
            const expectedNetPayoutMinor = grossMinor - expectedFeeMinor
            const orderRef = `ORD-${i + 1}`

            // Guarantee at least one completed order (index 0) for the planted 1-VND check.
            const statusRoll = i === 0 ? 0 : rng.int(0, 9)
            const status =
              statusRoll < 7 ? 'completed' : statusRoll === 7 ? 'cancelled' : statusRoll === 8 ? 'returned' : 'return_pending'

            orders.push({
              orderId: `id-${i + 1}`,
              orderRef,
              channel,
              status,
              grossMinor,
              expectedFeeMinor,
              expectedNetPayoutMinor: status === 'completed' ? expectedNetPayoutMinor : 0n,
              currency: 'VND',
            })

            if (status === 'completed') {
              const row: MarketplaceSettlementRow = {
                settlementId: `stl-${i + 1}`,
                batchId: 'batch-1',
                channel,
                orderRef,
                settledGrossMinor: grossMinor,
                deductedFeeMinor: expectedFeeMinor,
                netPayoutMinor: expectedNetPayoutMinor,
                currency: 'VND',
                settledAtIso: '2026-06-15T18:00:00Z',
              }
              cleanSettlements.push(row)

              const anomalyRoll = rng.int(0, 9)
              if (anomalyRoll < 6) {
                noisySettlements.push(row)
                if (anomalyRoll === 5) {
                  // Duplicate settlement payout on same order
                  noisySettlements.push({ ...row, settlementId: `stl-dup-${i + 1}` })
                }
              } else if (anomalyRoll === 6) {
                // Underpaid by random delta
                const underpay = rng.bigint(1n, expectedNetPayoutMinor > 1n ? expectedNetPayoutMinor - 1n : 1n)
                noisySettlements.push({
                  ...row,
                  deductedFeeMinor: expectedFeeMinor + underpay,
                  netPayoutMinor: expectedNetPayoutMinor - underpay,
                })
              }
              // anomalyRoll >= 7 -> intentionally missing payout
            } else if (status === 'cancelled' && rng.bool(0.3)) {
              noisySettlements.push({
                settlementId: `stl-cancel-${i + 1}`,
                batchId: 'batch-1',
                channel,
                orderRef,
                settledGrossMinor: grossMinor,
                deductedFeeMinor: expectedFeeMinor,
                netPayoutMinor: expectedNetPayoutMinor,
                currency: 'VND',
                settledAtIso: '2026-06-15T18:00:00Z',
              })
            } else if (status === 'returned' && rng.bool(0.4)) {
              // Payout + exact clawback nets to 0
              noisySettlements.push(
                {
                  settlementId: `stl-ret-a-${i + 1}`,
                  batchId: 'batch-1',
                  channel,
                  orderRef,
                  settledGrossMinor: grossMinor,
                  deductedFeeMinor: expectedFeeMinor,
                  netPayoutMinor: expectedNetPayoutMinor,
                  currency: 'VND',
                  settledAtIso: '2026-06-15T18:00:00Z',
                },
                {
                  settlementId: `stl-ret-b-${i + 1}`,
                  batchId: 'batch-2',
                  channel,
                  orderRef,
                  settledGrossMinor: -grossMinor,
                  deductedFeeMinor: -expectedFeeMinor,
                  netPayoutMinor: -expectedNetPayoutMinor,
                  currency: 'VND',
                  settledAtIso: '2026-06-16T18:00:00Z',
                  isReturnAdjustment: true,
                },
              )
            }
          }

          if (rng.bool(0.35)) {
            noisySettlements.push({
              settlementId: 'stl-orphan-1',
              batchId: 'batch-1',
              channel: 'carrier_cod',
              orderRef: 'ORD-UNKNOWN-999',
              settledGrossMinor: 50_000n,
              deductedFeeMinor: 5_000n,
              netPayoutMinor: 45_000n,
              currency: 'VND',
              settledAtIso: '2026-06-15T18:00:00Z',
            })
          }

          const victimIndex = rng.int(0, cleanSettlements.length - 1)
          return { orders, cleanSettlements, noisySettlements, victimIndex }
        },
        verify({ orders, cleanSettlements, noisySettlements, victimIndex }) {
          // 1. Adversarial noisy settlement batch always conserves both expected and settled totals.
          const noisyReport = reconcileMarketplacePayouts({
            orders,
            settlements: noisySettlements,
            reconciledAtIso: '2026-06-17T00:00:00Z',
          })
          expect(noisyReport.summary.conservationVerified).toBe(true)
          expect(noisyReport.summary.totalExpectedNetMinor).toBe(
            noisyReport.summary.matchedExpectedNetMinor +
              noisyReport.summary.discrepancyExpectedNetMinor +
              noisyReport.summary.missingPayoutMinor,
          )
          expect(noisyReport.summary.totalSettledNetMinor).toBe(
            noisyReport.summary.matchedSettledNetMinor +
              noisyReport.summary.discrepancySettledNetMinor +
              noisyReport.summary.duplicateSettledNetMinor +
              noisyReport.summary.orphanSettledNetMinor +
              noisyReport.summary.cancelledOrderPayoutMinor +
              noisyReport.summary.returnRelatedSettledNetMinor,
          )

          // 2. Planted 1-VND underpayment on a random completed order is ALWAYS flagged!
          const completedOrders = orders.filter((o) => o.status === 'completed')
          const victim = cleanSettlements[victimIndex]!
          const plantedSettlements = cleanSettlements.map((row, idx) =>
            idx === victimIndex
              ? {
                  ...row,
                  deductedFeeMinor: row.deductedFeeMinor + 1n,
                  netPayoutMinor: row.netPayoutMinor - 1n,
                }
              : row,
          )
          const plantedReport = reconcileMarketplacePayouts({
            orders: completedOrders,
            settlements: plantedSettlements,
            reconciledAtIso: '2026-06-17T00:00:00Z',
          })
          expect(plantedReport.summary.conservationVerified).toBe(true)
          expect(plantedReport.summary.feeOverchargeOrUnderpaidCount).toBe(1)
          const flagged = plantedReport.discrepancies.find((d) => d.orderRef === victim.orderRef)
          expect(flagged).toBeDefined()
          expect(flagged?.kind).toBe('FEE_OVERCHARGE_OR_UNDERPAID')
          expect(flagged?.payoutVarianceMinor).toBe(-1n)
          expect(flagged?.feeVarianceMinor).toBe(1n)
        },
      })
      expect(result.trials).toBe(150)
    })
  })

  describe('4. sync/conflict.ts & sync/outbox.ts: semilattice convergence & idempotent replay (310 seeded trials)', () => {
    const DEVICES = ['dev-alpha', 'dev-beta', 'dev-gamma', 'dev-delta'] as const
    const FIELDS = ['name', 'phone', 'email', 'tier', 'notes', 'creditLimit'] as const

    it('proves field_lww_hlc commutativity, associativity, idempotency & permutation convergence across 150 trials', () => {
      const result = runSeededProperty({
        name: 'sync.conflict.field-lww-semilattice',
        trials: 150,
        seed: createRng(BASE_SEED).fork('sync-field-lww').seed,
        generate(rng) {
          const writeCount = rng.int(3, 12)
          const baseTime = 1_750_000_000_000
          const writes: FieldLwwWrite[] = []
          for (let i = 0; i < writeCount; i += 1) {
            const patch: Record<string, unknown> = {}
            const fieldCount = rng.int(1, 3)
            for (let f = 0; f < fieldCount; f += 1) {
              const key = rng.pick(FIELDS)
              patch[key] = key === 'creditLimit' ? rng.bigint(0n, 10_000_000n) : `val-${i}-${rng.int(0, 99)}`
            }
            writes.push({
              aggregateId: 'customer:c-100',
              opId: `op-${i + 1}`,
              // Deliberately compress timestamps into a small window to trigger HLC tie-breakers.
              hlc: createHlc(baseTime + rng.int(0, 4), rng.pick(DEVICES), rng.int(0, 3)),
              patch,
            })
          }
          const permutations = [
            rng.shuffle(writes),
            rng.shuffle(writes),
            rng.shuffle(writes),
            // Include duplicated deliveries to verify idempotency under replay
            rng.shuffle([...writes, ...writes.slice(0, Math.max(1, Math.floor(writes.length / 2)))]),
          ]
          return { writes, permutations }
        },
        verify({ writes, permutations }) {
          const buildState = (seq: readonly FieldLwwWrite[]): FieldLwwState =>
            seq.reduce((acc, w) => applyFieldLwwWrite(acc, w).state, emptyFieldLwwState('customer:c-100'))

          // Split writes across 3 concurrent replicas A, B, C and prove semilattice axioms.
          const stateA = buildState(writes.filter((_, i) => i % 3 === 0))
          const stateB = buildState(writes.filter((_, i) => i % 3 === 1))
          const stateC = buildState(writes.filter((_, i) => i % 3 === 2))

          const proof = verifySemilatticeConvergence(
            (x, y) => mergeFieldLwwStates(x, y).state,
            stateA,
            stateB,
            stateC,
          )
          expect(proof.commutative).toBe(true)
          expect(proof.associative).toBe(true)

          // Idempotency: merge(A, A) === A
          expect(sha256Canonical(mergeFieldLwwStates(stateA, stateA).state)).toBe(sha256Canonical(stateA))

          // All random arrival permutations + duplicated replays converge to the exact same state digest.
          const baselineDigest = sha256Canonical(buildState(writes))
          expect(baselineDigest).toBe(proof.convergedDigest)
          for (const perm of permutations) {
            expect(sha256Canonical(buildState(perm))).toBe(baselineDigest)
          }
        },
      })
      expect(result.trials).toBe(150)
    })

    it('proves append_only_ledger & server_authoritative semilattice laws across 100 trials', () => {
      const result = runSeededProperty({
        name: 'sync.conflict.ledger-and-server-auth-semilattice',
        trials: 100,
        seed: createRng(BASE_SEED).fork('sync-ledger-semilattice').seed,
        generate(rng) {
          const count = rng.int(3, 10)
          const baseTime = 1_750_000_000_000
          const entries: LedgerEntryRecord[] = []
          const distinctEntries: LedgerEntryRecord[] = []
          for (let i = 0; i < count; i += 1) {
            // Occasionally collide entryId to test conflict preservation without overwrite in flag_human_review mode.
            const collidingId = rng.bool(0.25) && i > 0 ? `entry-${rng.int(1, i)}` : `entry-${i + 1}`
            const baseRecord: Omit<LedgerEntryRecord, 'entryId'> = {
              aggregateId: 'order:o-1',
              amountMinor: rng.bigint(100n, 5_000_000n),
              currency: 'VND',
              hlc: createHlc(baseTime + rng.int(0, 5), rng.pick(DEVICES), rng.int(0, 3)),
              opId: `op-led-${i + 1}`,
              kind: rng.pick(['payment', 'stock_move', 'journal'] as const),
            }
            entries.push({ entryId: collidingId, ...baseRecord })
            distinctEntries.push({ entryId: `entry-${i + 1}`, ...baseRecord })
          }
          const shuffled = rng.shuffle([...entries, entries[0]!])
          const shuffledDistinct = rng.shuffle([...distinctEntries, distinctEntries[0]!])

          const mkAuth = (idx: number): ServerAuthoritativeState => ({
            aggregateId: 'tax:vat-vn',
            version: rng.int(1, 5),
            hlc: createHlc(baseTime + rng.int(0, 3), rng.pick(DEVICES), rng.int(0, 2)),
            values: { vatBps: rng.pick([500, 800, 1000]), rev: idx },
          })

          return {
            entries,
            shuffled,
            distinctEntries,
            shuffledDistinct,
            authA: mkAuth(1),
            authB: mkAuth(2),
            authC: mkAuth(3),
          }
        },
        verify({ entries, shuffled, distinctEntries, shuffledDistinct, authA, authB, authC }) {
          const reviewOpts = { onDuplicateEntryConflict: 'flag_human_review' as const }
          const compOpts = { onDuplicateEntryConflict: 'compensating_entry' as const }
          const fold = (
            list: readonly LedgerEntryRecord[],
            opts: { readonly onDuplicateEntryConflict: 'flag_human_review' | 'compensating_entry' },
          ): AppendOnlyLedgerState =>
            list.reduce((acc, e) => applyAppendOnlyLedgerEntry(acc, e, opts), emptyAppendOnlyLedgerState())

          // 1. Default flag_human_review mode: strictly commutative, associative & idempotent even under colliding entryIds.
          const a = fold(entries.filter((_, i) => i % 3 === 0), reviewOpts)
          const b = fold(entries.filter((_, i) => i % 3 === 1), reviewOpts)
          const c = fold(entries.filter((_, i) => i % 3 === 2), reviewOpts)

          const ledgerProof = verifySemilatticeConvergence(
            (x, y) => mergeAppendOnlyLedgers(x, y, reviewOpts),
            a,
            b,
            c,
          )
          expect(ledgerProof.commutative).toBe(true)
          expect(ledgerProof.associative).toBe(true)
          expect(sha256Canonical(mergeAppendOnlyLedgers(a, a, reviewOpts))).toBe(sha256Canonical(a))

          const fullForward = fold(entries, reviewOpts)
          const fullShuffled = fold(shuffled, reviewOpts)
          expect(sha256Canonical(fullForward)).toBe(ledgerProof.convergedDigest)
          expect(sha256Canonical(fullShuffled)).toBe(ledgerProof.convergedDigest)

          // 2. Compensating-entry mode: strictly commutative, associative & idempotent across distinct entryIds + duplicate replays.
          const ca = fold(distinctEntries.filter((_, i) => i % 3 === 0), compOpts)
          const cb = fold(distinctEntries.filter((_, i) => i % 3 === 1), compOpts)
          const cc = fold(distinctEntries.filter((_, i) => i % 3 === 2), compOpts)
          const compProof = verifySemilatticeConvergence(
            (x, y) => mergeAppendOnlyLedgers(x, y, compOpts),
            ca,
            cb,
            cc,
          )
          expect(compProof.commutative).toBe(true)
          expect(compProof.associative).toBe(true)
          expect(sha256Canonical(fold(shuffledDistinct, compOpts))).toBe(compProof.convergedDigest)

          // 3. Server-authoritative snapshot semilattice convergence.
          const authProof = verifySemilatticeConvergence(mergeServerAuthoritativeStates, authA, authB, authC)
          expect(authProof.commutative).toBe(true)
          expect(authProof.associative).toBe(true)
          expect(sha256Canonical(mergeServerAuthoritativeStates(authA, authA))).toBe(sha256Canonical(authA))
        },
      })
      expect(result.trials).toBe(100)
    })

    it('proves idempotent outbox replay, dropped-ACK deduplication & per-aggregate FIFO across 60 async trials', async () => {
      const entities: readonly SyncEntityKind[] = ['order', 'payment', 'stock_move', 'customer']
      const scope: SyncScope = {
        installationId: 'inst-01',
        houseId: 'house-01',
        principalId: 'user-01',
        deviceId: 'dev-pos-1',
      }

      const result = await runSeededPropertyAsync({
        name: 'sync.outbox.idempotent-replay-and-fifo',
        trials: 60,
        seed: createRng(BASE_SEED).fork('sync-outbox').seed,
        generate(rng) {
          const opCount = rng.int(5, 14)
          const ops = Array.from({ length: opCount }, (_, idx) => ({
            opId: `op-${idx + 1}`,
            entity: rng.pick(entities),
            aggregateId: `agg-${rng.int(1, 3)}`,
            amountMinor: rng.bigint(100n, 500_000n),
            replayCount: rng.int(1, 3),
            dropFirstAck: rng.bool(0.35),
            transientFailOnce: rng.bool(0.25),
          }))
          return { ops }
        },
        async verify({ ops }) {
          const store = new MemorySyncStore()
          const outbox = createWorkspaceOutbox({
            store,
            retryPolicy: { baseDelayMs: 100, multiplier: 2, maxDelayMs: 800, maxRetries: 6 },
          })
          const receiver = createIdempotentSyncReceiver()

          let nowMs = 1_750_000_000_000
          const expectedSeqByOpId = new Map<string, number>()

          for (const op of ops) {
            const input = {
              opId: op.opId,
              scope,
              entity: op.entity,
              aggregateId: op.aggregateId,
              operation: 'append' as const,
              payload: { amountMinor: op.amountMinor, note: op.opId },
            }
            const first = await outbox.enqueue(input, nowMs)
            expect(first.enqueued).toBe(true)
            expect(first.duplicate).toBe(false)
            expectedSeqByOpId.set(op.opId, first.mutation!.seq)

            // Replayed opIds must never enqueue duplicate mutations.
            for (let r = 1; r < op.replayCount; r += 1) {
              const dup = await outbox.enqueue(input, nowMs + r)
              expect(dup.enqueued).toBe(false)
              expect(dup.duplicate).toBe(true)
            }
            nowMs += 10
          }

          // Tampered payload on an existing opId must fail closed.
          const firstOp = ops[0]!
          await expect(
            outbox.enqueue(
              {
                opId: firstOp.opId,
                scope,
                entity: firstOp.entity,
                aggregateId: firstOp.aggregateId,
                operation: 'append',
                payload: { amountMinor: firstOp.amountMinor + 1n, note: firstOp.opId },
              },
              nowMs,
            ),
          ).rejects.toThrow(SyncError)

          // Simulate flaky transport with transient failures AND dropped ACKs after server commit.
          const droppedAckUsed = new Set<string>()
          const transientFailUsed = new Set<string>()
          const opMeta = new Map(ops.map((o) => [o.opId, o]))

          for (let round = 0; round < 20; round += 1) {
            const pendingBefore = await outbox.pending()
            if (pendingBefore.length === 0) break

            await outbox.flush(async (mutation) => {
              const meta = opMeta.get(mutation.opId)!
              if (meta.transientFailOnce && !transientFailUsed.has(mutation.opId)) {
                transientFailUsed.add(mutation.opId)
                return { ok: false, retryable: true, reason: 'simulated_network_timeout' }
              }
              const receipt = receiver.receive(mutation, nowMs + 5)
              if (meta.dropFirstAck && !droppedAckUsed.has(mutation.opId)) {
                droppedAckUsed.add(mutation.opId)
                // Server committed mutation, but client never saw ACK and must retry safely.
                return { ok: false, retryable: true, reason: 'simulated_dropped_ack' }
              }
              return { ok: true, receipt }
            }, nowMs)

            nowMs += 1_000
          }

          expect(await outbox.pending()).toHaveLength(0)
          expect(await outbox.deadLetters()).toHaveLength(0)

          // Exactly-once server application despite duplicate enqueues and dropped ACKs.
          const applied = receiver.appliedMutations()
          expect(applied.length).toBe(ops.length)
          expect(new Set(applied.map((m) => m.opId)).size).toBe(ops.length)

          // Strict per-aggregate FIFO preservation.
          const lastSeqByAgg = new Map<string, number>()
          for (const m of applied) {
            const aggKey = `${m.entity}:${m.aggregateId}`
            const prevSeq = lastSeqByAgg.get(aggKey) ?? 0
            const seq = expectedSeqByOpId.get(m.opId)!
            expect(seq).toBeGreaterThan(prevSeq)
            lastSeqByAgg.set(aggKey, seq)
          }

          // Post-ACK replay returns alreadyAcked=true without creating a pending write.
          const postAck = await outbox.enqueue(
            {
              opId: firstOp.opId,
              scope,
              entity: firstOp.entity,
              aggregateId: firstOp.aggregateId,
              operation: 'append',
              payload: { amountMinor: firstOp.amountMinor, note: firstOp.opId },
            },
            nowMs,
          )
          expect(postAck.enqueued).toBe(false)
          expect(postAck.duplicate).toBe(true)
          expect(postAck.alreadyAcked).toBe(true)
        },
      })
      expect(result.trials).toBe(60)
    })
  })

  describe('5. ai-billing/wallet.ts: BigInt conservation & zero-overdraft wall (500-step sequence + 100 trials)', () => {
    type WalletCmd =
      | { readonly kind: 'topUp'; readonly eventId: string; readonly amount: bigint }
      | { readonly kind: 'replayTopUp'; readonly indexOffset: number; readonly tamperAmount: boolean }
      | { readonly kind: 'reserve'; readonly reserveId: string; readonly estimate: bigint }
      | { readonly kind: 'settle'; readonly activeIndex: number; readonly ratioPct: number }
      | { readonly kind: 'release'; readonly activeIndex: number }

    function generateWalletCommands(rng: SeededRng, stepCount: number): readonly WalletCmd[] {
      const cmds: WalletCmd[] = []
      let topUpSeq = 0
      let reserveSeq = 0

      for (let i = 0; i < stepCount; i += 1) {
        const roll = i === 0 ? 0 : rng.int(0, 99)
        if (roll < 24) {
          topUpSeq += 1
          cmds.push({
            kind: 'topUp',
            eventId: `evt_${topUpSeq}`,
            amount: rng.bigint(10_000n, 5_000_000n),
          })
        } else if (roll < 36) {
          cmds.push({
            kind: 'replayTopUp',
            indexOffset: rng.int(0, Math.max(0, topUpSeq - 1)),
            tamperAmount: rng.bool(0.2),
          })
        } else if (roll < 68) {
          reserveSeq += 1
          // Mix affordable requests and large overdraft probes to hammer the HTTP 402 wall.
          const estimate = rng.bool(0.25)
            ? rng.bigint(2_000_000n, 20_000_000n)
            : rng.bigint(1_000n, 1_500_000n)
          cmds.push({
            kind: 'reserve',
            reserveId: `res_${reserveSeq}`,
            estimate,
          })
        } else if (roll < 88) {
          // 0%..130% of estimate exercises under-use refund, exact settle, in-balance overage, and 402 overage refusal.
          cmds.push({
            kind: 'settle',
            activeIndex: rng.int(0, 1000),
            ratioPct: rng.int(0, 130),
          })
        } else {
          cmds.push({
            kind: 'release',
            activeIndex: rng.int(0, 1000),
          })
        }
      }
      return cmds
    }

    function executeWalletCommands(
      commands: readonly WalletCmd[],
      config: {
        readonly autoTopUpThresholdMicroUsd: bigint | null
        readonly autoTopUpAmountMicroUsd: bigint | null
        readonly maxSingleRequestMicroUsd?: bigint | null
      },
    ): {
      readonly executedSteps: number
      readonly idempotentReplays: number
      readonly overdraftRefusals: number
    } {
      const clientId = 'client-wallet-01'
      let state: BillingLedgerState = registerClientAccount(emptyBillingLedger(), clientId, {
        mode: 'prepaid_wallet',
        autoTopUpThresholdMicroUsd: config.autoTopUpThresholdMicroUsd,
        autoTopUpAmountMicroUsd: config.autoTopUpAmountMicroUsd,
        maxSingleRequestMicroUsd: config.maxSingleRequestMicroUsd ?? null,
      })

      // Independent shadow accounting ledger to cross-check BigInt conservation at every step.
      let shadowTopUps = 0n
      let shadowSettled = 0n
      const activeReserves: { readonly reserveId: string; readonly estimate: bigint }[] = []
      const seenTopUps: { readonly eventId: string; readonly amount: bigint }[] = []

      let nowMs = Date.UTC(2026, 6, 15, 0, 0, 0)
      let idempotentReplays = 0
      let overdraftRefusals = 0

      for (let step = 0; step < commands.length; step += 1) {
        nowMs += 1_000
        const cmd = commands[step]!

        if (cmd.kind === 'topUp') {
          const res = topUpPrepaidWallet(state, {
            clientId,
            stripeEventId: cmd.eventId,
            amountMicroUsd: cmd.amount,
            creditedAtMs: nowMs,
          })
          expect(res.idempotentReplay).toBe(false)
          state = res.state
          shadowTopUps += cmd.amount
          seenTopUps.push({ eventId: cmd.eventId, amount: cmd.amount })
        } else if (cmd.kind === 'replayTopUp') {
          if (seenTopUps.length > 0) {
            const target = seenTopUps[cmd.indexOffset % seenTopUps.length]!
            if (cmd.tamperAmount) {
              let conflictCode: string | null = null
              try {
                topUpPrepaidWallet(state, {
                  clientId,
                  stripeEventId: target.eventId,
                  amountMicroUsd: target.amount + 1n,
                  creditedAtMs: nowMs,
                })
              } catch (err: unknown) {
                if (err instanceof AiBillingError) conflictCode = err.code
              }
              expect(conflictCode).toBe('TOPUP_EVENT_CONFLICT')
            } else {
              const beforeAvail = state.accounts[clientId]!.availableMicroUsd
              const replay = topUpPrepaidWallet(state, {
                clientId,
                stripeEventId: target.eventId,
                amountMicroUsd: target.amount,
                creditedAtMs: nowMs,
              })
              expect(replay.idempotentReplay).toBe(true)
              expect(replay.availableMicroUsd).toBe(beforeAvail)
              state = replay.state
              idempotentReplays += 1
            }
          }
        } else if (cmd.kind === 'reserve') {
          const beforeAvail = state.accounts[clientId]!.availableMicroUsd
          const res = authorizeReserve(state, {
            clientId,
            reserveId: cmd.reserveId,
            model: 'chat-standard',
            estimatedCostMicroUsd: cmd.estimate,
            nowMs,
          })
          const exceedsPerRequest =
            config.maxSingleRequestMicroUsd !== undefined &&
            config.maxSingleRequestMicroUsd !== null &&
            cmd.estimate > config.maxSingleRequestMicroUsd
          if (exceedsPerRequest || beforeAvail < cmd.estimate) {
            expect(res.ok).toBe(false)
            if (!res.ok) {
              expect(res.httpStatus).toBe(402)
              expect(res.code).toBe('PAYMENT_REQUIRED_INSUFFICIENT_FUNDS')
            }
            overdraftRefusals += 1
          } else {
            expect(res.ok).toBe(true)
            state = res.state
            activeReserves.push({ reserveId: cmd.reserveId, estimate: cmd.estimate })
          }
        } else if (cmd.kind === 'settle') {
          if (activeReserves.length > 0) {
            const idx = cmd.activeIndex % activeReserves.length
            const picked = activeReserves[idx]!
            const actualCost = (picked.estimate * BigInt(cmd.ratioPct)) / 100n
            const overage = actualCost > picked.estimate ? actualCost - picked.estimate : 0n
            const avail = state.accounts[clientId]!.availableMicroUsd

            if (overage > avail) {
              let errCode: string | null = null
              try {
                settleUsage(state, {
                  clientId,
                  reserveId: picked.reserveId,
                  actualCostMicroUsd: actualCost,
                  settledAtMs: nowMs,
                })
              } catch (err: unknown) {
                if (err instanceof AiBillingError) errCode = err.code
              }
              expect(errCode).toBe('PAYMENT_REQUIRED_INSUFFICIENT_FUNDS')
              overdraftRefusals += 1
            } else {
              const settled = settleUsage(state, {
                clientId,
                reserveId: picked.reserveId,
                actualCostMicroUsd: actualCost,
                settledAtMs: nowMs,
              })
              state = settled.state
              shadowSettled += actualCost
              activeReserves.splice(idx, 1)
            }
          }
        } else if (cmd.kind === 'release') {
          if (activeReserves.length > 0) {
            const idx = cmd.activeIndex % activeReserves.length
            const picked = activeReserves[idx]!
            const released = releaseReserve(state, {
              clientId,
              reserveId: picked.reserveId,
              releasedAtMs: nowMs,
            })
            expect(released.releasedMicroUsd).toBe(picked.estimate)
            state = released.state
            activeReserves.splice(idx, 1)
          }
        }

        // Core invariants verified after EVERY SINGLE STEP:
        const account = state.accounts[clientId]!
        const shadowActive = sumBigInt(activeReserves.map((r) => r.estimate))
        const expectedAvailable = shadowTopUps - shadowSettled - shadowActive

        expect(account.availableMicroUsd).toBeGreaterThanOrEqual(0n)
        expect(account.availableMicroUsd).toBe(expectedAvailable)

        const proof = verifyWalletConservation(account)
        expect(proof.ok).toBe(true)
        expect(proof.sumTopUpsMicroUsd).toBe(shadowTopUps)
        expect(proof.sumSettledMicroUsd).toBe(shadowSettled)
        expect(proof.sumActiveReservesMicroUsd).toBe(shadowActive)
        expect(proof.expectedAvailableMicroUsd).toBe(account.availableMicroUsd)

        const autoTrigger = evaluateAutoTopUp(account)
        if (config.autoTopUpThresholdMicroUsd !== null) {
          expect(autoTrigger.triggered).toBe(account.availableMicroUsd <= config.autoTopUpThresholdMicroUsd)
        }
      }

      return { executedSteps: commands.length, idempotentReplays, overdraftRefusals }
    }

    it('holds availableMicroUsd >= 0n and exact BigInt conservation across a 500-step interleaved command sequence', () => {
      let summary = { executedSteps: 0, idempotentReplays: 0, overdraftRefusals: 0 }
      runSeededProperty({
        name: 'ai-billing.wallet.500-step-sequence',
        trials: 1,
        seed: createRng(BASE_SEED).fork('ai-wallet-500-step').seed,
        generate: (rng) => generateWalletCommands(rng, 500),
        verify(commands) {
          summary = executeWalletCommands(commands, {
            autoTopUpThresholdMicroUsd: 500_000n,
            autoTopUpAmountMicroUsd: 2_000_000n,
            maxSingleRequestMicroUsd: 10_000_000n,
          })
          expect(summary.executedSteps).toBe(500)
          expect(summary.idempotentReplays).toBeGreaterThan(0)
          expect(summary.overdraftRefusals).toBeGreaterThan(0)
        },
      })
    })

    it('holds wallet conservation across 100 independent seeded multi-step trials with random configs', () => {
      const result = runSeededProperty({
        name: 'ai-billing.wallet.multi-trial-conservation',
        trials: 100,
        seed: createRng(BASE_SEED).fork('ai-wallet-100-trials').seed,
        generate(rng) {
          const hasAutoTopUp = rng.bool(0.6)
          const hasPerRequestCap = rng.bool(0.5)
          return {
            config: {
              autoTopUpThresholdMicroUsd: hasAutoTopUp ? rng.bigint(0n, 1_000_000n) : null,
              autoTopUpAmountMicroUsd: hasAutoTopUp ? rng.bigint(500_000n, 5_000_000n) : null,
              maxSingleRequestMicroUsd: hasPerRequestCap ? rng.bigint(250_000n, 5_000_000n) : null,
            },
            commands: generateWalletCommands(rng, rng.int(12, 25)),
          }
        },
        verify({ config, commands }) {
          executeWalletCommands(commands, config)
        },
      })
      expect(result.trials).toBe(100)
    })
  })

  describe('6. Planted-bug meta-check: property harness catches 1-minor-unit rounding leak immediately', () => {
    it('fails immediately on a deliberate 1-minor-unit rounding leak, reports DST_SEED, and shrinks counterexample', () => {
      // Deliberately buggy discount allocator that drops 1 minor unit whenever discount > 0n.
      function leakyAllocateDiscount(discount: bigint, weights: readonly bigint[]): bigint[] {
        const clean = allocateDiscount(discount, [...weights])
        if (discount > 0n) {
          const nonZeroIdx = clean.findIndex((share) => share > 0n)
          if (nonZeroIdx >= 0) {
            clean[nonZeroIdx] = clean[nonZeroIdx]! - 1n
          }
        }
        return clean
      }

      const fixedSeed = 0x13572468
      let caught: PropertyFailureError | null = null
      try {
        runSeededProperty({
          name: 'meta-check.planted-1-minor-unit-leak',
          trials: 500,
          seed: fixedSeed,
          generate(rng) {
            const count = rng.int(3, 25)
            const weights = Array.from({ length: count }, () => rng.bigint(10n, 10_000n))
            const subtotal = sumBigInt(weights)
            const discount = rng.bigint(1n, subtotal)
            return { weights, discount }
          },
          verify({ weights, discount }) {
            const allocated = leakyAllocateDiscount(discount, weights)
            const totalAllocated = sumBigInt(allocated)
            if (totalAllocated !== discount) {
              throw new Error(`1-minor-unit rounding leak: expected ${discount}n, got ${totalAllocated}n`)
            }
          },
          *shrink({ weights, discount }) {
            if (weights.length > 1) {
              const half = weights.slice(0, Math.max(1, Math.floor(weights.length / 2)))
              const subHalf = sumBigInt(half)
              yield { weights: half, discount: discount > subHalf ? subHalf : discount }
              const minusOne = weights.slice(0, weights.length - 1)
              const subMinusOne = sumBigInt(minusOne)
              yield { weights: minusOne, discount: discount > subMinusOne ? subMinusOne : discount }
            }
            if (discount > 1n) {
              yield { weights, discount: 1n }
            }
          },
        })
      } catch (err: unknown) {
        if (err instanceof PropertyFailureError) {
          caught = err
        } else {
          throw err
        }
      }

      expect(caught).toBeInstanceOf(PropertyFailureError)
      expect(caught!.seed).toBe(fixedSeed)
      expect(caught!.trial).toBe(0)
      expect(caught!.message).toContain(`DST_SEED=${fixedSeed}`)
      expect(caught!.message).toContain('1-minor-unit rounding leak')

      const original = caught!.originalCase as { readonly weights: readonly bigint[]; readonly discount: bigint }
      const minimal = caught!.minimalCase as { readonly weights: readonly bigint[]; readonly discount: bigint }
      expect(minimal.weights.length).toBeLessThanOrEqual(original.weights.length)
      expect(minimal.weights.length).toBe(1)
      expect(minimal.discount).toBe(1n)
    })

    it('shrinks a 32-command sequence containing a planted fault down to the single offending command', () => {
      const sequence = Array.from({ length: 32 }, (_, idx) => ({
        step: idx,
        leakMinor: idx === 19 ? 1n : 0n,
      }))
      const shrunk = shrinkSequence(sequence, (candidate) =>
        candidate.some((cmd) => cmd.leakMinor > 0n),
      )
      expect(shrunk).toEqual([{ step: 19, leakMinor: 1n }])
    })
  })
})
