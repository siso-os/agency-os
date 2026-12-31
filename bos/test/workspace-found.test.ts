// How the shop is found, where it goes wrong: a day that is over and is written again, an old address that goes round in a ring, a page of words that is for some of
// us alone, a bad word about a thing that would go quietly. Every edit is asked of the server too.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Box } from '../workspace/src/base/box.ts'
import type { Doc, Held, Kept, Leaf, Order, Phrase } from '../workspace/src/base/model.ts'
import { answered } from '../workspace/src/customers/how.ts'
import { write } from '../workspace/src/docs/write.ts'
import { heardIn, offered, reply, show, waitsIn } from '../workspace/src/found/heard.ts'
import { freeSlug, goodsOf, leavesIn, saidIn } from '../workspace/src/found/leaf.ts'
import { lead, lighter, mend, offerFor, setLeaf } from '../workspace/src/found/mend.ts'
import { leads, pathOf, readList, straight, usesOf, wrongMoved } from '../workspace/src/found/moved.ts'
import { answersIn, isReady, pageAt, pagesIn, standIn } from '../workspace/src/found/pages.ts'
import { gathered, isDue, movedBy, readConsole, sorted, stood, wrongWords } from '../workspace/src/found/phrase.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { shop } from './workspace-deliver-kit.ts'
import { FRONT, ROWS, SHOP, shopHeld } from './shop-goods.ts'

const DAY = '2027-03-03', NOW = new Date(`${DAY}T10:00:00`).getTime()
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const doc = (id: string, title: string, text: string, more: Partial<Doc> = {}): Doc => ({ id, parent: null, order: 1, title, body: write(text), by: 'me', at: NOW, made: NOW, ...more })
const leaf = (id: string, docs: Leaf['docs'], more: Partial<Leaf> = {}): Leaf => ({ id, kind: 'guide', slug: id, docs, day: DAY, on: true, foot: true, by: 'me', at: NOW, ...more })
const LINE = { ...FRONT(), line: { en: 'A shop for the kitchen.', vi: 'Cửa hàng cho gian bếp.' } }
const store = (more: Held = {}) => shop('GBP', { table: shopHeld().table!, row: ROWS(), site: [{ ...SHOP, shop: LINE }], ...more })
const page = (box: Box, id: string) => pagesIn(box).find((one) => one.id === id)!
const put = (box: Box, id: string) => { const one = page(box, id), stand = standIn(box)!; return mend(box, stand, one, one.wrong[0]!) }

