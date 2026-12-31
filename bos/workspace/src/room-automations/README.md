# Client-Scoped Room Automations

Pure domain logic for automation rules bound strictly to one client and one room whose ownership record proves `room.clientId === rule.clientId`, with fail-closed tenant isolation, idempotent replay, sliding-window per-hour rate caps, and explicit `dryRun` vs `live` receipts.

The rules (exported by [index.ts](index.ts)) hold no routes, database drivers, timers or network calls. The host owns persistence, room transport, and deterministic clock injection (`nowMs`). The page stands on top of it.

## In the app

- **Page**: `#/room-automations`. It is one of the pages a business picks in Settings.
- **Records**: `clientroom`, `roomrule`, `roomrun` (`kinds.ts`), in the same database as everything else.
- **How**: Give a chat room to a client, then say what it hears by itself: when a file is put in that client's drive, when a post of theirs is looked at and out, or when somebody presses the button. It is sent by whoever caused it, from their browser; nothing runs on a clock.
- **The server refuses** (`server.ts`, by the same rules through `kept.ts`): a rule on another client's room, a message into another client's room, news of another client, a room handed to another client, words the rule does not say, more than so many an hour. Nobody sees a room's rules or what it heard without seeing the client and standing in the room.

## Guarantees

- **Strict single-client, single-room ownership**: Every rule binds to exactly one `clientId` and one `roomId` verified against `ClientRoomRecord` at both creation and execution time.
- **Fail-closed isolation**:
  - Refuses cross-client room writes (`CROSS_CLIENT_ROOM_FORBIDDEN`), including tampered room ownership or explicit `targetRoomId` escapes.
  - Refuses cross-client trigger events (`CROSS_CLIENT_EVENT_FORBIDDEN`).
  - Refuses writes to other rooms of the same client (`ROOM_SCOPE_MISMATCH`), archived rooms (`ROOM_ARCHIVED`), locked rooms (`ROOM_LOCKED`), or disabled rules (`RULE_DISABLED`).
  - Rejects payloads exceeding `maxPayloadBytes` (`PAYLOAD_TOO_LARGE`), `maxFields` (`PAYLOAD_FIELD_LIMIT_EXCEEDED`), or containing invalid/prototype-pollution keys (`INVALID_PAYLOAD`).
- **Idempotent replay**: Exact replays of `(ruleId, idempotencyKey)` return the original receipt with `replayed: true` without writing duplicate messages or consuming extra rate-limit slots; mismatched payloads fail closed with `IDEMPOTENCY_CONFLICT`.
- **Per-hour sliding-window rate cap**: Enforces `maxWritesPerHour` over `windowMs` (default `3_600_000` ms) using injected `nowMs` with exact `retryAfterMs` and `resetAtMs`.
- **Explicit dry-run vs live receipts**: `dryRun: true` runs every guard and rate-limit check and returns a full `previewMessage` receipt without writing messages, consuming quota, or burning the live idempotency key.

## Usage

```ts
import {
  createRoomAutomation,
  emptyRoomAutomationsState,
  executeRoomAutomation,
  registerClientRoom,
} from './index.ts'

let state = emptyRoomAutomationsState()
state = registerClientRoom(state, {
  id: 'room-northstar-ops',
  clientId: 'client-northstar',
  name: 'Northstar Ops',
  nowMs: 1_700_000_000_000,
})

state = createRoomAutomation(state, {
  id: 'auto-target-met',
  clientId: 'client-northstar',
  roomId: 'room-northstar-ops',
  name: 'Monthly target alert',
  triggerKind: 'target_met',
  maxWritesPerHour: 5,
  nowMs: 1_700_000_001_000,
  createdBy: 'owner-1',
})

const res = executeRoomAutomation(state, {
  ruleId: 'auto-target-met',
  idempotencyKey: 'evt-001',
  event: {
    id: 'evt-001',
    clientId: 'client-northstar',
    kind: 'target_met',
    occurredAtMs: 1_700_000_002_000,
  },
  payload: {
    body: 'Monthly publishing target reached: 20/20 verified posts.',
    metadata: { month: '2026-03', counted: 20 },
  },
  nowMs: 1_700_000_002_000,
  dryRun: false,
})
```

## Verification

From the package root:

```sh
npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-targets-room-automations.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts host/test/brand-tree.test.ts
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

With a server, a rule that waits for a new file or a post that went out is said by the server (`spoken.ts`) as soon as that is written, so nobody has to have the app open. Once each, within the rule's cap an hour.
