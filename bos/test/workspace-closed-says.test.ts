// @vitest-environment jsdom
// Somebody who is given a part of what a sum adds up reads why there is none and who has all of it, and may ask for it with one press. What the page says after
// that press is what is so: that it was asked when the question is kept, that it left when it left, and nothing where nothing was written.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h, Suspense, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { Away, KINDS, type Change, type Kind, type Lang, type Person, type Role, type Snag } from '../workspace/src/base/model.ts'
import { openTabs } from '../workspace/src/base/reading.ts'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { needsOf } from '../workspace/src/needs.ts'
import { draftOf, READY } from '../workspace/src/roles/ready.ts'
import { closedTo } from '../workspace/src/roles/sees.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asSeen, mayWrite, sees } from '../workspace/src/server/sight.ts'
import { asksToSee, askWords } from '../workspace/src/snags/ask.ts'
import { queueOf } from '../workspace/src/snags/risk.ts'
import { settle } from '../workspace/src/snags/snags.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const OWNER = 'nora', STAFF = 'kofi'
const EN = 'You see part of the payments, so a total here would be wrong. Nora sees all of it.', VI = 'Bạn chỉ xem được một phần các khoản thanh toán, nên tổng ở đây sẽ sai. Nora xem được toàn bộ.'
let whole: Box, modules: Module[], root: Root | undefined, el: HTMLElement | undefined

const wait = (ms = 5) => act(async () => { await vi.dynamicImportSettled(); await new Promise((go) => setTimeout(go, ms)) })
const given = (who: string, of: Kind) => (whole.all(of) as never[]).filter((one) => sees(whole, who, of, one)).map((one) => asSeen(whole, who, of, one))
/** The app of one person, on what the server gives them. */
function seat(who: string, source = memorySource()): Box { const box = new Box(source, Object.fromEntries(KINDS.map((of) => [of, given(who, of)])) as never); (box as { me: string }).me = who; return box }
const asRole = (role: (typeof READY)[number]) => whole.quietly(() => { whole.patch('person', STAFF, { roles: [`ready-${role}`] }) })
const speak = (lang: Lang) => { setLocale(lang); modules = modulesFor(lang); whole.quietly(() => { whole.patch('house', 'house', { lang }) }) }
async function open(box: Box, id: string, path: string[] = []): Promise<HTMLElement> {
  await close(); location.hash = `#/${[id, ...path].join('/')}`; el = document.body.appendChild(document.createElement('div'))
  const page = modules.find((one) => one.id === id)!.page as unknown as ComponentType<{ path: string[] }>
  await act(async () => { root = createRoot(el!); root.render(h(BoxContext, { value: box }, h(EveryModule, { value: modules }, h(ModulesContext, { value: modules }, h(ToastProvider, null, h(Suspense, { fallback: null }, h(page, { path }))))))) })
  for (let n = 0; n < 10 && !el.textContent; n++) await wait(20)
  await wait(); return el
}
async function close() { await act(async () => { root?.unmount() }); root = undefined; el?.remove(); el = undefined }
const head = () => el!.querySelector('[data-closed]')!, says = () => head().querySelector('p')!.textContent, button = () => head().querySelector('button'), status = () => head().querySelector('[role=status]')?.textContent ?? null
const press = async () => { await act(async () => { button()!.click() }); await wait() }
const asked = (box: Box) => box.all('snag').filter((one) => one.how === 'said' && one.by === STAFF && asksToSee(one.words))
const tabs = () => [...el!.querySelectorAll('[role=tab], .ws-books-ways a')].map((one) => one.textContent!.replace(/\d+$/, ''))

