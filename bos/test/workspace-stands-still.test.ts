// @vitest-environment jsdom
// Money is never agreed to from a list, and a row that was answered keeps its place until it is settled: so no second press can fall on another question.
import { readFileSync } from 'node:fs'
import { act, createElement as h, Fragment } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { goNow, ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { goingOf } from '../workspace/src/answering.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Bill, Person, Turn } from '../workspace/src/base/model.ts'
import { Asks } from '../workspace/src/home/asks.tsx'
import { First } from '../workspace/src/home/first.tsx'
import { again, heapsOf, isMoney, mayPress } from '../workspace/src/home/heaps.ts'
import { standing } from '../workspace/src/home/still.ts'
import { ModulesContext, type Ask, type Module } from '../workspace/src/modules.tsx'
import type { Need } from '../workspace/src/needs.ts'

const NOW = Date.now(), HOUR = 3_600_000
const person = (id: string): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member' })
const house = () => { const box = new Box(memorySource(), bare({ name: 'Test' })); for (const id of ['hana', 'leo', 'priya']) box.put('person', person(id)); return box }
const need = (id: string, part: Partial<Need> = {}): Need => ({ id, title: id, href: `#/${id}`, at: NOW - HOUR, icon: null, of: 'time', rank: 'waits', yes: { label: 'Yes', run: () => {} }, ...part }) as Need
const bill = (id: string) => ['bill', { id } as Bill] as ['bill', Bill]
beforeEach(() => { setLocale('en') })

describe('money', () => {
  it('is never answered where it stands, however its sum is told', () => {
    const box = house(), may = (part: Partial<Need>) => mayPress(box, need('x', part))
    expect([may({}), may({ of: 'money', worth: 5_00 }), may({ of: 'agents', worth: Infinity }), may({ of: 'money', whole: [bill('a'), bill('b')] }), may({ of: 'flow', line: '$18,922.15' }), may({ of: 'flow', line: '1.380.000 ₫' }), may({ unseen: true }), may({ yes: undefined })]).toEqual([true, false, false, false, false, false, false, false])
    // A week of hours pays nobody yet, whatever it comes to.
    expect([isMoney(box, need('x', { of: 'money', line: '39:46' })), may({ worth: 1_380_00, title: 'A week of work' })]).toEqual([false, true])
  })
})
describe('the list', () => {
  it('keeps every place, with each question as it is now, and what came since stays out', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => need(id)), now = need('c', { title: 'Changed' })
    expect(standing([a!, b!, c!], [now, need('new'), a!]).map((one) => [one.id, one.title])).toEqual([['a', 'a'], ['b', 'b'], ['c', 'Changed']])
  })
  it('keeps its heaps, though what stands in them would be put in another order', () => {
    const box = house(), all = [need('a', { by: 'hana', at: NOW - 3 * HOUR }), need('b', { by: 'leo', at: NOW - 2 * HOUR, of: 'flow' }), need('c', { by: 'hana', unseen: true })], was = heapsOf(box, all, NOW), late = need('b', { by: 'leo', of: 'flow', rank: 'late', until: NOW - HOUR, title: 'Late' })
    const now = again(box, was, [all[2]!, late, all[0]!]); expect(now.map((one) => one.id)).toEqual(was.map((one) => one.id)); expect(now.flatMap((one) => one.lines).find((one) => one.one.id === 'b')!.words).toBe('Late')
  })
})
describe('on the first page', () => {
  let turn = 0, outgoing = false
  let host: HTMLElement, root: ReturnType<typeof createRoot>, box: Box, ran: string[], open: string[], eyes: ((seen: boolean) => void)[] = []
  const boxes = () => document.querySelectorAll('[data-grace]').length, undos = () => document.querySelectorAll('[data-undo]').length + boxes()
  const row = (id: string) => host.querySelector<HTMLElement>(`[data-row="${id}"]`)!, order = () => [...host.querySelectorAll<HTMLElement>('[data-row]')].filter((one) => !one.closest('[data-gone]')).map((one) => one.dataset.row), press = (id: string, say: string) => act(() => { row(id).querySelector<HTMLElement>(`[data-${say}]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })) }), wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  const sees = (seen: boolean) => act(() => { for (const tell of eyes) tell(seen) })
  /** Waits for the box itself, two seconds at most. */
  const until = async (many: number) => { for (let left = 20; left && boxes() !== many; left--) await wait(100); return boxes() }
  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); vi.useFakeTimers({ now: NOW })
    // A window in which every row can be seen until the test says otherwise. A rolling figure watches for itself too, so all who watch are told.
    eyes = []
    vi.stubGlobal('IntersectionObserver', class { on: Element[] = []; constructor(tell: (all: { target: Element; isIntersecting: boolean }[]) => void) { eyes.push((seen) => { if (this.on.length) tell(this.on.map((target) => ({ target, isIntersecting: seen }))) }) } observe(one: Element) { this.on.push(one) } disconnect() { this.on = [] } })
    // The clock of a page only goes on, and each test begins its own at nothing: this one starts well after the one before.
    await vi.advanceTimersByTimeAsync(20_000 * ++turn)
    outgoing = false; box = house(); ran = []; open = ['bills', 'leave', 'swap', 'trip']
    const ask = (id: string, by: string, part: Partial<Ask> = {}): Ask => ({ id, title: id, by, at: NOW - HOUR, href: '#/outside', yes: { label: 'Yes', run: () => { ran.push(id); open = open.filter((one) => one !== id); box.patch('person', 'hana', { role: id }) } }, no: { label: 'No', run: () => {} }, ...part })
    const all = [ask('bills', 'leo', { need: 'harm', worth: 18_922_15, whole: ['a', 'b', 'c', 'd'].map(bill) }), ask('leave', 'hana', { at: NOW - 9 * HOUR }), ask('swap', 'priya', { at: NOW - 8 * HOUR }), ask('trip', 'leo', { at: NOW - 7 * HOUR })]
    const module = { id: 'outside', label: 'Outside', icon: null, page: () => null, asks: () => all.filter((one) => open.includes(one.id)).map(one => outgoing && one.id === 'leave' ? { ...one, changes: [{ id: 'change', by: 'hana', item: 'reply', at: NOW, of: 'turn', was: null, now: { way: 'out' } as Turn }] } : one) } as unknown as Module
    host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: [module] }, h(Fragment, null, h(First), h(Asks)))))); await vi.advanceTimersByTimeAsync(50) })
  })
  afterEach(() => { act(() => { goNow(); root.unmount() }); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })
  it('has its first line from the first drawing, and only the one that takes its place comes up from below, never from see-through', async () => {
    const line = () => host.querySelector<HTMLElement>('.ws-first-one')!; expect([line().dataset.row, line().dataset.next]).toEqual(['bills', undefined])
    open = open.filter((one) => one !== 'bills'); act(() => { box.patch('person', 'hana', { role: 'told' }) }); await wait(6_000); expect([line().dataset.row, line().dataset.next]).toEqual(['leave', 'true'])
    expect(readFileSync(`${import.meta.dirname}/../workspace/src/home/first.css`, 'utf8')).not.toMatch(/from \{[^}]*opacity/)
  })
  it('brings the next request onto the panel with eight seconds to take the first answer back', async () => {
    open = open.filter(id => id !== 'bills'); act(() => { box.patch('person', 'hana', { role: 'told' }) }); await wait(6000)
    press('leave', 'say="yes"'); await wait(7000)
    expect(row('swap').querySelector('h2')?.textContent).toContain('swap')
    expect(row('leave')).toBeNull(); expect(undos()).toBe(1)
    press('swap', 'undo'); await wait(2000)
    expect(row('leave').querySelector('h2')?.textContent).toContain('leave')
    expect(row('swap')).toBeTruthy(); expect(ran).toEqual([])
  })
  it('blocks a double press, then lets the next answer run with a single undo for the latest', async () => {
    open = ['leave', 'swap', 'trip']; act(() => { box.patch('person', 'hana', { role: 'told' }) }); await wait(6000)
    press('leave', 'say="yes"'); await wait(350); press('swap', 'say="yes"')
    expect([...goingOf(box).keys()]).toEqual(['leave'])
    await wait(100); press('swap', 'say="yes"')
    expect([...goingOf(box).keys()]).toEqual(['leave', 'swap'])
    expect(undos()).toBe(1); expect(row('trip').textContent).toContain('Undo last')
    press('trip', 'undo'); expect([...goingOf(box).keys()]).toEqual(['leave'])
    expect(row('swap').querySelector('h2')).toBeTruthy()
    press('swap', 'undo'); await wait(8100); expect(ran).toEqual([])
  })
  it('requires agreement for an outgoing turn and never offers to unsend it', async () => {
    outgoing = true; open = ['leave', 'swap']
    act(() => { box.patch('person', 'hana', { role: 'told' }) }); await wait(6000)
    press('leave', 'say="yes"'); await wait(700); expect(ran).toEqual([])
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    try {
      act(() => row('leave').querySelector<HTMLElement>('[data-say="yes"]')!.click())
      await wait(50); expect(confirm).toHaveBeenCalledOnce(); expect(ran).toEqual(['leave']); expect(undos()).toBe(0)
    } finally { confirm.mockRestore() }
  })
  it('has a way to the bills and no yes for them', () => {
    expect(order()[0]).toBe('bills'); expect(row('bills').querySelector('[data-say]')).toBeNull(); expect(row('bills').textContent).toContain('Review 4 bills')
    expect(row('leave').querySelector('[data-say="yes"]')!.getAttribute('aria-label')).toMatch(/leave/)
  })
  it('lets nothing slide under the finger, and a second press does nothing', async () => {
    const was = order(); press('leave', 'say="yes"'); expect(order()).toEqual(was); expect(ran).toEqual([])
    press('leave', 'say="yes"'); await wait(700); press('leave', 'say="yes"'); expect(order()).toEqual(was); expect([...goingOf(box).keys()]).toEqual(['leave'])
    // The book fetches a part of itself before it writes, and no clock of a test hurries that.
    await wait(6_000); expect(ran).toEqual(['leave']); await act(() => vi.dynamicImportSettled()); await wait(800); expect(order()).toEqual(was.filter((one) => one !== 'leave'))
  })
  it('gives the row back when it is taken back on the row', async () => {
    const was = order(); press('leave', 'say="no"'); await wait(1_000); press('leave', 'undo'); await wait(10_000)
    expect(ran).toEqual([]); expect(goingOf(box).size).toBe(0); expect(order()).toEqual(was); expect(row('leave').querySelectorAll('[data-say]:not([aria-disabled])')).toHaveLength(2)
  })
  it('says that it waits, in the row and nowhere else, as long as the row can be seen', async () => {
    const says = () => row('leave').querySelector('[data-say="yes"]')!.textContent
    expect(says()).toBe('Approve'); press('leave', 'say="yes"'); await wait(300); expect(says()).toBe('Approving'); expect([boxes(), undos()]).toEqual([0, 1])
    // What draws a box is fetched with the first one, and no clock of a test hurries that.
    sees(false); await act(() => vi.dynamicImportSettled()); expect(await until(1)).toBe(1); sees(true); expect(await until(0)).toBe(0)
    press('leave', 'undo'); await wait(300); expect(says()).toBe('Approve'); expect([undos(), ran.length]).toEqual([0, 0])
  })
})
