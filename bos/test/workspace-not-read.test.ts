// @vitest-environment jsdom
// Not read is not zero: each source is made to fail in turn, and no page may answer with a nought or with "all clear".
import { act, createElement as h, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { asksAgain, asksStand, bringAsks, brought } from '../workspace/src/asks-late.ts'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Person, Role } from '../workspace/src/base/model.ts'
import { heldBack, isNought, known, reading } from '../workspace/src/base/reading.ts'
import { Figured, Readable } from '../workspace/src/base/reading.tsx'
import { serverSource } from '../workspace/src/base/server.ts'
import { bellSays } from '../workspace/src/bell/bell.tsx'
import { HomeCard } from '../workspace/src/home/card.tsx'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { isWhole, needsOf } from '../workspace/src/needs.ts'
import { closedTo } from '../workspace/src/roles/sees.ts'
import { FULL, OWNLY, READ } from '../workspace/src/roles/things.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(async () => {
  setLocale('en'); vi.stubGlobal('ResizeObserver', Watch); vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  HTMLCanvasElement.prototype.getContext = (() => null) as never; await bringAsks()
})
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
let end = async () => {}
afterEach(async () => { await end(); end = async () => {}; vi.restoreAllMocks() })

const SINCE = new Date(2026, 11, 16, 14, 5).getTime(), CLEAR = /nothing needs you|all calm|all clear|nobody is late|nothing waits|all done|nothing sold|everything is on its way|nothing is sold out/i, EMPTY = /nothing in the calendar|nothing else has a day|no news|no tasks|nothing (more )?stands/i
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member', ...part })
/** An empty workspace; `down`: nothing was heard since five past two. */
const open = (down = false) => { const source = memorySource(), again = vi.fn(); if (down) source.line = { since: () => SINCE, hear: () => () => {}, again }; const box = new Box(source, bare({ name: 'Test' })); for (const id of ['one', 'two']) box.put('table', { id, name: id, one: id, icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] }); return { box, again } }
async function draw(box: Box, what: ReactNode, modules: Module[] = modulesFor('en')) {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
  end = async () => { await act(async () => root.unmount()); at.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: modules }, h(ModulesContext, { value: modules }, h(ToastProvider, null, h(Suspense, { fallback: h('i', { id: 'waits' }) }, what))))) as never) })
  await vi.waitFor(() => expect(at.querySelector('#waits')).toBeNull(), { timeout: 20_000 }); await act(async () => {})
  return at
}
const page = (id: string, path: string[] = []) => h(modulesFor('en').find((one) => one.id === id)!.page, { path } as never)
/** Every figure that stands alone in a part of the page and says nought. */
const noughts = (at: HTMLElement) => [...at.querySelectorAll('strong, b, .num-band-amount')].map((one) => one.textContent!.trim()).filter((one) => /^[^\p{L}]*\d[^\p{L}]*$/u.test(one) && isNought(one))

describe('three states of one figure', () => {
  it('a nought that was read is a nought, what broke or is no number was not read', () => {
    expect(reading(() => 0)).toEqual(known(0)); for (const work of [() => Number.NaN, () => undefined, () => null, () => { throw new Error('gone') }]) expect(reading(work as () => unknown, SINCE)).toEqual({ is: 'unread', since: SINCE })
  })
  it('without a line a nought is held back, and a real figure stays', () => {
    expect(heldBack('£0.00', SINCE).is).toBe('unread'); expect(heldBack('0', null)).toEqual(known('0')); expect(heldBack('£1,200', SINCE)).toEqual(known('£1,200')); expect(isNought('10')).toBe(false); expect(isNought('–')).toBe(false)
  })
  it('each of them looks different', async () => {
    const { box } = open(true), at = await draw(box, h('div', null, h('p', { id: 'none' }, h(Figured<number>, { of: known(0), say: String })), h('p', { id: 'not' }, h(Figured<number>, { of: { is: 'unread', since: SINCE }, say: String })), h('p', { id: 'shut' }, h(Figured<number>, { of: { is: 'closed', with: 'Bruno' }, say: String })))), says = (id: string) => at.querySelector(`#${id}`)!.textContent
    expect(says('none')).toBe('0'); expect(says('not')).toMatch(/^—Not read since .*0?2:05.*Try again$|^—Not read since 14:05Try again$/); expect(says('shut')).toBe('With Bruno')
  })
  it('the bell: a number, at least a number, a dash', () => { expect([bellSays(0, true), bellSays(5, true), bellSays(5, false), bellSays(0, false), bellSays(0, false, true)]).toEqual(['', '5', '5+', '–', '']) })
})

