# External-Sale Claims

Pure domain workflow for staff reporting sales completed on external channels with picture proof, explicit approval, and controlled payout.

The rules (exported by [index.ts](index.ts)) hold no routes, object storage clients, database adapters or clocks. The host owns authentication, object upload storage, persistence, and injected timestamps (`nowMs`). The page stands on top of it.

## In the app

- **Page**: `#/claims`. It is one of the pages a business picks in Settings.
- **Records**: `saleclaim` (`kinds.ts`), in the same database as everything else.
- **How**: Staff send a sale made elsewhere with a photo. Whoever leads them, whoever pays wages, or an owner says yes. Then the payout is written down with its payment reference. The photos are ordinary kept files, so everybody who works here can open them under Files.
- **Paid with pay**: an agreed claim in the house's money is a one-off line on the person's next pay, under its reference (`Sale claim <ref>`). Paying that pay
  shows the claim as paid (`paid.ts`); once the pay is agreed, it is not paid out from here.
- **The server refuses** (`server.ts`, by the same rules through `kept.ts`): a payout without a yes, a yes or payout by whoever claimed, a claim without a photo they sent themselves, the same sale twice, an amount changed after the yes.

## Guarantees

- **Mandatory picture proof**: Every claim requires at least one validated image proof attachment (strict MIME allowlist, positive byte size under `maxProofBytes`, 64-character lowercase SHA-256 hex digest, and path-traversal-safe `storageRef`).
- **Integer money only**: All monetary values use positive `bigint` minor units paired with validated ISO 4217 currency codes.
- **Explicit fail-closed state machine**: Transitions are strictly `submitted -> approved -> paid` or `submitted -> rejected`.
  - Refuses payout before explicit approval (`submitted` or `rejected` -> `paid`).
  - Refuses self-approval and self-payout (`actor.id === claim.staffId`).
  - Refuses duplicate payout, duplicate `payoutReference`, and mismatched payout amount/currency.
  - Refuses post-approval or post-rejection mutation (`amendSubmittedClaim` works only while `submitted`).
  - Blocks duplicate active claims for the same `(externalChannel, externalSaleRef)`.
- **Append-only audit trail**: Every submission, amendment, approval, rejection, and payout appends an immutable sequenced `ClaimAuditEntry`.

## Usage

```ts
import {
  approveSaleClaim,
  emptyClaimsState,
  recordClaimPayout,
  submitSaleClaim,
} from './index.ts'

let state = emptyClaimsState()
state = submitSaleClaim(state, {
  id: 'clm-001',
  actor: { id: 'staff-alice', role: 'staff' },
  externalChannel: 'direct-social',
  externalSaleRef: 'EXT-9001',
  saleAtMs: 1_700_000_000_000,
  amountMinor: 25_000n,
  currency: 'USD',
  description: 'Annual package sold over DM',
  nowMs: 1_700_000_060_000,
  proofs: [
    {
      id: 'prf-1',
      filename: 'receipt.jpg',
      mimeType: 'image/jpeg',
      byteLength: 245_120,
      sha256: 'a'.repeat(64),
      storageRef: 'claims/2026/clm-001/receipt.jpg',
    },
  ],
})

state = approveSaleClaim(state, {
  claimId: 'clm-001',
  actor: { id: 'mgr-bob', role: 'manager' },
  nowMs: 1_700_000_120_000,
})

state = recordClaimPayout(state, {
  claimId: 'clm-001',
  actor: { id: 'fin-carol', role: 'finance' },
  nowMs: 1_700_000_180_000,
  paidAmountMinor: 25_000n,
  paidCurrency: 'USD',
  payoutReference: 'WIRE-2026-001',
})
```

## Verification

From the package root:

```sh
npx vitest run bos/test/workspace-intake-claims-revshare.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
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
