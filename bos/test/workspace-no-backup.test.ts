// @vitest-environment jsdom
// A business with no good backup hears it first, wherever it is told what needs it, with one press that makes one. It stands there until the server has a good
// one, whoever has read of it, and nothing says that one was made before it was.
import { act, createElement as h, Fragment, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { goNow, ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { asksFor, asksOf } from '../workspace/src/asks.ts'
import { askApart } from '../workspace/src/asks-late.ts'
import { goingOf } from '../workspace/src/answering.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Notice, Person, Source } from '../workspace/src/base/model.ts'
import { Asks } from '../workspace/src/home/asks.tsx'
import { First } from '../workspace/src/home/first.tsx'
import { heapsOf, mayJoin, mayPress } from '../workspace/src/home/heaps.ts'
import { sentenceOf, whyFirst } from '../workspace/src/home/sentence.ts'
import { ModulesContext, useNeeds, type Ask, type Module } from '../workspace/src/modules.tsx'
import { askAll, placed, type Need } from '../workspace/src/needs.ts'
import { standBackup } from '../workspace/src/server/backup-notice.ts'
import { COPY_COSTS, type BadBackup, type CopyWrong } from '../workspace/src/watch/copies.ts'
import type { Watching } from '../workspace/src/watch/names.ts'
import { queueOf } from '../workspace/src/yes/queue.ts'
import { drawing } from '../../ui/src/toast/drawing.ts'

/** The clock of the machine, kept before each test puts its own in its place. */
const soon = setTimeout
const NOW = Date.now(), HOUR = 3_600_000, DAY = 24 * HOUR
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member', ...part })
const NEVER: BadBackup = { wrong: 'never', since: NOW - DAY, make: true }
const word = (id: string, to: string, part: Partial<Notice> = {}): Notice => ({ id, to, by: to, at: NOW - HOUR, words: 'The backup.', alarm: 'morning', wrong: ['copies'], ...part })
const stands = (copies: Partial<Watching['copies']> = {}): Watching => ({ now: Date.now(), looked: Date.now(), wrong: [], things: [], copies: { looked: Date.now(), many: 1, ...copies }, outside: { can: true, on: false } })
function house(copy: () => Promise<Watching> = async () => stands(), look: () => Promise<Watching> = async () => stands({ many: 0, wrong: 'never' })) {
  const none = async () => stands(), box = new Box(Object.assign(memorySource(), { watch: { look, copy, outside: none, try: none, add: none, end: none, seen: none } }) as Source, bare({ name: 'Test' }, { id: 'ann', name: 'Ann' }))
  for (const one of [person('hana'), person('olga', { access: 'owner' })]) box.put('person', one)
  return box
}
const asked = (box: Box, lang: 'en' | 'vi' = 'en') => asksFor(lang).settings(box)
const outside = (all: Ask[]) => ({ id: 'outside', label: 'Outside', icon: null, page: () => null, asks: () => all }) as unknown as Module
const settings = { id: 'settings', label: 'Settings', icon: null, page: () => null, asks: (box: Box) => asked(box) } as unknown as Module
beforeEach(() => { setLocale('en') })

describe('what is said of a backup that is not good', () => {
  it('stands for as long as it is so, whether or not the notice was read', () => {
    const box = house(); expect(asked(box)).toEqual([]); box.put('notice', word('n1', 'ann')); expect(asked(box)).toEqual([])
    box.patch('notice', 'n1', { backup: NEVER }); expect(asked(box)).toHaveLength(1)
    box.patch('notice', 'n1', { read: true }); expect(asked(box)[0]).toMatchObject({ id: 'copies', need: 'loss', title: 'There is no good backup', href: '#/settings/runs', yes: { label: 'Make one now' } })
    box.patch('notice', 'n1', { backup: undefined }); expect(asked(box)).toEqual([])
  })
  it('is for owners', () => { const box = house(); box.put('notice', word('n1', 'hana', { backup: NEVER })); box.me = 'hana'; expect(asked(box)).toEqual([]) })
  it('has words for all that can be wrong, in both languages, and says what it costs', () => {
    for (const wrong of ['old', 'small', 'empty', 'bare', 'broken', 'gone', 'never'] as CopyWrong[]) {
      const box = house(); box.put('notice', word('n1', 'ann', { backup: { ...NEVER, wrong } }))
      const [en] = asked(box), [vi] = asked(box, 'vi'); expect([en!.line, vi!.line]).toEqual([...COPY_COSTS[wrong]]); expect(en!.line).toMatch(/\. .+\.$/); expect(vi!.title).toBe('Chưa có bản sao lưu an toàn'); expect(vi!.yes!.label).toBe('Tạo ngay một bản')
    }
  })
  it('has no button that can do nothing: only the way to the page where it is set up', () => {
    const box = house(); box.put('notice', word('n1', 'ann', { backup: { wrong: 'never', since: NOW } })); expect(asked(box)[0]!.yes).toBeUndefined()
    box.patch('notice', 'n1', { backup: NEVER }); delete (box.source as Partial<Source>).watch; expect(asked(box)[0]!.yes).toBeUndefined()
  })
})

describe('where it stands', () => {
  const all: Ask[] = [{ id: 'date', need: 'money', title: 'Use up the milk', at: NOW - 9 * DAY, href: '#/outside' }, { id: 'leave', by: 'hana', title: 'Days off', at: NOW - 8 * DAY, href: '#/outside', yes: { label: 'Yes', run: () => {} } }, { id: 'old', need: 'late', title: 'An old one', at: NOW - 20 * DAY, href: '#/outside' }]
  const help: Ask = { id: 'help', need: 'harm', title: 'Hana needs help now', by: 'hana', at: NOW, href: '#/outside' }
  const yours = (more: Ask[] = []) => { const box = house(); box.put('notice', word('n1', 'ann', { backup: NEVER })); return { box, needs: askAll(box, [outside([...all, ...more]), settings], NOW) } }
  it('is first, before money and all that waits longer; only somebody who needs help now is before it', () => {
    expect(yours().needs.yours[0]!.id).toBe('copies'); expect(yours([help]).needs.yours.slice(0, 2).map((one) => one.id)).toEqual(['help', 'copies'])
    const { box, needs } = yours([help]), heaps = heapsOf(box, needs.yours, NOW); expect(heaps.slice(0, 2).map((one) => [one.is, ...one.lines.map((line) => line.one.id)])).toEqual([['who', 'help', 'leave'], ['of', 'copies']])
    const from = house(); from.put('notice', word('n1', 'ann', { backup: NEVER })); expect(asksOf(from, 'en')[0]!.id).toBe('copies')
  })
  it('says why in the words of what is lost', () => {
    const { box, needs: { yours: [one, next] } } = yours(); expect(sentenceOf(box, one!, 'en')).toBe('There is no good backup.'); expect(whyFirst(box, one!, next, 'en', NOW)).toBe('None was ever made. If this machine breaks, all of it is lost.')
  })
  it('is pressed where it stands, and is nothing anybody agrees to', () => {
    const { box, needs } = yours(), one = needs.yours[0]!; expect([mayPress(box, one), mayJoin(box, one)]).toEqual([true, false])
    expect(queueOf(box, needs.yours, 'en', NOW).mine.map((each) => each.id)).toEqual(['leave']); expect([...placed(needs, [{ id: 'yes', gathers: true }, { id: 'settings' }])]).toEqual([['settings', 1], ['outside', 2], ['yes', 1]])
  })
})

describe('what the server keeps on the word it sent', () => {
  it('stands on the newest word of each owner, follows what is wrong, and goes when there is a good one', () => {
    const box = house(), all = () => box.all('notice').map((one) => [one.id, one.backup?.wrong]).sort()
    box.put('notice', word('a1', 'ann', { at: NOW - 2 * DAY, read: true })); box.put('notice', word('a2', 'ann')); box.put('notice', word('o1', 'olga', { wrong: ['copies', 'job.lists'] })); box.put('notice', word('x1', 'ann', { at: NOW, wrong: ['job.lists'] }))
    const people = [{ id: 'ann' }, { id: 'olga' }]; expect(standBackup(box, people, NEVER)).toBe(true); expect(all()).toEqual([['a1', undefined], ['a2', 'never'], ['o1', 'never'], ['x1', undefined]])
    expect(standBackup(box, people, { ...NEVER })).toBe(false); box.put('notice', word('a3', 'ann', { at: NOW + 1 })); standBackup(box, people, { ...NEVER, wrong: 'broken' }); expect(all()).toEqual([['a1', undefined], ['a2', undefined], ['a3', 'broken'], ['o1', 'broken'], ['x1', undefined]])
    expect(standBackup(box, [{ id: 'ann' }], { ...NEVER, wrong: 'broken' })).toBe(true); expect(all()[3]).toEqual(['o1', undefined]); expect(standBackup(box, people, undefined)).toBe(true); expect(all().every(([, wrong]) => !wrong)).toBe(true); expect(standBackup(box, people, undefined)).toBe(false)
  })
})

describe('the press', () => {
  let host: HTMLElement, root: ReturnType<typeof createRoot>, box: Box, ends: { good: (now: Watching) => void; bad: (error: Error) => void }, copies = 0, turn = 0
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) }), first = () => host.querySelector<HTMLElement>('.ws-first')!, button = () => host.querySelector<HTMLElement>('.ws-first [data-row="copies"] [data-say="yes"]')
  const press = async () => { act(() => { button()!.click() }); await wait(200) }, said = () => document.body.textContent!
  /** All that stands on the page and is said over it, as soon as these words are among it; three seconds at most. */
  const toasts = async (words: string) => { for (let left = 30; left && !said().includes(words); left--) { await wait(100); await act(() => new Promise<void>((then) => { soon(then, 0) })) } return said() }
  async function begin(look?: () => Promise<Watching>, modules: Module[] = [settings], shown: ReactNode = h(Fragment, null, h(First), h(Asks))) {
    box = house(() => { copies += 1; return new Promise<Watching>((good, bad) => { ends = { good, bad } }) }, look); box.put('notice', word('n1', 'ann', { read: true, backup: NEVER }))
    host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: modules }, shown)))); await vi.advanceTimersByTimeAsync(50) })
  }
  // What draws a toast is fetched in real time, which the clock here does not wait for.
  beforeAll(() => drawing())
  // Each one starts later than the last one ended: a press in the moment a list closes up is not taken, and that moment is kept by the page's own clock.
  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); vi.useFakeTimers({ now: NOW })
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} }); await vi.advanceTimersByTimeAsync(100_000 * ++turn); copies = 0
  })
  afterEach(() => { act(() => { goNow(); root.unmount() }); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })
  it('goes at once, says that it is at it and never that it is done, and is gone once the server has a good one', async () => {
    await begin(); expect(first().dataset.rank).toBe('loss'); expect(button()!.textContent).toBe('Make one now'); await press()
    expect(copies).toBe(1); expect(button()!.textContent).toBe('Making one'); expect(host.querySelector('[data-undo]')).toBeNull(); expect(host.textContent).not.toMatch(/is made|Done|Nothing needs you/)
    await press(); await wait(20_000); expect(copies).toBe(1); expect(button()!.textContent).toBe('Making one')
    await act(async () => { ends.good(stands()); await Promise.resolve() }); await wait(1_000); expect(button()!.textContent).toBe('Making one')
    // The server takes it off their notice, and this page hears of it.
    act(() => { box.quietly(() => box.patch('notice', 'n1', { backup: undefined })) }); expect(await toasts('The backup is made')).toContain('The backup is made'); expect(goingOf(box).size).toBe(0); expect(host.querySelector('[data-row="copies"]')).toBeNull()
  })
  it('says why there is none, and can be pressed again', async () => {
    await begin(); await press(); expect(copies).toBe(1); await act(async () => { ends.bad(new Error('The disk is full')); await Promise.resolve() })
    const all = await toasts('There is still no good backup'); expect(all).toContain('There is still no good backup'); expect(all).toContain('The disk is full'); expect(all).not.toContain('The backup is made'); expect(button()!.textContent).toBe('Make one now'); await press(); expect(copies).toBe(2)
  })
  it('calls no copy a backup that does not open', async () => {
    await begin(); await press(); await act(async () => { ends.good(stands({ wrong: 'broken' })); await Promise.resolve() })
    const all = await toasts('does not open'); expect(all).toContain('does not open'); expect(all).not.toContain('The backup is made'); expect(button()!.textContent).toBe('Make one now')
  })
  it('looks for itself when the line broke while the server was at it', async () => {
    await begin(async () => stands()); await press(); act(() => { box.quietly(() => box.patch('notice', 'n1', { backup: undefined })) }); await act(async () => { ends.bad(new Error('No connection')); await Promise.resolve() })
    expect(await toasts('The backup is made')).toContain('The backup is made')
  })
  it('keeps its place and is counted until it is made, on a phone and while the other questions are still coming; only a call for help goes before it', async () => {
    let came = () => {}
    const apart = askApart(() => true, () => new Promise((done) => { came = () => done(() => []) }))
    const late = { ...outside([]), id: 'late', asks: (one: Box) => apart(one, 'en') }, said = { ones: [{ id: 'milk', need: 'money', title: 'Use up the milk', at: NOW, href: '#/outside' }] as Ask[] }
    let many = 0
    const Count = () => { many = useNeeds().yours.length; return null }
    await begin(undefined, [{ ...outside([]), asks: () => said.ones }, settings, late], h(Fragment, null, h(First), h(Count)))
    const stage = () => host.querySelector<HTMLElement>('.ws-first')!, row = () => host.querySelector<HTMLElement>('.ws-first-one')!, make = () => row().querySelector<HTMLElement>('[data-say="yes"]')
    expect([stage().dataset.rank, many, make()!.textContent, make()!.querySelector('svg')]).toEqual(['loss', 2, 'Make one now', null])
    act(() => { make()!.click() }); await wait(200); expect([row().textContent, many]).toEqual([expect.stringContaining('There is no good backup.'), 2]); expect(row().textContent).toContain('None was ever made. If this machine breaks, all of it is lost.'); expect(make()!.textContent).toBe('Making one')
    await wait(30_000); expect([row().dataset.row, make()!.textContent, many]).toEqual(['copies', 'Making one', 2])
    act(() => { said.ones = [{ id: 'help', need: 'harm', title: 'Hana needs help now', at: NOW, href: '#/outside' }, ...said.ones]; box.put('notice', word('n2', 'hana')) }); await wait(200); expect([row().dataset.row, many]).toEqual(['help', 3])
    act(() => { said.ones = said.ones.slice(1); box.quietly(() => box.patch('notice', 'n1', { backup: undefined })) }); await act(async () => { ends.good(stands()); came(); await Promise.resolve() }); await wait(200); expect([row().dataset.row, many]).toEqual(['milk', 1])
  })
})
