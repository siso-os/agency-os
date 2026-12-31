// @vitest-environment jsdom
// origin: siso build. The Tasks page: one typed line is a task, a column with nothing in it is out of the way, a state is one tap.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Row, Table } from '../workspace/src/base/model.ts'
import { readLine } from '../workspace/src/mine/read.ts'
import { dayAfter } from '../workspace/src/calendar/times.ts'
import { nowIn } from '../workspace/src/mine/work.ts'
import Tables from '../workspace/src/tables/tables.tsx'

const glass = vi.hoisted(() => { const glass = { narrow: false }; Object.assign(window, { matchMedia: (asked: string) => ({ get matches() { return glass.narrow && asked.includes('max-width') }, addEventListener() {}, removeEventListener() {} }) }); return glass })
const cleanups: (() => void)[] = []
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); localStorage.clear(); glass.narrow = false; setLocale('en')
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1440); vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800)
  Element.prototype.scrollIntoView = () => {}
})
afterEach(() => { for (const one of cleanups.splice(0)) one(); document.body.replaceChildren(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const stamp = { by: 'ann', at: 1, made: 1 }
const field = (id: string, name: string, type: Table['fields'][number]['type'], more = {}) => ({ id, name, type, ...more })
function house(lang: 'en' | 'vi' = 'en') {
  setLocale(lang)
  const held = bare({ name: 'Paper Boat', currency: 'EUR', lang }, { id: 'ann', name: 'Ann Field' })
  const view = { id: 'all', name: 'Everything', kind: 'grid' as const, tests: [], sort: [], hidden: [] }
  const tasks: Table = { id: 'tasks', name: 'Tasks', one: 'Task', use: 'tasks', order: 1, by: 'ann', at: 1, icon: 'ListTodo', views: [view, { ...view, id: 'doing', name: 'Under way', tests: [{ field: 'state', is: 'is', value: 'doing' }] }], fields: [
    field('name', 'Task', 'text'), field('state', 'State', 'choice', { options: [{ id: 'todo', label: 'To do', tone: 'neutral' }, { id: 'doing', label: 'Doing', tone: 'info' }, { id: 'done', label: 'Done', tone: 'ok' }] }),
    field('who', 'Who', 'person'), field('due', 'Due', 'date', { due: true }), field('rank', 'Priority', 'choice', { options: [{ id: 'high', label: 'High', tone: 'crit' }] }), field('part', 'Part of', 'link', { to: 'tasks' }), field('for', 'Customer', 'link', { to: 'people' }),
  ] } as Table
  const people = { ...tasks, id: 'people', name: 'Customers', one: 'Customer', use: undefined, order: 2, views: [view], fields: [field('name', 'Name', 'text'), field('town', 'Town', 'text')] } as Table
  const row = (table: string, id: string, order: number, values: Row['values']): Row => ({ id, table, order, values, ...stamp })
  held.table = [tasks, people]
  held.row = [row('people', 'juno', 1, { name: 'Juno Lane' }), row('tasks', 't1', 1, { name: 'Order two spare lamps for the small studio upstairs', state: 'todo', who: ['ann'], due: '2026-12-31' }), row('tasks', 't2', 2, { name: 'Read the contract', state: 'todo', who: ['ann'] })]
  held.person = [...held.person!, { id: 'rosa', name: 'Rosa Medina', tone: 'info' } as unknown as Person]
  return new Box(memorySource(), held)
}
async function page(box: Box, path: string[]) {
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  cleanups.push(() => { act(() => root.unmount()); host.remove() })
  await act(async () => { root.render(createElement(ToastProvider, null, createElement(BoxContext.Provider, { value: box }, createElement(Tables, { path })))) })
  return host
}
const line = (host: HTMLElement) => host.querySelector<HTMLInputElement>('.ws-jot input')!
const type = async (input: HTMLInputElement, words: string) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, words); input.dispatchEvent(new Event('input', { bubbles: true })) }) }
const enter = async (input: HTMLInputElement) => { await act(async () => { input.form!.requestSubmit() }) }
const cols = (host: HTMLElement) => [...host.querySelectorAll('.ws-grid-head .ws-col')].map((one) => one.textContent)
const named = (host: ParentNode, name: string | RegExp) => [...host.querySelectorAll('button')].find((one) => (typeof name === 'string' ? one.textContent === name : name.test(one.textContent ?? '')))
const press = async (target: Element, key: string, more = {}) => { await act(async () => { target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })) }) }
const tap = async (cell: Element) => { await act(async () => { for (const kind of ['pointerdown', 'pointerup']) cell.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, button: 0 })) }); await act(async () => { cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) }) }
const cell = (host: HTMLElement, at: number, name: string) => host.querySelector(`.ws-grid-row[data-at="${at}"] [data-col="${cols(host).indexOf(name)}"]`)!
const options = () => [...document.querySelectorAll('.ws-pop [role="option"]')].map((one) => one.textContent)
const choose = async (label: string) => { await act(async () => { [...document.querySelectorAll<HTMLElement>('.ws-pop [role="option"]')].find((one) => one.textContent === label)!.click() }) }
const last = (box: Box) => box.all('row').filter((one) => one.table === 'tasks').sort((a, z) => a.order - z.order).at(-1)!

