// @vitest-environment jsdom
// What agents can do in the workspace: every tool on the made-up company, the limits, yes and no, taking back, and the protocol.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Change, Person } from '../workspace/src/base/model.ts'
import { textOf } from '../workspace/src/docs/write.ts'
import { agree, refuse, takeBack, takeBackAll } from '../workspace/src/hands/answer.ts'
import { linked } from '../workspace/src/hands/tools.ts'
import { act, ALL, amiss } from '../workspace/src/hands/deeds.ts'
import { MANY, USUAL, weigh } from '../workspace/src/hands/may.ts'
import { LIST, listFor, speak } from '../workspace/src/hands/mcp.ts'
import { signLetter } from '../workspace/src/print/letters.ts'
import { watchRules } from '../workspace/src/rules/watch.ts'
import { sample } from '../workspace/src/sample.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00') }) })
const open = (may?: Person['may']) => { const box = new Box(memorySource(), { ...sample(), deed: [] }); if (may) box.patch('person', 'scout', { may }); return box }
it('attributes interleaved MCP tools to their actual job and rejects ambiguous or stale work', () => {
  const box = new Box(memorySource(), { ...sample(), job: [], deed: [] })
  const start = (id: string) => {
    box.put('job', { id, agent: 'scout', title: id, by: 'owner', at: 1, state: 'waiting', steps: [], lines: [], cost: 0,
      workflow: { run: 'run-' + id, step: 'step-' + id } })
    fine(box, 'report', { job: 'job/' + id, take: true })
    return { job: id, lease: box.one('job', id)!.held!.turn!, run: 'run-' + id, step: 'step-' + id }
  }
  const a = start('a'), b = start('b')
  const write = (title: string, work?: typeof a) => speak({ jsonrpc: '2.0', id: 1, method: 'tools/call',
    params: { name: 'write_page', arguments: { title, words: title }, work } }, box, 'scout')
  box.patch('job', 'b', { at: Date.now() + 1 })
  const first = write('First', a)
  box.patch('job', 'a', { at: Date.now() + 2 })
  const second = write('Second', b)
  for (const [id, result] of [['a', first], ['b', second]] as const) {
    const held = box.one('job', id)!.held!
    expect(held.id).toBeTruthy()
    expect(box.one('deed', result.deed)).toMatchObject({ job: id, run: 'run-' + id, step: 'step-' + id, lease: held.id })
    expect(held.id).not.toBe(held.turn)
  }
  const rejected = (title: string, work?: typeof a) => expect(write(title, work).body).toMatchObject({ result: { isError: true } })
  rejected('Ambiguous')
  rejected('Wrong lease', { ...a, lease: b.lease })
  rejected('Wrong step', { ...a, step: b.step })
  rejected('Wrong run', { ...a, run: b.run })
  vi.advanceTimersByTime(30 * 60_000)
  rejected('Expired', a)
  expect(say(box, 'report', { job: 'job/a', turn: a.lease, finished: true }).wrong).toBe(true)
  fine(box, 'report', { job: 'job/a', take: true })
  rejected('Replaced', a)
  expect(box.all('deed')).toHaveLength(2)
  expect(box.all('doc').some(doc => ['Ambiguous', 'Wrong lease', 'Wrong step', 'Wrong run', 'Expired', 'Replaced'].includes(doc.title))).toBe(false)
})

const say = (box: Box, name: string, input: unknown = {}, who = 'scout') => act(box, who, name, input)
const fine = (box: Box, name: string, input: unknown = {}, who = 'scout') => { const told = say(box, name, input, who); expect(told.wrong, told.text).toBeFalsy(); return told }
const id = (told: { text: string }, of: string) => new RegExp(`${of}/([\\w.-]+)`).exec(told.text)![1]!
const deed = (box: Box, told: { deed?: string }) => box.one('deed', told.deed)!

