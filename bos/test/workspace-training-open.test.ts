// The standalone Staff training page is folded into in-page help (`learn/`); data kinds stay registered for older records.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Role } from '../workspace/src/base/model.ts'
import { pageOn } from '../workspace/src/roles/pages.ts'
import '../workspace/src/kinds.ts'

it('keeps the standalone training screen closed while leaving other granted pages open', () => {
  const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }), role = { id: 'floor', name: 'Floor', opens: ['orders'], parts: {}, tables: {}, by: 'ann', at: 1 } as unknown as Role
  const box = new Box(memorySource(), { ...held, role: [role], person: [...held.person!, { id: 'cy', name: 'Cy', role: 'Staff', team: 'Shows', email: 'cy@team.test', access: 'member', roles: ['floor'] }] } as unknown as Held)
  const cy = box.one('person', 'cy')
  expect(pageOn(box, 'orders', cy)).toBe(true); expect(pageOn(box, 'training', cy)).toBe(false); expect(pageOn(box, 'money', cy)).toBe(false)
})
