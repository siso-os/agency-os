# Client AI Payment Rail, Virtual-Key Gateway & Zero-PII Fleet Heartbeat

Pure white-label, zero-dependency domain unit implementing:

1. **3-Mode Client AI Payment Rail** ([wallet.ts](wallet.ts)): BigInt-exact (`microUsd` = `10^-6 USD`) accounting across `byok`, `prepaid_wallet`, and `managed_cap`.
2. **Stateless HMAC-SHA256 Virtual-Key Gateway Tokens** ([virtual-key.ts](virtual-key.ts)): constant-time signed gateway tokens with instant revocation, model allowlisting, and per-request spend caps.
3. **Zero-PII 100-Client Fleet Heartbeat Receiver** ([heartbeat.ts](heartbeat.ts)): strict `ops.client-health/2` integers-only telemetry receiver (`<= 1024` bytes) with single-pass `< 5ms` SLA aggregation across 100+ clients.

No HTTP servers, payment SDKs, databases, or system clocks live in this unit. Hosts supply signing secrets, payment webhook event IDs, raw heartbeat payloads, and explicit timestamps. The module door stays empty (`[]`) until a workspace screen adopts it; tests import [index.ts](index.ts).

## Guarantees

- **BigInt conservation invariant**: Every prepaid wallet transition proves `sum(topUps) - sum(settledCharges) - sum(activeReserves) === availableMicroUsd` (`>= 0n`) using exact `bigint` arithmetic (`microUsd`).
- **Fail-closed HTTP `402` & zero BYOK failover**: Insufficient prepaid funds, exhausted `managed_cap` allowances, missing BYOK credentials, or exceeded BYOK caps refuse with `httpStatus: 402` and `usePlatformPool: false` before any upstream model call executes.
- **Idempotent top-ups & unused-reserve refunds**: Replaying a payment `stripeEventId` with matching client/amount is a safe no-op; replaying with a different client or amount throws `TOPUP_EVENT_CONFLICT`. Settling usage below the reserve immediately refunds the difference.
- **Constant-time virtual keys**: `verifyVirtualKey` verifies HMAC-SHA256 via `node:crypto` `timingSafeEqual` before parsing claims, then enforces expiry, `revokedKeyIds`, `minKeyVersion`, `allowedModels`, and `maxRequestMicroUsd`.
- **Zero-PII hard refusal**: `parseAndValidateHeartbeat` rejects payloads `> 1024` bytes before JSON parsing and refuses any unexpected field, non-integer metric, or PII-bearing string (emails, names, paths, SQL, prompts) without echoing untrusted values.

## Where it is live

`Settings > Paying for AI` shows it on the workspace's own month: the cap, what is used, whether a key is connected, and what
AI brought (`settings/ai-money.ts`). Pages import `api.ts`, which is browser-safe; `index.ts` also carries the server's
virtual keys and needs `node:crypto`. A workspace keeps its own ledger (`book.ts`, see
[The book of a workspace](#the-book-of-a-workspace)): the live page shows the way to pay an owner chose there, and "your own key" until one does.

## Usage

```ts
import {
  MICRO_USD_PER_USD,
  emptyBillingLedger,
  emptyFleetHeartbeatStore,
  ingestHeartbeat,
  mintVirtualKey,
  preflightGatewayCall,
  registerClientAccount,
  settleUsage,
  summarizeFleetSla,
  topUpPrepaidWallet,
} from './index.ts'

const nowMs = 1_760_000_000_000
const secret = process.env.AI_GATEWAY_HMAC_SECRET ?? '<YOUR_GATEWAY_HMAC_SECRET>'

let ledger = registerClientAccount(emptyBillingLedger(), 'tenant-001', {
  mode: 'prepaid_wallet',
  autoTopUpThresholdMicroUsd: 2n * MICRO_USD_PER_USD,
  autoTopUpAmountMicroUsd: 20n * MICRO_USD_PER_USD,
})

const credited = topUpPrepaidWallet(ledger, {
  clientId: 'tenant-001',
  stripeEventId: 'evt_credit_001',
  amountMicroUsd: 10n * MICRO_USD_PER_USD,
  creditedAtMs: nowMs,
})
ledger = credited.state

const { token } = mintVirtualKey({
  secret,
  clientId: 'tenant-001',
  mode: 'prepaid_wallet',
  keyVersion: 1,
  issuedAt: nowMs,
  expiresAt: nowMs + 3_600_000,
  allowedModels: ['fast-chat-v1'],
  maxRequestMicroUsd: 500_000n,
})

const gate = preflightGatewayCall({
  state: ledger,
  token,
  secret,
  reserveId: 'res-001',
  requestedModel: 'fast-chat-v1',
  estimatedCostMicroUsd: 250_000n,
  nowMs: nowMs + 1_000,
})
if (gate.ok) {
  const settled = settleUsage(gate.state, {
    clientId: 'tenant-001',
    reserveId: 'res-001',
    actualCostMicroUsd: 180_000n,
    settledAtMs: nowMs + 2_000,
  })
  ledger = settled.state
}

let fleet = emptyFleetHeartbeatStore()
const nowSec = Math.floor(nowMs / 1000)
const ingested = ingestHeartbeat(
  fleet,
  JSON.stringify({
    schema: 'ops.client-health/2',
    clientHash: '0123456789abcdef0123456789abcdef',
    ts: nowSec - 10,
    appVersion: '2.4.0',
    uptimeSec: 86_400,
    diskFreeMb: 12_000,
    ramFreeMb: 4_096,
    sqliteIntegrityOk: 1,
    backupAgeSec: 600,
    p95Ms: 85,
    errorCount5m: 0,
    pendingOutbox: 0,
    aiSpendTodayMicroUsd: 180_000,
  }),
  nowSec,
)
if (ingested.ok) {
  fleet = ingested.store
}
const sla = summarizeFleetSla(fleet, nowSec)
```

## Verification

From the package root:

```sh
npx vitest run bos/test/wave5-ai-billing-and-heartbeat.test.ts host/test/brand-tree.test.ts bos/test/module.test.ts
```

## MIT License

Copyright (c) 2026 Agency OS contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## The book of a workspace

`book.ts` keeps one business's own ledger in its workspace, at `house.ai.billing`, which only an owner reads and writes. It stores what happened
(each payment once, by its reference; the use of each day), never a balance: `standOf` works the balance out again each time and throws where the
sums do not come out. Money is text there, whole microUsd.

- An owner chooses the way to pay and writes payments down in Settings, Paying for AI.
- The server counts the use (`tellSpent` in `workspace/src/agents/purse.ts`) and holds new work back when the credit or the cap is used up (`purseOf`).
- `mayReplace` guards the record on the server: a payment that is written down keeps its amount.
- Writing a payment down charges nobody, and nothing here asks a bank or a payment service whether it arrived.