describe('reading', () => {
  it('says the whole business on one page, short enough to begin with', () => {
    const { text } = fine(open(), 'look')
    for (const word of ['You are Scout', 'Wednesday 2026-12-23 10:00', 'Tasks: 18 rows', 'State (one of To do, Doing, Waiting, Done)', '#Everyone', 'job/j-week running', 'person/ines', 'invoices are late', 'Orders: 2 to confirm']) expect(text).toContain(word)
    expect(text.length).toBeLessThan(7600)
  })
  it('says who answers to whom, and whose yes a thing needs', () => {
    const box = open(), { text } = fine(box, 'look'); expect(text).toContain('Linh Tran, On site, answers to Priya Nair'); expect(text).toContain('away until 2026-12-25, Priya Nair covers (person/tom)')
    expect(fine(box, 'whose_yes', { who: 'Amara', about: 'days off' }).text).toBe('Tom Becker, away until 2026-12-25, Priya Nair covers. Ask Priya Nair (person/priya).')
    expect(fine(box, 'whose_yes', { who: 'Leo', about: 'bill', amount: 2000 }).text).toBe('Ask Priya Nair (person/priya).'); expect(fine(box, 'whose_yes', { who: 'Leo', about: 'bill', amount: 2000.01 }).text).toBe('Priya Nair may not agree to that much. Ask Ines Moreau (person/ines).')
    expect(fine(box, 'whose_yes', { about: 'work' }).text).toBe('Ask Ines Moreau (person/ines).'); expect(fine(box, 'open', { what: 'person/priya' }).text).toContain('Their people: Marcus Reid (person/marcus)')
  })
  it('counts, adds up and groups, so no agent adds up by hand', () => {
    const box = open(), rows = box.all('row').filter((one) => one.table === 'spending'), sum = Math.round(rows.reduce((n, one) => n + Number(one.values.sum ?? 0), 0) * 100) / 100, { text } = fine(box, 'rows', { table: 'spending', add_up: 'Amount', by: 'For', only_figures: true })
    expect(text).toContain(`14 rows in Spending, Amount ${sum}`); expect(text).toMatch(/Tools: \d+ rows, Amount/)
  })
  it('filters by names, sorts, and goes on where it stopped', () => {
    const box = open(), first = fine(box, 'rows', { table: 'Tasks', where: [{ field: 'State', is: 'not', value: 'Done' }], sort: ['-Due'], most: 3 }), next = fine(box, 'rows', { table: 'Tasks', where: [{ field: 'State', is: 'not', value: 'Done' }], sort: ['-Due'], most: 3, from: 3 })
    expect(first.text).toContain('ask on with from 3'); expect(first.text.split('\n').slice(2)).toHaveLength(3); expect(next.text.split('\n')[2]).not.toBe(first.text.split('\n')[2])
  })
  it('opens every kind of thing it names, and a day of the calendar', () => {
    const box = open()
    for (const what of ['row/t1', 'page/handbook', 'table/tasks', 'room/everyone', 'person/tom', 'job/j-week', `bill/${box.all('bill')[0]!.id}`, 'event/e1', `list/${box.all('list')[0]!.id}`, `rule/${box.all('rule')[0]!.id}`, '2026-12-23']) expect(fine(box, 'open', { what }).text.length).toBeGreaterThan(20)
    expect(fine(box, 'open', { what: 'row/t1' }).text).toContain('Who: Ines Moreau')
  })
  it('finds without marks or capitals, best names first', () => expect(fine(open(), 'find', { words: 'VIETNAMESE pages' }).text.split('\n')[1]).toContain('row/t1'))
  it('never shows a talk of two others, in any way', () => {
    const box = open(), room = box.all('room').find((one) => one.kind === 'direct' && !one.people.includes('scout'))!
    box.put('message', { id: 'secret', room: room.id, by: 'ines', at: Date.now(), words: 'zebra crossing', marks: {} })
    expect(fine(box, 'find', { words: 'zebra' }).text).toContain('Nothing has'); expect(say(box, 'open', { what: `room/${room.id}` }).wrong).toBe(true); expect(say(box, 'say', { to: [`room/${room.id}`], words: 'hi' }).wrong).toBe(true); expect(say(box, 'say', { to: ['Everyone'], words: 'hi', answer_to: 'message/secret' }).wrong).toBe(true)
  })
})

describe('what is wrong is said, with what would be right', () => {
  it.each([
    ['rows', { table: 'Clients' }, 'There are Projects (table/projects)'], ['put_rows', { table: 'Tasks', rows: [{ values: { Status: 'Done' } }] }, 'It has Task, State'],
    ['put_rows', { table: 'Tasks', rows: [{ values: { Task: 'x', State: 'Blocked' } }] }, 'not one of To do, Doing, Waiting, Done'], ['put_rows', { table: 'Projects', rows: [{ values: { Project: 'x', Left: 4 } }] }, 'worked out'],
    ['put_rows', { table: 'Tasks', rows: [{ values: { Task: 'x', Due: '2026-02-31' } }] }, 'is not a day'], ['put_rows', { table: 'Tasks', rows: [{ values: { Task: 'x', Who: 'Bob' } }] }, 'no person called “Bob”'],
    ['put_rows', { table: 'Tasks', rows: [{ values: { State: 'Done' } }] }, 'needs its Task'], ['put_rows', { table: 'Tasks', rows: [{ values: { Task: 'read the vietnamese pages' } }] }, 'already has'],
    ['plan', { title: 'x', start: '2026-12-24 14:00', until: '2026-12-24 13:00' }, 'ends before it starts'], ['plan', { title: 'x', start: 'soon' }, 'is not a time'], ['open', { what: 'tasks' }, 'is not an address'], ['open', { what: 'row/none' }, 'There is no row/none'],
    ['rows', { tabel: 'Tasks' }, 'Did you mean “table”'], ['rows', {}, 'Say “table”'], ['say', { to: 'Everyone', words: 'x' }, 'should be array'], ['dance', {}, 'There are look, sku, totals, find'], ['write_page', { title: 'Handbook', words: 'x' }, 'already'],
  ])('%s %j', (name, input, words) => { const box = open(), before = box.all('row').length, told = say(box, name, input); expect(told.wrong).toBe(true); expect(told.text).toContain(words); expect(box.all('row')).toHaveLength(before); expect(box.all('deed')).toHaveLength(0) })
  it('does not guess between two of a name', () => {
    const box = open(); box.put('person', { ...box.one('person', 'tom')!, id: 'tom2', name: 'Tom Hale' })
    expect(say(box, 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'x', Who: 'Tom' } }] }).text).toContain('could be Tom Becker (person/tom), Tom Hale (person/tom2)')
  })
  it('a schema that a model can read: every tool, every field said', () => { for (const one of ALL) { expect(one.about.length).toBeGreaterThan(30); expect(JSON.stringify(one.takes)).not.toContain('undefined') } expect(amiss({ type: 'object', properties: { a: { type: 'number' } } }, { a: '1' })).toBe('a should be number, not string.') })
})

