// origin: siso build. A seller gets a list as fast as the owner. Once it was a hundred times slower: before every list everything small in the business was
// weighed for them again. Held here in a business with many small things, where that shows at once.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const folder = mkdtempSync(join(tmpdir(), 'seller-lists-'))
afterAll(() => { rmSync(folder, { recursive: true, force: true }) })
const many = <T,>(n: number, make: (at: number) => T) => Array.from({ length: n }, (_, at) => make(at))

it('a list of a seller takes no longer than twice the same list of the owner, also right after a save', async () => {
  const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), own = { sees: 'own', add: true, change: true }, at = Date.now()
  const held = {
    ...start,
    role: [{ id: 'sales', name: 'Sales', icon: 'User', order: 1, by: 'olga', at: 1, opens: ['orders'], parts: { orders: own, bills: own, customers: own }, tables: {}, rest: own }],
    person: [...start.person!, { ...start.person![0]!, id: 'sel', name: 'Sel', access: 'member', roles: ['sales'] }],
    table: [...(start.table ?? []), { id: 'goods', name: 'Goods', one: 'Thing', icon: 'Table2', order: 1, by: 'olga', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] }],
    order: many(3_000, (n) => ({ id: `o${n}`, number: `DH${n}`, who: 'A buyer', by: 'olga', ...(n % 2 ? { whose: 'sel' } : {}), state: 'confirmed', at: at - n * 1000, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }] })),
    payment: many(3_000, (n) => ({ id: `p${n}`, order: `o${n}`, dir: 'in', way: 'cash', for: 'part', amount: 10, currency: 'VND', by: 'olga', at: at - n * 1000 })),
    // What a list has nothing to do with.
    errand: many(6_000, (n) => ({ id: `e${n}`, what: 'other', state: 'open', who: 'Somebody', by: 'olga', at: at - n, steps: [], people: [n % 2 ? 'sel' : 'olga'] })),
  } as unknown as Record<string, { id: string }[]>
  const keep = sqliteKeep(folder); let n = 0
  await keep.write(Object.entries(held).flatMap(([of, all]) => all.map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))) as unknown as Written[])
  const os = await serve({ keep, first: () => ({}) as Held, who: (request) => request.headers.get('x-user') ?? '' })
  try {
    await keep.big!.ready()
    const ask = async (who: string, path: string, changes?: object[]) => { const from = performance.now(), answer = await os.fetch(new Request(`http://lists.test/api${path}`, { method: changes ? 'POST' : 'GET', headers: { 'x-user': who, 'content-type': 'application/json', origin: 'http://lists.test' }, ...(changes ? { body: JSON.stringify({ changes }) } : {}) })), text = await answer.text(); expect(answer.status, `${path}: ${text.slice(0, 200)}`).toBe(200); return { took: performance.now() - from, text } }
    const rows = (text: string) => (JSON.parse(text) as { rows: { id: string }[] }).rows
    for (const kind of ['order', 'payment']) {
      // The quickest of many: what else the machine does makes one slower, never quicker.
      const best = { olga: Infinity, sel: Infinity }, path = `/k/${kind}?limit=100`
      for (const who of ['olga', 'sel'] as const) expect(rows((await ask(who, path)).text)).toHaveLength(100)
      for (let turn = 0; turn < 12; turn += 1) {
        const id = `new-${kind}-${turn}`, order = { id, number: id, who: '', state: 'draft', by: 'olga', at: at + turn, steps: [], currency: 'VND', lines: [] }
        if (turn % 2) await ask('olga', '/changes', [{ id: `c-${id}`, of: 'order', item: id, by: 'olga', at, was: null, now: order }])
        for (const who of turn % 4 < 2 ? (['olga', 'sel'] as const) : (['sel', 'olga'] as const)) best[who] = Math.min(best[who], (await ask(who, path)).took)
      }
      // Two milliseconds of room: below that a clock says little.
      expect(best.sel, `${kind}: the owner's took ${best.olga.toFixed(1)} ms`).toBeLessThan(best.olga * 2 + 2)
    }
  } finally { await (os as { close?: () => Promise<void> | void }).close?.() }
}, 60_000)
