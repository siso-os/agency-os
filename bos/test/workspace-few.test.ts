import { describe, expect, it } from 'vitest'
import { FEW, isOn, named, turned } from '../workspace/src/own/block.ts'
import type { Module } from '../workspace/src/modules.tsx'
import { modulesFor } from '../workspace/src/all.tsx'
import { arrive } from '../workspace/src/roles/came.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { topRows, thumbTop } from '../workspace/src/shell/rows.ts'

const all = ['home', 'goods', 'shows', 'talent'].map((id) => ({ id })) as Module[]
describe('pages only few businesses need', () => {
  it('are all pages there are', () => { const ids = new Set(modulesFor('en').map((one) => one.id)); for (const id of ['bespoke', 'cover', 'talent', 'reach', 'shows', 'partners', 'quests']) { expect(FEW.has(id), id).toBe(true); expect(ids.has(id), id).toBe(true) } })
  it('are off until turned on, while every other is on until turned off', () => {
    const house = { places: [] as string[] }
    expect(['home', 'goods', 'shows'].map((id) => isOn(house, id))).toEqual([true, true, false])
    const more = turned(all, house, 'shows', true); expect(more).toEqual(['+shows']); expect(named({ places: more })).toBe(false)
    expect(['home', 'goods', 'shows', 'talent'].map((id) => isOn({ places: more }, id))).toEqual([true, true, true, false])
    const less = turned(all, { places: more }, 'goods', false); expect(less.toSorted()).toEqual(['+shows', '-goods'])
    expect(turned(all, { places: less }, 'shows', false)).toEqual(['-goods'])
  })
  it('a house that names what is on has just that', () => { const house = { places: ['home', 'talent'] }; expect(['home', 'goods', 'talent', 'shows'].map((id) => isOn(house, id))).toEqual([true, false, true, false]); expect(turned(all, house, 'shows', true)).toEqual(['home', 'shows', 'talent']) })
  it('come with an update as off, and nobody is shown them by surprise', () => {
    const box = new Box(memorySource(), bare({ name: 'Riverside', knows: ['home'] })); arrive(box, ['home', 'shows', 'yes'])
    const house = box.one('house', 'house')!; expect(house.trial).toEqual({ yes: [] }); expect(isOn(house, 'shows')).toBe(false); expect(house.places).toEqual([])
  })
  it('an agency has all of them but the page of a Haravan shop, which it has none of, and what its people open all day first', () => {
    const house = agency().house![0]!; for (const id of FEW) expect(isOn(house, id), id).toBe(id !== 'haravan'); expect(isOn(house, 'home')).toBe(true); expect(isOn(house, 'till')).toBe(false)
    const places = ['money', 'shows', 'home', 'people', 'talent'].map((id) => ({ id, label: id, href: id }) as never)
    expect(topRows(places, true, house.front).slice(0, 4).map((one) => one.id)).toEqual(['home', 'shows', 'talent', 'money']); expect(thumbTop(true, house.front).slice(0, 2)).toEqual(['home', 'shows'])
  })
})
