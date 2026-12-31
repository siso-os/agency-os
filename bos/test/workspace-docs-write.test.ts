import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { agreements, createTasks } from '../workspace/src/docs/agreed.ts'
import { destination, visible } from '../workspace/src/docs/link.ts'
import { makeDoc } from '../workspace/src/docs/pages.ts'
import { meeting, readyPage, starters } from '../workspace/src/docs/starters.ts'
import { mentionsOf, textOf, write } from '../workspace/src/docs/write.ts'
import { dueOf, whoOf, workOf } from '../workspace/src/mine/work.ts'

function open() {
  const held = bare({}, { id: 'me' })
  const box = new Box(memorySource(held), held)
  box.me = 'me'
  box.put('person', { ...box.one('person', 'me')!, id: 'sam', name: 'Sam', access: 'member' })
  return box
}

it('recognises just this workspace and checks access again when reading a reference', () => {
  const box = open(), current = 'https://work.example/app#/docs', link = (hash: string) => destination('https://work.example/app#/' + hash, current)
  expect(link('people/sam')).toEqual({ of: 'person', id: 'sam' })
  expect(link('tables/tasks/row/t')).toEqual({ of: 'row', id: 't' })
  expect(link('orders/a%20b')).toEqual({ of: 'order', id: 'a b' })
  expect(link('docs/%zz')).toBeUndefined()
  expect(destination('https://other.example/app#/docs/a', current)).toBeUndefined()
  expect(destination('https://work.example/other#/people/sam', current)).toBeUndefined()
  const doc = makeDoc(box, { title: 'Plans' }), ref = link('docs/' + doc.id)!
  expect(visible(box, ref)).toBe(true)
  box.patch('doc', doc.id, { only: ['sam'] })
  expect(visible(box, ref)).toBe(false)
})

const now = Date.UTC(2026, 11, 30, 11)
const event = { id: 'call', title: 'Planning', people: ['me', 'sam'], by: 'me', tone: 'action' as const, start: now - 60000, end: now + 60000 }
it('offers three bilingual starters and fills only Meeting with the current or next shared event', () => {
  const box = open()
  expect(starters.map(t => t.id)).toEqual(['meeting', 'one-to-one', 'decision'])
  expect(textOf(readyPage(box, 'meeting', 'vi', now))).toContain('Khi nào')
  box.put('day', { ...event, id: 'next', start: now + 90000, end: now + 180000 })
  box.put('day', event)
  const body = readyPage(box, 'meeting', 'vi', now)
  expect(textOf(body)).toContain('Planning')
  expect(textOf(body)).toContain('Đã chốt')
  expect(mentionsOf(body)).toEqual(['person:me', 'person:sam'])
  expect(textOf(readyPage(box, 'decision', 'en', now))).not.toContain('Planning')
  box.patch('day', 'call', { private: true })
  expect(meeting(box, now)?.id).toBe('next')
  box.patch('day', 'next', { says: { me: 'no' } })
  expect(meeting(box, now)).toBeUndefined()
})

it('reviews named, unfinished actions before creating assigned tasks once per meeting', () => {
  const box = open()
  box.put('day', event)
  const items = agreements([...readyPage(box, 'meeting', 'en', now), ...write(
    '## Đã chốt\n- @[person:sam] Book room\n[x] Done @[person:sam]\n[ ] No owner\n[ ] Already @[row:r] @[person:sam]\n[ ] @[person:me] Send notes by Friday',
  )], '2027-01-04')
  expect(items.map(i => [i.title, i.day])).toEqual([['Book room', undefined], ['Send notes', '2027-01-08']])
  expect(box.all('row')).toHaveLength(0)
  const chosen = items.slice(0, 1), made = createTasks(box, chosen)
  expect(made).toHaveLength(1)
  expect(createTasks(box, chosen)).toEqual(made)
  const [row] = box.all('row')
  expect(row!.from).toBe(event.id)
  expect(row!.values[whoOf(box.one('table', row!.table)!)!.id]).toEqual(['sam'])
  expect(box.all('notice').filter(n => n.to === 'sam')).toHaveLength(1)
  box.patch('person', 'me', { access: 'guest' })
  expect(createTasks(box, items)).toEqual([])
})

it('shows a line a task was made of once in My day, and keeps the day that was said', () => {
  const box = open(), doc = makeDoc(box, { title: 'Notes' }), line = (row?: string) => write('[ ] @[person:me] Send notes by Friday' + (row ? ' @[row:' + row + ']' : '')) as never
  box.patch('doc', doc.id, { body: line() })
  expect(workOf(box, 'me').map(one => one.of)).toEqual(['todo'])
  const [made] = createTasks(box, agreements(line(), '2027-01-04')), row = box.one('row', made!.row)!
  expect(row.values[dueOf(box.one('table', row.table)!)!.id]).toBe('2027-01-08')
  box.patch('doc', doc.id, { body: line(row.id) })
  expect(workOf(box, 'me').map(one => one.of)).toEqual(['row'])
})
