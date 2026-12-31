// @vitest-environment jsdom
// The billing page and the spend meter on the figures of a real ledger and of a real workspace: three ways to pay, the refused call, and the receipt.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { BillingPage, SpendMeter } from '@siso-blocks/bos'
import { formatMicroUsd } from '../src/core/ai-funding.ts'
import { authorizeReserve, emptyBillingLedger, projectAccountFunding, projectFunding, projectReceipt, registerClientAccount, settleUsage, topUpPrepaidWallet, type BillingLedgerState, type ClientBillingConfig } from '../workspace/src/ai-billing/index.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Job } from '../workspace/src/base/model.ts'
import type { Joined } from '../workspace/src/keys/services.ts'
import { aiMoney } from '../workspace/src/settings/ai-money.ts'

const render = (one: ReactElement): string => { Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true); const at = document.createElement('div'), root = createRoot(at); act(() => root.render(one)); const html = at.innerHTML; act(() => root.unmount()); return html }
const NOW = Date.UTC(2026, 11, 15, 12), USD = 1_000_000n
beforeAll(() => setLocale('en'))

const BYOK: ClientBillingConfig = { mode: 'byok', hasClientCredential: true, credentialRef: 'vault-1', allowPlatformPoolFailover: false, dailyCapMicroUsd: null, monthlyCapMicroUsd: 10n * USD }
const WALLET: ClientBillingConfig = { mode: 'prepaid_wallet', autoTopUpThresholdMicroUsd: 2n * USD, autoTopUpAmountMicroUsd: 20n * USD }
const MANAGED: ClientBillingConfig = { mode: 'managed_cap', monthlyAllowanceMicroUsd: 10n * USD, dailyCapMicroUsd: null }
const start = (config: ClientBillingConfig, credit = 0n) => { const state = registerClientAccount(emptyBillingLedger(), 'c1', config); return credit ? topUpPrepaidWallet(state, { clientId: 'c1', stripeEventId: 'evt_1', amountMicroUsd: credit, creditedAtMs: NOW }).state : state }
const spend = (state: BillingLedgerState, cost: bigint, id = 'r1') => { const kept = authorizeReserve(state, { clientId: 'c1', reserveId: id, model: 'm', estimatedCostMicroUsd: cost, nowMs: NOW }); if (!kept.ok) throw new Error(kept.code); return settleUsage(kept.state, { clientId: 'c1', reserveId: id, actualCostMicroUsd: cost, settledAtMs: NOW }).state }
const refused = (state: BillingLedgerState) => { const got = authorizeReserve(state, { clientId: 'c1', reserveId: 'next', model: 'm', estimatedCostMicroUsd: 1n, nowMs: NOW }); return got.ok ? null : got.code }
const page = (funding: ReturnType<typeof projectFunding>) => render(h(BillingPage, { aiFunding: funding, onFixAi: () => {} }))

describe('the figures', () => {
  it('writes millionths of a dollar without losing a digit', () => {
    expect([0n, 1n, 1_234n, 9_999n, 10_000n, 1_005_000n, -2_500_000n, 1_234_567_890_120_000n].map((one) => formatMicroUsd(one, 'en-GB'))).toEqual(['US$0.00', 'US$0.000001', 'US$0.001234', 'US$0.009999', 'US$0.01', 'US$1.01', '-US$2.50', 'US$1,234,567,890.12'])
    expect(formatMicroUsd(9_007_199_254_740_993_000_000n, 'en-GB')).toBe('US$9,007,199,254,740,993.00')
  })
  // The page may never say "goes through" where the ledger refuses, nor the other way round.
  it.each([
    ['byok', BYOK, 0n], ['wallet', WALLET, 10n * USD], ['managed', MANAGED, 0n],
  ] as const)('%s: says 402 exactly when the ledger refuses', (_name, config, credit) => {
    let state = start(config, credit)
    for (const [cost, near] of [[0n, false], [4n * USD, false], [5n * USD, true], [USD, false]] as const) {
      if (cost) state = spend(state, cost, `r${cost}${near}`)
      const shown = projectAccountFunding(state, 'c1', NOW)
      expect([shown.refusal, shown.httpStatus, shown.near]).toEqual([refused(state), refused(state) ? 402 : 200, near])
    }
    expect(projectAccountFunding(state, 'c1', NOW)).toMatchObject({ httpStatus: 402, remainingMicroUsd: 0n, usedBps: 10_000, usedMicroUsd: 10n * USD, capMicroUsd: 10n * USD })
  })
  it('refuses without a key, shows the tighter of two limits, and suggests the top-up at its threshold', () => {
    const none = start({ ...BYOK, hasClientCredential: false } as ClientBillingConfig)
    expect(projectAccountFunding(none, 'c1', NOW).refusal).toBe(refused(none))
    expect(projectAccountFunding(spend(start({ ...MANAGED, dailyCapMicroUsd: 2n * USD } as ClientBillingConfig), USD), 'c1', NOW)).toMatchObject({ capMicroUsd: 2n * USD, usedBps: 5_000 })
    expect(projectAccountFunding(start(WALLET, 3n * USD), 'c1', NOW).topUpMicroUsd).toBeNull()
    expect(projectAccountFunding(start(WALLET, 2n * USD), 'c1', NOW).topUpMicroUsd).toBe(20n * USD)
  })
  it('a cap of nought allows nothing; no cap has no share', () => {
    const of = (capMicroUsd: bigint | null) => projectFunding({ mode: 'byok', credential: 'connected', periods: [{ settledMicroUsd: 0n, keptMicroUsd: 0n, capMicroUsd }] })
    expect(of(0n)).toMatchObject({ httpStatus: 402, usedBps: 10_000 }); expect(of(null)).toMatchObject({ httpStatus: 200, usedBps: null, remainingMicroUsd: null })
  })
  it('knows no gain while the worth is not known', () => {
    expect(projectReceipt({ costMicroUsd: USD, hours: null, worthMicroUsd: null, foundMicroUsd: USD }).netMicroUsd).toBeNull()
    expect(projectReceipt({ costMicroUsd: 3n * USD, hours: 2, worthMicroUsd: USD, foundMicroUsd: 0n }).netMicroUsd).toBe(-2n * USD)
  })
})

