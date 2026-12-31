# Monthly Content Targets

Pure domain logic for defining per-client, per-channel monthly content targets and measuring exact progress using verified real published posts only.

The rules (exported by [index.ts](index.ts)) hold no routes, database drivers, timers or network calls. The host owns persistence, external platform verification, and deterministic clock injection (`nowMs`). The page stands on top of it.

## In the app

- **Page**: `#/targets`. It is one of the pages a business picks in Settings.
- **Records**: `posttarget`, `clientpost` (`kinds.ts`), in the same database as everything else.
- **How**: Say how many posts an account gets in a month. Add posts, and their link once they are out. A post counts when somebody else looked at it, or when its views were read on that account in Post views.
- **The server refuses** (`server.ts`, by the same rules through `kept.ts`): a word on one's own post, a post that is out without its https link, a day still to come, the same post twice, an account of another client.

## Guarantees

- **Exact half-open month boundaries**: Resolves `[monthStartMs, monthEndMs)` in UTC or any valid IANA timezone (including DST transitions) down to exact millisecond boundaries.
- **Verified real published posts only**: Counts a post only when `status === "published"`, `verified === true`, not deleted or retracted, with a non-empty `externalPostId`, valid `https://` `externalUrl`, matching `clientId` and `channelId`, allowed `platform`/`contentKind`, and `monthStartMs <= publishedAtMs < monthEndMs` with `publishedAtMs <= nowMs`.
- **Zero silent drops**: Every excluded candidate is returned in `excludedPosts` with an explicit `PostExclusionReason` (`NOT_PUBLISHED_DRAFT`, `POST_DELETED_OR_RETRACTED`, `DUPLICATE_EXTERNAL_POST`, `CLIENT_MISMATCH`, `OUT_OF_WINDOW_BEFORE`, `OUT_OF_WINDOW_AFTER`, `FUTURE_PUBLISHED_AT`, etc.), preserving `countedPosts.length + excludedPosts.length === inputPosts.length`.
- **Integer basis-point progress and deterministic pacing**: Computes exact integer `counted`, `target`, `remaining`, `surplus`, `met`, floored `completionBps` (`0..10000+`), and pro-rata daily pacing against the injected `nowMs`.

## Usage

```ts
import { defineMonthlyTarget, emptyTargetsState, evaluateMonthlyTarget } from './index.ts'

let state = emptyTargetsState()
state = defineMonthlyTarget(state, {
  id: 'tgt-northstar-2026-03',
  clientId: 'client-northstar',
  channelId: 'ch-social-main',
  month: '2026-03',
  timeZone: 'UTC',
  targetCount: 20,
  allowedPlatforms: ['instagram', 'youtube'],
  allowedContentKinds: ['reel', 'short'],
  nowMs: Date.UTC(2026, 2, 1, 0, 0, 0),
  createdBy: 'owner-1',
})

const report = evaluateMonthlyTarget(
  state,
  'tgt-northstar-2026-03',
  [
    {
      id: 'post-001',
      clientId: 'client-northstar',
      channelId: 'ch-social-main',
      platform: 'instagram',
      contentKind: 'reel',
      status: 'published',
      verified: true,
      externalPostId: 'ig-9001',
      externalUrl: 'https://social.example/reel/ig-9001',
      publishedAtMs: Date.UTC(2026, 2, 2, 12, 0, 0),
    },
  ],
  Date.UTC(2026, 2, 15, 0, 0, 0),
)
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

Beside the month's number a target may have a weekly goal and a most-a-day. A post over the day's number is asked about before it is taken, never refused.
