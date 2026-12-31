// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { LookTable, PreviewFields, Records } from '../workspace/src/base/records.tsx'
import { Grid } from '../workspace/src/tables/grid.tsx'
import { Show } from '../workspace/src/tables/show.tsx'
import type { Role, Row, Table } from '../workspace/src/base/model.ts'

const host = document.createElement('div')
let root: ReturnType<typeof createRoot>, box: Box
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => { queueMicrotask(() => run(0)); return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  localStorage.clear()
  setLocale('en')
  box = new Box(memorySource(), bare({ name: 'Example' }))
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  setLocale('vi')
})
const draw = (child: ReactNode) => act(async () => root.render(<BoxContext value={box}>{child}</BoxContext>))
const one = (css: string) => host.querySelector<HTMLElement>(css)!
const click = (css: string) => act(async () => one(css).click())
const rows = Array.from({ length: 52 }, (_, n) => ({ id: String(52 - n), name: 'Item ' + (52 - n) }))
const look = { title: (row: typeof rows[number]) => row.name, href: (row: typeof rows[number]) => '#/items/' + row.id, detail: (row: typeof rows[number]) => <input aria-label="Note" defaultValue={row.name} /> }
const table = (items = rows) => <LookTable rows={items} look={look} rowKey={r => r.id} label="Items" memoryKey={false} columnFilters={false}
  filter={r => r.id !== '2'} columns={[{ id: 'name', header: 'Name' }, { id: 'action', header: '', cell: () => <button type="button">Collect</button> }]} />

it('previews only sorted matches, crosses 50 to 51, and restores the current row on Escape', async () => {
  await draw(table())
  await click('.kit-dt-sort')
  await click('.kit-dt-row td:last-child button')
  expect(one('aside')).toBeNull()
  await click('[data-look-at="49"] .kit-dt-open')
  expect(one('aside h2').textContent).toBe('Item 51')
  expect(one('aside small').textContent).toContain('50 of 51')
  await click('aside [aria-label="Next"]')
  expect(one('aside a').getAttribute('href')).toBe('#/items/52')
  expect(one('aside [aria-label="Next"]').hasAttribute('disabled')).toBe(true)
  expect(one('[data-active] .kit-dt-open').textContent).toBe('Item 52')
  await act(async () => { one('aside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(one('aside')).toBeNull()
  expect(document.activeElement).toBe(one('[data-look-at="50"] .kit-dt-open'))
})

it('keeps identity through a sort and forgets a removed result even if it returns', async () => {
  await draw(table())
  await click('.kit-dt-open')
  await click('.kit-dt-sort')
  expect(one('aside small').textContent).toContain('51 of 51')
  expect(one('[data-active] .kit-dt-open').textContent).toBe('Item 52')
  await draw(table(rows.slice(1)))
  expect(one('aside')).toBeNull()
  await draw(table())
  expect(one('aside')).toBeNull()
})

it('keeps the same mounted list, skips shortcuts in inputs and carries the open row to the next card page', async () => {
  await draw(<Records rows={rows} label="Items" look={look} content={row => ({ name: row.name, picture: null })} />)
  const list = one('.kit-things')
  await click('[data-look-at="19"] .kit-thing-name')
  await act(async () => { one('aside input').dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true })) })
  expect(one('aside h2').textContent).toBe('Item 33')
  await act(async () => { one('aside').dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true })) })
  expect(one('aside h2').textContent).toBe('Item 32')
  expect(one('.kit-things')).toBe(list)
  await click('aside [aria-label="Close and go back"]')
  expect(document.activeElement).toBe(one('[data-look-at="20"] .kit-thing-name'))
})

it('renders the existing fields read-only when the workspace stops writes', async () => {
  const table = box.all('table')[0]!
  const row = { id: 'one', table: table.id, by: box.me, made: 1, at: 1, order: 1, values: { rank: 'mid' } }
  box.put('row', row)
  box.still = () => {}
  await draw(<PreviewFields row={row} table={table} />)
  expect(one('dl').textContent).toContain('Middle')
  expect(one('dl button, dl input, dl textarea')).toBeNull()
})

