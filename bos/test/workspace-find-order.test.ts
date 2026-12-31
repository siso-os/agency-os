// The order of what a search finds (bos/workspace/src/find-order.ts), and where somebody was last (find-been.ts).
// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { inOrder, isQuestion, meant, nearness, type Hit } from '../workspace/src/find-order.ts'
import { beenBy, noteBeen } from '../workspace/src/find-been.ts'

const hit = (kind: Hit['kind'], title: string, group: string, worth = 1): Hit => ({ id: `${kind} ${title}`, kind, title, group, worth })
const ALL: Hit[] = [
  ...['Write down an order', 'Order more from a supplier', 'Something comes back', 'When a customer is unhappy', 'Packing a parcel', 'Closing up', 'Take goods back'].map((title) => hit('help', title, 'Docs', 9)),
  hit('tool', 'Sales bills & unpaid orders', 'Tools', 20), hit('place', 'Orders', 'Open or start'), hit('start', 'New order', 'Open or start'), hit('place', 'Time off', 'Open or start'),
  hit('record', 'Lena Hoff · 1033', 'Orders', 5), hit('record', 'Nguyễn Thị Lan', 'People', 6), hit('record', 'Nguyên liệu', 'Products', 7), hit('record', 'Order for the fair', 'Tasks', 4),
]
const found = (asked: string, titles: string[]) => inOrder(asked, ALL.filter((one) => titles.includes(one.title)))
const names = (asked: string, titles = ALL.map((one) => one.title)) => found(asked, titles).flatMap((one) => one.hits.map((each) => each.title))

