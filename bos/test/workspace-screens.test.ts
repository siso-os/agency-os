// Screens from a sentence: what the words become, that they are said back as they were read, that writing on does not throw the page
// about, and who may see and change what stands there.
import { asksFor } from '../workspace/src/asks.ts'
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { iconFor } from '../workspace/src/base/icon-for.ts'
import { rowName } from '../workspace/src/base/links.ts'
import type { Change, Kind, Part, PartOf, Person, Screen } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { withScreens } from '../workspace/src/hands/screen.ts'
import { piecesOf } from '../workspace/src/hands/told.ts'
import { NOWHERE, trial } from '../workspace/src/hands/trial.ts'
import { mayWrite, sees, turnsSight } from '../workspace/src/server/sight.ts'
import { sample } from '../workspace/src/sample.ts'
import { beginsFor, byHand, dropScreen, keepScreen, layOut, nameOf } from '../workspace/src/screens/make.ts'
import { readPart, readScreen, stateOf, type Fresh } from '../workspace/src/screens/read.ts'
import { partsOf, saysPart, saysScreen } from '../workspace/src/screens/say.ts'
import { atTop, screensOf } from '../workspace/src/screens/who.ts'

const open = (lang: 'en' | 'vi' = 'en', me = 'ines') => { const box = new Box(NOWHERE, sample({ lang })); box.me = me; return box }
const is = (what: PartOf | undefined) => (!what ? 'nothing' : what.is === 'rows' ? `${what.table} ${what.as}${what.tests.length ? ` ${what.tests.length}` : ''}` : what.is === 'picked' || what.is === 'form' ? `${what.is} ${what.table}` : what.is === 'press' ? `press ${what.does.way}` : what.is === 'number' ? `number ${what.ask.of}${what.ask.figure ? ` ${what.ask.figure}` : ''}` : what.is)
const reads = (box: Box, said: string) => { const told = readScreen(box, said); return [told.name, ...told.bits.filter((one) => !one.name).map((one) => is(one.what))] }
const SAID = [
  'A screen for the front desk: who is on today, new companies, a button to add one',
  'a screen for the kitchen: new orders as tickets, who is on, a button that tells Lunch "Order up"',
  'I want a screen with my late tasks and what is on today',
  'Workshop: how many projects are stuck, stuck and doing projects as tickets, rooms and cars, chat in Pay and contracts',
  'my tasks, details, the chat in Website, the handbook',
  'a page for the owner: money in by month, unpaid invoices, total budget of projects by state, what waits for my yes',
  'deliveries as a board, late deliveries, how many deliveries a week, a button to add a delivery',
  'a screen for Hana: tasks for Hana, tasks due this week, unassigned tasks',
  'Opening checks, who is working, customers waiting, a button to clock in, a form for tasks',
  'projects over 20000 by person, projects not done as a timeline, high tasks',
  'something nice with sparkles on it', 'the wall', 'projects', 'a button to open the handbook, button: new project',
  'Màn hình cho bếp: đơn mới dạng phiếu, ai đang làm, nút thêm đơn',
]