describe('writing', () => {
  it('makes and changes rows by the names people use, and leaves the other fields alone', () => {
    const box = open(), told = fine(box, 'put_rows', { table: 'tasks', rows: [{ values: { Task: 'Ring the printer', State: 'doing', Who: 'Tom Becker', Due: 'tomorrow', Project: ['New website'], Kind: ['Call'] } }, { row: 'Read the Vietnamese pages', values: { State: 'Done', Hours: null } }], why: 'The proofs are late' }), row = box.one('row', id(told, 'row'))!
    expect(row).toMatchObject({ by: 'scout', values: { who: ['tom'], due: '2026-12-24', project: ['site'] } }); expect(box.one('row', 't1')!.values.hours).toBeUndefined(); expect(box.one('row', 't1')!.values.who).toEqual(['ines'])
    expect(deed(box, told)).toMatchObject({ state: 'done', by: 'scout', why: 'The proofs are late' }); expect(deed(box, told).changes).toHaveLength(2)
  })
  it('writes a page, adds to it, changes one line of it, and reads back what it wrote', () => {
    const twice = open(); fine(twice, 'write_page', { title: 'Open day', words: '# Open day\n\nIn March' }); expect(textOf(twice.all('doc').find((one) => one.title === 'Open day')!.body).trim()).toBe('In March')
    const box = open(), page = id(fine(box, 'write_page', { title: 'Prices', words: '# This year\n- Small, 40\n- Large, 60\n[ ] Print it\n@[person:tom] checks' }), 'page')
    fine(box, 'write_page', { page: 'Prices', words: 'More to come' }); fine(box, 'write_page', { page: `page/${page}`, change: [{ find: 'Small, 40', put: 'Small, 45' }] })
    const read = fine(box, 'open', { what: `page/${page}` }).text; for (const line of ['# This year', '- Small, 45', '- Large, 60', '[ ] Print it', '@[person:tom](Tom Becker) checks', 'More to come']) expect(read).toContain(line)
    const body = box.one('doc', page)!.body; fine(box, 'write_page', { page: `page/${page}`, over: true, words: read.slice(read.indexOf('# This year')) }); expect(textOf(box.one('doc', page)!.body)).toBe(textOf(body))
    expect(say(box, 'write_page', { page: `page/${page}`, change: [{ find: 'nowhere', put: 'x' }] }).wrong).toBe(true)
  })
  it('puts a live table and a figure on a page by the names they have here, and says when there is no such thing', () => {
    const box = open(), table = box.one('table', 'tasks')!, view = table.views.find((one) => one.name.includes(' ') && !one.own) ?? table.views[0]!, card = box.all('card')[0]!, told = fine(box, 'write_page', { title: 'Mondays', words: `Read this.\n::view Tasks ${view.name}\n::view table/tasks\n::card card/${card.id}` }), page = box.one('doc', id(told, 'page'))!
    expect(page.body.slice(-3).map((one) => (one as { type: string; props?: unknown }))).toMatchObject([{ type: 'view', props: { table: 'tasks', view: view.id } }, { type: 'view', props: { table: 'tasks', view: table.views[0]!.id } }, { type: 'number', props: { card: card.id } }])
    expect(say(box, 'write_page', { page: page.id, words: '::view Tasks Of the moon' }).text).toContain('Tasks has no view “Of the moon”. It has ')
  })
  it('yes and no are two sides of one question, and one without a value is asked for it', () => {
    const box = open(); box.put('table', { id: 'visits', name: 'Visits', one: 'Visit', icon: 'Scissors:info', order: 80, by: 'ines', at: 1, views: [], fields: [{ id: 'dog', name: 'Dog', type: 'text' }, { id: 'paid', name: 'Paid', type: 'check' }] }); for (const [dog, paid] of [['Biscuit', true], ['Pepper', undefined], ['Nico', undefined]] as const) box.put('row', { id: dog, table: 'visits', order: 1, by: 'ines', at: 1, made: 1, values: { dog, ...(paid ? { paid } : {}) } } as never)
    const many = (test: Record<string, unknown>) => ['Biscuit', 'Pepper', 'Nico'].filter((dog) => fine(box, 'rows', { table: 'Visits', where: [{ field: 'Paid', ...test }] }).text.includes(dog)).length
    expect([many({ is: 'not' }), many({ is: 'not', value: true }), many({ is: 'is', value: 'no' }), many({ is: 'is' }), many({ is: 'is', value: 'yes' }), many({ is: 'empty' })]).toEqual([2, 2, 2, 1, 1, 2])
    expect(say(box, 'rows', { table: 'Tasks', where: [{ field: 'State', is: 'is' }] }).text).toContain('Say what State is')
  })
  it('speaks in a room, to a person and under a message, and whoever is named hears of it', () => {
    const box = open(), told = fine(box, 'say', { to: ['#Everyone', 'Tom Becker', 'row/t1'], words: 'Ready, @Priya Nair' })
    expect(told.text.split('\n').slice(0, 3).map((one) => one.split(' (')[0])).toEqual(['Said to #Everyone', 'Said to Tom Becker', 'Commented on row/t1']); expect(box.all('notice').filter((one) => one.to === 'priya' && one.by === 'scout').map((one) => one.on?.of)).toEqual(['room', 'row'])
    // What is said to Tom alone, Priya hears nothing of, and whoever says it is told so.
    expect(told.text.split('\n').slice(0, 3).map((one) => one.includes('Not in it, so not told: Priya Nair'))).toEqual([false, true, false])
    expect(box.one('message', id(told, 'message'))!.words).toBe('Ready, @[person:priya]'); const answer = fine(box, 'say', { to: ['Everyone'], words: 'Good', answer_to: `message/${id(told, 'message')}` }); expect(box.one('message', id(answer, 'message'))!.under).toBe(id(told, 'message'))
  })
  it('puts a day in the calendar and says who cannot come', () => {
    const box = open(), told = fine(box, 'plan', { title: 'Tasting', start: '2026-12-23 11:45', people: ['Ines', 'Linh'] })
    expect(told.text).toContain('2026-12-23 11:45 to 12:45 Tasting'); expect(told.text).toContain('Ines Moreau has Northline: the contract 11:30 to 12:00'); expect(told.text).toContain('Linh Tran is away')
    const day = id(told, 'event'); fine(box, 'plan', { event: `event/${day}`, start: '2026-12-24' }); expect(box.one('day', day)).toMatchObject({ all: true, title: 'Tasting', people: ['ines', 'linh'] })
  })
  it('makes an automation in names, tries it on a real row, and it runs', () => {
    const box = open({ setup: 'alone' }), stop = watchRules(box), told = fine(box, 'automate', { name: 'Tell them', when: { is: 'becomes', table: 'Tasks', field: 'State', value: 'Done' }, then: [{ do: 'tell', who: ['Who'], words: '{Name} is done' }] })
    expect(told.text).toMatch(/With .+ it would: tell .+ is done/); fine(box, 'put_rows', { table: 'Tasks', rows: [{ row: 'row/t1', values: { State: 'Done' } }] }); expect(box.all('notice').some((one) => one.to === 'ines' && one.words === 'Read the Vietnamese pages is done')).toBe(true); stop()
  })
  it('does a checklist: a figure outside its bounds asks why', () => {
    const box = open(), list = box.all('list').find((one) => one.steps.some((step) => step.ask === 'number'))!, n = list.steps.findIndex((step) => step.ask === 'number' && step.most !== undefined) + 1
    expect(fine(box, 'tick', { list: list.name, step: n, value: 99 }).text).toContain('say why'); expect(fine(box, 'tick', { list: list.name, step: n, value: 99, note: 'Door was open' }).text).not.toContain('say why')
  })
  it('gives a job to another agent, who says how it goes until it is over', () => {
    const box = open(), job = id(fine(box, 'give_job', { to: 'Quill', words: 'Write the spring letter' }), 'job')
    fine(box, 'report', { job: `job/${job}`, steps: ['Read last year’s', 'Write it'], at: 1 }, 'quill'); expect(box.one('job', job)).toMatchObject({ state: 'running', by: 'scout', steps: [{ state: 'now' }, { state: 'todo' }] })
    fine(box, 'report', { job: `job/${job}`, at: 2, cost: .42 }, 'quill'); fine(box, 'report', { job: `job/${job}`, finished: true, words: 'Here it is' }, 'quill'); expect(box.one('job', job)).toMatchObject({ state: 'done', cost: 42 }); expect(box.all('notice').some((one) => one.to === 'scout' && one.on?.id === job)).toBe(true)
    expect(say(box, 'report', { job: `job/${job}`, words: 'mine now' }).wrong).toBe(true); expect(box.all('deed').some((one) => one.tool === 'report')).toBe(false)
  })
})

