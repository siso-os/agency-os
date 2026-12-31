# Public Intake Links

Pure domain logic for tokened public form links that validate submitted payloads directly into target table rows under a strict per-hour sliding-window rate limit.

No routes, database drivers, timers, or network calls live in this unit. The host owns persistence, clock injection (`nowMs`), and HTTP transport. The module door stays empty (`[]`) until a workspace consumer adopts it; tests import [index.ts](index.ts).

## Guarantees

- **Tokened access**: Public link tokens (16–128 URL-safe characters) are checked with constant-time comparison. Disabled, expired, and permanently revoked links fail closed without writing rows.
- **Strict per-hour sliding-window rate limiting**: Enforces both per-source (`maxPerSourcePerWindow`) and aggregate per-link (`maxPerLinkPerWindow`) budgets over `windowMs` (default `3_600_000` ms) with deterministic injected timestamps and exact `retryAfterMs`.
- **Abuse defenses**: Rejects non-empty honeypot fields, payloads exceeding `maxPayloadBytes`, unknown/prototype-pollution keys, duplicate `submissionId` replays, and schema-invalid fields.
- **Atomic table writes**: Validated values map cleanly to each field's `targetColumn` and append a frozen `IntakeTableRow` alongside an append-only audit event. Rejected submissions never mutate `rows`.

## Usage

```ts
import { createIntakeLink, emptyIntakeState, submitIntake } from './index.ts'

let state = emptyIntakeState()
state = createIntakeLink(state, {
  id: 'lead-form',
  token: 'example_form_token_0000',
  tableId: 'tbl_leads',
  title: 'Partner Inquiry',
  createdAtMs: 1_700_000_000_000,
  createdBy: 'owner-1',
  rateLimit: { windowMs: 3_600_000, maxPerSourcePerWindow: 5, maxPerLinkPerWindow: 50 },
  fields: [
    { key: 'name', label: 'Full name', kind: 'text', required: true, maxLength: 120 },
    { key: 'email', label: 'Work email', kind: 'email', required: true, targetColumn: 'contact_email' },
  ],
})

const res = submitIntake(state, {
  linkId: 'lead-form',
  token: 'example_form_token_0000',
  sourceKey: 'ip-hash-01',
  submissionId: 'sub-001',
  nowMs: 1_700_000_001_000,
  payload: { name: 'Alex Morgan', email: 'alex@example.com' },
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
