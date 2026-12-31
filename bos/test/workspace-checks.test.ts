// Lists that come round: when, for whom, what counts as done; and the plain way to write one.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { configureRegion, setLocale } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { GLYPHS } from '../workspace/src/base/glyph.tsx'
import type { Checklist, Table } from '../workspace/src/base/model.ts'
import { fromReady, lineOf, READY, stepsOf } from '../workspace/src/checks/ready.ts'
import { answerStep, beginFor, byDay, daysOf, doneIn, fallsOn, figuresOf, finish, isLate, isOff, dayOf, makeList, marksOf, open, roundAt, roundOf, roundsNow, today } from '../workspace/src/checks/rounds.ts'
import { bare } from '../workspace/src/bare.ts'
import { setValues } from '../workspace/src/fields/values.ts'

beforeAll(async () => { await bringAsks() })

beforeEach(() => { setLocale('en'); configureRegion({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }); vi.useFakeTimers({ now: new Date('2026-12-23T08:30:00') }) })
const start = (part: Partial<Checklist> = {}) => { const box = new Box(memorySource(), bare({ name: 'Test' })), list = makeList(box, { name: 'Opening', steps: stepsOf('Lights on\nFridge [0..5 °C]\nAnything? [words] ~'), start: '2026-12-01', time: '09:00', ...part }); return { box, list, now: () => roundsNow(box)[0]! } }

