// @vitest-environment jsdom
// Pure widget-board Home engine + live Home component tests:
// mode/capability gating, reorder/visibility/span/reset, fail-closed recovery,
// per-user & per-business isolation, bilingual EN/VI controls, and planted-fault checks.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/bos/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare, HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Order, Person, Row, Table } from '../workspace/src/base/model.ts'
import Dress from '../workspace/src/dress/host.tsx'
import { closeDress } from '../workspace/src/dress/index.ts'
import Home from '../workspace/src/home/home.tsx'
import {
  HOME_WIDGET_CATALOG,
  activeHomeWidgets,
  clearHomeBoardLayout,
  createHomeBoardStore,
  getHomeWidgetDefinition,
  homeBoardStorageKey,
  homeWidgetTitle,
  isDefaultHomeBoardLayout,
  isWidgetAllowed,
  loadHomeBoardLayout,
  moveWidget,
  parseHomeBoardLayout,
  resetHomeBoardLayout,
  resolveHomeBoardLayout,
  saveHomeBoardLayout,
  serializeHomeBoardLayout,
  setWidgetSpan,
  toBoardLayout,
  toggleWidgetVisibility,
  type HomeBoardContext,
  type HomeBoardLayout,
  type HomeWidgetId,
} from '../workspace/src/home-board/index.ts'
import { EveryModule, ModulesContext } from '../workspace/src/modules.tsx'

Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  matchMedia: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const AGENCY_CTX: HomeBoardContext = { isShop: false, hasCapability: (cap) => cap === 'numbers' }
const AGENCY_NO_NUMBERS: HomeBoardContext = { isShop: false, hasCapability: () => false }
const SHOP_CTX: HomeBoardContext = { isShop: true, hasCapability: ['numbers', 'orders', 'goods'] }

const cleanups: (() => Promise<void> | void)[] = []

beforeEach(() => {
  localStorage.clear()
  setLocale('en')
})

afterEach(async () => {
  await act(async () => { closeDress() })
  for (const fn of cleanups.splice(0).reverse()) await fn()
  localStorage.clear()
  setLocale('en')
})

function makeWorkspaceHeld(options: {
  name: string
  lang?: 'en' | 'vi'
  shop?: boolean
  me?: string
  fresh?: boolean
}): Held {
  const lang = options.lang ?? 'en'
  const me = options.me ?? 'owner'
  const people: Person[] = [
    { id: 'owner', name: 'An Nguyen', role: 'Owner', team: '', email: 'an@example.com', access: 'owner', presence: 'here' },
    { id: 'staff', name: 'Minh Tran', role: 'Lead', team: '', email: 'minh@example.com', access: 'member', presence: 'here' },
  ]
  if (options.fresh) {
    return bare({ name: options.name, lang, me }, { id: me, name: 'An Nguyen', access: 'owner' })
  }
  const tableA: Table = {
    id: 'projects',
    name: lang === 'vi' ? 'Dự án' : 'Projects',
    one: 'project',
    icon: 'Table2',
    order: 1,
    by: 'owner',
    at: 1,
    views: [],
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'who', name: 'Who', type: 'person' },
      { id: 'due', name: 'Due', type: 'date', due: true },
      { id: 'pct', name: 'Progress', type: 'percent' },
      { id: 'state', name: 'State', type: 'choice', options: [{ id: 'open', label: 'Open', tone: 'neutral' }, { id: 'done', label: 'Done', tone: 'ok' }] },
    ],
  }
  const tableB: Table = {
    id: 'clients',
    name: lang === 'vi' ? 'Khách hàng' : 'Clients',
    one: 'client',
    icon: 'Users',
    order: 2,
    by: 'owner',
    at: 1,
    views: [],
    fields: [{ id: 'name', name: 'Name', type: 'text' }],
  }
  const row: Row = {
    id: 'r1',
    table: 'projects',
    order: 1,
    by: 'owner',
    at: Date.now(),
    made: Date.now(),
    values: { name: 'Launch website', who: [me], due: '2026-12-30', pct: 65, state: 'open' },
  }
  const orders: Order[] = options.shop
    ? [{
        id: 'o1',
        number: 'ORD-1',
        state: 'confirmed',
        currency: lang === 'vi' ? 'VND' : 'USD',
        who: 'Lan',
        by: 'owner',
        at: Date.now() - 60_000,
        lines: [{ id: 'l1', words: 'Ceramic vase', count: 2, price: 250_000, tax: '0' }],
        steps: [{ id: 's1', to: 'confirmed', by: 'owner', at: Date.now() - 60_000 }],
      }]
    : []

  return {
    house: [{
      ...HOUSE,
      name: options.name,
      lang,
      currency: lang === 'vi' ? 'VND' : 'USD',
      me,
      book: options.shop ? { on: '2026-12-01', cash: 5_000_000, bank: 10_000_000 } : undefined,
    }],
    person: people,
    table: [tableA, tableB],
    row: [row],
    order: orders,
    doc: [{ id: 'd1', title: 'Handbook', icon: 'FileText', body: [], parent: null, order: 1, by: 'owner', at: Date.now(), made: Date.now() }],
    notice: [{ id: 'n1', to: me, by: me === 'owner' ? 'staff' : 'owner', at: Date.now() - 10_000, words: 'Shared the draft' }],
  }
}

