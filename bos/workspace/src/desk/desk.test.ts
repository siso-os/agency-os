// origin: siso build. Shared furniture and private data must stay separate.
import { assert, expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { Box } from '../base/box.ts'
import type { Person, Room, Message } from '../base/model.ts'
import { mayWrite, told } from '../server/sight.ts'
import { deliveries, giftText } from './gifts.ts'
import { aisle, nearby, coffeeSpot, canVisit, defaults, keys, pieces, place, validLayout, shadow } from './layout.ts'

it('only the person at this desk can arrange it, while colleagues can see the positions', () => {
  const staff: Person = { id: 'a', name: 'A', team: '', role: '', email: '', access: 'member', personal: { 'app.mode': { v: 1, value: 'dark' } } }
  const data = bare({}, { id: 'owner' })
  const box = new Box({ read: async () => ({}), write: async () => {} }, { ...data, person: [...data.person!, staff] })
  const changed = { ...staff, desk: defaults() }
  const edit = (who: string, now: Person) => mayWrite(box, who, { of: 'person', was: staff, now })
  expect(edit(staff.id, changed)).toBe(true)
  expect(edit('owner', changed)).not.toBe(true)
  expect(edit(staff.id, { ...changed, desk: { ...changed.desk, note: { x: 102, y: 345 } } })).not.toBe(true)
  const seen = told(box, 'owner', 'person', changed, changed)
  expect(seen.desk).toEqual(changed.desk)
  expect(seen.personal).toBeUndefined()
})

it('every piece lands on the wood even after dragging off screen', () => {
  for (const id of keys) {
    const w = pieces[id][0]
    for (const n of [-2000, 5000]) {
      const { x, y } = place(id, { x: n, y: n })
      assert.ok(x >= w / 2 && x <= 390 - w / 2 && y >= 334 && y <= 482)
    }
  }
})
it('a lifted mug casts a longer shadow away from either side of the lamp', () => {
  for (const x of [70, 270]) {
    const base = { x: 190, y: 367 }, source = { x, y: 324 }
    const down = shadow(base, source, false), up = shadow(base, source, true)
    assert.ok(up.x * (base.x - source.x) > 0 && up.y > 0)
    assert.ok(Math.abs(up.x) > Math.abs(down.x) && up.y > down.y)
  }
})
it('drawer choices survive the server round trip and contain positions only', () => {
  const starts = ['nora', 'duc', 'owen', 'suki'].map(id => defaults(id))
  expect(new Set(starts.map(value => JSON.stringify(value))).size).toBe(4)
  expect(starts.every(validLayout)).toBe(true)
  expect(defaults('suki')).toEqual(starts[3])
  const layout = defaults()
  assert.ok(layout.lamp)
  delete layout.books
  assert.ok(validLayout(JSON.parse(JSON.stringify(layout))))
  for (const invalid of [{...layout, note: layout.mug}, {...layout, lamp: {x: 1000, y: 360}}, {...layout, mug: { ...layout.mug, text: "private" }}, {}, null]) assert.equal(validLayout(invalid), false)
})
it('desk notes follow the private conversation in both languages', () => {
  const rooms: Room[] = [{ name: '', read: {}, order: 1, kind: 'direct', id: 'ab', people: ['a', 'b'] }, { name: '', read: {}, order: 1, kind: 'room', id: 'team', people: ['a', 'b'] }]
  const messages: Message[] = [{ room: 'ab', by: 'b', id: '1', marks: {}, at: 1, words: giftText('note', 'vi', 'Hi') },
    { room: 'team', by: 'b', id: '2', marks: {}, at: 2, words: giftText('note', 'en', 'Team') },
    { room: 'ab', by: 'a', id: '3', marks: {}, at: 3, words: giftText('takeaway', 'en', '') }]
  assert.deepEqual(deliveries(rooms, messages, 'a', 'a').map(g => g.text), ['Hi'])
  assert.deepEqual(deliveries(rooms, messages, 'b', 'a').map(g => g.kind), ['takeaway'])
  assert.deepEqual(deliveries(rooms, messages, 'a', 'c'), [])
})

it('allows the same staff to open the profile link and the address directly', () => {
  const member = { access: 'member' } as Person
  const guest = { access: 'guest' } as Person
  expect(canVisit(member, member)).toBe(true)
  expect(canVisit(member, guest)).toBe(false)
  expect(canVisit(guest, member)).toBe(false)
  expect(canVisit(member, { ...member, left: 1 })).toBe(false)
})

it('walks by department and name, keeping only the two adjacent desks even in a large office', () => {
  const viewer = { id: 'staff', name: 'Z', team: 'A', access: 'member' } as Person
  const many = Array.from({ length: 100 }, (_, i) => ({ ...viewer, id: String(i), name: String(i).padStart(3, '0'), team: 'B' }))
  const sorted = aisle([...many.reverse(), viewer, { ...viewer, left: 1 }, { ...viewer, access: 'guest' }], viewer)
  expect(sorted).toHaveLength(101)
  expect(nearby(sorted, viewer).map(p => p.id)).toEqual(['99', 'staff', '0'])
  expect(nearby(sorted, sorted[50]!).map(p => p.id)).toEqual(['48', '49', '50'])
  expect(nearby([viewer], viewer)).toEqual([viewer])
  expect(nearby(sorted.slice(0, 2), viewer)).toHaveLength(2)
})

it('leaves a clear landing spot on each starting desk and never saves the coffee', () => {
  for (const id of ['nora', 'duc', 'owen', 'suki', 'bram', 'petra', 'ayla']) {
    const layout = defaults(id), cup = coffeeSpot(layout)
    expect(validLayout(layout)).toBe(true)
    expect(place('takeaway', cup)).toEqual(cup)
    expect(layout.takeaway).toBeUndefined()
    for (const at of Object.values(layout)) expect(Math.hypot(at.x - cup.x, at.y - cup.y)).toBeGreaterThan(38)
  }
})