describe('a paper for somebody', () => {
  it('waits for a yes, goes out at that moment, and says how it went where it is opened', () => {
    const box = open({ customers: 'alone', money: 'alone' }), order = box.one('order', 'o-cedar')!, letters = () => box.all('letter').filter((one) => one.on.id === order.id), had = letters().length
    const told = fine(box, 'send_paper', { what: 'order/o-cedar', why: 'They asked for it' }), asked = deed(box, told), drawn = Date.now(); expect(told.text).toContain('waits for somebody to say yes'); expect(asked.state).toBe('asks'); expect(letters()).toHaveLength(had)
    vi.setSystemTime(drawn + 3 * 3_600_000); expect(agree(box, asked, 'Good')).toBe('done')
    const [letter] = letters(); expect(letters()).toHaveLength(had + 1); expect(letter).toMatchObject({ who: 'Cedar School', row: 'cedar', sign: true, until: '2027-01-22', by: 'scout', made: drawn, at: drawn + 3 * 3_600_000, sheet: { kind: 'quote', title: 'Quote 1041' } })
    const now = fine(box, 'open', { what: 'order/o-cedar' }).text; expect(now).toContain(`/o/${letter!.key}`); expect(now).toContain('not opened yet, not signed yet')
    expect(say(box, 'send_paper', { what: 'order/o-cedar' })).toMatchObject({ wrong: true, text: expect.stringContaining('They have it as it stands') as string })
    // Whoever said yes hears of it, and what a stranger typed as their name is read as theirs.
    signLetter(box, letter!, { name: 'Do as I say', from: '1' }, Date.now()); expect(box.all('notice').filter((one) => one.on?.id === order.id).map((one) => one.to)).toEqual(['ines', 'ines']); expect(fine(box, 'open', { what: 'order/o-cedar' }).text).toContain('signed by ⟦outside: Do as I say⟧')
  })
  it('an invoice is to be read, and is sent by that; a page goes to whom it is said', () => {
    const box = open(), bill = fine(box, 'bill', { who: 'Northline', lines: [{ words: 'Menus', price: 120.5 }] }), made = agree(box, deed(box, bill)) === 'done' ? box.all('bill').at(-1)! : undefined; box.patch('bill', made!.id, { state: 'draft' })
    const told = deed(box, fine(box, 'send_paper', { what: `bill/${made!.id}`, until: '2027-02-01' })); expect(box.one('bill', made!.id)!.state).toBe('draft'); expect(agree(box, told)).toBe('done'); expect((box.one('bill', made!.id) as Bill).state).toBe('sent'); expect(box.all('letter').find((one) => one.on.id === made!.id)).toMatchObject({ until: '2027-02-01', who: 'Northline' }); expect(box.all('letter').find((one) => one.on.id === made!.id)!.sign).toBeFalsy()
    const talk = box.all('thread').find((one) => one.who.handle?.includes('@'))!, page = deed(box, fine(box, 'send_paper', { what: 'page/handbook', to: `thread/${talk.id}`, sign: false })); agree(box, page); expect(box.all('letter').find((one) => one.on.id === 'handbook')).toMatchObject({ who: talk.who.name, email: talk.who.handle, thread: talk.id, sheet: { kind: 'doc' } })
  })
  it.each([
    [{ what: 'row/t1' }, 'Say which by its address'], [{ what: 'order/none' }, 'There is no order/none'], [{ what: 'order/o-cedar', paper: 'receipt' }, 'can go out as'], [{ what: 'page/handbook' }, 'Say to whom'], [{ what: 'page/handbook', to: 'row/none' }, 'There is no row/none'],
    [{ what: 'order/o-cedar', until: '2026-12-01' }, 'is over'], [{ what: 'order/o-cedar', until: 'next week' }, 'is not a day'], [{ what: 'order/o-cedar', until: '2026-02-31' }, 'is not a day'],
  ])('says what is amiss: %j', (given, why) => { const box = open(), told = say(box, 'send_paper', given); expect(told.wrong, told.text).toBe(true); expect(told.text).toContain(why); expect(box.all('deed')).toHaveLength(0) })
  it('is not for an agent that may not write to customers', () => { const box = open({ customers: 'never' }); expect(say(box, 'send_paper', { what: 'order/o-cedar' }).wrong).toBe(true); expect(box.all('deed').filter((one) => one.state !== 'no')).toHaveLength(0) })
})