async function mountHome(held: Held, kept?: Box, me = held.house![0]!.me) {
  const lang = held.house![0]!.lang
  setLocale(lang)
  const box = kept ?? new Box(memorySource(), held)
  box.me = me; if (box.one('house', 'house')!.me !== me) box.quietly(() => box.patch('house', 'house', { me }))
  const mods = modulesFor(lang)
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  cleanups.push(async () => {
    await act(async () => root.unmount())
    host.remove()
  })
  await act(async () => {
    root.render(
      h(BoxContext, { value: box },
        h(EveryModule, { value: mods },
          h(ModulesContext, { value: mods },
            h(ToastProvider, { children: [h(Home, { key: 'home' }), h(Dress, { key: 'dress', menu: { usual: [], front: 0, under: true } })] }),
          ),
        ),
      ),
    )
  })
  await act(() => vi.dynamicImportSettled())  // the page arrives whole: with the pieces that are fetched after its own file
  return { host, box, root }
}

describe('Home widget catalog and role/mode gating', () => {
  it('registers all 11 canonical Home widgets with bilingual EN/VI titles and unique default order', () => {
    const ids = HOME_WIDGET_CATALOG.map((one) => one.id)
    expect(ids).toEqual(['needs', 'shop_money', 'cards', 'steps', 'shop_best', 'today', 'upcoming', 'news', 'goals', 'people', 'moves'])
    expect(new Set(HOME_WIDGET_CATALOG.map((one) => one.defaultOrder)).size).toBe(11)
    for (const def of HOME_WIDGET_CATALOG) {
      expect(def.title.en.length).toBeGreaterThan(0)
      expect(def.title.vi.length).toBeGreaterThan(0)
      expect(homeWidgetTitle(def.id, 'en')).toBe(def.title.en)
      expect(homeWidgetTitle(def.id, 'vi')).toBe(def.title.vi)
      expect(getHomeWidgetDefinition(def.id)).toEqual(def)
    }
    expect(getHomeWidgetDefinition('__proto__')).toBeUndefined()
    expect(getHomeWidgetDefinition('unknown_widget')).toBeUndefined()
  })

  it('excludes shop widgets in non-shop agency mode and includes them in retail shop mode', () => {
    const agencyIds = activeHomeWidgets(AGENCY_CTX).map((one) => one.id)
    expect(agencyIds).not.toContain('shop_money')
    expect(agencyIds).not.toContain('shop_best')
    expect(agencyIds).toEqual(['needs', 'cards', 'steps', 'today', 'upcoming', 'news', 'goals', 'people', 'moves'])

    const shopIds = activeHomeWidgets(SHOP_CTX).map((one) => one.id)
    expect(shopIds).toContain('shop_money')
    expect(shopIds).toContain('shop_best')
    expect(shopIds).toHaveLength(11)
  })

  it('filters out widgets whose required capability is missing or omitted (fail-closed)', () => {
    const withoutNumbers = activeHomeWidgets(AGENCY_NO_NUMBERS).map((one) => one.id)
    expect(withoutNumbers).not.toContain('goals')

    const omittedCaps = activeHomeWidgets({ isShop: false }).map((one) => one.id)
    expect(omittedCaps).not.toContain('goals')

    const setCaps = activeHomeWidgets({ isShop: false, capabilities: new Set(['numbers']) }).map((one) => one.id)
    expect(setCaps).toContain('goals')
  })
})

