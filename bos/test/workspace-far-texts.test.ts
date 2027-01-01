// origin: siso build. A list gets its products without their long texts. Nothing that comes back from such a page may cost a product its text.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { anyFar, LONG } from '../workspace/src/base/far.ts'
import { newId, type Change, type Held, type Row } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { missingOf } from '../workspace/src/goods/list.ts'
import { haltsOf } from '../workspace/src/goods/ready.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const LINE = 'A full description, every word of it. ', TEXT = LINE.repeat(20).trim(), MORE = `Also: ${TEXT}`, MANY = 230
const ids = Array.from({ length: MANY }, (_, n) => `p${String(n).padStart(4, '0')}`)
const start = bare({ name: 'Shop', currency: 'GBP' }, { id: 'ann', name: 'Ann' })
const first = (): Held => ({
  ...start,
  person: [...start.person!, { id: 'bob', name: 'Bob', role: '', team: '', email: '', access: 'owner' }, { id: 'sam', name: 'Sam', role: '', team: '', email: '', access: 'member' }],
  table: [
    { id: 'goods', name: 'Goods', one: 'Product', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], sell: { price: 'price', words: 'words', needs: ['words'] },
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'words', name: 'Description', type: 'long' }, { id: 'more', name: 'More', type: 'long', seenBy: [] }] },
    { id: 'notes', name: 'Notes', one: 'Note', icon: 'Table2', order: 2, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'words', name: 'Text', type: 'long' }] },
  ],
  row: [
    ...ids.map((id, n): Row => ({ id, table: 'goods', order: n, by: 'ann', at: 1, made: 1, values: { name: id, price: 5, words: TEXT, more: MORE } })),
    { id: 'small', table: 'goods', order: 999, by: 'ann', at: 1, made: 1, values: { name: 'small', price: 5, words: 'Short.' } },
    { id: 'none', table: 'goods', order: 999, by: 'ann', at: 1, made: 1, values: { name: 'none', price: 5 } },
    { id: 'note', table: 'notes', order: 1, by: 'ann', at: 1, made: 1, values: { name: 'note', words: TEXT } },
  ],
})

let folder: string, os: Awaited<ReturnType<typeof serve>>, asked: string[], cut: boolean
const fetching = (who: string) => (path: string | URL | Request, init?: RequestInit) => os.fetch(new Request(new URL(String(path), 'http://localhost'), { ...init, headers: { ...init?.headers, 'x-user': who, 'sec-fetch-site': 'same-origin', origin: 'http://localhost', host: 'localhost' } }))
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'far-')); asked = []; cut = false
  os = await serve({ keep: sqliteKeep(folder), first, who: (request) => request.headers.get('x-user') ?? 'ann' })
  vi.stubGlobal('location', { hash: '#/goods' })
  vi.stubGlobal('fetch', (path: string, init?: RequestInit) => { asked.push(String(path)); return cut && String(path).includes('/texts') ? Promise.reject(new Error('No line')) : fetching('ann')(path, init) })
})
afterEach(async () => { vi.unstubAllGlobals(); await os.close(); rmSync(folder, { recursive: true, force: true }) })

