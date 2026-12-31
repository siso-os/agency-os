// @vitest-environment jsdom
// origin: siso build. The pictures of the products: kept once, a new version beside the old one, found by any word, taken home under a name that says what it shows, small before they go up.
import { describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Kept } from '../workspace/src/base/model.ts'
import { thingsOf, type Thing } from '../workspace/src/goods/list.ts'
import { bestFirst, bringBack, byRef, findPics, picLack, putAgain, putNew, putVersion, refOf, shelfOf, takeDown, takeName, twinOf, versionsOf } from '../workspace/src/goods-pics/pics.ts'
import { fitTo, NoPicture, smallest } from '../workspace/src/goods-pics/shrink.ts'
import { shopHeld } from './shop-goods.ts'

vi.mock('../workspace/src/goods-pics/shrink-canvas.ts', () => ({ shrink: vi.fn(async (file: Blob) => ({ blob: new Blob([await file.text(), ' small'], { type: 'image/jpeg' }), wide: 1200, high: 1200 })) }))
const yes = () => true, pic = (id: string, more: Partial<Kept> = {}): Kept => ({ id, name: `${id}.jpg`, folder: null, type: 'image/jpeg', size: 1000, by: 'me', at: 1, wide: 1200, high: 1200, ...more })
const open = (file: Kept[] = []) => { const box = new Box(memorySource(), { ...shopHeld(), file }); return { box, field: box.all('table')[0]!.sell!.picture!, thing: (id: string): Thing => thingsOf(box).find((one) => one.id === id)!, files: () => box.all('file') } }
const parcel = (id: string, print = id) => ({ id, name: `${id}.jpg`, type: 'image/jpeg', size: 900, wide: 1200, high: 1200, print })