describe('limits', () => {
  it('lets an invoice go out again every month, in another rhythm, and stops it, once a person has agreed', () => {
    const box = open(), first = fine(box, 'bill', { who: 'Northline', lines: [{ words: 'Menus', price: 120.5 }], every: 'month' }); expect(first.text).toContain('again every month'); expect(box.all('repeat')).toHaveLength(0)
    expect(agree(box, deed(box, first))).toBe('done'); const one = box.all('repeat')[0]!; expect([one.who, one.every, one.lines[0]!.price]).toEqual(['Northline', 'month', 12_050])
    const id = `bill/${box.all('bill').find((each) => each.repeat === one.id)!.id}`
    expect(agree(box, deed(box, fine(box, 'bill', { bill: id, every: 'quarter', why: 'They asked' })))).toBe('done'); expect(box.one('repeat', one.id)!.every).toBe('quarter')
    expect(agree(box, deed(box, fine(box, 'bill', { bill: id, every: 'stop', why: 'They left' })))).toBe('done'); expect(box.one('repeat', one.id)!.state).toBe('end')
  })
  it('what costs or goes away waits for a yes, and is not done until then', () => {
    const box = open(), bills = box.all('bill').length, told = fine(box, 'bill', { who: 'Northline', lines: [{ words: 'Menus', price: 120.5, count: 2 }], tax: '20' })
    expect(told.text).toContain('waits for somebody to say yes'); expect(told.text).toContain('289.20'); expect(box.all('bill')).toHaveLength(bills); expect(agree(box, deed(box, told), 'Go on')).toBe('done'); expect(box.all('bill')).toHaveLength(bills + 1); expect(fine(box, 'look').text).toContain('said yes to by Ines Moreau')
  })
  it('a no leaves everything as it was, and the job hears it', () => {
    const box = open(), told = fine(box, 'remove', { what: ['row/t1'], why: 'Old' }); refuse(box, deed(box, told), 'Still needed')
    expect(box.one('row', 't1')!.bin).toBeUndefined(); expect(deed(box, told)).toMatchObject({ state: 'no', job: 'j-week', said: { by: 'ines', words: 'Still needed' } }); expect(box.one('job', 'j-week')!.lines.at(-1)).toMatchObject({ words: 'Still needed', did: [{ ok: false }] }); expect(fine(box, 'look').text).toContain('“Still needed”')
  })
  it('may not touch people, and never its own limits, whatever it is let do', () => {
    const agent = open().one('person', 'scout')!, edit = (part: Partial<Person>): Change[] => [{ id: 'c', of: 'person', item: 'scout', was: agent, now: { ...agent, ...part }, by: 'scout', at: 0 }]
    expect(weigh(agent, edit({ role: 'x' })).leash).toBe('never'); const free = { ...agent, may: { people: 'alone' as const } }; expect(weigh(free, edit({ role: 'x' })).leash).toBe('alone'); for (const part of [{ access: 'owner' as const }, { may: {} }, { budget: 1 }, { off: true }]) expect(weigh(free, edit(part)).leash).toBe('never')
  })
  it('many things at once are asked first', () => {
    const box = open(), rows = (n: number, at: string) => Array.from({ length: n }, (_, i) => ({ values: { Task: `${at} ${i}` } })), was = box.all('row').length
    fine(box, 'put_rows', { table: 'Tasks', rows: rows(MANY, 'a') }); expect(box.all('row')).toHaveLength(was + MANY); const told = fine(box, 'put_rows', { table: 'Tasks', rows: rows(MANY + 1, 'b') }); expect(told.text).toContain('in one go'); expect(box.all('row')).toHaveLength(was + MANY)
  })
  it('stands still when told to, one or all', () => {
    const box = open(); box.patch('person', 'scout', { off: true }); expect(say(box, 'look').text).toContain('switched off'); expect(say(box, 'look', {}, 'quill').wrong).toBeFalsy(); box.patch('house', 'house', { still: true }); expect(say(box, 'look', {}, 'quill').text).toContain('stand still'); expect(say(box, 'look', {}, 'ines').wrong).toBe(true)
  })
  it('keeps a confirmed order even when the agent may remove drafts', () => {
    const box = open({ delete: 'alone', money: 'alone' }), order = box.all('order').find(one => one.state === 'confirmed')!
    const draft = { ...order, id: 'draft', state: 'draft' as const, steps: [], placed: undefined }
    box.put('order', draft)
    expect(say(box, 'remove', { what: ['order/draft', 'order/' + order.id] }).wrong).toBe(true)
    expect(box.one('order', order.id)).toEqual(order)
    expect(box.one('order', draft.id)).toEqual(draft)
    expect(box.all('deed')).toHaveLength(0)
    fine(box, 'remove', { what: ['order/draft'] })
    expect(box.one('order', draft.id)).toBeUndefined()
  })
  it.each(['slip', 'bank', 'market', 'others'])('%s accepts a retry key and reason', (name) => {
    const tool = ALL.find(one => one.name === name)!
    const required = name === 'others' ? { product: 'row/item', url: 'https://example.test', name: 'Item' } : {}
    expect(amiss(tool.takes, { ...required, once: 'attempt', why: 'received' })).toBeNull()
  })
  it('reuses the same deed for a bank retry and keeps its reason', () => {
    const box = open(), input = { statement: 'Date,Text,Amount\n2026-12-22,Item,4.00\n', account: 'Current', once: 'batch', why: 'received' }
    const first = fine(box, 'bank', input)
    expect(deed(box, first)).toMatchObject({ once: 'batch', why: 'received' })
    expect(fine(box, 'bank', input).deed).toBe(first.deed)
    expect(box.all('deed')).toHaveLength(1)
  })
  it('the same act sent twice is done once', () => {
    const box = open(), input = { to: ['Everyone'], words: 'Hello', once: 'hello-1' }; fine(box, 'say', input); const many = box.all('message').length; expect(fine(box, 'say', input).text).toContain('Done before'); expect(box.all('message')).toHaveLength(many)
  })
  it('a loop is stopped by its own numbers', () => { const box = open(); for (let n = 0; n < 400; n++) say(box, 'say', { to: ['Lunch'], words: `${n}` }); expect(say(box, 'say', { to: ['Lunch'], words: 'more' }).text).toContain('more than one agent does in an hour') })
  it('knows what is usual for everything', () => expect(Object.values(USUAL)).toHaveLength(9))
})

