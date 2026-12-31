// @vitest-environment jsdom
// Automations: what sets one off, what it does, and that it never does it twice, never answers itself and never runs away.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Act, Change, Held, Rule, Table, When } from '../workspace/src/base/model.ts'
import { wakeWaiting, after, due, example, fill, isWhole, MOST, run, SETTLE, would } from '../workspace/src/rules/run.ts'
import { readyRules } from '../workspace/src/rules/ready.ts'
import { watchRules } from '../workspace/src/rules/watch.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { makeRow, rename, setValue } from '../workspace/src/fields/values.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00') }) })
const now = () => Date.now(), HOUR = 3_600_000, DAY = 24 * HOUR
const JOBS: Table = { id: 'jobs', name: 'Jobs', one: 'job', icon: 'Wrench', order: 1, by: 'me', at: 0, views: [], fields: [
  { id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'new', label: 'New', tone: 'info' }, { id: 'done', label: 'Done', tone: 'ok' }] },
  { id: 'who', name: 'Who', type: 'person' }, { id: 'due', name: 'Due', type: 'date', due: true }, { id: 'price', name: 'Price', type: 'money' }] }
const NOTES: Table = { ...JOBS, id: 'notes', name: 'Notes', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'job', name: 'Job', type: 'link', to: 'jobs' }] }
const tell: Act = { id: 'a', do: 'tell', who: ['@who'], words: '{Name}, due {Due}' }
const rule = (when: When, then: Act[] = [tell], part: Partial<Rule> = {}): Rule => ({ id: 'r', on: true, when, tests: [], then, by: 'me', at: now(), since: now(), ...part })
const open = (...rules: Rule[]) => { const box = new Box(memorySource(), { ...bare({ name: 'Test' }), table: [JOBS, NOTES], person: [...bare().person!, { id: 'hana', name: 'Hana Sato', role: 'Florist', team: '', email: '', access: 'member' }, { id: 'scout', name: 'Scout', role: '', team: '', email: '', access: 'member', agent: true }], rule: rules } as Held); return box }
const told = (box: Box) => box.all('notice').map((one) => `${one.to}: ${one.words}`)
const pass = (ms: number) => vi.setSystemTime(now() + ms)

