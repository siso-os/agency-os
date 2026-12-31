// Two people on one thing, a connection that goes, and what people paste. Each of these went wrong for somebody once.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { onto, stands } from '../workspace/src/base/merge.ts'
import { Away, type Change, type Doc, type Row, type Source, type View } from '../workspace/src/base/model.ts'
import { readNumber } from '../workspace/src/base/number.ts'
import { sample } from '../workspace/src/sample.ts'
import { bring, cellsOf, guess, takeOut } from '../workspace/src/sheets-in/bring.ts'
import { makeRow, orderOf, readAs, readDay, rowsOf, setValue } from '../workspace/src/fields/values.ts'

beforeEach(() => setLocale('en'))
// The first edit of a business with approvals fetches them. That is not what is timed here.
beforeAll(async () => { await import('../workspace/src/yes/hold.ts') })
const wait = (ms = 5) => new Promise((ok) => setTimeout(ok, ms))
/** Two people on one source that tells each of them what the other did. */
async function two() {
  const inner = memorySource(), hears = new Set<{ who: object; hear: (step: Change[]) => void }>()
  const seat = (): Source & { hold?: Promise<void> } => { const who: Source & { hold?: Promise<void> } = { read: () => inner.read(), write: async (step) => { await who.hold; await inner.write(step); for (const one of hears) if (one.who !== who) one.hear(structuredClone(step)) }, follow: (hear) => { const one = { who, hear }; hears.add(one); return () => { hears.delete(one) } } }; return who }
  const one = seat(), other = seat(), ann = await Box.open(one, () => sample()), bob = await Box.open(other, () => sample())
  one.follow!((step) => ann.hear(step)); other.follow!((step) => bob.hear(step))
  return { ann, bob, one, other, kept: async <K extends 'row' | 'doc'>(of: K, id: string) => (await inner.read())[of]!.find((item) => item.id === id) as K extends 'row' ? Row : Doc }
}

