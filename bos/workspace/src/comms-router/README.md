# Sovereign Comms OS Wake-on-Ping Router

**Live since 29 Dec 2026: Zalo.** `server/chats.ts` answers `POST /in/zalo` with `parseZaloOaWebhookEvent` (Zalo's own `mac` signature) and `server/carry.ts` sends
with `buildZaloOaEnvelope`. Zalo is a third way into the cards that Telegram and WhatsApp have had: the same sealed questions, the same connection a person
confirms, the same single answer. An owner switches it on under Settings → Services → Zalo OA.

What Zalo's documents say, and this unit did not know: a consultation message is **text only**. `quickReplies` builds something Zalo does not take, so no caller passes it;
each card carries its own three-figure answers instead (`271 = Duyệt`). A token lasts about a day and its refresh word is good once (`server/zalo.ts`).

Not wired, on purpose: `polls.ts`, `wake-router.ts` and `whatsapp-local.ts`. The app has had approval cards, waking helpers and a WhatsApp connector for longer, and theirs check more
(a card is void when what it asks about has changed). A second set beside them would be a second way to approve money.

Pure white-label, zero-dependency domain unit connecting **In-App Assistant**, **native Zalo OA webhooks**, and **local WhatsApp loopback ingress** into a single-house `<3s` `case-wake` router and **1-tap morning approval polls** under `ISOLATED_HOUSE` isolation with zero external cloud relays.

No HTTP servers, external relay SDKs, databases, or system clocks live in this unit. Hosts supply signing secrets, raw payloads, and explicit `nowMs` timestamps. The module door stays empty (`[]`) until a workspace consumer adopts it; tests and future callers import [index.ts](index.ts).

## Guarantees

- **Fail-closed Zalo OA verification (`zalo-oa.ts`)**: Verifies `HMAC-SHA256` (`sha256=`) and `zalo-mac` (`mac=`) digests in constant time (`node:crypto` `timingSafeEqual`) over the exact bytes and the exact `timestamp` text that arrived, before anything else in them counts, enforces a `<= 5 min` replay window and `<= 30 s` future skew guard, validates `app_id`, normalizes `user_send_text`, `user_send_image`, `oa_send_text`, and quick-reply button payloads, and builds outbound Zalo OA envelopes with 1-tap quick-reply action buttons.
- **Strict loopback WhatsApp ingress (`whatsapp-local.ts`)**: Accepts deliveries strictly from on-box loopback addresses (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`, `localhost`), verifies shared-secret HMAC-SHA256 headers, enforces a fail-closed sender allowlist, and deduplicates `messageId` deliveries idempotently while rejecting payload conflicts.
- **Single-house `<3s` `case-wake` router (`wake-router.ts`)**: Pins every routed `CaseWakeEvent` to one `isolatedHouseId` (`ISOLATED_HOUSE`), refuses cross-house or unknown-sender payloads fail-closed, deduplicates replayed event IDs, enforces per-sender sliding-window rate limits, triages priorities (`urgent_approval`, `staff_task`, `owner_question`, `status_ping`), and emits zero-PII audit logs containing only structural enums and opaque hashes (never phone numbers, raw message text, or tokens).
- **Idempotent 1-tap morning approval polls (`polls.ts`)**: Issues single-use expiry-bound `HMAC-SHA256` callback tokens, enforces owner role and house matching, executes side effects at most once (double-taps return `already_decided` with `shouldExecuteEffect: false`), and renders localized `en` / `vi` decision cards for In-App, Zalo OA quick-reply buttons, and WhatsApp numeric reply codes (`1` / `2` / `3`).

## Usage

```ts
import {
  createMorningApprovalPoll,
  createWakeRouterState,
  emptyPollStoreState,
  parseZaloOaWebhookEvent,
  renderPollForZaloOa,
  routeInboundToCaseWake,
  signZaloOaWebhook,
  submitSignedPollTap,
} from './index.ts'

const nowMs = 1_798_500_000_000
const zaloSecret = process.env.ZALO_OA_SECRET ?? '<YOUR_ZALO_OA_SECRET>'
const pollSecret = process.env.POLL_SIGNING_SECRET ?? '<YOUR_POLL_SIGNING_SECRET>'

let pollState = emptyPollStoreState()
const created = createMorningApprovalPoll(pollState, {
  pollId: 'poll-po-42',
  isolatedHouseId: 'house-north-01',
  ownerId: 'owner-01',
  category: 'approve_po',
  titleEn: 'Approve PO #42',
  titleVi: 'Duyệt đơn nhập #42',
  summaryEn: 'Restock 120 units before Friday.',
  summaryVi: 'Nhập thêm 120 sản phẩm trước thứ Sáu.',
  options: [
    { optionId: 'approve', replyCode: '1', labelEn: 'Approve', labelVi: 'Duyệt', effectKey: 'po:approve:42' },
    { optionId: 'hold', replyCode: '2', labelEn: 'Hold', labelVi: 'Tạm giữ', effectKey: 'po:hold:42' },
  ],
  createdAtMs: nowMs,
  secret: pollSecret,
})
pollState = created.state

const outbound = renderPollForZaloOa(created.poll, created.optionTokens, 'zalo-owner-01', 'vi')
const rawWebhook = JSON.stringify({
  app_id: 'oa-app-01',
  event_name: 'user_click_button',
  timestamp: String(nowMs + 400),
  sender: { id: 'zalo-owner-01' },
  message: { msg_id: 'zmsg-1', quick_reply_payload: created.optionTokens.approve },
})
const sig = signZaloOaWebhook({
  secret: zaloSecret,
  appId: 'oa-app-01',
  timestampMs: nowMs + 400,
  rawBody: rawWebhook,
})

const parsed = parseZaloOaWebhookEvent({
  isolatedHouseId: 'house-north-01',
  secret: zaloSecret,
  appId: 'oa-app-01',
  signature: sig,
  rawBody: rawWebhook,
  nowMs: nowMs + 600,
})

if (parsed.ok) {
  let routerState = createWakeRouterState('house-north-01')
  const routed = routeInboundToCaseWake(
    routerState,
    {
      isolatedHouseId: 'house-north-01',
      trustedSenders: [
        {
          senderId: 'zalo-owner-01',
          isolatedHouseId: 'house-north-01',
          channel: 'zalo_oa',
          role: 'owner',
          active: true,
        },
      ],
    },
    parsed.message,
    nowMs + 750,
  )
  routerState = routed.state

  if (routed.ok && routed.status === 'routed' && routed.wakeEvent.quickReplyToken) {
    const tap = submitSignedPollTap(pollState, {
      secret: pollSecret,
      token: routed.wakeEvent.quickReplyToken,
      isolatedHouseId: 'house-north-01',
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'zalo_oa',
      nowMs: nowMs + 800,
    })
    pollState = tap.state
  }
}
void outbound
```

## Verification

From the package root:

```sh
npx vitest run bos/test/wave5-comms-router.test.ts host/test/brand-tree.test.ts bos/test/module.test.ts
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