describe('small before it goes up', () => {
  it('takes the largest that fits, never larger than it was, and a small one keeps its size', async () => {
    expect(fitTo(4000, 3000, 2000)).toEqual({ wide: 2000, high: 1500 }); expect(fitTo(600, 400, 2000)).toEqual({ wide: 600, high: 400 })
    const tried: string[] = [], draw = (most: number) => async (wide: number, high: number, good: number) => { tried.push(`${wide}x${high} ${good}`); return new Blob([new Uint8Array(Math.round(wide * high * good / most))]) }
    expect(await smallest(4000, 3000, draw(1), 1_000_000)).toMatchObject({ wide: 1280, high: 960 }); expect(tried[0]).toBe('2000x1500 0.86')
    tried.length = 0; await expect(smallest(600, 400, async (...all) => { tried.push(all.join()); return new Blob([new Uint8Array(9)]) }, 5)).rejects.toThrow(NoPicture); expect(tried).toHaveLength(4)
  })
})
describe('a shelf a product', () => {
  it('keeps the same picture once, for however many products', () => {
    const { box, files } = open(); putNew(box, parcel('a'), 'kettle-red'); const twin = twinOf(files(), 'a')!
    expect(putAgain(box, twin, 'kettle-red').how).toBe('there'); expect(putAgain(box, twin, 'mug')).toMatchObject({ how: 'again', file: { shows: ['kettle-red', 'mug'] } }); expect(files()).toHaveLength(1); expect(twinOf(files(), undefined)).toBeUndefined()
  })
  it('puts a new version where the old one stood, keeps the old one, and lets it come back', () => {
    const { box, field, thing, files } = open([pic('a', { shows: ['kettle-red', 'mug'] })]); for (const id of ['kettle-red', 'mug']) box.patch('row', id, { values: { ...box.one('row', id)!.values, [field]: ['kept:a', 'https://x.example/b.jpg'] } })
    putVersion(box, box.one('file', 'a')!, parcel('b'), yes); expect(thing('kettle-red').pictures).toEqual(['kept:b', 'https://x.example/b.jpg']); expect(thing('mug').pictures[0]).toBe('kept:b')
    expect(versionsOf(files(), box.one('file', 'a')!).map((one) => [one.id, one.version!.n, !!one.version!.old])).toEqual([['b', 2, false], ['a', 1, true]])
    putVersion(box, box.one('file', 'b')!, parcel('c'), yes); expect(box.one('file', 'c')!.version).toEqual({ of: 'a', n: 3 })
    bringBack(box, box.one('file', 'a')!, yes); expect(thing('kettle-red').pictures[0]).toBe('kept:a'); expect(files().filter((one) => !one.version?.old).map((one) => one.id)).toEqual(['a'])
    // The same bytes as an older version show the one that stands now.
    expect(putAgain(box, box.one('file', 'b')!, 'kettle-green')).toMatchObject({ how: 'again', file: { id: 'a' } })
    box.undo(); box.undo(); expect(thing('kettle-red').pictures[0]).toBe('kept:c')
  })
  it('leaves a product alone that this person may not change', () => { const { box, field, thing } = open([pic('a', { shows: ['kettle-red', 'mug'] })]); for (const id of ['kettle-red', 'mug']) box.patch('row', id, { values: { ...box.one('row', id)!.values, [field]: 'kept:a' } }); putVersion(box, box.one('file', 'a')!, parcel('b'), (row) => row.id === 'mug'); expect([thing('kettle-red'), thing('mug')].map((one) => one.pictures)).toEqual([['kept:a'], ['kept:b']]) })
  it('goes to the bin only when it shows nothing else any more, and comes back from there', () => { const { box, files } = open([pic('a', { shows: ['kettle-red', 'mug'], print: 'p' })]); takeDown(box, box.one('file', 'a')!, 'mug'); expect(box.one('file', 'a')).toMatchObject({ shows: ['kettle-red'] }); expect(box.one('file', 'a')!.bin).toBeUndefined(); takeDown(box, box.one('file', 'a')!, 'kettle-red', 9); expect(box.one('file', 'a')!.bin).toBe(9); expect(putAgain(box, twinOf(files(), 'p')!, 'mug')).toMatchObject({ how: 'again', file: { shows: ['mug'], bin: undefined } }) })
  it('tells what stands on the product from what only lies there, the best first', () => {
    const { box, field, thing, files } = open([pic('a', { shows: ['mug'] }), pic('low', { shows: ['mug'], wide: 300, high: 300 }), pic('long', { shows: ['mug'], wide: 3000, high: 1000 }), pic('square', { shows: ['mug'], at: 5 }), pic('gone', { shows: ['mug'], bin: 1 })]); box.patch('row', 'mug', { values: { ...box.one('row', 'mug')!.values, [field]: 'kept:a' } })
    const { on, beside } = shelfOf(thing('mug'), files()); expect(on).toMatchObject([{ ref: 'kept:a', file: { id: 'a' } }]); expect(beside.map((one) => one.id)).toEqual(['square', 'long', 'low']); expect(bestFirst([]).length).toBe(0)
  })
  it('names who has no good picture, and claims nothing of one it cannot measure', () => {
    const { thing } = open(), with_ = (pictures: string[], photos?: number) => { const one = thing('mug'); return { pictures, table: { ...one.table, sell: { ...one.table.sell!, ...(photos ? { photos } : {}) } } } }, known = byRef([pic('s', { wide: 640, high: 1200 }), pic('a')])
    expect([with_([]), with_(['kept:s']), with_(['kept:a']), with_(['https://x.example/b.jpg']), with_(['kept:a'], 3)].map((one) => picLack(one, known))).toEqual(['none', 'small', null, null, 'few'])
  })
})
describe('finding and taking home', () => {
  it('finds by every word, of the file or of its product, with or without accents and dashes', () => {
    const files = [pic('a', { name: 'Mặt trước.jpg', shows: ['t'] }), pic('b', { name: 'side.jpg', shows: ['u'] }), pic('old', { shows: ['t'], version: { of: 'old', n: 1, old: true } }), pic('none')], things = new Map([['t', { name: 'Đèn bàn gỗ', code: 'DB-204', brand: 'Loam', group: 'Đèn' }], ['u', { name: 'Kettle', code: 'BK-1', brand: '', group: '' }]]), find = (words: string) => findPics(files, things, words).map((one) => one.id)
    expect(find('den go')).toEqual(['a']); expect(find('mat truoc loam')).toEqual(['a']); expect(find('ĐÈN')).toEqual(['a']); expect(find('db204')).toEqual(['a']); expect(find('den kettle')).toEqual([]); expect(find('')).toEqual(['a', 'b'])
  })
  it('gives it a name that says what it shows', () => { const thing = { name: 'Đèn bàn gỗ, 40 cm', code: 'DB-204' }; expect(takeName(pic('a'), thing, 2)).toBe('db-204-den-ban-go-40-cm-2.jpg'); expect(takeName(pic('a', { type: 'image/webp', version: { of: 'x', n: 3 } }), thing, 1)).toBe('db-204-den-ban-go-40-cm-1-v3.webp'); expect(takeName(pic('a', { name: ['..', '..', 'Mặt trước.jpeg'].join('/') }), undefined)).toBe('mat-truoc.jpg') })
})
describe('bringing one', () => {
  it('sends nothing twice, and writes nothing down that was not kept', async () => {
    const { bringPic, bringVersion } = await import('../workspace/src/goods-pics/pics-bring.ts'), { box, files } = open(), file = (words: string, name = 'IMG 1.HEIC') => new File([words], name, { type: 'image/heic' }), sent = vi.spyOn(box.source, 'keepFile')
    const first = await bringPic(box, file('one'), 'mug'); expect(first).toMatchObject({ how: 'new', file: { name: 'IMG 1.jpg', type: 'image/jpeg', wide: 1200, shows: ['mug'] } }); expect(first.file.print).toMatch(/^[0-9a-f]{64}$/); expect(refOf(first.file)).toBe(`kept:${first.file.id}`)
    expect((await bringPic(box, file('one', 'other.jpg'), 'kettle-red')).how).toBe('again'); expect(sent).toHaveBeenCalledTimes(1)
    expect((await bringVersion(box, box.one('file', first.file.id)!, file('two'), yes)).how).toBe('version'); expect((await bringVersion(box, files().find((one) => !one.version?.old)!, file('one'), yes)).file.id).toBe(first.file.id); expect(box.one('file', first.file.id)!.version!.old).toBeUndefined(); expect(sent).toHaveBeenCalledTimes(2)
    sent.mockRejectedValueOnce(new Error('away')); await expect(bringPic(box, file('three'), 'mug')).rejects.toThrow('away'); expect(files()).toHaveLength(2)
  })
})
