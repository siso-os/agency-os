// Only the person themselves, an owner, or someone above them may change a person's presence.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import type { Change, Person } from '../workspace/src/base/model.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', presence: 'here', ...part,
})

function open(people: Person[]) {
  const first = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' })
  const held = { ...first, person: [{ ...first.person![0]!, presence: 'here' as const }, ...people] }
  return new Box(memorySource(held), held)
}

const patchChange = (box: Box, by: string, id: string, part: Partial<Person>): Change => {
  const was = box.one('person', id)!
  return { id: `c-${by}-${id}`, of: 'person', item: id, was, now: { ...was, ...part }, by, at: 1 }
}

describe('presence change permissions', () => {
  it('refuses an ordinary member setting the owner or another member to off when nobody has a boss', () => {
    const box = open([person('bob'), person('cy')])
    const ann = box.one('person', 'ann')!
    const cy = box.one('person', 'cy')!

    // Server sight check (mayWrite)
    expect(mayWrite(box, 'bob', { of: 'person', was: ann, now: { ...ann, presence: 'off' } })).not.toBe(true)
    expect(mayWrite(box, 'bob', { of: 'person', was: ann, now: { ...ann, away: { until: '2026-12-31' } } })).not.toBe(true)
    expect(mayWrite(box, 'bob', { of: 'person', was: cy, now: { ...cy, presence: 'off' } })).not.toBe(true)

    // Shared write gate (refused)
    expect(refused(box, [patchChange(box, 'bob', 'ann', { presence: 'off' })])).toBeTruthy()
    expect(refused(box, [patchChange(box, 'bob', 'cy', { presence: 'off' })])).toBeTruthy()
  })

  it('allows the person themselves, an owner, or a manager above them, and keeps manager boss assignment intact', () => {
    const box = open([person('bob'), person('cy', { boss: 'bob' }), person('dan')])
    const ann = box.one('person', 'ann')!
    const bob = box.one('person', 'bob')!
    const cy = box.one('person', 'cy')!
    const dan = box.one('person', 'dan')!

    // Self allowed
    expect(mayWrite(box, 'bob', { of: 'person', was: bob, now: { ...bob, presence: 'off' } })).toBe(true)
    expect(refused(box, [patchChange(box, 'bob', 'bob', { presence: 'off' })])).toBeUndefined()

    // Owner allowed on anyone
    expect(mayWrite(box, 'ann', { of: 'person', was: bob, now: { ...bob, presence: 'off' } })).toBe(true)
    expect(refused(box, [patchChange(box, 'ann', 'bob', { presence: 'off' })])).toBeUndefined()

    // Manager allowed on their own report (cy)
    expect(mayWrite(box, 'bob', { of: 'person', was: cy, now: { ...cy, presence: 'off' } })).toBe(true)
    expect(refused(box, [patchChange(box, 'bob', 'cy', { presence: 'off' })])).toBeUndefined()

    // Manager refused on owner (ann) and on unassigned peer (dan) for presence
    expect(mayWrite(box, 'bob', { of: 'person', was: ann, now: { ...ann, presence: 'off' } })).not.toBe(true)
    expect(mayWrite(box, 'bob', { of: 'person', was: dan, now: { ...dan, presence: 'off' } })).not.toBe(true)
    expect(refused(box, [patchChange(box, 'bob', 'ann', { presence: 'off' })])).toBeTruthy()
    expect(refused(box, [patchChange(box, 'bob', 'dan', { presence: 'off' })])).toBeTruthy()

    // Manager can still assign themselves as boss of an unassigned non-owner (dan)
    expect(mayWrite(box, 'bob', { of: 'person', was: dan, now: { ...dan, boss: 'bob' } })).toBe(true)
    expect(refused(box, [patchChange(box, 'bob', 'dan', { boss: 'bob' })])).toBeUndefined()
  })
})
