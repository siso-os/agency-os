# Workspace-Wide Local-First Offline Sync & Sovereign Switchback

**Live since 29 Dec 2026: `kept.ts`.** Whatever is changed anywhere in the workspace and has not reached the server is written to this device within 0.4 seconds, and at once when the
connection is known to be gone. If the page dies (a flat phone, a shut browser), the next one lays it over things as they stand by then and sends it. What had arrived is
not made twice. Where somebody else changed the same part meanwhile, nothing is overwritten: `left.tsx` shows both and asks which counts. It hangs on two calls in `base/box.ts`
(`outbox.hold` / `outbox.free`) and costs nothing while the server answers. Per person and per business, for 30 days.
- Only what was changed of a thing is written down, never the whole thing, and it goes when it is sent or given up. A page says that changes are kept only when they are (`box.kept`).
- "Mine counts" lays down what they changed and nothing else. A later change to the same thing waits behind one that has to be asked about.
- A kept change goes out under the id it was made with, so the server drops a second copy, and one page at a time takes up what is left. `POST /changes` says whose page it is: signed in as
  somebody else by then, it waits for them (401) and is never written down under the other name.
- `signOut` asks when something has not gone: stay, keep it here, or give it up. The till's own store is not part of this.

The till keeps its own queue (`till/kept.ts`), because a sale needs a receipt.

Not wired, on purpose: `outbox.ts` and `conflict.ts`. They know seven kinds of thing; the workspace has over a hundred, and its own merge (`base/merge.ts`) already lays edits over each other part by part.

Pure, zero-dependency, white-label domain unit generalizing offline mutation queuing to all workspace entities (`order`, `payment`, `stock_move`, `customer`, `task`, `note`, `invoice`), paired with deterministic conflict resolution and PDPL 2026 zero-egress / local switchback verification.

No live network clients, background timers, or ambient system clocks live in this unit. Callers inject explicit `nowMs` timestamps, a `SyncOutboxStore` (`MemorySyncStore` or `createBrowserSyncStore` over `localStorage` / IndexedDB), and a delivery callback. The module door stays empty (`[]`) until a workspace consumer adopts it; tests import [index.ts](index.ts).

## Guarantees

- **Offline mutation outbox (`outbox.ts`)**:
  - Supports every workspace entity (`order`, `payment`, `stock_move`, `customer`, `task`, `note`, `invoice`) with scoped idempotency keys (`[installationId, houseId, principalId, deviceId, opId]`).
  - Assigns monotonic client Hybrid Logical Clocks (`hlc`) that never regress on backward wall-clock skew.
  - Binds each mutation to a synchronous FIPS 180-4 SHA-256 payload digest captured before the first `await`, refusing tampered storage or mismatched retry payloads (`TAMPERED_PAYLOAD`).
  - Enforces strict per-aggregate FIFO ordering (head-of-line failures or backoff block only that aggregate while independent aggregates continue flushing), jitter-free deterministic bounded exponential backoff, and dead-letter quarantine after `maxRetries`.
  - Validates server ACK receipts (`opId`, `idempotencyKey`, `payloadDigest`, `serverSeq`, 64-hex `fingerprint`) and includes `createIdempotentSyncReceiver()` for zero-duplicate replay on dropped ACKs.
- **Deterministic conflict resolution (`conflict.ts`)**:
  - `append_only_ledger`: never drops or overwrites payments, stock moves, or journal entries; reconciles conflicting same-ID mutations via deterministic compensating entries or preserves all variants under `REQUIRES_HUMAN_REVIEW`.
  - `field_lww_hlc`: per-field Last-Write-Wins ordered by HLC (`physicalMs -> counter -> deviceId -> opId`), forming a commutative, associative, idempotent semilattice.
  - `server_authoritative`: rejects stale client writes against authoritative prices, permissions, or tax rates with a sorted field-by-field diff preview.
- **PDPL 2026 zero-egress & local switchback (`sovereign-export.ts`)**:
  - `verifyZeroEgress` / `assertZeroEgress`: fails closed on any endpoint resolving outside allowed loopback, private LAN, or explicitly allowlisted in-country origins, and blocks third-party cloud telemetry/SaaS egress.
  - `buildSwitchbackBundle` / `verifySwitchbackBundle` / `importSwitchbackBundle`: produces and verifies SHA-256 manifests and lossless `bigint` serialized bundles with exact **0-minor-unit drift** across all money ledgers.

## Usage

```ts
import {
  MemorySyncStore,
  assertZeroEgress,
  buildSwitchbackBundle,
  createIdempotentSyncReceiver,
  createWorkspaceOutbox,
  importSwitchbackBundle,
  serializeSwitchbackBundle,
} from './index.ts'

const outbox = createWorkspaceOutbox({ store: new MemorySyncStore() })
const server = createIdempotentSyncReceiver()

await outbox.enqueue(
  {
    opId: 'op-order-001',
    scope: {
      installationId: 'inst-vn-01',
      houseId: 'shop-north-01',
      principalId: 'operator-linh',
      deviceId: 'pos-01',
    },
    entity: 'order',
    aggregateId: 'ord-1001',
    operation: 'create',
    payload: { totalMinor: 250_000n, currency: 'VND' },
  },
  1_798_556_400_000,
)

await outbox.flush(async (mutation) => ({
  ok: true,
  receipt: server.receive(mutation, 1_798_556_401_000),
}), 1_798_556_401_000)

const egressReport = assertZeroEgress(
  [{ name: 'local-sync', kind: 'sync', url: 'http://127.0.0.1:4310/sync' }],
  { residencyCountryCode: 'VN', allowLoopback: true, allowPrivateLan: true, allowedOrigins: [] },
  1_798_556_402_000,
)

const bundle = buildSwitchbackBundle({
  bundleId: 'switchback-2026-12-29',
  scope: {
    installationId: 'inst-vn-01',
    houseId: 'shop-north-01',
    principalId: 'operator-linh',
    deviceId: 'pos-01',
  },
  residencyCountryCode: 'VN',
  exportedAtMs: 1_798_556_402_000,
  egressReport,
  ledgers: [],
  collections: [],
})

const restored = importSwitchbackBundle(serializeSwitchbackBundle(bundle), {
  expectedResidencyCountryCode: 'VN',
})
```

## Verification

From the package root:

```sh
npx vitest run bos/test/wave5-local-first-sync.test.ts host/test/brand-tree.test.ts bos/test/module.test.ts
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
