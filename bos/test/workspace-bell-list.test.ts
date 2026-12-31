// @vitest-environment jsdom
// What stands behind the bell, and in which order: danger and loss first, then what came since they looked, then what still waits, then the news they have read.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Notice, Person } from '../workspace/src/base/model.ts'
import { heard, keepLook, lookedAt, toldBy, type Entry } from '../workspace/src/bell/list.ts'
import Panel from '../workspace/src/bell/panel.tsx'
import { useLooked } from '../workspace/src/bell/use-looked.ts'
import { useSwing } from '../workspace/src/bell/swing.ts'
import { heapsOf } from '../workspace/src/home/heaps.ts'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import type { Need } from '../workspace/src/needs.ts'

const NOW = Date.now(), HOUR = 3_600_000
const person = (id: string): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member' })
const house = () => { const box = new Box(memorySource(), bare({ name: 'Test' })); for (const id of ['hana', 'leo', 'priya']) box.put('person', person(id)); return box }
const need = (id: string, part: Partial<Need> = {}): Need => ({ id, title: id, href: `#/${id}`, at: NOW - HOUR, icon: null, of: 'time', rank: 'answer', yes: { label: 'Yes', run: () => {} }, ...(part.rank ? { need: part.rank } : {}), ...part }) as Need
const note = (id: string, part: Partial<Notice> = {}): Notice => ({ id, to: 'me', by: 'leo', at: NOW - HOUR, words: 'said', ...part })
const on = (id: string) => ({ of: 'row' as const, id }), ids = (all: readonly Entry[]) => all.map((one) => one.id)
const backup = { wrong: 'old', since: NOW - 9 * 24 * HOUR, make: true } as const
beforeEach(() => { setLocale('en'); localStorage.clear() })

