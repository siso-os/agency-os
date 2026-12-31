// The workspace without a screen: what a person did is kept, taken back or refused; pages, tables and sheets of numbers hold.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { nameOf } from '../workspace/src/base/links.ts'
import type { Change, Field, Row, Source, Table, View } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { binDoc, copyDoc, fetchDoc, live, makeDoc, moveDoc, trail, under } from '../workspace/src/docs/pages.ts'
import { linesOf, mentionsOf, opening, textOf, write } from '../workspace/src/docs/write.ts'
import { bring, cellsOf, guess, takeOut } from '../workspace/src/sheets-in/bring.ts'
import { workOut } from '../workspace/src/fields/formula.ts'
import { groupsOf, isDone, makeRow, read, readAs, rowsOf, setValue } from '../workspace/src/fields/values.ts'
import { dueFor } from '../workspace/src/home/due.ts'

const open = () => Box.open(memorySource(), () => sample())
const table = (box: Box, id: string) => box.one('table', id)!
const view = (box: Box, id: string, at: string): View => table(box, id).views.find((one) => one.id === at)!
const names = (box: Box, of: Table, rows: Row[]) => rows.map((row) => row.values[of.fields[0]!.id])

describe('what is kept', () => {
  it('takes an edit back and does it again, several edits made together as one', async () => {
    const box = await open(), tasks = table(box, 'tasks'), row = box.all('row').find((one) => one.table === 'tasks')!, was = row.values.name
    box.together(() => { setValue(box, row, 'name', 'One'); setValue(box, row, 'hours', 9) })
    expect(box.one('row', row.id)!.values).toMatchObject({ name: 'One', hours: 9 })
    box.undo(); expect(box.one('row', row.id)!.values.name).toBe(was); expect(box.one('row', row.id)!.values.hours).toBe(row.values.hours)
    box.redo(); expect(box.one('row', row.id)!.values.name).toBe('One')
    expect(tasks.fields.length).toBeGreaterThan(3)
  })
  it('is on the page before a browser has kept all of it, and waits for one that cannot say when', async () => {
    let kept = 0; const slow: Source = { ...memorySource(), begin: async (all) => { void new Promise(() => undefined).then(() => { kept = all.length }) }, write: async () => { throw new Error('not this way') } }
    expect((await Box.open(slow, () => sample())).all('table').length).toBeGreaterThan(3); expect(kept).toBe(0)
    const plain = memorySource(); await Box.open(plain, () => sample()); expect((await plain.read()).table!.length).toBeGreaterThan(3)
  })
  it('puts back what the source refused, says why, and leaves a later edit alone', async () => {
    let refuse = true
    const inner = memorySource(), source: Source = { ...inner, read: () => inner.read(), write: async (step) => { if (refuse) { await Promise.resolve(); throw new Error('Not yours to change') } return inner.write(step) } }
    refuse = false; const box = await Box.open(source, () => sample()); refuse = true
    const [first, second] = box.all('doc')
    box.patch('doc', first!.id, { title: 'Refused' }); expect(box.one('doc', first!.id)!.title).toBe('Refused')
    await new Promise((ok) => setTimeout(ok, 5))
    expect(box.one('doc', first!.id)!.title).toBe(first!.title); expect(box.saving).toMatchObject({ state: 'refused', why: 'Not yours to change' }); expect(box.canUndo).toBe(false)
    box.patch('doc', second!.id, { title: 'First' }); refuse = false; box.patch('doc', second!.id, { title: 'Second' })
    await new Promise((ok) => setTimeout(ok, 5)); expect(box.one('doc', second!.id)!.title).toBe('Second')
  })
  it('shows somebody else’s edit, which is never ours to undo', async () => {
    const box = await open(), doc = box.all('doc')[0]!, change: Change = { id: 'x', of: 'doc', item: doc.id, now: { ...doc, title: 'Theirs' }, was: doc, by: 'leo', at: Date.now() }
    box.hear([change]); expect(box.one('doc', doc.id)!.title).toBe('Theirs'); expect(box.canUndo).toBe(false)
  })
  it('opens empty for a new business: one person, one page, nothing made up', () => {
    const held = bare({ name: 'Fern & Co' })
    expect(held.house![0]!.name).toBe('Fern & Co'); expect(held.person).toHaveLength(1); expect(held.doc).toHaveLength(1); expect(held.row ?? []).toEqual([])
  })
})

describe('pages', () => {
  it('turns plain lines into blocks and back into words, mentions by the name they have now', async () => {
    const box = await open(), body = write('# Plan\nAsk @[person:priya] today\n- one\n  - inside\n[x] done\n! warn Flag | Careful\n::view projects board')
    expect(linesOf(body).map((line) => line.type)).toEqual(['heading', 'paragraph', 'bulletListItem', 'bulletListItem', 'checkListItem', 'callout', 'view'])
    expect(textOf(body, nameOf(box))).toContain('Ask Priya Nair today'); expect(mentionsOf(body).join()).toContain('priya')
    expect(opening(body, 12)).toMatch(/…$/)
  })
  it('moves a page with everything under it, and never inside itself', async () => {
    const box = await open(), top = makeDoc(box, { title: 'Top' }), child = makeDoc(box, { title: 'Child', parent: top.id }), other = makeDoc(box, { title: 'Other' })
    moveDoc(box, top.id, child.id, null); expect(box.one('doc', top.id)!.parent).toBeNull()
    moveDoc(box, top.id, other.id, null); expect(trail(box, box.one('doc', child.id)!).map((one) => one.title)).toEqual(['Other', 'Top'])
    expect(under(box.all('doc'), other.id).map((one) => one.title)).toEqual(['Top'])
  })
  it('throws a page away with the ones inside it, and fetches them together', async () => {
    const box = await open(), top = makeDoc(box, { title: 'Top' }), child = makeDoc(box, { title: 'Child', parent: top.id }), before = live(box.all('doc')).length
    binDoc(box, top.id); expect(live(box.all('doc'))).toHaveLength(before - 2)
    fetchDoc(box, top.id); expect(box.one('doc', child.id)!.bin).toBeUndefined(); expect(copyDoc(box, top.id, 'Copy of Top')!.title).toBe('Copy of Top')
  })
})

