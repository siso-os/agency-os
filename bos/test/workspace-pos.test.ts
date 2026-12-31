// What stands on the counter's new screens and is not drawn: how a bill is split, what is bought together, a sale that is brought, an old one handed in.
import { describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Order } from '../workspace/src/base/model.ts'
import { cents } from '../workspace/src/money/sums.ts'
import { readChat, readLine, weigh } from '../workspace/src/chatorder/read.ts'
import { along, boughtWith, ruleOf, saidWith } from '../workspace/src/till/along.ts'
import type { Good } from '../workspace/src/till/goods.ts'
import { heardWords, HEARD } from '../workspace/src/till/heard.ts'
import { partsOf, whole, wrongSplit, type Split } from '../workspace/src/till/split.ts'
import { typedSum } from '../workspace/src/till/said.ts'

const split = (part: Partial<Split>): Split => ({ cash: 0, transfer: 0, card: 0, debt: 0, ...part })
describe('one bill over the ways there are', () => {
  it('says which way carries all of it, and none when it is shared', () => {
    expect(whole(900, split({ card: 900 }))).toBe('card')
    expect(whole(900, split({ cash: 400, card: 500 }))).toBeUndefined()
    expect(whole(0, split({}))).toBeUndefined()
  })
  it('stops what is short, over, on account of nobody, or handed over too small', () => {
    expect(wrongSplit(900, split({ cash: 800 }), { coins: 800 })).toBe('rest')
    expect(wrongSplit(900, split({ cash: 901 }), { coins: 901 })).toBe('over')
    expect(wrongSplit(-5, split({}), { coins: 0 })).toBe('over')
    expect(wrongSplit(900, split({ debt: 900 }), { who: ' ', coins: 0 })).toBe('who')
    expect(wrongSplit(900, split({ debt: 900 }), { who: 'Mara', coins: 0 })).toBeUndefined()
    expect(wrongSplit(900, split({ cash: 900 }), { given: 500, coins: 900 })).toBe('given')
  })
  it('comes to payments that add up to the bill, and what is on account is none of them', () => {
    for (const [step, one] of [[5, split({ cash: 902, card: 98 })], [5, split({ cash: 903 })], [undefined, split({ transfer: 40, card: 60 })], [5, split({ cash: 303, debt: 697 })]] as const) {
      const parts = partsOf(one, 0, step)
      expect(parts.reduce((n, part) => n + part.amount, 0)).toBe(one.cash + one.transfer + one.card)
    }
    expect(partsOf(split({ cash: 902 }), 0, 5)).toEqual([{ way: 'cash', amount: 902, given: 900, round: -2 }])
    expect(partsOf(split({ cash: 902 }), 1000, 5)).toEqual([{ way: 'cash', amount: 902, given: 1000, round: -2 }])
    expect(partsOf(split({ cash: 303, debt: 697 }), 0, 5)).toEqual([{ way: 'cash', amount: 303, given: 303 }])
  })
  it('reads back every sum it wrote into a field, in both languages', () => {
    for (const lang of ['en', 'vi'] as const) { setLocale(lang); for (const [n, money] of [[229700, 'USD'], [5, 'USD'], [129050, 'EUR'], [2297000, 'VND'], [1234, 'VND'], [100, 'USD'], [123456789, 'USD']] as const) expect(cents(typedSum(n, money), money), `${lang} ${typedSum(n, money)}`).toBe(n) }
  })
  it('has words in both languages for how somebody heard of us', () => { for (const one of HEARD) expect(heardWords(one, 'vi')).not.toBe(heardWords(one, 'en')) })
})

const sold = (id: string, ...stock: string[]): Order => ({ id, number: id, who: '', currency: 'USD', state: 'over', steps: [], by: 'a', at: 0, lines: stock.map((one) => ({ id: `${id}${one}`, words: one, stock: one, count: 1, price: 100, tax: '0' })) })
const goods = new Map(['a', 'b', 'c', 'd'].map((id): [string, Good] => [id, { id, name: id, price: 100, tax: '0', group: '', codes: [], weighed: false, ...(id === 'd' ? { left: 0 } : {}) }]))
describe('bought together', () => {
  it('needs two sales that say so, the most often first, and never what is taken, or gone', () => {
    const orders = [sold('1', 'a', 'b'), sold('2', 'a', 'b'), sold('3', 'a', 'b', 'c'), sold('4', 'a', 'c'), sold('5', 'a', 'd'), sold('6', 'a', 'd')]
    expect(along(orders, new Set(['a']), goods).map((one) => one.id)).toEqual(['b', 'c'])
    expect(along(orders.slice(0, 1), new Set(['a']), goods)).toEqual([])
    expect(along(orders, new Set(), goods)).toEqual([])
    expect(along(orders.map((one) => ({ ...one, state: 'cancelled' as const })), new Set(['a']), goods)).toEqual([])
  })
  it('is counted as the owner set it: so many days back, from so many sales on', () => {
    const DAY = 86_400_000, now = 1000 * DAY, at = (one: Order, days: number) => ({ ...one, at: now - days * DAY }), orders = [at(sold('1', 'a', 'b'), 400), at(sold('2', 'a', 'b'), 300), at(sold('3', 'a', 'c'), 5), at(sold('4', 'a', 'c'), 6)]
    expect(boughtWith(orders, new Set(['a']), ruleOf({}), now)).toEqual([{ id: 'c', n: 2 }]); expect(boughtWith(orders, new Set(['a']), { days: 500, least: 1 }, now).map((one) => one.id)).toEqual(['b', 'c']); expect(boughtWith(orders, new Set(['a']), { days: 10, least: 3 }, now)).toEqual([])
    expect([ruleOf({ till: { along: { days: 30, least: 4 } } }), ruleOf({ till: { along: { days: 0, least: 1.5 } } })]).toEqual([{ days: 30, least: 4 }, { days: 365, least: 2 }])
  })
  it('does not count what came back, and a sale counts once for the whole basket', () => {
    const back = (one: Order, ...lines: string[]): Order => ({ ...one, back: [{ id: 'x', by: 'a', at: 1, lines: lines.map((line) => ({ line: `${one.id}${line}`, count: 1 })) }] }), orders = [sold('1', 'a', 'b', 'c'), sold('2', 'a', 'b', 'c'), sold('3', 'a', 'b')]
    expect(boughtWith([orders[0]!, back(orders[1]!, 'c'), orders[2]!], new Set(['a']))).toEqual([{ id: 'b', n: 3 }]); expect(boughtWith([orders[0]!, back(orders[1]!, 'a'), back(orders[2]!, 'a')], new Set(['a']))).toEqual([]); expect(boughtWith(orders, new Set(['a', 'b']))).toEqual([{ id: 'c', n: 2 }])
  })
  it('offers what somebody here said first, never what is taken, has no price or is gone', () => {
    const orders = [sold('1', 'a', 'b'), sold('2', 'a', 'b')], taken = new Set(['a']); expect(saidWith([{ goes: ['c', 'd', 'a'] }, undefined, { goes: ['c'] }], taken)).toEqual(['c', 'd']); expect(along(orders, taken, goods, { said: ['c', 'd', 'gone'] }).map((one) => one.id)).toEqual(['c', 'b']); expect(along(orders, taken, goods, { said: ['c'], most: 1 }).map((one) => one.id)).toEqual(['c']); expect(along([], new Set(), goods, { said: ['c'] })).toEqual([])
  })
})

