// origin: siso build
import { expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import type { Person, Spot } from '../base/model.ts'
import { validChoices } from '../yours/choices.ts'
import { told } from './sight.ts'
import { teaRounds } from './tea.ts'

const id = Date.UTC(2026, 11, 30, 12)
function make(places: string[] = []) {
  const person = ['a','b','c','d','guest','left','quiet'].map((who): Person => ({
    id: who, name: who, team: '', role: '', email: '', access: who === 'guest' ? 'guest' : 'member',
    left: who === 'left' ? 1 : undefined, zone: who === 'quiet' ? 'Pacific/Auckland' : 'UTC',
    personal: { 'desk.mug': { v: 1, value: who + ' milk' } },
  }))
  const duty = places.map((place, i) => {
    const shift = { who: person[i]!.id, start: id, end: id + 3600000, at: id }
    return { ...shift, by: 'a', id: String(i), place: 'draft', told: { ...shift, place } }
  })
  const box = new Box({ read: async () => ({}), write: async () => {} }, { ...bare({}, { id: 'a' }), person, duty })
  const spots = new Map<string, Spot>()
  const arrive = (who: string) => spots.set(who, { who, tab: who, path: '', at: id })
  person.forEach(p => arrive(p.id))
  return { ...teaRounds(box, spots, () => true), spots, arrive, box }
}
it('shares only requested orders with the maker and returns cups to participants once', () => {
  const { act, views, box } = make()
  expect(act('a', { action: 'tea' }, id)).toBe(true)
  expect(act('b', { action: 'coffee' }, id)).toBe(false)
  expect(views(id).result.get('a')?.cups).toEqual([{ who: 'a', how: 'a milk' }])
  for (const offset of [1, 2]) expect(act('b', { action: 'join', id }, id + offset)).toBe(true)
  expect(views(id + 2).result.get('a')?.cups).toHaveLength(2)
  expect(views(id + 2).result.get('b')?.cups).toBeUndefined()
  const b = box.one('person', 'b')!
  expect(told(box, 'a', 'person', b, b).personal).toBeUndefined()
  for (const action of ['ready','cancel']) expect(act('b', { action, id }, id + 3)).toBe(false)
  expect(act('a', { action: 'ready', id }, id + 4)).toBe(true)
  expect([...views(id + 5).result.keys()]).toEqual(['a','b'])
  expect(views(id + 5).result.get('b')?.ready).toBe(true)
  expect(views(id + 30004).result.size).toBe(0)
})
it('ignores guests, former staff, quiet zones, calls and late arrivals, then expires', () => {
  const { act, views, spots, arrive } = make()
  spots.delete('d')
  spots.set('other', { ...spots.get('c')!, tab: 'other', call: { room: 'r', at: id } })
  act('a', { action: 'tea' }, id)
  arrive('d')
  expect([...views(id).result.keys()]).toEqual(['a','b'])
  expect(act('d', { action: 'join', id }, id)).toBe(false)
  spots.get('b')!.call = { room: 'r', at: id }
  expect(views(id + 1).result.has('b')).toBe(false)
  expect(views(id + 300000).result.size).toBe(0)
})
it('uses only current published places, keeping separate kettles', () => {
  const { act, views } = make(['West', ' west ', 'East'])
  act('a', { action: 'tea' }, id)
  expect([...views(id).result.keys()]).toEqual(['a','b'])
  expect(act('c', { action: 'coffee' }, id)).toBe(true)
  expect(act('a', { action: 'cancel', id }, id)).toBe(true)
  expect([...views(id).result.keys()]).toEqual(['c'])
})
it('allows a short single line on the mug', () => {
  const valid = (value: string) => validChoices({ 'desk.mug': { v: 1, value } }, undefined, false)
  expect(valid('Ít đường')).toBe(true)
  expect(valid('a\nb')).toBe(false)
  expect(valid('x'.repeat(49))).toBe(false)
})