describe('the two that stand in the made-up company', () => {
  it('are what their sentences make', () => {
    const box = open(), made = (id: string, says: string) => { const told = readScreen(box, says); for (const one of told.bits) expect(one.name || one.what, one.words).toBeTruthy(); layOut(box, `${id}-again`, told); return partsOf(box.all('part'), `${id}-again`).map(({ what, wide, tall }) => [what, wide, !!tall]) }, had = (id: string) => partsOf(box.all('part'), id).map(({ what, wide, tall }) => [what, wide, !!tall])
    expect(had('desk')).toEqual(made('desk', 'Reception: who is on, customers waiting, what is on today, new companies, details of the company, a button to add a company, a button that tells everybody "A visitor is here", a button to clock in'))
    expect(had('shop')).toEqual(made('shop', 'On the wall: how many projects are stuck, how many late tasks, money in by month, projects as a board, open tasks as tickets, who is on'))
  })
})
describe('what the words become', () => {
  it('what costs is added up, on the day it was paid; what is counted is counted; and "her" is whoever the screen is for', () => {
    const box = open(), ask = (said: string) => { const what = readPart(box, said).what; return what?.is === 'number' ? what.ask : undefined }
    expect(ask('spending by month')).toEqual({ of: 'table', table: 'spending', figure: 'sum', date: 'paid', step: 'month' }); expect(ask('how many spending a month')).toMatchObject({ date: 'paid' }); expect(ask('how many spending a month')!.figure).toBeUndefined()
    const told = readScreen(box, 'A screen for Hana: her tasks as tickets, how many late tasks'), rows = told.bits.find((one) => one.what?.is === 'rows')!.what as Extract<PartOf, { is: 'rows' }>; expect(told.who).toEqual(['hana']); expect(rows.tests).toContainEqual({ field: 'who', is: 'is', value: ['hana'] })
  })
  it('what a half-typed word was taken for is forgotten when the rest of it comes', () => {
    const box = open(), fresh: Fresh = new Map(), says = 'Desk: who is on, how many open projects, deliveries as a board, a button to add a delivery'; let last = readScreen(box, '', fresh)
    for (let n = 1; n <= says.length; n += 1) { last = readScreen(box, says.slice(0, n), fresh); for (const one of last.bits) if (one.fresh) fresh.set(one.fresh.name.toLowerCase(), one.fresh) }
    expect(last.bits.filter((one) => !one.name).map((one) => is(one.what))).toEqual(readScreen(box, says).bits.filter((one) => !one.name).map((one) => is(one.what)).map((one, n) => (n < 2 ? one : expect.any(String)))); expect(is(last.bits[2]!.what)).toBe('number table'); expect(new Set(last.bits.flatMap((one) => (one.fresh ? [one.fresh.name] : [])))).toEqual(new Set(['Deliveries']))
  })
  it('two lists and something small stand in thirds, not the small one alone under them', () => {
    const box = open(); layOut(box, 'thirds', readScreen(box, 'Desk: my tasks, new companies, customers waiting')); expect(partsOf(box.all('part'), 'thirds').map((one) => one.wide)).toEqual([4, 4, 4])
    layOut(box, 'more', readScreen(box, 'Desk: my tasks, new companies, customers waiting, who is on, what is on today')); expect(partsOf(box.all('part'), 'more').reduce((n, one) => n + one.wide, 0)).toBe(24)
  })
  it('a table that comes with a screen has a drawing that fits its name', () => {
    expect(['Dogs', 'Grooming', 'Vaccinations', 'Cargo bikes', 'Orders', 'Suppliers', 'Khách hàng', 'Hoá đơn', 'Things'].map((one) => iconFor(one).split(':')[0])).toEqual(['PawPrint', 'Scissors', 'Pill', 'Bike', 'PackageCheck', 'Truck', 'Handshake', 'Receipt', 'Table2'])
    expect(readPart(open(), 'dogs as a board').fresh?.icon).toBe('PawPrint:warn')
  })
  it('a row that is called by a row of another table is called by its name', () => {
    const box = open(), field = (id: string, type: string, to?: string) => ({ id, name: id, type, ...(to ? { to } : {}) }) as never, base = { icon: 'x:y', order: 80, by: 'ines', at: 1, views: [], one: 'one' }, row = (id: string, table: string, values: Record<string, unknown>) => box.put('row', { id, table, order: 1, by: 'ines', at: 1, made: 1, values } as never)
    box.put('table', { ...base, id: 'dogs', name: 'Dogs', fields: [field('name', 'text')] }); box.put('table', { ...base, id: 'visits', name: 'Visits', fields: [field('dog', 'link', 'dogs')] }); box.put('table', { ...base, id: 'round', name: 'Round', fields: [field('again', 'link', 'round')] })
    row('biscuit', 'dogs', { name: 'Biscuit' }); row('v1', 'visits', { dog: ['biscuit'] }); row('v2', 'visits', {}); row('r1', 'round', { again: ['r1'] }); expect([rowName(box, 'v1'), rowName(box, 'v2'), rowName(box, 'r1')]).toEqual(['Biscuit', '', ''])
  })
  it('knows a state said another way, a yes and a no, and one table by its last word', () => {
    const shop = open(), box = shop, field = (id: string, name: string, type: string, more = {}) => ({ id, name, type, ...more }) as never
    box.put('table', { id: 'fixes', name: 'Repairs', one: 'Repair', icon: 'Wrench:warn', order: 90, by: 'ines', at: 1, views: [], fields: [field('what', 'Repair', 'text'), field('state', 'State', 'choice', { options: [{ id: 'in', label: 'In', tone: 'info' }, { id: 'parts', label: 'Waiting for parts', tone: 'warn' }, { id: 'ready', label: 'Ready', tone: 'ok' }] })] })
    box.put('table', { id: 'parts', name: 'Parts', one: 'Part', icon: 'Package:action', order: 91, by: 'ines', at: 1, views: [], fields: [field('what', 'Part', 'text')] })
    box.put('table', { id: 'hires', name: 'Hires', one: 'Hire', icon: 'Key:ok', order: 92, by: 'ines', at: 1, views: [], fields: [field('what', 'Hire', 'text'), field('state', 'State', 'choice', { options: [{ id: 'out', label: 'Out', tone: 'warn' }, { id: 'back', label: 'Back', tone: 'ok' }] }), field('paid', 'Paid', 'check'), field('day', 'Day price', 'money'), field('all', 'Total', 'money')] })
    box.put('table', { id: 'cargo', name: 'Cargo bikes', one: 'Cargo bike', icon: 'Truck:info', order: 93, by: 'ines', at: 1, views: [], fields: [field('what', 'Bike', 'text')] })
    const part = (said: string) => readPart(box, said).what
    for (const said of ['how many wait for parts', 'how many repairs are waiting for parts']) expect(part(said), said).toMatchObject({ is: 'number', ask: { table: 'fixes', tests: [{ field: 'state', is: 'is', value: ['parts'] }] } })
    // Not paid means those that are back as well.
    for (const said of ['hires not paid', 'unpaid hires']) expect(part(said), said).toMatchObject({ is: 'rows', table: 'hires', tests: [{ field: 'paid', is: 'empty' }] })
    expect(part('paid hires')).toMatchObject({ is: 'rows', tests: expect.arrayContaining([{ field: 'paid', is: 'filled' }]) }); expect(part('how many hires are not paid')).toMatchObject({ is: 'number', ask: { tests: [{ field: 'paid', is: 'empty' }] } })
    expect(part('hire money by month')).toMatchObject({ is: 'number', ask: { figure: 'all', step: 'month' } }); expect(part('bikes')).toMatchObject({ is: 'rows', table: 'cargo' }); expect(part('who waits for an answer')).toEqual({ is: 'waits' }); expect(part('unpaid money')).toMatchObject({ ask: { of: 'money', figure: 'coming' } })
    // Said back, all of it reads as it was.
    for (const said of ['how many wait for parts', 'hires not paid', 'hire money by month', 'paid hires']) expect(part(saysPart(box, part(said)!, 'en')), said).toEqual(part(said))
    // A figure of something nobody knows makes no table.
    expect(readPart(box, 'how many giraffes')).toEqual({})
  })
  it('a button can tell everybody, and one that tells nobody we know is not taken for a table', () => {
    const box = open(), press = (said: string) => readPart(box, said)
    expect(press('a button that tells everybody "Lunch is here"').what).toEqual({ is: 'press', words: 'Lunch is here', does: { way: 'say', room: 'everyone', words: 'Lunch is here' } })
    expect(press('a button that tells the submarine "Dive"')).toEqual({})
  })
  it('finds the tables, the people, the figures and the buttons of this business', () => {
    const box = open()
    expect(reads(box, SAID[0]!)).toEqual(['Front desk', 'team', 'companies queue 1', 'press row'])
    expect(reads(box, 'Front desk: customers waiting, what is on today, who is on, a button to clock in')).toEqual(['Front desk', 'waits', 'today', 'team', 'press clock'])
    expect(reads(box, SAID[4]!)).toEqual(['', 'tasks queue 2', 'picked tasks', 'talk', 'page'])
    expect(reads(box, SAID[5]!)).toEqual(['Owner', 'number money in', 'number money coming', 'number table budget', 'asks'])
    expect(readScreen(box, 'a screen for Hana: tasks for Hana').who).toEqual(['hana'])
  })
  it('makes a table of a thing it was never told of, once, and leaves alone what it cannot read', () => {
    const box = open(), fresh: Fresh = new Map(), told = readScreen(box, SAID[6]!, fresh)
    expect([...fresh.values()].map((one) => [one.name, one.one])).toEqual([['Deliveries', 'Delivery']]); expect(new Set(told.bits.map((one) => (one.what as { table?: string; ask?: { table?: string }; does?: { table?: string } }).table ?? (one.what as { ask?: { table?: string } }).ask?.table ?? (one.what as { does?: { table?: string } }).does?.table)).size).toBe(1)
    expect(reads(box, 'something nice with sparkles on it').slice(1).every((one) => one === 'nothing')).toBe(true)
  })
  it.each(['en', 'vi'] as const)('says a part back in words that are read as the same part (%s)', (lang) => {
    const box = open(lang)
    for (const said of [...(lang === 'en' ? SAID : [SAID.at(-1)!]), ...beginsFor(box).map((one) => one.says)]) {
      const fresh: Fresh = new Map(), told = readScreen(box, said, fresh), on = trial(box, box.me).on; for (const one of fresh.values()) on.put('table', one)
      for (const { what } of told.bits) if (what) expect(readPart(on, saysPart(on, what, lang)).what, `${said} > ${saysPart(on, what, lang)}`).toEqual(what)
    }
  })
  it('every ready sentence of a business is understood to the last word', () => { for (const lang of ['en', 'vi'] as const) { const box = open(lang), begins = beginsFor(box); expect(begins.length).toBeGreaterThan(3); for (const { says } of begins) expect(readScreen(box, says).bits.filter((one) => !one.what && !one.name), says).toEqual([]) } })
  it('reads at every letter while somebody writes', () => { const box = open(); for (const said of [...SAID, ...beginsFor(box).map((one) => one.says)]) for (let n = 0; n <= said.length; n += 1) { const told = readScreen(box, said.slice(0, n)); for (const one of told.bits) expect(said.slice(one.from, one.to)).toBe(one.words) } })
})