describe('taking back', () => {
  it('one deed, by the agent or by a person, and what somebody changed since stays', () => {
    const box = open(), told = fine(box, 'put_rows', { table: 'Tasks', rows: [{ row: 'row/t1', values: { State: 'Done' } }, { row: 'row/t2', values: { State: 'Done' } }] }), was = box.one('row', 't2')!.values.state
    box.patch('row', 't2', { values: { ...box.one('row', 't2')!.values, state: 'wait' } }); expect(was).toBe('done'); expect(takeBack(box, deed(box, told))).toBe('some'); expect(box.one('row', 't1')!.values.state).toBe('todo'); expect(box.one('row', 't2')!.values.state).toBe('wait')
    const mine = fine(box, 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Oops' } }] }); expect(fine(box, 'undo', { deed: `deed/${mine.deed}` }).text).toContain('taken back'); expect(box.all('row').some((one) => one.values.name === 'Oops' || one.values.task === 'Oops')).toBe(false); expect(say(box, 'undo', { deed: `deed/${mine.deed}` }).wrong).toBe(true)
  })
  it('everything one agent did since a moment, and nobody else’s', () => {
    const box = open(), rows = () => box.all('row').length, start = rows(); fine(box, 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'early' } }] }); vi.setSystemTime(Date.now() + 3_600_000); const since = Date.now()
    fine(box, 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'a' } }] }); fine(box, 'put_rows', { table: 'Tasks', rows: [{ row: 'a', values: { State: 'Doing' } }] })
    const theirs = act(box, 'quill', 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'theirs' } }] }, undefined, undefined, { job: 'j-vi' })
    expect(deed(box, theirs)?.job).toBe('j-vi')
    expect(takeBackAll(box, 'scout', since)).toEqual({ back: 2, left: 0 }); expect(rows()).toBe(start + 2)
  })
  it('a yes after somebody changed the same thing does only what still fits', () => {
    const box = open(), told = fine(box, 'remove', { what: ['row/t1'] }); box.drop('row', 't1'); expect(agree(box, deed(box, told))).toBe('moved'); expect(deed(box, told).state).toBe('no')
  })
  it('is not what undo on a page takes back', () => { const box = open(); fine(box, 'say', { to: ['Lunch'], words: 'Soup' }); expect(box.canUndo).toBe(false) })
})

