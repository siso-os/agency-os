import { Box } from '../workspace/src/base/box.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Order } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

it('leaves no kind out of a page, whatever is open, and hands large ones over in parts with a snapshot cursor across writes', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'scale-'))
  const ids = Array.from({ length: 5100 }, (_, n) => String(n).padStart(5, '0'))
  const initial = bare({ name: 'Scale', currency: 'GBP' }, { id: 'ann', name: 'Ann' })
  const first = (): Held => ({
    ...initial,
    person: [...initial.person!, { id: 'guest', name: 'Guest', role: '', team: '', email: '', access: 'guest' }],
    table: [{ id: 'goods', name: 'Goods', one: 'SKU', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'sku', name: 'SKU', type: 'text' }] }],
    row: ids.map(id => ({ id, table: 'goods', order: 1, values: { sku: 'SKU-' + id }, by: 'ann', at: 1, made: 1 })),
    order: [{ id: 'sale', number: '1', who: 'Shop', state: 'over', by: 'ann', at: Date.now(), steps: [{ id: 'step', to: 'over', by: 'ann', at: Date.now() }], currency: 'GBP', lines: [{ id: 'line', words: 'Item', price: 750, count: 2, tax: '0' }] }],
    payment: [{ id: 'paid', bill: ids[0], by: 'ann', at: Date.now(), currency: 'GBP', amount: 100, dir: 'in', for: 'part', way: 'cash' }],
    bill: ids.map(id => ({ id, way: 'in', number: id, who: 'Shop', lines: [{ id: 'line', words: 'Item', price: 800, count: 1 }], tax: '0', currency: 'GBP', sent: '2020-01-01', due: '2020-01-02', state: id === ids[0] ? 'sent' : 'draft', by: 'ann', at: 1 })),
  })
  const os = await serve({ keep: sqliteKeep(folder), first, who: request => request.headers.get('x-user') ?? 'ann' })
  const get = (path: string) => os.fetch(new Request('http://scale.test/api/' + path))
  try {
    const boot = await (await get('boot')).text(), size = (text: string) => gzipSync(text).length
    const budget = (text: string) => expect(size(text)).toBeLessThan(16384)
    budget(boot)
    expect(JSON.parse(boot)).toMatchObject({ counts: { row: ids.length, bill: ids.length }, permissions: { access: 'owner' } })
    const guest = (path: string) => os.fetch(new Request('http://scale.test/api/' + path, { headers: { 'x-user': 'guest' } }))
    const guestBoot = await (await guest('boot')).json()
    expect(guestBoot.counts.bill).toBeUndefined()
    expect(guestBoot.overview).toBeUndefined()
    // A business of this size opens first and is told its figures as soon as they stand.
    expect(JSON.parse(boot)).toHaveProperty('soon'); expect(guestBoot).not.toHaveProperty('soon')
    expect((await (await get('figures')).json()).overview).toMatchObject({ sales: { day: { sold: { cents: 1500 } } }, came: { cents: 100 }, owed: { bills: 1, cents: 700 } })
    expect(await (await guest('k/bill')).json()).toMatchObject({ total: 0, rows: [] })
    const recent = await (await get('newest?first=1')).json()
    expect(recent).toMatchObject({ who: 'ann', orders: [{ id: 'sale', lines: [{ words: 'Item', count: 2 }] }] })
    expect(recent.orders[0].lines[0]).not.toHaveProperty('price')
    expect(await (await guest('newest?first=1')).json()).toMatchObject({ who: 'guest', orders: [] })
    // This business is too large for a full reload. The client must reopen it in pages.
    const full = await get('all')
    expect(full.status).toBe(409)
    budget(await full.text())
    const dump = JSON.stringify(first())
    expect(size(dump)).toBeGreaterThan(16384)
    // Home, the badges and every total read across kinds, whatever page is open: a kind left out would stand there as nought.
    const calls: string[] = []
    vi.stubGlobal('fetch', (path: string) => { calls.push(path); return get(path.slice(5)) })
    for (const hash of ['#/', '#/reports', '#/invoices', '#/till']) {
      vi.stubGlobal('location', { hash })
      calls.length = 0
      const preview = vi.fn()
      const held = await serverSource('/api', {}, preview).read()
      expect(preview).toHaveBeenCalledOnce()
      expect(preview.mock.calls[0]![0].bill).toBeUndefined()
      expect(preview.mock.calls[0]![1].owed.cents).toBe(700)
      expect(calls[0]).toBe('/api/boot?parts=1')
      expect(calls).not.toContain('/api/all')
      for (const kind of ['order', 'bill', 'payment', 'row']) expect(calls.some(path => path.startsWith('/api/k/' + kind + '?'))).toBe(true)
      expect(held.house?.[0]?.me).toBe('ann')
      expect([hash, held.bill?.length, held.row?.length]).toEqual([hash, ids.length, ids.length])
    }
    const page = async (kind: string, cursor?: string, limit = 250) => (await (await get(`k/${kind}?limit=${limit}${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`)).json()) as { rows: { id: string }[]; total: number; nextCursor: string | null }
    for (const kind of ['bill', 'row'] as const) {
      const walked: string[] = [], ms: number[] = []
      let cursor: string | null = null
      do {
        const before = performance.now()
        const part: Awaited<ReturnType<typeof page>> = await page(kind, cursor ?? undefined, 127)
        ms.push(performance.now() - before)
        expect(part.total).toBe(ids.length)
        expect(part.rows.length).toBeLessThanOrEqual(127)
        walked.push(...part.rows.map(one => one.id))
        cursor = part.nextCursor
      } while (cursor && walked.length <= ids.length)
      expect(walked).toEqual(ids)
      const p95 = ms.sort((a, b) => a - b)[Math.ceil(ms.length * .95) - 1]!
      console.log({ kind, pages: ms.length, p95, gzip: size(boot), dump: size(dump) })
      expect(p95).toBeLessThan(100)
    }
    for (const query of ['limit=251', 'limit=0', 'limit=1.1', 'cursor=bad', 'cursor=', 'limit=1&limit=2']) expect((await get('k/bill?' + query)).status).toBe(400)
    const cursor = (await page('bill')).nextCursor!
    expect((await get('k/row?cursor=' + encodeURIComponent(cursor))).status).toBe(400)
    const stream = (await get('follow?scoped=1&from=' + JSON.parse(boot).at)).body!.pipeThrough(new TextDecoderStream()).getReader()
    const added = { ...os.box.one('bill', ids[0]!)!, id: '00249a' }
    os.box.patch('bill', ids[250]!, { who: 'Changed' })
    os.box.drop('bill', ids[251]!)
    os.box.put('bill', added)
    await os.box.settled()
    let events = ''
    for (let n = 0; n < 6 && !events.includes('event: invalidate'); n++) events += (await stream.read()).value
    await stream.cancel()
    expect(events).toContain('event: invalidate')
    expect(events).toContain('"bill"')
    expect((await guest('k/bill?cursor=' + encodeURIComponent(cursor))).status).toBe(400)
    const after = await page('bill', cursor)
    expect(after.rows.map(one => one.id)).toEqual(ids.slice(250, 500))
    expect(after.rows[0]).toMatchObject({ who: 'Shop' })
    os.box.patch('person', 'ann', { access: 'guest' })
    await os.box.settled()
    expect((await get('k/bill?cursor=' + encodeURIComponent(cursor))).status).toBe(400)
  } finally { vi.unstubAllGlobals(); await os.close(); rmSync(folder, { recursive: true, force: true }) }
})

