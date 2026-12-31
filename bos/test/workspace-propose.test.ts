// What a chat says about an order: a name that is one and not a sentence, a number, an address, what they want, and that only the picked pieces are taken.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order, Row, Table, Thread, Turn } from '../workspace/src/base/model.ts'
import { emptyDraft } from '../workspace/src/chatorder/draft.ts'
import { piecesOf, takeOver, wordsSince } from '../workspace/src/chatorder/propose.ts'
import { nameIn, readChat } from '../workspace/src/chatorder/read.ts'
import { lineFor, type Good } from '../workspace/src/till/goods.ts'

const good = (id: string, name: string): Good => ({ id, name, price: 1000, tax: '0', group: '', codes: [], weighed: false }), SHELF = [good('lamp', 'Brass floor lamp'), good('sofa', 'Emerald velvet sofa'), good('red', 'Clay vase, red'), good('blue', 'Clay vase, blue')]
const PEOPLE = { id: 'people', name: 'Customers', order: 1, buyers: true, fields: [{ id: 'n', name: 'Name', type: 'text' }, { id: 't', name: 'Phone', type: 'phone' }], by: 'me', at: 0 } as unknown as Table, KIM = { id: 'kim', table: 'people', order: 1, values: { n: 'Kim Dell', t: '0912 000 111' }, by: 'me', at: 0 } as unknown as Row
const box = new Box(memorySource(), { ...bare({ name: 'House', currency: 'EUR' }), table: [PEOPLE], row: [KIM] } as never), thread = (more: Partial<Thread> = {}) => ({ id: 't', wire: 'whatsapp', who: { name: 'mila_x' }, read: {}, at: 1, made: 1, state: 'open', ...more }) as Thread, says = (words: string, more: Partial<Thread> = {}) => piecesOf(box, thread(more), words, SHELF).map((one) => [one.of, one.shown, one.how])

