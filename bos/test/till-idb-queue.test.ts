import { createHash } from 'node:crypto'
import { serverSource } from '../workspace/src/base/server.ts'
import type { Box } from '../workspace/src/base/box.ts'
import type { Change, Kind, Order, TillId, TillReceipt } from '../workspace/src/base/model.ts'
import { takenIn } from '../workspace/src/proof/numbers.ts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { indexedTill, tillQueue, type Kept, type Sale, type TillStore } from '../workspace/src/till/kept.ts'

const sale = (id: string): Kept => ({ id, by: 'cashier', at: 1, step: [] })
function disk() {
  let rows = new Map<string, Sale>()
  const synced = new Set<string>()
  const store: TillStore & { fault?: 'quota' | 'crash' | 'ack' } = {
    async append(one) {
      const key = one.idempotencyKey
      if (synced.has(key) || rows.has(key)) return false
      if (store.fault === 'quota') throw new DOMException('full', 'QuotaExceededError')
      const transaction = new Map(rows)
      transaction.set(key, structuredClone(one))
      if (store.fault === 'crash') throw new Error('aborted before commit')
      rows = transaction
      return true
    },
    async pending() { return structuredClone([...rows.values()]) },
    async ack(key) {
      if (store.fault === 'ack') throw new Error('lost acknowledgement')
      if (rows.delete(key)) synced.add(key)
    },
    async amend(one) { if (rows.has(one.idempotencyKey)) rows.set(one.idempotencyKey, one) },
  }
  return store
}

it('rejects quota errors and catches a planted swallow', async () => {
  const store = disk(), queue = tillQueue(store)
  store.fault = 'quota'
  const proof = (append: () => Promise<boolean>) => expect(append()).rejects.toMatchObject({ name: 'QuotaExceededError' })
  await proof(() => queue.enqueue(sale('a')))
  await expect(proof(() => queue.enqueue(sale('a')).catch(() => true))).rejects.toThrow()
  expect(await queue.pending()).toEqual([])
})
it('recovers the complete ordered prefix after a mid-write crash and retry', async () => {
  const store = disk(), queue = tillQueue(store)
  for (const id of ['z', 'a', 'b']) await queue.enqueue(sale(id))
  store.fault = 'crash'
  await expect(queue.enqueue(sale('c'))).rejects.toThrow('before commit')
  delete store.fault
  const next = tillQueue(store)
  expect((await next.pending()).map(one => one.id)).toEqual(['z', 'a', 'b'])
  await next.enqueue(sale('c'))
  expect(await next.enqueue(sale('a'))).toBe(false)
  expect((await tillQueue(store).pending()).map(one => one.idempotencyKey)).toEqual(['z', 'a', 'b', 'c'])
})
it('serializes replay, keeps unacknowledged sales and reuses the ledger key on retry', async () => {
  const store = disk(), queue = tillQueue(store), ledger = new Map<string, Sale>(), calls: string[] = []
  const deliver = async (one: Sale) => {
    calls.push(one.idempotencyKey)
    if (!ledger.has(one.idempotencyKey)) ledger.set(one.idempotencyKey, one)
  }
  await queue.enqueue(sale('sale'))
  store.fault = 'ack'
  await expect(queue.replay(deliver)).rejects.toThrow('lost acknowledgement')
  expect(await queue.pending()).toHaveLength(1)
  delete store.fault
  const next = tillQueue(store)
  await Promise.all([next.replay(deliver), next.replay(deliver)])
  expect(calls).toEqual(['sale', 'sale'])
  expect(ledger.size).toBe(1)
  expect(await next.enqueue(sale('sale'))).toBe(false)
  expect(await next.pending()).toEqual([])
})

const scoped = (id: string): Kept => ({ ...sale(id), scope: { id, installationId: 'shop', house: 'house', principal: 'cashier' } })
const receiptFor = (id: string) => ({ id, at: 1, fingerprint: 'a'.repeat(64) })

it('freezes the sale before an asynchronous append and refuses corrupt identities on restart', async () => {
  const store = disk(), append = store.append
  store.append = async one => { await Promise.resolve(); return append(one) }
  const original = scoped('first'), writing = tillQueue(store).enqueue(original)
  original.scope!.principal = 'another cashier'
  await expect(writing).resolves.toBe(true)
  const [saved] = await tillQueue(store).pending()
  expect(saved!.scope).toEqual(scoped('first').scope)
  await store.amend({ ...saved!, scope: { ...saved!.scope!, id: 'other' } })
  const deliver = vi.fn()
  await expect(tillQueue(store).replay(deliver)).rejects.toThrow('Invalid till sale identity')
  expect(deliver).not.toHaveBeenCalled()
  expect(await store.pending()).toHaveLength(1)
})

