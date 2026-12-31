// Adversarial checks for every reused total, search index and paged snapshot:
// two people with different rights never share cached results, and an agent-door write,
// a sheet import, an undo/restore, and a new day must all clear reused answers.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { forgetOpened } from '../workspace/src/base/alike.ts'
import type { Bill, Change, Held, Order, Payment, Person, Role, Row, Table } from '../workspace/src/base/model.ts'
import { findAll } from '../workspace/src/finds.tsx'
import { turnBack } from '../workspace/src/order-rules/acts.ts'
import { viewTill } from '../workspace/src/order-rules/pay.ts'
import { FULL, READ } from '../workspace/src/roles/things.ts'
import { bring } from '../workspace/src/sheets-in/bring.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import * as foundation from '../workspace/src/server/foundation.ts'
import { overviewReader } from '../workspace/src/server/overview.ts'
import { serve, type Served, type Serving } from '../workspace/src/server/server.ts'
import { owedLate } from '../workspace/src/today/board.ts'
import { came } from './workspace-ways-kit.ts'
import { secondYes } from './second-yes.ts'

const AT = 'http://reuse.test'
const folders: string[] = []
const opened: Served[] = []

function makeDir() {
  const dir = mkdtempSync(join(tmpdir(), 'reuse-safety-'))
  folders.push(dir)
  return dir
}

const STOCK_TABLE: Table = {
  id: 'goods',
  name: 'Goods',
  one: 'Item',
  icon: 'Package',
  order: 1,
  by: 'ann',
  at: 1,
  views: [],
  stock: { field: 'qty', low: 'low', moves: [] },
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'qty', name: 'Qty', type: 'number' },
    { id: 'low', name: 'Low', type: 'number' },
  ],
}

const SALES_ONLY_ROLE: Role = {
  id: 'sales-only',
  name: 'Sales only',
  icon: 'Boxes',
  order: 1,
  opens: ['docs'],
  parts: { docs: READ },
  tables: {},
  by: 'ann',
  at: 1,
}

const NO_STOCK_ROLE: Role = {
  id: 'no-stock',
  name: 'No stock',
  icon: 'Boxes',
  order: 2,
  opens: ['orders', 'money'],
  parts: { orders: FULL, bills: FULL, docs: READ },
  tables: {},
  by: 'ann',
  at: 1,
}