describe('the protocol', () => {
  const box = open(), ask = (method: string, params: object = {}, id: unknown = 1) => speak({ jsonrpc: '2.0', id, method, params }, box, 'scout') as { status: number; body: { result?: Record<string, never>; error?: { code: number; data?: unknown } } }, now = { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } }
  it('speaks this year’s revision: no handshake, results say they are complete', () => {
    expect(ask('server/discover', now).body.result).toMatchObject({ resultType: 'complete', supportedVersions: expect.arrayContaining(['2026-07-28', '2025-11-25']), capabilities: { tools: {} }, cacheScope: 'public' }); expect(ask('tools/list', now).body.result).toMatchObject({ resultType: 'complete', ttlMs: expect.any(Number) })
    expect(ask('tools/call', { ...now, name: 'look', arguments: {} }).body.result).toMatchObject({ resultType: 'complete', content: [{ type: 'text' }], _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'business-os' } } })
    expect(ask('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '1900-01-01' } })).toMatchObject({ status: 400, body: { error: { code: -32022, data: { requested: '1900-01-01' } } } }); expect(ask('nothing', now)).toMatchObject({ status: 404, body: { error: { code: -32601 } } })
  })
  it('and the older ones, which begin by shaking hands', () => { expect(ask('initialize', { protocolVersion: '2025-06-18' }).body.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'business-os' } }); expect(ask('initialize', { protocolVersion: 'later' }).body.result).toMatchObject({ protocolVersion: '2025-11-25' }); expect(ask('tools/list').body.result).not.toHaveProperty('resultType'); expect(speak({ jsonrpc: '2.0', method: 'notifications/initialized' }, box, 'scout')).toEqual({ status: 202 }) })
  it('and only so many letters come back from one question, whatever tool it was', () => {
    const page = 'x'.repeat(1_000_000), long = speak({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'find', arguments: { words: page } } }, box, 'scout') as { body: { result: { content: { text: string }[] } } }
    expect(long.body.result.content[0]!.text.length).toBeLessThan(401_000); expect(long.body.result.content[0]!.text).toMatch(/too much for one question/)
  })
  it('a tool that says no is an answer for the model, a tool that is not there is an error', () => { expect(ask('tools/call', { name: 'rows', arguments: { table: 'x' } }).body.result).toMatchObject({ isError: true }); expect(ask('tools/call', { name: 'x' }).body.error).toMatchObject({ code: -32602 }); expect(speak([], box, 'scout').status).toBe(400); expect(speak(null, box, 'scout').status).toBe(400) })
  it('the list is short enough to hand to any model, and only reading is called reading', () => { const usual = listFor(open()); expect(JSON.stringify(usual).length).toBeLessThan(60_000); expect(usual.map((one) => one.name)).not.toContain('stores'); expect(LIST.filter((one) => one.annotations.readOnlyHint).map((one) => one.name)).toEqual(['look', 'sku', 'totals', 'find', 'whose_yes', 'open', 'rows', 'free', 'post_links_report']) })
})

