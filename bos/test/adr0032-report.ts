// The report is a separate HTTP client sharing the machine with the server.
// Keep its JSON parsing, order arithmetic and garbage collection off the server's event loop.
import assert from 'node:assert/strict'
import { parentPort, workerData } from 'node:worker_threads'
import { PAGED, type Order } from '../workspace/src/base/model.ts'
import type { Opening } from '../workspace/src/base/opening.ts'
import { sumOf } from '../workspace/src/base/order-sum.ts'

const { origin, cookie, customers, mark } = workerData
const get = async <T,>(path: string): Promise<T> => {
  const response = await fetch(origin + '/api' + path, { headers: { origin, cookie } })
  assert.equal(response.status, 200)
  return response.json() as Promise<T>
}
const boot = await get<Opening>('/boot?parts=1')
await get('/parts?key=' + boot.parts)
let n = 0, total = 0
for (const kind of [...PAGED].reverse()) {
  let cursor: string | null = [boot.parts, kind, 0].join(':'), count = 0
  while (cursor) {
    // Customers sort before products. Share the actual cursor for the first page of products.
    if (kind === 'row' && count === customers) parentPort!.postMessage({ products: cursor })
    const page: { at: number; rows: { id: string }[]; nextCursor: string | null } =
      await get('/k/' + kind + '?limit=2000&cursor=' + encodeURIComponent(cursor))
    assert.equal(page.at, boot.at)
    count += page.rows.length
    if (kind === 'order') for (const order of page.rows as Order[]) {
      if (order.id.startsWith(mark + '-')) { n++; total += sumOf(order).all }
    }
    cursor = page.nextCursor
  }
  assert.equal(count, boot.counts![kind])
}
parentPort!.postMessage({ n, total })
