// @vitest-environment node
// One person's menu, over the one the business sorts: hiding tidies and shuts nothing, home and what waits are never lost, the person's
// order goes over what their job puts first, and a page that comes later stands in its usual place.
import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { NotchPlace } from '@siso-blocks/bos'
import { choiceOf, linesOf, moveLine, settled, stepLine, stops, switchLine, unitOf, type Line, type MenuLook } from '../workspace/src/dress/menu-lines.ts'
import { sideGroups, sideOrder, topRows } from '../workspace/src/shell/rows.ts'
import { inYourOrder, keepOrder, yourMenu, type MenuGiven } from '../workspace/src/shell/your-menu.ts'
import { resolve, validChoices, type Choices, type MenuChoice } from '../workspace/src/yours/choices.ts'
import { fitPlaces } from '../src/loved/use-room.ts'

setLocale('en')
afterEach(() => setLocale('en'))
const place = (id: string, more: Partial<NotchPlace> = {}): NotchPlace => ({ id, label: id, icon: null, href: `#/${id}`, ...more })
const ALL = ['home', 'yes', 'day', 'inbox', 'talk', 'orders', 'customers', 'reach', 'goods', 'stock', 'money', 'cash', 'marketing', 'people', 'time', 'docs', 'agents'].map((id) => place(id))
const says = { front: 'In the bar', more: 'More' }, ids = (some: readonly { id: string }[]) => some.map((one) => one.id)
const top = (more: Partial<MenuGiven> = {}, places = ALL) => yourMenu({ places: topRows(places, true), thumb: ['home', 'orders', 'inbox', 'goods'], phone: false, side: false, ...more })
const side = (more: Partial<MenuGiven> = {}, places = ALL) => yourMenu({ places: sideOrder(places, new Set()), thumb: [], phone: false, side: true, ...more })
const without = (choice: MenuChoice, ...off: string[]): MenuChoice => choice.map((one) => (off.includes(one.id) ? { ...one, off: true } : one))
const as = (some: string[]): MenuChoice => some.map((id) => ({ id }))

describe('rule 1: hiding tidies and shuts nothing', () => {
  const off = without(as(ids(top().usual)), 'customers', 'cash')
  it('keeps every page, and the hidden ones stand last under their own name', () => {
    const { places } = top({ choice: off })
    expect(new Set(ids(places))).toEqual(new Set(ids(ALL)))
    expect(places.slice(-2).map((one) => [one.id, one.hidden, one.part])).toEqual([['customers', true, 'Hidden'], ['cash', true, 'Hidden']])
    expect(places.every((one) => one.href)).toBe(true)
    setLocale('vi'); expect(top({ choice: off }).places.at(-1)!.part).toBe('Đã ẩn')
  })
  it('never opens a page a role shuts, whatever was kept', () => {
    const mine = ALL.filter((one) => one.id !== 'money' && one.id !== 'cash')
    expect(ids(top({ choice: [{ id: 'money' }, ...off] }, mine).places)).not.toContain('money')
    expect(ids(linesOf({ usual: top({}, mine).usual, front: 3, under: false }, [{ id: 'money' }, { id: 'home' }], says))).not.toContain('money')
  })
  it('takes a hidden page out of all four at once', () => {
    const choice = without(as(ids(ALL)), 'orders')
    const bar = top({ choice, phone: true }), row = top({ choice }), nav = side({ choice })
    expect(bar.first).not.toContain('orders'); expect(ids(row.places.filter((one) => !one.hidden))).not.toContain('orders')
    expect(sideGroups(nav.places).flatMap(({ one, under }) => [one.id, ...ids(under)])).not.toContain('orders')
    for (const one of [bar, row, nav]) expect(one.places.at(-1)).toMatchObject({ id: 'orders', hidden: true })
  })
  it('leaves room for More when all that is shown would fit', () => {
    expect(fitPlaces([80, 80, 80], [], 260)).toBe(Number.POSITIVE_INFINITY)
    expect(fitPlaces([80, 80, 80], [], 260, true)).toBe(1)
    expect(fitPlaces([80, 80, 80], [], 600, true)).toBe(Number.POSITIVE_INFINITY)
  })
})