describe('a source that fails', () => {
  it('a module that breaks when it is asked is named, and "nothing waits" is not said', async () => {
    const { box } = open(), all = modulesFor('en').map((one) => (one.id === 'time' ? { ...one, asks: () => { throw new Error('gone') } } : one)), needs = needsOf(box, all)
    expect(needs.unread).toEqual(['time']); expect(isWhole(needs)).toBe(false)
    const at = await draw(box, page('home'), all); expect(at.textContent).not.toMatch(CLEAR); expect(at.textContent).toContain('Not everything could be read'); expect(at.textContent).toContain(all.find((one) => one.id === 'time')!.label)
  }, 30_000)
  it('a part that did not come is lost, not empty, until it is asked for again', async () => {
    const work = brought(() => Promise.reject(new Error('offline'))); work(); await vi.waitFor(() => expect(asksStand().is).toBe('lost'), { timeout: 20_000 })
    const { box } = open(), at = await draw(box, page('home')); expect(at.textContent).not.toMatch(CLEAR); expect(at.textContent).toContain('could not be read'); asksAgain(); expect(asksStand().is).toBe('here')
  }, 30_000)
  it('a card that breaks takes nothing with it, and says that it was not read', async () => {
    const { box } = open(), Broken = () => { throw new Error('gone') }, at = await draw(box, h('div', null, h(Readable, { name: 'Money', children: h(Broken) }), h('p', null, 'Still here')))
    expect(at.textContent).toContain('Still here'); expect(at.textContent).toContain('Money'); expect(at.textContent).toContain('—'); expect(at.textContent).toContain('Try again')
  })
  /** A business in which every figure is a nought: nothing sold, nothing owed, nobody at work. */
  const still = (down: boolean) => {
    const { box } = open(down), me = box.me; box.patch('person', me, { presence: 'off' }); box.patch('house', 'house', { front: ['orders', 'money', 'stock'], currency: 'GBP' })
    box.put('department', { id: 'office', name: 'Office', mark: 'team', tone: 'action', line: '', head: me, order: 1, room: 'office', home: [], menu: [], people: [me], teams: [], by: me, at: 1 } as never)
    box.put('panel', { id: 'p', name: 'Money', order: 1, by: me, at: 1 }); box.put('card', { id: 'c', panel: 'p', order: 1, ask: { of: 'money', figure: 'in', step: 'month' }, wide: 6, by: me, at: 1 })
    box.put('bill', { id: 'b', way: 'in', number: 'A1', who: 'Quay', lines: [], tax: '0', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'void', by: me, at: 1 }); return box
  }
  it.each(['home', 'company', 'money', 'numbers'])('%s has a nought where it was read, and none with the line down', async (id) => {
    const path = id === 'numbers' ? ['card', 'c'] : [], figures = (at: HTMLElement) => [...at.querySelectorAll('.ws-card > b, .dp-top-figure strong, .ws-top strong, .ws-top .num-band-amount, .ws-num-open > header strong, .ws-num-open strong')].map((one) => one.textContent!.trim())
    const read = await draw(still(false), page(id, path)); await vi.waitFor(() => expect(figures(read).some(isNought)).toBe(true), { timeout: 20_000 }); await end(); end = async () => {}
    const at = await draw(still(true), page(id, path)); await vi.waitFor(() => expect(figures(at).some((one) => one.startsWith('—'))).toBe(true), { timeout: 20_000 }); expect(figures(at).filter(isNought)).toEqual([]); expect(at.textContent).not.toMatch(CLEAR); expect(at.textContent).toContain('Not read since')
  }, 30_000)
  it.each(['home', 'day', 'numbers', 'company', 'money', 'yes'])('an empty %s says no "all clear" with the line down', async (id) => { const { box } = open(true), at = await draw(box, page(id)); expect(at.textContent).not.toMatch(CLEAR); expect(at.textContent).not.toMatch(EMPTY) }, 30_000)
  it('with everything read an empty workspace does say so', async () => { const { box } = open(), at = await draw(box, page('home')); expect(at.textContent).toContain('Nothing needs you right now.'); expect(at.textContent).not.toContain('Not read') }, 30_000)
  it('one press tries again', async () => { const { box, again } = open(true), at = await draw(box, page('home')); await act(async () => { [...at.querySelectorAll('button')].find((one) => one.textContent === 'Try again')!.click() }); expect(again).toHaveBeenCalled() }, 30_000)
})