describe('Pure widget-board layout operations', () => {
  it('moves widgets up and down cleanly with boundary and unknown-ID no-ops', () => {
    const start = resetHomeBoardLayout(AGENCY_CTX)
    const firstId = start.widgets[0]!.id
    const lastId = start.widgets[start.widgets.length - 1]!.id

    expect(moveWidget(start, firstId, 'up')).toBe(start)
    expect(moveWidget(start, lastId, 'down')).toBe(start)
    expect(moveWidget(start, 'shop_money', 'up')).toBe(start)

    const movedUp = moveWidget(start, 'upcoming', 'up')
    const idsAfterUp = movedUp.widgets.map((one) => one.id)
    expect(idsAfterUp.indexOf('upcoming')).toBe(idsAfterUp.indexOf('today') - 1)

    const movedBack = moveWidget(movedUp, 'upcoming', 'down')
    expect(movedBack.widgets.map((one) => one.id)).toEqual(start.widgets.map((one) => one.id))
  })

  it('toggles visibility, changes span, converts to BoardLayout, and resets to default', () => {
    const start = resetHomeBoardLayout(AGENCY_CTX)
    expect(isDefaultHomeBoardLayout(start, AGENCY_CTX)).toBe(true)

    const hiddenNews = toggleWidgetVisibility(start, 'news')
    expect(hiddenNews.widgets.find((one) => one.id === 'news')?.hidden).toBe(true)
    expect(isDefaultHomeBoardLayout(hiddenNews, AGENCY_CTX)).toBe(false)
    expect(toggleWidgetVisibility(hiddenNews, 'news').widgets.find((one) => one.id === 'news')?.hidden).toBe(false)
    expect(toggleWidgetVisibility(start, 'shop_best')).toBe(start)

    const wideToday = setWidgetSpan(hiddenNews, 'today', 'full')
    expect(wideToday.widgets.find((one) => one.id === 'today')?.span).toBe('full')
    expect(setWidgetSpan(wideToday, 'today', 'full')).toBe(wideToday)
    expect(setWidgetSpan(wideToday, 'today', 'huge' as unknown as 'full')).toBe(wideToday)

    const board = toBoardLayout(wideToday)
    expect(board.version).toBe(1)
    expect(board.hidden).toEqual(['news'])
    expect(board.sizes.today).toBe('L')
    expect(board.sizes.upcoming).toBe('M')

    const reconciledFromBoard = resolveHomeBoardLayout(board, AGENCY_CTX)
    expect(reconciledFromBoard).toEqual(wideToday)

    const reset = resetHomeBoardLayout(AGENCY_CTX)
    expect(isDefaultHomeBoardLayout(reset, AGENCY_CTX)).toBe(true)
    expect(reset).toEqual(start)
  })

  it('preserves user order and hidden flags while appending newly added default widgets cleanly', () => {
    const partialSaved = {
      version: 1,
      widgets: [
        { id: 'news', hidden: false, span: 'full' },
        { id: 'today', hidden: true, span: 'half' },
      ],
    }
    const resolved = resolveHomeBoardLayout(partialSaved, AGENCY_CTX)
    expect(resolved.widgets.slice(0, 2)).toEqual([
      { id: 'news', hidden: false, span: 'full' },
      { id: 'today', hidden: true, span: 'half' },
    ])
    expect(resolved.widgets.slice(2).map((one) => one.id)).toEqual(['needs', 'cards', 'steps', 'upcoming', 'goals', 'people', 'moves'])
    expect(resolved.widgets.slice(2).every((one) => one.hidden === false)).toBe(true)
  })
})

