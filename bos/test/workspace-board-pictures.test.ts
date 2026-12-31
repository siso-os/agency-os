import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { opens } from '../workspace/src/server/sight.ts'

it('opens a pasted picture only through a live visible board', () => {
  const held = bare({}), owner = held.person![0]!
  const box = new Box(memorySource(), { ...held, person: [owner, { ...owner, id: 'other', access: 'member' }] })
  box.put('board', { id: 'b', title: 'Test', by: owner.id, at: 1, made: 1, drawn: {}, pictures: { p: { type: 'image/png', url: 'kept:picture', at: 1 } } })
  expect(opens(box, 'other', 'picture')).toBe(true)
  expect(opens(box, 'other', 'pic')).toBe(false)
  expect(opens(box, 'absent', 'picture')).toBe(false)
  box.patch('board', 'b', { bin: 2 })
  expect(opens(box, 'other', 'picture')).toBe(false)
})
