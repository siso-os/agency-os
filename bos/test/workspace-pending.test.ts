import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Row } from '../workspace/src/base/model.ts'
import { onto } from '../workspace/src/base/merge.ts'

function deferred() {
  let resolve!: () => void, reject!: (error: Error) => void
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

const row = (id: string, name: string): Row => ({ id, table: 't', order: 1, values: { name }, by: 'a', at: 1, made: 1 })
const remote = (id: string): Change => ({
  id: 'other-' + id, of: 'row', item: id, at: 2, by: 'b',
  was: row(id, 'start'), now: { ...row(id, 'remote'), order: 2 },
})

it('replays edits in step order, then removes just the refused and acknowledged edits', async () => {
  const first = deferred(), second = deferred()
  let n = 0
  const box = new Box({ read: async () => ({}), write: () => ++n === 1 ? first.promise : second.promise }, { row: [row('x', 'start')] })
  const edits: Change[] = []
  box.heed(step => edits.push(...step))
  box.together(() => {
    box.patch('row', 'x', { values: { name: 'first' } })
    box.put('row', row('other', 'unrelated'))
    box.patch('row', 'x', { values: { name: 'second' } })
  })
  box.together(() => {
    box.drop('row', 'x')
    box.put('row', row('x', 'last'))
  })
  const change = remote('x')
  const expected = edits.filter(e => e.of === 'row' && e.item === 'x')
    .reduce<Change['now']>((here, e) => onto(e.was, e.now, here), onto(change.was, change.now, box.one('row', 'x')!))
  box.hear([change])
  expect(box.one('row', 'x')).toEqual(expected)
  first.reject(new Error('refused'))
  await Promise.resolve()
  expect(n).toBe(2)
  box.again({ row: [row('x', 'start')] })
  expect(box.one('row', 'other')).toBeUndefined()
  expect(box.one('row', 'x')?.values.name).toBe('last')
  box.hear([{ ...remote('other'), was: null }])
  expect(box.one('row', 'other')?.values.name).toBe('remote')
  second.resolve()
  await box.settled()
  box.hear([remote('x')])
  expect(box.one('row', 'x')?.values.name).toBe('remote')
})

it('receiving one row never inspects unrelated edits in a 2,000-step queue', async () => {
  const blocked = deferred()
  const box = new Box({ read: async () => ({}), write: () => blocked.promise }, {})
  let visits = 0
  box.heed(step => {
    for (const e of step) {
      const of = e.of
      Object.defineProperty(e, 'of', { get() { visits++; return of } })
    }
  })
  for (let i = 0; i < 2_000; i++) box.put('row', row(String(i), 'local'))
  visits = 0
  box.hear([remote('1999')])
  expect(box.one('row', '1999')?.values.name).toBe('local')
  expect(visits).toBeLessThan(5)
  blocked.resolve()
  await box.settled()
})
