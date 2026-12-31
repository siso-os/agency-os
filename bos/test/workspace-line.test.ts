// Who answers to whom: whose yes it takes, what the store refuses, what somebody who leaves hands on, and the page only two people see.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Bill, type House, type Leave, type Person, type Row } from '../workspace/src/base/model.ts'
import { makeList } from '../workspace/src/checks/rounds.ts'
import { live, makeDoc } from '../workspace/src/docs/pages.ts'
import { textOf } from '../workspace/src/docs/write.ts'
import { above, answers, below, isLast, lineOf, may, mayAnswerFor, payOf, stops, under } from '../workspace/src/base/line.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { handOver, heapsOf } from '../workspace/src/people/leaving.ts'
import { pulseOf } from '../workspace/src/people/pulse.ts'
import { isDue, nextPart, openTalk, talkOf } from '../workspace/src/people/talks.ts'
import { draw, openFirst, step } from '../workspace/src/people/chart.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { crowd } from './crowd.ts'
import { bare } from '../workspace/src/bare.ts'
import { makeRow } from '../workspace/src/fields/values.ts'

beforeAll(async () => { await bringAsks() })

beforeEach(() => setLocale('en'))
const DAY = 86_400_000, day = (days: number) => { const at = new Date(Date.now() + days * DAY); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}` }
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id} Moss`, role: '', team: '', email: '', access: 'member', ...part })
/** me (owner) → priya → leo, linh → kit; me → tom → amara; scout works for leo. */
const LINE = [person('priya', { boss: 'me' }), person('tom', { boss: 'me' }), person('leo', { boss: 'priya' }), person('linh', { boss: 'priya' }), person('kit', { boss: 'linh' }), person('amara', { boss: 'tom' }), person('scout', { agent: true, boss: 'leo' })]
const held = (people: Person[], house: Partial<House> = {}) => { const start = bare({ name: 'Test', ...house }); return { ...start, person: [...start.person!, ...people] } }
const open = (people = LINE, house: Partial<House> = {}) => new Box(memorySource(held(people, house)), held(people, house))
const ids = (list: { id: string }[]) => list.map((one) => one.id)
const settled = async () => { for (let n = 0; n < 5; n++) await new Promise((done) => setTimeout(done)) }
const euro = (cents: number) => ({ pay: cents, in: 'EUR' })
const leave = (who: string, part: Partial<Leave> = {}): Leave => ({ id: newId(), who, from: day(0), until: day(2), kind: 'holiday', state: 'yes', at: 1, ...part })

