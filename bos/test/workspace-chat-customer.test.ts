// Real-server test for creating or renaming a customer straight from a chat order:
// creates new customer Row with normalized-phone dedup (409 + existingRow), links draft order & inbox thread atomically,
// renames existing customer Row + syncs draft order & thread, and refuses re-linking confirmed orders (409).
import { afterEach, describe, expect, it } from 'vitest'
import type { Order, Table, Thread } from '../workspace/src/base/model.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(() => shutAll())

const at = (day: string) => new Date(`${day}T10:00:00Z`).getTime()

describe('new or renamed customer straight from a chat order', () => {
  it('creates and renames a customer from a chat order, deduplicates normalized phones, and refuses locked orders', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')
    const currency = os.box.one('house', 'house')!.currency

    const custTable: Table = {
      id: 't_cust', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, by: 'ann', at: at('2026-12-01'), views: [],
      fields: [
        { id: 'f_name', name: 'Name', type: 'text' },
        { id: 'f_phone', name: 'Phone', type: 'phone' },
        { id: 'f_place', name: 'Address', type: 'text' },
      ],
    }
    const thread: Thread = {
      id: 'th_1', wire: 'pretend', who: { name: 'FB User 99', phone: '0901234567' },
      state: 'open', read: {}, at: at('2026-12-10'), made: at('2026-12-10'),
    }
    const draftOrd: Order = {
      id: 'ord_chat_draft', number: '4001', who: 'FB User 99', from: 'chat', thread: thread.id,
      currency, state: 'draft', steps: [],
      lines: [{ id: 'l1', words: 'Toaster', count: 1, price: 2500, tax: '0' }],
      by: 'bob', at: at('2026-12-10'),
    }
    expect((await ann.put(
      { id: 'c_t', of: 'table', item: custTable.id, was: null, now: custTable, by: 'ann', at: at('2026-12-01') },
      { id: 'c_th', of: 'thread', item: thread.id, was: null, now: thread, by: 'ann', at: at('2026-12-10') },
    )).status).toBe(200)
    expect((await bob.put({ id: 'c_o', of: 'order', item: draftOrd.id, was: null, now: draftOrd, by: 'bob', at: at('2026-12-10') })).status).toBe(200)

    // 1) Seller creates a new customer straight from the chat order -> atomically creates Row + links order & thread!
    const created = await bob.say('POST', '/api/modules/orders/chat-customer', {
      action: 'create',
      id: 'cust_lan',
      tableId: custTable.id,
      name: 'Lan Pham',
      phone: '0901 234 567',
      place: '15 Le Loi, Q1',
      orderId: draftOrd.id,
      threadId: thread.id,
    })
    expect(created.status).toBe(200)
    const row = os.box.one('row', 'cust_lan')!
    expect(row.values).toEqual({ f_name: 'Lan Pham', f_phone: '0901 234 567', f_place: '15 Le Loi, Q1' })
    expect(os.box.one('order', draftOrd.id)!).toMatchObject({ row: 'cust_lan', who: 'Lan Pham', place: '15 Le Loi, Q1' })
    expect(os.box.one('thread', thread.id)!).toMatchObject({ row: 'cust_lan', who: { name: 'Lan Pham', phone: '0901234567' } })

    // 2) Creating another customer with the same phone in +84 format -> 409 duplicate with existingRow!
    const dup = await bob.say<{ why?: string; existingRow?: string }>('POST', '/api/modules/orders/chat-customer', {
      action: 'create',
      tableId: custTable.id,
      name: 'Lan Duplicate',
      phone: '+84 901-234-567',
    })
    expect(dup).toMatchObject({ status: 409, why: 'duplicate', existingRow: 'cust_lan' })

    // 3) Seller renames the customer straight from the chat order -> updates Row, draft order, and thread atomically!
    const renamed = await bob.say('POST', '/api/modules/orders/chat-customer', {
      action: 'rename',
      rowId: 'cust_lan',
      name: 'Lan Pham (VIP)',
      orderId: draftOrd.id,
      threadId: thread.id,
    })
    expect(renamed.status).toBe(200)
    expect(os.box.one('row', 'cust_lan')!.values.f_name).toBe('Lan Pham (VIP)')
    expect(os.box.one('order', draftOrd.id)!.who).toBe('Lan Pham (VIP)')
    expect(os.box.one('thread', thread.id)!.who.name).toBe('Lan Pham (VIP)')

    // 4) Once confirmed, order customer linkage is locked -> 409 order_locked!
    const curOrd = os.box.one('order', draftOrd.id)!
    const confirmed: Order = { ...curOrd, state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'bob', at: at('2026-12-10') + 1 }] }
    expect((await bob.put({ id: 'c_ok', of: 'order', item: draftOrd.id, was: curOrd, now: confirmed, by: 'bob', at: at('2026-12-10') + 1 })).status).toBe(200)
    const locked = await bob.say<{ why?: string }>('POST', '/api/modules/orders/chat-customer', {
      action: 'rename',
      rowId: 'cust_lan',
      name: 'Should Fail On Confirmed',
      orderId: draftOrd.id,
    })
    expect(locked).toMatchObject({ status: 409, why: 'order_locked' })
  })
})