/** What a page throws while it waits, until it has what it waits for. */
async function ready<T>(look: () => T): Promise<T> { for (;;) try { return look() } catch (wait) { if (!(wait instanceof Promise)) throw wait; await wait } }
async function phone() {
  const source = serverSource('http://localhost/api', { who: 'ann' } as never, undefined, true)
  const box = await Box.open(source, () => { throw new Error('It has begun already') })
  await ready(() => box.require())
  return box
}
/** What is kept, as an older page gets it: whole. */
async function keptOf(id: string, who = 'ann') {
  let cursor: string | null = null
  do {
    const part = await (await fetching(who)(`/api/k/row?limit=250${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).json() as { rows: Row[]; nextCursor: string | null }
    const one = part.rows.find((row) => row.id === id); if (one) return one
    cursor = part.nextCursor
  } while (cursor)
  return undefined
}
const post = (who: string, change: Pick<Change, 'item' | 'was' | 'now'>) => fetching(who)('/api/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ changes: [{ id: newId(), of: 'row', by: who, at: Date.now(), ...change }] }) })
const raw = (box: Box, id: string) => box.one('row', id)!

it('leaves the long texts of products behind, says which, and nothing else', async () => {
  const box = await phone()
  expect(raw(box, 'p0001').values).toEqual({ name: 'p0001', price: 5 })
  expect(raw(box, 'p0001').far).toEqual(['words', 'more'])
  for (const id of ['small', 'none', 'note']) expect(raw(box, id)).not.toHaveProperty('far')
  expect(raw(box, 'note').values.words).toBe(TEXT)
  expect(TEXT.length).toBeGreaterThan(LONG)
  // It is there: nobody is told that it is missing, and it does not keep the product out of the shop.
  const table = box.one('table', 'goods')!, house = box.one('house', 'house')!
  expect([missingOf(table, raw(box, 'p0001')), haltsOf(table, raw(box, 'p0001'), house)]).toEqual([[], []])
  expect([missingOf(table, raw(box, 'none')), haltsOf(table, raw(box, 'none'), house)]).toEqual([['words'], ['words']])
  // A page that did not ask for it, an older one, has them all.
  expect((await keptOf('p0001'))).toMatchObject({ values: { words: TEXT, more: MORE } })
  expect(await keptOf('p0001')).not.toHaveProperty('far')
})

it('reads the text of one product when it is opened, and of all of them for a page that looks through them', async () => {
  const box = await phone(); asked = []
  expect(await ready(() => box.text('p0001'))).toBe(true)
  expect(asked).toEqual(['http://localhost/api/texts?ids=p0001'])
  expect(raw(box, 'p0001')).toMatchObject({ values: { words: TEXT, more: MORE } })
  expect(raw(box, 'p0001')).not.toHaveProperty('far')
  expect(anyFar(raw(box, 'p0002'))).toBe(true)
  asked = []
  await ready(() => box.texts())
  expect(box.all('row').some(anyFar)).toBe(false)
  expect(box.all('row').filter((one) => one.table === 'goods' && one.values.words === TEXT)).toHaveLength(MANY)
  expect(asked).toHaveLength(Math.ceil((MANY - 1) / 100))
  asked = []; box.texts(); box.text('p0003')
  expect(asked).toEqual([])
})

it('says that a text could not be read, and reads it when asked again', async () => {
  const box = await phone(); cut = true
  expect(await ready(() => box.text('p0001'))).toBe(false)
  expect(raw(box, 'p0001').far).toEqual(['words', 'more'])
  cut = false; box.textAgain('p0001')
  expect(await ready(() => box.text('p0001'))).toBe(true)
  expect(raw(box, 'p0001').values.words).toBe(TEXT)
})

it('keeps the whole text through every edit that is made without it', async () => {
  const box = await phone(), put = async (id: string, part: Partial<Row>) => { box.patch('row', id, part); const said = await box.settled(); if (said.state !== 'saved') console.log('WHY', JSON.stringify(said)); return said.state }
  const lean = raw(box, 'p0001')
  expect(await put('p0001', { values: { ...lean.values, price: 5.2 } })).toBe('saved')
  expect(await keptOf('p0001')).toMatchObject({ values: { name: 'p0001', price: 5.2, words: TEXT, more: MORE } })
  expect(await keptOf('p0001')).not.toHaveProperty('far')
  box.undo(); await box.settled()
  expect(await keptOf('p0001')).toMatchObject({ values: { price: 5, words: TEXT, more: MORE } })
  // Away and back, and the text with it.
  expect(await put('p0002', { bin: 5 })).toBe('saved')
  box.undo(); await box.settled()
  expect(await keptOf('p0002')).toMatchObject({ values: { words: TEXT, more: MORE } })
  box.drop('row', 'p0003'); expect((await box.settled()).state).toBe('saved')
  expect(await keptOf('p0003')).toBeUndefined()
  box.undo(); expect((await box.settled()).state).toBe('saved')
  expect(await keptOf('p0003')).toMatchObject({ values: { words: TEXT, more: MORE } })
  expect(await keptOf('p0003')).not.toHaveProperty('far')
})

it('does not take away a text that came while somebody had the product in hand', async () => {
  const box = await phone(), inHand = raw(box, 'p0001')
  await ready(() => box.text('p0001'))
  box.put('row', { ...inHand, values: { ...inHand.values, price: 5.3 } })
  expect((await box.settled()).state).toBe('saved')
  expect(raw(box, 'p0001').values).toMatchObject({ price: 5.3, words: TEXT, more: MORE })
  expect(await keptOf('p0001')).toMatchObject({ values: { price: 5.3, words: TEXT, more: MORE } })
  // The same by hand: the server holds on to it too.
  expect((await post('ann', { item: 'p0001', was: { ...inHand, far: undefined, values: { price: 5.3, words: TEXT } } as never, now: { ...inHand, values: { price: 5.1 } } as never })).status).toBe(200)
  expect(await keptOf('p0001')).toMatchObject({ values: { price: 5.1, words: TEXT, more: MORE } })
})

it('refuses what would write over a text that was not read', async () => {
  const box = await phone()
  for (const words of ['Short now.', '', TEXT.slice(0, 40)]) {
    box.patch('row', 'p0001', { values: { ...raw(box, 'p0001').values, words } })
    expect((await box.settled()).state).toBe('refused')
  }
  // Without saying that it was left out, all the same.
  expect((await post('ann', { item: 'p0001', was: { values: {} } as never, now: { values: { words: 'Short now.' } } as never })).status).toBe(409)
  // A copy made from the list would be a product without its text.
  const { far, ...row } = raw(box, 'p0001')
  expect((await post('ann', { item: 'copy', was: null, now: { ...row, far, id: 'copy' } as never })).status).toBe(409)
  expect(await keptOf('p0001')).toMatchObject({ values: { words: TEXT, more: MORE } })
  expect(await keptOf('copy')).toBeUndefined()
})

it('lets whoever has read it change it, shorten it and take it away', async () => {
  const box = await phone()
  await ready(() => box.text('p0001'))
  box.patch('row', 'p0001', { values: { ...raw(box, 'p0001').values, words: 'Short now.' } })
  expect((await box.settled()).state).toBe('saved')
  expect(await keptOf('p0001')).toMatchObject({ values: { words: 'Short now.', more: MORE } })
  const { words: _, ...values } = raw(box, 'p0001').values
  box.patch('row', 'p0001', { values }); await box.settled()
  expect((await keptOf('p0001'))!.values).not.toHaveProperty('words')
  // Where there was none, one can be written at once.
  box.patch('row', 'none', { values: { ...raw(box, 'none').values, words: TEXT } })
  expect((await box.settled()).state).toBe('saved')
  expect(await keptOf('none')).toMatchObject({ values: { words: TEXT } })
})

it('hears what somebody else did with a text it has not read', async () => {
  const box = await phone(), by = 'bob', at = Date.now(), hear = (was: unknown, now: unknown) => box.hear([{ id: newId(), of: 'row', item: 'p0001', by, at, was: was as Row, now: now as Row }])
  hear({ values: { price: 5 } }, { values: { price: 6 } })
  expect(raw(box, 'p0001')).toMatchObject({ values: { price: 6 }, far: ['words', 'more'] })
  hear({ values: { words: TEXT } }, { values: {} })
  expect(raw(box, 'p0001').far).toEqual(['more'])
  hear({ values: { more: MORE } }, { values: { more: 'New.' } })
  expect(raw(box, 'p0001')).toMatchObject({ values: { more: 'New.' } })
  expect(anyFar(raw(box, 'p0001'))).toBe(false)
})

it('gives a text only to whoever may read it', async () => {
  const texts = async (who: string, some: string) => (await fetching(who)(`/api/texts?ids=${some}`)).json()
  expect(await texts('ann', 'p0001')).toEqual({ p0001: { words: TEXT, more: MORE } })
  expect(JSON.stringify(await texts('sam', 'p0001'))).not.toContain('Also:')
  expect(await texts('ann', 'nothing')).toEqual({})
  expect((await fetching('ann')('/api/texts')).status).toBe(400)
  expect((await fetching('ann')(`/api/texts?ids=${ids.slice(0, 101).join(',')}`)).status).toBe(400)
})
