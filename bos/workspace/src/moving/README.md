# Moving a whole business in

For an owner: **Settings → Data → Move a business in** (**Cài đặt → Dữ liệu**). Choose the file, read what would come, press **Bring it in**. While it
runs the workspace is shut for everybody, and shop pages say they are back in a moment. A whole copy is made first. Afterwards the page says where the
things are and turns on a place that was off, and it offers three ways on: take it back, write the changes for the old system, or go back to a copy.

## The file

One JSON value a line (`format.ts` has every field): first what it is, then a line for each record, last what all of it adds up to. Money is whole
units of the smallest coin (a đồng, a cent). Write it with `writer`, which counts the sums and the seal itself:

```ts
import { writer } from './format.ts'
const out = writer('shop.jsonl', { format: 'business-records', version: 1, source: 'old-till/quay', made: Date.now(), kind: 'whole', name: 'Quay', currency: 'GBP', digits: 2 })
out.line({ area: 'customer', id: 'c1', name: 'Invented Buyer' })
out.end({ theirs: 0, ours: 0 }) // what customers owe, and what we owe, by the old system
```

`madeUp` in `made-up.ts` writes a made-up business of any size to try it with. A later file from the same `source` brings only what changed.

## From a command line, with the app stopped

```sh
npm start -- move-in shop.jsonl --dry                      # looks, and writes nothing
npm start -- move-in shop.jsonl --leave order/1041         # brings it in without that line
npm start -- move-undo                                     # takes the last one back; --keep leaves what was used since
npm start -- move-back changes.jsonl                       # what was made or changed here, for the old system
```

## What holds

- All or nothing: it is counted again from what is stored, and one coin off stops it.
- Work done here is never thrown away on the way. What the server writes by itself (the step of a product, the tier of a customer) is nobody's work.
- Only an owner, who shows again that it is them (`door.ts`). Nothing is written that was not looked at (`desk.ts`).

From `packages/siso-blocks`: `npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-moving-business.test.ts bos/test/workspace-moving-page.test.ts bos/test/workspace-moving-command.test.ts`.