describe('rule 2: home and what waits are never lost', () => {
  it('does not put Home away, and no list offers it', () => {
    expect(top({ choice: [{ id: 'orders' }, { id: 'home', off: true }] }).places.find((one) => one.id === 'home')!.hidden).toBeUndefined()
    const lines = linesOf({ usual: top().usual, front: 3, under: false }, undefined, says)
    expect(switchLine(lines, 'home', false).find((one) => one.id === 'home')!.off).toBeUndefined()
  })
  it('carries what waits in a hidden page along, for the dot on More', () => {
    const waits = ALL.map((one) => (one.id === 'yes' ? place('yes', { badge: 3 }) : one)), { places, first } = top({ choice: without(as(ids(ALL)), 'yes'), phone: true }, waits)
    expect(places.find((one) => one.id === 'yes')).toMatchObject({ hidden: true, badge: 3 }); expect(first).not.toContain('yes')
  })
})

describe('rule 3: the person’s order goes over what their job puts first', () => {
  const daily = ['home', 'stock', 'goods', 'orders', 'time']
  it('starts from the job, and lays their own over it', () => {
    const job = side({ daily }); expect(ids(job.places.slice(0, job.daily))).toEqual(daily)
    const mine = side({ daily, choice: as(['time', 'home', 'stock', 'goods', 'orders']) }); expect(ids(mine.places.slice(0, mine.daily))).toEqual(['time', 'home', 'stock', 'goods', 'orders'])
  })
  it('changes nothing for whoever chose nothing', () => {
    expect(ids(top().places)).toEqual(ids(topRows(ALL, true))); expect(top({ phone: true }).first).toEqual(['home', 'orders', 'inbox', 'goods'])
  })
  it('is kept with the person, for a phone and a desk apart, and only what is well formed', () => {
    const good: Choices = { 'menu.phone': { v: 1, value: [{ id: 'orders' }, { id: 'screens/a-1', off: true }, { id: 'cash', in: 'sell' }] } }
    expect(validChoices(good, undefined, false)).toBe(true)
    const { active } = resolve({ mode: 'light' } as never, { personal: good } as never, []); expect(active['menu.phone']!.value).toHaveLength(3); expect(active['menu.desk']).toBeUndefined()
    for (const bad of [[{ id: 'a' }, { id: 'a' }], [{ id: '<b>' }], [{ id: 'a', off: false }], [{ id: 'a', in: 1 }], [{ id: 'a', href: 'x' }], {}, Array.from({ length: 300 }, (_, n) => ({ id: `p${n}` }))]) expect(validChoices({ 'menu.desk': { v: 1, value: bad } }, undefined, false)).toBe(false)
    expect(validChoices({ 'menu.watch': { v: 1, value: [] } }, undefined, false)).toBe(false)
  })
})

describe('rule 4: a page that comes with a later update', () => {
  it('stands in its usual place', () => {
    expect(ids(inYourOrder(['home', 'orders', 'NEW', 'goods'], as(['goods', 'home', 'orders'])))).toEqual(['goods', 'home', 'orders', 'NEW'])
    expect(ids(inYourOrder(['home', 'orders', 'NEW', 'goods', 'cash'], as(['home', 'orders', 'cash', 'goods'])))).toEqual(['home', 'orders', 'cash', 'NEW', 'goods'])
  })
  it('does not push itself to the front beside one that was moved there', () => {
    expect(ids(inYourOrder(['home', 'orders', 'NEW', 'customers', 'goods'], as(['orders', 'home', 'customers', 'goods'])))).toEqual(['orders', 'home', 'NEW', 'customers', 'goods'])
  })
  it('is in every menu, and nowhere hidden', () => {
    const old = as(ids(ALL).filter((id) => id !== 'reach')).reverse()
    for (const one of [top({ choice: old }), top({ choice: old, phone: true }), side({ choice: old })]) { const found = one.places.find((each) => each.id === 'reach')!; expect(found.hidden).toBeUndefined(); expect(found.part).toBe('Selling') }
  })
  it('one that is out for a while keeps its place and stays hidden', () => {
    const before: MenuChoice = [{ id: 'home' }, { id: 'cash', off: true }, { id: 'orders' }]
    expect(keepOrder([{ id: 'orders' }, { id: 'home' }], before)).toEqual([{ id: 'orders' }, { id: 'home' }, { id: 'cash', off: true }])
  })
})