describe('Fail-closed recovery on corrupt, stale, or malformed saved JSON', () => {
  const scope = { businessId: 'Cedar Studio', userId: 'an' }

  it('recovers cleanly to default on malformed JSON, wrong version, bad types, unknown widgets, and duplicates', () => {
    const expected = resetHomeBoardLayout(AGENCY_CTX)
    for (const bad of [
      null,
      undefined,
      '',
      '   ',
      '{not-json',
      '[]',
      '42',
      '{"version":2,"businessId":"Cedar Studio","userId":"an","widgets":[]}',
      '{"version":1,"businessId":"Cedar Studio","userId":"an","widgets":"nope"}',
    ]) {
      expect(parseHomeBoardLayout(bad as string | null | undefined, scope, AGENCY_CTX)).toEqual(expected)
    }

    const dirty = JSON.stringify({
      version: 1,
      businessId: 'Cedar Studio',
      userId: 'an',
      widgets: [
        { id: '__proto__', hidden: false, span: 'full' },
        { id: 'phantom_widget', hidden: false, span: 'full' },
        { id: 'today', hidden: 'yes', span: 'mega' },
        { id: 'today', hidden: true, span: 'full' }, // duplicate ignored
        null,
        42,
      ],
    })
    const recovered = parseHomeBoardLayout(dirty, scope, AGENCY_CTX)
    expect(recovered.widgets[0]).toEqual({ id: 'today', hidden: false, span: 'half' })
    expect(recovered.widgets.map((one) => one.id)).not.toContain('phantom_widget')
    expect(new Set(recovered.widgets.map((one) => one.id)).size).toBe(recovered.widgets.length)
  })
})

describe('Per-user and per-business isolation', () => {
  it('generates injective collision-free keys and rejects blank scope parts', () => {
    const k1 = homeBoardStorageKey('a:b', 'c')
    const k2 = homeBoardStorageKey('a', 'b:c')
    expect(k1).not.toBe(k2)
    expect(homeBoardStorageKey('Cedar Studio', 'u1')).not.toBe(homeBoardStorageKey('Cedar Studio', 'u2'))
    expect(homeBoardStorageKey('Cedar Studio', 'u1')).not.toBe(homeBoardStorageKey('Harbor Goods', 'u1'))

    expect(() => homeBoardStorageKey('', 'u1')).toThrow(TypeError)
    expect(() => homeBoardStorageKey('Cedar Studio', '   ')).toThrow(TypeError)
    expect(createHomeBoardStore({ businessId: '', userId: 'u1' })).toBeNull()
    expect(createHomeBoardStore({ businessId: 'Cedar Studio', userId: 'u1' })).not.toBeNull()
  })

  it('isolates saved layouts between users in the same business and across businesses', () => {
    const userA = { businessId: 'Cedar Studio', userId: 'an' }
    const userB = { businessId: 'Cedar Studio', userId: 'minh' }
    const otherBiz = { businessId: 'Harbor Goods', userId: 'an' }

    const customA = toggleWidgetVisibility(moveWidget(resetHomeBoardLayout(AGENCY_CTX), 'moves', 'up'), 'news')
    expect(saveHomeBoardLayout(userA, customA)).toBe(true)

    expect(loadHomeBoardLayout(userA, AGENCY_CTX)).toEqual(customA)
    expect(loadHomeBoardLayout(userB, AGENCY_CTX)).toEqual(resetHomeBoardLayout(AGENCY_CTX))
    expect(loadHomeBoardLayout(otherBiz, AGENCY_CTX)).toEqual(resetHomeBoardLayout(AGENCY_CTX))

    expect(clearHomeBoardLayout(userA)).toBe(true)
    expect(loadHomeBoardLayout(userA, AGENCY_CTX)).toEqual(resetHomeBoardLayout(AGENCY_CTX))
  })
})