describe('one typed line is a task', () => {
  it.each([['en', 'Call Mai tomorrow @Rosa #Juno', 'Call Mai'], ['vi', 'Gọi Mai ngày mai @Rosa #Juno', 'Gọi Mai']] as const)('%s: with its day, person and customer; the box is empty and keeps the cursor', async (lang, words, title) => {
    const box = house(lang), host = await page(box, ['tasks']), input = line(host); input.focus()
    await type(input, words); await enter(input)
    expect(last(box).values).toMatchObject({ name: title, who: ['rosa'], for: ['juno'], due: dayAfter(nowIn(box).day) })
    expect(host.querySelector('.ws-grid-body')!.textContent).toContain(title); expect(input.value).toBe(''); expect(document.activeElement).toBe(input)
  })
  it.each([['en', 'Call Mai today', 'Today'], ['en', 'Call Mai tomorrow', 'Tomorrow'], ['vi', 'Gọi Mai ngày mai', 'Ngày mai'], ['en', 'Call Mai in 5 days', '']] as const)('%s: "%s" says its day the way it is said', async (lang, words, says) => {
    const box = house(lang), host = await page(box, ['tasks']); await type(line(host), words); const said = host.querySelector('.ws-jot-says')!.textContent!
    if (says) expect(said).toContain(says); else expect(said).toMatch(/day \d+ \w{3}/)
    expect(/\d/.test(said)).toBe(!says)
  })
  it('takes what the view asks for, unless the line says otherwise', async () => {
    const box = house(), host = await page(box, ['tasks', 'doing'])
    await type(line(host), 'Ring the printer'); await enter(line(host)); expect(last(box).values).toMatchObject({ name: 'Ring the printer', state: 'doing', who: ['ann'] })
  })
  it('says a name that fits nobody, while it is typed and after; it stays in the name', async () => {
    expect(readLine('Call @Zed about #Nowhere, order #12', { day: '2026-12-30', minute: 0 }, [{ words: 'Rosa Medina', is: 'who', value: 'rosa' }])).toMatchObject({ missed: ['@Zed', '#Nowhere'] })
    expect(readLine('Call Mai', { day: '2026-12-30', minute: 0 })).not.toHaveProperty('missed')
    const box = house(), host = await page(box, ['tasks'])
    await type(line(host), 'Call @Zed'); expect(host.querySelector('.ws-jot')!.textContent).toMatch(/Nobody.*Zed/)
    await enter(line(host)); expect(last(box).values.name).toBe('Call @Zed'); expect(document.body.textContent).toMatch(/Nobody.*Zed/)
  })
  it('says so when the view does not show the new one', async () => {
    const box = house(); box.patch('table', 'tasks', { views: [{ ...box.one('table', 'tasks')!.views[0]!, tests: [{ field: 'rank', is: 'filled' }] }] })
    const host = await page(box, ['tasks']); await type(line(host), 'Hidden here'); await enter(line(host)); expect(document.body.textContent).toMatch(/does not show/)
  })
  it('the button for a new one puts the cursor in the line and makes nothing', async () => {
    const box = house(), many = box.all('row').length, host = await page(box, ['tasks'])
    await act(async () => { host.querySelector<HTMLButtonElement>('.ws-table-do .ws-do')!.click() }); expect(document.activeElement).toBe(line(host)); expect(box.all('row').length).toBe(many)
  })
  it('stands on no other table', async () => { expect(line(await page(house(), ['people']))).toBeNull() })
})

