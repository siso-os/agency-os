# Storefront & Marketplace Webhook Inventory Sync

Pure white-label domain unit for bidirectional HMAC-SHA256 webhook verification, idempotent inbound order stock delta processing, and coalesced outbound inventory/price event queuing with exponential retry backoff and dead-letter transitions.

The rules (`verify.ts`, `sync.ts`) are pure: hosts supply secrets, raw payloads and `nowMs`. `desk.ts` keeps their state for one shop beside the workspace, never in it, so no page sees a secret. The server opens it in `server/shop.ts`; import only [index.ts](index.ts).

## In a running workspace

An owner opens a channel under Web shop, Selling, "Other storefronts". Its secret is shown once.

| Address | Who | What |
| --- | --- | --- |
| `GET`, `POST <shop>/webhooks` | a signed-in owner, else 404 | list, or `{"do":"open"\|"fresh"\|"shut"\|"again","channel":"web-2","url":"https://..."}` |
| `POST <shop>/webhooks/<channel>` | whoever holds the secret | one signed order event, JSON as in Usage below |

Headers, both ways: `x-webhook-timestamp` (ms) and `x-webhook-signature` (`signWebhookPayload`). What we send also has `x-webhook-id`.

| Answer | Meaning |
| --- | --- |
| 200 `applied`, `duplicate` | done now, or done before: one order either way |
| 401 | unknown channel, wrong seal, or a timestamp outside the window |
| 409 | `WEBHOOK_PAYLOAD_CONFLICT`, `ORDER_CONFLICT`, `NOT_AVAILABLE`, `UNKNOWN_ORDER` |
| 413, 422 | too large; `UNKNOWN_SKU`, or a payload that does not hold: nothing is written |
| 503 | not kept: send it again |

- The price is always the shop's own. A price in the event is ignored.
- An event names no buyer and no payment: the order is a web guest's, and its note tells staff to check before collecting.
- A whole cancellation before the goods went out cancels the order. Part cancellations and refunds only write to its thread: no stock and no money moves.
- With an address on the channel, stock and price go there about a second after they change, and again with backoff when it fails.

## Guarantees

- **Constant-time HMAC-SHA256 & replay-window guards**: Uses `node:crypto` `createHmac` + `timingSafeEqual` over `${timestampMs}.${rawBody}`. Refuses expired timestamps, future-skewed timestamps, malformed digests, and tampered payloads fail-closed.
- **Deterministic inbound `eventId` idempotency**: Processes `order_created` (`-qty`), `order_cancelled` (`+qty`), and `order_refunded` (`+qty` when restocked, `0n` otherwise) into exact `bigint` stock deltas. Replaying the same `eventId` with the same payload hash is a safe no-op; replaying an `eventId` with a conflicting payload fails closed with `WEBHOOK_PAYLOAD_CONFLICT`.
- **Coalesced monotonic outbound queue**: Enforces strict sequence monotonicity per `(channelId, sku)` (`STALE_OUTBOUND_SEQUENCE` on stale updates), deterministically coalesces pending updates for the same `(channelId, sku, eventType)`, schedules exponential retry backoff, and moves exhausted items to `dead_letter` after `maxAttempts`.

## Usage

```ts
import {
  emptyWebhookSyncState,
  enqueueOutboundEvent,
  receiveSignedInboundWebhook,
  signWebhookPayload,
} from './index.ts'

const secret = process.env.WEBHOOK_SIGNING_SECRET ?? '<YOUR_WEBHOOK_SECRET>'
const nowMs = 1_700_000_000_000
const rawBody = JSON.stringify({
  eventId: 'evt-1001',
  channelId: 'web-storefront',
  eventType: 'order_created',
  orderId: 'ord-5001',
  occurredAtMs: nowMs,
  lines: [{ sku: 'SKU-SAMPLE-1', quantity: 2 }],
})
const signature = signWebhookPayload({ secret, timestampMs: nowMs, rawBody })

let state = emptyWebhookSyncState()
const inbound = receiveSignedInboundWebhook(state, {
  secret,
  signature,
  timestampMs: nowMs,
  rawBody,
  nowMs: nowMs + 1_000,
})
state = inbound.state

const outbound = enqueueOutboundEvent(state, {
  channelId: 'web-storefront',
  sku: 'SKU-SAMPLE-1',
  sequence: 1n,
  occurredAtMs: nowMs + 2_000,
  payload: { eventType: 'stock_updated', availableQty: 8n },
})
state = outbound.state
```

## Verification

From the package root:

```sh
npx vitest run bos/test/storefront-webhooks.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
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
