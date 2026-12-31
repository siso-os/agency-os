// @vitest-environment jsdom
// Making UI pages: Making page, OnThing product recipe section, FamilyPage bulk editor, EN & VI, and role cost hiding.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { HOUSE, bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Held, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { thingOf } from '../workspace/src/goods/list.ts'
import FamilyPage from '../workspace/src/making/family.tsx'
import { MatrixSheet } from '../workspace/src/making/matrix.tsx'
import MakingPage from '../workspace/src/making/making.tsx'
import { OnThing } from '../workspace/src/making/on-thing.tsx'
import { setMake } from '../workspace/src/making/recipe.ts'
import { writeMake } from '../workspace/src/making/runs.ts'

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setLocale('en')
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) { this.open = false }
})

const GOODS_TABLE: Table = {
  id: 'goods',
  name: 'Goods',
  one: 'Product',
  icon: 'Package:action',
  order: 1,
  by: 'ann',
  at: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'price', name: 'Price', type: 'money', currency: 'GBP' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'GBP' },
    { id: 'here', name: 'In stock', type: 'number' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'family', name: 'Family', type: 'text' },
    { id: 'colour', name: 'Colour', type: 'text' },
    { id: 'size', name: 'Size', type: 'text' },
    { id: 'online', name: 'Online', type: 'check' },
  ],
  views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }],
  sell: { price: 'price', code: 'code', family: 'family', options: ['colour', 'size'], online: 'online' },
  stock: { field: 'here', cost: 'cost', moves: [] },
}

const mkRow = (id: string, name: string, values: Record<string, unknown>): Row => ({
  id, table: 'goods', order: 1, by: 'ann', at: 1, made: 1, values: { name, online: true, ...values },
})

const snapOf = (b: Box): Held => Object.fromEntries(KINDS.map((k) => [k, [...b.all(k)]])) as Held

function draw(box: Box, el: ReturnType<typeof createElement>): string {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => {
    root.render(createElement(ToastProvider, null, createElement(BoxContext.Provider, { value: box }, el)))
  })
  const html = host.innerHTML
  act(() => { root.unmount() })
  host.remove()
  return html
}

