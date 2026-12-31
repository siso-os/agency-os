// A stock count by somebody who may not put the stock right: they hand it in, an owner says yes, and the server holds both to it.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, StoreSlip } from '../workspace/src/base/model.ts'
import { stockAsks } from '../workspace/src/stock/asks.ts'
import { goOut } from '../workspace/src/stock/goods.ts'
import { asSeen } from '../workspace/src/server/sight.ts'
import { approve, doSlip, goOn, handIn, hereIn, isWrong, sendBack, type Draft } from '../workspace/src/store/slips.ts'
import { came, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const BY = Date.now() - 86_400_000
const lamps = (): Held => { const held = team(), row = (id: string, name: string, n: number) => ({ id, table: 't', order: 1, values: { name, cost: 8, n }, by: 'ann', at: BY, made: BY }); return { ...bare({}), ...held,
  table: [{ id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }] }],
  row: [row('lamp', 'Lamp', 10), row('vase', 'Vase', 5)] } }
/** The app on somebody's own screen, with what the server has now. */
const screen = (held: Held, me: string) => { const box = new Box(memorySource(), structuredClone(held)); box.me = me; return box }
const count = (n: number): Draft => ({ do: 'count', store: '', lines: [{ row: 'lamp', words: 'Lamp', n }, { row: 'vase', words: 'Vase', n: 5 }] })
const slipOf = (one: ReturnType<typeof handIn>): StoreSlip => { if (isWrong(one)) throw new Error(one.why); return one.slip }
const lies = (box: Box) => hereIn(box, 'lamp', '')

describe('on the screen', () => {
  it('whoever counted hands it in and nothing moves; an owner’s yes puts the stock right', () => {
    const box = screen(lamps(), 'bob')
    expect(doSlip(box, count(8))).toMatchObject({ why: 'state' })
    const slip = slipOf(handIn(box, count(8)))
    expect(slip).toMatchObject({ state: 'draft', handed: { by: 'bob' } }); expect(lies(box)).toBe(10); expect(slip.handed!.at).toBe(slip.at)
    expect([goOn(box, slip.id), approve(box, slip.id), sendBack(box, slip.id, 'No')]).toEqual([{ why: 'state' }, { why: 'state' }, { why: 'state' }])
    expect(stockAsks(box, 'en')).toEqual([])
    box.me = 'ann'
    const [ask] = stockAsks(box, 'vi'); expect(ask).toMatchObject({ by: 'bob', title: `Phiếu kiểm kho ${slip.number}`, line: 'Lệch 1 trong 2 mã đã đếm', facts: [['Lamp', '−2']], worth: 1600 })
    ask!.yes!.run(); expect(box.one('slip', slip.id)).toMatchObject({ state: 'done', handed: { by: 'bob' } }); expect(lies(box)).toBe(8); expect(stockAsks(box, 'en')).toEqual([])
  })
  it('keeps the difference that was found when goods were sold before the yes', () => {
    const box = screen(lamps(), 'bob'), slip = slipOf(handIn(box, count(8)))
    goOut(box, 'lamp', 3); expect(lies(box)).toBe(7)
    box.me = 'ann'; expect(approve(box, slip.id)).toBeUndefined()
    expect(lies(box)).toBe(5); expect(box.one('slip', slip.id)!.lines[0]).toMatchObject({ n: 5, was: 7, draftWas: 10 })
  })
  it('does not put a stock below nothing', () => {
    const box = screen(lamps(), 'bob'), slip = slipOf(handIn(box, count(2)))
    goOut(box, 'lamp', 5); box.me = 'ann'
    expect(approve(box, slip.id)).toMatchObject({ why: 'moved', line: { words: 'Lamp' } }); expect(lies(box)).toBe(5); expect(box.one('slip', slip.id)!.state).toBe('draft')
  })
  it('sent back it waits for whoever counted, and is handed in again', () => {
    const box = screen(lamps(), 'bob'), slip = slipOf(handIn(box, count(8)))
    box.me = 'ann'; expect(sendBack(box, slip.id, ' Look behind the door ')).toBeUndefined(); expect(stockAsks(box, 'en')).toEqual([]); expect(approve(box, slip.id)).toEqual({ why: 'state' })
    box.me = 'cy'; expect(stockAsks(box, 'en')).toEqual([])
    box.me = 'bob'; expect(stockAsks(box, 'en')).toMatchObject([{ title: `Count ${slip.number} again`, line: 'Look behind the door', by: 'ann' }])
    const again = slipOf(handIn(box, count(10), slip.id)); expect(again.id).toBe(slip.id); expect(again.handed!.back).toBeUndefined()
    box.me = 'ann'; expect(stockAsks(box, 'en')).toMatchObject([{ line: 'All 2 as they should be' }])
  })
  it('is not handed in with a row nobody counted', () => {
    const box = screen(lamps(), 'bob'), half = count(8); half.lines[1] = { ...half.lines[1]!, n: 0, uncounted: true }
    expect(handIn(box, half)).toMatchObject({ why: 'number' }); expect(box.all('slip')).toEqual([])
  })
})