describe('putting it in place', () => {
  const put = (box: Box, said: string, still = false) => { const told = readScreen(box, said); return layOut(box, 's', told, { name: nameOf(told) }, still) }, stands = (box: Box) => partsOf(box.all('part'), 's')
  it('keeps what is still said and takes off what is not', () => {
    const box = open(); put(box, 'Desk: who is on, open tasks, customers waiting'); const was = new Map(stands(box).map((one) => [is(one.what), one.id]))
    put(box, 'Desk: who is on, customers waiting, what is on today'); const now = new Map(stands(box).map((one) => [is(one.what), one.id]))
    expect([...now.keys()]).toEqual(['team', 'waits', 'today']); expect(now.get('team')).toBe(was.get('team')); expect(now.get('waits')).toBe(was.get('waits'))
  })
  it('stands the same however it was written', () => {
    const said = 'Wall: who is on, projects as tickets, how many late projects, how many open projects', slow = open(), quick = open(), look = (box: Box) => stands(box).map(({ what, wide, tall, order }) => [is(what), wide, !!tall, order])
    for (let n = 1; n <= said.length; n += 1) put(slow, said.slice(0, n)); put(quick, said); expect(look(slow)).toEqual(look(quick)); expect(look(quick).reduce((sum, one) => sum + Number(one[1]), 0) % 12).toBe(0)
  })
  it('leaves alone what somebody laid by hand', () => { const box = open(); put(box, 'Desk: who is on, customers waiting, what is on today'); expect(byHand(box, 's')).toBe(false); box.patch('part', stands(box)[0]!.id, { wide: 8 }); expect(byHand(box, 's')).toBe(true); put(box, 'Desk: who is on, customers waiting, what is on today, open tasks', true); expect(stands(box)[0]!.wide).toBe(8) })
  it('puts in the box what was kept, the table it needs, and nothing else that was tried', () => {
    const box = open(), { on } = trial(box, box.me); put(on, 'Van: deliveries as a board, who is on'); on.patch('row', on.all('row')[0]!.id, { order: 99 }); on.put('table', { ...on.all('table')[0]!, id: 'half', name: 'Deliv' })
    const rows = box.all('row'), tables = box.all('table').length; keepScreen(box, on, 's')
    expect(box.all('row')).toBe(rows); expect(box.all('table').length).toBe(tables + 1); expect(stateOf(box.all('table').at(-1)!)).toBeTruthy(); expect(saysScreen(box, box.one('screen', 's')!, 'en')).toEqual(['deliveries as a board by state', 'who is on'])
    box.undo(); expect(box.all('screen').length).toBe(sample().screen?.length ?? 0); expect(box.all('table').length).toBe(tables)
  })
})

