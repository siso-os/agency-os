// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { addTasks } from '../workspace/src/mine/add-tasks.ts'
import { readTasks } from '../workspace/src/mine/batch.ts'
import { readLine } from '../workspace/src/mine/read.ts'
import { knownIn } from '../workspace/src/mine/work.ts'
import { original, tasksFor, type TaskLink } from '../workspace/src/talk/task-link.ts'
import { taskWords } from '../workspace/src/talk/make.ts'
import { doneOf } from '../workspace/src/fields/values.ts'

const now = { day: '2026-12-30', minute: 540 }, words = 'Order cups @[person:hana] Friday, send photos tomorrow at ten'
const chat: TaskLink = { of: 'message', id: 'm' }, inbox: TaskLink = { of: 'turn', id: 'm' }
function open() {
  const data = bare({ places: ['+inbox', '+talk', '+tables'] })
  data.person!.push({ ...data.person![0]!, id: 'hana', name: 'Hana Lee', access: 'member' })
  data.room![0]!.closed = true
  data.message = [{ id: 'm', room: 'everyone', by: 'me', at: 1, marks: {}, words, files: ['picture', 'notes'] }]
  data.thread = [{ id: 'shop', whose: 'me', wire: 'pretend', who: { name: 'Northline' }, state: 'open', read: {}, at: 1, made: 1 }]
  data.turn = [{ id: 'm', thread: 'shop', by: '', way: 'in', at: 1, words: 'Order cups Friday', files: ['receipt'] }]
  return new Box(memorySource(), data)
}
describe('a task from a message', () => {
  it('reads mentions, links every task and reads the original only while permitted', async () => {
    const box = open(), source = original(box, chat)!
    expect(source.files).toEqual(['picture', 'notes'])
    const tasks = readTasks(taskWords(box, source.words), now, knownIn(box, undefined))
    expect(tasks[0]?.who).toEqual(['hana'])
    const added = await addTasks(box, tasks, 'changed', { link: chat, available: () => !!original(box, chat) })
    expect(tasksFor(box, box.all('row'), chat)).toHaveLength(2)
    expect(tasksFor(box, box.all('row'), inbox)).toHaveLength(0)
    expect(original(box, chat)?.href).toContain('talk/everyone/at/m')
    expect(JSON.stringify(box.all('row'))).not.toContain('picture')
    expect(JSON.stringify(box.all('row'))).not.toContain(words)
    box.me = 'hana'
    expect(box.one('row', added.rows[0]!.id)).toBeTruthy()
    expect(original(box, chat)).toBeUndefined()
    box.me = 'me'
    await added.undo()
    expect(tasksFor(box, box.all('row'), chat)).toHaveLength(0)
    expect(box.one('message', 'm')?.words).toBe(words)
  })
  it('keeps a long original available after a title edit and updates the line when completed', async () => {
    const box = open(), long = 'Order cups Friday. ' + 'Private details '.repeat(10)
    box.patch('message', 'm', { words: long })
    const added = await addTasks(box, readTasks('Order cups Friday', now, []), 'changed', { link: chat, available: () => !!original(box, chat) })
    const row = added.rows[0]!, done = doneOf(box.one('table', row.table)!)!
    expect(original(box, chat)?.words).toBe(long)
    expect(JSON.stringify(box.all('row'))).not.toContain('Private details')
    box.patch('row', row.id, { values: { ...row.values, [done.field.id]: done.done.id } })
    expect(tasksFor(box, box.all('row'), chat)[0]).toMatchObject({ done: true, title: 'Order cups' })
    box.drop('message', 'm')
    expect(original(box, chat)).toBeUndefined()
  })
  it('does not send a reply, change a thread, or copy customer files', async () => {
    const box = open(), turns = box.all('turn'), threads = box.all('thread')
    const saved = await addTasks(box, readTasks('Order cups Friday', now, []), 'changed', { link: inbox, available: () => !!original(box, inbox) })
    expect(original(box, inbox)?.href).toContain('inbox/shop/at/m')
    expect(original(box, inbox)?.files).toEqual(['receipt'])
    expect(box.all('turn')).toEqual(turns)
    expect(box.all('thread')).toEqual(threads)
    expect(JSON.stringify(box.all('row'))).not.toContain('receipt')
    box.patch('person', 'hana', { may: { customers: 'never' } })
    box.me = 'hana'
    expect(original(box, inbox)).toBeUndefined()
    expect(box.one('row', saved.rows[0]!.id)).toBeTruthy()
  })
  it('rejects a closed source before making any task', async () => {
    const box = open()
    box.drop('room', 'everyone')
    await expect(addTasks(box, readTasks('Call', now, []), 'changed', { link: chat, available: () => !!original(box, chat) })).rejects.toThrow('changed')
    expect(box.all('row')).toHaveLength(0)
  })
  it('lets a marked weekday be ordinary text without losing another date', () => {
    const first = readLine('Sunday', now)
    expect(readLine('Sunday', now, [], false, first.marks)).toMatchObject({ title: 'Sunday', marks: [] })
    expect(readLine('Sunday Friday', now, [], false, first.marks)).toMatchObject({ title: 'Sunday', day: '2027-01-01' })
  })
})