describe('Making UI pages (EN, VI, and role cost hiding)', () => {
  it('renders Making, OnThing, and FamilyPage in EN & VI, hiding costs from cost-restricted roles', () => {
    const sam: Person = { id: 'sam', name: 'Sam', role: '', team: '', email: 'sam@example.com', access: 'member', roles: ['floor'] }
    const staffRole: Role = {
      id: 'floor',
      name: 'Floor',
      icon: 'hammer',
      order: 1,
      opens: ['making', 'goods'],
      parts: { orders: { sees: 'none', add: false, change: false, drop: false }, bills: { sees: 'none', add: false, change: false, drop: false }, customers: { sees: 'none', add: false, change: false, drop: false }, docs: { sees: 'none', add: false, change: false, drop: false }, hours: { sees: 'own', add: false, change: false, drop: false }, wages: { sees: 'none', add: false, change: false, drop: false }, numbers: { sees: 'none', add: false, change: false, drop: false }, checks: { sees: 'none', add: false, change: false, drop: false }, jobs: { sees: 'none', add: false, change: false, drop: false } },
      tables: { goods: { sees: 'all', add: true, change: true, drop: false, columns: { cost: 'hidden' } } },
      by: 'ann',
      at: 1,
    }
    const base = bare({ name: 'Shop', currency: 'GBP', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
    const held: Held = {
      ...base,
      house: [{ ...HOUSE, me: 'ann', currency: 'GBP', lang: 'en', making: { wage: 2400 } }],
      person: [...base.person!, sam],
      role: [staffRole],
      table: [...(base.table ?? []), GOODS_TABLE],
      row: [
        mkRow('shade', 'Paper shade', { price: 20, cost: 8, here: { n: 10, on: '2026-01-01', at: 1, by: 'ann' } }),
        mkRow('lamp', 'Oak lamp', { price: 50, here: { n: 2, on: '2026-01-01', at: 1, by: 'ann' }, family: 'oak-lamp', colour: 'Oak', size: 'M' }),
        mkRow('plain', 'Plain mug', { price: 12, here: { n: 5, on: '2026-01-01', at: 1, by: 'ann' } }),
      ],
    }
    const box = new Box(memorySource(), held)
    box.me = 'ann'
    setMake(box, 'lamp', { as: 'made', parts: [{ row: 'shade', n: 2 }], minutes: 20 })
    expect(writeMake(box, { row: 'lamp', n: 3 }).ok).toBe(true)

    const house = box.one('house', 'house')!
    const lampThing = thingOf(box, house, GOODS_TABLE, box.one('row', 'lamp')!)!
    const plainThing = thingOf(box, house, GOODS_TABLE, box.one('row', 'plain')!)!

    // The owner sees the runs, what each product costs and leaves, and the same on the product's own page
    const ownerMaking = draw(box, createElement(MakingPage, { path: [] }))
    expect(ownerMaking).toContain('M000001')
    const ownerProducts = draw(box, createElement(MakingPage, { path: ['products'] }))
    expect(ownerProducts).toContain('An hour of work costs')
    expect(ownerProducts).toContain('£24.00')
    expect(ownerProducts).toContain('Leaves')
    expect(draw(box, createElement(MakingPage, { path: ['earns'] }))).toContain('Leaves')

    const ownerOnLamp = draw(box, createElement(OnThing, { one: lampThing, may: true }))
    expect(ownerOnLamp).toContain('What goes into it')
    expect(ownerOnLamp).toContain('Paper shade')
    expect(ownerOnLamp).toContain('It costs £24.00, £8.00 of it work. Sold for £50.00, it leaves £26.00.')

    // Product with no recipe shows one quiet line
    const onPlain = draw(box, createElement(OnThing, { one: plainThing, may: true }))
    expect(onPlain).toContain('Nothing says what it is made of.')

    // Somebody who may not see costs reads neither them nor the wage
    const staffBox = new Box(memorySource(), snapOf(box))
    staffBox.me = 'sam'
    const staffMaking = draw(staffBox, createElement(MakingPage, { path: ['products'] }))
    expect(staffMaking).toContain('£50.00')
    for (const hidden of ['Leaves', 'An hour of work', '£24.00', '£26.00']) expect(staffMaking).not.toContain(hidden)
    const staffOnLamp = draw(staffBox, createElement(OnThing, { one: lampThing, may: false }))
    expect(staffOnLamp).toContain('Paper shade')
    expect(staffOnLamp).not.toContain('It costs')

    // Vietnamese rendering
    setLocale('vi')
    box.patch('house', 'house', { lang: 'vi' })
    const viMaking = draw(box, createElement(MakingPage, { path: ['products'] }))
    expect(viMaking).toContain('Sản xuất')
    expect(viMaking).toContain('Một giờ công tốn')

    // FamilyPage renders editable table
    setLocale('en')
    box.patch('house', 'house', { lang: 'en' })
    const familyHtml = draw(box, createElement(FamilyPage, { id: 'lamp' }))
    expect(familyHtml).toContain('Oak lamp')
    expect(familyHtml).toContain('1 kind')
  })
})

/** Draws it and leaves it standing. `type` goes to a box, writes in it and leaves by the key that is given. */
function stand(box: Box, el: ReturnType<typeof createElement>) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => { root.render(createElement(ToastProvider, null, createElement(BoxContext.Provider, { value: box }, el))) })
  const at = (label: string) => [...document.querySelectorAll<HTMLInputElement>('input')].find((one) => one.getAttribute('aria-label') === label)!
  return {
    at,
    type(label: string, words: string, key = 'Enter') {
      const input = at(label)
      act(() => { input.focus() })
      act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, words); input.dispatchEvent(new Event('input', { bubbles: true })) })
      act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })
    },
    press(words: string) { act(() => { [...document.querySelectorAll('button')].find((one) => one.textContent === words)!.click() }) },
    over() { act(() => { root.unmount() }); host.remove() },
  }
}
const workshop = () => {
  const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'GBP', zone: 'UTC' }, { id: 'ann', name: 'Ann' }), house: [{ ...HOUSE, me: 'ann', currency: 'GBP', lang: 'en' }], table: [GOODS_TABLE], row: [
    mkRow('cable', 'Cable', { price: 4, cost: 2 }),
    mkRow('lamp-s', 'Oak lamp, small', { price: 1250.5, code: 'L-S', family: 'oak-lamp', colour: 'Oak', size: 'S' }),
    mkRow('lamp-m', 'Oak lamp, medium', { price: 60, code: 'L-M', family: 'oak-lamp', colour: 'Oak', size: 'M' }),
  ] })
  box.me = 'ann'
  setMake(box, 'lamp-s', { as: 'made', parts: [{ row: 'cable', n: 2 }] })
  return box
}

