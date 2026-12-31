// Unit and planted-fault tests for bank statement feed hardening harvested into live bos/workspace/src/bank/
// covering ROW-105: strict DD/MM/YYYY Vietnamese CSV parsing, idempotent ingestion, ENTRY_TAMPERING_CONFLICT,
// BigInt balance conservation checks, and exact order payment auto-matching with exception queue.
import { describe, expect, it } from 'vitest'
import {
  BankFeedError,
  parseBankFeedCsv,
  parseDirection,
  parseStatementDate,
  parseStrictPositiveMinorAmount,
} from '../workspace/src/bank/csv.ts'
import {
  assertBalanceConservation,
  assertNoFeedTampering,
  checkBalanceConservation,
  emptyBankFeedState,
  extractReferenceCodes,
  importBankFeedCsv,
  importBankFeedJson,
  parseBankFeedJson,
  reconcileBankFeedEntries,
  verifyReconcileConservation,
  type ReconcileOrderInput,
} from '../workspace/src/bank/feed.ts'

const IMPORT_TS = '2026-12-29T08:00:00Z'
const RECON_TS = '2026-12-29T08:15:00Z'

describe('bank feed hardening: ROW-105 structured CSV/JSON statement parsing & validation', () => {
  it('parses UTF-8 BOM CSV with quoted commas, Vietnamese DD/MM/YYYY and ISO dates, and VND thousand separators', () => {
    const csv = [
      '\uFEFFso_tai_khoan,bank_code,ngay_hach_toan,so_tham_chieu,ghi_co,ghi_no,loai_tien,noi_dung,ten_doi_tac',
      'acct-bank-a-01,bank_a,29/12/2026,FT26363001,"1,250,000","",VND,"Thanh toan don hang, ORD-2026-0042","Cửa Hàng Mẫu Ánh Dương"',
      'acct-bank-a-01,bank_a,2026-12-29,FT26363002,"2.500.000","",VND,"Chuyen khoan ord-2026-0043","Sample Retail Shop"',
      'acct-bank-a-01,bank_a,29/12/2026,FT26363003,"","350,000",VND,"Phi giao dich ngan hang","bank_a"',
    ].join('\r\n')

    const entries = parseBankFeedCsv(csv, { importedAtIso: IMPORT_TS })
    expect(entries).toHaveLength(3)
    expect(entries[0]).toMatchObject({
      accountId: 'acct-bank-a-01',
      bankCode: 'bank_a',
      bookingDate: '2026-12-29',
      referenceId: 'FT26363001',
      direction: 'credit',
      amountMinor: 1_250_000n,
      currency: 'VND',
      memo: 'Thanh toan don hang, ORD-2026-0042',
    })
    expect(entries[1]).toMatchObject({
      bookingDate: '2026-12-29',
      referenceId: 'FT26363002',
      direction: 'credit',
      amountMinor: 2_500_000n,
    })
    expect(entries[2]).toMatchObject({
      referenceId: 'FT26363003',
      direction: 'debit',
      amountMinor: 350_000n,
    })
  })

  it('parses structured JSON statement envelopes and supports overlapping daily re-imports idempotently', () => {
    const day1Json = JSON.stringify({
      accountId: 'acct-bank-b-02',
      bankCode: 'bank_b',
      currency: 'VND',
      entries: [
        {
          bookingDate: '28/12/2026',
          referenceId: 'REF-1001',
          direction: 'credit',
          amount: '1.800.000',
          memo: 'Thanh toan ORD-2026-0100',
        },
        {
          bookingDate: '29/12/2026',
          referenceId: 'REF-1002',
          direction: 'debit',
          amount: 50_000,
          memo: 'Bank transfer fee',
        },
      ],
    })

    const first = importBankFeedJson(emptyBankFeedState(), day1Json, { importedAtIso: IMPORT_TS })
    expect(first.addedCount).toBe(2)
    expect(first.duplicateSkippedCount).toBe(0)

    // Day 2 export overlaps with REF-1002 and adds REF-1003.
    const day2Json = {
      accountId: 'acct-bank-b-02',
      bankCode: 'bank_b',
      currency: 'VND',
      entries: [
        {
          bookingDate: '2026-12-29',
          referenceId: 'REF-1002',
          direction: 'debit',
          amount: '50,000',
          memo: 'Bank transfer fee',
        },
        {
          bookingDate: '2026-12-29',
          referenceId: 'REF-1003',
          direction: 'credit',
          amount: 950_000n,
          memo: 'Payment ORD-2026-0101',
        },
      ],
    }

    const second = importBankFeedJson(first.state, day2Json, { importedAtIso: '2026-12-29T09:00:00Z' })
    expect(second.addedCount).toBe(1)
    expect(second.duplicateSkippedCount).toBe(1)
    expect(second.state.entries).toHaveLength(3)
  })

  it('normalizes Vietnamese and English credit/debit direction tokens', () => {
    expect(parseDirection('Ghi Có')).toBe('credit')
    expect(parseDirection('Ghi Nợ')).toBe('debit')
    expect(parseDirection('CRDT')).toBe('credit')
    expect(parseDirection('DBIT')).toBe('debit')
    expect(() => parseDirection('sideways')).toThrowError(BankFeedError)
  })

  it('fails closed on malformed/ambiguous amounts, impossible DD/MM/YYYY dates, dual credit+debit rows, and unclosed quotes', () => {
    const ambiguousCases = ['1,250.00', '1.250,50', '12.50', '1,25', '1.250.00']
    for (const bad of ambiguousCases) {
      try {
        parseStrictPositiveMinorAmount(bad)
        expect.unreachable(`expected AMBIGUOUS_AMOUNT for ${bad}`)
      } catch (err) {
        expect(err).toBeInstanceOf(BankFeedError)
        expect((err as BankFeedError).code).toBe('AMBIGUOUS_AMOUNT')
      }
    }

    const invalidAmounts: unknown[] = ['-50000', '0', '', '1200k', 0, -100, 12.5, Number.NaN, Number.POSITIVE_INFINITY, 0n, -5n]
    for (const bad of invalidAmounts) {
      try {
        parseStrictPositiveMinorAmount(bad)
        expect.unreachable(`expected INVALID_AMOUNT for ${String(bad)}`)
      } catch (err) {
        expect(err).toBeInstanceOf(BankFeedError)
        expect((err as BankFeedError).code).toBe('INVALID_AMOUNT')
      }
    }

    expect(parseStatementDate('29/02/2028 14:30:00')).toBe('2028-02-29')
    expect(() => parseStatementDate('31/02/2026')).toThrowError(BankFeedError)
    expect(() => parseStatementDate('29/02/2026')).toThrowError(BankFeedError)
    expect(() => parseStatementDate('2026-13-01')).toThrowError(BankFeedError)
    expect(() => parseStatementDate('12-29-2026')).toThrowError(BankFeedError)

    // Both credit and debit populated in same row -> INVALID_AMOUNT
    expect(() =>
      parseBankFeedCsv(
        'account_id,booking_date,reference_id,credit,debit,memo\nacct-1,2026-12-29,R1,100000,50000,bad row',
        { importedAtIso: IMPORT_TS },
      ),
    ).toThrowError(BankFeedError)

    // Unclosed quote in CSV -> INVALID_CSV
    expect(() =>
      parseBankFeedCsv(
        'account_id,booking_date,reference_id,direction,amount,memo\nacct-1,2026-12-29,R1,credit,100000,"unterminated',
        { importedAtIso: IMPORT_TS },
      ),
    ).toThrowError(BankFeedError)

    // Invalid JSON -> INVALID_JSON
    expect(() => parseBankFeedJson('{broken', { importedAtIso: IMPORT_TS })).toThrowError(BankFeedError)
  })

  it('flags amount, direction, date, or currency tampering on an existing (accountId, referenceId) as ENTRY_TAMPERING_CONFLICT', () => {
    const base = importBankFeedJson(
      emptyBankFeedState(),
      [
        {
          accountId: 'acct-bank-a-01',
          bookingDate: '2026-12-29',
          referenceId: 'FT-9001',
          direction: 'credit',
          amount: 1_000_000n,
          currency: 'VND',
          memo: 'ORD-2026-0001',
        },
      ],
      { importedAtIso: IMPORT_TS },
    ).state

    const tamperedVariants = [
      { bookingDate: '2026-12-29', direction: 'credit', amount: 1_000_001n, currency: 'VND' },
      { bookingDate: '2026-12-29', direction: 'debit', amount: 1_000_000n, currency: 'VND' },
      { bookingDate: '2026-12-28', direction: 'credit', amount: 1_000_000n, currency: 'VND' },
      { bookingDate: '2026-12-29', direction: 'credit', amount: 1_000_000n, currency: 'USD' },
    ] as const

    for (const variant of tamperedVariants) {
      try {
        importBankFeedJson(
          base,
          [
            {
              accountId: 'acct-bank-a-01',
              referenceId: 'FT-9001',
              memo: 'ORD-2026-0001',
              ...variant,
            },
          ],
          { importedAtIso: '2026-12-29T10:00:00Z' },
        )
        expect.unreachable('must reject tampered statement entry')
      } catch (err) {
        expect(err).toBeInstanceOf(BankFeedError)
        expect((err as BankFeedError).code).toBe('ENTRY_TAMPERING_CONFLICT')
      }
    }
  })

  it('guards live webhook FedLine deliveries against persisted and intra-batch mark tampering with ENTRY_TAMPERING_CONFLICT', () => {
    const persisted = [
      { id: 'e1', on: '2026-12-29', cents: 1_250_000, words: 'ORD-2026-0042', mark: 'FT-LIVE-1' },
    ]

    // Exact replay is permitted
    expect(() =>
      assertNoFeedTampering(
        [{ mark: 'FT-LIVE-1', on: '2026-12-29', cents: 1_250_000, words: 'ORD-2026-0042' }],
        persisted,
      ),
    ).not.toThrow()

    // Mutated amount on persisted mark -> ENTRY_TAMPERING_CONFLICT
    try {
      assertNoFeedTampering(
        [{ mark: 'FT-LIVE-1', on: '2026-12-29', cents: 1_249_999, words: 'ORD-2026-0042' }],
        persisted,
      )
      expect.unreachable('must reject mutated live webhook mark')
    } catch (err) {
      expect(err).toBeInstanceOf(BankFeedError)
      expect((err as BankFeedError).code).toBe('ENTRY_TAMPERING_CONFLICT')
    }

    // Intra-batch conflicting mark -> ENTRY_TAMPERING_CONFLICT
    try {
      assertNoFeedTampering(
        [
          { mark: 'FT-BATCH-2', on: '2026-12-29', cents: 500_000, words: 'A' },
          { mark: 'FT-BATCH-2', on: '2026-12-29', cents: 600_000, words: 'A' },
        ],
        [],
      )
      expect.unreachable('must reject intra-batch conflicting mark')
    } catch (err) {
      expect(err).toBeInstanceOf(BankFeedError)
      expect((err as BankFeedError).code).toBe('ENTRY_TAMPERING_CONFLICT')
    }
  })
})