beforeAll(async () => {
  class Still { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
  vi.stubGlobal('ResizeObserver', Still); vi.stubGlobal('IntersectionObserver', Still); vi.stubGlobal('CSS', { escape: String, supports: () => false })
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: /reduced-motion|min-width/.test(media), media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  whole = await Box.open(memorySource(), () => shop({})); await bringAsks()
  whole.quietly(() => { for (const id of READY) whole.put('role', { ...draftOf(whole, id, false), id: `ready-${id}`, order: 9, by: OWNER, at: 1 } as Role) })
  speak('en'); asRole('books')
}, 60_000)
afterEach(async () => { await close(); speak('en'); asRole('books') })
afterAll(() => { vi.unstubAllGlobals() })

describe('where a sum would stand', () => {
  it('says why there is none and who has it, in both languages, on who owes and on the cash book', async () => {
    for (const [lang, words, ask] of [['en', EN, 'Ask Nora to open it for me'], ['vi', VI, 'Nhờ Nora mở cho tôi']] as const) for (const [id, rows] of [['debts', false], ['cash', true]] as const) {
      speak(lang); await open(seat(STAFF), id)
      expect(says()).toBe(words); expect(button()?.textContent).toBe(ask); expect(status()).toBeNull()
      expect(head().textContent).not.toContain('—'); expect(head().getAttribute('aria-label')).toBeTruthy()
      // The cash book keeps its rows under it.
      expect(el!.querySelectorAll('tbody tr').length > 0).toBe(rows)
    }
  })
  it('names what is missing: a part of it, or none of it', () => {
    const lacks = (role: (typeof READY)[number], kinds: Kind[]) => { asRole(role); return closedTo(whole, STAFF, kinds, true) }
    expect(lacks('books', ['order', 'bill', 'payment'])).toMatchObject({ with: 'Nora', lacks: { of: 'payment', some: true } })
    expect(lacks('desk', ['bill'])).toMatchObject({ lacks: { of: 'bill', some: false } })
    expect(lacks('accounts', ['order', 'bill', 'payment'])).toBeNull()
  })
  it('has no such head for the owner', async () => { await open(seat(OWNER), 'debts'); expect(el!.querySelector('[data-closed]')).toBeNull(); expect(tabs()).toEqual(['Customers owing', 'Money on its way', 'Debt by age', 'Reminders']) })
  it('keeps the space before the button on a phone, whichever of the two sheets is read last', () => {
    const css = (name: string) => readFileSync(join(import.meta.dirname, '..', 'workspace/src/base', name), 'utf8'), weight = (rule: string) => rule.match(/[.[]/g)!.length
    const [, theirs] = /(\.ws-top) > div \{[^}]*gap: 0/.exec(css('list.css'))!, [, ours] = /(\S+) > div \{[^}]*gap: 14px/.exec(css('reading.css'))!
    expect(weight(ours!)).toBeGreaterThan(weight(theirs!))
  })
})
describe('asking for it', () => {
  it('writes one question to the owners, which the server takes and Nora finds among what needs her', async () => {
    const box = seat(STAFF); await open(box, 'debts'); await press()
    const [one, ...more] = asked(box); expect(more).toEqual([])
    expect(one).toMatchObject({ by: STAFF, how: 'said', state: 'new', page: '#/debts', title: 'Who owes', words: 'Could I have permission to see everything under orders? Without it this page has no total for me.' })
    expect(status()).toMatch(/^You asked Nora, \d\d:\d\d( [AP]M)?\. See what you asked$/); expect(button()).toBeNull(); expect(head().querySelector('a')?.getAttribute('href')).toBe(`#/problems/${one!.id}`)
    expect(mayWrite(whole, STAFF, { id: 'c', of: 'snag', item: one!.id, was: null, now: one!, by: STAFF, at: one!.at } as Change)).toBe(true)
    const nora = seat(OWNER); nora.quietly(() => { nora.put('snag', one!) })
    const waits = needsOf(nora, modules).yours.find((each) => each.id.includes(one!.id)); expect(waits).toMatchObject({ title: one!.words, line: 'Asks to see more: Who owes' }); expect(queueOf(one!)).toBe('waiting_owner')
    // The same is missing on the cash book: it was asked already.
    await open(box, 'cash'); expect(button()).toBeNull(); expect(status()).toContain('You asked Nora')
  })
  it('claims nothing while somebody only looks through their eyes', async () => {
    const box = seat(STAFF); let tries = 0; box.still = () => { tries++ }
    await open(box, 'debts'); await press()
    expect(asked(box)).toEqual([]); expect(status()).toBeNull(); expect(button()).not.toBeNull(); expect(tries).toBeGreaterThan(0)
  })
  it('says that it has not left while there is no line, and that it was asked once it has', async () => {
    let away = true; const box = seat(STAFF, { ...memorySource(), write: async () => { if (away) throw new Away('no line') } })
    await open(box, 'debts'); await press()
    expect(asked(box)).toHaveLength(1); expect(status()).toContain('has not left yet'); expect(status()).not.toContain('You asked')
    away = false; await act(async () => { box.retry() }); await wait(20); expect(status()).toMatch(/^You asked Nora/)
  })
  it('takes it back when the server says no', async () => {
    const box = seat(STAFF, { ...memorySource(), write: async () => { throw new Error('no') } })
    await open(box, 'debts'); await press(); await wait(20)
    expect(asked(box)).toEqual([]); expect(status()).toBeNull(); expect(button()).not.toBeNull()
  })
  it('says when it was answered, and may be asked again while it is still shut', async () => {
    const box = seat(STAFF); await open(box, 'debts'); await press()
    const nora = seat(OWNER), one = asked(box)[0]!; nora.put('snag', one); settle(nora, nora.one('snag', one.id)!, 'done')
    const told = nora.all('notice').at(-1)!; expect(told.to).toBe(STAFF); expect(told.words).toMatch(/^Opened for you: /)
    await act(async () => { box.patch('snag', one.id, nora.one('snag', one.id) as Partial<Snag>) })
    expect(status()).toMatch(/^Nora answered, /); expect(button()?.textContent).toBe('Ask Nora to open it for me')
    await press(); expect(asked(box)).toHaveLength(2); expect(status()).toMatch(/^You asked Nora/)
  })
  it('is not offered to a guest, nor where there is no owner to ask, nor to somebody the desk is kept from', async () => {
    const shut = seat(STAFF); shut.quietly(() => { shut.patch('person', STAFF, { exception: { screens: ['problems'] } }) }); await open(shut, 'debts'); expect(says()).toBe(EN); expect(button()).toBeNull()
    const box = seat(STAFF); box.quietly(() => { box.patch('person', STAFF, { access: 'guest' }) }); await open(box, 'debts'); expect(button()).toBeNull()
    const alone = seat(STAFF); alone.quietly(() => { for (const one of alone.all('person') as Person[]) if (one.access === 'owner') alone.patch('person', one.id, { left: 1 } as Partial<Person>) }); await open(alone, 'debts'); expect(button()).toBeNull()
  })
  it('leads the owner to where it is changed, and not to a yes for the team', async () => {
    const box = seat(OWNER); box.put('snag', { id: 'ask-1', how: 'said', by: STAFF, at: Date.now(), state: 'new', page: '#/debts', title: 'Who owes', words: askWords('en', ['orders']) })
    await open(box, 'problems'); const card = [...el!.querySelectorAll('li')].find((one) => one.textContent!.includes('Could I have permission'))!
    expect(card.querySelector(`a[href="#/people/${STAFF}/may"]`)?.textContent).toBe('What Kofi may see'); expect(card.textContent).toContain('It is open now'); expect(card.textContent).not.toContain('Approve for team')
  })
  it('names each missing right once, and is known by how it begins', () => {
    expect(askWords('vi', ['đơn hàng', 'lương'])).toBe('Cho mình xin quyền xem đầy đủ phần đơn hàng và lương ạ. Chưa có thì trang này không ra được số tổng cho mình.')
    expect(askWords('en', ['orders', 'wages', 'the rota'])).toContain('everything under orders, wages and the rota?')
    for (const lang of ['en', 'vi'] as const) for (const parts of [[], ['orders']]) expect(asksToSee(askWords(lang, parts))).toBe(true)
    expect(asksToSee('I cannot log in')).toBe(false)
  })
})

describe('tabs that would only say so', () => {
  it('go, but for the one somebody stands on', () => {
    const all = ['list', 'way', 'ages'].map((value) => ({ value })), at = (now: string, shut: Record<string, boolean>) => openTabs(all, now, shut).map((one) => one.value)
    expect(at('list', { list: true, way: true, ages: false })).toEqual(['list', 'ages']); expect(at('way', { way: true })).toEqual(['list', 'way', 'ages']); expect(at('ages', { list: true, way: true })).toEqual(['ages'])
  })
  it('leaves the bookkeeper what there is to read, and lists nobody as owing who may have paid', async () => {
    const box = seat(STAFF); await open(box, 'debts'); expect(tabs()).toEqual(['Customers owing', 'Money on its way', 'Debt by age'])
    await open(box, 'debts', ['ages']); expect(el!.textContent).not.toContain('Customers owe us'); expect(el!.querySelector('thead')?.textContent).toContain('Supplier'); expect(el!.querySelectorAll('tbody tr').length).toBeGreaterThan(0)
  })
  it('does not tell somebody that there are no bank lines and no exceptions, when they are not given any', async () => {
    whole.quietly(() => { whole.patch('person', STAFF, { roles: [] }) }); const box = seat(STAFF), why = 'You see part of the bank lines, so a total here would be wrong. Nora sees all of it.'
    expect(whole.all('entry').length).toBeGreaterThan(100); expect(whole.all('odd').length).toBeGreaterThan(0); expect(box.all('entry')).toHaveLength(0)
    await open(box, 'bank'); expect(says()).toBe(why); expect(tabs()).toEqual(['Bank statement'])
    await open(box, 'bank', ['odd']); expect(says()).toBe(why); expect(el!.textContent).not.toContain('No exceptions')
  })
  it('opens the books on the first part that can be read, and says why when an account itself is asked for', async () => {
    asRole('manager'); const box = seat(STAFF), ways = () => [...el!.querySelectorAll('.ws-books-ways a')].map((one) => one.textContent)
    await open(box, 'profit', ['books']); expect(ways()).toEqual(['Tax', 'Things you own', 'Paid ahead']); expect(el!.querySelector('[data-closed]')).toBeNull()
    await open(box, 'profit', ['books', 'accounts']); expect(says()).toBe('You see part of the payroll, so a total here would be wrong. Nora sees all of it.')
  })
  it('opens the weeks ahead on the plan for whoever may not know the wages: the owner\'s own plan', async () => {
    const plan = () => [...el!.querySelectorAll('.ws-profit-big, .ws-profit-lines')].map((one) => one.textContent)
    await open(seat(OWNER), 'profit', ['ahead', 'plan']); const his = plan(); expect(his.length).toBeGreaterThan(1)
    asRole('accounts'); await open(seat(STAFF), 'profit', ['ahead']); expect(plan()).toEqual(his); expect(el!.querySelector('[data-closed]')).toBeNull(); expect(el!.querySelector('.ws-books-ways')).toBeNull()
  })
})