describe('two people on one thing', () => {
  it('keeps both edits of one row, whoever is first', async () => {
    const { ann, bob, one, kept } = await two(), row = ann.all('row').find((item) => item.id === 't1')!
    let go = () => {}; one.hold = new Promise((ok) => { go = ok })
    setValue(ann, row, 'hours', 40); setValue(bob, row, 'name', 'Read them all'); await wait(); go(); await wait()
    for (const values of [ann.one('row', 't1')!.values, bob.one('row', 't1')!.values, (await kept('row', 't1')).values]) expect(values).toMatchObject({ hours: 40, name: 'Read them all' })
  })
  it('keeps both when two are written at one moment and what needs a yes is still being fetched', async () => {
    const inner = memorySource(); await Box.open(inner, () => sample()); await wait()
    const row = (await inner.read()).row!.find((item) => item.id === 't1')!, part = (id: string, values: Row['values']): Change => ({ id, of: 'row', item: 't1', was: row, now: { ...row, values: { ...row.values, ...values } }, by: 'ines', at: 1 })
    await Promise.all([inner.write([part('one', { hours: 40 })]), inner.write([part('two', { name: 'Read them all' })])])
    expect((await inner.read()).row!.find((item) => item.id === 't1')!.values).toMatchObject({ hours: 40, name: 'Read them all' })
  })
  it('ends on the same words on both sides when they change the same part', async () => {
    const { ann, bob, one, kept } = await two(), row = ann.one('row', 't1')!
    let go = () => {}; one.hold = new Promise((ok) => { go = ok })
    setValue(ann, row, 'name', 'Ann’s'); setValue(bob, row, 'name', 'Bob’s'); await wait(); expect(ann.one('row', 't1')!.values.name).toBe('Ann’s'); go(); await wait()
    expect([ann.one('row', 't1')!.values.name, bob.one('row', 't1')!.values.name, (await kept('row', 't1')).values.name]).toEqual(['Ann’s', 'Ann’s', 'Ann’s'])
  })
  it('what was done to my new thing stays, also when it comes before the word that mine is kept', async () => {
    const { ann, bob, one } = await two(), row = ann.one('row', 't1')!; let go = () => {}; one.hold = new Promise((ok) => { go = ok })
    const mine = ann.put('row', { ...row, id: 'new', values: { name: 'Sent', hours: 1 } }); ann.hear([{ id: 'after', of: 'row', item: 'new', was: { values: { hours: 1 } } as unknown as Row, now: { values: { hours: 2 } } as unknown as Row, by: 'server', at: 1 }])
    expect(ann.one('row', 'new')!.values).toEqual({ name: 'Sent', hours: 2 }); go(); await wait(); expect(ann.one('row', 'new')!.values).toEqual({ name: 'Sent', hours: 2 }); expect(bob.one('row', 'new')).toEqual(mine)
  })
  it('undoes your part and leaves theirs, and leaves everything when they changed yours', async () => {
    const { ann, bob } = await two(), row = ann.one('row', 't1')!, was = row.values.name
    setValue(ann, row, 'name', 'Mine'); await wait(); setValue(bob, row, 'hours', 40); await wait()
    expect(ann.undo()).toBe('done'); await wait(); expect(bob.one('row', 't1')!.values).toMatchObject({ name: was, hours: 40 })
    expect(ann.redo()).toBe('done'); await wait(); setValue(bob, bob.one('row', 't1')!, 'name', 'Theirs'); await wait()
    expect(ann.undo()).toBe('moved'); await wait(); expect(ann.one('row', 't1')!.values.name).toBe('Theirs'); expect(ann.redo()).toBeNull()
  })
  it('does not bring back what somebody threw away', async () => {
    const { ann, bob, one } = await two(); let go = () => {}; one.hold = new Promise((ok) => { go = ok })
    setValue(ann, ann.one('row', 't1')!, 'name', 'Late'); bob.drop('row', 't1'); await wait(); go(); await wait()
    expect(bob.one('row', 't1')).toBeUndefined(); expect(ann.one('row', 't1')).toBeUndefined()
  })
  it('lets two people write in two paragraphs of a page, add one each, and move one', () => {
    const was = { id: 'd', body: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }] }, ann = { ...was, body: [{ id: 'a', text: 'A!' }, { id: 'n', text: 'new' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }] }
    expect(onto(was, ann, { ...was, body: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B?' }, { id: 'c', text: 'C' }, { id: 'e', text: 'end' }] })!.body).toEqual([{ id: 'a', text: 'A!' }, { id: 'n', text: 'new' }, { id: 'b', text: 'B?' }, { id: 'c', text: 'C' }, { id: 'e', text: 'end' }])
    expect(onto(was, { ...was, body: [was.body[2]!, was.body[0]!, was.body[1]!] }, { ...was, body: [{ id: 'a', text: 'A' }, { id: 'x', text: 'after a' }, { id: 'b', text: 'B?' }, { id: 'c', text: 'C' }] })!.body.map((one) => one.id)).toEqual(['c', 'a', 'x', 'b'])
    expect(onto(was, { ...was, body: was.body.slice(1) }, ann)!.body.map((one) => one.id)).toEqual(['n', 'b', 'c'])
    expect(stands({ at: 1, a: 1, b: 1 }, { at: 2, a: 2, b: 1 }, { at: 9, a: 2, b: 5 })).toBe(true); expect(stands({ a: 1 }, { a: 2 }, { a: 3 })).toBe(false)
  })
})

describe('a connection that goes', () => {
  it('keeps every edit on the page and sends them in order when it is back', async () => {
    const page = new EventTarget(); vi.stubGlobal('window', page)
    const inner = memorySource(), sent: string[] = []; let off = false
    const box = await Box.open({ ...inner, read: () => inner.read(), write: async (step) => { if (off) throw new Away('no signal'); sent.push(...step.map((one) => one.item)); return inner.write(step) } }, () => sample())
    sent.length = 0; off = true
    setValue(box, box.one('row', 't1')!, 'name', 'On the train'); setValue(box, box.one('row', 't2')!, 'name', 'Still on it'); await wait()
    expect(box.saving).toEqual({ state: 'waiting', many: 2 }); expect(box.one('row', 't1')!.values.name).toBe('On the train'); expect(sent).toEqual([])
    off = false; page.dispatchEvent(new Event('online')); await wait(); vi.unstubAllGlobals()
    expect(sent).toEqual(['t1', 't2']); expect(box.saving).toEqual({ state: 'saved' }); expect((await inner.read()).row!.find((one) => one.id === 't2')!.values.name).toBe('Still on it')
  })
  it('takes only the refused letters out of a word typed in one go', async () => {
    const inner = memorySource(); let no = false
    const box = await Box.open({ ...inner, read: () => inner.read(), write: async (step) => { if (no) throw new Error('No'); return inner.write(step) } }, () => sample()), was = box.one('doc', 'plan')!.title
    box.patch('doc', 'plan', { title: 'P' }); await wait(); no = true; box.patch('doc', 'plan', { title: 'Pl' }); await wait()
    expect(box.one('doc', 'plan')!.title).toBe('P'); no = false; expect(box.undo()).toBe('done'); expect(box.one('doc', 'plan')!.title).toBe(was); expect(box.undo()).toBeNull()
  })
})

describe('what people type and paste', () => {
  it('reads a number the way its writer writes it', () => {
    for (const [text, n] of [['1,234.56', 1234.56], ['1.234,56', 1234.56], ['1 234', 1234], ['1.234.567', 1234567], ['250.000 ₫', 250], ['1,234', 1234], ['0.125', .125], ['12.5', 12.5], ['(12)', -12], ['−5', -5], ['-$3.50', -3.5], ['$ 1,000', 1000], ['12.', 12]] as const) expect(readNumber(text, 'en-GB'), text).toBe(n)
    expect(readNumber('250.000 ₫', 'vi-VN')).toBe(250000); expect(readNumber('1,234', 'vi-VN')).toBe(1.234); expect(readNumber('0,125', 'vi-VN')).toBe(.125); expect(readNumber('soon', 'en-GB')).toBeNaN(); expect(readNumber('', 'en-GB')).toBeNaN()
  })
  it('knows which of 12/23 is the month from the days beside it, and refuses a day that is not there', () => {
    expect(orderOf(['01/02/2026', '12/23/2026'])).toBe('mdy'); expect(orderOf(['01/02/2026', '23/12/2026'])).toBe('dmy')
    expect(readDay('12/23/2026')).toBe('2026-12-23'); expect(readDay('01/02/2026', 'mdy')).toBe('2026-01-02'); expect(readDay('01/02/2026', 'dmy')).toBe('2026-02-01'); expect(readDay('31/02/2026')).toBeUndefined(); expect(readDay('2026-12-05')).toBe('2026-12-05'); expect(readDay('soon')).toBeUndefined()
  })
  it('guesses kinds without spoiling postcodes', () => { expect(guess(['1.234,5', '12'])).toBe('number'); expect(guess(['00123', '04109', '10115'])).toBe('text'); expect(guess(['1 200', '900'])).toBe('number'); expect(guess(['192.0.2.1'])).toBe('text') })
  it('reads sheets with quotes, marks inside them, old line ends and one stray inch', () => {
    expect(cellsOf('\uFEFF"Name, full";Price\r"Screw; long";3\r')).toEqual([['Name, full', 'Price'], ['Screw; long', '3']])
    expect(cellsOf('Part,Size\nPipe,"2"" wide"\nBolt,"3 inch\nNut,1')).toEqual([['Part', 'Size'], ['Pipe', '2" wide'], ['Bolt', '"3 inch'], ['Nut', '1']])
  })
  it('means the one that is written just so, and nobody when two would do', async () => {
    const box = await Box.open(memorySource(), () => sample()), field = { id: 'f', name: 'For', type: 'choice' as const, options: [{ id: 'a', label: 'Hoa', tone: 'ok' as const }, { id: 'b', label: 'Hoá', tone: 'ok' as const }] }
    expect(readAs(box, field, 'hoá')).toBe('b'); expect(readAs(box, field, 'Hoa')).toBe('a'); expect(readAs(box, { ...field, options: [{ id: 'b', label: 'Hoá', tone: 'ok' }] }, 'hoa')).toBe('b'); expect(readAs(box, field, 'Hỏa')).toBeUndefined(); expect(readAs(box, { id: 'n', name: 'N', type: 'number' }, 'lots')).toBeUndefined()
  })
  it('brings an American sheet in and takes it out again', async () => {
    const box = await Box.open(memorySource(), () => sample()), table = bring(box, 'Sheet', 'Name,Day,Paid\nOne,01/02/2026,"$1,200.50"\nTwo,12/23/2026,$3')!, rows = box.all('row').filter((one) => one.table === table.id), [, day, paid] = table.fields
    expect(rows.map((row) => [row.values[day!.id], row.values[paid!.id]])).toEqual([['2026-01-02', 1200.5], ['2026-12-23', 3]]); expect(takeOut(box, table, rows).split('\r\n')[1]).toBe('One,2026-01-02,1200.5')
  })
  it('sorts Room 2 before Room 10, and what is empty last both ways', async () => {
    const box = await Box.open(memorySource(), () => sample()), table = bring(box, 'Rooms', 'Name,Seats\nRoom 10,4\nRoom 2,\nRoom 1,9')!, by = (field: number, down = false) => rowsOf(box, table, { ...table.views[0]!, sort: [{ field: table.fields[field]!.id, down }] } as View, box.all('row')).map((row) => row.values[table.fields[0]!.id])
    expect(by(0)).toEqual(['Room 1', 'Room 2', 'Room 10']); expect(by(1)).toEqual(['Room 10', 'Room 1', 'Room 2']); expect(by(1, true)).toEqual(['Room 1', 'Room 10', 'Room 2']); expect(makeRow(box, table).order).toBe(4)
  })
})
