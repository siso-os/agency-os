// Real-server test for the seller's end-of-day handover report with chat reply times (handled, unanswered, median & max
// first-reply minutes), sales by channel/sub-source, seller isolation, and owner team rollup.
import { afterEach, describe, expect, it } from 'vitest'
import type { Order, Thread, Turn } from '../workspace/src/base/model.ts'
import type { EodSummaryResponse } from '../workspace/src/orders/eod-report.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(() => shutAll())

const tAt = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00Z`).getTime()

describe('seller end-of-day report with chat reply times through the server', () => {
  it('computes reply times and sales by channel/sub-source, enforces seller isolation, saves handover, and rolls up for owner', async () => {
    const os = await open()
    const ann = await came(os, 'ann')
    const bob = await came(os, 'bob')
    const cy = await came(os, 'cy')
    const currency = os.box.one('house', 'house')!.currency
    const DAY = '2026-12-15'

    // Seed 4 chat threads for Bob (3 replied in 2, 6, 14 min -> median 6, max 14; 1 unanswered) + 1 thread for Cy (4 min)
    const threads: Thread[] = [
      { id: 'th_b1', wire: 'pretend', who: { name: 'Buyer 1' }, whose: 'bob', state: 'waiting', read: {}, at: tAt(DAY, '09:00'), made: tAt(DAY, '09:00') },
      { id: 'th_b2', wire: 'pretend', who: { name: 'Buyer 2' }, whose: 'bob', state: 'waiting', read: {}, at: tAt(DAY, '10:00'), made: tAt(DAY, '10:00') },
      { id: 'th_b3', wire: 'pretend', who: { name: 'Buyer 3' }, whose: 'bob', state: 'waiting', read: {}, at: tAt(DAY, '11:00'), made: tAt(DAY, '11:00') },
      { id: 'th_b4', wire: 'pretend', who: { name: 'Buyer 4' }, whose: 'bob', state: 'open', read: {}, at: tAt(DAY, '12:00'), made: tAt(DAY, '12:00') },
      { id: 'th_c1', wire: 'pretend', who: { name: 'Buyer 5' }, whose: 'cy', state: 'waiting', read: {}, at: tAt(DAY, '13:00'), made: tAt(DAY, '13:00') },
    ]
    const turns: Turn[] = [
      // Thread 1: in 09:00 -> out by bob 09:02 (2 min)
      { id: 'm1_in', thread: 'th_b1', way: 'in', by: '', at: tAt(DAY, '09:00'), words: 'Price?' },
      { id: 'm1_out', thread: 'th_b1', way: 'out', by: 'bob', at: tAt(DAY, '09:02'), words: '50k' },
      // Thread 2: in 10:00 -> out by bob 10:06 (6 min)
      { id: 'm2_in', thread: 'th_b2', way: 'in', by: '', at: tAt(DAY, '10:00'), words: 'In stock?' },
      { id: 'm2_out', thread: 'th_b2', way: 'out', by: 'bob', at: tAt(DAY, '10:06'), words: 'Yes!' },
      // Thread 3: in 11:00 -> out by bob 11:14 (14 min)
      { id: 'm3_in', thread: 'th_b3', way: 'in', by: '', at: tAt(DAY, '11:00'), words: 'Deliver today?' },
      { id: 'm3_out', thread: 'th_b3', way: 'out', by: 'bob', at: tAt(DAY, '11:14'), words: 'Yes afternoon' },
      // Thread 4: in 12:00 -> unanswered!
      { id: 'm4_in', thread: 'th_b4', way: 'in', by: '', at: tAt(DAY, '12:00'), words: 'Hello?' },
      // Cy Thread: in 13:00 -> out by cy 13:04 (4 min)
      { id: 'm5_in', thread: 'th_c1', way: 'in', by: '', at: tAt(DAY, '13:00'), words: 'Quote?' },
      { id: 'm5_out', thread: 'th_c1', way: 'out', by: 'cy', at: tAt(DAY, '13:04'), words: 'Sent!' },
    ]
    for (const th of threads) os.box.put('thread', th)
    for (const tu of turns) os.box.put('turn', tu)
    await os.box.settled()

    // Seed Bob's orders (chat + shop) and Cy's order on DAY
    const bobOrd1: Order = {
      id: 'ord_eod_b1', number: '5001', who: 'Buyer 1', currency, state: 'confirmed',
      from: 'chat', channel: 'chat', subSource: 'zalo-oa', seller: 'bob',
      lines: [{ id: 'lb1', words: 'Kettle', count: 1, price: 5000, tax: '0' }],
      steps: [{ id: 'sb1', to: 'confirmed', by: 'bob', at: tAt(DAY, '09:10') }],
      by: 'bob', at: tAt(DAY, '09:10'),
    }
    const bobOrd2: Order = {
      id: 'ord_eod_b2', number: '5002', who: 'Walk-in', currency, state: 'confirmed',
      drawer: 'd1', channel: 'shop', subSource: 'branch-1', seller: 'bob',
      lines: [{ id: 'lb2', words: 'Mug', count: 2, price: 1500, tax: '0' }],
      steps: [{ id: 'sb2', to: 'confirmed', by: 'bob', at: tAt(DAY, '10:30') }],
      by: 'bob', at: tAt(DAY, '10:30'),
    }
    const cyOrd: Order = {
      id: 'ord_eod_c1', number: '5003', who: 'Buyer 5', currency, state: 'confirmed',
      from: 'chat', channel: 'chat', subSource: 'fb-page', seller: 'cy',
      lines: [{ id: 'lc1', words: 'Fan', count: 1, price: 7000, tax: '0' }],
      steps: [{ id: 'sc1', to: 'confirmed', by: 'cy', at: tAt(DAY, '13:10') }],
      by: 'cy', at: tAt(DAY, '13:10'),
    }
    expect((await bob.put(
      { id: 'cb1', of: 'order', item: bobOrd1.id, was: null, now: bobOrd1, by: 'bob', at: tAt(DAY, '09:10') },
      { id: 'cb2', of: 'order', item: bobOrd2.id, was: null, now: bobOrd2, by: 'bob', at: tAt(DAY, '10:30') },
    )).status).toBe(200)
    expect((await cy.put({ id: 'cc1', of: 'order', item: cyOrd.id, was: null, now: cyOrd, by: 'cy', at: tAt(DAY, '13:10') })).status).toBe(200)

    // 1) Bob reads his own EOD report -> gets exact sales + reply-time stats, cannot read Cy's (403).
    const bobRead = await bob.say<EodSummaryResponse>('GET', `/api/modules/orders/eod-report?day=${DAY}`)
    expect(bobRead.status).toBe(200)
    expect(bobRead.sellers).toHaveLength(1)
    expect(bobRead.sellers[0]).toMatchObject({
      seller: 'bob',
      orders: 2,
      net: 8000,
      byChannel: { chat: 5000, shop: 3000 },
      bySubSource: { 'chat:zalo-oa': 5000, 'shop:branch-1': 3000 },
      chatsHandled: 3,
      unansweredChats: 1,
      medianReplyMin: 6,
      maxReplyMin: 14,
    })
    expect((await bob.say('GET', `/api/modules/orders/eod-report?day=${DAY}&seller=cy`)).status).toBe(403)

    // 2) Bob submits his EOD handover report; Bob cannot submit for Cy (403).
    expect((await bob.say('POST', '/api/modules/orders/eod-report', { day: DAY, seller: 'cy', note: 'nope' })).status).toBe(403)
    const bobSub = await bob.say('POST', '/api/modules/orders/eod-report', { day: DAY, note: '1 buyer awaiting morning callback' })
    expect(bobSub.status).toBe(200)
    expect(os.box.one('eodReport', `${DAY}:bob`)).toMatchObject({
      day: DAY,
      seller: 'bob',
      orders: 2,
      net: 8000,
      chatsHandled: 3,
      unansweredChats: 1,
      medianReplyMin: 6,
      maxReplyMin: 14,
      note: '1 buyer awaiting morning callback',
    })

    // 3) Owner Ann reads full team EOD report -> sees Bob (with submitted handover) + Cy + exact team rollup!
    const teamRead = await ann.say<EodSummaryResponse>('GET', `/api/modules/orders/eod-report?day=${DAY}`)
    expect(teamRead.status).toBe(200)
    expect(teamRead.sellers.map((s) => s.seller)).toEqual(['bob', 'cy'])
    expect(teamRead.sellers[0]!.submitted?.note).toBe('1 buyer awaiting morning callback')
    // Team samples: [2, 4, 6, 14] -> median = (4+6)/2 = 5, max = 14
    expect(teamRead.team).toMatchObject({
      orders: 3,
      net: 15_000,
      chatsHandled: 4,
      unansweredChats: 1,
      medianReplyMin: 5,
      maxReplyMin: 14,
    })
  })
})