describe('Planted-fault security and isolation checks', () => {
  it('PLANTED FAULT 1: blocks leaking shop widgets into a non-shop agency layout', () => {
    const scope = { businessId: 'Cedar Studio', userId: 'an' }
    const shopLayout = resetHomeBoardLayout(SHOP_CTX)
    expect(shopLayout.widgets.map((one) => one.id)).toEqual(expect.arrayContaining(['shop_money', 'shop_best']))

    // Plant a shop-widget payload into an agency user's saved state.
    const planted = serializeHomeBoardLayout(shopLayout, scope)
    const resolved = parseHomeBoardLayout(planted, scope, AGENCY_CTX)
    const resolvedIds = resolved.widgets.map((one) => one.id)

    expect(resolvedIds).not.toContain('shop_money')
    expect(resolvedIds).not.toContain('shop_best')
    expect(isWidgetAllowed(getHomeWidgetDefinition('shop_money')!, AGENCY_CTX)).toBe(false)
    expect(isWidgetAllowed(getHomeWidgetDefinition('shop_best')!, AGENCY_CTX)).toBe(false)

    // Prove the same leak attempt in raw localStorage never leaks into rendered agency Home.
    localStorage.setItem(homeBoardStorageKey(scope.businessId, scope.userId), planted)
    const loaded = loadHomeBoardLayout(scope, AGENCY_CTX)
    expect(loaded.widgets.map((one) => one.id)).not.toContain('shop_money')
    expect(loaded.widgets.map((one) => one.id)).not.toContain('shop_best')
  })

  it('PLANTED FAULT 2: blocks cross-user and cross-business layout bleed even if raw JSON is copied across keys', () => {
    const scopeA = { businessId: 'Cedar Studio', userId: 'an' }
    const scopeB = { businessId: 'Cedar Studio', userId: 'minh' }
    const scopeOtherBiz = { businessId: 'Harbor Goods', userId: 'an' }

    const customizedA = setWidgetSpan(toggleWidgetVisibility(resetHomeBoardLayout(AGENCY_CTX), 'today'), 'news', 'full')
    const rawFromA = serializeHomeBoardLayout(customizedA, scopeA)

    // Plant User A's serialized JSON directly into User B's and Other Business's storage slots.
    localStorage.setItem(homeBoardStorageKey(scopeB.businessId, scopeB.userId), rawFromA)
    localStorage.setItem(homeBoardStorageKey(scopeOtherBiz.businessId, scopeOtherBiz.userId), rawFromA)

    // Both must reject the foreign scope envelope and recover fail-closed to default.
    const loadedB = loadHomeBoardLayout(scopeB, AGENCY_CTX)
    const loadedOtherBiz = loadHomeBoardLayout(scopeOtherBiz, AGENCY_CTX)
    expect(isDefaultHomeBoardLayout(loadedB, AGENCY_CTX)).toBe(true)
    expect(isDefaultHomeBoardLayout(loadedOtherBiz, AGENCY_CTX)).toBe(true)
    expect(loadedB.widgets.find((one) => one.id === 'today')?.hidden).toBe(false)
    expect(loadedOtherBiz.widgets.find((one) => one.id === 'news')?.span).toBe('half')
  })

  it('PLANTED FAULT 3: blocks capability escalation when a saved layout injects goals without numbers capability', () => {
    const scope = { businessId: 'Cedar Studio', userId: 'minh' }
    const privilegedLayout = resetHomeBoardLayout(AGENCY_CTX)
    expect(privilegedLayout.widgets.map((one) => one.id)).toContain('goals')

    const planted = serializeHomeBoardLayout(privilegedLayout, scope)
    const restricted = parseHomeBoardLayout(planted, scope, AGENCY_NO_NUMBERS)
    expect(restricted.widgets.map((one) => one.id)).not.toContain('goals')
  })
})

