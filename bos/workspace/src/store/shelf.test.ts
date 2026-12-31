import { expect, test } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import { memorySource } from '../base/browser.ts'
import type { Row, Table } from '../base/model.ts'
import { thingsOf } from '../goods/list.ts'
import { plansOf } from '../stock/plan.ts'
import { lyingIn } from './lying.ts'
import { storesOf, waysOf } from './stores.ts'
import { draftFor, groupsOf, promised, shelfOf, undoDraft } from './shelf.ts'

function shop() {
  const table: Table = {
    id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [],
    sell: { price: 'price' }, stock: { field: 'n', low: 'low', cost: 'cost', from: 'seller', moves: [] },
    fields: [{ id: 'price', name: 'Price', type: 'money' }, { id: 'name', name: 'Name', type: 'text' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'low', name: 'Low', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'seller', name: 'Seller', type: 'text' }],
  }
  const row = (id: string, n: number, seller: string): Row => ({ id, table: 't', order: 1, by: 'me', at: 1, made: 1, values: { name: id, price: 25, n: { n, on: '2026-01-01', at: 1, by: 'me' }, low: 3, cost: 10, seller } })
  const box = new Box(memorySource(), { ...bare(), table: [table], row: [row('A', 0, 'East'), row('B', 1, 'East'), row('C', 2, 'West'), row('D', 8, 'East')] })
  const all = lyingIn(box, thingsOf(box), storesOf(box), waysOf(box))
  const groups = groupsOf(box, all, plansOf(box), true, true)
  return { box, all, groups }
}
const labels = { moving: 'Moving', slow: 'Slow', standing: 'Standing' }

test('one product can contribute separate lots to several ages, and a missing cost changes the entire split to pieces', () => {
  const { all } = shop()
  const mixed = { ...all[0]!, level: 6, value: 800, ages: [1, 2, 0, 3] as const, money: [100, 200, 0, 500] as const }
  const known = shelfOf([{ ...mixed, ages: [...mixed.ages], money: [...mixed.money] }], true, labels)
  expect(known.parts.map(p => p.value)).toEqual([300, 0, 500])
  expect(known.total.things).toBe(1)
  expect(known.series.all.value).toBe(800)
  const partial = shelfOf([{ ...known.here[0]!, unpriced: true }], true, labels)
  expect(partial.money).toBe(false)
  expect(partial.parts.map(p => p.value)).toEqual([3, 0, 3])
  expect(shelfOf(known.here, false, labels).series.all.value).toBe(6)
})

test('one supplier gets one reversible draft, with no duplicate or unrelated undo', () => {
  const { box, groups } = shop()
  expect(groups.need).toBe(3)
  const group = groups.list.find(one => one.name === 'East')!
  expect(group.cost).toBe(11000)
  const made = draftFor(box, group)!
  expect(made.lines.map(line => line.stock)).toEqual(['A', 'B'])
  expect(box.all('buy')).toHaveLength(1)
  expect(promised([made]).size).toBe(0)
  expect(draftFor(box, group)).toBeUndefined()
  box.patch('row', 'D', { order: 3 })
  expect(undoDraft(box, made)).toBe(true)
  expect(box.one('row', 'D')?.order).toBe(3)
  expect(box.one('buy', made.id)?.state).toBe('off')
})

test('an edited draft is protected and suppliers cannot be combined', () => {
  const { box, groups } = shop()
  const group = groups.list[0]!
  expect(draftFor(box, { ...group, wants: groups.list.flatMap(one => one.wants) })).toBeUndefined()
  const made = draftFor(box, group)!
  box.patch('buy', made.id, { note: 'Changed' })
  expect(undoDraft(box, made)).toBe(false)
  expect(box.one('buy', made.id)?.note).toBe('Changed')
})

test('a hidden or missing unit cost removes the combined price, and a stale quantity writes nothing', () => {
  const { box, all, groups } = shop()
  expect(groupsOf(box, all, plansOf(box), true, false).list.every(group => group.cost === undefined)).toBe(true)
  const group = groups.list.find(one => one.name === 'East')!
  const row = box.one('row', 'B')!
  box.patch('row', 'B', { values: { ...row.values, cost: null } })
  expect(groupsOf(box, all, plansOf(box), true, true).list.find(one => one.name === 'East')?.cost).toBeUndefined()
  expect(draftFor(box, group)).toBeUndefined()
  box.patch('row', 'B', { values: { ...row.values, low: 5 } })
  expect(draftFor(box, group)).toBeUndefined()
  expect(box.all('buy')).toHaveLength(0)
})

test('a single line uses the planned quantity and cannot cancel a placed purchase', () => {
  const { box, groups } = shop()
  const group = groups.list.find(one => one.name === 'East')!
  const plan = group.wants[1]!
  const made = draftFor(box, { ...group, wants: [plan], cost: undefined })!
  expect(made.lines.map(line => [line.stock, line.count])).toEqual([[plan.row.id, plan.n]])
  box.patch('buy', made.id, { placed: { at: Date.now(), by: 'me', for: '2026-12-10' } })
  expect(promised(box.all('buy')).get(plan.row.id)?.[0]?.placed?.for).toBe('2026-12-10')
  expect(undoDraft(box, made)).toBe(false)
})