describe('typed over where it stands', () => {
  it('an emptied price stays, "0" is free, Escape puts back, words are no price, and the box shows what all prices became', () => {
    const box = workshop(), page = stand(box, createElement(FamilyPage, { id: 'lamp-s' })), price = (id: string) => box.one('row', id)!.values.price, label = 'Price: S'
    expect(page.at(label).value).toBe('£1,250.50')
    page.type(label, ''); expect(price('lamp-s')).toBe(1250.5)
    page.type(label, 'ask me'); expect(price('lamp-s')).toBe(1250.5)
    page.type(label, '-5'); expect(price('lamp-s')).toBe(1250.5)
    page.type(label, '99', 'Escape'); expect(price('lamp-s')).toBe(1250.5); expect(page.at(label).value).toBe('£1,250.50')
    page.type(label, '1,400.25'); expect(price('lamp-s')).toBe(1400.25); expect(page.at(label).value).toBe('£1,400.25')
    page.type('By how much', '10'); page.press('Do it')
    expect([price('lamp-s'), price('lamp-m')]).toEqual([1540.28, 66]); expect(page.at(label).value).toBe('£1,540.28')
    page.type(label, '0'); expect(price('lamp-s')).toBe(0)
    page.type('Name: M', ' '); expect(box.one('row', 'lamp-m')!.values.name).toBe('Oak lamp, medium')
    page.type('Code: M', ''); expect(box.one('row', 'lamp-m')!.values.code).toBe('')
    page.over()
  })
  it('half a metre of cable is half a metre', () => {
    const box = workshop(), page = stand(box, createElement(OnThing, { one: thingOf(box, box.one('house', 'house')!, GOODS_TABLE, box.one('row', 'lamp-s')!)!, may: true })), n = () => box.one('row', 'lamp-s')!.make!.parts[0]
    page.type('How much Cable', '0.5'); expect(n()).toEqual({ row: 'cable', n: 0.5 })
    page.type('How much Cable', '0'); expect(n()!.n).toBe(0.5)
    page.type('How much Cable goes to waste, in percent', '10'); expect(n()).toEqual({ row: 'cable', n: 0.5, loss: 10 })
    page.type('How much Cable goes to waste, in percent', '0'); expect(n()).toEqual({ row: 'cable', n: 0.5 })
    page.over()
  })
  it('a new kind takes the price, the code and the number typed for it', () => {
    const box = workshop(), page = stand(box, createElement(MatrixSheet, { one: thingOf(box, box.one('house', 'house')!, GOODS_TABLE, box.one('row', 'lamp-s')!)!, open: true, onClose: () => {} }))
    page.type('Size: Add', 'L')
    page.type('Price: Oak · L', '75.5'); page.type('Code: Oak · L', 'L-L'); page.type('On the shelf: Oak · L', '3')
    page.press('Add 1 kind')
    expect(box.all('row').find((one) => one.values.size === 'L')!.values).toMatchObject({ colour: 'Oak', size: 'L', price: 75.5, code: 'L-L', here: expect.objectContaining({ n: 3 }), family: 'oak-lamp' })
    page.over()
  })
})