describe('whose it is', () => {
  const at = Date.UTC(2026, 11, 24), one = (part: Partial<Screen> = {}): Screen => ({ id: 's', name: 'Desk', icon: 'Store:action', order: 1, by: 'hana', at, ...part }), part: Part = { id: 'p', screen: 's', order: 1, what: { is: 'team' }, wide: 12, by: 'hana', at }
  const box = open(); box.put('screen', one({ who: ['hana', 'leo'], top: true })); box.put('part', part)
  const staff = box.all('person').find((each): each is Person => each.access !== 'owner' && !each.agent && !['hana', 'leo'].includes(each.id))!, guest: Person = { ...staff, id: 'guest', access: 'guest' }; box.put('person', guest)
  it('is seen, with its parts, by those it is for, whoever made it and an owner', () => { const who = (of: Kind, item: never) => ['hana', 'leo', staff.id, guest.id, 'ines'].map((id) => sees(box, id, of, item)); expect(who('screen', box.one('screen', 's') as never)).toEqual([true, true, false, false, true]); expect(who('part', part as never)).toEqual([true, true, false, false, true]) })
  it('stands in the bar only for those it is for', () => { expect(atTop(box.all('screen'), 'leo').some((each) => each.id === 's')).toBe(true); expect(atTop(box.all('screen'), staff.id).some((each) => each.id === 's')).toBe(false); expect(screensOf(box.all('screen'), staff).some((each) => each.id === 's')).toBe(false) })
  it('is changed by whoever made it and an owner, and by nobody who only looks at it', () => {
    const was = box.one('screen', 's')!, edit = (who: string) => mayWrite(box, who, { of: 'screen', was, now: { ...was, name: 'Front' } }), moves = (who: string) => mayWrite(box, who, { of: 'part', was: part, now: { ...part, wide: 6 } })
    expect([edit('hana'), edit('ines'), moves('hana'), moves('ines')]).toEqual([true, true, true, true]); expect(edit('leo')).toMatch(/\w/); expect(edit('leo')).not.toBe(true); expect(moves('leo')).not.toBe(true)
    expect(mayWrite(box, 'leo', { of: 'part', was: null, now: { ...part, id: 'q', by: 'leo' } })).not.toBe(true); expect(mayWrite(box, 'leo', { of: 'screen', was: null, now: one({ id: 'z', by: 'hana' }) })).not.toBe(true)
  })
  it('is sent anew to whoever it is given to', () => { const was = { who: ['leo'] }, now = { who: ['leo', staff.id] }; box.patch('screen', 's', now); expect(turnsSight(box, staff.id, { of: 'screen', item: 's', was, now })).toBe(true); expect(turnsSight(box, 'leo', { of: 'screen', item: 's', was, now })).toBe(false) })
})