it('goes on as it was when somebody saves between two pages, for a member too', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'between-')), at = Date.now()
  const start = bare({ name: 'Made up', currency: 'GBP' }, { id: 'ann', name: 'Ann' }), rights = { sees: 'all', add: true, change: true }
  const person = (id: string) => ({ ...start.person![0]!, id, name: id, access: 'member', roles: ['wide'] })
  const order = (id: string) => ({ id, number: id, who: 'Shop', state: 'draft', by: 'ann', at, steps: [], currency: 'GBP', lines: [{ id: 'line', words: 'Item', price: 800, count: 1 }] })
  const first = () => ({
    ...start,
    role: [...(start.role ?? []), { id: 'wide', name: 'wide', icon: 'User', order: 1, by: 'ann', at: 1, opens: ['orders'], parts: { orders: rights, bills: rights, customers: rights }, tables: {}, rest: rights }],
    person: [...start.person!, person('bob'), person('cy')],
    order: Array.from({ length: 22 }, (_, n) => order(`x${String(n).padStart(2, '0')}`)),
  }) as unknown as Held
  const os = await serve({ keep: sqliteKeep(folder), first, who: request => request.headers.get('x-user') })
  const get = (path: string) => os.fetch(new Request('http://scale.test/api/' + path, { headers: { origin: 'http://scale.test', 'x-user': 'bob' } }))
  try {
    const { parts } = await (await get('boot?parts=1')).json() as { parts: string }, got: { id: string; who: string }[] = []
    let cursor: string | null = `${parts}:order:0`
    for (let n = 0; cursor; n += 1) {
      const answer = await get(`k/order?limit=5&cursor=${encodeURIComponent(cursor)}`)
      expect(answer.status, `page ${n + 1}`).toBe(200)
      const page = await answer.json() as { rows: typeof got; nextCursor: string | null }
      got.push(...page.rows); cursor = page.nextCursor
      os.box.together(() => {
        os.box.put('order', order(`y-later-${n}`) as unknown as Order); os.box.patch('order', 'x21', { who: 'changed' }); os.box.patch('person', 'cy', { name: `cy ${n}` })
      })
      await os.box.settled()
    }
    expect(got.map((one) => one.id)).toEqual(first().order!.map((one) => one.id))
    expect(got.every((one) => one.who !== 'changed')).toBe(true)
  } finally { await os.close(); rmSync(folder, { recursive: true, force: true }) }
})

