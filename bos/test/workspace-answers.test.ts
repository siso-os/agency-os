// @vitest-environment jsdom
// What needs you, in heaps, and an answer between the press and the deed: nothing is done before it goes, nothing is called done that is not, and taken back
// it never was.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { goNow, ToastProvider, useGrace, type GraceEnd, type GraceOptions } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { goingOf, setGoing } from '../workspace/src/answering.ts'
import { carry } from '../workspace/src/home/carry.ts'
import { bare } from '../workspace/src/bare.ts'
import { merged, type Fold } from '../workspace/src/base/folds.tsx'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Deed, Person } from '../workspace/src/base/model.ts'
import { rankOf } from '../workspace/src/base/need.ts'
import { agree, refuse } from '../workspace/src/hands/answer.ts'
import { fitted, heapsOf, lineOf, type Heap } from '../workspace/src/home/heaps.ts'
import { sentenceOf } from '../workspace/src/home/sentence.ts'
import { needsOf, type Need } from '../workspace/src/needs.ts'

const NOW = Date.now(), HOUR = 3_600_000, DAY = 24 * HOUR
beforeEach(() => { setLocale('en') })
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member', ...part })
const team = () => { const box = new Box(memorySource(), bare({ name: 'Test' })); for (const one of [person('hana'), person('leo'), person('priya'), person('scout', { agent: true, boss: 'me' })]) box.put('person', one); return box }
const need = (id: string, part: Partial<Need> = {}): Need => { const one = { id, title: id, href: `#/${id}`, at: NOW - HOUR, icon: null, of: 'time', ...part }; return { ...one, rank: part.rank ?? rankOf(one, NOW, 'me') } as Need }
const yes = (label = 'Yes', run: () => unknown = () => {}) => ({ yes: { label, run } }), no = (run: () => unknown = () => {}) => ({ no: { label: 'No', run } })
const said = (heaps: Heap[]) => heaps.map((one) => [one.id, ...one.lines.map((line) => line.one.id)])

it('uses the chosen name in Home and avoids saying it twice', () => {
  const box = team()
  box.put('person', person('hana', { name: 'Hana Suzuki', called: 'Han' }))
  expect(sentenceOf(box, need('timesheet', { by: 'hana' }), 'en')).toBe('Han has sent you a week of work.')
  expect(sentenceOf(box, need('Han sent a timesheet', { by: 'hana' }), 'en')).toBe('Han sent a timesheet.')
})