it('keeps scoped sales in order across a missing receipt, a mismatched receipt and an ACK crash', async () => {
  const store = disk(), queue = tillQueue(store), ledger = new Set<string>()
  await queue.enqueue(scoped('first'))
  await queue.enqueue(scoped('second'))
  await expect(queue.replay(async () => {})).rejects.toThrow('receipt')
  await expect(queue.replay(async () => receiptFor('other'))).rejects.toThrow('receipt')
  const deliver = vi.fn(async (one: Sale) => {
    ledger.add(one.idempotencyKey)
    return receiptFor(one.id)
  })
  store.fault = 'ack'
  await expect(queue.replay(deliver)).rejects.toThrow('lost acknowledgement')
  delete store.fault
  const restarted = tillQueue(store)
  expect((await restarted.pending()).map(one => one.id)).toEqual(['first', 'second'])
  await Promise.all([restarted.replay(deliver), restarted.replay(deliver)])
  expect(deliver.mock.calls.map(([one]) => one.id)).toEqual(['first', 'first', 'second'])
  expect(ledger.size).toBe(2)
  expect(await tillQueue(store).enqueue(scoped('first'))).toBe(false)
  expect(await restarted.pending()).toEqual([])
})

it('reopens IndexedDB after an unexpected close and atomically retries an aborted receipt and deletion', async () => {
  const one = { ...scoped('a'), idempotencyKey: JSON.stringify(['shop', 'house', 'cashier', 'a']) }
  let rows = [one], ack: unknown, crash = true, close!: () => void
  // Each transaction sees a private copy. Crash after both requests, before the commit event.
  const open = vi.fn(() => {
    const db = {
      onclose: () => {},
      transaction(names: string[], mode: string, options: IDBTransactionOptions) {
        expect(names).toEqual(['sales', 'acks'])
        expect(options.durability).toBe('strict')
        let next = rows, saved = ack
        const tx = {
          oncomplete: () => {}, onabort: () => {}, error: new DOMException('crash', 'AbortError'),
          objectStore: (name: string) => name === 'acks' ? {
            put(value: unknown, key: string) { expect(key).toBe(one.idempotencyKey); saved = value },
          } : {
            index: () => ({ getKey: (key: string) => request(rows.find(row => row.idempotencyKey === key) && 1) }),
            getAll: () => request(structuredClone(rows)),
            delete(key: number) { expect(key).toBe(1); next = [] },
          },
        }
        function request(result: unknown) {
          const req = { result, onsuccess: () => {} }
          queueMicrotask(() => {
            req.onsuccess()
            if (mode === 'readwrite' && crash) { tx.onabort(); return }
            rows = next; ack = saved; tx.oncomplete()
          })
          return req
        }
        return tx
      },
    }
    close = () => db.onclose()
    const req = { result: db, onsuccess: () => {} }
    queueMicrotask(() => req.onsuccess())
    return req
  })
  vi.stubGlobal('indexedDB', { open })
  try {
    const queue = tillQueue(indexedTill()), deliver = vi.fn(async () => receiptFor('a'))
    await expect(queue.replay(deliver)).rejects.toMatchObject({ name: 'AbortError' })
    expect(ack).toBeUndefined()
    close()
    expect(await queue.pending()).toEqual([one])
    expect(open).toHaveBeenCalledTimes(2)
    crash = false
    await tillQueue(indexedTill()).replay(deliver)
    expect(ack).toEqual(receiptFor('a'))
    expect(await queue.pending()).toEqual([])
    expect(deliver).toHaveBeenCalledTimes(2)
  } finally { vi.unstubAllGlobals() }
})

it('does not turn IDB request success into an early commit, even when abort follows add', async () => {
  // The request queue drains before the browser issues the transaction event.
  let added!: () => void
  const requestDone = new Promise<void>(resolve => { added = resolve })
  let abort!: () => void
  const fake = {
    open() {
      const request = { onsuccess: () => {}, result: {
        transaction(_stores: string[], _mode: string, options: IDBTransactionOptions) {
          expect(options.durability).toBe('strict')
          const store = {
            index: () => store,
            getKey() {
              const found = { result: undefined, onsuccess: () => {} }
              queueMicrotask(() => found.onsuccess())
              return found
            },
            add() { added() },
          }
          const tx = { error: new DOMException('rolled back', 'AbortError'), onabort: () => {}, objectStore: () => store }
          abort = () => tx.onabort()
          return tx
        },
      } }
      queueMicrotask(() => request.onsuccess())
      return request
    },
  }
  const previous = globalThis.indexedDB
  try {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: fake })
    const pending = tillQueue(indexedTill()).enqueue(sale('pending'))
    await requestDone
    const stillSaving = async (work: Promise<boolean>) => expect(await Promise.race([work, Promise.resolve('waiting')])).toBe('waiting')
    await stillSaving(pending)
    await expect(stillSaving(Promise.resolve(true))).rejects.toThrow()
    abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  } finally {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: previous })
    else Reflect.deleteProperty(globalThis, 'indexedDB')
  }
})

