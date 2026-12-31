import { expect, it } from 'vitest'
import { first } from '../workspace/src/first.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { standing, turned } from '../workspace/src/own/block.ts'
import { sideRows, topRows } from '../workspace/src/shell/rows.ts'

const house = first().house![0]!
const all = modulesFor('en')
const expected = ['home', 'yes', 'day', 'customers', 'tables', 'money', 'inbox', 'people', 'docs', 'agents']
const assertCore = (ids: string[]) => expect(ids.toSorted()).toEqual(expected.toSorted())
it('starts with ten registered pages in both menus', () => {
  const menu = standing(all, house)
  expect(menu.every(one => !!one.page)).toBe(true)
  const places = menu.map(({ id }) => ({ id, label: id, href: '#/' + id, icon: null }))
  assertCore(sideRows(places, new Set()).map(row => row.one.id))
  expect(topRows(places, false, house.front).map(one => one.id)).toEqual(expected)
})
it('turns on an extra area and restores the original menu', () => {
  const more = { places: turned(all, house, 'talk', true) }
  expect(standing(all, more).map(one => one.id).toSorted()).toEqual([...expected, 'talk'].sort())
  assertCore(standing(all, { places: turned(all, more, 'talk', false) }).map(one => one.id))
})
it('rejects a planted unpruned 47-item menu', () => {
  const unpruned = all.filter(one => !one.aside).slice(0, 47).map(one => one.id)
  expect(unpruned).toHaveLength(47)
  expect(() => assertCore(unpruned)).toThrow()
})