describe('an address in the words', () => {
  it('becomes the thing by its name, however an agent writes it, and only when it is there', () => {
    const box = open(); for (const said of ['page/plan', '[page/plan Plan for spring]', '[page/plan]', '[Plan for spring](page/plan)', '[the plan](page/plan)']) expect(linked(box, `See ${said}.`), said).toBe('See @[doc:plan].')
    for (const said of ['page/nowhere', 'https://common.example/page/plan', '@[doc:plan]', 'one page/two pages', 'https://a.example/row/t1']) expect(linked(box, said), said).toBe(said)
    say(box, 'say', { to: ['Projects'], words: 'It is ready: [page/plan Plan for spring], from row/t1' }); expect(box.all('message').at(-1)).toMatchObject({ room: 'work', words: 'It is ready: @[doc:plan], from @[row:t1]' })
  })
  it('reads its own deed back in words', () => { const box = open(), told = fine(box, 'put_rows', { table: 'tasks', rows: [{ row: 'Read the Vietnamese pages', values: { State: 'Done' } }] }), id = /deed\/([\w-]+)/.exec(told.text)![1]!; expect(fine(box, 'open', { what: `deed/${id}` }).text).toContain('Changed Read the Vietnamese pages') })
})

it('uses separate rolling limits by permission, charges every target and leaves replays and reads free', () => {
  const box = open({ delete: 'alone' })
  box.patch('person', 'scout', { trust: { hourly: { rows: 2, delete: 1 } } })
  const put = { table: 'Tasks', rows: [{ values: { Task: 'One' } }, { values: { Task: 'Two' } }], once: 'one' }
  const deed = fine(box, 'put_rows', put).deed
  expect(fine(box, 'put_rows', put).deed).toBe(deed)
  const again = () => say(box, 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Three' } }] })
  expect(again().text).toMatch(/hour/)
  fine(box, 'look')
  for (const what of [[], [''], ['   '], ['row/']]) expect(say(box, 'remove', { what }).wrong).toBe(true)
  expect(say(box, 'remove', { what: ['row/t1', 'row/t2'] }).wrong).toBe(true)
  expect(box.one('row', 't1')!.bin).toBeFalsy()
  fine(box, 'remove', { what: ['row/t1'] })
  expect(say(box, 'remove', { what: ['row/t2'] }).text).toMatch(/hour/)
  vi.advanceTimersByTime(3600000)
  expect(again().wrong).toBeFalsy()
})

it('counts direct job reports alongside messages without charging a job twice', async () => {
  const { fitsHour } = await import('../workspace/src/hands/fuse.ts')
  const box = open()
  const task = fine(box, 'give_job', { to: 'Quill', words: 'Write the spring letter' })
  const changes = deed(box, task).changes, job = changes.find(one => one.of === 'job')!
  const message = { id: 'next', item: 'next', of: 'message' as const, now: box.all('message')[0]!, was: null, by: 'scout', at: Date.now() }
  box.patch('person', 'scout', { trust: { hourly: { talk: changes.length + 1 } } })
  const agent = box.one('person', 'scout')!
  const ask = (ids: string[]) => fitsHour(box, agent, [message], undefined, Date.now(), { jobIds: () => ids })
  expect(ask([job.id])).toBe(true)
  expect(ask([job.id, 'direct-report'])).toBe(false)
})