it('posts a sale larger than the ordinary 1500-change batch once, and checks its receipt', async () => {
  const till = { id: 'large', installationId: 'test', house: 'house', principal: 'cashier' }
  const changes: Change[] = Array.from({ length: 1501 }, (_, i) => ({
    id: String(i), item: String(i), of: 'payment', at: 1, by: 'cashier', was: null,
    now: { id: String(i), by: 'cashier', at: 1, amount: 1, dir: 'in', way: 'cash', currency: 'USD', for: 'part' },
  }))
  const original = globalThis.fetch, requests: unknown[] = []
  const receipt = { id: till.id, at: changes.length, fingerprint: createHash('sha256').update(JSON.stringify(changes)).digest('hex') }
  try {
    globalThis.fetch = vi.fn(async (_url, init) => {
      if (!init?.body) return Response.json({ held: {}, installationId: till.installationId, at: 0 })
      requests.push(JSON.parse(String(init.body)))
      return Response.json(receipt)
    }) as typeof fetch
    const source = serverSource()
    await source.read()
    expect(await source.writeTill!(till, changes)).toEqual(receipt)
    expect(requests).toEqual([{ till, changes }])
    receipt.fingerprint = '0'.repeat(64)
    await expect(source.writeTill!(till, changes)).rejects.toThrow('Wrong till receipt')
  } finally { globalThis.fetch = original }
})

