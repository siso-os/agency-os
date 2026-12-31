// @vitest-environment jsdom
// Several tasks in one go, in the real My day: moved as one step, taken back as one step, and nobody else's work with them.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { dayKey } from '../workspace/src/fields/api.ts'
import { MoveAll } from '../workspace/src/mine/many.tsx'
import { dueOf, heapsOf, tasksTable, whoOf, workOf, type Work } from '../workspace/src/mine/work.ts'

let host: HTMLElement, root: ReturnType<typeof createRoot>, box: Box
const today = dayKey(Date.now()), past = '2020-01-0'
const works = () => heapsOf(workOf(box, 'me', Date.now()), today).get('late')!
const press = (text: string) => act(async () => { [...document.querySelectorAll('button')].find((one) => one.textContent?.startsWith(text))!.click() })
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); setLocale('en')
  const data = bare({ name: 'Example', lang: 'en', places: ['+tables'] }), table = tasksTable(data.table!)!, name = table.fields[0]!.id
  data.row = ['1', '2', '3'].map((id) => ({ id, table: table.id, by: 'me', order: Number(id), at: 1, made: 1, values: { [name]: `Task ${id}`, [dueOf(table)!.id]: past + id, [whoOf(table)!.id]: ['me'] } })) as never
  box = new Box(memorySource(data), data)
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const draw = (some: Work[]) => act(async () => root.render(<BoxContext value={box}><ToastProvider><MoveAll works={some} today={today} /></ToastProvider></BoxContext>))
const days = () => box.all('row').map((row) => row.values[dueOf(box.one('table', row.table)!)!.id])

it('moves every late task to today, and one undo brings back each day it had', async () => {
  expect(works()).toHaveLength(3)
  await draw(works()); await press('Move all'); await press('Today')
  expect(days()).toEqual([today, today, today])
  await vi.waitFor(() => expect(document.body.textContent).toContain('3 tasks moved to today')) // The message comes a moment later the first time.
  await press('Undo')
  expect(days()).toEqual([past + 1, past + 2, past + 3])
})
it('leaves a day somebody changed in the meantime alone', async () => {
  await draw(works()); await press('Move all'); await press('Tomorrow')
  const row = box.one('row', '2')!, due = dueOf(box.one('table', row.table)!)!.id
  box.patch('row', '2', { values: { ...row.values, [due]: '2031-05-05' } })
  const before = days()
  await press('Undo')
  expect(days()).toEqual(before)
  expect(document.body.textContent).toContain('Undo newer changes first.')
})
it('is not there for a single late task, which has its own day to press', async () => {
  await draw(works().slice(0, 1))
  expect(host.querySelector('button')).toBeNull()
})