const grid = async (restricted = false) => {
  const held = bare({ name: 'Example' }, restricted ? { access: 'member', roles: ['staff'] } : {})
  const original = held.table![0]!
  const table: Table = { ...original, fields: [
    original.fields[0]!, { id: 'town', name: 'Town', type: 'text' }, { id: 'memo', name: 'Memo', type: 'text' },
    { id: 'tags', name: 'Groups', type: 'choices', options: [
      { id: 'a', label: 'One', tone: 'info' }, { id: 'b', label: 'Two', tone: 'ok' }, { id: 'c', label: 'Three', tone: 'warn' },
    ] },
  ] }
  const row = (id: string, tags: string[], order: number): Row => ({ id, table: table.id, order, values: { name: id, tags, town: 'West', memo: 'Hidden note' }, by: 'me', at: 1, made: 1 })
  const items = [row('Leave out', ['a'], 1), row('Repeated', ['b', 'c'], 2), row('Last', ['c'], 3)]
  const role: Role = { id: 'staff', name: 'Staff', icon: 'Boxes', order: 1, opens: ['tables'], by: 'me', at: 1, parts: {},
    tables: { [table.id]: { sees: 'all', change: true, columns: { memo: 'hidden', town: 'read' } } } }
  box = new Box(memorySource(), { ...held, role: restricted ? [role] : [], table: [table], row: items })
  const view = { ...table.views[0]!, id: 'second', name: 'Second view', group: 'tags' }
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1120)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(760)
  await draw(<ToastProvider><Grid table={table} view={view} rows={items} /></ToastProvider>)
}

it('uses the unfolded order and distinct occurrences, then returns to the same grid column', async () => {
  await grid()
  await click('.ws-grid-group button')
  const gridElement = one('[role="grid"]')
  const key = (key: string) => act(async () => { gridElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })
  await act(async () => gridElement.focus())
  await key('ArrowRight')
  await key(' ')
  expect(one('aside h2').textContent).toBe('Repeated')
  expect(one('aside small').textContent).toContain('1 of 3')
  await click('aside [aria-label="Next"]')
  expect(one('aside h2').textContent).toBe('Repeated')
  expect(one('.ws-grid-row[aria-current]').dataset.at).toBe('1')
  await click('aside [aria-label="Next"]')
  expect(one('aside h2').textContent).toBe('Last')
  await click('aside [aria-label="Close and go back"]')
  expect(document.activeElement).toBe(gridElement)
  expect(one('.ws-grid-row[data-at="2"] [data-on]').dataset.col).toBe('1')
})

it('hides restricted columns, respects read-only ones and closes on loss of row access', async () => {
  await grid(true)
  await click('.ws-open')
  expect(one('aside').textContent).not.toContain('Hidden note')
  expect(one('aside').textContent).toContain('West')
  expect(one('aside input[aria-label="Town"]')).toBeNull()
  await act(async () => { box.patch('role', 'staff', { tables: {} }) })
  expect(one('aside')).toBeNull()
})

it('opens a Vietnamese phone sheet, leaves the list mounted and closes on Back', async () => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('max-width') || query.includes('pointer: coarse'), addEventListener() {}, removeEventListener() {} }))
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.open = true } })
  setLocale('vi')
  box = new Box(memorySource(), bare({ lang: 'vi' }))
  await draw(table())
  const list = one('.kit-dt-table')
  await click('.kit-dt-open')
  const sheet = document.querySelector<HTMLDialogElement>('dialog.ws-look-sheet')!
  expect(sheet.open).toBe(true)
  expect(sheet.textContent).toContain('1 trên 51')
  await act(async () => sheet.querySelector<HTMLButtonElement>('button[aria-label="Tiếp"]')!.click())
  expect(sheet.textContent).toContain('2 trên 51')
  expect(sheet.querySelector('a')?.getAttribute('href')).toBe('#/items/51')
  await act(async () => {
    const popped = new Promise<void>(resolve => window.addEventListener('popstate', () => resolve(), { once: true }))
    history.back()
    await popped
  })
  expect(document.querySelector('dialog.ws-look-sheet')).toBeNull()
  expect(one('.kit-dt-table')).toBe(list)
  expect(document.activeElement).toBe(one('[data-look-at="1"] .kit-dt-open'))
})