function fixture(today = '2026-12-27', at = Date.parse('2026-12-27T10:00:00Z')): Held {
  const base = bare({ name: 'Reuse Shop', currency: 'GBP', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
  const people: Person[] = [
    ...base.person!,
    { id: 'ben', name: 'Ben', role: 'Clerk', team: 'Floor', email: 'ben@reuse.test', access: 'member', roles: ['sales-only'] },
    { id: 'cora', name: 'Cora', role: 'Accounts', team: 'Finance', email: 'cora@reuse.test', access: 'member', roles: ['no-stock'] },
    { id: 'scout', name: 'Scout', role: 'Agent', team: 'Ops', email: '', access: 'owner', agent: true, may: { rows: 'alone', money: 'alone', pages: 'alone' } },
  ]
  const row: Row = { id: 'sku1', table: 'goods', order: 1, values: { name: 'Brass Kettle', qty: 5, low: 2 }, by: 'ann', at, made: at }
  const order: Order = {
    id: 'ord1',
    number: '1001',
    who: 'Harbour Cafe',
    state: 'confirmed',
    steps: [{ id: 'st1', to: 'confirmed', by: 'ann', at }],
    currency: 'GBP',
    lines: [{ id: 'l1', words: 'Brass Kettle', price: 1200, count: 1, tax: '0' }],
    by: 'ann',
    at,
  }
  const overdue: Bill = {
    id: 'bill1',
    way: 'in',
    number: 'INV-0001',
    order: 'ord1',
    who: 'Harbour Cafe',
    lines: [{ id: 'bl1', words: 'Brass Kettle', count: 1, price: 1200 }],
    tax: '0',
    currency: 'GBP',
    sent: '2026-12-10',
    due: '2026-12-20',
    state: 'sent',
    by: 'ann',
    at,
  }
  const dueToday: Bill = {
    id: 'bill2',
    way: 'in',
    number: 'INV-0002',
    who: 'Dock Bakery',
    lines: [{ id: 'bl2', words: 'Flour Sack', count: 1, price: 850 }],
    tax: '0',
    currency: 'GBP',
    sent: '2026-12-20',
    due: today,
    state: 'sent',
    by: 'ann',
    at,
  }
  return {
    ...base,
    person: people,
    role: [SALES_ONLY_ROLE, NO_STOCK_ROLE],
    table: [STOCK_TABLE],
    row: [row],
    order: [order],
    bill: [overdue, dueToday],
    payment: [],
    drawer: [{ id: 'dr1', till: 'Main', currency: 'GBP', float: 5000, moves: [], by: 'ann', at }],
    doc: [
      { id: 'pub1', title: 'Opening Checklist', icon: 'FileText', parent: null, order: 0, made: at, body: [], by: 'ann', at },
      { id: 'priv1', title: 'Executive Bonus Formula', icon: 'FileText', parent: null, order: 1, made: at, only: ['ann'], body: [], by: 'ann', at },
    ],
  }
}

async function openServer(first: () => Held, extra: Partial<Serving> = {}) {
  const os = await serve({
    keep: sqliteKeep(makeDir()),
    first,
    who: request => request.headers.get('x-user') ?? 'ann',
    ...extra,
  })
  opened.push(os)
  return os
}

const ask = (os: Served, who: string, method: string, path: string, body?: unknown) =>
  os.fetch(new Request(`${AT}${path}`, {
    method,
    headers: {
      origin: AT,
      'x-user': who,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }))

beforeEach(() => { setLocale('en'); forgetOpened() })
afterEach(async () => {
  vi.useRealTimers()
  while (opened.length) await opened.pop()!.close()
  while (folders.length) rmSync(folders.pop()!, { recursive: true, force: true })
})

describe('reused totals, search index and snapshots stay isolated and fresh', () => {
  it('never leaks cached overview or paged snapshots across people or View-As transitions', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    const os = await openServer(() => fixture())

    // Owner warms overview cache and snapshot store.
    const annBoot = await (await ask(os, 'ann', 'GET', '/api/boot?parts=1')).json()
    expect(annBoot.overview.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(annBoot.overview.shelf).toMatchObject({ kinds: 1, none: 0, order: 0 })
    expect(annBoot.parts).toBeTruthy()

    // Restricted member (cannot see bills/orders/stock) never sees owner's overview or snapshot.
    const benBoot = await (await ask(os, 'ben', 'GET', '/api/boot?parts=1')).json()
    expect(benBoot.overview).toBeUndefined()
    expect(benBoot.counts.bill).toBeUndefined()
    expect(benBoot.counts.row).toBeUndefined()
    expect((await ask(os, 'ben', 'GET', `/api/parts?key=${encodeURIComponent(annBoot.parts)}`)).status).toBe(400)
    expect((await ask(os, 'ben', 'GET', `/api/k/bill?cursor=${encodeURIComponent(annBoot.parts + ':bill:0')}`)).status).toBe(400)

    // Member who sees money but NOT the stock table gets their own overview (0 stock kinds), never owner's cached shelf.
    const coraBoot = await (await ask(os, 'cora', 'GET', '/api/boot?parts=1')).json()
    expect(coraBoot.overview.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(coraBoot.overview.shelf).toMatchObject({ kinds: 0, none: 0, order: 0 })

    // Owner enters View-As restricted role: prior owner snapshot is revoked, and /boot returns the role's restricted view.
    expect((await ask(os, 'ann', 'POST', '/api/looks', { role: 'sales-only' })).status).toBe(200)
    expect((await ask(os, 'ann', 'GET', `/api/parts?key=${encodeURIComponent(annBoot.parts)}`)).status).toBe(400)
    expect((await ask(os, 'ann', 'GET', `/api/k/bill?cursor=${encodeURIComponent(annBoot.parts + ':bill:0')}`)).status).toBe(400)
    const lookBoot = await (await ask(os, 'ann', 'GET', '/api/boot?parts=1')).json()
    expect(lookBoot.shell.who).toBe('as-a-role')
    expect(lookBoot.permissions.access).toBe('member')
    expect(lookBoot.overview).toBeUndefined()
    expect(lookBoot.counts.bill).toBeUndefined()
    expect(lookBoot.parts).toBeTruthy()

    // Leaving View-As revokes the role snapshot immediately and restores the owner's full overview.
    expect((await ask(os, 'ann', 'DELETE', '/api/looks')).status).toBe(200)
    expect((await ask(os, 'ann', 'GET', `/api/parts?key=${encodeURIComponent(lookBoot.parts)}`)).status).toBe(400)
    const backBoot = await (await ask(os, 'ann', 'GET', '/api/boot?parts=1')).json()
    expect(backBoot.shell.who).toBe('ann')
    expect(backBoot.overview.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(backBoot.overview.shelf).toMatchObject({ kinds: 1, none: 0, order: 0 })

    // Shrinking a doc's visibility while an owner views as a role revokes that role snapshot immediately.
    expect((await ask(os, 'ann', 'POST', '/api/looks', { role: 'sales-only' })).status).toBe(200)
    const roleLook = await (await ask(os, 'ann', 'GET', '/api/boot?parts=1')).json()
    expect((await ask(os, 'ann', 'GET', `/api/parts?key=${encodeURIComponent(roleLook.parts)}`)).status).toBe(200)
    const pubDoc = os.box.one('doc', 'pub1')!
    os.box.patch('doc', pubDoc.id, { only: ['ann'] })
    await os.box.settled()
    expect((await ask(os, 'ann', 'GET', `/api/parts?key=${encodeURIComponent(roleLook.parts)}`)).status).toBe(400)
    expect((await ask(os, 'ann', 'GET', `/api/k/doc?cursor=${encodeURIComponent(roleLook.parts + ':doc:0')}`)).status).toBe(400)
    expect((await ask(os, 'ann', 'DELETE', '/api/looks')).status).toBe(200)

    // Two people viewing /api/find get only their own search text.
    const annFind = await (await ask(os, 'ann', 'GET', '/api/find?q=executive')).json() as { hits: { id: string }[] }
    const benFind = await (await ask(os, 'ben', 'GET', '/api/find?q=executive')).json() as { hits: { id: string }[] }
    expect(annFind.hits.some(hit => hit.id === 'priv1')).toBe(true)
    expect(benFind.hits.some(hit => hit.id === 'priv1')).toBe(false)
  })

  it('ends an owner View-As session when the previewed person has their rights changed', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    const os = await openServer(() => fixture())

    // Owner views as Cora (no-stock role, can see bills/orders).
    expect((await ask(os, 'ann', 'POST', '/api/looks', { person: 'cora' })).status).toBe(200)
    const asCora = await (await ask(os, 'ann', 'GET', '/api/boot?parts=1')).json()
    expect(asCora.shell.who).toBe('cora')
    expect(asCora.overview.owed).toMatchObject({ cents: 1200, bills: 1 })

    // Cora's rights shrink to sales-only: the View-As session must end immediately.
    os.box.patch('person', 'cora', { roles: ['sales-only'] })
    await os.box.settled()
    expect((await ask(os, 'ann', 'GET', `/api/parts?key=${encodeURIComponent(asCora.parts)}`)).status).toBe(400)
    const after = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(after.shell.who).toBe('ann')
  })

  it('closes an open /api/own stream when the View-As target person loses rights', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    let cancelled = false
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode('open')) },
      cancel() { cancelled = true },
    })
    const os = await openServer(
      () => {
        const start = fixture()
        return {
          ...start,
          role: start.role!.map(one => one.id === 'no-stock' ? { ...one, opens: [...one.opens, 'stream'] } : one),
        }
      },
      { own: { stream: { open: async () => new Response(stream, { headers: { 'content-type': 'text/plain' } }) } } },
    )
    expect((await ask(os, 'ann', 'POST', '/api/looks', { person: 'cora' })).status).toBe(200)
    const res = await ask(os, 'ann', 'GET', '/api/own/stream/live')
    expect(res.status).toBe(200)
    const reader = res.body!.getReader()
    expect(new TextDecoder().decode((await reader.read()).value)).toBe('open')

    // Changing Cora's role must cancel the open View-As stream, not leave Ann receiving it.
    os.box.patch('person', 'cora', { roles: ['sales-only'] })
    await os.box.settled()
    expect(cancelled).toBe(true)
    expect((await reader.read()).done).toBe(true)
  })

  it('never leaks cached search text or viewTill totals across different rights or tightened access', () => {
    const start = fixture()
    const box = new Box(memorySource(), start)
    const modules = modulesFor('en')

    // Owner warms both search index and viewTill.
    expect(findAll(box, modules, 'executive bonus').some(hit => hit.id === 'priv1')).toBe(true)
    const annTill = viewTill(box)
    expect(annTill.bill(box.one('bill', 'bill1')!).owes).toBe(1200)

    // Switching projection to restricted member clears search index and viewTill.
    box.me = 'ben'
    expect(findAll(box, modules, 'executive bonus').some(hit => hit.id === 'priv1')).toBe(false)
    expect(findAll(box, modules, 'opening checklist').some(hit => hit.id === 'pub1')).toBe(true)
    expect(viewTill(box)).not.toBe(annTill)

    // Tightening a doc's visibility on the same projection immediately removes it from search results.
    box.patch('doc', 'pub1', { only: ['ann'] })
    expect(findAll(box, modules, 'opening checklist').some(hit => hit.id === 'pub1')).toBe(false)
  })

  it('clears reused overview, balances and search text after an agent-door write', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    const hands: Serving['hands'] = async (_req, agent, box) => {
      const payment: Payment = {
        id: 'pay-agent',
        order: 'ord1',
        bill: 'bill1',
        dir: 'in',
        way: 'transfer',
        for: 'rest',
        amount: 1200,
        currency: 'GBP',
        by: agent,
        at: Date.now(),
      }
      const row = box.one('row', 'sku1')!
      box.together(() => {
        box.put('payment', payment)
        box.put('row', { ...row, values: { ...row.values, name: 'Copper Kettle', qty: 0 }, by: agent, at: Date.now() })
      })
      const saving = await box.settled()
      return Response.json({ saving })
    }
    const os = await openServer(() => fixture(), { hands })

    // Warm server overview cache.
    const before = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(before.overview.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(before.overview.shelf).toMatchObject({ kinds: 1, none: 0, order: 0 })

    // Create a real agent Bearer key and invoke the /mcp agent door.
    const { key } = await (await ask(os, 'ann', 'POST', '/api/keys', { agent: 'scout', name: 'Bot' })).json() as { key: string }
    const mcpRes = await os.fetch(new Request(`${AT}/mcp`, {
      method: 'POST',
      headers: { origin: AT, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: '{}',
    }))
    expect(mcpRes.status).toBe(200)
    expect((await mcpRes.json()).saving).toEqual({ state: 'saved' })

    // Reused overview must clear immediately on the server.
    const after = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(after.overview.owed).toMatchObject({ cents: 0, bills: 0 })
    expect(after.overview.shelf).toMatchObject({ kinds: 1, none: 1, order: 1 })

    // Client Box receiving an agent take() clears viewTill and search index.
    const client = new Box(memorySource(), fixture())
    const modules = modulesFor('en')
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(1200)
    expect(findAll(client, modules, 'brass kettle').some(hit => hit.id === 'sku1')).toBe(true)
    const now = Date.now()
    client.take([
      {
        id: 'ch-pay',
        of: 'payment',
        item: 'pay-agent',
        was: null,
        now: { id: 'pay-agent', order: 'ord1', bill: 'bill1', dir: 'in', way: 'transfer', for: 'rest', amount: 1200, currency: 'GBP', by: 'scout', at: now },
        by: 'scout',
        at: now,
      },
      {
        id: 'ch-row',
        of: 'row',
        item: 'sku1',
        was: client.one('row', 'sku1')!,
        now: { ...client.one('row', 'sku1')!, values: { name: 'Copper Kettle', qty: 0, low: 2 }, by: 'scout', at: now },
        by: 'scout',
        at: now,
      },
    ])
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(0)
    expect(findAll(client, modules, 'copper kettle').some(hit => hit.id === 'sku1')).toBe(true)
    expect(findAll(client, modules, 'brass kettle').some(hit => hit.id === 'sku1')).toBe(false)
  })

  it('clears reused overview, balances and search text after a sheet import', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    const os = await openServer(() => fixture())

    // Warm server overview.
    const before = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(before.overview.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(before.overview.shelf).toMatchObject({ kinds: 1, none: 0, order: 0 })

    // Run a real CSV sheet import through bring() and post its batch to /api/changes.
    const imported: Change[] = []
    const staged = new Box({ read: async () => fixture(), write: async changes => { imported.push(...changes) } }, fixture())
    const sheetTable = bring(staged, 'Wholesale', 'Name,Email\nImported Teapot,teapot@example.test\nOak Grinder,grinder@example.test')
    await staged.settled()
    const now = Date.now()
    const stockRow: Row = { id: 'sku-imp', table: 'goods', order: 2, values: { name: 'Ceramic Jug', qty: 0, low: 3 }, by: 'ann', at: now, made: now }
    const batch = [...imported, { id: 'imp-stock', of: 'row' as const, item: stockRow.id, was: null, now: stockRow, by: 'ann', at: now }]
    const res = await ask(os, 'ann', 'POST', '/api/changes', { changes: batch })
    expect(res.status).toBe(200)

    const after = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(after.counts.table).toBe(before.counts.table + 1)
    expect(after.counts.row).toBe(before.counts.row + 3)
    expect(after.overview.shelf).toMatchObject({ kinds: 2, none: 1, order: 1 })
    expect(sheetTable?.id).toBeTruthy()

    // Client hearing the import batch clears search index and viewTill.
    const client = new Box(memorySource(), fixture())
    const modules = modulesFor('en')
    expect(findAll(client, modules, 'imported teapot')).toEqual([])
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(1200)
    const importedBill: Bill = {
      id: 'bill-imp',
      way: 'in',
      number: 'INV-0099',
      who: 'Quay Roasters',
      lines: [{ id: 'bi1', words: 'Teapots', count: 1, price: 2500 }],
      tax: '0',
      currency: 'GBP',
      sent: '2026-12-01',
      due: '2026-12-15',
      state: 'sent',
      by: 'ann',
      at: now,
    }
    client.hear([...batch, { id: 'imp-bill', of: 'bill', item: importedBill.id, was: null, now: importedBill, by: 'ann', at: now }])
    expect(findAll(client, modules, 'imported teapot').some(hit => hit.title === 'Imported Teapot')).toBe(true)
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(3700)
  })

  it('clears reused totals and search text on client undo, agent takeBack, server undo and recycle-bin restore', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    // 1. Client box.undo() and box.takeBack().
    const client = new Box(memorySource(), fixture())
    const modules = modulesFor('en')
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(1200)
    expect(findAll(client, modules, 'brass kettle').some(hit => hit.id === 'sku1')).toBe(true)

    client.together(() => {
      client.put('payment', { id: 'p-undo', order: 'ord1', bill: 'bill1', dir: 'in', way: 'card', for: 'rest', amount: 1200, currency: 'GBP', by: 'ann', at: Date.now() })
      client.patch('row', 'sku1', { values: { name: 'Silver Kettle', qty: 5, low: 2 } })
    })
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(0)
    expect(findAll(client, modules, 'silver kettle').some(hit => hit.id === 'sku1')).toBe(true)
    expect(findAll(client, modules, 'brass kettle').some(hit => hit.id === 'sku1')).toBe(false)

    expect(client.undo()).toBe('done')
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(1200)
    expect(findAll(client, modules, 'brass kettle').some(hit => hit.id === 'sku1')).toBe(true)
    expect(findAll(client, modules, 'silver kettle').some(hit => hit.id === 'sku1')).toBe(false)

    // Agent take() then takeBack().
    const laid = client.take([
      {
        id: 't1',
        of: 'payment',
        item: 'p-agent-undo',
        was: null,
        now: { id: 'p-agent-undo', order: 'ord1', bill: 'bill1', dir: 'in', way: 'cash', for: 'part', amount: 500, currency: 'GBP', by: 'scout', at: Date.now() },
        by: 'scout',
        at: Date.now(),
      },
    ])
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(700)
    client.takeBack(laid)
    expect(owedLate(client, 'GBP', '2026-12-27').cents).toBe(1200)

    // 2. Server undo (payment reversal via turnBack) + soft-delete and recycle-bin restore clear server overview.
    const os = await openServer(() => fixture())
    const now = Date.now()
    const pay: Payment = { id: 'p-srv', order: 'ord1', bill: 'bill1', dir: 'in', way: 'transfer', for: 'rest', amount: 1200, currency: 'GBP', by: 'ann', at: now }
    expect((await ask(os, 'ann', 'POST', '/api/changes', { changes: [{ id: 'c1', of: 'payment', item: pay.id, was: null, now: pay, by: 'ann', at: now }] })).status).toBe(200)
    expect((await (await ask(os, 'ann', 'GET', '/api/boot')).json()).overview.owed.cents).toBe(0)

    // Reverse the payment through turnBack() and post the exact step to the server.
    const allNow = (await (await ask(os, 'ann', 'GET', '/api/all')).json()).held as Held
    const revChanges: Change[] = []
    const revBox = new Box({ read: async () => allNow, write: async changes => { revChanges.push(...changes) } }, allNow)
    const turned = turnBack(revBox, pay.id, 'Wrong entry')
    expect(typeof turned).toBe('object')
    await revBox.settled()
    expect((await ask(os, 'ann', 'POST', '/api/changes', { changes: revChanges })).status).toBe(202)
    expect((await (await ask(os, 'ann', 'GET', '/api/boot')).json()).overview.owed.cents).toBe(0)
    // Ann took the money, so somebody else says yes to giving it back.
    os.box.put('person', { id: 'dee', name: 'Dee', role: 'Owner', team: 'Floor', email: 'dee@reuse.test', access: 'owner' }); await os.box.settled()
    await secondYes(os, 'dee')
    expect((await (await ask(os, 'ann', 'GET', '/api/boot')).json()).overview.owed.cents).toBe(1200)

    // Soft-delete a doc, then restore via /api/bin (recycle bin) and verify counts & overview stay exact.
    const doc = os.box.one('doc', 'pub1')!
    expect((await ask(os, 'ann', 'POST', '/api/changes', { changes: [{ id: 'c3', of: 'doc', item: doc.id, was: doc, now: { ...doc, bin: now + 2000 }, by: 'ann', at: now + 2000 }] })).status).toBe(200)
    const binList = await (await ask(os, 'ann', 'GET', '/api/bin')).json() as { rows: { id: string; item: string }[] }
    const entry = binList.rows.find(one => one.item === 'pub1')!
    expect(entry).toBeTruthy()
    expect((await ask(os, 'ann', 'POST', '/api/bin', { action: 'restore', id: entry.id })).status).toBe(200)
    const afterRestore = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(afterRestore.counts.doc).toBe(2)
    expect(os.box.one('doc', 'pub1')?.bin).toBeUndefined()
  })

  it('clears reused daily overview on a new day with zero writes', async () => {
    const day1 = Date.parse('2026-12-27T10:00:00Z')
    const day2 = Date.parse('2026-12-28T10:00:00Z')

    // 1. Direct overviewReader check with the exact same held object across midnight.
    const reader = overviewReader()
    const held = fixture('2026-12-27', day1)
    const first = reader.read(held, day1)!
    expect(first.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(first.badges.some(one => one.id === 'drawer')).toBe(false)

    // Exact same held, 24h later, zero writes: bill2 is now overdue and drawer is now from yesterday.
    const next = reader.read(held, day2)!
    expect(next.owed).toMatchObject({ cents: 2050, bills: 2 })
    expect(next.badges.some(one => one.id === 'drawer')).toBe(true)

    // 2. End-to-end server /api/boot across midnight with zero writes.
    vi.useFakeTimers({ now: new Date(day1), toFake: ['Date'] })
    const os = await openServer(() => fixture('2026-12-27', day1))
    const boot1 = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(boot1.overview.owed).toMatchObject({ cents: 1200, bills: 1 })
    expect(boot1.overview.badges.some((one: { id: string }) => one.id === 'drawer')).toBe(false)

    vi.setSystemTime(new Date(day2))
    const boot2 = await (await ask(os, 'ann', 'GET', '/api/boot')).json()
    expect(boot2.overview.owed).toMatchObject({ cents: 2050, bills: 2 })
    expect(boot2.overview.badges.some((one: { id: string }) => one.id === 'drawer')).toBe(true)
  })

  it('routes every server write through the single stale-clearing choke point, including batch-two doors', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z'), toFake: ['Date'] })
    // 1. Static guard: no server module calls keep.write directly outside foundation.ts.
    const serverDir = join(import.meta.dirname, '../workspace/src/server')
    const directWriters = readdirSync(serverDir)
      .filter(name => name.endsWith('.ts') && name !== 'foundation.ts')
      .filter(name => /\bkeep\.write\s*\(/.test(readFileSync(join(serverDir, name), 'utf8')))
    expect(directWriters).toEqual([])
    const serverSrc = readFileSync(join(serverDir, 'server.ts'), 'utf8')
    expect(serverSrc).toContain('foundation.onWrite(keep, () => summaries.clear())')
    expect(serverSrc).toMatch(/keep\.erase\([\s\S]{0,400}tell\(whole, undefined, undefined, \[\], true\)/)
    expect(serverSrc).toContain('stale(erased ? undefined : step)')

    // 2. Direct foundation.write invokes onWrite without needing tell().
    const keep = sqliteKeep(makeDir())
    let cleared = 0
    foundation.onWrite(keep, () => { cleared += 1 })
    await foundation.write(keep, [{ n: 1, id: 'fw1', of: 'doc', item: 'd1', by: 'ann', at: Date.now(), was: null, now: { id: 'd1', title: 'Note', icon: 'FileText', parent: null, order: 0, made: 1, body: [], by: 'ann', at: 1 }, whole: { id: 'd1', title: 'Note', icon: 'FileText', parent: null, order: 0, made: 1, body: [], by: 'ann', at: 1 } }])
    expect(cleared).toBe(1)

    // 3. Batch-two authenticity QR writing doors (/after/reprint, /v/<token>/register, /after/transfer) pass through foundation.write.
    const prevKey = process.env.GENUINE_QR_KEY
    process.env.GENUINE_QR_KEY = 'k'.repeat(40)
    try {
      const at = Date.parse('2026-12-27T10:00:00Z')
      const os = await serve({
        keep: sqliteKeep(makeDir()),
        first: () => ({
          ...fixture(),
          batch: [{ id: 'b1', row: 'sku1', code: 'LOT-1', came: '2026-12-01', cents: 100, by: 'ann', at }],
          piece: [{ id: 'pc1', row: 'sku1', batch: 'b1', code: 'SN-100', by: 'ann', at }],
        }),
      })
      opened.push(os)
      const ann = await came(os, 'ann')
      let doorClears = 0
      const origWrite = foundation.write
      const spy = vi.spyOn(foundation, 'write').mockImplementation((...args) => {
        doorClears += 1
        return origWrite(...args)
      })
      try {
        const tok1 = await ann.say<{ token: string; gen: number }>('POST', '/api/after/token', { piece: 'pc1' })
        expect(tok1.gen).toBe(1)
        const repr = await ann.say<{ token: string; gen: number }>('POST', '/api/after/reprint', { piece: 'pc1' })
        expect(repr.gen).toBe(2)
        expect(doorClears).toBeGreaterThanOrEqual(1)

        const clearsBeforeReg = doorClears
        const reg1 = await os.fetch(new Request(`http://shop.test/v/${encodeURIComponent(repr.token)}/register`, {
          method: 'POST',
          headers: { origin: 'http://shop.test', 'content-type': 'application/x-www-form-urlencoded' },
          body: 'phone=%2B447700900111&name=Buyer+One',
        }))
        expect(reg1.status).toBe(200)
        expect(doorClears).toBeGreaterThan(clearsBeforeReg)

        const clearsBeforePending = doorClears
        const reg2 = await os.fetch(new Request(`http://shop.test/v/${encodeURIComponent(repr.token)}/register`, {
          method: 'POST',
          headers: { origin: 'http://shop.test', 'content-type': 'application/x-www-form-urlencoded' },
          body: 'phone=%2B447700900222&name=Buyer+Two',
        }))
        expect(reg2.status).toBe(200)
        expect(doorClears).toBeGreaterThan(clearsBeforePending)

        const reqId = os.box.one('piece', 'pc1')?.genuine?.pending?.[0]?.id
        expect(reqId).toBeTruthy()
        const clearsBeforeTransfer = doorClears
        const tr = await ann.say('POST', '/api/after/transfer', { piece: 'pc1', request: reqId, yes: true })
        expect(tr.status).toBe(200)
        expect(doorClears).toBeGreaterThan(clearsBeforeTransfer)
      } finally {
        spy.mockRestore()
      }
    } finally {
      if (prevKey === undefined) delete process.env.GENUINE_QR_KEY
      else process.env.GENUINE_QR_KEY = prevKey
    }
  })
})