describe('the pages of the shop', () => {
  it('counts every page somebody could find, and all of them are ready here', () => {
    const { box } = store(), all = pagesIn(box)
    expect(all.filter((one) => one.kind === 'thing')).toHaveLength(15); expect(all.filter((one) => one.kind === 'shelf')).toHaveLength(5)
    expect(all.filter((one) => !isReady(one))).toEqual([])
  })
  it('a thing without words gets a sentence out of its own facts, in the column its words stand in', () => {
    const { box, no } = store({ row: ROWS().map((one) => (one.id === 'lamp' ? { ...one, values: { ...one.values, words: ' ' } } : one)) })
    expect(page(box, 'p:lamp').wrong).toEqual([{ is: 'about' }]); expect(put(box, 'p:lamp')).toBe(true)
    expect(box.one('row', 'lamp')!.values.words).toBe('Reading lamp, Fenn, lamps: size 48 cm, made of Brass and linen.')
    expect(isReady(page(box, 'p:lamp'))).toBe(true); expect(no).toEqual([]); box.undo(); expect(isReady(page(box, 'p:lamp'))).toBe(false)
  })
  it('makes nothing up: without a fact there is nothing to press', () => {
    const { box } = store({ row: ROWS().map((one) => (one.id === 'crate' ? { ...one, values: { name: 'Folding crate', kind: 'keep', price: 16, web: true, left: 4 } } : one)) }), one = page(box, 'p:crate')
    expect(offerFor(standIn(box)!, one, one.wrong[0]!)).toBeUndefined(); expect(mend(box, standIn(box)!, one, one.wrong[0]!)).toBe(false)
  })
  it('the second page with a title says what tells it apart, and its thing keeps its name', () => {
    const { box, no } = store({ row: ROWS().map((one) => (one.id === 'globe' ? { ...one, values: { ...one.values, name: 'Reading lamp' } } : one)) })
    expect(page(box, 'p:lamp').wrong).toEqual([]); expect(page(box, 'p:globe').wrong).toEqual([{ is: 'title', like: 'Reading lamp' }]); put(box, 'p:globe')
    expect(box.one('heading', 'p:globe')!.title).toEqual({ en: 'Reading lamp, Glass' }); expect(box.one('row', 'globe')!.values.name).toBe('Reading lamp'); expect(isReady(page(box, 'p:globe'))).toBe(true); expect(no).toEqual([])
  })
  it('what is sold out goes from the top of the shop, and what is there stands in its place', () => {
    const room = { id: 'room', title: { en: 'Kitchen' }, across: 300, spots: [{ id: 'a', name: { en: 'On the table' }, x: 50, things: [{ row: 'jug' }, { row: 'bowl' }] }], sets: [{ id: 's', name: { en: 'First' }, with: { a: 'jug' } }] }
    const { box, no } = store({ site: [{ ...SHOP, shop: { ...LINE, scenes: [room] } }] })
    expect(page(box, 'home').wrong).toMatchObject([{ is: 'out', name: 'Water jug' }]); put(box, 'home')
    expect(box.one('site', 'shop')!.shop!.scenes![0]!.sets![0]!.with).toEqual({ a: 'bowl' }); expect(isReady(page(box, 'home'))).toBe(true); expect(no).toEqual([])
  })
  it('a page of words nobody links to, with a picture that says nothing', () => {
    const body = [...write('# Oil it\nTwice a year.'), { id: 'pic', type: 'image', props: { url: 'kept:oak', name: 'IMG_2210.jpg' } }]
    const { box, no } = store({ doc: [doc('d', 'Looking after oak', '', { body })], leaf: [leaf('oak', { en: 'd' }, { foot: undefined })], file: [{ id: 'oak', name: 'IMG_2210.jpg', folder: null, type: 'image/jpeg', size: 1000, by: 'me', at: NOW, shows: ['board'] } as Kept] })
    expect(page(box, 'r:oak').wrong.map((one) => one.is)).toEqual(['words', 'alone']); put(box, 'r:oak'); put(box, 'r:oak')
    expect(isReady(page(box, 'r:oak'))).toBe(true); expect(JSON.stringify(box.one('doc', 'd')!.body)).toContain('"caption":"Chopping board, oak"'); expect(box.one('leaf', 'oak')!.foot).toBe(true); expect(no).toEqual([])
  })
  it('a picture too heavy is one file less heavy everywhere it stood', () => {
    const { box, no } = store({ row: ROWS().map((one) => (['pan', 'pot'].includes(one.id) ? { ...one, values: { ...one.values, photo: 'kept:big' } } : one)), file: [{ id: 'big', name: 'pan.jpg', folder: null, type: 'image/jpeg', size: 4_000_000, by: 'me', at: NOW } as Kept] })
    expect(page(box, 'p:pan').wrong).toEqual([{ is: 'heavy', ref: 'kept:big', bytes: 4_000_000 }])
    lighter(box, 'kept:big', { id: 'small', name: 'pan.jpg', type: 'image/jpeg', size: 200_000, wide: 1600, high: 1200 }, () => true)
    expect([box.one('row', 'pan')!.values.photo, box.one('row', 'pot')!.values.photo]).toEqual(['kept:small', 'kept:small']); expect(pagesIn(box).every(isReady)).toBe(true); expect(no).toEqual([])
  })
})