describe('what sets it off', () => {
  it('a field becomes a value: once each time, and not when something else in the row changes', () => {
    const box = open(rule({ is: 'becomes', table: 'jobs', field: 'state', value: 'done' })); watchRules(box)
    const row = makeRow(box, box.one('table', 'jobs')!, { name: 'Roof', who: ['hana'], due: '2026-12-24' })
    expect(told(box)).toEqual([]); setValue(box, row, 'state', 'done'); expect(told(box)).toEqual(['hana: Roof, due 24 Dec'])
    setValue(box, row, 'price', 20); expect(told(box)).toHaveLength(1)
    setValue(box, row, 'state', 'new'); setValue(box, row, 'state', 'done'); expect(told(box)).toHaveLength(2)
  })
  it('a person is put on something: the one who is new on it', () => {
    const box = open(rule({ is: 'becomes', table: 'jobs', field: 'who' })); watchRules(box)
    const row = makeRow(box, box.one('table', 'jobs')!, { name: 'Roof' }); setValue(box, row, 'who', ['hana']); expect(told(box)).toEqual(['hana: Roof, due'])
  })
  it('a new row: after it has been left alone, with a name, and only if it is so', () => {
    const box = open(rule({ is: 'added', table: 'jobs' }, [{ ...tell, who: ['*owners'], words: '{Name}' }], { tests: [{ field: 'price', is: 'over', value: 100 }] })), jobs = box.one('table', 'jobs')!
    const row = makeRow(box, jobs); pass(SETTLE + 1); expect(due(box)).toEqual([])
    setValue(box, row, 'name', 'Roof'); expect(due(box)).toEqual([]); pass(SETTLE + 1); expect(due(box)).toEqual([])
    setValue(box, row, 'price', 200); pass(SETTLE + 1); for (const fire of due(box)) run(box, fire)
    expect(told(box)).toEqual(['me: Roof']); expect(due(box)).toEqual([])
  })
  it('rows from before it was switched on stay as they are', () => {
    const box = open(), jobs = box.one('table', 'jobs')!; makeRow(box, jobs, { name: 'Old' }); pass(DAY); box.put('rule', rule({ is: 'added', table: 'jobs' })); makeRow(box, jobs, { name: 'New' }); pass(SETTLE + 1)
    expect(due(box).map((fire) => fire.row!.values.name)).toEqual(['New'])
  })
  it('a date: on its day, in the morning, caught up with after a closed weekend, not once it is done, and again if it moves', () => {
    const box = open(rule({ is: 'day', table: 'jobs', field: 'due', days: 1 }, [tell], { since: now() - 30 * DAY })), jobs = box.one('table', 'jobs')!, row = makeRow(box, jobs, { name: 'Roof', who: ['hana'], due: '2026-12-23' })
    expect(due(box)).toEqual([]); vi.setSystemTime(new Date('2026-12-24T07:30:00')); expect(due(box)).toEqual([]); vi.setSystemTime(new Date('2026-12-26T09:00:00')); expect(due(box)).toHaveLength(1)
    setValue(box, row, 'state', 'done'); expect(due(box)).toEqual([]); setValue(box, row, 'state', 'new'); for (const fire of due(box)) run(box, fire); expect(due(box)).toEqual([])
    setValue(box, row, 'due', '2026-12-28'); expect(due(box)).toEqual([]); vi.setSystemTime(new Date('2026-12-29T09:00:00')); expect(due(box)).toHaveLength(1)
    vi.setSystemTime(new Date('2027-01-20T09:00:00')); expect(due(box)).toEqual([])
  })
  it('a set time: the last one it missed, not all of them', () => {
    const box = open(rule({ is: 'round', repeat: { every: 'day' }, start: '2026-12-20', time: '09:00' }, [{ id: 'a', do: 'page', words: 'Day {Today}' }]))
    expect(due(box)).toEqual([]); vi.setSystemTime(new Date('2026-12-24T08:59:00')); expect(due(box)).toEqual([]); vi.setSystemTime(new Date('2026-12-27T09:00:00')); expect(due(box).map((fire) => fire.id)).toEqual(['r.2026-12-27'])
    for (const fire of due(box)) run(box, fire); expect(box.all('doc').at(-1)!.title).toBe('Day 27 Dec'); expect(due(box)).toEqual([])
  })
  it('a word in a room: whole words, any of them, not what a rule said', () => {
    const box = open(rule({ is: 'said', words: 'urgent, gấp' }, [{ ...tell, who: ['*owners'], words: '{Who}: {Words}' }])); watchRules(box); const say = (id: string, words: string, part = {}) => box.put('message', { id, room: 'everyone', by: 'hana', at: now(), words, marks: {}, ...part })
    say('1', 'Insurgently yours'); say('2', 'URGENT: water!'); say('3', 'Viec nay gap lam'); say('4', 'urgent', { via: 'other' }); expect(told(box)).toEqual(['me: Hana Sato: URGENT: water!', 'me: Hana Sato: Viec nay gap lam'])
  })
  it('days off, a new person, a late invoice', () => {
    const owners = (words: string): Act => ({ id: 'a', do: 'tell', who: ['*owners'], words })
    const box = open(rule({ is: 'off' }, [owners('{Who} {From}')], { id: 'off' }), rule({ is: 'joins' }, [owners('Hello {Who}')], { id: 'joins' }), rule({ is: 'late' }, [owners('{Who} {Number}')], { id: 'late', since: now() - 9 * DAY })); watchRules(box)
    box.put('leave', { id: 'l', who: 'hana', from: '2026-12-28', until: '2026-12-29', kind: 'holiday', state: 'asked', at: 1 }); box.patch('leave', 'l', { state: 'yes' }); box.put('person', { id: 'leo', name: 'Leo', role: '', team: '', email: '', access: 'member' }); box.put('person', { id: 'bot', name: 'Bot', role: '', team: '', email: '', access: 'member', agent: true })
    const bill = { way: 'in' as const, who: 'Quay', lines: [], tax: '0', currency: 'GBP', sent: '2026-12-01', by: 'me', at: 0 }; box.put('bill', { ...bill, id: 'b1', number: '7', due: '2026-12-22', state: 'sent' }); box.put('bill', { ...bill, id: 'b2', number: '8', due: '2026-12-22', state: 'paid' }); box.put('bill', { ...bill, id: 'b3', number: '9', due: '2026-12-23', state: 'sent' })
    for (const fire of due(box)) run(box, fire)
    expect(told(box)).toEqual(['me: Hana Sato 28 Dec', 'me: Hello Leo', 'me: Quay 7'])
  })
})
describe('what it does', () => {
  it('everything, linked to what set it off, and undo gives back only what the person did', () => {
    const then: Act[] = [tell, { id: 'b', do: 'say', room: 'everyone', words: '{Name}' }, { id: 'c', do: 'set', field: 'due', value: '@today' }, { id: 'd', do: 'add', table: 'notes', words: 'About {name}' }, { id: 'e', do: 'job', agent: 'scout', words: 'Ask about {Name}' }, { id: 'f', do: 'page', template: 'looking-back', words: 'After {Name}' }]
    const box = open(rule({ is: 'becomes', table: 'jobs', field: 'state', value: 'done' }, then)); watchRules(box); const row = makeRow(box, box.one('table', 'jobs')!, { name: 'Roof', who: ['hana'] }); setValue(box, row, 'state', 'done')
    const ran = box.all('ran')[0]!; expect(ran.did.map((one) => one.wrong)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]); expect(ran.did.map((one) => one.made?.of)).toEqual([undefined, 'room', undefined, 'row', 'job', 'doc'])
    expect(box.one('row', row.id)!.values.due).toBe('2026-12-23'); expect(box.all('row').find((one) => one.table === 'notes')!.values).toEqual({ name: 'About Roof', job: [row.id] }); expect(box.all('job')[0]).toMatchObject({ title: 'Ask about Roof', state: 'waiting', on: { of: 'row', id: row.id } }); expect(box.all('doc').at(-1)).toMatchObject({ title: 'After Roof' }); expect(box.all('message')[0]).toMatchObject({ words: 'Roof', via: 'r', carries: { id: row.id } })
    box.undo(); expect(box.one('row', row.id)!.values).toMatchObject({ state: 'new', due: '2026-12-23' }); expect(box.all('ran')).toHaveLength(1)
  })
  it('two pages that both do it make one thing', () => {
    const box = open(rule({ is: 'added', table: 'jobs' }, [{ id: 'd', do: 'add', table: 'notes', words: '{Name}' }])); makeRow(box, box.one('table', 'jobs')!, { name: 'Roof' }); pass(SETTLE + 1); const [fire] = due(box); run(box, fire!); run(box, fire!); const other = open(); other.hear(box.changes); run(other, fire!)
    expect(box.all('row')).toHaveLength(2); expect(other.all('row')).toHaveLength(2)
  })
  it('says what is missing and does the rest', () => {
    const box = open(rule({ is: 'becomes', table: 'jobs', field: 'state', value: 'done' }, [{ id: 'a', do: 'say', room: 'gone', words: 'x' }, tell, { ...tell, id: 'z', who: ['*owners'] }])); watchRules(box); setValue(box, makeRow(box, box.one('table', 'jobs')!, { name: 'Roof' }), 'state', 'done')
    expect(box.all('ran')[0]!.did.map((one) => !!one.wrong)).toEqual([true, true, false]); expect(told(box)).toEqual(['me: Roof, due'])
  })
})
describe('it cannot run away', () => {
  it('a rule never answers to what it did itself, nor two of them to each other for ever', () => {
    const swap = (id: string, from: string, to: string): Rule => rule({ is: 'becomes', table: 'jobs', field: 'state', value: from }, [{ id: 'a', do: 'set', field: 'state', value: to }], { id })
    const box = open(swap('one', 'done', 'new'), swap('two', 'new', 'done'), rule({ is: 'added', table: 'jobs' }, [{ id: 'a', do: 'add', table: 'jobs', words: '{Name}+' }], { id: 'more' })); watchRules(box)
    const row = makeRow(box, box.one('table', 'jobs')!, { name: 'Roof', state: 'done' }); expect(box.one('row', row.id)!.values.state).toBe('done'); expect(box.all('ran')).toHaveLength(2)
    for (let n = 0; n < 5; n++) { pass(SETTLE + 1); for (const fire of due(box)) run(box, fire) }
    expect(box.all('row').map((one) => one.values.name)).toEqual(['Roof', 'Roof+'])
  })
  it(`is switched off after ${MOST} runs in ten minutes, and its maker is told`, () => {
    const box = open(rule({ is: 'added', table: 'jobs' }, [{ ...tell, who: ['hana'] }])), jobs = box.one('table', 'jobs')!; box.together(() => { for (let n = 0; n < MOST + 20; n++) makeRow(box, jobs, { name: `Job ${n}` }) }); pass(SETTLE + 1); for (const fire of due(box)) run(box, fire)
    expect(box.one('rule', 'r')!.on).toBe(false); expect(box.all('notice').filter((one) => one.to === 'hana')).toHaveLength(MOST); expect(box.all('notice').filter((one) => one.to === 'me')).toHaveLength(1)
  })
  it('switched off it does nothing, and somebody else’s edit is theirs to answer', () => {
    const box = open(rule({ is: 'becomes', table: 'jobs', field: 'state', value: 'done' }, [tell], { on: false }), rule({ is: 'joins' }, [{ ...tell, who: ['*owners'] }], { id: 'j' })); watchRules(box); setValue(box, makeRow(box, box.one('table', 'jobs')!, { name: 'Roof', who: ['hana'] }), 'state', 'done')
    box.hear([{ id: 'c', of: 'person', item: 'x', now: { id: 'x', name: 'X', role: '', team: '', email: '', access: 'member' }, was: null, by: 'x', at: now() } as Change]); expect(box.all('ran')).toEqual([])
  })
})
describe('its words', () => {
  it('follow a field that gets another name, and leave nothing behind for one that is not there', () => {
    const box = open(rule({ is: 'added', table: 'jobs' })); rename(box, box.one('table', 'jobs')!, 'Deadline', box.one('table', 'jobs')!.fields[3]!); const [act] = box.one('rule', 'r')!.then; expect(act).toMatchObject({ words: '{Name}, due {Deadline}' })
    const row = makeRow(box, box.one('table', 'jobs')!, { name: 'Roof', price: 1200 }); expect(fill(box, '{Name} {Nothing} costs {price}', { row, facts: {} })).toBe('Roof costs $1,200')
  })
})
describe('the ready ones', () => {
  it.each(['en', 'vi'] as const)('stand on what is here, are whole, and look right with a real row (%s)', (lang) => {
    setLocale(lang); const box = new Box(memorySource(), sample({ lang })), all = readyRules(box, lang, '2026-12-23'); expect(all.length).toBeGreaterThan(9)
    for (const one of all) { const full: Rule = { ...rule({ is: 'off' }), ...one.rule }; expect(isWhole(box, full), one.id).toBe(true); const fire = example(box, full)!; expect(fire, one.id).toBeTruthy(); for (const act of full.then) { const did = would(box, act, fire); expect(did.wrong, `${one.id} ${act.do}`).toBeFalsy(); if ('words' in act) expect(did.words, one.id).toBeTruthy(); expect(did.words ?? '').not.toMatch(/[{}]/) } }
  })
  it('an empty workspace offers only what it can do', () => { const box = new Box(memorySource(), bare()); for (const one of readyRules(box, 'en', '2026-12-23')) expect(isWhole(box, { ...rule({ is: 'off' }), ...one.rule }), one.id).toBe(true) })
  it('every one of the example company is whole', () => { const box = new Box(memorySource(), sample()); for (const one of box.all('rule')) expect(isWhole(box, one), one.id).toBe(true); expect(after(box, { id: 'c', of: 'row', item: 'x', now: null, was: null, by: '', at: 0 })).toEqual([]) })
})

it('ignores stale generations and only reads an indexed run when waking a case', () => {
  const r = rule({ is: 'joins' }, [{ id: 'w', do: 'wait', for: { is: 'for', count: 1, unit: 'hours' } }, tell])
  const box = open(r)
  run(box, { rule: r, id: 'one', facts: {} })
  const all = vi.spyOn(box, 'all')
  const wake = (generation: number) => wakeWaiting(box, undefined, now() + 2 * HOUR, undefined, undefined, undefined,
    [{ runId: 'one', jobId: '', generation, stepPath: '0', answered: false }])
  expect(wake(0)).toBe(0)
  expect(box.one('ran', 'one')?.state).toBe('waiting')
  expect(wake(1)).toBe(1)
  expect(all).not.toHaveBeenCalledWith('ran')
  expect(wake(1)).toBe(0)
})