describe('what stands first', () => {
  it('"order": the place, then what starts one, then records, then tools, then help', () => {
    expect(names('order', ['Orders', 'New order', 'Order for the fair', 'Sales bills & unpaid orders', 'Write down an order'])).toEqual(['Orders', 'New order', 'Order for the fair', 'Sales bills & unpaid orders', 'Write down an order'])
  })
  it('"orders": the place called exactly that', () => { expect(names('orders')[0]).toBe('Orders') })
  it('"1033", with a # or without: the order of that number before everything', () => {
    for (const asked of ['1033', '#1033', ' 1033 ']) expect(names(asked)[0]).toBe('Lena Hoff · 1033')
  })
  it('"ngu": what the modules value more first, accents or not', () => { expect(names('ngu', ['Nguyễn Thị Lan', 'Nguyên liệu'])).toEqual(['Nguyên liệu', 'Nguyễn Thị Lan']); expect(names('nguyen thi lan')[0]).toBe('Nguyễn Thị Lan') })
  it('a question: the page that answers it, before the place', () => {
    const answer = hit('answer', 'Asking for days off', 'How it is done'), asked = 'how do we take time off'
    expect(inOrder(asked, [...ALL.filter((one) => one.title === 'Time off' || one.kind === 'help'), answer])[0]!.hits[0]).toBe(answer)
    // One word is no question, so the same page stands back.
    expect(inOrder('time', [answer, ALL.find((one) => one.title === 'Time off')!])[0]!.hits[0]!.title).toBe('Time off')
  })
  it('no group fills the list, and the help is cut like any other', () => {
    const groups = found('order', ALL.map((one) => one.title))
    for (const one of groups) expect(one.hits.length).toBeLessThanOrEqual(5)
    expect(groups.find((one) => one.name === 'Docs')!.hits).toHaveLength(5)
    expect(inOrder('a', Array.from({ length: 90 }, (_, n) => hit('record', `a${n}`, `g${n % 30}`))).flatMap((one) => one.hits)).toHaveLength(24)
  })
  it('of two names that hold the word, the one it says more of', () => { expect(names('order', ['New order'])).toEqual(['New order']); expect(inOrder('order', [hit('place', 'Made to order', 'x'), hit('start', 'New order', 'x'), hit('place', 'Orders', 'x')])[0]!.hits.map((one) => one.title)).toEqual(['Orders', 'New order', 'Made to order']) })
  it('what only speaks of it stands after what is called it and after the tools', () => {
    const speaks = { ...hit('record', 'Weekly safety walk', 'Checklists', 99), inText: true }
    expect(inOrder('order', [speaks, hit('help', 'Write down an order', 'Docs'), hit('tool', 'Unpaid orders', 'Tools'), hit('record', 'Lanyards (order 1032)', 'After')]).map((one) => one.name)).toEqual(['After', 'Tools', 'Checklists', 'Docs'])
  })
  it('a place that only holds the letters here and there stays away where another is called just that', () => {
    const vi = [hit('start', 'Hoá đơn mới', 'x'), hit('place', 'Tự động hoá', 'x'), hit('start', 'Bật hoặc dừng đồng hồ', 'x'), hit('record', 'Northline · INV-0054', 'Tiền')]
    expect(inOrder('hoa don', vi).flatMap((one) => one.hits.map((each) => each.title))).toEqual(['Hoá đơn mới', 'Northline · INV-0054'])
    // One word a letter out, or two in another order, still finds what is meant.
    expect(inOrder('orders', [hit('place', 'Orders', 'x'), hit('start', 'New order', 'x')])[0]!.hits).toHaveLength(2); expect(inOrder('order new', [hit('start', 'New order', 'x')])).toHaveLength(1)
  })
  it('the same thing found twice is shown once', () => { expect(inOrder('orders', [hit('place', 'Orders', 'x'), hit('place', 'Orders', 'x')])[0]!.hits).toHaveLength(1) })
})
describe('nearness and questions', () => {
  it.each([['Orders', 'order', 'begins'], ['New order', 'order', 'word'], ['Preorders', 'order', null], ['New order', 'new or', 'begins'], ['Đơn hàng mới', 'hang moi', 'word'], ['Lena Hoff · 1033', 'lena hoff', 'exact'], ['Orders', '', null]] as const)('%s, asked %s: %s', (title, asked, want) => { expect(nearness(title, asked)).toBe(want) })
  it.each([['how do we take time off', true], ['what is late?', true], ['late?', true], ['order', false], ['new order for lena', false], ['xin nghỉ phép thế nào', true], ['làm sao để đổi hàng', true], ['how to', false]] as const)('%s: %s', (asked, want) => { expect(isQuestion(asked)).toBe(want) })
})
describe('what a question is about', () => {
  it.each([['how do we take time off', 'time off'], ['what is late?', 'late'], ['làm sao để đổi hàng', 'doi hang'], ['new order', 'new order'], ['how do we do it?', 'it'], ['how do we do?', 'how do we do?']] as const)('%s: %s', (asked, want) => { expect(meant(asked)).toBe(want) })
  it('the place it is about is found by its name', () => { expect(names('how do we take time off')[0]).toBe('Time off') })
})
describe('where somebody was last', () => {
  const box = (me: string) => ({ me, one: () => ({ name: 'Common' }) }) as unknown as Parameters<typeof beenBy>[0]
  beforeEach(() => { localStorage.clear() })
  it('newest first, each place once, and not what everybody passes', () => {
    noteBeen(box('ines'), ['orders', 'o1'], 1); noteBeen(box('ines'), ['money'], 2); noteBeen(box('ines'), ['home'], 3); noteBeen(box('ines'), ['settings', 'look'], 4); noteBeen(box('ines'), ['orders', 'o1'], 5)
    expect(beenBy(box('ines'))).toEqual([{ href: '#/orders/o1', at: 5 }, { href: '#/money', at: 2 }])
  })
  it('on a shared till nobody sees where somebody else was', () => { noteBeen(box('ines'), ['money']); expect(beenBy(box('marcus'))).toEqual([]) })
  it('stays small, and what is broken is nothing', () => {
    for (let n = 0; n < 60; n++) noteBeen(box('ines'), ['docs', `d${n}`], n)
    expect(beenBy(box('ines'))).toHaveLength(24)
    for (const bad of ['{', '{}', '[1,{"href":"javascript:x","at":1}]']) { localStorage.setItem('ws-been Common ines', bad); expect(beenBy(box('ines'))).toEqual([]) }
  })
})
