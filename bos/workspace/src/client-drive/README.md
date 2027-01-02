# Client Media Drive

Pure domain model for a client-scoped media drive featuring strict tenant isolation, path-traversal-proof relative paths, SHA-256 checksum deduplication, review receipts, archive/restore transitions, and a first-class `"new"` inbox list.

The rules (exported by [index.ts](index.ts)) hold no object storage SDKs, filesystem calls, routes or clocks. The host owns blob storage, authentication, persistence, and injected timestamps. The page stands on top of it.

## In the app

- **Page**: `#/client-drive`. It is one of the pages a business picks in Settings.
- **48 hours**: a file nobody has looked at for two days says so on its row and on the client's own page, and stands once a client on Home for whoever looks after them and for an owner.
- **Records**: `driveitem`, `drivemark` (`kinds.ts`), in the same database as everything else.
- **How**: Put files in the drive of one client. What somebody has not looked at stands under New. Until a file was looked at, its preview has the business, the client and "Not looked at yet" written across it; the file itself stays as it came.
- **The server refuses** (`server.ts`, by the same rules through `kept.ts`): a file that hangs on another client, a file moved to another client, the same file twice in one drive, a path that climbs out of its folder, a mark in somebody else's name.

## Guarantees

- **Strict client isolation**: Every item and reviewer watermark is bound to a single `clientId`. Any cross-client lookup, upload collision, seen receipt, archive, restore, or audit query fails closed with `CROSS_CLIENT_DRIVE_FORBIDDEN`.
- **Safe normalized relative paths**: `normalizeDrivePath` refuses null bytes, control characters, backslashes, leading slashes, Windows drive letters, percent-encoded traversals, `.` / `..` segments, and trailing slashes while normalizing valid relative paths cleanly.
- **Byte, MIME, & SHA-256 validation**: Enforces an explicit media MIME allowlist, positive `byteLength <= maxFileBytes`, and 64-character lowercase SHA-256 hex digests. Active items within the same `clientId` deduplicate by SHA-256 without ever sharing across clients.
- **First-class `"new"` inbox**: `listNewDriveItems` returns active client items that are either unreviewed (`status === 'new'`) or uploaded after a reviewer's watermark (excluding items that reviewer already marked seen), sorted newest-first with deterministic codepoint `id` tie-breaking.
- **Explicit lifecycle & audit trail**: `markDriveItemSeen`, `archiveDriveItem`, `restoreDriveItem`, and `advanceReviewerWatermark` enforce fail-closed state transitions and append immutable sequenced audit entries.

## Usage

```ts
import {
  emptyClientDriveState,
  listNewDriveItems,
  markDriveItemSeen,
  uploadDriveItem,
} from './index.ts'

let state = emptyClientDriveState()
state = uploadDriveItem(state, {
  id: 'itm-001',
  clientId: 'client-north',
  path: 'campaigns/spring/hero-cut.mp4',
  mimeType: 'video/mp4',
  byteLength: 14_500_000,
  sha256: 'a'.repeat(64),
  storageRef: 'drive/client-north/itm-001.mp4',
  uploadedBy: 'creator-1',
  uploadedAtMs: 1_700_000_000_000,
}).state

const inbox = listNewDriveItems(state, {
  clientId: 'client-north',
  reviewerId: 'editor-1',
})

state = markDriveItemSeen(state, {
  clientId: 'client-north',
  itemId: 'itm-001',
  reviewerId: 'editor-1',
  seenAtMs: 1_700_000_060_000,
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

## Google Drive manifest

Workspace owners can read `GET /api/media/taxonomy` and preview a batch with
`POST /api/media/drive-import` using this JSON body.

```json
{
  "dryRun": true,
  "manifest": [{
    "fileId": "example-1",
    "name": "hero.jpg",
    "folderPath": "Sản phẩm/Cửa nhựa/Màu trắng",
    "mimeType": "image/jpeg",
    "sizeBytes": 400,
    "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "modifiedTime": "2026-01-01T00:00:00Z",
    "labels": { "channel": "web" }
  }]
}
```

Use the real export checksum and UTC timestamp. For a root file use an empty folder path.
Optional fields are `labels` and an HTTPS Google Drive `webViewLink`. Explicit labels override path hints.
Rights default to `needs_review`. Preview is the default. Set `dryRun` to false to commit accepted rows.
The library stores workspace metadata only and trusts the export for file contents. It does not
download files, verify their bytes or grant access to Drive. The domain importer accepts a
`maxFileBytes` option and otherwise uses the drive policy. Search with
`GET /api/media/library?channel=web&colourSlug=trang&q=cua`.