describe('bank feed hardening: BigInt balance conservation checks', () => {
  it('proves exact BigInt statement opening + credits - debits === closing even above Number.MAX_SAFE_INTEGER', () => {
    const hugeOpening = 9_007_199_254_740_995n
    const entries = parseBankFeedJson(
      [
        { accountId: 'acct-1', bookingDate: '29/12/2026', referenceId: 'B1', direction: 'credit', amount: 1_500_000_000_001n },
        { accountId: 'acct-1', bookingDate: '29/12/2026', referenceId: 'B2', direction: 'debit', amount: 500_000_000_000n },
      ],
      { importedAtIso: IMPORT_TS },
    )

    const exactClosing = hugeOpening + 1_000_000_000_001n
    const ok = assertBalanceConservation({
      openingMinor: hugeOpening,
      closingMinor: exactClosing,
      entries,
    })
    expect(ok).toEqual({
      conserved: true,
      openingMinor: hugeOpening,
      totalCreditMinor: 1_500_000_000_001n,
      totalDebitMinor: 500_000_000_000n,
      netMovementMinor: 1_000_000_000_001n,
      expectedClosingMinor: exactClosing,
      actualClosingMinor: exactClosing,
      deltaMinor: 0n,
    })

    // 1-minor-unit drift fails closed with exact BigInt delta
    const drifted = checkBalanceConservation({
      openingMinor: hugeOpening,
      closingMinor: exactClosing - 1n,
      entries,
    })
    expect(drifted.conserved).toBe(false)
    expect(drifted.deltaMinor).toBe(-1n)

    try {
      assertBalanceConservation({
        openingMinor: hugeOpening,
        closingMinor: exactClosing + 1n,
        entries,
      })
      expect.unreachable('must reject non-conserved closing balance')
    } catch (err) {
      expect(err).toBeInstanceOf(BankFeedError)
      expect((err as BankFeedError).code).toBe('BALANCE_CONSERVATION_ERROR')
    }
  })
})