describe('what they are called', () => {
  it.each([['my name is Mila Berg', 'Mila Berg'], ["Hi, I'm Kim Dell and I want a lamp", 'Kim Dell'], ['This is Theo.', 'Theo'], ['Name: kim dell', 'Kim Dell'], ['Tên: Nguyễn Thị Lan', 'Nguyễn Thị Lan'], ['Người nhận: trần văn minh', 'Trần Văn Minh'], ['em là Lan ạ', 'Lan'], ['tên mình là Lan nhé', 'Lan'], ["it's Zoë from last week", 'Zoë']])('reads %s', (said, want) => expect(nameIn(said)).toBe(want))
  it.each(["I'm looking for a lamp", 'this is the lamp I want', "I'm here", 'what is the name of this colour?', 'em là khách cũ', 'name on the box', 'tên sản phẩm là gì', 'I am at home', ''])('leaves %s', (said) => expect(nameIn(said)).toBeUndefined())
})
describe('one line with all of it', () => {
  it('falls into who, number and address', () => {
    expect(readChat('Mila Berg 0912 345 678, 4 Mill Lane, Wexmoor', SHELF)).toMatchObject({ name: 'Mila Berg', phone: '0912 345 678', place: '4 Mill Lane, Wexmoor', lines: [] })
    expect(readChat('Nguyễn Lan - 0912345678 - 12 đường Trần Phú, quận 5', SHELF)).toMatchObject({ name: 'Nguyễn Lan', phone: '0912345678', place: '12 đường Trần Phú, quận 5' })
    expect(readChat('Lan 0912345678 12 đường Trần Phú, quận 5', SHELF)).toMatchObject({ name: 'Lan', phone: '0912345678', place: '12 đường Trần Phú, quận 5' })
    expect(readChat('2 brass floor lamps, 0912345678', SHELF)).toMatchObject({ phone: '0912345678', lines: [{ count: 2 }] })
  })
  it('keeps a label before a colon apart from who wrote it', () => { expect(readChat('Name: kim dell\nAddress: 18 Quayside, Wexmoor\nPhone: 0912 345 678', SHELF)).toMatchObject({ name: 'Kim Dell', place: '18 Quayside, Wexmoor', phone: '0912 345 678' }); expect(readChat('Người nhận: Lan\nĐịa chỉ: 12 Trần Phú', SHELF)).toMatchObject({ name: 'Lan', place: '12 Trần Phú' }) })
  it('takes no address where there is none', () => { for (const said of ['I will be there at 10', 'two rooms on the 3rd floor', 'is it 4 metres long?', 'có 2 cái ở quận 5 không?']) expect(readChat(said, SHELF).place, said).toBeUndefined() })
})
describe('the proposal', () => {
  const words = "Hello! I'm Mila Berg.\n2 brass floor lamps please\none clay vase\n0912 555 666\nDeliver to 4 Mill Lane, Wexmoor"
  it('says each piece and how it is known', () => {
    expect(says(words)).toEqual([['who', 'Mila Berg', 'said'], ['phone', '0912 555 666', 'said'], ['place', '4 Mill Lane, Wexmoor', 'said'], ['thing', 'Brass floor lamp', 'said'], ['thing', 'one clay vase', 'said']])
    expect(says('hello')).toEqual([['who', 'mila_x', 'guess']]); expect(says('my number is 0912000111')[0]).toEqual(['who', 'Kim Dell', 'known']); expect(says("I'm Someone Else", { row: 'kim' })[0]).toEqual(['who', 'Kim Dell', 'known'])
  })
  it('takes the picked ones and nothing else, and hands back what could be two things', () => {
    const all = piecesOf(box, thread(), words, SHELF), add = (one: Good, count: number, lines: Order['lines']) => [...lines, lineFor(one, count)], done = takeOver(emptyDraft(), 't', all, add)
    expect(done.draft).toMatchObject({ thread: 't', who: 'Mila Berg', phone: '0912 555 666', place: '4 Mill Lane, Wexmoor', lines: [{ stock: 'lamp', count: 2 }] }); expect(done.unsure.map((one) => one.maybe.map((each) => each.id))).toEqual([['red', 'blue']])
    const some = takeOver(emptyDraft(), 't', all.filter((one) => one.of === 'thing').slice(0, 1), add); expect(some.draft.who).toBeUndefined(); expect(some.draft.place).toBe(''); expect(some.unsure).toEqual([])
  })
  it('reads on from the last order that was made from this chat', () => {
    const turn = (id: string, at: number, way: string, said: string) => ({ id, thread: 't', way, by: '', at, words: said }) as Turn, turns = [turn('c', 30, 'in', 'third'), turn('a', 10, 'in', 'first'), turn('b', 20, 'out', 'ours'), { ...turn('d', 40, 'in', 'other'), thread: 'x' }]
    expect(wordsSince({ id: 't' }, turns, [])).toBe('first\nthird'); expect(wordsSince({ id: 't' }, turns, [{ thread: 't', at: 15, state: 'confirmed' } as Order])).toBe('third'); expect(wordsSince({ id: 't' }, turns, [{ thread: 't', at: 50, state: 'cancelled' } as Order])).toBe('first\nthird')
  })
  it('stays quick with a long line', () => { const from = performance.now(); readChat(`I'm ${'A'.repeat(5000)} name name ${'Kim '.repeat(3000)}`, SHELF); nameIn('tên '.repeat(5000)); expect(performance.now() - from).toBeLessThan(1500) })
})
describe.each(['en', 'vi'] as const)('the made-up shop in %s', (lang) => {
  it('has a chat with all an order needs', async () => {
    const { shop } = await import('../workspace/src/sample/shop/open.ts'), { goodsOf } = await import('../workspace/src/till/goods.ts'), here = new Box(memorySource(), (await shop({ now: Date.now(), house: { lang } })) as never), one = here.one('thread', 't-wish')!
    const all = piecesOf(here, one, wordsSince(one, here.all('turn'), here.all('order')), goodsOf(here)); expect(all.map((each) => [each.of, each.how])).toEqual([['who', 'said'], ['phone', 'known'], ['place', 'said'], ['thing', 'said'], ['thing', 'said']]); expect(all.flatMap((each) => (each.read ? [[each.read.count, !!each.read.good]] : []))).toEqual([[1, true], [2, true]]); expect(one.came?.first.campaign).toBeTruthy()
  }, 60_000)
})