describe('the words we want to be found for', () => {
  const one = (stands: Phrase['stands'] = []): Phrase => ({ id: 'p', words: 'oak board', stands, by: 'me', at: 1 }), at = (day: string, place: number | null) => ({ day, at: place, from: 'typed' as const, by: 'me' })
  it('are looked at again by how good they stand', () => {
    expect(isDue(one(), DAY)).toBe(true)
    expect([isDue(one([at('2027-02-26', 12)]), DAY), isDue(one([at('2027-02-25', 12)]), DAY)]).toEqual([false, true])
    expect([isDue(one([at('2027-02-05', null)]), DAY), isDue(one([at('2027-02-04', null)]), DAY)]).toEqual([false, true])
    expect([isDue(one([at('2027-02-25', null)]), DAY, '2027-02-26'), isDue(one([at('2027-02-25', null)]), DAY, '2027-02-25')]).toEqual([true, false])
  })
  it('a day that is over is never changed, today is, and tomorrow is not there yet', () => {
    const had = one([at('2027-03-01', 9), at(DAY, 8)])
    expect(stood(had, at('2027-03-01', 3), DAY)).toEqual({ stop: 'over' }); expect(stood(had, at('2027-03-04', 3), DAY)).toEqual({ stop: 'ahead' }); expect(stood(had, at('2027-02-30', 3), DAY)).toEqual({ stop: 'day' })
    expect(stood(had, at(DAY, 7.26), DAY)).toMatchObject({ stands: [{ day: '2027-03-01', at: 9 }, { day: DAY, at: 7.3 }] }); expect(stood(had, at('2027-02-20', 140), DAY)).toMatchObject({ stands: [{ day: '2027-02-20', at: null }, {}, {}] })
  })
  it('the server keeps the past as it was, whoever asks', async () => {
    const { box, no } = store({ phrase: [one([at('2027-03-01', 9)])] })
    box.patch('phrase', 'p', { stands: [at('2027-03-01', 1)] }); await box.settled(); expect(no).toHaveLength(1)
    const other = store({ phrase: [one([at('2027-03-01', 9)])] }); other.box.patch('phrase', 'p', { stands: [at('2027-03-01', 9), at(DAY, 4)] }); await other.box.settled(); expect(other.no).toEqual([])
  })
  it('goes up when the place is a smaller number', () => { expect(movedBy(one([at('2027-01-20', 14), at('2027-02-20', 11), at('2027-03-02', 6)]))).toBe(8); expect(movedBy(one([at(DAY, 6)]))).toBeUndefined() })
  it('are there once, however they are typed', () => { expect(wrongWords('  Oak   BOARD ', [one()])).toBe('twice'); expect(wrongWords('Oak board', [one()], 'p')).toBeUndefined(); expect(wrongWords(' ', [])).toBe('empty') })
  it('reads the file of the search console in both languages, whatever stands above and beside', () => {
    const en = readConsole([{ cells: cellsOf('Top queries,Clicks,Impressions,CTR,Position\noak board,"1,204",9000,13%,3.4\nOak  Board,1,1000,0.1%,8.4\n"lamp, brass",0,12,0%,55') }, { cells: cellsOf('Date,Clicks\n2027-02-27,3\n2027-03-01,2') }])!
    expect(en.day).toBe('2027-03-01'); expect(en.all[0]).toEqual({ words: 'oak board', taps: 1205, shown: 10000, at: 3.9 }); expect(en.all[1]!.words).toBe('lamp, brass')
    const vn = readConsole([{ cells: cellsOf('Cụm từ tìm kiếm hàng đầu;Lượt nhấp;Lượt hiển thị;CTR;Vị trí\nthớt gỗ sồi;4;120;3,3%;8,5') }])!; expect(vn.all).toEqual([{ words: 'thớt gỗ sồi', taps: 4, shown: 120, at: 8.5 }])
    expect(readConsole([{ cells: cellsOf('Top queries,Clicks,Impressions,CTR,Position\noak board,1,20,5%,3\na torn line') }])!.all.map((one) => one.words)).toEqual(['oak board'])
    expect(readConsole([{ cells: cellsOf('Name,Price\nLamp,4') }])).toBeUndefined()
    const { ours, others } = sorted(en.all, [one()]); expect(ours).toHaveLength(1); expect(others.map((each) => each.words)).toEqual(['lamp, brass'])
  })
  it('without anybody who saw it, its place is the plain middle', () => { expect(gathered([{ words: 'a', at: 4, shown: 0, taps: 0 }, { words: 'A', at: 8, shown: 0, taps: 0 }])[0]!.at).toBe(6) })
})