describe('on the server', () => {
  it('takes what was handed in, and only an owner’s yes', async () => {
    const os = await open(undefined, { first: lamps }), bob = await came(os, 'bob'), cy = await came(os, 'cy'), ann = await came(os, 'ann')
    const his = screen(lamps(), 'bob'), slip = slipOf(handIn(his, count(8)))
    expect(await bob.put(...his.changes)).toMatchObject({ status: 200 })
    const now = () => os.box.one('slip', slip.id)!; expect(now().handed!.by).toBe('bob')
    const step = { to: 'done' as const, by: 'bob', at: Date.now() }
    for (const [why, who, next] of [
      ['whoever counted cannot finish it', bob, { ...now(), state: 'done', steps: [...now().steps, step] }],
      ['nor change what was handed in', bob, { ...now(), lines: [{ ...now().lines[0]!, n: 1 }, now().lines[1]!] }],
      ['nor send it back', bob, { ...now(), handed: { ...now().handed!, back: { by: 'bob', at: Date.now() } } }],
      ['nor hand it in as somebody else', cy, { ...now(), handed: { by: 'bob', at: Date.now() } }],
    ] as [string, typeof bob, StoreSlip][]) expect((await who.put(edit('slip', now(), next))).status, why).toBeGreaterThanOrEqual(400)
    expect(now()).toMatchObject({ state: 'draft', lines: [{ n: 8 }, { n: 5 }] })
    // Three are sold before the owner looks.
    const today = (who: string): Held => ({ ...lamps(), row: os.box.all('row').map((one) => asSeen(os.box, who, 'row', one)), batch: os.box.all('batch'), trip: os.box.all('trip'), slip: os.box.all('slip') })
    const till = screen(today('cy'), 'cy'); goOut(till, 'lamp', 3); expect(await cy.put(...till.changes)).toMatchObject({ status: 200 })
    const hers = screen(today('ann'), 'ann'); expect(approve(hers, slip.id)).toBeUndefined()
    expect(await ann.put(...hers.changes)).toMatchObject({ status: 200 })
    expect(now()).toMatchObject({ state: 'done', handed: { by: 'bob' } }); expect(hereIn(os.box, 'lamp', '')).toBe(5)
  })
  it('lets an owner send it back, and whoever counted hand it in again', async () => {
    const os = await open(undefined, { first: lamps }), bob = await came(os, 'bob'), ann = await came(os, 'ann')
    const his = screen(lamps(), 'bob'), slip = slipOf(handIn(his, count(8))); await bob.put(...his.changes)
    const now = () => os.box.one('slip', slip.id)!, hers = screen({ ...lamps(), slip: [now()] }, 'ann'); sendBack(hers, slip.id, 'Again')
    expect(await ann.put(...hers.changes)).toMatchObject({ status: 200 }); expect(now().handed!.back).toMatchObject({ by: 'ann', why: 'Again' })
    const more = screen({ ...lamps(), slip: [now()] }, 'bob'); handIn(more, count(9), slip.id)
    expect(await bob.put(...more.changes)).toMatchObject({ status: 200 }); expect(now()).toMatchObject({ state: 'draft', lines: [{ n: 9 }, { n: 5 }], handed: { by: 'bob' } }); expect(now().handed!.back).toBeUndefined()
  })
})
