// What an installer of versions leans on: while its file is there, nothing leaves the app.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { HOLD, holdOf, sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Payment, Rule } from '../workspace/src/base/model.ts'
import { openBook } from '../workspace/src/server/book.ts'
import { openHooks } from '../workspace/src/server/hooks.ts'
import { openStripe } from '../workspace/src/server/stripe.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'

const rooms: string[] = []
const room = () => { const one = mkdtempSync(join(tmpdir(), 'os-hold-')); rooms.push(one); return one }
afterEach(() => { for (const one of rooms.splice(0)) rmSync(one, { recursive: true, force: true }) })
const NOON = Date.parse('2026-12-11T12:00:00Z')

describe('a business that was put back from a copy', () => {
  it('sends nothing while the file is there, keeps what waits, and goes on when it is gone', async () => {
    const top = room(), code = join(top, 'releases/2.0.0-seq2/src/server'), data = join(top, 'data'), sent: string[] = []; mkdirSync(code, { recursive: true }); mkdirSync(data)
    const keep = sqliteKeep(data), box = new Box(memorySource(), bare({ name: 'Oak' }, { id: 'ann', name: 'Ann' }))
    const answer = (async (_url: unknown, init?: RequestInit) => { sent.push(String(init?.body)); return Response.json({ id: 'm1' }) }) as typeof fetch
    const send = await openSend({ keep, box, vault: { list: async () => [], get: async () => ({ key: 're_test', from: 'shop@oak.test' }) }, fetch: answer, holds: holdOf(data, code) })
    await send.setRules({ ...USUAL, on: { email: true, whatsapp: true } }, NOON)
    const mail = { once: 'order-1', way: 'email', to: 'mia@river.test', head: 'Your order', words: 'It is on its way.', kind: 'order', by: 'ann', alone: true, until: NOON + 86_400_000 } as const
    expect(await send.add(mail, NOON)).toHaveProperty('id')
    writeFileSync(join(top, HOLD), '{}')
    await expect(send.look(() => NOON)).rejects.toThrow(join(top, HOLD)); expect(sent).toEqual([]); expect((await send.list(true, NOON)).waits).toBe(1)
    expect(await send.talk({ by: 'ann', alone: false, answers: true }, NOON)).toBe('later')
    rmSync(join(top, HOLD))
    expect(await send.look(() => NOON)).toBe(1); expect(sent).toHaveLength(1); expect(await send.talk({ by: 'ann', alone: false, answers: true }, NOON)).toBe('go')
    await keep.close()
  })
  it('checks the same restore file for both refund paths, email, and webhook, including at dispatch', async () => {
    const data = room(), keep = sqliteKeep(data), file = join(data, HOLD), holds = holdOf(data, data, file)
    const box = new Box(memorySource(), bare({}, { id: 'operator', name: 'Operator' }))
    const act = { id: 'hook', do: 'send' as const, url: 'https://hook.example.test/in', words: 'Test' }
    const rule: Rule = { id: 'rule', name: 'Test', on: true, by: 'operator', at: NOON, since: NOON, when: { is: 'joins' }, tests: [], then: [act] }
    box.put('rule', rule)
    const payment: Payment = { id: 'paid', order: 'sale', key: 'stripe/pi_test', dir: 'in', way: 'card', for: 'part', amount: 1000, currency: 'USD', by: 'operator', at: NOON }
    const refund = { ...payment, id: 'refund', key: undefined, dir: 'back' as const, amount: 700 }
    box.put('payment', payment)
    await keep.beside(openBook(box)('operator', [{ id: 'step', of: 'payment', item: refund.id, had: null, whole: refund }])!)
    box.put('payment', refund)
    const requests: string[] = [], now = () => NOON, inTurn = <T,>(work: () => Promise<T>) => work()
    const fetch = (async (url: unknown) => { requests.push(String(url)); return Response.json({ data: [], id: 'test' }) }) as typeof globalThis.fetch
    const hooks = openHooks({ box, keep, now, inTurn, holds, post: async () => { requests.push('hook'); return 200 } })
    await hooks.line(rule, act, { id: 'fire', facts: {} }, 'Test')
    const send = await openSend({ box, keep, holds, fetch, vault: { get: async () => ({ key: 'test', from: 'sender@example.test' }), list: async () => [] } })
    await send.setRules({ ...USUAL, on: { email: true, whatsapp: true } }, NOON)
    await send.add({ once: 'mail', way: 'email', to: 'to@example.test', words: 'Test', kind: 'order', by: 'operator', alone: true, until: NOON + 60_000 }, NOON)
    const cards = (guard: typeof holds, duringRead = () => {}) => openStripe({ box, keep, now, inTurn, fetch, holds: guard,
      vault: { get: async () => { duringRead(); return { key: 'test', webhook: 'test' } } }, body: async () => new Uint8Array(), say: en => en })
    try {
      const pause = () => writeFileSync(file, '{}')
      pause()
      const stripe = cards(holds)
      const checked = async (work: Promise<unknown>) => expect(work).rejects.toThrow(HOLD)
      await checked(stripe.executeRefund(refund))
      await checked(stripe.look())
      await checked(send.look(now))
      await checked(hooks.look())
      expect(requests).toEqual([])
      rmSync(file)
      await cards(holds, pause).executeRefund(refund)
      expect(requests).toEqual([])
      // Plant a disconnected hold sensor. The same proof must catch the first attempted request.
      await expect(checked(cards(() => null).executeRefund(refund))).rejects.toThrow()
      expect(requests.length).toBeGreaterThan(0)
      rmSync(file)
      expect(await hooks.look()).toBe(1)
      expect(await send.look(now)).toBe(1)
    } finally { await keep.close() }
  })
  it('finds the file beside the data, above the code, or where it is told to look', () => {
    const top = room(), code = join(top, 'releases/1/src'), data = join(top, 'kept/data'); mkdirSync(code, { recursive: true }); mkdirSync(data, { recursive: true })
    const holds = holdOf(data, code), told = holdOf(data, code, join(top, 'elsewhere.json')); expect([holds(), told()]).toEqual([null, null])
    writeFileSync(join(data, HOLD), '{}'); expect(holds()).toBe(join(data, HOLD)); expect(told()).toBeNull()
    writeFileSync(join(top, 'elsewhere.json'), '{}'); expect(told()).toBe(join(top, 'elsewhere.json'))
  })
})