describe('bank feed hardening: ROW-105 order payment auto-matching, exception queue & conservation proof', () => {
  const orders: ReconcileOrderInput[] = [
    { orderId: 'o-42', orderCode: 'ORD-2026-0042', expectedMinor: 1_250_000n, currency: 'VND', status: 'open', customerName: 'Sample Retail Shop' },
    { orderId: 'o-43', orderCode: 'ORD-2026-0043', expectedMinor: 2_000_000n, currency: 'VND', status: 'open', customerName: 'Cửa Hàng Mẫu Ánh Dương' },
    { orderId: 'o-44', orderCode: 'ORD-2026-0044', expectedMinor: 800_000n, currency: 'VND', status: 'open' },
    { orderId: 'o-45', orderCode: 'ORD-2026-0045', expectedMinor: 500_000n, currency: 'VND', status: 'open' },
    { orderId: 'o-46', orderCode: 'ORD-2026-0046', expectedMinor: 500_000n, currency: 'VND', status: 'open' },
    { orderId: 'o-settled', orderCode: 'ORD-2026-0010', expectedMinor: 600_000n, currency: 'VND', status: 'settled' },
    { orderId: 'o-cancel', orderCode: 'ORD-2026-0011', expectedMinor: 400_000n, currency: 'VND', status: 'cancelled' },
  ]

  it('classifies exact matches, under/overpayments, ambiguous/unmatched credits, duplicates, and debits while conserving totals', () => {
    const entries = parseBankFeedJson(
      {
        accountId: 'acct-bank-a-01',
        bankCode: 'bank_a',
        currency: 'VND',
        entries: [
          // 1. Exact match (case-insensitive memo) -> matched_exact (autoMarkPaid: true)
          { bookingDate: '2026-12-29', referenceId: 'R-EXACT', direction: 'credit', amount: 1_250_000n, memo: 'KH chuyen khoan ord-2026-0042 cam on' },
          // 2. Underpayment on ORD-2026-0043 (-200,000) -> amount_mismatch (autoMarkPaid: false)
          { bookingDate: '2026-12-29', referenceId: 'R-UNDER', direction: 'credit', amount: 1_800_000n, memo: 'Thanh toan ORD-2026-0043' },
          // 3. Overpayment on ORD-2026-0044 (+50,000) -> amount_mismatch (autoMarkPaid: false)
          { bookingDate: '2026-12-29', referenceId: 'R-OVER', direction: 'credit', amount: 850_000n, memo: 'CK ORD-2026-0044 du' },
          // 4. Missing reference code where TWO open orders (o-45, o-46) share exact 500,000 amount -> unmatched_review (NEVER guesses!)
          { bookingDate: '2026-12-29', referenceId: 'R-AMBIG-AMT', direction: 'credit', amount: 500_000n, memo: 'Chuyen khoan mua hang' },
          // 5. Memo references TWO order codes -> unmatched_review
          { bookingDate: '2026-12-29', referenceId: 'R-AMBIG-REF', direction: 'credit', amount: 1_000_000n, memo: 'Thanh toan ORD-2026-0045 va ORD-2026-0046' },
          // 6. Payment for pre-settled order ORD-2026-0010 -> duplicate_payment_review
          { bookingDate: '2026-12-29', referenceId: 'R-DUP-PRE', direction: 'credit', amount: 600_000n, memo: 'Thanh toan lai ORD-2026-0010' },
          // 7. Second payment in SAME batch for ORD-2026-0042 (already matched above!) -> duplicate_payment_review (never double-settles!)
          { bookingDate: '2026-12-29', referenceId: 'R-DUP-SAME', direction: 'credit', amount: 1_250_000n, memo: 'Chuyen nham lan 2 ORD-2026-0042' },
          // 8. Payment referencing a cancelled order -> unmatched_review
          { bookingDate: '2026-12-29', referenceId: 'R-CANCEL', direction: 'credit', amount: 400_000n, memo: 'ORD-2026-0011' },
          // 9. Outbound debit -> ignored_debit
          { bookingDate: '2026-12-29', referenceId: 'R-DEBIT', direction: 'debit', amount: 300_000n, memo: 'Supplier payout' },
        ],
      },
      { importedAtIso: IMPORT_TS },
    )

    const report = reconcileBankFeedEntries({
      entries,
      orders,
      reconciledAtIso: RECON_TS,
    })

    const byRef = new Map(report.items.map((item) => [item.entry.referenceId, item]))

    expect(byRef.get('R-EXACT')).toMatchObject({
      outcome: 'matched_exact',
      matchedOrderId: 'o-42',
      deltaMinor: 0n,
      autoMarkPaid: true,
    })
    expect(byRef.get('R-UNDER')).toMatchObject({
      outcome: 'amount_mismatch',
      matchedOrderId: 'o-43',
      deltaMinor: -200_000n,
      autoMarkPaid: false,
    })
    expect(byRef.get('R-OVER')).toMatchObject({
      outcome: 'amount_mismatch',
      matchedOrderId: 'o-44',
      deltaMinor: 50_000n,
      autoMarkPaid: false,
    })
    expect(byRef.get('R-AMBIG-AMT')).toMatchObject({
      outcome: 'unmatched_review',
      matchedOrderId: null,
      candidateOrderIds: ['o-45', 'o-46'],
      autoMarkPaid: false,
    })
    expect(byRef.get('R-AMBIG-REF')).toMatchObject({
      outcome: 'unmatched_review',
      matchedOrderId: null,
      candidateOrderIds: ['o-45', 'o-46'],
      autoMarkPaid: false,
    })
    expect(byRef.get('R-DUP-PRE')).toMatchObject({
      outcome: 'duplicate_payment_review',
      matchedOrderId: 'o-settled',
      autoMarkPaid: false,
    })
    expect(byRef.get('R-DUP-SAME')).toMatchObject({
      outcome: 'duplicate_payment_review',
      matchedOrderId: 'o-42',
      autoMarkPaid: false,
    })
    expect(byRef.get('R-CANCEL')).toMatchObject({
      outcome: 'unmatched_review',
      matchedOrderId: 'o-cancel',
      autoMarkPaid: false,
    })
    expect(byRef.get('R-DEBIT')).toMatchObject({
      outcome: 'ignored_debit',
      creditMinor: 0n,
      autoMarkPaid: false,
    })

    // Exact summary count & integer credit-sum conservation proof invariants:
    const s = report.summary
    expect(s.totalEntries).toBe(9)
    expect(s.matchedExact).toBe(1)
    expect(s.amountMismatch).toBe(2)
    expect(s.unmatchedReview).toBe(3)
    expect(s.duplicateReview).toBe(2)
    expect(s.ignoredDebit).toBe(1)
    expect(s.matchedExact + s.amountMismatch + s.unmatchedReview + s.duplicateReview + s.ignoredDebit).toBe(
      s.totalEntries,
    )

    expect(s.totalCreditMinor).toBe(7_650_000n)
    expect(s.matchedCreditMinor + s.mismatchCreditMinor + s.unmatchedCreditMinor + s.duplicateCreditMinor).toBe(
      s.totalCreditMinor,
    )
    expect(s.totalDebitMinor).toBe(300_000n)
    expect(report.matchedPayments).toHaveLength(1)
    expect(report.exceptionQueue).toHaveLength(7)
    expect(report.exceptionQueue.every((item) => item.autoMarkPaid === false)).toBe(true)
    expect(verifyReconcileConservation(report)).toBe(true)
  })

  it('enforces word-bounded token extraction so prefix order codes never false-match longer codes', () => {
    expect(extractReferenceCodes('Payment for ORD-2026-0042 and INV-99')).toEqual(['ORD-2026-0042', 'INV-99'])

    const entries = parseBankFeedJson(
      [
        {
          accountId: 'acct-bank-a-01',
          bookingDate: '2026-12-29',
          referenceId: 'R-WORD-BOUND',
          direction: 'credit',
          amount: 1_250_000n,
          currency: 'VND',
          memo: 'Chuyen khoan ORD-2026-00420',
        },
      ],
      { importedAtIso: IMPORT_TS },
    )

    const report = reconcileBankFeedEntries({
      entries,
      orders: [
        { orderId: 'o-42', orderCode: 'ORD-2026-0042', expectedMinor: 1_250_000n, currency: 'VND', status: 'open' },
      ],
      reconciledAtIso: RECON_TS,
    })

    // ORD-2026-00420 MUST NOT false-match ORD-2026-0042!
    expect(report.items[0]!.outcome).toBe('unmatched_review')
    expect(report.items[0]!.autoMarkPaid).toBe(false)
    expect(report.items[0]!.extractedCodes).toEqual(['ORD-2026-00420'])
  })
})