it('writes the edited field to the current record and keeps the other record untouched', async () => {
  await grid()
  await click('.ws-open')
  const first = one('aside a[aria-label="Full page"]').getAttribute('href')
  const town = one('aside input[aria-label="Town"]') as HTMLInputElement
  await act(async () => {
    town.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(town, 'North')
    town.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => town.blur())
  const changed = box.all('row').filter(row => row.values.town === 'North')
  expect(changed).toHaveLength(1)
  expect(first).toContain(encodeURIComponent(changed[0]!.id))
  expect(box.all('row').filter(row => row.values.town === 'West')).toHaveLength(2)
  await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(one('aside')).toBeNull()
})

it('keeps a tick and an explicit field link independent of row navigation', async () => {
  const tick = vi.fn(), follow = vi.fn()
  await draw(<LookTable rows={rows} look={look} rowKey={r => r.id} label="Items" memoryKey={false} columnFilters={false}
    select={{ keys: new Set(['52']), onChange: tick }} columns={[{ id: 'name', header: 'Name' },
      { id: 'link', header: 'Site', cell: () => <a href="#site" onClick={event => { event.preventDefault(); follow() }}>Site</a> }]} />)
  await click('tbody input')
  expect(tick).toHaveBeenCalledWith(new Set())
  await click('tbody td:last-child a')
  expect(follow).toHaveBeenCalledOnce()
  expect(one('aside')).toBeNull()
  await click('.kit-dt-open')
  await click('aside [aria-label="Next"]')
  expect((one('tbody input') as HTMLInputElement).checked).toBe(true)
})

it('opens a card beside its board, steps down the columns, and gives the card back on Escape', async () => {
  const held = bare({ name: 'Example' }), original = held.table[0]!
  const table: Table = { ...original, fields: [original.fields[0]!, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'todo', label: 'To do', tone: 'info' }, { id: 'done', label: 'Done', tone: 'ok' }] }] }
  const row = (id: string, state: string, order: number): Row => ({ id, table: table.id, order, values: { [table.fields[0]!.id]: id, state }, by: 'me', at: 1, made: 1 })
  const items = [row('First done', 'done', 1), row('First to do', 'todo', 2), row('Next to do', 'todo', 3)], card = (id: string) => `.ws-board a[href$="${encodeURIComponent(id)}"]`
  box = new Box(memorySource(), { ...held, table: [table], row: items })
  // jsdom scrolls nothing.
  const seen = vi.fn(); Object.assign(Element.prototype, { scrollIntoView: seen })
  await draw(<ToastProvider><Show table={table} view={{ ...table.views[0]!, id: 'board', name: 'Board', kind: 'board', group: 'state' }} rows={items} /></ToastProvider>)
  await click(card('Next to do'))
  expect(one('.ws-board')).not.toBeNull()
  expect(one('aside h2').textContent).toBe('Next to do')
  expect(one('aside small').textContent).toContain('2 of 3')
  expect(one(card('Next to do')).getAttribute('aria-current')).toBe('true')
  await click('aside [aria-label="Next"]')
  expect(one('aside h2').textContent).toBe('First done'); expect(seen).toHaveBeenCalledOnce()
  expect(host.querySelectorAll('[aria-current]')).toHaveLength(1)
  await act(async () => { one('aside').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(one('aside')).toBeNull()
  expect(document.activeElement).toBe(one(card('First done')))
  // With a key held the link is a link, and nothing opens here.
  await act(async () => { one(card('First to do')).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })) })
  expect(one('aside')).toBeNull()
})