describe('the page', () => {
  it('names each way to pay and warns only when the next call is refused', () => {
    for (const [config, credit, name, title] of [[BYOK, 0n, 'Your own AI key', 'AI cap is used up'], [WALLET, 10n * USD, 'Prepaid credit', 'AI credit has run out'], [MANAGED, 0n, 'Fixed monthly amount', 'AI amount is used up']] as const) {
      const fine = page(projectAccountFunding(spend(start(config, credit), 4n * USD), 'c1', NOW)), over = page(projectAccountFunding(spend(start(config, credit), 10n * USD), 'c1', NOW))
      expect(fine).toContain(name); expect(fine).toContain('US$4.00'); expect(fine).not.toContain('role="alert"')
      expect(over).toContain('role="alert" data-http="402"'); expect(over).toContain(title)
    }
  })
  it('without the new figures it stays the page it was', () => {
    const old = render(h(BillingPage, { cards: [], recipients: [], invoices: [] }))
    expect(old).toContain('<h1'); expect(old).toContain('No invoices yet.'); expect(old).not.toContain('Paying for AI')
    expect(render(h(SpendMeter, { title: 'AI', spent: 40, cap: 100, atCapAction: 'x' }))).toContain('aria-valuenow="40"')
  })
})

describe('Settings, on the workspace’s own figures', () => {
  const JOB = (cost: number): Job => ({ id: 'j', agent: 'a', title: 'j', by: 'ann', at: NOW, state: 'done', steps: [], lines: [], cost })
  const open = (house: Partial<House>, jobs: Job[] = []) => { const held = bare({ name: 'Team', ...house }, { id: 'ann', name: 'Ann' }); return Box.open(memorySource({ ...held, job: jobs }), () => held) }
  const AI = [{ id: 'ai-openai', on: true, fields: [] }] as Joined[]
  it('takes its cap, its spend and its key from the house', async () => {
    const box = await open({ currency: 'USD', ai: { most: 1000 } }, [JOB(900)])
    expect(aiMoney(box, AI, NOW)!.funding).toMatchObject({ mode: 'byok', credential: 'connected', usedMicroUsd: 9n * USD, capMicroUsd: 10n * USD, near: true, httpStatus: 200 })
    expect(aiMoney(box, [], NOW)!.funding.refusal).toBe('PAYMENT_REQUIRED_BYOK_KEY_MISSING')
    expect(aiMoney(box, null, NOW)!.funding).toMatchObject({ credential: 'unknown', httpStatus: 200 })
    expect(aiMoney(await open({ currency: 'USD', ai: { most: 1000 } }, [JOB(1000)]), AI, NOW)!.funding.httpStatus).toBe(402)
    expect(aiMoney(await open({ currency: 'USD' }, [JOB(900)]), AI, NOW)!.funding).toMatchObject({ usedMicroUsd: 9n * USD, capMicroUsd: null })
  })
  it('needs a dollar rate where the house keeps other money, and then uses it', async () => {
    const box = await open({ currency: 'VND', ai: { most: 2_500_000 } }, [JOB(250_000)])
    expect(aiMoney(box, AI, NOW)).toBeNull()
    box.put('rate', { id: 'r', currency: 'USD', rate: '25000', per: 'theirs', from: '2026-12-01', by: 'ann', at: NOW })
    expect(aiMoney(box, AI, NOW)!.funding).toMatchObject({ usedMicroUsd: 10n * USD, capMicroUsd: 100n * USD })
  })
  it('is reached from the settings, and never pulls the server’s crypto into a page', () => {
    const at = (path: string) => readFileSync(join(import.meta.dirname, '../workspace/src', path), 'utf8')
    expect(at('settings/settings.tsx')).toContain("import('./ai-money.tsx')")
    for (const path of ['ai-billing/api.ts', 'ai-billing/wallet.ts', 'ai-billing/model.ts']) expect(at(path)).not.toMatch(/from 'node:/)
  })
})