const NAMES = ['Tufted three-seat sofa, emerald', 'Tufted three-seat sofa, storm', 'Tufted two-seat sofa, emerald', 'Tufted two-seat sofa, storm', 'Rolled-arm sofa, navy', 'Brass floor lamp', 'Oak table 160 cm', 'Oak table 200 cm', 'Sofa hai chỗ, xanh ngọc', 'Đèn cây đồng', 'Bình giữ nhiệt 500ml']
const SHELF = NAMES.map((name, n): Good => ({ id: String(n), name, price: 100, tax: '0', group: '', codes: [`95211000${n + 10}`], weighed: false }))
const readAs = (text: string) => readChat(text, SHELF).lines.map((one) => [one.count, one.good?.name ?? one.maybe.map((each) => each.name)])
describe('words from a chat', () => {
  it('reads what is meant, how many, and in which language it was said', () => {
    expect(readAs('Hi! I would like 2 rolled-arm sofas navy please')).toEqual([[2, 'Rolled-arm sofa, navy']])
    expect(readAs('two brass lamps and one oak table 200 cm')).toEqual([[2, 'Brass floor lamp'], [1, 'Oak table 200 cm']])
    expect(readAs('cho mình 2 sofa hai chỗ xanh ngọc và 1 đèn cây đồng nhé')).toEqual([[2, 'Sofa hai chỗ, xanh ngọc'], [1, 'Đèn cây đồng']])
    expect(readAs('binh giu nhiet 500ml x3')).toEqual([[3, 'Bình giữ nhiệt 500ml']])
    expect(readAs('9521100015')).toEqual([[1, 'Brass floor lamp']])
  })
  it('asks when it could be more than one, and never picks for them', () => { expect(readAs('3 tufted two-seat sofas')).toEqual([[3, ['Tufted two-seat sofa, emerald', 'Tufted two-seat sofa, storm']]]); expect(readLine('oak table', weigh(SHELF))!.maybe).toHaveLength(2) })
  it('takes talk for talk', () => { for (const talk of ['Hello, how are you?', 'ok thanks!', 'See you tomorrow at 10', 'Shop ơi còn mở cửa không', '']) expect(readAs(talk), talk).toEqual([]) })
  it('keeps the phone, the email and the address apart from what is ordered, and drops who wrote it and when', () => {
    const chat = readChat('[24/12, 10:32] Mara: 2 brass floor lamps\nMara Evers: my number is +44 20 7946 0272\nmara@example.org\nDeliver to 4 Mill Lane, Wexmoor.', SHELF)
    expect(chat.lines.map((one) => [one.count, one.good?.name])).toEqual([[2, 'Brass floor lamp']]); expect([chat.phone, chat.email, chat.place]).toEqual(['+44 20 7946 0272', 'mara@example.org', '4 Mill Lane, Wexmoor'])
    expect(readChat('Giao đến 12 Phố Huế, Hà Nội', SHELF).place).toBe('12 Phố Huế, Hà Nội')
    const inlineVi = readChat('Chào shop, cho mình 2 sofa hai chỗ xanh ngọc và 1 đèn cây đồng giao về 45 Lê Văn Sỹ, Quận 3 nhé.', SHELF)
    expect(inlineVi.lines.map((one) => [one.count, one.good?.name])).toEqual([[2, 'Sofa hai chỗ, xanh ngọc'], [1, 'Đèn cây đồng']])
    expect(inlineVi.place).toBe('45 Lê Văn Sỹ, Quận 3')
  })
  it('reads a long chat over many products in good time', () => { const many = Array.from({ length: 2000 }, (_, n): Good => ({ ...SHELF[n % SHELF.length]!, id: `m${n}`, name: `${NAMES[n % NAMES.length]} no ${n}` })), from = performance.now(); readChat(Array.from({ length: 60 }, () => 'two brass floor lamps').join('\n'), many); expect(performance.now() - from).toBeLessThan(1500) })
})