it.each([250, 251])('keeps every Inbox dependency on entry and navigation with %i records', async count => {
  const { inboxModule } = await import('../workspace/src/inbox/module.tsx')
  const page = inboxModule('en', en => en)
  expect(page.id).toBe('inbox')
  expect(page.data).toEqual(expect.arrayContaining(['thread', 'turn', 'deed', 'evening']))
  const folder = mkdtempSync(join(tmpdir(), 'inbox-'))
  const ids = Array.from({ length: count }, (_, n) => String(n))
  const first = (): Held => ({
    ...bare(),
    thread: ids.map(id => ({ id, who: { name: 'Example' }, wire: 'pretend', state: 'open', at: 1, made: 1, read: {} })),
    turn: ids.map(id => ({ id, thread: id, way: 'in', by: '', at: 1, words: 'Reply' })),
    deed: ids.map(id => ({ id, by: 'me', tool: 'step', state: 'asks', at: 1, told: 'Review', changes: [] })),
    evening: ids.map(id => ({ id, by: 'me', name: 'Test', state: 'plan', at: 1, shows: [], said: [], minutes: 1, most: 0 })),
  })
  const os = await serve({ keep: sqliteKeep(folder), first, who: () => 'me' })
  try {
    vi.stubGlobal('fetch', (path: string) => os.fetch(new Request('http://scale.test' + path)))
    for (const hash of ['#/inbox', '#/home']) {
      vi.stubGlobal('location', { hash })
      const held = await serverSource().read()
      location.hash = '#/inbox/' + ids.at(-1)
      for (const kind of ['thread', 'turn', 'deed', 'evening'] as const) {
        expect(held[kind], kind).toHaveLength(count)
        expect(held[kind]?.some(one => one.id === ids.at(-1))).toBe(true)
      }
    }
  } finally { vi.unstubAllGlobals(); await os.close(); rmSync(folder, { recursive: true, force: true }) }
})

it('never installs an incomplete or mixed snapshot as a book', async () => {
  const held = bare()
  const boot = { parts: 'snapshot', counts: { bill: 2 }, at: 8, installationId: 'book' }
  const valid = { at: 8, total: 2, rows: [{ id: 'a' }], nextCursor: 'next' }
  try {
    for (const broken of [
      { ...valid, nextCursor: null },
      { ...valid, at: 9 },
      { ...valid, rows: [] },
      { ...valid, total: 1 },
      { ...valid, rows: [{ id: 'a' }, { id: 'a' }], nextCursor: null },
    ]) {
      vi.stubGlobal('fetch', async (path: string) => Response.json(path.startsWith('/api/boot') ? boot :
        path.startsWith('/api/parts') ? { ...boot, held } : broken))
      const source = serverSource()
      await expect(source.read()).rejects.toThrow()
      expect(source.installationId).toBeUndefined()
    }
  } finally { vi.unstubAllGlobals() }
})