describe('the order', () => {
  it('has danger and loss above what is new, then the new, then what still waits, then what was read', () => {
    const all = [need('leave'), need('copies', { rank: 'loss', of: 'settings' }), need('help', { rank: 'harm' }), need('swap')], notes = [note('fresh'), note('old', { read: true })]
    const said = heard(house(), all, notes, new Set(['leave', 'copies', 'help']), NOW)
    expect([said.first, said.fresh, said.waits, said.read].map(ids)).toEqual([['help', 'copies'], ['swap', 'note fresh'], ['leave'], ['note old']])
  })
  it('calls nothing new on a first look, and says how many more wait than are shown', () => {
    const said = heard(house(), Array.from({ length: 8 }, (_, n) => need(`n${n}`, { at: NOW - (9 - n) * HOUR })), [], null, NOW, { waits: 5 })
    expect(said.fresh).toEqual([]); expect(ids(said.waits)).toEqual(['n0', 'n1', 'n2', 'n3', 'n4']); expect(said.more).toBe(3)
  })
  it('begins with what Home calls first: whoever has waited longest, not the largest sum', () => {
    const all = [need('wages', { by: 'leo', worth: 3_288_311, at: NOW - 28 * 24 * HOUR }), need('suppliers', { by: 'leo', worth: 1_624_602, at: NOW - 37 * 24 * HOUR })]
    expect(ids(heard(house(), all, [], null, NOW).waits)).toEqual(['suppliers', 'wages'])
  })
  it('is the order of the list on Home, whatever each of them costs', () => {
    const day = 24 * HOUR, all = [need('a week', { by: 'leo', worth: 502_368, at: NOW - 16 * day }), need('wages', { by: 'leo', worth: 3_288_311, at: NOW - 28 * day }), need('small', { by: 'leo', worth: 20_692, at: NOW - 20 * day }), need('young', { by: 'leo', worth: 9_000_000, at: NOW - HOUR }), need('milk', { by: 'leo', rank: 'money', at: NOW - 2 * day })]
    const home = heapsOf(house(), all, NOW).flatMap((one) => one.lines.map((line) => line.one.id)); expect(home).toEqual(['milk', 'wages', 'small', 'a week', 'young'])
    expect(ids(heard(house(), all, [], null, NOW).waits)).toEqual(home)
  })
  it('leaves nothing out and shows nothing twice', () => {
    const all = ['a', 'b', 'c', 'd'].map((id, n) => need(id, { rank: (['harm', 'loss', 'late', 'rest'] as const)[n] })), said = heard(house(), all, [note('x'), note('y', { read: true })], new Set(['c']), NOW)
    const every = [said.first, said.fresh, said.waits, said.read].flatMap(ids); expect(new Set(every).size).toBe(every.length); expect(every.sort()).toEqual(['a', 'b', 'c', 'd', 'note x', 'note y'])
  })
})
describe('a question and the word that was sent of it', () => {
  it('are one row: the first word of whoever asks, not what they say later, not an alarm, and not somebody else', () => {
    const same = toldBy(house(), [need('l1', { by: 'leo' }), need('l2', { by: 'hana' })], [note('later', { on: on('l1'), at: NOW + 1 }), note('first', { on: on('l1') }), note('alarm', { on: on('l2'), by: 'hana', alarm: 'now' }), note('other', { on: on('l2'), by: 'priya' })])
    expect([...same].map(([id, one]) => [id, one.id])).toEqual([['first', 'l1']])
  })
  it('of the backup are one row for as long as there is none, and the alarm is plain news after', () => {
    const word = note('n1', { alarm: 'now', wrong: ['copies'], backup }), ask = need('copies', { rank: 'loss', of: 'settings' }), box = house()
    const now = heard(box, [ask], [word], null, NOW); expect(ids(now.first)).toEqual(['copies']); expect(now.fresh).toEqual([])
    const after = heard(box, [], [{ ...word, backup: undefined }], null, NOW); expect(after.first).toEqual([]); expect(ids(after.fresh)).toEqual(['note n1'])
  })
})
describe('what is drawn', () => {
  it('has the quiet hours under its name, and the way to the rest says how many more there are', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); vi.useFakeTimers({ now: Date.UTC(2026, 11, 30, 23), toFake: ['Date'] })
    const box = new Box(memorySource(), bare({ name: 'Test', zone: 'UTC' })), yours = Array.from({ length: 8 }, (_, n) => need(`n${n}`, { at: Date.now() - (9 - n) * HOUR })), root = createRoot(document.body.appendChild(document.createElement('div')))
    const modules = [{ id: 'day', name: 'My day', icon: null, page: () => null }] as unknown as Module[]
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: modules }, h(Panel, { needs: { yours, agents: [], unread: [], is: 'here', said: '' }, onClose: () => {} }))))) })
    const list = document.querySelector('.ws-bell-all')!, name = list.querySelector('header')!, quiet = list.querySelector('.ws-bell-quiet')!
    expect(name.querySelector('a')!.textContent).toBe('All 8'); expect(name.nextElementSibling).toBe(quiet); expect(quiet.textContent).toContain('07:00'); expect(list.querySelector('.ws-bell-more')!.textContent).toBe('3 more')
    await act(async () => root.unmount()); vi.useRealTimers(); vi.unstubAllGlobals()
  })
})
describe('looking', () => {
  let root: ReturnType<typeof createRoot> | undefined
  const draw = (body: Parameters<ReturnType<typeof createRoot>['render']>[0]) => act(async () => { root ??= createRoot(document.body.appendChild(document.createElement('div'))); root.render(body) })
  beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false })) })
  afterEach(async () => { await act(async () => root?.unmount()); root = undefined; vi.unstubAllGlobals() })
  it('remembers the questions shown without marking any message read', async () => {
    const box = house(), word = note('n1', { on: on('l1') }), news = note('n2'); box.put('notice', word); box.put('notice', news)
    function Look() { useLooked('me', 'l1\nl2'); return null }
    await draw(h(BoxContext, { value: box }, h(Look)))
    expect([...lookedAt('me')!]).toEqual(['l1', 'l2']); expect(lookedAt('hana')).toBeNull(); expect([box.one('notice', 'n1')?.read, box.one('notice', 'n2')?.read]).toEqual([undefined, undefined])
  })
  it('keeps two hundred at most', () => { keepLook('me', Array.from({ length: 300 }, (_, n) => `n${n}`)); expect(lookedAt('me')!.size).toBe(200) })
  it('swings the bell once for a question that was not there: not on arrival, not for one that comes back, not where movement is turned off', async () => {
    let swung = 0, still = false; vi.stubGlobal('matchMedia', () => ({ matches: still }))
    function Bell({ all, coming = false }: { all: Need[]; coming?: boolean }) { const bell = useSwing(all, coming); return h('svg', { ref: (one: SVGSVGElement | null) => { if (one) one.animate = (() => { swung++ }) as never; bell.current = one } }) }
    const [a, b, c] = [need('a'), need('b'), need('c')]
    await draw(h(Bell, { all: [], coming: true })); await draw(h(Bell, { all: [a] })); expect(swung).toBe(0)
    await draw(h(Bell, { all: [a, b] })); expect(swung).toBe(1)
    await draw(h(Bell, { all: [a] })); await draw(h(Bell, { all: [a, b] })); expect(swung).toBe(1)
    still = true; await draw(h(Bell, { all: [a, b, c] })); expect(swung).toBe(1)
  })
})
