// origin: siso build. Catalogue of planted money faults that our test suite must catch. Each entry is an exact [id, file, before, after]
// substitution relative to packages/siso-blocks/bos. Tests verify every anchor still exists and differs from its mutant; running a fault
// against a temporary copy verifies its guard test goes red.

export interface MoneyFault {
  readonly id: string
  readonly file: string
  readonly before: string
  readonly after: string
  readonly test: string
}

export const MONEY_FAULTS: readonly MoneyFault[] = [
  {
    id: 'FX-BAND-BYPASS',
    file: 'workspace/src/server/rates.ts',
    before: 'if (!inRateBand(home, currency, worth)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)',
    after: 'if (false && !inRateBand(home, currency, worth)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)',
    test: 'test/workspace-landed.test.ts',
  },
  {
    id: 'FX-JUMP-BYPASS',
    file: 'workspace/src/server/rates.ts',
    before: 'if (priorWorth !== undefined && inRateBand(home, currency, priorWorth) && (worth > priorWorth * MAX_RATE_JUMP || worth < priorWorth / MAX_RATE_JUMP)) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)',
    after: 'if (false && priorWorth !== undefined) throw new Error(`FX_RATE_OUT_OF_BOUNDS:${currency}`)',
    test: 'test/workspace-landed.test.ts',
  },
  {
    id: 'FX-INVALID-SKIP',
    file: 'workspace/src/server/rates.ts',
    before: 'if (ours.bad.has(currency)) throw new Error(`FX_INVALID_RATE:${currency}`)',
    after: 'if (ours.bad.has(currency)) continue',
    test: 'test/workspace-landed.test.ts',
  },
  {
    id: 'WEEK-OVERPAY-ALLOW',
    file: 'workspace/src/pay/week.ts',
    before: 'if (line.cents > bal.left) return \'over\'',
    after: 'if (line.cents > bal.left + 100) return \'over\'',
    test: 'test/workspace-weeks.test.ts',
  },
  {
    id: 'WEEK-REFUND-UNDER-ALLOW',
    file: 'workspace/src/pay/week.ts',
    before: 'if (Math.abs(line.cents) > bal.paidSum) return \'under\'',
    after: 'if (Math.abs(line.cents) > bal.paidSum + 100) return \'under\'',
    test: 'test/workspace-weeks.test.ts',
  },
  {
    id: 'WEEK-MUTATE-HISTORY',
    file: 'workspace/src/pay/week.ts',
    before: 'const prefixBad = before.some((one, n) => !same(one, after[n]))',
    after: 'const prefixBad = false',
    test: 'test/workspace-weeks.test.ts',
  },
  {
    id: 'RUN-WHOLE-FORGOTTEN',
    file: 'workspace/src/pay/run.ts',
    before: 'const before = paidLines(was)',
    after: 'const before = was.payments ?? []',
    test: 'test/workspace-pay.test.ts',
  },
  {
    id: 'INTO-OVERWRITE-LOCAL',
    file: 'workspace/src/sheets-in/into.ts',
    before: 'if (!keepLocal || (had ? agrees(field, ours, told[id]) : empty(ours))) continue',
    after: 'if (keepLocal) continue',
    test: 'test/workspace-into.test.ts',
  },
  {
    id: 'INTO-FLOOR-CENTS',
    file: 'workspace/src/sheets-in/into.ts',
    before: 'if (scale <= digits) { n *= 10n ** BigInt(digits - scale) }',
    after: 'if (scale <= digits) { n = (n / (10n ** BigInt(Math.max(0, scale)))) * (10n ** BigInt(digits)) }',
    test: 'test/workspace-into.test.ts',
  },
  {
    id: 'STMT-TZ-UNVERIFIED-OK',
    file: 'workspace/src/bank/statement.ts',
    before: "if (!verified) return { tone: 'pending', text: 'pending_timezone', diff: null }",
    after: "if (false && !verified) return { tone: 'pending', text: 'pending_timezone', diff: null }",
    test: 'test/workspace-bank-statement.test.ts',
  },
  {
    id: 'STMT-EMPTY-NOT-HELD',
    file: 'workspace/src/bank/statement.ts',
    before: "const gap = credit === undefined ? undefined : credit.nullAmount > 0 ? 'null-amount' as const : credit.events === 0 ? 'none' as const : undefined",
    after: "const gap = credit === undefined ? undefined : credit.nullAmount > 0 ? 'null-amount' as const : undefined",
    test: 'test/workspace-bank-statement.test.ts',
  },
  {
    id: 'STMT-BUYER-SPOOF-KIND',
    file: 'workspace/src/bank/statement.ts',
    before: "const head = label.split(FROM_ON, 1)[0] ?? ''",
    after: 'const head = label',
    test: 'test/workspace-bank-statement.test.ts',
  },
  {
    id: 'STMT-RELEASE-UNNAMED',
    file: 'workspace/src/bank/statement.ts',
    before: "if (!who) return { error: 'person' }",
    after: "if (false && !who) return { error: 'person' }",
    test: 'test/workspace-bank-statement.test.ts',
  },
]

/** Apply one planted fault to source text, refusing ambiguous or missing anchors. */
export function applyFault(source: string, fault: Pick<MoneyFault, 'id' | 'before' | 'after'>): string {
  const first = source.indexOf(fault.before)
  if (first < 0) throw new Error(`${fault.id}: anchor not found`)
  if (source.indexOf(fault.before, first + fault.before.length) >= 0) throw new Error(`${fault.id}: anchor matched more than once`)
  if (fault.before === fault.after) throw new Error(`${fault.id}: replacement equals anchor`)
  return source.slice(0, first) + fault.after + source.slice(first + fault.before.length)
}