describe('Home component DOM integration (EN/VI, agency vs shop, persistence, isolation)', () => {
  const widgets = '[data-home-board] > [data-home-widget], [data-home-board] > .ws-home-quiet [data-home-widget]'
  const cardsOn = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>(widgets)].map((one) => one.dataset.homeWidget)
  const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').trim() === name)
  const press = async (name: string) => { const one = await vi.waitFor(() => { const found = button(name); if (!found) throw new Error(`no button "${name}"`); return found }, 5000); await act(async () => one.click()) }
  const key = async (name: string, of: KeyboardEventInit) => { const one = button(name)!; await act(async () => { one.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...of })) }) }
  const finish = async () => { await act(async () => document.querySelector<HTMLButtonElement>('.ws-dp > footer button:last-child')!.click()) }
  const customize = async (host: HTMLElement) => { await act(async () => host.querySelector<HTMLButtonElement>('[data-home-board-toggle]')!.click()); await vi.waitFor(() => { if (!document.querySelector('.ws-arr-grip')) throw new Error('not yet') }, 5000) }
  const lies = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-home-widget="${id}"]`)

  it('keeps empty parts together only outside arrangement, with their saved order and language', async () => {
    const { host } = await mountHome({ ...makeWorkspaceHeld({ name: 'Cedar Studio', lang: 'en', shop: false, me: 'owner' }), notice: [] })
    const quiet = () => host.querySelector('.ws-home-quiet')
    expect(quiet()?.textContent).toBe('Nothing in the calendar today, nothing coming up and no news.')
    await customize(host)
    expect(quiet()).toBeNull()
    for (const id of ['today', 'upcoming', 'news']) expect(lies(host, id)?.querySelector('.ws-arr-grip')).toBeTruthy()
    await key('Move Coming up', { key: 'ArrowLeft' })
    await press('Put For you away'); await finish()
    expect(quiet()?.textContent).toBe('Nothing coming up and nothing in the calendar today.')
  })

  it('is arranged on Home itself, by the keys as well, is kept with the person, and every step goes back', async () => {
    const held = makeWorkspaceHeld({ name: 'Cedar Studio', lang: 'en', shop: false, me: 'owner' })
    const { host, box } = await mountHome(held), toggle = host.querySelector<HTMLButtonElement>('[data-home-board-toggle]')!
    expect(toggle.textContent).toContain('Customize'); expect(toggle.getAttribute('aria-expanded')).toBe('false'); expect(document.querySelector('.ws-arr-grip')).toBeNull()
    expect(lies(host, 'moves')?.hasAttribute('data-wide')).toBe(true)

    await customize(host)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    // No card of a shop in an agency, and what is in a card is only looked at meanwhile.
    expect(button('Move Business money')).toBeUndefined(); for (const one of host.querySelectorAll('[data-home-board] > [data-home-widget] > :not(.ws-arr, .ws-arr-plate, .ws-arr-says, .ws-arr-name)')) expect((one as HTMLElement).inert).toBe(true)
    // One button on Home. What else can be arranged folds open in the same panel, no dialog over it, and is not there while there is nothing in it.
    const folds = () => [...document.querySelectorAll('.ws-personal-fold > summary')].map((one) => [!!one.closest('.ws-dp-room'), one.textContent])
    expect(folds()).toEqual([])
    expect(document.querySelectorAll('[aria-controls=ws-dress]').length).toBe(1)
    const was = cardsOn(host); expect(was.indexOf('today')).toBeLessThan(was.indexOf('upcoming'))

    await key('Move Coming up', { key: 'ArrowLeft' }); expect(cardsOn(host).indexOf('upcoming')).toBeLessThan(cardsOn(host).indexOf('today'))
    expect(folds()).toEqual([[true, 'Pins, order and defaults']])
    await key('Move Today', { key: 'ArrowRight', shiftKey: true }); expect(lies(host, 'today')!.dataset.homeSpan).toBe('wide')
    // Two columns are the widest it reads well at.
    await key('Move Today', { key: 'ArrowRight', shiftKey: true }); expect(lies(host, 'today')!.dataset.homeSpan).toBe('wide')
    await press('Put For you away'); expect(button('Put For you on Home')).toBeTruthy()
    const mine = box.one('person', 'owner')!.personal!; expect(Object.keys(mine)).toEqual(['home.board.desk']); expect(localStorage.getItem(homeBoardStorageKey('Cedar Studio', 'owner'))).toBeNull()

    // Done: the page is itself again, and lies as it was arranged. On the next device too, for it is kept with the person.
    await finish(); expect(document.querySelector('.ws-arr-grip')).toBeNull(); expect(lies(host, 'news')).toBeNull(); expect(document.querySelector('[data-home-widget] > [inert]')).toBeNull()
    const again = await mountHome(held, box); expect(lies(again.host, 'news')).toBeNull(); expect(lies(again.host, 'today')!.dataset.homeSpan).toBe('wide')

    await customize(host)
    await press('Put For you on Home'); expect(cardsOn(host)[0]).toBe('news')
    await press('Undo'); expect(button('Put For you on Home')).toBeTruthy()
    await press('Start again'); expect(cardsOn(host)).toEqual(was); expect(box.one('person', 'owner')!.personal).toBeUndefined()
    await finish()
  })

  it('comes out as it was laid: the order, the widths and what is put away, with the money where it was put', async () => {
    const { host } = await mountHome(makeWorkspaceHeld({ name: 'Clay House', lang: 'en', shop: true, me: 'owner' }))
    const said = (one: HTMLElement) => `${one.dataset.homeWidget ?? 'needs'} ${one.dataset.homeSpan ?? 'full'}`, all = `.ws-home-first, ${widgets}`
    // A card with nothing in it today says so while Home is arranged, and is not on the page after.
    const laid = () => [...host.querySelectorAll<HTMLElement>(all)].filter((one) => one.querySelector(':scope > .ws-arr') && !one.querySelector(':scope > .ws-arr-says')).map(said)
    const page = () => [...host.querySelectorAll<HTMLElement>(all)].filter((one) => one.textContent).map(said), inTop = () => !!host.querySelector('.ws-home-first .ws-sc-money')
    const same = async () => { let was: string[] = []; await vi.waitFor(() => { was = laid(); expect(was).toContain('shop_money full') }, 5000); await finish(); await vi.waitFor(() => { expect(page()).toEqual(was) }, 5000); return was }
    await vi.waitFor(() => { expect(inTop()).toBe(true) }, 5000)
    // Looked at and left as it comes, it is as it came.
    await customize(host); await vi.waitFor(() => { expect(laid().slice(0, 3)).toEqual(['needs full', 'shop_money full', 'cards full']) }, 5000); await finish(); expect(inTop()).toBe(true)
    // One card far below is moved: the head is no longer as it comes either, but as it was seen to lie.
    await customize(host); await key('Move Today', { key: 'ArrowRight' }); expect((await same()).slice(0, 3)).toEqual(['needs full', 'shop_money full', 'cards full']); expect(inTop()).toBe(false)
    await customize(host); await key('Move Needs you', { key: 'ArrowRight' }); await key('Move Today', { key: 'ArrowRight', shiftKey: true }); await press('Put For you away'); const was = await same()
    expect(was.slice(0, 2)).toEqual(['shop_money full', 'needs full']); expect(was).toContain('today wide'); expect(was.some((one) => one.startsWith('news'))).toBe(false)
  })

  it('is carried by a finger while the page stays where it is, and what is put away is not looked for', async () => {
    const { host } = await mountHome(makeWorkspaceHeld({ name: 'Cedar Studio', lang: 'en', shop: false, me: 'owner' })); await customize(host)
    const swipe = () => { const move = new Event('touchmove', { bubbles: true, cancelable: true }); lies(host, 'today')!.dispatchEvent(move); return move.defaultPrevented }
    const finger = (type: string) => act(async () => { button('Move Today')!.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: 5, clientY: 5 })) })
    const looked: (string | undefined)[] = [], whole = HTMLElement.prototype as { animate?: unknown; getAnimations?: unknown; scrollIntoView?: unknown }, before = { animate: whole.animate, getAnimations: whole.getAnimations, scrollIntoView: whole.scrollIntoView }
    // What lies under the hand: nothing but the page, until the test says it is the tray.
    let under: Element[] = []; const at = document as { elementsFromPoint?: unknown }, points = at.elementsFromPoint; at.elementsFromPoint = () => under
    whole.animate = () => ({}); whole.getAnimations = () => []; whole.scrollIntoView = function (this: HTMLElement) { looked.push(this.dataset.homeWidget) }
    try {
      // The ground of the cards fades in as arranging opens, and never again once a hand has taken one.
      expect(document.documentElement.dataset.arranging).toBe('opens')
      expect(swipe()).toBe(false); await finger('pointerdown'); expect(lies(host, 'today')!.dataset.held).toBe('move'); expect(swipe()).toBe(true); expect(document.documentElement.dataset.arranging).toBe('')
      await finger('pointerup'); expect(lies(host, 'today')!.dataset.held).toBeUndefined(); expect(swipe()).toBe(false)
      await key('Move Coming up', { key: 'ArrowLeft' }); expect(looked).toEqual(['upcoming'])
      await key('Move For you', { key: 'Delete' }); expect(button('Put For you on Home')).toBeTruthy(); expect(looked).toEqual(['upcoming'])
      // Out of the tray by the mouse: as long as it is over the tray no card on the page makes room for it, and on the page it has its ground at once.
      const order = () => [...document.querySelectorAll('style')].map((one) => one.textContent!).find((one) => one.includes("[data-home-widget='news']"))!, was = order(), out = button('Put For you on Home')!
      const mouse = (on: EventTarget, type: string, x: number) => act(async () => { on.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: 'mouse', clientX: x, clientY: 5 })) })
      under = [document.querySelector('[data-home-tray]')!]; await mouse(out, 'pointerdown', 900); await mouse(window, 'pointermove', 880)
      expect(lies(host, 'news')!.dataset.held).toBe('move'); expect(order()).toBe(was); expect(was).toMatch(/'news'\]\{--ws-away/)
      under = []; await mouse(window, 'pointermove', 300); expect(order()).not.toMatch(/'news'\]\{--ws-away/); expect(lies(host, 'news')!.querySelector('.ws-arr-plate')).toBeTruthy(); expect(document.documentElement.dataset.arranging).toBe('')
      under = [document.querySelector('[data-home-tray]')!]; await mouse(window, 'pointermove', 890); await mouse(window, 'pointerup', 890); expect(order()).toBe(was); expect(button('Put For you on Home')).toBeTruthy()
    } finally { Object.assign(whole, before); at.elementsFromPoint = points }
    await finish()
  })

  it('is one\'s own: a colleague has theirs, until the owner lays one for everybody, and who has arranged their own keeps it', async () => {
    const held = makeWorkspaceHeld({ name: 'Cedar Studio', lang: 'en', shop: false, me: 'owner' }), box = new Box(memorySource(), held)
    const as = async (id: string) => { const { host: theirs, root } = await mountHome(held, box, id), ids = cardsOn(theirs); await act(async () => root.unmount()); box.me = 'owner'; return ids }
    expect(await as('staff')).toContain('news')
    const { host: mine } = await mountHome(held, box); await customize(mine); await press('Put For you away'); await press('Make this everybody’s Home'); await finish()
    expect(box.one('house', 'house')!.personal?.['home.board.desk']).toBeTruthy(); expect(await as('staff')).not.toContain('news')
  })

  it('says all of it in Vietnamese, with the cards of a shop', async () => {
    const { host } = await mountHome(makeWorkspaceHeld({ name: 'Tiệm Gốm Nam', lang: 'vi', shop: true, me: 'owner' }))
    expect(host.querySelector('[data-home-board-toggle]')!.textContent).toContain('Tùy chỉnh')
    await customize(host)
    const panel = document.querySelector('.ws-dp')!; for (const said of ['Tùy chỉnh', 'Đã cất', 'Hoàn tác', 'Xong']) expect(panel.textContent).toContain(said)
    expect(button('Di chuyển Hôm nay')).toBeTruthy(); expect(button('Di chuyển Việc sắp tới')).toBeTruthy()
    await finish()
  })

  it('recovers without crashing when localStorage holds corrupt JSON for the active user', async () => {
    localStorage.setItem(homeBoardStorageKey('Cedar Studio', 'owner'), '{corrupt-json!!!')
    const held = makeWorkspaceHeld({ name: 'Cedar Studio', lang: 'en', shop: false, me: 'owner' })
    const { host } = await mountHome(held)

    expect(host.querySelector('[data-home-widget="today"]')).not.toBeNull()
    expect(host.querySelector('[data-home-widget="upcoming"]')).not.toBeNull()
    expect(host.querySelector('[data-home-widget="news"]')).not.toBeNull()
  })

  it('preserves fresh onboarding flow without regressions', async () => {
    const held = makeWorkspaceHeld({ name: 'Fresh Co', lang: 'en', fresh: true })
    const { host } = await mountHome(held)
    // Its Home comes with what is in it, and not empty for a moment: so it is waited for.
    await vi.waitFor(async () => { await act(async () => {}); expect(host.querySelector('.ws-home')).not.toBeNull() }, 10_000)
    // The way into Customize is there, for the menu and the look; the cards are not, for there is nothing in them yet.
    expect(host.querySelectorAll('[data-home-board-toggle]').length).toBe(1); expect(host.querySelector('[data-home-board]')).toBeNull()
  })
})