describe('a column with nothing in it', () => {
  it('hides, is one tap away, and comes back by itself with a value', async () => {
    const box = house(), host = await page(box, ['tasks']); expect(cols(host)).toEqual(['Task', 'State', 'Who', 'Due'])
    await type(line(host), 'Call Mai !high'); await enter(line(host)); expect(cols(host)).toEqual(['Task', 'State', 'Who', 'Due', 'Priority'])
    await act(async () => { named(host, /^2 empty$/)!.click() }); expect(cols(host)).toHaveLength(7)
    await act(async () => { named(host, /^Hide empty$/)!.click() }); expect(cols(host)).toHaveLength(5)
  })
  it('does not go while somebody works in it, and a new column stands there at once', async () => {
    const box = house(), host = await page(box, ['tasks'])
    await act(async () => { box.patch('row', 't1', { values: { ...box.one('row', 't1')!.values, due: undefined } }) }); expect(cols(host)).toContain('Due')
    await act(async () => { const table = box.one('table', 'tasks')!; box.patch('table', 'tasks', { fields: [...table.fields, field('cost', 'Cost', 'money')] }) }); expect(cols(host)).toContain('Cost')
  })
  it('stays on every other table', async () => { expect(cols(await page(house(), ['people']))).toEqual(['Name', 'Town']) })
})

describe('title, state and keys', () => {
  it('gives the title the room', async () => { const host = await page(house(), ['tasks']); expect(Number(host.querySelector<HTMLElement>('.ws-grid-scroll')!.style.getPropertyValue('--cols').split(' ')[1]!.replace('px', ''))).toBeGreaterThanOrEqual(380); expect(cell(host, 0, 'Task').getAttribute('title')).toContain('upstairs') })
  it('a state is one tap to open and one to choose', async () => {
    const box = house(), host = await page(box, ['tasks']); await tap(cell(host, 0, 'State')); expect(options()).toEqual(['To do', 'Doing', 'Done']); await choose('Done'); expect(box.one('row', 't1')!.values.state).toBe('done')
    await tap(cell(host, 0, 'State')); await choose('Done'); expect(box.one('row', 't1')!.values.state).toBe('done')
  })
  it('S, A and D open state, person and day on the row that has the focus; a day nobody has yet too', async () => {
    const box = house(); box.patch('row', 't1', { values: { ...box.one('row', 't1')!.values, due: undefined } })
    const host = await page(box, ['tasks']), grid = host.querySelector<HTMLElement>('.ws-grid-scroll')!; expect(cols(host)).not.toContain('Due')
    await act(async () => { grid.focus() }); await press(grid, 'ArrowDown')
    await press(grid, 's'); await choose('Doing'); expect(box.one('row', 't2')!.values.state).toBe('doing')
    await press(grid, 'a'); expect(options().join()).toContain('Rosa Medina'); await act(async () => { [...document.querySelectorAll<HTMLElement>('.ws-pop [role="option"]')].find((one) => one.textContent!.includes('Rosa'))!.click() }); expect(box.one('row', 't2')!.values.who).toContain('rosa')
    await press(grid, 'd'); expect(document.querySelector('.ws-pop-day')).not.toBeNull(); expect(cols(host)).toContain('Due')
  })
  it('the letters are letters while somebody types', async () => {
    const box = house(), host = await page(box, ['tasks']), grid = host.querySelector<HTMLElement>('.ws-grid-scroll')!
    await press(line(host), 's'); expect(document.querySelector('.ws-pop')).toBeNull()
    await act(async () => { grid.focus() }); await press(grid, 'Enter'); await press(host.querySelector('.ws-cell-in')!, 's'); expect(document.querySelector('.ws-pop')).toBeNull(); expect(host.querySelector('.ws-cell-in')).not.toBeNull()
  })
})

describe('on a phone', () => {
  it('the line is there and a state is one tap', async () => {
    glass.narrow = true
    const box = house(), host = await page(box, ['tasks']); await vi.waitFor(async () => { await act(async () => {}); expect(host.querySelector('.ws-hand-state button')).not.toBeNull() }); expect(line(host)).not.toBeNull()
    await act(async () => { host.querySelector<HTMLElement>('.ws-hand-state button')!.click() }); expect(options()).toEqual(['To do', 'Doing', 'Done']); await choose('Doing'); expect(box.one('row', 't1')!.values.state).toBe('doing')
  })
})
