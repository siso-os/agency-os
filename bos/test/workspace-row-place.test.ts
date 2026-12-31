// @vitest-environment jsdom
// A row's own page follows the list it was opened from: that view, its search and its order. The way back finds the list as it was left.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Row, Table, View } from '../workspace/src/base/model.ts'
import { swap, useTurns } from '../workspace/src/base/turn.ts'
import { readHashQuery, writeHashQuery } from '../workspace/src/base/url-state.ts'
import { usePath } from '../workspace/src/base/words.ts'
import { standing, useShown, useStood, type Stood } from '../workspace/src/tables/shown.ts'

const view = (id: string) => ({ id, name: id, kind: 'grid', tests: [], sort: [] }) as unknown as View
const table = { id: 'jobs', fields: [{ id: 'name', type: 'text' }, { id: 'day', type: 'date' }], views: [view('all'), view('mine')] } as unknown as Table
const rows = ['a', 'b', 'c', 'd'].map((id, order) => ({ id, table: 'jobs', order, values: { name: id } }) as unknown as Row)
const box = { me: 'ann', one: (_: string, id: string) => rows.find((one) => one.id === id) } as unknown as Box

let root: Root | undefined, stood: Stood | undefined, list: Row[] = []
const tick = () => new Promise((done) => setTimeout(done, 30)), at = (hash: string) => act(async () => { location.hash = hash; await tick() })
const List = ({ of }: { of: View }) => { useShown(table, of, list); return null }
const One = ({ id }: { id: string }) => { const row = rows.find((one) => one.id === id)!; stood = useStood(box, table, row, rows); return createElement('main', { className: 'ws-main' }, createElement('a', { 'data-up': '', href: stood.href }), createElement('a', { id: 'plain', href: '#/tables/jobs/mine' }), createElement('a', { id: 'late', href: '#/tables/jobs/mine?q=late' }), createElement('a', { id: 'thing', href: '#/tables/jobs/mine/at/c' })) }
const App = () => { useTurns((path) => path.length - 1); const [, , where, id] = usePath(); return where === 'row' ? createElement(One, { key: id, id: id! }) : createElement(List, { of: table.views.find((one) => one.id === where) ?? table.views[0]! }) }
const open = async (hash: string) => { history.replaceState(null, '', hash); root = createRoot(document.body.appendChild(document.createElement('div'))); await act(async () => { root!.render(createElement(App)); await tick() }) }

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true })
afterEach(() => { act(() => root?.unmount()); document.body.replaceChildren(); list = []; stood = undefined; for (const one of rows) delete one.bin })

it('follows the list it was opened from, in the order it stood there, and not the first view of the table', async () => {
  list = [rows[3]!, rows[1]!, rows[1]!, rows[0]!]; await open('#/tables/jobs/mine')
  await at('#/tables/jobs/row/b')
  expect(stood).toMatchObject({ at: 1, many: 3, prev: 'd', next: 'a', href: '#/tables/jobs/mine' }); expect(stood!.view.id).toBe('mine')
})

it('steps to the next row on the same step of the way, so one press leads back to the list, search and all', async () => {
  list = [rows[3]!, rows[1]!, rows[0]!]; await open('#/tables/jobs/mine')
  act(() => writeHashQuery({ q: 'desk' })); expect(history.state?.ws).toBe(0)
  await at('#/tables/jobs/row/d'); const long = history.length
  await act(async () => { swap('#/tables/jobs/row/b'); await tick() }); await act(async () => { swap('#/tables/jobs/row/a'); await tick() })
  expect(history.length).toBe(long); expect(stood).toMatchObject({ at: 2, prev: 'b', next: undefined, href: '#/tables/jobs/mine?q=desk' })
  await act(async () => { document.querySelector('a')!.click(); await tick(); await tick() })
  expect(location.hash).toBe('#/tables/jobs/mine?q=desk'); expect(readHashQuery().get('q')).toBe('desk'); expect(history.length).toBe(long)
})

it('goes back by any link in the page that leads up to where we came from, but not by one with a filter of its own', async () => {
  await open('#/tables/jobs/mine'); act(() => writeHashQuery({ q: 'desk' })); await at('#/tables/jobs/row/b'); const long = history.length
  await act(async () => { document.querySelector<HTMLElement>('#plain')!.click(); await tick(); await tick() }); expect(location.hash).toBe('#/tables/jobs/mine?q=desk')
  await at('#/tables/jobs/row/b'); expect(history.length).toBe(long)
  await act(async () => { document.querySelector<HTMLElement>('#late')!.click(); await tick(); await tick() }); expect(location.hash).toBe('#/tables/jobs/mine?q=late'); expect(history.length).toBe(long + 1)
})

it('goes to the one thing a link names on the page we came from, such as the message a task was made of', async () => {
  await open('#/tables/jobs/mine'); await at('#/tables/jobs/row/b'); const long = history.length
  await act(async () => { document.querySelector<HTMLElement>('#thing')!.click(); await tick(); await tick() }); expect(location.hash).toBe('#/tables/jobs/mine/at/c'); expect(history.length).toBe(long + 1)
})
it('is the first view of the table when it was opened from elsewhere, and leaves out what was thrown away since', async () => {
  await open('#/home'); await at('#/tables/jobs/row/c')
  expect(stood).toMatchObject({ at: 2, many: 4, prev: 'b', next: 'd', href: '#/tables/jobs' })
  act(() => root!.unmount()); list = [...rows]; await open('#/tables/jobs/mine'); rows[2]!.bin = 1 as never
  await at('#/tables/jobs/row/b'); expect(stood).toMatchObject({ at: 1, many: 3, next: 'd' })
})

it('reads a calendar by its days', () => {
  const on = (id: string, day?: string) => ({ id, values: { day } }) as unknown as Row
  expect(standing(box, table, { ...view('days'), kind: 'calendar' }, [on('x', '2026-03-09'), on('y'), on('z', '2026-03-02')]).map((one) => one.id)).toEqual(['z', 'x'])
})