describe('in heaps', () => {
  it('puts all that one person asks in one place, in the order of the bell and of My day', () => {
    const box = team(), heaps = heapsOf(box, [need('young', { by: 'leo', ...yes(), of: 'calendar' }), need('days off', { by: 'hana', ...yes(), at: NOW - 8 * DAY }), need('post', { by: 'hana', ...yes(), unseen: true, of: 'posts' }), need('harm', { need: 'harm', by: 'priya' }), need('own', { task: true, need: 'late', until: NOW - 3 * DAY, ...yes('Done') })], NOW)
    expect(said(heaps)).toEqual([['who priya', 'harm'], ['who hana', 'days off', 'post'], ['who leo', 'young'], ['own', 'own']])
  })
  it('takes the same question from several as one, but never money, never what has to be looked at, never tasks', () => {
    const box = team(), weeks = ['hana', 'priya'].map((by) => need(`week ${by}`, { by, title: 'A week of work', ...yes() }))
    const [kind, ...rest] = heapsOf(box, [...weeks, need('bill 1', { by: 'leo', worth: 5_00, at: NOW - 2 * HOUR, of: 'money', ...yes() }), need('bill 2', { by: 'leo', worth: 7_00, of: 'money', ...yes() }), need('words 1', { by: 'scout', unseen: true, of: 'words', ...yes() }), need('words 2', { by: 'scout', unseen: true, of: 'words', ...yes() }), need('task 1', { task: true, ...yes('Done') }), need('task 2', { task: true, ...yes('Done') })], NOW).sort((a, z) => z.together.length - a.together.length)
    expect(kind).toMatchObject({ is: 'kind', who: ['hana', 'priya'] }); expect(kind!.together.map((one) => one.id)).toEqual(['week hana', 'week priya'])
    expect(rest.flatMap((one) => one.together)).toEqual([])
    // Whoever has waited longest, not the dearest.
    expect(rest.find((one) => one.id === 'who leo')!.lines.map((line) => line.one.id)).toEqual(['bill 1', 'bill 2'])
  })
  it('puts a line that is nothing but money where the sums stand, and leaves dates and hours alone', () => {
    const box = team(), of = (line: string) => { const { line: words, sum } = lineOf(box, need('x', { line })); return [words, sum] }
    expect(['$32,679.70', '1.380.000 ₫', '39:46', 'By 24 Jan', '$5 more'].map(of)).toEqual([[undefined, '$32,679.70'], [undefined, '1.380.000 ₫'], ['39:46', undefined], ['By 24 Jan', undefined], ['$5 more', undefined]])
  })
  it('shows whole heaps while there is room and tells the rest in one line', () => {
    const lines = (n: number) => Array.from({ length: n }, (_, at) => ({ one: need(`${at}`), words: '' })), heap = (id: string, n: number): Heap => ({ id, is: 'who', who: [], of: '', lines: lines(n), together: [] })
    const { shown, rest } = fitted([heap('a', 6), heap('b', 4), heap('c', 2), heap('d', 1)], 8, 3)
    expect(shown.map((one) => [one.heap.id, one.lines.length, one.more])).toEqual([['a', 3, 3], ['b', 4, 0], ['c', 1, 1]]); expect(rest.map((one) => one.id)).toEqual(['d'])
    expect(fitted([heap('a', 6)], 8, 3, new Set(['a'])).shown[0]!.lines).toHaveLength(6)
  })
})

describe('a row that goes', () => {
  const rows = (...ids: string[]): Fold<string>[] => ids.map((key) => ({ key, one: key })), key = (one: string) => one
  it('is still drawn where it stood, and comes back as itself', () => {
    const without = merged(rows('a', 'b', 'c'), ['a', 'c'], key)
    expect(without).toEqual([{ key: 'a', one: 'a' }, { key: 'b', one: 'b', gone: true }, { key: 'c', one: 'c' }])
    expect(merged(without, ['a', 'c', 'd'], key).map((one) => one.key)).toEqual(['a', 'b', 'c', 'd'])
    expect(merged(without, ['a', 'b', 'c'], key)[1]).toEqual({ key: 'b', one: 'b', came: true })
    expect(merged(rows('a', 'b'), ['b'], key)[0]).toMatchObject({ key: 'a', gone: true })
  })
})

