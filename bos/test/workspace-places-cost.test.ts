import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { cellAt, placesOf, stand } from '../workspace/src/goods-stalls/places.ts'

it('asks before listing below cost at the channel price and reports missing cost without blocking', () => {
  const box = new Box(memorySource(), bare({}))
  const table = box.put('table', { id: 't', name: 'Items', one: 'Item', icon: 'Box', order: 1, by: box.me, at: 1, views: [],
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'other', name: 'Other', type: 'money' }, { id: 'on', name: 'On', type: 'check' }, { id: 'photo', name: 'Photo', type: 'picture' }, { id: 'n', name: 'Count', type: 'number' }],
    sell: { price: 'price', picture: 'photo', channels: [{ id: 'other', field: 'other', name: 'Channel', on: 'on' }] }, stock: { field: 'n', cost: 'cost', moves: [] } })
  for (const [i, cost] of [9, 8, undefined].entries()) box.put('row', { id: String(i), table: 't', by: box.me, order: i, at: 1, made: 1, values: { name: 'Item', price: 12, other: 8, cost, photo: 'a.png' } })
  const place = placesOf(table, 'Shop')[0]!, all = thingsOf(box)
  expect(all.map(one => cellAt(one, place))).toMatchObject([{ can: true, cost: 'under' }, { can: true, cost: 'ok' }, { can: true, cost: 'unknown' }])
  const asked: string[] = []
  expect(stand(box, all, place, true, undefined, one => { asked.push(one.id); return false })).toBe(2)
  expect(asked).toEqual(['0'])
  expect(stand(box, all, place, true, undefined, () => true)).toBe(1)
})