describe('an old address', () => {
  it('is kept without the house before it, its tail and what visitors are counted by', () => {
    expect(pathOf('https://old.example/Kettle/?utm_source=x&fbclid=1#top')).toBe('/Kettle'); expect(pathOf('/index.php?id=4&utm_medium=mail')).toBe('/index.php?id=4'); expect(pathOf('/thớt')).toBe('/thớt')
    for (const bad of ['kettle', '', 'javascript:alert(1)', '/a b', 'ftp://x/y']) expect(pathOf(bad), bad).toBeUndefined()
  })
  it('is refused, each time with its own reason', () => {
    const { box } = store(), answers = answersIn(box), had = [{ id: 'm', from: '/old-pan', to: '/s/products/x/pan', by: 'me', at: 1 }], wrong = (from: string, to: string, all = had) => wrongMoved({ from, to }, all, answers)
    expect(wrong('/kettle', '/s/collections/all')).toBeUndefined()
    expect(wrong('/OLD-pan', '/s/')).toBe('twice'); expect(wrong('/s/products/alder-frying-pan/pan', '/s/')).toBe('answers'); expect(wrong('/', '/s/')).toBe('from'); expect(wrong('/kettle', '/s/products/x/none')).toBe('nowhere')
    expect(wrong('/a', '/a')).toBe('ring'); expect(wrong('/b', '/a', [{ id: '1', from: '/a', to: '/c', by: '', at: 1 }, { id: '2', from: '/c', to: '/b', by: '', at: 1 }])).toBe('ring'); expect(wrong('/kettle', '/old-pan')).toBe('nowhere')
  })
  it('that led to what is old itself goes straight on, so nobody is sent twice', async () => {
    const { box, no } = store({ row: ROWS().filter((one) => one.id !== 'pot'), moved: [{ id: 'm', from: '/pot', to: '/s/products/alder-stock-pot-with-lid/pot', by: 'me', at: 1 }] })
    lead(box, { from: '/s/products/alder-stock-pot-with-lid/pot', to: '/s/collections/all' }); await box.settled()
    expect(box.all('moved').map((one) => one.to)).toEqual(['/s/collections/all', '/s/collections/all']); expect(no).toEqual([]); expect(straight([], { from: '/a', to: '/b' })).toEqual([])
  })
  it('is found with what stands behind it first, then without', () => {
    const all = [{ id: '1', from: '/i.php?id=4', to: '/a', by: '', at: 1 }, { id: '2', from: '/i.php', to: '/b', by: '', at: 1 }]
    expect([leads(all, '/i.php?id=4&gclid=9')?.id, leads(all, '/i.php?id=5')?.id, leads(all, '/I.PHP/')?.id, leads(all, '/x')]).toEqual(['1', '2', '2', undefined])
  })
  it('a list is judged line by line, each as if those before it were in', () => {
    { const { box } = store(); expect(readList(cellsOf('/kettle /s/collections/all\n/lamp  /s/nowhere'), [], answersIn(box)).map((one) => [one.from, one.stop])).toEqual([['/kettle', undefined], ['/lamp', 'nowhere']]) }
    const { box } = store(), lines = readList(cellsOf('Old,New\nhttps://old.example/kettle,/s/collections/all\n/kettle/,/s/\n/lamp,/s/nowhere'), [], answersIn(box))
    expect(lines.map((one) => one.stop)).toEqual([undefined, 'twice', 'nowhere']); expect(lines[0]!.from).toBe('/kettle')
  })
  it('only the server counts who comes by it, and it is never made to a page that is not there', async () => {
    const { box, no } = store({ moved: [{ id: 'm', from: '/old', to: '/s/', uses: { '2027-03-01': 2 }, by: 'me', at: 1 }] })
    box.patch('moved', 'm', { uses: { '2027-03-01': 900 } }); await box.settled(); expect(no).toHaveLength(1); expect(usesOf({ uses: { '2027-03-01': 2, '2027-03-02': 1 } }, '2027-03-02')).toBe(1)
    lead(box, { from: '/x', to: '/s/products/no/none' }); await box.settled(); expect(no).toHaveLength(2)
  })
})

describe('a page of words', () => {
  it('is read in the language there is, and stands there only while its page does', () => {
    const { box } = store({ doc: [doc('d', 'Looking after oak', 'Oil it twice a year.')], leaf: [leaf('oak', { en: 'd' })] }), [one] = leavesIn(box)
    expect(saidIn(one!, 'vi')).toMatchObject({ lang: 'en', title: 'Looking after oak', about: 'Oil it twice a year.' }); expect(answersIn(box)('/s/vi/read/oak')).toBe(true)
    box.patch('doc', 'd', { bin: NOW }); expect(leavesIn(box)).toEqual([]); expect(answersIn(box)('/s/read/oak')).toBe(false)
  })
  it('a line of things only is goods, a thing inside a sentence is not', () => { const [a, b] = write('@[row:pan], @[row:pot]\nTake the @[row:pan] first.'); expect(goodsOf(a!)).toEqual(['pan', 'pot']); expect(goodsOf(b!)).toEqual([]) })
  it('gets another address, and the old one leads there', async () => {
    const { box, no } = store({ doc: [doc('d', 'Oak', 'Oil.')], leaf: [leaf('oak', { en: 'd' })] })
    expect(setLeaf(box, 'oak', { slug: 'oak-boards' })).toBeUndefined(); await box.settled(); expect(box.all('moved')).toMatchObject([{ from: '/s/read/oak', to: '/s/read/oak-boards' }]); expect(no).toEqual([])
    expect(setLeaf(box, 'oak', { slug: 'oak' })).toBeUndefined(); await box.settled(); expect(box.all('moved')).toMatchObject([{ from: '/s/read/oak-boards', to: '/s/read/oak' }]); expect(no).toEqual([])
    expect(setLeaf(box, 'oak', { slug: 'Oak boards' })).toBe('slug'); expect(freeSlug('Oak', [leaf('oak', {})])).toBe('oak-2')
  })
  it('nothing kept for some of us goes out that way, not by hand either', async () => {
    const { box, no } = store({ doc: [doc('top', 'For two', '', { only: ['me'] }), doc('d', 'Prices we pay', 'Low.', { parent: 'top' })], leaf: [leaf('oak', { en: 'd' }, { on: false })] })
    expect(setLeaf(box, 'oak', { on: true })).toBe('only'); box.patch('leaf', 'oak', { on: true }); await box.settled(); expect(no).toHaveLength(1)
  })
  it('an address in a file finds its page', () => { const { box } = store({ doc: [doc('d', 'Oak', 'Oil.')], leaf: [leaf('oak', { en: 'd' })] }), all = pagesIn(box); expect(['https://shop.example/s/vi/products/any/pan?v=1', 'https://shop.example/s/read/oak', 'https://shop.example/s/', '/else'].map((one) => pageAt(all, one, ['en', 'vi']))).toEqual(['p:pan', 'r:oak', 'home', undefined]) })
})