describe('bank feed hardening: planted-fault verification checks', () => {
  it('planted fault 1: 1-VND underpayment is NEVER auto-marked paid and exposes exact -1n delta', () => {
    const entries = parseBankFeedJson(
      [
        {
          accountId: 'acct-bank-a-01',
          bookingDate: '2026-12-29',
          referenceId: 'R-PF-UNDER-1',
          direction: 'credit',
          amount: 1_249_999n,
          currency: 'VND',
          memo: 'ORD-2026-0042',
        },
      ],
      { importedAtIso: IMPORT_TS },
    )

    const report = reconcileBankFeedEntries({
      entries,
      orders: [
        { orderId: 'o-42', orderCode: 'ORD-2026-0042', expectedMinor: 1_250_000n, currency: 'VND', status: 'open' },
      ],
      reconciledAtIso: RECON_TS,
    })

    expect(report.matchedPayments).toHaveLength(0)
    expect(report.items[0]!.outcome).toBe('amount_mismatch')
    expect(report.items[0]!.autoMarkPaid).toBe(false)
    expect(report.items[0]!.deltaMinor).toBe(-1n)
  })

  it('planted fault 2: replayed daily statement with silently reduced credit amount fails closed and preserves ledger', () => {
    const original = importBankFeedCsv(
      emptyBankFeedState(),
      [
        'account_id,booking_date,reference_id,direction,amount,currency,memo',
        'acct-bank-a-01,29/12/2026,FT-PF-88,credit,"5,000,000",VND,"ORD-2026-0088"',
      ].join('\n'),
      { importedAtIso: IMPORT_TS },
    ).state

    // Planted fault: tampered re-export changes 5,000,000 to 500,000 under the same referenceId.
    let errorCode: string | null = null
    try {
      importBankFeedCsv(
        original,
        [
          'account_id,booking_date,reference_id,direction,amount,currency,memo',
          'acct-bank-a-01,29/12/2026,FT-PF-88,credit,"500,000",VND,"ORD-2026-0088"',
        ].join('\n'),
        { importedAtIso: '2026-12-29T10:00:00Z' },
      )
    } catch (err) {
      if (err instanceof BankFeedError) errorCode = err.code
    }

    expect(errorCode).toBe('ENTRY_TAMPERING_CONFLICT')
    expect(original.entries[0]!.amountMinor).toBe(5_000_000n)
  })
})