it('opens from the first response, waits for requested kinds, replays edits and discards late pages after a rights change', async () => {
  const held = bare(), calls: string[] = [], preview = vi.fn()
  const boot = { parts: 'same', counts: { row: 1, bill: 1 }, at: 8, installationId: 'book', pageSize: 2000, preview: held }
  const load = async (read: () => unknown) => {
    try { read() } catch (ready) { expect(ready).toBeInstanceOf(Promise); await ready; return }
    throw new Error('A missing collection was treated as complete')
  }
  try {
    vi.stubGlobal('location', { hash: '#/inbox' })
    vi.stubGlobal('fetch', async (path: string) => {
      calls.push(path)
      if (path.startsWith('/api/boot')) return Response.json(boot)
      if (path.startsWith('/api/parts')) { expect(preview).toHaveBeenCalledOnce(); return Response.json({ ...boot, held }) }
      return Response.json({ at: 8, total: 1, rows: [{ id: 'a', order: 1 }], nextCursor: null })
    })
    const box = await Box.open(serverSource('/api', { who: held.house![0]!.me }, preview, true), bare)
    expect(calls).toHaveLength(2)
    const row = { id: 'a', table: 'shop', values: {}, at: 1, made: 1, by: 'me', order: 1 }
    box.hear([{ id: 'edit', of: 'row', item: 'a', at: 2, by: 'me', was: row, now: { ...row, order: 2 } }])
    await load(() => box.require(['thread', 'row']))
    expect(box.all('row')).toMatchObject([{ id: 'a', order: 2 }])
    expect(calls).toHaveLength(3)
    expect(calls[2]).toContain('/api/k/row?limit=2000')
    // All of it came, with no bills in it: the late page is not taken.
    const pending = load(() => box.all('bill'))
    box.again({ ...held, bill: [] })
    await pending
    expect(box.all('bill')).toEqual([])
    // It came without them, and says there are some: they are read when somebody asks.
    box.again(held)
    await load(() => box.all('bill'))
    expect(box.all('bill')).toMatchObject([{ id: 'a' }])
  } finally { vi.unstubAllGlobals() }
})

it('the list of products and the till ask for the products beside the small lists, once, and a change of rights drops what was on its way', async () => {
  const held = bare(), boot = { parts: 'same', counts: { row: 1, bill: 1 }, at: 8, installationId: 'book', pageSize: 2000, preview: held }
  try {
    for (const [hash, early] of [['#/goods', true], ['#/till/settings', true], ['#/goods?q=a', true], ['#/goods-way', false], ['#/orders', false]] as const) {
      const calls: string[] = []; let parts = () => {}, rows = () => {}
      vi.stubGlobal('location', { hash })
      vi.stubGlobal('fetch', async (path: string) => {
        calls.push(path)
        if (path.startsWith('/api/boot')) return Response.json(boot)
        if (path.startsWith('/api/parts')) { await new Promise<void>((go) => { parts = go }); return Response.json({ ...boot, held }) }
        await new Promise<void>((go) => { rows = go }); return Response.json({ at: 8, total: 1, rows: [{ id: 'a', order: 1 }], nextCursor: null })
      })
      const opens = Box.open(serverSource('/api', { who: held.house![0]!.me }, undefined, true), bare), asked = () => calls.filter((path) => path.startsWith('/api/k/row')).length
      await vi.waitFor(() => { expect(calls.some((path) => path.startsWith('/api/parts'))).toBe(true) }); expect(asked(), hash).toBe(early ? 1 : 0)
      parts(); const box = await opens; let coming: unknown; try { box.all('row') } catch (ready) { coming = ready }
      await vi.waitFor(() => { expect(asked()).toBe(1) }); if (hash === '#/goods') box.again({ ...held, row: [] })
      rows(); await coming; expect(box.all('row').map((one) => one.id), hash).toEqual(hash === '#/goods' ? [] : ['a']); expect(asked()).toBe(1)
    }
  } finally { vi.unstubAllGlobals() }
}, 20_000)

it('shows only the signed-in person’s recent sales before requesting the complete Home snapshot', async () => {
  const held = bare(), who = held.house![0]!.me, sale = { id: 'first', number: '1', who: 'Buyer', at: 1, lines: [] }
  try {
    vi.stubGlobal('location', { hash: '#/home' })
    for (const user of [who, 'somebody-else', undefined]) {
      const steps: string[] = []
      vi.stubGlobal('fetch', async (path: string) => {
        steps.push(path)
        if (path === '/api/newest?first=1') return user
          ? Response.json({ who: user, installationId: 'book', orders: [sale] })
          : new Response(null, { status: 404 })
        return Response.json({ at: 8, installationId: 'book', held })
      })
      const source = serverSource('/api', { who }, undefined, true, orders => { steps.push(orders[0]!.id) })
      const complete = await source.read()
      expect(steps).toEqual(['/api/newest?first=1', ...(user === who ? ['first'] : []), '/api/boot?parts=1'])
      expect(complete?.order).toEqual(held.order)
    }
  } finally { vi.unstubAllGlobals() }
})
