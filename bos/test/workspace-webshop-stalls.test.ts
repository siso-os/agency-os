// origin: siso build. Our goods in other shops: a few held back, none where we are short, worked out as it leaves, and read back before it is sent again when nobody could say.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Stall } from '../workspace/src/base/model.ts'
import { feedCsv, offersFor, Refused, sendOut, toSell, TRIES, Unsure, type Known, type Offer, type Outway, type Theirs } from '../workspace/src/goods-stalls/stalls.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const stall = (more: Partial<Stall> = {}): Stall => ({ id: 's1', name: 'Harbour Market', way: 'feed', key: 'k'.repeat(24), on: true, keep: 2, by: 'me', at: 1, ...more })
const held = () => { const all = shopHeld(), table = all.table![0]!, on = table.sell!.online, pic = table.sell!.picture!; return { ...all, row: all.row!.map((one) => ({ ...one, values: { ...one.values, [pic]: one.values[pic] ?? 'https://pictures.example/a.webp', ...(on && one.id !== 'secret' ? { [on]: true } : {}) } })) } }

describe('how many another shop may sell', () => {
  it('holds a few back, never less than none, and says nothing where nobody counts', () => { expect([[10, 2], [2, 2], [1, 2], [0, 0], [3.9, 1], [5, -4]].map(([free, keep]) => toSell(free, keep!))).toEqual([8, 0, 0, 0, 2, 5]); expect(toSell(undefined, 2)).toBeNull() })
  it('tells what is for sale there, and none of what is kept for an order, held out, or without a code', () => {
    const box = new Box(memorySource(), held()), of = (id: string) => offersFor(box, stall()).find((one) => one.id === id), code = box.all('table')[0]!.sell!.code!
    expect(of('kettle-red')).toMatchObject({ code: 'BK-101', n: 4, cents: 4900, currency: 'GBP' }); expect(of('kettle-green')!.n).toBe(0); expect(of('secret')).toBeUndefined()
    box.patch('row', 'mug', { values: { ...box.one('row', 'mug')!.values, [code]: undefined } }); expect(of('mug')).toBeUndefined()
  })
  it('writes a sheet no program works out', () => { const offer: Offer = { id: 'a', code: '=1+1', name: 'Cup, "blue"', brand: '', group: '', cents: 1250, currency: 'GBP', n: null }; expect(feedCsv([offer], 2).split('\r\n')[1]).toBe(`a,'=1+1,"Cup, ""blue""",,,12.5,GBP,,`) })
})
describe('bringing it to a shop that wants to be told', () => {
  const signal = new AbortController().signal, offer = (code: string, n: number, cents = 100): Offer => ({ id: code, code, name: code, brand: '', group: '', cents, currency: 'GBP', n })
  const setup = (first: Offer[]) => {
    const ours = new Map(first.map((one) => [one.id, one])), shop = new Map<string, Theirs>(), said: string[] = []; let known: Known = {}, how: 'ok' | 'cut' | 'lost' | 'no' = 'ok'
    const way: Outway = { id: 'x', name: ['X', 'X'], async send(one) { said.push(`send ${one.code} ${one.n}`); if (how === 'no') throw new Refused('no'); if (how !== 'lost') shop.set(one.code, { n: one.n, cents: one.cents }); if (how !== 'ok') throw new Unsure('cut') }, async readBack(code) { said.push(`read ${code}`); return shop.get(code) ?? null } }
    return { ours, shop, said, way, set: (next: typeof how) => { how = next }, known: () => known, run: () => sendOut(way, { list: [...ours.values()], look: (id) => ours.get(id), known: structuredClone(known), keep: async (next) => { known = structuredClone(next) }, signal }) }
  }
  it('sends what changed, and nothing twice', async () => { const one = setup([offer('a', 3), offer('b', 1)]); expect(await one.run()).toMatchObject({ sent: 2 }); expect(await one.run()).toMatchObject({ sent: 0, same: 2 }); one.ours.set('a', offer('a', 2)); await one.run(); expect(one.said).toEqual(['send a 3', 'send b 1', 'send a 2']) })
  it('stops when they ask for a rest, stops after three they did not answer, and tries those last', async () => {
    const one = setup(['a', 'b', 'c', 'd', 'e'].map((code) => offer(code, 1))); one.set('lost'); expect(await one.run()).toMatchObject({ sent: 0, unsure: 3 }); expect(one.said).toEqual(['send a 1', 'send b 1', 'send c 1'])
    one.said.length = 0; one.set('ok'); expect(await one.run()).toMatchObject({ sent: 5 }); expect(one.said.slice(0, 2)).toEqual(['send d 1', 'send e 1'])
    const busy = setup([offer('a', 1), offer('b', 1)]); busy.way.send = async () => { throw new Unsure('429', 7_000) }; expect(await busy.run()).toMatchObject({ unsure: 1, wait: 7_000 })
  })
  it('works the number out again right before it goes', async () => { const one = setup([offer('a', 3), offer('b', 5)]), list = [...one.ours.values()]; await sendOut(one.way, { list, look: (id) => { if (one.said.length) one.ours.set('b', offer('b', 0)); return one.ours.get(id) }, known: {}, keep: async () => undefined, signal }); expect(one.shop.get('b')!.n).toBe(0) })
  it('reads back what may have arrived, and sends again only what did not', async () => {
    const one = setup([offer('a', 3)]); one.set('cut'); expect(await one.run()).toMatchObject({ unsure: 1 }); expect(one.known().a!.is).toBe('unsure'); one.set('ok'); expect(await one.run()).toMatchObject({ sent: 0, same: 1 }); expect(one.said).toEqual(['send a 3', 'read a'])
    const two = setup([offer('a', 3)]); two.set('lost'); await two.run(); two.set('ok'); expect(await two.run()).toMatchObject({ sent: 1 }); expect(two.said).toEqual(['send a 3', 'read a', 'send a 3'])
  })
  it('sets to none what is not for sale there any more, also when nobody could say whether that arrived', async () => { const one = setup([offer('a', 3)]); await one.run(); one.ours.delete('a'); one.set('lost'); await one.run(); expect(one.shop.get('a')!.n).toBe(3); one.set('ok'); await one.run(); expect(one.shop.get('a')!.n).toBe(0); const n = one.said.length; await one.run(); expect(one.said).toHaveLength(n) })
  it('leaves it to a person after five times no, until something changes', async () => { const one = setup([offer('a', 3)]); one.set('no'); for (let n = 0; n < TRIES; n += 1) expect(await one.run()).toMatchObject({ failed: 1 }); expect(await one.run()).toMatchObject({ failed: 0, needs: 1 }); one.set('ok'); one.ours.set('a', offer('a', 4)); expect(await one.run()).toMatchObject({ sent: 1 }) })
})
describe('at its address', () => {
  let folder: string, os: Served; const AT = 'http://os.test', shop = new Map<string, Theirs>(), way: Outway = { id: 'fake', name: ['A made-up shop', 'Nơi bán thử'], async send(one) { shop.set(one.code, { n: one.n, cents: one.cents }) }, async readBack(code) { return shop.get(code) ?? null } }
  const own: Record<string, OwnDoor> = { other: { open: () => new Response('ok'), outways: () => [way] } }
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-stalls-')); os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...held(), stall: [stall(), stall({ id: 's2', way: 'other.fake', key: 'm'.repeat(24) })] }), own }) }); afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const get = (path: string, from = '10.0.0.1', method = 'GET') => os.fetch(new Request(AT + path, { method }), from)
  it('gives what is there that moment to whoever has the key, and nothing of what it cost', async () => {
    const one = await get(`/out/${'k'.repeat(24)}.json`), told = await one.json() as { goods: { code: string; stock: number; price: string }[] }; expect(one.headers.get('cache-control')).toBe('no-store'); expect(told.goods.find((each) => each.code === 'BK-101')).toMatchObject({ stock: 4, price: '49.00' }); expect(JSON.stringify(told)).not.toMatch(/cost/i)
    const row = os.box.one('row', 'kettle-red')!; os.box.patch('row', row.id, { values: { ...row.values, left: 3 } }); expect((await (await get(`/out/${'k'.repeat(24)}.csv`)).text()).split('\r\n').find((line) => line.includes('BK-101'))).toMatch(/,49,GBP,1,/)
  })
  it('is shut without the key, when it is off, and to whoever asks too often', async () => {
    for (const path of [`/out/${'x'.repeat(24)}.json`, '/out/', `/out/${'k'.repeat(24)}`, `/out/${'k'.repeat(24)}.xml`]) expect((await get(path)).status, path).toBe(404); expect((await get(`/out/${'k'.repeat(24)}.json`, '10.0.0.1', 'POST')).status).toBe(405)
    const all: number[] = []; for (let n = 0; n < 32; n += 1) all.push((await get(`/out/${'k'.repeat(24)}.json`, '10.0.0.9')).status); expect(all[0]).toBe(200); expect(all.at(-1)).toBe(429)
    os.box.patch('stall', 's1', { on: false }); expect((await get(`/out/${'k'.repeat(24)}.json`)).status).toBe(404)
  })
})
