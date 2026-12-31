# Post Views Ingestion

Pure domain ledger for ingesting and deduplicating post view snapshots from connected creator accounts, calculating half-open period deltas, and detecting stale syncs with deterministic injected timestamps.

The rules (exported by [index.ts](index.ts)) hold no HTTP scrapers, OAuth clients, database drivers or system clocks. The host owns platform connectors, persistence, and clock injection (`receivedAtMs` / `nowMs`). The page stands on top of it.

## In the app

- **Page**: `#/post-views`. It is one of the pages a business picks in Settings.
- **Records**: `viewaccount`, `viewsnap` (`kinds.ts`), in the same database as everything else.
- **How**: Add an account of a client. Write down what stands under a post, or paste a list out of a spreadsheet: link, views, likes, comments, shares, day it went out. The month adds itself up. Nothing is fetched from the platforms by itself: that needs their keys and a connector.
- **The server refuses** (`server.ts`, by the same rules through `kept.ts`): a reading on another client's account, fewer views than before (unless an owner says the platform counted down), two readings for one moment, a reading changed afterwards.

## Guarantees

- **Strict client ownership**: Every connected account belongs to a single `clientId`. Any cross-client registration, snapshot ingestion, sync heartbeat, or query fails closed with `CROSS_CLIENT_ACCOUNT_FORBIDDEN`.
- **Canonical composite keying**: Snapshots are keyed by `(clientId, accountId, platform, externalPostId)` with validated non-negative safe integers for `views`, `likes`, `comments`, and `shares`.
- **Idempotent deduplication**: Exact replays (matching `snapshotId` or `(postKey, capturedAtMs)` with identical metrics) return `outcome: 'duplicate_noop'` without duplicating ledger rows. Conflicting replays at the same `snapshotId` or `capturedAtMs` fail closed with `CONFLICTING_SNAPSHOT`.
- **Out-of-order & monotonic handling**: Snapshots stay sorted ascending by `capturedAtMs` even when historical backfills arrive out of order. Under default `strict_views`, counter regressions fail closed with `NON_MONOTONIC_VIEWS` unless explicitly marked with `allowCounterCorrection: true`.
- **Exact period deltas & stale-sync detection**: `computePostDelta` and `computeClientPeriodRollup` compute exact integer deltas over `[startMs, endMs)`, and `detectStaleAccounts` flags connected accounts whose age since `lastSyncedAtMs ?? connectedAtMs` exceeds the configured threshold.

## Usage

```ts
import {
  computePostDelta,
  detectStaleAccounts,
  emptyPostViewsState,
  ingestPostViewSnapshot,
  registerConnectedAccount,
} from './index.ts'

let state = emptyPostViewsState()
state = registerConnectedAccount(state, {
  accountId: 'acct-north-1',
  clientId: 'client-north',
  platform: 'instagram',
  handle: '@northstar',
  connectedAtMs: 1_700_000_000_000,
})

state = ingestPostViewSnapshot(state, {
  clientId: 'client-north',
  accountId: 'acct-north-1',
  platform: 'instagram',
  externalPostId: 'post-42',
  capturedAtMs: 1_700_003_600_000,
  receivedAtMs: 1_700_003_605_000,
  metrics: { views: 1_200, likes: 110, comments: 14, shares: 9 },
}).state

const delta = computePostDelta(state, {
  clientId: 'client-north',
  accountId: 'acct-north-1',
  platform: 'instagram',
  externalPostId: 'post-42',
  startMs: 1_700_000_000_000,
  endMs: 1_700_086_400_000,
})

const health = detectStaleAccounts(state, {
  clientId: 'client-north',
  nowMs: 1_700_050_000_000,
})
```

## Verification

From the package root:

```sh
npx vitest run bos/test/workspace-views-drive-video.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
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
