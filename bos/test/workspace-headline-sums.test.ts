// @vitest-environment jsdom
// The big figure on a page is the whole business. Somebody who is given only a part of what it adds up reads the owner's own sum, or whose it is, or nothing: never
// their part as if it were all. Every page is opened as the owner, then as each ready role and as somebody without a role, each on what the server really gives them.
// A new page is in here by being a page. A page that means to say something else to staff stands in OTHER, with its reason and a check.
import { act, createElement as h, Suspense, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { called } from '../workspace/src/base/called.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { KINDS, type Drawer, type Kind, type Role } from '../workspace/src/base/model.ts'
import { isDone, linesOf, takeBack } from '../workspace/src/bank/books.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { dayKey, dayWords } from '../workspace/src/fields/values.ts'
import { ShopMoney } from '../workspace/src/home/shop.tsx'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { rowShown, shownIn } from '../workspace/src/proof/papers.ts'
import { openTo, pagesOf } from '../workspace/src/roles/pages.ts'
import { draftOf, READY } from '../workspace/src/roles/ready.ts'
import { knowsOpen, seesOf } from '../workspace/src/roles/sees.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asSeen, mayWrite, sees } from '../workspace/src/server/sight.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const ROLES = [...READY, 'none'] as const, OWNER = 'nora', STAFF = 'kofi'
type RoleId = (typeof ROLES)[number]
/** A head as it is read: its figure and every line under it. */
type Head = string[]

/** Pages whose head means something else to staff. `is` holds what they read against what the owner reads. */
const all = (heads: Head[]) => heads.flat().join(' ')
const OTHER: Record<string, { why: string; is: (mine: Head[], his: Head[], role: RoleId) => boolean }> = {
  'stock/': { why: 'whoever may not see what things cost reads the shelf in pieces: the same pieces of the same products', is: (mine, his) => !/[$₫]/.test(all(mine)) && all(his).includes(`${mine[0]![0]} pieces of ${/of (\d+) products/.exec(all(mine))?.[1]} products`) },
  'flow/': { why: 'the same cases and the same late ones, but whom each waits for is told from where they stand', is: (mine, his) => all(mine).split(' late')[0] === all(his).split(' late')[0] },
  'pay/': { why: 'their own payslip, never what the business pays', is: (mine, his) => !(all(his).match(/\$[\d,.]+/g) ?? []).some((sum) => all(mine).includes(sum)) },
  // Its head is closed as it should be; the line and the chart under it go with `t3/figures-no-reminder-for-what-is-paid`. Take this line out when that is in.
  'buying/papers': { why: 'whoever takes the goods in has all of them, not the owner alone', is: (mine) => mine.length === 1 && whole.all('person').some((one) => isSaid(mine[0]!, called(one)) && given(one.id, 'invoice').length === given(OWNER, 'invoice').length) },
  'debts/ages': { why: 'whoever may not know which customers owe reads the suppliers\' side, which they have all of', is: (mine) => mine.length === 1 && mine[0]!.join(' ').startsWith(`${pages.find((one) => one.name === 'cash/pay')!.heads[0]![0]} owed to suppliers`) },
  'ways/': { why: 'which guides they have read themselves', is: (mine) => all(mine).includes('guides you have read') },
}
/** Lists that are somebody's own by their name or by what they are for. Their counts are of what that person has. */
const OWN: Record<string, string> = {
  'yes/': 'what waits for their own yes',
  'docs/': 'the pages they may open, and those they keep themselves',
  'flow/': 'what waits for them, and what they may say yes to',
  'accounts/': 'the logins they are let in to',
}
const isPartOf = (some: Head, his: Head) => { let at = 0; for (const one of his) if (one === some[at]) at++; return at === some.length }
/** The same figure in the same words, with a line or two left out: it says less, and nothing else. */
const isLess = (mine: Head, his: Head) => mine.length > 1 && mine[0] === his[0] && mine[1] === his[1] && isPartOf(mine, his)
/** Where the sum of a page would stand: why there is none, who has all of it, and one press that asks an owner for it. Nothing more, and no figure. */
const SAYS = /^You (?:see part of|do not see) the [a-z ]+, so a total here would be wrong\. (.+?) sees all of it\. Ask (.+?) to open it for me$/
const isSaid = (mine: Head, who: string) => { const [, has, asked] = SAYS.exec(mine.join(' ')) ?? []; return has === who && asked === ownerName }
/** The sentence, or beside other figures a dash for the figure, what it is and who has it, and after that nothing the owner does not read there too. */
const isClosed = (mine: Head, his: Head[], owner: string) => { if (isSaid(mine, owner)) return true; const at = mine.findIndex((one) => one.includes(owner)); return mine[0] === '—' && at > 0 && at < 4 && his.some((each) => isPartOf(mine.slice(at + 1), each)) }
const isFine = (mine: Head[], his: Head[], owner: string) => mine.every((one) => his.some((each) => each.join('|') === one.join('|') || isLess(one, each)) || isClosed(one, his, owner))

let whole: Box, modules: Module[], ownerName = ''
class Watch { cb: (seen: unknown[]) => void; constructor(cb: (seen: unknown[]) => void) { this.cb = cb } observe(target: Element) { queueMicrotask(() => this.cb([{ target, isIntersecting: true, intersectionRatio: 1 }])) } unobserve() {} disconnect() {} takeRecords() { return [] } }
class Still { observe() {} unobserve() {} disconnect() {} }
beforeAll(async () => {
  // One moment for everybody: the sample is made of the days before it, and who waits for a word waits a minute longer every minute.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-30T09:30:00Z') })
  vi.stubGlobal('IntersectionObserver', Watch); vi.stubGlobal('ResizeObserver', Still); vi.stubGlobal('CSS', { escape: String, supports: () => false })
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: /reduced-motion|min-width/.test(media), media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  modules = modulesFor('en'); whole = await Box.open(memorySource(), () => shop({})); await bringAsks()
  whole.quietly(() => { for (const id of READY) whole.put('role', { ...draftOf(whole, id, false), id: `ready-${id}`, order: 9, by: OWNER, at: 1 } as Role) })
  ownerName = called(whole.one('person', OWNER))
}, 60_000)
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const asRole = (role: RoleId) => whole.quietly(() => { whole.patch('person', STAFF, { roles: role === 'none' ? [] : [`ready-${role}`] }) })
const given = (who: string, of: Kind) => (whole.all(of) as never[]).filter((one) => sees(whole, who, of, one)).map((one) => asSeen(whole, who, of, one))
/** The app of one person, on what the server gives them. */
function seat(who: string): Box { const box = new Box(memorySource(), Object.fromEntries(KINDS.map((of) => [of, given(who, of)])) as never); (box as { me: string }).me = who; return box }
/** The words of a head in the order they are read, one for each element: what a chart paints itself with and digits that roll past are not read. */
function wordsOf(at: Element): Head {
  const copy = at.cloneNode(true) as Element; for (const one of copy.querySelectorAll('style, svg, [aria-hidden=true]')) one.remove()
  const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT), out: Head = []
  for (let node = walk.nextNode(); node; node = walk.nextNode()) { const text = node.textContent!.replace(/\s+/g, ' ').trim(); if (text) out.push(text) }
  return out
}
/** What the filters and the tabs of a page count: "To match 17", "All 9". A stretch of days is no count. */
type Counts = Map<string, number>
const COUNTED = '.kit-segmented button, .kit-segmented [role=radio], [role=tab], .ws-tabs a', countsOf = (el: Element): Counts => new Map([...el.querySelectorAll(COUNTED)].flatMap((one) => { const [, name, n] = /^(.*\D) \(?([\d,]+)\)?$/.exec(wordsOf(one).join(' ')) ?? []; return name && n ? [[name, Number(n.replaceAll(',', ''))] as const] : [] }))
const HEADS = '.ws-top, .ws-sc-money > *, .ws-num-face, .ws-profit-big, .ws-profit-under > div'
/** A page comes when it is first opened, and on a busy machine that takes its time: what is still on its way is waited for, or its head is never read. */
const wait = (ms: number) => act(async () => { await vi.dynamicImportSettled(); await new Promise((go) => setTimeout(go, ms)) })
async function read(box: Box, page: ComponentType<{ path: string[] }>, path: string[], tabs = false, at = HEADS) {
  const el = document.body.appendChild(document.createElement('div')), found: string[] = []; let root: Root | undefined, broke = ''
  try {
    await act(async () => { root = createRoot(el, { onUncaughtError: (error) => { broke = String(error) } }); root.render(h(BoxContext, { value: box }, h(EveryModule, { value: modules }, h(ModulesContext, { value: modules }, h(ToastProvider, null, h(Suspense, { fallback: null }, h(page, { path }))))))) })
    for (let n = 0; n < 10 && !el.textContent && !broke; n++) await wait(20)
    await wait(el.querySelector('.ws-num-face') ? 60 : 5)
    // The longest stretch a page of the profit can show: a month may hold nothing that they are not given. It stays on year for the pages after it.
    const year = [...el.querySelectorAll<HTMLElement>('.ws-profit-when button[aria-pressed=false]')].find((one) => one.textContent === 'Year'); if (year) { await act(async () => { year.click() }); await wait(5) }
    const counts = countsOf(el), heads = [...(at === HEADS ? el : document).querySelectorAll(at)].map(wordsOf).filter((one) => one.length)
    if (tabs) {
      for (const link of el.querySelectorAll('.ws-tabs a[href^="#"], .ws-num-top a[href^="#"], .ws-books-ways a[href^="#"], [role=tablist] a[href^="#"]')) found.push(link.getAttribute('href')!)
      for (const tab of el.querySelectorAll<HTMLElement>('button[role=tab]')) { const was = location.hash; await act(async () => { tab.click() }); if (location.hash !== was) found.push(location.hash) }
    }
    // Nothing to read but why there is no sum: no row, no list, no box to fill in. Its own tabs do not count as something to read.
    const bare = !!el.querySelector('[data-closed]') && ![...el.querySelectorAll('tbody tr, li, figure, input, textarea, dl')].some((one) => !one.closest('nav, [role=tablist], .ws-tabs, .ws-num-top, .ws-books-ways'))
    return { heads, counts, tabs: found.map((one) => one.replace(/^#\/?/, '')), broke, bare }
  } catch (error) { return { heads: [], counts: new Map() as Counts, tabs: [], broke: String(error), bare: false } } finally { await act(async () => { root?.unmount() }); el.remove(); location.hash = '' }
}
interface Page { id: string; path: string[]; name: string; page: ComponentType<{ path: string[] }>; heads: Head[]; counts: Counts }
const pages: Page[] = [], broken: string[] = []
/** Every page of the owner that has a head figure or counts something, with its tabs and what stands behind them. */
beforeAll(async () => {
  const box = seat(OWNER), home = await read(box, ShopMoney as never, []); pages.push({ id: 'home', path: [], name: 'home/', page: ShopMoney as never, heads: home.heads, counts: home.counts })
  for (const one of modules) {
    if (one.id === 'home') continue
    const page = one.page as unknown as Page['page'], names = [`${one.id}/`]
    for (const name of names) {
      const path = name.split('/').slice(1).filter(Boolean), got = await read(box, page, path, path.length < 3)
      for (const each of got.tabs) if (each.startsWith(`${one.id}/`) && !names.includes(each)) names.push(each)
      if (got.broke) broken.push(`${name}: ${got.broke}`); if (got.heads.length || got.counts.size) pages.push({ id: one.id, path, name, page, heads: got.heads, counts: got.counts })
    }
  }
}, 120_000)

/** Every page of the owner that this person may open, as they read it. Read once for each role, as three questions are asked of the same pages. */
type Theirs = Awaited<ReturnType<typeof read>> & { one: Page }
const theirs = new Map<RoleId, Theirs[]>()
async function readAs(role: RoleId): Promise<Theirs[]> {
  asRole(role); const had = theirs.get(role); if (had) return had
  const box = seat(STAFF), opens = new Set(openTo(pagesOf(box, box.one('person', STAFF)!), modules).map((one) => one.id)), out: Theirs[] = []
  for (const one of pages) if (one.id === 'home' || opens.has(one.id)) out.push({ one, ...await read(box, one.page, one.path, one.id !== 'home' && one.path.length < 3) })
  theirs.set(role, out); return out
}

describe('the big figure of a page', () => {
  it('is read on every page that has one', () => {
    expect(broken).toEqual([])
    expect(pages.map((one) => one.name)).toEqual(expect.arrayContaining(['home/', 'money/', 'debts/', 'debts/way', 'debts/ages', 'cash/', 'cash/pay', 'bank/', 'bank/lines', 'numbers/ready/sales', 'numbers/ready/customers', 'numbers/ready/money', 'numbers/ready/people', 'profit/profit', 'profit/profit/have', 'profit/sales', 'profit/ahead', 'profit/books', 'orders/', 'orders/bills', 'buying/', 'partners/', 'repeats/', 'adverts/brought']))
    expect(pages.length).toBeGreaterThan(60)
  })
  it.each(ROLES)('is the owner\'s, or says whose it is, or is not shown: %s', async (role) => {
    const wrong: string[] = []; let read_ = 0
    for (const { one, heads, broke } of await readAs(role)) {
      const other = OTHER[one.name], his = [...one.heads, ...pages.flatMap((each) => (each.id === one.id && each !== one ? each.heads : []))]; read_++
      if (broke) wrong.push(`${one.name} broke: ${broke}`)
      else if (!isFine(heads, his, ownerName) && !other?.is(heads, his, role)) wrong.push(`${one.name}\n  owner: ${one.heads.map((each) => each.join(' ')).join(' || ')}\n  ${role}: ${heads.map((each) => each.join(' ')).join(' || ')}`)
    }
    expect(wrong).toEqual([]); expect(read_).toBeGreaterThan(3)
  }, 60_000)
})

describe('what the filters and the tabs of a page count', () => {
  // A part of the whole is told as one: it stands under a head that says who has all of it, and is never more than all of it. What cannot be known is not counted.
  it.each(ROLES)('is the owner\'s count, or stands under a closed head, or is not shown: %s', async (role) => {
    const wrong: string[] = []; let read_ = 0
    for (const { one, heads, counts } of await readAs(role)) {
      if (one.id === 'home' || OWN[`${one.id}/`]) continue
      const closed = heads.some((each) => SAYS.test(each.join(' ')) || (each[0] === '—' && each.slice(1, 4).some((word) => whole.all('person').some((who) => word.includes(called(who)))))); read_ += counts.size
      for (const [name, n] of counts) { const his = pages.flatMap((each) => (each.id === one.id && each.counts.has(name) ? [each.counts.get(name)!] : [])); if (!his.includes(n) && !(closed && n <= Math.max(-1, ...his))) wrong.push(`${one.name} ${name}: ${n}, owner ${his.join(' or ') || 'none'}${closed ? ', closed' : ''}`) }
    }
    expect(wrong).toEqual([]); expect(read_).toBeGreaterThan(role === 'sales' ? -1 : 5)
  }, 60_000)
})

describe('the tabs of a page', () => {
  // The one a page opens on stays, as it has to open on something. Every other one that would only say who has it is a door to nothing. They are
  // walked as somebody would, from the page they come in on: a page whose tab is gone is reached by its address alone.
  it.each(ROLES)('lead to something to read, not to why there is nothing: %s', async (role) => {
    const read_ = new Map((await readAs(role)).map((each) => [each.one.name, each])), offered = new Map<string, string>(), walk = [...read_.keys()].filter((name) => name.endsWith('/'))
    for (const name of walk) for (const tab of read_.get(name)?.tabs ?? []) if (tab !== name && !offered.has(tab)) { offered.set(tab, name); if (!walk.includes(tab)) walk.push(tab) }
    expect([...offered].filter(([tab]) => read_.get(tab)?.bare).map(([tab, on]) => `${tab}, offered on ${on}`)).toEqual([])
  }, 60_000)
})

/** What the pages, the reports and Ask add up. The tills are left out: a sum that needs them asks for the books (`BOOKS`), and they have a group of their own below. */
const SUMMED = ['order', 'bill', 'payment', 'openingDebt', 'buy', 'transit', 'transfer', 'entry', 'account', 'wage', 'payrun', 'share', 'duty', 'shift', 'call', 'thread', 'turn', 'round', 'job', 'invoice'] as const satisfies readonly Kind[]
describe('who is said to see all of a kind', () => {
  it.each(ROLES)('is given as many of them as the owner: %s', (role) => {
    asRole(role); const me = whole.one('person', STAFF)!
    expect(SUMMED.flatMap((of) => { const his = given(OWNER, of).length, mine = given(STAFF, of).length; return seesOf(whole, me, [of]) === 'all' && mine !== his ? [`${of}: ${mine} of ${his}`] : [] })).toEqual([])
  })
})

/** What is said of a single row is so, or it is not said: a receipt that is missing, a line of the bank nobody matched, a customer who owes. */
describe('what is said of a row', () => {
  const lost = (box: Box) => { const shown = rowShown(shownIn(box)); return bookOf(box).rows.filter((one) => shown(one) === 'missing').map((one) => one.key) }
  const open = (box: Box) => linesOf(box).filter((one) => !isDone(box, one)).map((one) => one.id)
  const owe = (box: Box) => (knowsOpen(box, box.one('person', box.me)) ? debtors(box, dayKey(Date.now())).map((one) => `${one.name} ${one.owes} ${one.late}`) : [])
  it.each(ROLES)('is so for the owner too: %s', (role) => {
    asRole(role); const his = seat(OWNER), mine = seat(STAFF); expect([lost(his).length, open(his).length, owe(his).length].every((n) => n > 0)).toBe(true)
    for (const of of [lost, open, owe]) { const all_ = new Set(of(his)); expect(of(mine).filter((one) => !all_.has(one))).toEqual([]) }
  })
  it('lets nobody take back a line they see half of', () => {
    asRole('books'); const mine = seat(STAFF), line = linesOf(mine).find((one) => one.did?.acts.some((act) => act.do === 'payment' && !mine.one('payment', act.id)))!
    expect(takeBack(mine, line.id, 'Wrong')).toBe('kept'); expect(mine.one('entry', line.id)!.did).toEqual(line.did)
  })
})

describe('the closed tills', () => {
  const shut = (who: string) => (given(who, 'drawer') as Drawer[]).filter((one) => one.closed)
  it.each(['accounts', 'manager', 'books'] as const)('are open to whoever keeps the books, to read: %s', (role) => {
    asRole(role); const his = shut(OWNER); expect(his.length).toBeGreaterThan(20)
    // The day, the till, what was counted and what it differs by, to the cent, and with it all that the cash book adds up.
    expect(shut(STAFF)).toEqual(his)
    expect(his.filter((was) => mayWrite(whole, STAFF, { of: 'drawer', was, now: { ...was, float: was.float + 1 } }) === true).filter((one) => one.by !== STAFF)).toEqual([])
  })
  it.each(['sales', 'warehouse', 'desk', 'none'] as const)('are open to nobody else, and nor is what lies in the open one: %s', (role) => {
    asRole(role); expect(shut(STAFF)).toEqual([])
    const open = given(STAFF, 'drawer') as Drawer[]; expect(open.every((one) => one.by === STAFF || (!one.moves?.length && !one.float))).toBe(true)
  })
  it.each(['accounts', 'manager'] as const)('make the cash book of %s the owner\'s, to the cent', (role) => {
    asRole(role); const his = bookOf(seat(OWNER)), mine = bookOf(seat(STAFF)); expect(his.now!.cash).toBeGreaterThan(0)
    // Every row where the owner has it, with what there was after it.
    const lines = (book: typeof his) => book.rows.map((one) => [one.key, one.cents, one.left])
    expect([mine.now, lines(mine)]).toEqual([his.now, lines(his)])
  })
  // Who has no page of the till reads them in the cash book: the till, what was counted and what it differs by. Who is not given them is told who has them.
  it.each(['accounts', 'manager', 'books', 'none'] as const)('are read in the cash book, or it says who has them: %s', async (role) => {
    asRole(role); const page = modules.find((one) => one.id === 'cash')!.page as unknown as Page['page'], his = shut(OWNER).sort((a, z) => z.closed!.at - a.closed!.at || (a.id < z.id ? -1 : 1)).slice(0, 30)
    const sum = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`, { heads, broke } = await read(seat(STAFF), page, ['tills'], false, role === 'none' ? '.ws-opened .ws-top' : '.ws-cash-tills > li')
    expect(broke).toBe('')
    if (role === 'none') { expect(heads.map((one) => isSaid(one, ownerName))).toEqual([true]); return }
    const day = (at: number) => dayWords(dayKey(at)), off = (cents: number) => (cents ? `${cents < 0 ? '−' : '+'}${sum(Math.abs(cents))}` : 'It is right')
    expect(heads.map((one) => [one[0], one[1]!.split(' · ')[0], one.find((each) => each.startsWith('$')), one.at(-1)])).toEqual(his.map(({ till, closed: end }) => [till, day(end!.at), sum(end!.count), off(end!.count - end!.expected)]))
  })
})