describe('an agent', () => {
  const say = (box: Box, input: Record<string, unknown>, tool = 'screen') => act(box, 'scout', tool, input), id = (text: string) => /screen\/([\w.-]+)/.exec(text)![1]!
  it('makes one from a sentence, hears what was not understood, and changes it', () => {
    const box = open(), made = say(box, { says: 'Flying desk: customers waiting, late tasks as tickets, who is on, a flying carpet of joy', top: true }), at = id(made.text); expect(made.wrong, made.text).toBeFalsy()
    expect(made.text).toContain(`#/screens/${at}`); expect(made.text).toMatch(/Not understood.*carpet/); expect(partsOf(box.all('part'), at).map((one) => is(one.what))).toEqual(['waits', 'tasks tickets 1', 'team'])
    const keeps = partsOf(box.all('part'), at)[0]!.id, now = say(box, { screen: 'Flying desk', says: 'customers waiting, how many open projects' }); expect(now.text).toContain(`Changed screen/${at}`); expect(box.one('screen', at)!.name).toBe('Flying desk'); expect(partsOf(box.all('part'), at).some((one) => one.id === keeps)).toBe(true)
    expect(say(box, { what: `screen/${at}` }, 'open').text).toContain('customers waiting'); expect(say(box, { words: 'flying desk' }, 'find').text).toContain(`screen/${at}`)
    const said = piecesOf(box, box.one('deed', made.deed)!.changes, 'en').map((one) => one.words).join(''); expect(said).toContain('Flying desk'); expect(said).not.toMatch(/more/)
  })
  it('marks outside words on a screen just as it does in the table', () => {
    const box = open(), first = box.one('table', 'tasks')!.fields[0]!
    const at = id(say(box, { says: 'Desk: open tasks' }).text)
    for (const row of box.all('row').filter(one => one.table === 'tasks')) {
      box.patch('row', row.id, { outside: true, values: { ...row.values, [first.id]: 'Guest text' } })
    }
    expect(say(box, { what: 'screen/' + at }, 'open').text).toContain('⟦outside: Guest text⟧')
  })
  it('reads what stands on it now, and puts a word right instead of making a table of it', () => {
    const box = open(), at = id(say(box, { says: 'Desk: open tasks, how many late tasks, who is on, what is on today, a button that tells everybody "Lunch is here", a button to add a task' }).text), now = say(box, { what: `screen/${at}` }, 'open').text
    expect(now).toMatch(/- open tasks: \d+: .+\(/); expect(now).toMatch(/- how many late tasks: .*Count: \d/); expect(now).toMatch(/- who is on: (?:\d+: |nobody is on)/); expect(now).toContain('button “Lunch is here”: says “Lunch is here” in '); expect(now).toMatch(/makes a row in Tasks/)
    const many = box.all('table').length, odd = say(box, { says: 'Shed: open tasks, late canoes as a board', top: null }); expect(odd.wrong, odd.text).toBeFalsy(); expect(odd.text).toMatch(/Not understood.*canoes.*Tables here: .*Tasks/); expect(box.all('table')).toHaveLength(many)
  })
  it('asks before a table goes, with its rows, and not while another points at it', () => {
    const box = open(), made = say(box, { tables: [{ name: 'Canoes', fields: [{ name: 'Canoe', type: 'text' }], rows: [{ Canoe: 'Red' }] }] }, 'set_up'); if (box.one('deed', made.deed!)!.state === 'asks') agree(box, box.one('deed', made.deed!)!)
    const table = box.all('table').find((one) => one.name === 'Canoes')!, gone = say(box, { what: [`table/${table.id}`] }, 'remove'); expect(gone.text).toContain('waits for somebody to say yes'); expect(box.one('table', table.id)).toBeTruthy()
    expect(agree(box, box.one('deed', gone.deed!)!)).toBe('done'); expect(box.one('table', table.id)).toBeUndefined(); expect(box.all('row').some((one) => one.table === table.id)).toBe(false)
    expect(say(box, { what: ['table/companies'] }, 'remove').text).toMatch(/linked from/)
  })
  it('makes one that only the owners see until one of them opens it, and changing it keeps it so', () => {
    const box = open(), told = say(box, { says: 'Quiet desk: customers waiting, who is on', top: true }), at = id(told.text), seen = () => ['hana', 'scout', 'ines'].map((who) => sees(box, who, 'screen', box.one('screen', at)!)); expect(told.text).toContain('Only the owners see Quiet desk'); expect(seen()).toEqual([false, true, true]); expect(atTop(box.all('screen'), 'ines').some((one) => one.id === at)).toBe(false)
    say(box, { screen: 'Quiet desk', says: 'customers waiting' }); expect(box.one('screen', at)!.draft).toBe(true); const mine = () => asksFor('en').screens(box).filter((one) => one.title === 'Quiet desk'), ask = mine()[0]!; expect(ask).toMatchObject({ by: 'scout' })
    void ask.yes!.run(); expect(seen()).toEqual([true, true, true]); expect(mine()).toEqual([]); expect(turnsSight(box, 'hana', { of: 'screen', item: at, was: { draft: true }, now: {} })).toBe(true); expect(turnsSight(box, 'hana', { of: 'screen', item: at, was: { draft: true }, now: { draft: undefined } })).toBe(true)
  })
  it('is told what a screen can show when nothing of it was understood', () => { const box = open(); expect(say(box, { says: 'a nice view of the sea' }).wrong).toBe(true); expect(say(box, {}).wrong).toBe(true); expect(box.all('screen').length).toBe(sample().screen?.length ?? 0) })
})

it('an app opens with the screens its code says, and stops at words that say nothing', () => {
  const held = withScreens(sample(), ['Van: late tasks, who is on']); expect(held.screen!.map((one) => one.name)).toContain('Van'); expect(partsOf(held.part!, held.screen!.at(-1)!.id)).toHaveLength(2)
  expect(() => withScreens(sample(), ['Van: late tasks, a view of the sea'])).toThrow(/view of the sea/)
})
it('thrown away, its parts go with it, and one step brings all of it back', () => {
  const box = open(), told = readScreen(box, 'Desk: who is on, customers waiting'); layOut(box, 's', told); const heard: Change[] = []; box.heed((some) => { heard.push(...some) })
  dropScreen(box, box.one('screen', 's')!); expect(partsOf(box.all('part'), 's')).toEqual([]); expect(heard.map((one) => one.of)).toEqual(['part', 'part', 'screen']); box.undo(); expect(partsOf(box.all('part'), 's').length).toBe(2)
})