describe('the list in Customize', () => {
  const look: MenuLook = { usual: top().usual, front: 4, under: false }, nav: MenuLook = { usual: side().usual, front: 0, under: true }
  const drawn = (lines: Line[], choice?: MenuChoice) => ids(linesOf(look, choiceOf(lines, choice), says)), shown = (choice?: MenuChoice) => sideGroups(side({ choice }).places).map(({ one, under }) => [one.id, ...ids(under)])
  it('shows the rows in front, and the others under the names they have behind More', () => {
    const lines = linesOf(look, undefined, says)
    expect(lines.slice(0, 6).map((one) => one.name)).toEqual(['In the bar', 'home', 'inbox', 'orders', 'goods', lines[5]!.name]); expect(lines[5]!.head).toBe(true)
    expect(lines.filter((one) => !one.head)).toHaveLength(ALL.length)
  })
  it('a row dropped in the bar is in the bar, and the last one there makes room', () => {
    const lines = linesOf(look, undefined, says), next = choiceOf(settled(lines, moveLine(lines, 'time', 2), 'time'), undefined), menu = top({ choice: next })
    expect(ids(menu.places).slice(0, 4)).toEqual(['home', 'time', 'inbox', 'orders'])
    expect(top({ choice: next, phone: true }).first.slice(0, 2)).toEqual(['home', 'time'])
    const drop = (id: string, to: number) => linesOf(look, choiceOf(settled(lines, moveLine(lines, id, to), id), undefined), says), front = (some: Line[]) => ids(some.slice(1, 5))
    expect(front(drop('time', 5))).toEqual(['home', 'inbox', 'orders', 'time']); expect(front(drop('home', 5))).toEqual(['inbox', 'orders', 'goods', 'customers'])
    // The one that made room stands first in its own part, and the parts stay in their order.
    const names = (some: Line[]) => some.filter((one) => one.head).map((one) => one.name), after = drop('time', 5)
    expect(names(after)).toEqual(names(lines)); expect(after[after.findIndex((one) => one.name === 'Goods') + 1]!.id).toBe('goods')
  })
  it('a row dropped among others belongs to them, and lies where it was dropped', () => {
    const lines = linesOf(look, undefined, says), others = lines.filter((one) => one.id !== 'time'), to = others.findIndex((one) => one.id === 'cash') + 1, moved = moveLine(lines, 'time', to)
    expect(choiceOf(moved, undefined).find((one) => one.id === 'time')).toEqual({ id: 'time', in: 'purse' })
    expect(drawn(moved)).toEqual(ids(moved)); expect(top({ choice: choiceOf(moved, undefined) }).places.find((one) => one.id === 'time')!.part).toBe('Money')
    const back = linesOf(look, choiceOf(moved, undefined), says), at = back.filter((one) => one.id !== 'time').findIndex((one) => one.id === 'people') + 1
    expect(choiceOf(moveLine(back, 'time', at), undefined).find((one) => one.id === 'time')).toEqual({ id: 'time' })
  })
  it('in a side bar a place goes with all it holds, and never inside another', () => {
    const lines = linesOf(nav, undefined, says); expect(ids(unitOf(lines, 'orders'))).toEqual(['orders', 'customers', 'reach'])
    const may = stops(lines, 'orders'), others = lines.filter((one) => !unitOf(lines, 'orders').includes(one)); expect(may.every((n) => !others[n]?.under)).toBe(true)
    const last = choiceOf(moveLine(lines, 'orders', others.length), undefined); expect(shown(last).at(-1)).toEqual(['orders', 'customers', 'reach'])
  })
  it('in a side bar one under another comes out on top among those that stand alone', () => {
    const lines = linesOf(nav, undefined, says), next = choiceOf(moveLine(lines, 'reach', 1), undefined)
    expect(shown(next).slice(0, 2)).toEqual([['home'], ['reach']]); expect(shown(next)).toContainEqual(['orders', 'customers'])
  })
  it('goes step by step with the keys, down through all of it and up again', () => {
    for (const from of [look, nav]) {
      let choice = choiceOf(linesOf(from, undefined, says), undefined), seen = 0
      const now = () => linesOf(from, choice, says), at = () => now().filter((one) => !one.head).findIndex((one) => one.id === 'yes')
      for (let next = stepLine(now(), 'yes', 1), n = 0, was = ''; n < 60; n++, next = stepLine(now(), 'yes', 1)) { choice = choiceOf(next, choice); const is = JSON.stringify(choice); if (is === was) break; was = is; seen++ }
      expect(at()).toBe(ALL.length - 1); expect(seen).toBeGreaterThan(5)
      for (let n = 0; n < 60; n++) choice = choiceOf(stepLine(now(), 'yes', -1), choice)
      expect(at()).toBe(0)
    }
  })
  it('one switched off stays where it is in the list, so it goes back there', () => {
    const lines = linesOf(look, undefined, says), off = choiceOf(switchLine(lines, 'cash', false), undefined)
    expect(ids(linesOf(look, off, says))).toEqual(ids(lines)); expect(choiceOf(switchLine(linesOf(look, off, says), 'cash', true), off)).toEqual(choiceOf(lines, undefined))
  })
})