describe('an answer on its way', () => {
  const wish = (box: Box, part: Partial<Deed> = {}): Deed => box.put('deed', { id: 'd', by: 'scout', at: NOW - HOUR, tool: 'x', state: 'asks', told: 'Tidy up', changes: [{ id: 'c', of: 'person', item: 'leo', by: 'scout', at: NOW, was: box.one('person', 'leo')!, now: { ...box.one('person', 'leo')!, role: 'Drives' } }], ...part })
  const asks = (box: Box) => () => box.all('deed').filter((one) => one.state === 'asks' && !one.yes?.some((each) => each.by === box.me)).map((one) => need(one.id, { href: '#/agents', by: one.by, title: one.told, yes: { label: 'Yes', run: () => agree(box, one) }, no: { label: 'No', run: () => refuse(box, one) } }))
  it('is out of the list and of every figure while the book still says that it is asked', () => {
    const box = team(), modules = [{ id: 'agents', icon: null, asks: asks(box) }] as never; wish(box)
    expect(needsOf(box, modules).yours).toHaveLength(1)
    setGoing(box, ['d'], 'yes'); expect(needsOf(box, modules).yours).toHaveLength(0); expect(box.one('deed', 'd')!.state).toBe('asks'); expect(box.one('person', 'leo')!.role).toBe('')
    setGoing(box, ['d']); expect(needsOf(box, modules).yours).toHaveLength(1); expect(goingOf(box).size).toBe(0)
  })
  it('does what was read, and says no when no was said', async () => {
    const box = team(); wish(box)
    expect(await carry(box, asks(box), asks(box)()[0]!, 'yes')).toEqual({ is: 'done' }); expect(box.one('person', 'leo')!.role).toBe('Drives')
    const other = team(); wish(other)
    expect(await carry(other, asks(other), asks(other)()[0]!, 'no')).toEqual({ is: 'done' }); expect(other.one('deed', 'd')!.state).toBe('no'); expect(other.one('person', 'leo')!.role).toBe('')
  })
  it('does not go to other words than those that were read, nor to what somebody answered first', async () => {
    const box = team(); wish(box); const was = asks(box)()[0]!
    box.patch('deed', 'd', { told: 'Tidy up and close the shop' })
    expect(await carry(box, asks(box), was, 'yes')).toEqual({ is: 'moved' }); expect(box.one('deed', 'd')!.state).toBe('asks'); expect(box.one('person', 'leo')!.role).toBe('')
    box.patch('deed', 'd', { state: 'no' })
    expect(await carry(box, asks(box), was, 'yes')).toEqual({ is: 'before' })
  })
  it('never calls done what waits for more people, what was refused, or what still stands there', async () => {
    const box = team(), held = { id: 'd', by: 'hana', at: NOW, tool: 'x', state: 'asks', told: 'Pay', changes: [], gates: ['g'], needs: 2 } as unknown as Deed; box.put('deed', held)
    const mine = need('d', { by: 'hana', title: 'Pay', yes: { label: 'Yes', run: () => box.patch('deed', 'd', { yes: [{ by: box.me, at: NOW }] }) } })
    expect(await carry(box, () => (box.one('deed', 'd')!.yes ? [] : [mine]), mine, 'yes')).toEqual({ is: 'in', more: 1 })
    const deaf = need('x', yes()); expect(await carry(box, () => [deaf], deaf, 'yes')).toEqual({ is: 'stuck' })
    const shut = new Box({ read: async () => ({}), write: async () => { throw new Error('The month is closed') } }, bare({ name: 'Test' })), one = need('y', { yes: { label: 'Yes', run: () => shut.put('person', person('mei')) } })
    expect(await carry(shut, () => [one], one, 'yes')).toMatchObject({ is: 'refused', why: 'The month is closed' })
  })
})

describe('six seconds in which nothing has happened', () => {
  let host: HTMLElement, root: ReturnType<typeof createRoot>, grace: (options: GraceOptions) => unknown
  const Page = () => { grace = useGrace(); return null }
  beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); vi.useFakeTimers(); host = document.body.appendChild(document.createElement('div')); root = createRoot(host); act(() => root.render(h(ToastProvider, null, h(Page)))) })
  afterEach(() => { act(() => { goNow(); root.unmount() }); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })
  const say = () => { const go = vi.fn((): GraceEnd => ({ title: 'Yes' })), back = vi.fn(); act(() => { grace({ title: 'Pay', line: 'Goes in a moment', go, back }) }); return { go, back } }
  it('goes by itself, and once', () => {
    const { go, back } = say(); act(() => { vi.advanceTimersByTime(5_800) }); expect(go).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(10_000) }); expect(go).toHaveBeenCalledTimes(1); expect(back).not.toHaveBeenCalled()
  })
  it('taken back with Ctrl Z it never goes, and the last one is taken back first', () => {
    const first = say(), last = say()
    act(() => { dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true })) })
    expect(last.back).toHaveBeenCalledTimes(1); expect(first.back).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(20_000) }); expect(last.go).not.toHaveBeenCalled(); expect(first.go).toHaveBeenCalledTimes(1)
  })
  it('is not lost when the page is left', () => {
    const { go } = say(); act(() => { dispatchEvent(new Event('pagehide')) }); expect(go).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(20_000) }); expect(go).toHaveBeenCalledTimes(1)
  })
})
