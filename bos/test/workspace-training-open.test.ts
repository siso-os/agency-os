// Whoever works here finds their training, whatever pages their role names: a role made before the page was does not name it.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Role } from '../workspace/src/base/model.ts'
import { pageOn } from '../workspace/src/roles/pages.ts'
import '../workspace/src/kinds.ts'

it('opens for a role that names other pages only, and opens nothing else with it', () => {
  const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }), role = { id: 'floor', name: 'Floor', opens: ['orders'], parts: {}, tables: {}, by: 'ann', at: 1 } as unknown as Role
  const box = new Box(memorySource(), { ...held, role: [role], person: [...held.person!, { id: 'cy', name: 'Cy', role: 'Staff', team: 'Shows', email: 'cy@team.test', access: 'member', roles: ['floor'] }] } as unknown as Held)
  const cy = box.one('person', 'cy')
  expect(pageOn(box, 'orders', cy)).toBe(true); expect(pageOn(box, 'training', cy)).toBe(true); expect(pageOn(box, 'money', cy)).toBe(false)
})