describe('tables', () => {
  it('works a sum out from the other fields, and says nothing when it cannot', () => {
    const values: Record<string, string | number> = { Price: 12.5, Count: 4, From: '2026-01-01', Until: '2026-01-31' }, at = (name: string) => values[name]
    expect(workOut('{Price} * ({Count} + 1) - 2', at)).toBe(60.5); expect(workOut('{Until} - {From}', at)).toBe(30)
    for (const wrong of ['{Price} *', '1 / 0', '(2 + 3', 'alert(1)']) expect(workOut(wrong, at), wrong).toBeNull()
  })
  it('does not loop when two sums lean on each other', async () => {
    const box = await open(), fields: Field[] = [{ id: 'a', name: 'A', type: 'sum', sum: '{B} + 1' }, { id: 'b', name: 'B', type: 'sum', sum: '{A} + 1' }], loop = box.put('table', { ...box.all('table')[0]!, id: 't', name: 'T', fields }), row = makeRow(box, loop)
    expect(() => read(box, loop, row, fields[0]!)).not.toThrow()
  })
  it('filters, sorts and groups the way a view asks', async () => {
    const box = await open(), tasks = table(box, 'tasks'), mine = rowsOf(box, tasks, view(box, 'tasks', 'mine'), box.all('row'))
    expect(mine.length).toBeGreaterThan(0); expect(mine.every((row) => (row.values.who as string[]).includes(box.me) && !isDone(tasks, row))).toBe(true)
    const due = mine.map((row) => String(row.values.due)); expect(due).toEqual([...due].sort())
    const board = groupsOf(box, tasks, tasks.fields.find((one) => one.id === 'state'), rowsOf(box, tasks, view(box, 'tasks', 'board'), box.all('row')), 'None')
    expect(board.map((one) => one.label)).toEqual(tasks.fields.find((one) => one.id === 'state')!.options!.map((one) => one.label))
    expect(names(box, tasks, rowsOf(box, tasks, view(box, 'tasks', 'all'), box.all('row'), 'vietnamese'))).toEqual(['Read the Vietnamese pages'])
  })
  it('puts on the first page only what has a deadline and is not finished', async () => {
    const box = await open(), due = dueFor(box.all('table'), box.all('row'), box.me)
    expect(due.length).toBeGreaterThan(0); expect(due.every(({ table: one, row }) => one.fields.some((field) => field.due) && !isDone(one, row))).toBe(true)
  })
  it('reads typed words as the kind of the field', async () => {
    const box = await open(), tasks = table(box, 'tasks'), state = tasks.fields.find((one) => one.id === 'state')!
    expect(readAs(box, { id: 'x', name: 'Sum', type: 'money' }, 'US$1,250.50')).toBe(1250.5); expect(readAs(box, state, 'doing')).toBe('doing'); expect(readAs(box, { id: 'w', name: 'Who', type: 'person' }, 'Leo Park')).toEqual(['leo'])
  })
  it('brings a sheet in with its kinds guessed, and takes it out again', async () => {
    const box = await open(), made = bring(box, 'Stock', 'Item,Price,Bought,Due,Kind\n"Lamp, brass",$40.00,2026-05-01,2026-06-01,Light\nChair,$120.00,2026-05-02,2026-06-02,Seat\nStool,$60.00,2026-05-03,2026-06-03,Seat\nDesk lamp,$35.00,2026-05-04,2026-06-04,Light')!
    expect(made.fields.map((one) => one.type)).toEqual(['text', 'money', 'date', 'date', 'choice']); expect(made.fields.map((one) => !!one.due)).toEqual([false, false, false, true, false])
    const rows = box.all('row').filter((one) => one.table === made.id), out = cellsOf(takeOut(box, made, rows)); expect(out[1]).toEqual(['Lamp, brass', '40', '2026-05-01', '2026-06-01', 'Light']); expect(out).toHaveLength(5)
    expect(bring(box, 'Empty', 'Only,heads')).toBeNull(); expect(guess(['yes', 'no', ''])).toBe('check')
  })
  it('makes a row with a number one past the last', async () => {
    const box = await open(), tasks = table(box, 'tasks'), last = Math.max(...box.all('row').filter((one) => one.table === 'tasks').map((one) => one.order)), row = makeRow(box, tasks, { name: 'New' })
    expect(row.order).toBeGreaterThan(last); expect(box.one('row', row.id)!.values.name).toBe('New')
  })
})