describe('writing one', () => {
  it('a line is a step, and brackets say how it is answered', () => {
    expect(stepsOf('- [ ] Lights on // both switches\n2. Fridge [0..5 °C]\n* Freezer [..-18 °C]\nCounted [items]\nTill [number]\nThe floor? [Good / Wet]\nBefore [photo]\n\nAnything? [words] ~', (n) => `${n}`)).toEqual([
      { id: '0', words: 'Lights on', help: 'both switches', ask: 'tick' }, { id: '1', words: 'Fridge', ask: 'number', least: 0, most: 5, unit: '°C' }, { id: '2', words: 'Freezer', ask: 'number', most: -18, unit: '°C' }, { id: '3', words: 'Counted', ask: 'number', unit: 'items' }, { id: '4', words: 'Till', ask: 'number' },
      { id: '5', words: 'The floor?', ask: 'choice', choices: ['Good', 'Wet'] }, { id: '6', words: 'Before', ask: 'photo' }, { id: '7', words: 'Anything?', ask: 'words', free: true }])
  })
  it.each(READY)('$id reads the same in both languages, and back as text', (one) => {
    const [en, vi] = [fromReady(one, 'en'), fromReady(one, 'vi')]; expect(vi.steps!.map((step) => [step.ask, step.least, step.most, !!step.free])).toEqual(en.steps!.map((step) => [step.ask, step.least, step.most, !!step.free])); expect(Object.keys(GLYPHS)).toContain(one.icon.split(':')[0])
    expect(stepsOf(en.steps!.map(lineOf).join('\n'))).toEqual(en.steps); expect(en.steps!.some((step) => /[[\]~]|\/\//.test(step.words)), 'a mark left in the words').toBe(false)
  })
})
describe('when it comes round', () => {
  it('on its days only, from the day it began', () => {
    const { list } = start({ repeat: { every: 'week', days: [1, 3] } }); expect(daysOf(list, '2026-11-01', '2026-12-10')).toEqual(['2026-12-02', '2026-12-07', '2026-12-09']); expect([fallsOn(list, '2026-12-23'), fallsOn(list, '2026-12-24')]).toEqual([true, false])
  })
  it('over the change of the clocks', () => { const { list } = start({ start: '2026-03-01' }); expect(daysOf(list, '2026-03-27', '2026-04-01')).toEqual(['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31', '2026-04-01']) })
  it('nothing is kept until somebody begins; a list that changes leaves a round that was begun as it was', () => {
    const { box, list, now } = start(); expect(box.all('round')).toEqual([]); answerStep(box, now().round, list.steps[0]!.id, true); expect(box.all('round')).toHaveLength(1)
    box.patch('list', list.id, { steps: stepsOf('Something else') }); expect(now().round.steps).toHaveLength(3); expect(roundOf(box.one('list', list.id)!, '2026-12-24').steps).toHaveLength(1); box.undo(); box.undo(); expect(box.all('round')).toEqual([])
  })
  it('late once its hour has passed, and never after it is finished', () => { const { list, now } = start(); expect(isLate(list, now().round)).toBe(false); vi.setSystemTime(new Date('2026-12-23T09:01:00')); expect(isLate(list, now().round)).toBe(true); expect(isLate(list, { ...now().round, done: 1 })).toBe(false) })
  it('one begun for somebody stands until it is finished, whatever the day', () => {
    const { box, list } = start({ repeat: { every: 'never' }, start: '2026-01-01' }); expect(roundsNow(box)).toEqual([]); const round = beginFor(box, list, { of: 'person', id: 'me' }); expect(byDay(round)).toBe(false); vi.setSystemTime(new Date('2026-12-30T09:00:00')); expect(roundsNow(box)).toHaveLength(1); expect(marksOf(box, list, 30)).toEqual([])
  })
})
describe('one for each, and once', () => {
  const people = (box: Box) => { for (const id of ['ann', 'bob']) box.put('person', { ...box.one('person', 'me')!, id, name: id }) }
  it('a list everybody does for themselves has a round for each of them, and asks each for their own', () => {
    const { box, list } = start({ who: ['me', 'ann'], each: true }); people(box); const mine = () => roundsNow(box); expect(mine().map((one) => one.round.id)).toEqual([`${list.id}.2026-12-23.me`]); expect(byDay(mine()[0]!.round)).toBe(true); expect(roundsNow(box, Date.now(), 'bob')).toEqual([])
    for (const step of list.steps) answerStep(box, mine()[0]!.round, step.id, step.ask === 'number' ? 3 : 'x'); finish(box, mine()[0]!.round); expect(dayOf(box, list, today()).map((one) => [one.who, !!one.done])).toEqual([['me', true], ['ann', false]]); expect(marksOf(box, list, 1)[0]!.state).toBe('begun')
    expect(roundAt(box, list, '2026-12-23', 'ann')).toMatchObject({ who: 'ann', at: 0 }); expect(roundAt(box, list, '2026-12-23.me', 'ann').done).toBeTruthy(); box.patch('person', 'ann', { left: 1 }); expect(marksOf(box, list, 1)[0]!.state).toBe('done')
  })
  it('the day is the day where the house is, and so is the hour', () => {
    configureRegion({ timeZone: 'Asia/Ho_Chi_Minh' }); vi.setSystemTime(new Date('2026-12-23T18:30:00Z')); const { list, now } = start(); expect(today()).toBe('2026-12-24'); expect(isLate(list, now().round)).toBe(false); vi.setSystemTime(new Date('2026-12-24T02:01:00Z')); expect(today()).toBe('2026-12-24'); expect(isLate(list, now().round)).toBe(true); configureRegion({ timeZone: 'America/New_York' }); expect(today()).toBe('2026-12-23')
  })
  it('a month without that day takes its last one, and the next month has the day again', () => {
    const { list } = start({ start: '2026-01-31', repeat: { every: 'month' } }); expect(daysOf(list, '2026-01-01', '2026-06-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']); expect(daysOf({ ...list, start: '2027-12-31' }, '2028-02-01', '2028-02-29')).toEqual(['2028-02-29'])
  })
  it('nobody looks further back than four hundred days', () => { const { list } = start({ start: '2001-01-01' }); expect(daysOf(list, '2001-01-01', '2026-12-23')).toHaveLength(401) })
  it('a task that comes back is made once for its day, whoever finishes it and however often', () => {
    const table: Table = { id: 'todo', name: 'Todo', icon: 'ListTodo', order: 1, by: 'me', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'words' }, { id: 'is', name: 'Is', type: 'choice', options: [{ id: 'open', name: 'Open', tone: 'info' }, { id: 'done', name: 'Done', tone: 'ok' }] }, { id: 'due', name: 'Due', type: 'date', due: true }] } as unknown as Table
    const make = () => { const box = new Box(memorySource(), bare({ name: 'Test' })); box.put('table', table); box.put('row', { id: 'pay', table: 'todo', order: 1, by: 'me', at: 1, made: 1, values: { name: 'Pay the rent', is: 'open', due: '2027-01-31' }, again: { repeat: { every: 'month' }, start: '2027-01-31' } }); return box }
    const done = (box: Box, id: string) => { const row = box.one('row', id)!; setValues(box, row, { ...row.values, is: 'done' }) }, ids = (box: Box) => box.all('row').map((one) => [one.id, one.values.due, one.values.is])
    const [one, two] = [make(), make()]; done(one, 'pay'); done(two, 'pay'); expect(ids(one)).toEqual([['pay', '2027-01-31', 'done'], ['pay.2027-02-28', '2027-02-28', 'open']]); expect(ids(two)).toEqual(ids(one)); done(one, 'pay'); expect(one.all('row')).toHaveLength(2)
    done(one, 'pay.2027-02-28'); expect(ids(one).at(-1)).toEqual(['pay.2027-03-31', '2027-03-31', 'open'])
  })
})
describe('what counts', () => {
  it('a figure outside its band only counts with a word about it, and one that may stay open does not hold it up', () => {
    const { box, list, now } = start(), [lights, fridge] = list.steps; answerStep(box, now().round, lights!.id, true); answerStep(box, now().round, fridge!.id, 9)
    expect([isOff(fridge!, 9), isOff(fridge!, 5), isOff(fridge!, 0)]).toEqual([true, false, false]); expect(open(now().round).map((step) => step.words)).toEqual(['Fridge']); finish(box, now().round); expect(now().round.done).toBeUndefined()
    answerStep(box, now().round, fridge!.id, 9, 'Door was open'); expect(open(now().round)).toEqual([]); expect(doneIn(now().round)).toBe(2); finish(box, now().round); expect(now().round).toMatchObject({ by: 'me' }); expect(now().round.done).toBeTruthy()
  })
  it('zero is an answer; taking an answer back opens the step', () => { const { box, list, now } = start(), id = list.steps[1]!.id; answerStep(box, now().round, id, 0); expect(doneIn(now().round)).toBe(1); answerStep(box, now().round, id, null); expect(doneIn(now().round)).toBe(0) })
  it('the last days: done, missed, begun; a figure as a line', () => {
    const { box, list } = start({ start: '2026-12-20' }); for (const [day, value] of [['2026-12-20', 3], ['2026-12-22', 7]] as const) { const round = roundOf(list, day); answerStep(box, round, list.steps[1]!.id, value) } box.patch('round', `${list.id}.2026-12-20`, { done: 1 })
    const marks = marksOf(box, list, 14); expect(marks.map((one) => [one.day.slice(8), one.state, one.off])).toEqual([['20', 'done', false], ['21', 'missed', false], ['22', 'missed', true], ['23', 'ahead', false]]); expect(figuresOf(marks, list.steps[1]!.id).map((one) => one.value)).toEqual([3, 7])
    box.patch('list', list.id, { repeat: { every: 'week', days: [5] }, start: today() }); expect(marksOf(box, box.one('list', list.id)!, 14).map((one) => one.day.slice(8))).toEqual(['20', '22'])
  })
  it('asks whoever is named, until it is finished', () => { const { box, list } = start({ who: ['me'] }), asks = () => modulesFor('en').find((one) => one.id === 'checks')!.asks!(box); expect(asks().map((one) => [one.title, one.line])).toEqual([['Opening', '0/3 · by 09:00']]); box.me = 'other'; expect(asks()).toEqual([]); box.me = 'me'; box.put('round', { ...roundOf(list, today()), done: 1 }); expect(asks()).toEqual([]) })
})