/** The disk of one browser, the same for each page of it. `full`: nothing that lies there can be written again. */
function drive() {
  const sales = new Map<number, Sale>(), acks = new Map<string, unknown>(), is = { full: false, rows: () => [...sales.values()] }
  let next = 1, made = false
  const db = {
    createObjectStore: () => ({ createIndex() {} }),
    transaction() {
      let open = 0, over = false
      const ask = (result?: unknown) => { open++; const req = { result, onsuccess() {} }; queueMicrotask(() => { if (over) return; req.onsuccess(); if (!--open) queueMicrotask(() => { if (!over) { over = true; tx.oncomplete() } }) }); return req }
      const key = (of: string) => [...sales].find(([, one]) => one.idempotencyKey === of)?.[0]
      const tx = { error: null as unknown, oncomplete() {}, onabort() {}, abort() { over = true; queueMicrotask(() => tx.onabort()) }, objectStore: (name: string) => (name === 'acks'
        ? { getKey: (of: string) => ask(acks.has(of) ? of : undefined), put: (one: unknown, of: string) => { acks.set(of, one); return ask() } }
        : { transaction: tx, index: () => ({ getKey: (of: string) => ask(key(of)) }), add: (one: Sale) => { sales.set(next++, structuredClone(one)); return ask() }, getAll: () => ask(structuredClone([...sales.values()])), delete: (at: number) => { sales.delete(at); return ask() },
            put: (one: Sale, at: number) => { if (is.full) { tx.error = new DOMException('full', 'QuotaExceededError'); tx.abort(); return ask() } sales.set(at, structuredClone(one)); return ask() } }) }
      return tx
    },
  }
  const local = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (of: string) => local.get(of) ?? null, setItem: (of: string, one: string) => { local.set(of, one) }, removeItem: (of: string) => { local.delete(of) } })
  vi.stubGlobal('indexedDB', { open() { const req = { result: db, onupgradeneeded() {}, onsuccess() {} }; queueMicrotask(() => { if (!made) { made = true; req.onupgradeneeded() } req.onsuccess() }); return req } })
  return Object.assign(is, { local })
}
const LINES = [{ id: 'a', words: 'Đèn gốm', count: 1, price: 100_000, tax: '0' }], numberIn = (step: Change[]) => (step.find((one) => one.of === 'order' && one.now)?.now as Order | undefined)?.number
/** The book, with the rule for numbers and the receipts of the real one. `away`: so many requests do not arrive. `lost`: so many answers do not. `greedy`: whatever number is free, somebody has it a moment later. */
function shop(disk: ReturnType<typeof drive>, numbers: string[]) {
  const orders = new Map<string, Order>(numbers.map((number, n) => [`other${n}`, { id: `other${n}`, number } as Order])), receipts = new Map<string, { bytes: string; receipt: TillReceipt }>(), pages = new Set<Box>()
  const is = { away: 0, lost: 0, greedy: false, sent: [] as (string | undefined)[][], orders, numbers: () => Object.fromEntries([...orders.values()].map((one) => [one.id, one.number])), pages }
  const source = ({ Away, Taken }: typeof import('../workspace/src/base/model.ts')) => ({
    rules: {}, installationId: 'shop', read: async () => ({}), write: async () => {},
    async writeTill(till: TillId, step: Change[]) {
      const row = disk.rows().find((one) => one.id === till.id); is.sent.push([numberIn(step), row && numberIn(row.step)]); await Promise.resolve()
      if (is.away > 0) { is.away--; throw new Away('No connection') }
      const bytes = JSON.stringify(step), had = receipts.get(till.id)
      if (had && had.bytes !== bytes) throw Object.assign(new Error('This till request conflicts with a previous sale.'), { status: 409 })
      if (had) return had.receipt
      const free = takenIn({ all: (of: Kind) => (of === 'order' ? [...orders.values()] : []), one: () => undefined } as never, step)
      if (free.length) { if (is.greedy) for (const { number } of free) orders.set(`fast ${number}`, { id: `fast ${number}`, number } as Order); throw new Taken('That number is taken.', free) }
      for (const { of, item, now } of step) if (of === 'order') orders.set(item, now as Order)
      const receipt = { id: till.id, at: receipts.size + 1, fingerprint: 'b'.repeat(64) }; receipts.set(till.id, { bytes, receipt }); for (const box of pages) box.hear(structuredClone(step))
      if (is.lost > 0) { is.lost--; throw new Away('No answer') }
      return receipt
    },
  })
  return Object.assign(is, { source })
}
/** A page of that browser: its own code, its own box, the disk of all of them. */
async function page(book: ReturnType<typeof shop>) {
  vi.resetModules()
  const [kept, model, { Box }, { memorySource }, { bare }, acts, { numberFor }] = await Promise.all([import('../workspace/src/till/kept.ts'), import('../workspace/src/base/model.ts'), import('../workspace/src/base/box.ts'), import('../workspace/src/base/browser.ts'), import('../workspace/src/bare.ts'), import('../workspace/src/till/acts.ts'), import('../workspace/src/till/number.ts')])
  const first = new Box(memorySource(), bare({ name: 'Mẫu', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'ann', name: 'Ann' }))
  first.put('drawer', { id: 'd1', till: 'Quầy 1', currency: 'VND', by: 'ann', at: 1, float: 0, moves: [] })
  const drawer = first.one('drawer', 'd1')!, box = new Box(book.source(model) as never, Object.fromEntries(model.KINDS.map((kind) => [kind, first.all(kind)])) as never); box.me = 'ann'
  const still = async () => { for (let n = 0; n < 40; n++) { await new Promise((done) => setTimeout(done, 0)); await box.settled() } }
  const sell = (id: string, number: string, mode?: 'queue' | 'online') => kept.checkout(box, (draft) => acts.sell(draft, { id, lines: LINES, number }, [{ way: 'cash', amount: 100_000 }], drawer), mode)
  return { box, kept, drawer, still, sell, next: () => numberFor(box, 'Quầy 1'), number: (id: string) => box.one('order', id)?.number }
}
describe('a sale under a number that somebody else has', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('goes in under the free one by itself, and the disk has that one before it is sent again', async () => {
    const disk = drive(), book = shop(disk, ['1-0001']), till = await page(book)
    await till.sell('b1', '1-0001'); await till.still()
    expect(book.sent).toEqual([['1-0001', '1-0001'], ['1-0002', '1-0002']]); expect(book.numbers()).toEqual({ other0: '1-0001', b1: '1-0002' })
    expect(till.number('b1')).toBe('1-0002'); expect(till.box.saving.state).toBe('saved'); expect([till.kept.keptAll(), disk.rows()]).toEqual([[], []]); expect(till.kept.numberWas('b1')).toBe('1-0001')
  })
  it('gives the next sale of this till a number that is free, also to somebody who sees no other sales', async () => {
    const disk = drive(), book = shop(disk, ['1-0041']), till = await page(book)
    await till.sell('b1', '1-0007'); await till.sell('b2', '1-0041'); await till.still(); expect(till.number('b2')).toBe('1-0042')
    expect((await page(book)).next()).toBe('1-0043')
  })
  it('goes in after a long time without a connection, whatever that took', async () => {
    const browser = new EventTarget(); vi.stubGlobal('window', browser)
    const disk = drive(), book = shop(disk, ['1-0001']), till = await page(book); book.away = 7
    await till.sell('b1', '1-0001'); await till.still()
    for (let n = 0; n < 7; n++) { expect(till.box.saving.state).toBe('waiting'); browser.dispatchEvent(new Event('online')); await till.still() }
    expect(book.numbers()).toEqual({ other0: '1-0001', b1: '1-0002' }); expect([till.number('b1'), till.box.saving.state, disk.rows()]).toEqual(['1-0002', 'saved', []]); till.box.dispose()
  })
  it('tries five free numbers, then says why it is not in, and it is not lost', async () => {
    const disk = drive(), book = shop(disk, ['1-0001']), till = await page(book); book.greedy = true
    await till.sell('b1', '1-0001'); await till.still()
    expect(book.sent.map(([number]) => number)).toEqual(['1-0001', '1-0002', '1-0003', '1-0004', '1-0005', '1-0006']); expect(till.box.saving).toMatchObject({ state: 'refused', why: 'That number is taken.' })
    expect(disk.rows().map((one) => [one.id, one.why, numberIn(one.step)])).toEqual([['sale/b1', 'That number is taken.', '1-0006']]); expect(till.kept.keptAll().map((one) => one.why)).toEqual(['That number is taken.'])
    book.greedy = false; await till.kept.putIn(till.box, 'sale/b1', till.drawer); await till.still(); expect(book.numbers().b1).toBe('1-0008'); expect(till.number('b1')).toBe('1-0008'); expect(disk.rows()).toEqual([])
  })
  it('is not sent under a number the disk could not take', async () => {
    const disk = drive(), book = shop(disk, ['1-0001']), till = await page(book); disk.full = true
    await till.sell('b1', '1-0001'); await till.still(); expect(book.sent).toHaveLength(1); expect(till.box.saving.state).toBe('waiting'); expect(disk.rows().map((one) => one.why)).toEqual([undefined])
    disk.full = false; till.box.retry(); await till.still(); expect(book.sent.map(([number]) => number)).toEqual(['1-0001', '1-0001', '1-0002']); expect(book.numbers().b1).toBe('1-0002')
  })
  it('is sent by the next page under the new number, and is in once when only the answer was lost', async () => {
    const disk = drive(), book = shop(disk, ['1-0001']), till = await page(book)
    await till.sell('b1', '1-0001'); book.lost = 1; await till.still(); expect(till.box.saving.state).toBe('waiting'); expect(disk.rows().map((one) => numberIn(one.step))).toEqual(['1-0002'])
    const later = await page(book); await later.kept.sendKept(later.box); await later.still(); expect(book.sent.at(-1)).toEqual(['1-0002', '1-0002']); expect(book.numbers()).toEqual({ other0: '1-0001', b1: '1-0002' }); expect(disk.rows()).toEqual([])
  })
  it('takes the free one too where the answer of the book is waited for, and stops after five', async () => {
    const disk = drive(), book = shop(disk, ['1-0001']), till = await page(book)
    await till.sell('b1', '1-0001', 'online'); expect(book.sent.map(([number]) => number)).toEqual(['1-0001', '1-0002']); expect([till.number('b1'), book.numbers().b1, disk.rows()]).toEqual(['1-0002', '1-0002', []]); expect(till.kept.numberWas('b1')).toBeUndefined()
    book.greedy = true; book.sent.length = 0; await expect(till.sell('b2', '1-0001', 'online')).rejects.toThrow('taken'); expect(book.sent).toHaveLength(6); expect([till.number('b2'), book.numbers().b2]).toEqual([undefined, undefined])
  })
  it('is in once, and nothing hangs, when two pages of one browser send it at the same moment', async () => {
    const disk = drive(), book = shop(disk, ['1-0001']), one = await page(book); book.away = 1; await one.sell('b1', '1-0001'); await one.still()
    const two = await page(book); book.pages.add(one.box).add(two.box); void two.kept.sendKept(two.box); await Promise.resolve(); one.box.retry(); await one.still(); await two.still(); one.box.retry(); two.box.retry(); await one.still(); await two.still()
    const { b1 } = book.numbers(); expect(b1).toBe('1-0002'); expect([one.box.saving.state, two.box.saving.state]).toEqual(['saved', 'saved']); expect([one.number('b1'), two.number('b1')]).toEqual([b1, b1])
    expect([one.kept.keptAll(), two.kept.keptAll(), disk.rows()]).toEqual([[], [], []]); expect(Object.keys(book.numbers())).toEqual(['other0', 'b1'])
  })
})