describe('what people said about a thing', () => {
  const order = (box: Box, id: string, who: string, asked: Partial<NonNullable<Order['asked']>> = {}, by = 'ann'): Order => box.put('order', { ...newOrder(box), id, number: id, who, by, state: 'over', lines: [{ ...newLine(), words: 'Pan', stock: 'pan', count: 1, price: 3800 }, { ...newLine(), words: 'Mug', stock: 'mug', count: 1, price: 900 }], asked: { key: `${id}-key`, by: 'me', at: NOW - 1000, ...asked } } as Order)
  const heard = (box: Box) => heardIn(box, standIn(box)!.goods)
  it('comes from an order, is about the largest thing on it, and waits for somebody here', () => {
    const { box } = store(); order(box, 'a', 'Kim Doe'); expect(heard(box).size).toBe(0)
    expect(answered(box, 'a', { score: 5, words: ' Even heat. ', may: true })).toBeUndefined()
    expect(heard(box).get('pan')).toMatchObject({ n: 1, stars: 5, waits: 1, held: 0, shown: [] }); expect(waitsIn(box).map((one) => one.id)).toEqual(['a'])
    show(box, 'a', true); expect(heard(box).get('pan')).toMatchObject({ waits: 0, shown: [{ who: 'Kim', words: 'Even heat.', score: 5 }] }); expect(heard(box).has('mug')).toBe(false)
  })
  it('without their yes only the number counts', () => { const { box } = store(); order(box, 'a', 'Kim'); answered(box, 'a', { score: 2, words: 'Bent.' }); expect(offered(box.one('order', 'a')!.asked)).toBe(false); expect(show(box, 'a', true)).toBe('may'); expect(heard(box).get('pan')).toMatchObject({ n: 1, stars: 2, waits: 0, held: 0, shown: [] }) })
  it('a bad one that is not shown is counted out loud, with a reason, and not by whoever sold it', () => {
    const { box } = store(); order(box, 'a', 'Kim'); order(box, 'b', 'Lee', {}, 'me'); for (const id of ['a', 'b']) answered(box, id, { score: 1, words: 'It leaks.', may: true })
    expect(show(box, 'a', false)).toBe('why'); expect(show(box, 'b', false, 'No')).toBe('own'); expect(show(box, 'a', false, 'A street address in it')).toBeUndefined()
    expect(heard(box).get('pan')).toMatchObject({ n: 2, stars: 1, waits: 1, held: 1, shown: [] })
  })
  it('their words stay theirs, and ours stand under them', async () => {
    const { box, no } = store({ order: [{ ...newOrder(store().box), id: 'a', number: 'a', who: 'Kim', by: 'me', state: 'over', lines: [{ ...newLine(), words: 'Pan', stock: 'pan', count: 1, price: 3800 }], asked: { key: 'k', by: 'me', at: 1, score: 2, words: 'Bent.', got: 2, may: true } } as Order] })
    expect(reply(box, 'a', 'We send you another.')).toBeUndefined(); await box.settled(); expect(no).toEqual([])
    const asked = box.one('order', 'a')!.asked!; box.patch('order', 'a', { asked: { ...asked, score: 5 } }); await box.settled(); expect(no).toHaveLength(1)
  })
})
