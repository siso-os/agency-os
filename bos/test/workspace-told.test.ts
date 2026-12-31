// origin: siso build. A deed in words, in both languages, and a page's before and after line by line.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Deed, Kind } from '../workspace/src/base/model.ts'
import { takeBack } from '../workspace/src/hands/answer.ts'
import { fieldsChanged, linesOf, runsOf } from '../workspace/src/hands/lines.ts'
import { EN, VI, deedSays, heapsOf, piecesOf, undoesThree } from '../workspace/src/hands/told.ts'
import { sample } from '../workspace/src/sample.ts'

const open = () => { const box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; return box }
const change = (of: Kind, now: unknown, was: unknown = null): Change => ({ id: Math.random().toString(36), of, item: ((now ?? was) as { id: string }).id, now: now as Change['now'], was: was as Change['was'], by: 'scout', at: Date.now() })
const says = (box: Box, changes: Change[], lang: 'en' | 'vi' = 'en', todo = false) => piecesOf(box, changes, lang, todo).map((one) => one.words).join('')

describe('a deed in words', () => {
  it('has every sentence in both languages, with the same names in it', () => {
    expect(Object.keys(VI).sort()).toEqual(Object.keys(EN).sort())
    for (const key of Object.keys(EN)) { const [done, todo] = EN[key]!.split('|'), [viet] = VI[key]!.split('|'), names = (said = '') => (said.match(/\{\w+\}/g) ?? []).sort().join(); expect(names(todo ?? done), key).toBe(names(done)); expect(names(viet), key).toBe(names(done)) }
  })
  it('says one thing by its name and several by where they are', () => {
    const box = open(), [one, two] = box.all('row').filter((row) => row.table === 'tasks'), other = { ...one!, values: { ...one!.values, state: 'done' } }, also = { ...two!, values: { ...two!.values, state: 'done' } }
    expect(says(box, [change('row', other, one)])).toBe('Changed Read the Vietnamese pages')
    expect(says(box, [change('row', other, one)], 'en', true)).toBe('Change Read the Vietnamese pages')
    expect(says(box, [change('row', other, one), change('row', also, two)])).toBe('Changed 2 rows in Tasks')
    expect(says(box, [change('row', other, one)], 'vi')).toBe('Đã sửa Read the Vietnamese pages')
    expect(says(box, [change('row', other, one)], 'vi', true)).toBe('Sửa Read the Vietnamese pages')
  })
  it('tells the bin as taken away, and a bill by what became of it', () => {
    const box = open(), row = box.one('row', 't1')!, bill = box.one('bill', 'b6')!
    expect(says(box, [change('row', { ...row, bin: 5 }, row)])).toBe('Took Read the Vietnamese pages out of Tasks')
    expect(says(box, [change('bill', { ...bill, state: 'sent' }, bill)], 'en', true)).toBe('Send Cedar & Pine its invoice')
    expect(says(box, [change('bill', { ...bill, state: 'paid' }, bill)])).toBe('Marked Cedar & Pine as paid')
    expect(heapsOf(box, [change('row', { ...row, bin: 5 }, row)])[0]!.reach).toBe('delete')
  })
  it('puts the biggest part first and counts the rest', () => { const box = open(), rows = box.all('row').filter((row) => row.table === 'tasks').slice(0, 3), doc = box.one('doc', 'plan')!; expect(says(box, [change('doc', doc), ...rows.map((row) => change('row', row))])).toBe('Added 3 rows to Tasks and 1 more') })
  it('never leaves a gap for a name, whatever was changed', () => { const box = open(); for (const deed of box.all('deed')) for (const lang of ['en', 'vi'] as const) expect(deedSays(box, deed, lang)).not.toMatch(/[{}]|undefined| {2}/) })
  it('names only the fields that are not what they were', () => { const box = open(), row = box.one('row', 't1')!; expect(fieldsChanged(box, change('row', { ...row, values: { ...row.values, state: 'done', hours: 3 } }, row)).map(({ field }) => field.id).sort()).toEqual(['hours', 'state']) })
})
describe('deeds in a row', () => {
  it('are one line when they are one piece of work, and never when they wait for a yes', () => {
    const box = open(), rows = box.all('row').filter((row) => row.table === 'tasks').slice(0, 4), at = Date.now(), deed = (n: number, part: Partial<Deed> = {}): Deed => ({ id: `x${n}`, by: 'scout', at: at - n * 60_000, tool: 'put_rows', state: 'done', told: '', changes: [change('row', { ...rows[n % 4]!, order: 99 }, rows[n % 4])], ...part })
    expect(runsOf(box, [deed(0), deed(1), deed(2)]).map((run) => run.length)).toEqual([3])
    expect(runsOf(box, [deed(0), deed(1, { by: 'quill' }), deed(2)]).map((run) => run.length)).toEqual([1, 1, 1])
    expect(runsOf(box, [deed(0), deed(40)]).map((run) => run.length)).toEqual([1, 1])
    expect(runsOf(box, [deed(0, { state: 'asks' }), deed(1, { state: 'asks' })]).map((run) => run.length)).toEqual([1, 1])
  })
})
describe('something undone that wrote payments of its own', () => {
  const pay = (id: string, more: object) => ({ id, dir: 'back', way: 'other', for: 'part', amount: 8000, currency: 'USD', by: 'ines', at: 1, ...more })
  const bill = (id: string, state: string, more: object = {}) => ({ id, number: id, way: 'in', who: 'Alpha Dealer', currency: 'USD', state, sent: '2026-12-01', lines: [], by: 'ines', at: 1, ...more })
  const three = (state: string) => ({ id: 't', number: 'T-1', customerRow: 'a', customerName: 'Alpha Dealer', supplierRow: 'b', supplierName: 'Gamma Maker', cents: 8000, currency: 'USD', why: 'Memo', state, steps: [], settled: { payments: ['p1'], bill: 'credit' }, by: 'ines', at: 1 })
  const undo = () => [change('payment', pay('r1', { turns: 'p1', order: 'oA' })), change('bill', bill('inv', 'sent', { order: 'oA' }), bill('inv', 'paid', { order: 'oA' })), change('bill', bill('credit', 'void'), bill('credit', 'sent')), change('triOffset', three('undone'), three('done'))]
  it('says a set-off by its two names, and nothing of money given back', () => {
    const box = open(); expect(says(box, undo(), 'en', true)).toBe('Undo the set-off Alpha Dealer ↔ Gamma Maker'); expect(says(box, undo())).toBe('Undid the set-off Alpha Dealer ↔ Gamma Maker')
    expect(says(box, undo(), 'vi', true)).toBe('Huỷ cấn trừ Alpha Dealer ↔ Gamma Maker'); expect(undoesThree(undo())).toBe(true)
  })
  it('never lets anything else hide behind it', () => {
    const box = open(), one = heapsOf(box, undo()).length
    for (const beside of [pay('out', { order: 'oA' }), pay('out', { turns: 'another', order: 'oA' })]) { const all = [...undo(), change('payment', beside)]; expect(heapsOf(box, all)).toHaveLength(one + 1); expect(says(box, all, 'en', true)).toContain('1 more'); expect(undoesThree(all)).toBe(false) }
    // Another invoice, one that is thrown away, and the payments of a set-off that stays as it is.
    for (const beside of [change('bill', bill('x', 'sent', { order: 'oB' }), bill('x', 'paid', { order: 'oB' })), change('bill', bill('inv2', 'void', { order: 'oA' }), bill('inv2', 'paid', { order: 'oA' }))]) expect(undoesThree([...undo(), beside])).toBe(false)
    expect(undoesThree([...undo().slice(0, 3), change('triOffset', three('done'), three('done'))])).toBe(false); expect(undoesThree([...undo().slice(0, 3), change('triOffset', three('undone'), three('undone'))])).toBe(false)
  })
  it('says an old thing that comes off again by its name', () => {
    const old = (state: string) => ({ id: 'o', order: 'oA', kind: 'k', kindName: 'Old phone', description: 'Old phone', cents: 3000, state, payment: 'p9', by: 'ines', at: 1 })
    expect(says(open(), [change('payment', pay('r9', { turns: 'p9', order: 'oA' })), change('tradeIn', old('undone'), old('received'))], 'en', true)).toBe('Take trade-in Old phone off')
  })
})
describe('a page line by line', () => {
  const show = (was: string, now: string) => linesOf(was, now).map((one) => `${one.how}${one.words}`)
  it('keeps what stayed, and says what went and what came', () => { expect(show('a\nb\nc', 'a\nx\nc')).toEqual([' a', '-b', '+x', ' c']); expect(show('a\nb', 'a\nb\nc')).toEqual([' a', ' b', '+c']); expect(show('', 'a')).toEqual(['+a']); expect(show('a', '')).toEqual(['-a']); expect(show('a\na', 'a')).toEqual([' a', '-a']) })
  it('puts back both pages from its lines, whatever they were', () => {
    let seed = 7
    const throwIt = (most: number) => { seed = (seed * 16807) % 2147483647; return seed % most }, page = () => Array.from({ length: throwIt(12) }, () => 'abcd'[throwIt(4)]).join('\n')
    for (let n = 0; n < 300; n++) { const was = page(), now = page(), lines = linesOf(was, now); expect(lines.filter((one) => one.how !== '+').map((one) => one.words).join('\n')).toBe(was); expect(lines.filter((one) => one.how !== '-').map((one) => one.words).join('\n')).toBe(now) }
  })
  it('is quick on two long pages with nothing in common', () => { const from = performance.now(), page = (word: string) => Array.from({ length: 4000 }, (_, n) => `${word} ${n}`).join('\n'); expect(linesOf(page('a'), page('b'))).toHaveLength(8000); expect(performance.now() - from).toBeLessThan(400) })
})
describe('the sample', () => {
  it('can take back everything its agents did, newest first', () => {
    const box = open(), done = box.all('deed').filter((one) => one.state === 'done').sort((a, z) => z.at - a.at)
    expect(done.length).toBeGreaterThan(30)
    expect(done.map((one) => takeBack(box, one)).filter((how) => how !== 'back')).toEqual([])
    expect(box.one('row', 'fjord')!.values.stage).toBe('talk')
  })
})