describe('the line', () => {
  it('goes up nearest first, and down level by level', () => {
    const box = open()
    expect(ids(above(box, 'kit'))).toEqual(['linh', 'priya', 'me']); expect(ids(below(box, 'me'))).toEqual(['priya', 'tom', 'leo', 'linh', 'amara', 'scout', 'kit']); expect(ids(below(box, 'kit'))).toEqual([])
  })
  it('a circle, somebody under themselves and a boss who is not there are found, and stop nothing', () => {
    const box = open([person('a', { boss: 'b' }), person('b', { boss: 'c' }), person('c', { boss: 'a' }), person('tail', { boss: 'a' }), person('own', { boss: 'own' }), person('lost', { boss: 'nobody' })]), line = lineOf(box.all('person'))
    expect([...line.loops].sort()).toEqual(['a', 'b', 'c', 'own']); expect([...line.gaps]).toEqual(['lost'])
    expect(ids(above(box, 'tail'))).toEqual(['a']); for (const one of ['a', 'own', 'lost']) { expect(above(box, one)).toEqual([]); expect(answers(box, one, 'off')).toEqual(['me']) }
  })
  it('goes past somebody who left, to whoever was above them', () => {
    const box = open(LINE.map((one) => (one.id === 'linh' ? { ...one, left: 1 } : one)))
    expect(ids(above(box, 'kit'))).toEqual(['priya', 'me']); expect(ids(under(box, 'priya'))).toEqual(['leo', 'kit'])
  })
  it('grows with the people, not with their square: ten times as many take nothing like a hundred times as long', () => {
    const tree = (size: number) => [person('p0', { access: 'owner' }), ...Array.from({ length: size - 1 }, (_, n) => person(`p${n + 1}`, { boss: `p${Math.floor(n / 6)}` }))]
    const ring = (size: number) => Array.from({ length: size }, (_, n) => person(`c${n}`, { boss: `c${(n + 1) % size}` }))
    // The quickest of a few goes, each size in the same run: a busy machine slows both.
    const quickest = (people: Person[]) => Math.min(...Array.from({ length: 7 }, () => { const start = performance.now(); lineOf(people); return performance.now() - start }))
    expect(lineOf(tree(5000)).boss.size).toBe(4999); expect(lineOf(ring(5000)).loops.size).toBe(5000)
    for (const make of [tree, ring]) expect(quickest(make(5000)) / Math.max(quickest(make(500)), 0.05)).toBeLessThan(50)
  })
})
describe('whose yes it takes', () => {
  it('the nearest boss; an owner their own; without any boss every owner, as before there was a line', () => {
    const box = open(); expect(answers(box, 'kit', 'off')).toEqual(['linh']); expect(answers(box, 'scout', 'deed')).toEqual(['leo']); expect(answers(box, 'me', 'off')).toEqual(['me'])
    const old = open([person('leo'), person('ana', { access: 'owner' })]); expect(answers(old, 'leo', 'week')).toEqual(['me', 'ana']); expect(mayAnswerFor(old, 'leo', 'leo', 'week')).toBe(false)
  })
  it('who covers for somebody away, until their days are over; further up when that one is away too', () => {
    const away = (cover?: string, until = day(2)) => open(LINE.map((one) => (one.id === 'linh' ? { ...one, away: { until, cover } } : one)))
    expect(answers(away('leo'), 'kit', 'off')).toEqual(['leo']); expect(answers(away(), 'kit', 'off')).toEqual(['priya']); expect(answers(away('leo', day(-1)), 'kit', 'off')).toEqual(['linh'])
    const both = away('leo'); both.put('leave', leave('leo')); expect(answers(both, 'kit', 'off')).toEqual(['priya'])
    const asked = open(); asked.put('leave', leave('linh', { state: 'asked' })); expect(answers(asked, 'kit', 'off')).toEqual(['linh'])
  })
  it('never yourself: covering for your own boss does not make you the one who says yes to you', () => {
    const box = open(LINE.map((one) => (one.id === 'linh' ? { ...one, away: { until: day(2), cover: 'kit' } } : one)))
    expect(answers(box, 'kit', 'off')).toEqual(['priya']); expect(mayAnswerFor(box, 'kit', 'kit', 'off')).toBe(false)
  })
  it('up to an amount a manager; over it, and in any other money, an owner', () => {
    const box = open(LINE, { currency: 'EUR', upTo: 100_000 })
    expect(answers(box, 'leo', euro(100_000))).toEqual(['priya']); expect(answers(box, 'leo', euro(100_001))).toEqual(['me']); expect(answers(box, 'leo', { pay: 1, in: 'USD' })).toEqual(['me']); expect(answers(open(), 'leo', euro(1))).toEqual(['me'])
    expect([mayAnswerFor(box, 'priya', 'kit', euro(5)), mayAnswerFor(box, 'tom', 'kit', euro(5)), mayAnswerFor(box, 'priya', 'kit', euro(200_000))]).toEqual([true, false, false])
  })
  it('an owner in the end, also when every owner is away', () => {
    const box = open(); box.put('leave', leave('me')); expect(answers(box, 'priya', 'off')).toEqual(['me'])
    box.put('leave', leave('me', { cover: 'tom' })); expect(answers(box, 'priya', 'off')).toEqual(['tom'])
  })
})
describe('what the store itself refuses', () => {
  const tries = async (box: Box, run: () => void) => { run(); await settled(); return box.saving.state === 'refused' ? box.saving.why : 'kept' }
  it('the last owner: made less, let go or taken out', async () => {
    for (const run of [(box: Box) => box.patch('person', 'me', { access: 'member' }), (box: Box) => box.patch('person', 'me', { left: 1 }), (box: Box) => box.drop('person', 'me')]) {
      const box = open(); expect(isLast(box, 'me')).toBe(true); expect(await tries(box, () => run(box))).toBe('There has to be an owner. Make somebody else one first.'); expect(box.one('person', 'me')).toMatchObject({ access: 'owner' }); expect(box.one('person', 'me')!.left).toBeUndefined()
    }
  })
  it('two owners who each step down at the same moment: the second one stays', async () => {
    const people = [person('ana', { access: 'owner' })], source = memorySource(held(people)), [one, two] = [new Box(source, held(people)), new Box(source, held(people))]; two.me = 'ana'
    one.patch('person', 'me', { access: 'member' }); two.patch('person', 'ana', { access: 'member' }); await settled()
    expect([one.saving.state, two.saving.state]).toEqual(['saved', 'refused']); expect((await source.read()).person!.filter((each) => each.access === 'owner').map((each) => each.id)).toEqual(['ana'])
  })
  it('two people who move two bosses at once so that it would close a circle', async () => {
    const source = memorySource(held(LINE)), [one, two] = [new Box(source, held(LINE)), new Box(source, held(LINE))]
    one.patch('person', 'priya', { boss: 'tom' }); two.patch('person', 'tom', { boss: 'priya' }); await settled()
    expect([one.saving.state, two.saving.state]).toEqual(['saved', 'refused'])
    const same = new Box(source, await source.read() as never); same.patch('person', 'leo', { boss: 'tom' }); same.patch('person', 'leo', { boss: 'me' }); await settled(); expect((await source.read()).person!.find((each) => each.id === 'leo')!.boss).toBe('me')
  })
  it('access set by anybody but an owner, a boss set from outside the line, and a yes that is not theirs', async () => {
    const as = (me: string) => { const box = open(); box.put('leave', { ...leave('kit'), id: 'l', state: 'asked' }); box.me = me; return box }
    const tom = as('tom'), priya = as('priya'), kit = as('kit')
    expect(await tries(tom, () => tom.patch('person', 'amara', { access: 'owner' }))).toBe('Only an owner can do that.')
    expect(await tries(tom, () => tom.patch('person', 'leo', { boss: 'tom' }))).toContain('somebody above them')
    expect(await tries(kit, () => kit.patch('leave', 'l', { state: 'yes' }))).toBe('That is not yours to say yes to.')
    expect(await tries(priya, () => { priya.patch('leave', 'l', { state: 'yes' }); priya.patch('person', 'kit', { boss: 'leo' }) })).toBe('kept')
    expect(await tries(kit, () => kit.patch('person', 'kit', { role: 'Baker' }))).toBe('kept')
  })
  it('says why before anybody lets go', () => {
    const box = open(); expect(['leo', 'priya', 'nobody', 'kit'].map((boss) => stops(box, 'me', 'priya', boss))).toEqual(['loop', 'self', 'gone', 'loop']); expect(stops(box, 'me', 'priya', 'tom')).toBeUndefined()
    expect(stops(box, 'tom', 'kit', 'tom')).toBe('rights'); expect(stops(box, 'priya', 'kit', 'leo')).toBeUndefined(); expect(stops(box, 'priya', 'kit', 'tom')).toBe('rights')
    expect([may(box, 'me', 'leave', 'me'), may(box, 'priya', 'leave', 'kit'), may(box, 'tom', 'leave', 'kit'), may(box, 'priya', 'switch', 'scout'), may(box, 'priya', 'limits', 'scout'), may(box, 'me', 'access', 'tom')]).toEqual([false, true, false, true, false, true])
  })
})
describe('somebody leaves', () => {
  it('everything open goes to whom it is given, what is done stays, and one undo brings it all back', () => {
    const box = open(), table = box.one('table', 'tasks')!, state = table.fields.find((one) => one.type === 'choice')!.id, todo = makeRow(box, table, { name: 'Order flour', who: ['linh', 'leo'] }), done = makeRow(box, table, { name: 'Done long ago', who: ['linh'], [state]: 'done' })
    const page = makeDoc(box, { title: 'Recipes', by: 'linh' }), list = makeList(box, { name: 'Close up', steps: [], who: ['linh'] }), room = box.put('room', { id: 'r', kind: 'room', name: 'Kitchen', people: ['linh', 'me'], order: 1, read: {} })
    box.patch('person', 'tom', { away: { until: day(3), cover: 'linh' } }); box.put('leave', { ...leave('linh'), id: 'asked', state: 'asked' }); box.put('shift', { id: 'on', who: 'linh', start: Date.now() - 1000 })
    expect(heapsOf(box, 'linh').map((one) => [one.id, one.items.length])).toEqual([['people', 1], ['rows tasks', 1], ['lists', 1], ['pages', 1], ['rooms', 1]])
    handOver(box, 'linh', { people: 'leo', 'rows tasks': 'leo', lists: 'priya', pages: 'priya' })
    expect(ids(above(box, 'kit'))[0]).toBe('leo'); expect([box.one('row', todo.id)!.values.who, box.one('row', done.id)!.values.who]).toEqual([['leo'], ['linh']])
    expect([box.one('list', list.id)!.who, box.one('doc', page.id)!.keeper, box.one('doc', page.id)!.by, box.one('room', room.id)!.people]).toEqual([['priya'], 'priya', 'linh', ['me']])
    expect([box.one('person', 'linh')!.left! > 0, box.one('person', 'tom')!.away!.cover, box.one('leave', 'asked'), box.one('shift', 'on')!.end! > 0]).toEqual([true, undefined, undefined, true]); expect(heapsOf(box, 'linh')).toEqual([])
    box.undo(); expect(box.one('person', 'linh')!.left).toBeUndefined(); expect([ids(above(box, 'kit'))[0], box.one('row', todo.id)!.values.who, box.one('list', list.id)!.who]).toEqual(['linh', ['linh', 'leo'], ['linh']])
  })
})
describe('one to one', () => {
  it('is there for the two of them, and for nobody else: not in a list, not in a search, not for an owner', () => {
    const box = open(); box.me = 'priya'; const doc = openTalk(box, 'leo', 'en'), inside = makeDoc(box, { title: 'Notes', parent: doc.id }); box.put('remark', { id: 'x', on: { of: 'doc', id: doc.id }, by: 'priya', at: 1, words: 'Only us' })
    const sees = (me: string) => { box.me = me; return [ids(live(box.all('doc'))).filter((id) => id === doc.id || id === inside.id).length, !!box.one('doc', doc.id), box.all('list').length, box.all('round').length, !!box.one('remark', 'x')] }
    expect([sees('priya'), sees('leo')]).toEqual([[2, true, 1, 1, true], [2, true, 1, 1, true]]); expect([sees('me'), sees('tom')]).toEqual([[0, false, 0, 0, false], [0, false, 0, 0, false]])
    box.me = 'leo'; expect(talkOf(box, 'priya')?.doc.id).toBe(doc.id); expect(openTalk(box, 'priya', 'en').id).toBe(doc.id); expect(box.one('doc', inside.id)!.only).toEqual(['priya', 'leo'])
  })
  it('comes round after two weeks: promises and open questions move to the top, what is done stays below', () => {
    const box = open(), doc = openTalk(box, 'priya', 'en'), { list } = talkOf(box, 'priya')!, tick = (id: string, words: string, checked: boolean) => ({ id, type: 'checkListItem', props: { checked }, content: [{ type: 'text', text: words }] })
    expect([isDue(box, list), isDue(box, list, Date.now() + 13 * DAY), isDue(box, list, Date.now() + 15 * DAY)]).toEqual([false, false, true])
    const at = (words: string) => (box.one('doc', doc.id)!.body as { content: unknown }[]).findIndex((one) => JSON.stringify(one).includes(words)), body = [...box.one('doc', doc.id)!.body]
    body.splice(at('To talk about'), 0, tick('p1', 'Raise from May', false), tick('p2', 'Buy the oven', true)); body.push(tick('q1', 'Who opens on Sunday?', false)); box.patch('doc', doc.id, { body })
    openTalk(box, 'priya', 'en', Date.now() + 15 * DAY); const words = textOf(box.one('doc', doc.id)!.body), order = ['Promised', 'Raise from May', 'To talk about', 'Who opens on Sunday?', 'Buy the oven'].map((one) => words.indexOf(one))
    expect(order).toEqual([...order].sort((a, z) => a - z)); expect(words.split('Raise from May')).toHaveLength(2); expect(words.split('What went well?')).toHaveLength(2)
  })
  it('a page somebody emptied begins again', () => { expect(textOf(nextPart([], 'Monday', 'vi'))).toContain('Đã hứa') })
})
it('how somebody is doing: the clock, what is late, the hours of this week', () => {
  const box = open(), had = box.one('table', 'tasks')!, table = box.put('table', { ...had, fields: had.fields.map((one) => (one.id === 'due' ? { ...one, due: true } : one)) }), now = Date.now(); makeRow(box, table, { name: 'Old', who: ['leo'], due: day(-3) }); makeRow(box, table, { name: 'Soon', who: ['leo'], due: day(3) })
  box.put('shift', { id: 's', who: 'leo', start: now - 60_000 }); box.put('leave', leave('kit'))
  const all = pulseOf(box.all('person'), { tables: box.all('table'), rows: box.all('row'), shifts: box.all('shift'), leaves: box.all('leave') }, now)
  expect([all.get('leo')!.is, all.get('leo')!.late.map((row: Row) => row.values.name), all.get('kit')!.is, all.get('linh')!.is]).toEqual(['on', ['Old'], 'away', 'free'])
})
it('a bill asks for its whole sum', () => { expect(payOf({ way: 'out', currency: 'EUR', lines: [{ id: 'l', words: 'Oven', count: 2, price: 500 }], tax: '0' } as unknown as Bill)).toEqual({ pay: 1000, in: 'EUR' }) })
describe('the drawing', () => {
  const people = crowd({ person: [person('me', { access: 'owner' })] }, 300).person!
  it('stands three hundred people without one over another, and begins with as many as can be read', () => {
    const all = draw(people, new Set(people.map((one) => one.id))), first = draw(people, openFirst(people)); expect(all.spots).toHaveLength(300); expect(first.spots.length).toBeLessThan(50)
    for (const { spots } of [all, first]) spots.forEach((one, n) => { for (const other of spots.slice(n + 1)) expect(one.x < other.x + other.w && other.x < one.x + one.w && one.y < other.y + other.h && other.y < one.y + one.h, `${one.id} over ${other.id}`).toBe(false) })
  })
  it('leaves nobody out: a circle, a gap and those without a boss stand aside, who left and guests do not', () => {
    const odd = [person('me', { access: 'owner' }), person('a', { boss: 'b' }), person('b', { boss: 'a' }), person('c', { boss: 'a' }), person('lost', { boss: 'gone' }), person('left', { left: 1 }), person('guest', { access: 'guest' })]
    expect(ids(draw(odd, openFirst(odd)).spots).sort()).toEqual(['a', 'b', 'c', 'lost', 'me'])
  })
  it('is walked with the arrows', () => { const all = [person('me', { access: 'owner' }), ...LINE]; expect([step(all, 'leo', 'up'), step(all, 'priya', 'down'), step(all, 'leo', 'right'), step(all, 'priya', 'right'), step(all, 'me', 'up')]).toEqual(['priya', 'leo', 'linh', 'tom', undefined]) })
})
describe('money that goes out', () => {
  it('waits for the one above, then for whoever wrote it down to pay it', () => {
    const box = open(LINE, { currency: 'EUR', upTo: 100_000 }), bill: Bill = { id: 'b', way: 'out', number: '', who: 'Van hire', lines: [{ id: 'l', words: 'Van', count: 1, price: 5000 }], tax: '0', currency: 'EUR', sent: day(-1), due: day(1), state: 'sent', by: 'leo', at: 1 }, asks = (me: string) => { box.me = me; return modulesFor('en').find((one) => one.id === 'money')!.asks!(box) }
    box.put('bill', bill); expect([asks('priya')[0]?.yes?.label, asks('me').length, asks('leo').length]).toEqual(['Yes', 0, 0])
    asks('priya')[0]!.yes!.run(); expect([asks('priya').length, asks('leo')[0]?.title, asks('leo')[0]?.yes]).toEqual([0, 'Pay Van hire €50', undefined]); expect(box.one('bill', 'b')!.yes!.by).toBe('priya')
  })
  it('is never changed underneath a yes, nor under the customer it was sent to', () => {
    const box = open(LINE, { currency: 'EUR', upTo: 100_000 }), sent = { id: 'b', way: 'out', number: '', who: 'Van hire', lines: [{ id: 'l', words: 'Van', count: 1, price: 5000 }], tax: '0', currency: 'EUR', sent: day(-1), due: day(1), state: 'sent', by: 'leo', at: 1 } as Bill, yes = { by: 'priya', at: 2 }, agreed = { ...sent, yes }
    const may = (by: string, was: Bill | null, now: Bill) => refused(box, [{ id: 'x', of: 'bill', item: 'b', by, at: 3, was, now }]), more = [{ id: 'l', words: 'Van', count: 1, price: 900_000 }]
    expect(may('leo', agreed, { ...agreed, lines: more })).toMatch(/stays as it was sent/); expect(may('me', { ...sent, way: 'in' }, { ...sent, way: 'in', who: 'Somebody else' })).toMatch(/stays as it was sent/)
    // What it says is one thing, how far it is another; and a draft that is sent takes no yes along from before.
    expect(may('leo', agreed, { ...agreed, state: 'paid', paid: day(0) })).toBeUndefined(); expect(may('leo', agreed, { ...agreed, row: 'van' })).toBeUndefined(); expect(may('leo', sent, { ...sent, state: 'draft' })).toBeUndefined()
    expect(may('leo', agreed, { ...agreed, state: 'draft', lines: more })).toMatch(/stays as it was sent/); expect(may('priya', { ...sent, state: 'draft' }, { ...agreed, state: 'draft' })).toMatch(/stays as it was sent/); expect(may('leo', { ...sent, state: 'draft' }, { ...sent, lines: more })).toBeUndefined()
    expect(may('leo', agreed, { ...agreed, yes: { by: 'leo', at: 9 } })).toMatch(/not yours/)
  })
})