describe('what somebody may not see', () => {
  const role = (id: string, parts: Role['parts']): Role => ({ id, name: id, icon: 'Boxes', order: 1, opens: ['money', 'orders'], parts, tables: {}, by: 'me', at: 1 })
  const team = () => { const { box } = open(); box.put('role', role('books', { bills: FULL, orders: READ })); box.put('role', role('counter', { orders: OWNLY })); box.put('person', person('bruno', { roles: ['books'], boss: box.me })); box.put('person', person('pam', { roles: ['counter'], boss: 'bruno' })); box.put('person', person('sam')); return box }
  it('is with the next one up the line who sees all of it', () => {
    const box = team(), owner = box.one('person', box.me)!.name.split(' ')[0]
    expect(closedTo(box, 'pam', ['bill'])).toEqual({ is: 'closed', with: 'Bruno', of: ['bill'], lacks: { of: 'bill', some: false } }); expect(closedTo(box, 'pam', ['wage'])).toMatchObject({ is: 'closed', with: owner, lacks: { of: 'wage' } })
    expect(closedTo(box, 'sam', ['bill'])).toBeNull(); expect(closedTo(box, box.me, ['bill', 'wage'])).toBeNull(); expect(closedTo(box, 'bruno', ['bill', 'order'], true)).toBeNull()
  })
  it('a part of it is no sum of the business', () => { const box = team(); expect(closedTo(box, 'pam', ['order'])).toBeNull(); expect(closedTo(box, 'pam', ['order'], true)).toEqual({ is: 'closed', with: 'Bruno', of: ['order'], lacks: { of: 'order', some: true } }) })
  it('has no card with a nought on the first page, and "With Bruno" on the page itself', async () => {
    const box = team(); box.me = 'pam'
    const card = { href: '#', icon: 'Coins:crit', art: null, hue: 1, figure: '£0', says: 'late', line: 'Nobody is late to pay' }
    const at = await draw(box, h('div', null, h('p', { id: 'closed' }, h(HomeCard, { ...card, of: ['bill'] })), h('p', { id: 'open' }, h(HomeCard, { ...card, of: ['order'] }))))
    expect(at.querySelector('#closed')!.textContent).toBe(''); expect(at.querySelector('#open')!.textContent).toContain('£0'); await end(); end = async () => {}
    const money = await draw(box, page('money')); expect(money.textContent).toContain('With Bruno'); expect(noughts(money)).toEqual([]); expect(money.textContent).not.toContain('No invoices')
  }, 30_000)
})

describe('the line to the server', () => {
  it('is down only after it stayed away for a while, says since when, and is up at the first word', async () => {
    vi.useFakeTimers({ now: SINCE })
    const streams: { readyState: number; onerror?: () => void; onmessage?: (one: { data: string }) => void; onopen?: () => void; close(): void; addEventListener(): void }[] = []
    vi.stubGlobal('EventSource', class { readyState = 1; constructor() { streams.push(this as never) } close() {} addEventListener() {} }); vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ held: {}, at: 0 }), { headers: { 'content-type': 'application/json' } }))
    try {
      const source = serverSource('/api', {}); await source.read(); source.follow?.(() => {}, () => {})
      const line = source.line!, told = vi.fn(); line.hear(told); expect(line.since()).toBeNull()
      streams.at(-1)!.onerror!(); vi.advanceTimersByTime(3_000); expect(line.since()).toBeNull()
      vi.advanceTimersByTime(6_000); expect(line.since()).toBe(SINCE); expect(told).toHaveBeenCalledTimes(1)
    } finally { vi.useRealTimers(); vi.unstubAllGlobals() }
  })
})