it('sends once, restores an older waiting copy, and waits for a human owner to review the exact queue', async () => {
  const { goBack } = await import('../workspace/src/server/keep.ts')
  const { came, open, stop } = await import('./workspace-ways-kit.ts')
  const data = room(), copy = join(data, 'earlier.db'), sent: string[] = []
  const holds = holdOf(data, data, join(data, 'receiver-hold'))
  // Seed the real database, then let only the sender on the test clock handle the queue.
  // A running server also starts a sender, which sees a message from NOON as expired.
  await stop(await open(data))
  const keep = sqliteKeep(data)
  try {
    const box = new Box(memorySource(), (await keep.all()).held)
    const sender = await openSend({ keep, box, holds, vault: { list: async () => [], get: async () => ({ key: 're_test', from: 'shop@example.test' }) },
      fetch: async url => { sent.push(String(url)); return Response.json({ id: 'one' }) } })
    await sender.setRules({ ...USUAL, on: { email: true } }, NOON)
    await sender.add({ once: 'order', way: 'email', to: 'to@example.test', words: 'Ready', kind: 'order', by: 'ann', alone: false, until: NOON + 86400000 }, NOON)
    await keep.backup(copy)
    expect((await sender.list(true, NOON)).waits).toBe(1)
    expect(await sender.look(() => NOON)).toBe(1)
    expect(sent).toHaveLength(1)
  } finally { await keep.close() }
  goBack(data, copy)
  const after = await open(data, { paused: holds, fetch: async url => { sent.push(String(url)); return Response.json({}) } })
  try {
    const owner = await came(after, 'ann'), other = await came(after, 'bob')
    await owner.say('POST', '/api/jobs/send')
    const review = async () => (await owner.say<import('../workspace/src/send/names.ts').Sending>('GET', '/api/send')).recovery!
    const first = await review()
    expect(first.messages[0]?.to).toBe('to@example.test')
    expect(sent).toHaveLength(1)
    const url = '/api/send/' + first.token
    expect((await other.say('POST', url, { does: 'resume' })).status).toBe(403)
    await owner.say('POST', '/api/send/' + first.messages[0]!.id, { does: 'drop' })
    expect((await owner.say('POST', url, { does: 'resume' })).status).toBe(409)
    expect(holds()).toBe(join(data, HOLD))
    await owner.say('POST', '/api/send/' + (await review()).token, { does: 'resume' })
    expect(holds()).toBeNull()
    await owner.say('POST', '/api/jobs/send')
    expect(sent).toHaveLength(1)
  } finally { await stop(after) }
})
