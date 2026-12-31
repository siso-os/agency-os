// @vitest-environment jsdom
// A comment and a row that changes hands tell the people it is about, once, and lead them to it.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { hrefOf } from '../workspace/src/base/links.ts'
import type { Data } from '../workspace/src/base/model.ts'
import { hears, remarkOn, rewrite } from '../workspace/src/docs/remark.ts'
import { Remarks } from '../workspace/src/docs/remarks.tsx'
import { Say } from '../workspace/src/docs/say.tsx'
import { setMany, setValue } from '../workspace/src/fields/api.ts'
import { tasksTable, whoOf } from '../workspace/src/mine/work.ts'

const person = (id: string, name: string, more = {}) => ({ id, name, tone: 'info', ...more })
let box: Box, who = '', table = ''
beforeEach(() => {
  setLocale('en'); localStorage.clear()
  const data = bare({ name: 'Example', lang: 'en', places: ['+tables', '+docs'] }) as Data, tasks = tasksTable(data.table)!
  who = whoOf(tasks)!.id; table = tasks.id
  data.person.push(...[person('ana', 'Ana Lopez'), person('ben', 'Ben Wood'), person('cam', 'Cleo Park'), person('gone', 'Gil North', { left: 1 }), person('bot', 'Scout', { agent: true }), person('guest', 'Gus Vale', { access: 'guest' })] as never[])
  data.row = ['1', '2', '3'].map((id) => ({ id, table, by: 'me', order: Number(id), at: 1, made: 1, values: { [tasks.fields[0]!.id]: `Task ${id}`, [who]: ['ana'] } })) as never
  data.doc = [{ id: 'open', parent: null, order: 1, title: 'Prices', body: [], by: 'ben', at: 1, made: 1 }, { id: 'shut', parent: null, order: 2, title: 'Pay', body: [], by: 'ben', at: 1, made: 1, only: ['me', 'ben'] }] as never
  box = new Box(memorySource(data), data)
})
const on = { of: 'row', id: '1' } as const, told = () => box.all('notice').map((one) => `${one.to}: ${one.words}`).sort(), ids = (all: { id: string }[]) => all.map((one) => one.id).sort()

it('tells whoever is on the row and whoever is named, in one step that leads to the comment', () => {
  const one = remarkOn(box, on, 'Ready on Friday, @[person:ben]?')!
  expect(told()).toEqual(['ana: wrote on “Task 1”: Ready on Friday, @Ben Wood?', 'ben: named you on “Task 1”: Ready on Friday, @Ben Wood?'])
  expect(hrefOf(box, box.all('notice')[0]!.on)).toBe(`#/tables/${table}/row/1?said=${one.id}`)
  expect(remarkOn(box, on, '   ')).toBeUndefined(); expect(box.all('remark')).toHaveLength(1)
})
it('an answer goes to its thread; a settled thread rings nobody again', () => {
  const add = (id: string, by: string, more = {}) => box.put('remark', { id, on, by, at: 1, words: 'Hm', ...more })
  add('a', 'ben'); add('b', 'cam')
  expect(ids(hears(box, on, 'Yes', 'a'))).toEqual(['ana', 'ben'])
  expect(ids(hears(box, on, 'Something new'))).toEqual(['ana', 'ben', 'cam'])
  box.patch('remark', 'b', { done: true })
  expect(ids(hears(box, on, 'Something new'))).toEqual(['ana', 'ben'])
})
it('never tells yourself, an agent, somebody who left, or whoever cannot open it', () => {
  const all = ['me', 'bot', 'gone', 'guest', 'ana', 'ben'].map((id) => `@[person:${id}]`).join(' ')
  expect(ids(hears(box, on, all))).toEqual(['ana', 'ben'])
  expect(ids(hears(box, { of: 'doc', id: 'shut' }, all))).toEqual(['ben'])
  expect(ids(hears(box, { of: 'doc', id: 'open' }, 'Hello'))).toEqual(['ben'])
})
it('a row given to somebody tells them, wherever it was given; many at once are one line', () => {
  const row = (id: string) => box.one('row', id)!
  setValue(box, row('1'), who, ['ana', 'ben']); expect(told()).toEqual(['ben: gave you Task 1'])
  setValue(box, row('1'), who, ['ana']); setValue(box, row('1'), who, ['me']); expect(told()).toHaveLength(1)
  setMany(box, new Map(['1', '2', '3'].map((id) => [id, { ...row(id).values, [who]: ['cam'] }])))
  expect(told()).toEqual(['ben: gave you Task 1', 'cam: gave you Task 1 and 2 more'])
  // A house with its own rule for it hears that one alone.
  box.put('rule', { id: 'r', on: true, when: { is: 'becomes', table, field: who }, tests: [], then: [{ do: 'tell', who: ['ana'], words: 'Yours' }], by: 'me', at: 1, since: 1 } as never)
  setValue(box, row('1'), who, ['ana']); expect(told()).toHaveLength(2)
})

it('a changed comment tells only whoever is named now and was not before', () => {
  const one = remarkOn(box, on, 'Ask @[person:ben]')!; expect(told()).toHaveLength(2)
  rewrite(box, one, 'Ask @[person:ben]  '); expect(box.one('remark', one.id)!.edited).toBeUndefined()
  rewrite(box, one, 'Ask @[person:ben] or @[person:cam]')
  expect(told().filter((line) => line.startsWith('cam'))).toEqual(['cam: named you on “Task 1”: Ask @Ben Wood or @Cleo Park']); expect(told()).toHaveLength(3)
  expect(box.one('remark', one.id)).toMatchObject({ words: 'Ask @[person:ben] or @[person:cam]', by: 'me', edited: expect.any(Number) })
})
it('your own comment can be changed, or taken away while nobody has answered it', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  const mine = remarkOn(box, on, 'First words')!; box.put('remark', { id: 'theirs', on, by: 'ben', at: 2, words: 'Mine' })
  const draw = () => act(async () => root.render(<BoxContext value={box}><ToastProvider><Remarks on={on} remarks={box.all('remark')} quote="" onQuote={() => {}} /></ToastProvider></BoxContext>))
  const said = (id: string) => host.querySelector(`[data-panel="${id}"]`)!, more = (id: string) => said(id).querySelector<HTMLElement>('[aria-haspopup]')
  const press = async (id: string) => { await act(async () => more(id)!.click()); return [...document.querySelectorAll<HTMLElement>('[role=menuitem]')] }
  await draw(); expect(more('theirs')).toBeNull()
  const items = await press(mine.id); expect(items.map((one) => one.textContent)).toEqual(['Change', 'Delete'])
  await act(async () => items[0]!.click())
  const area = said(mine.id).querySelector('textarea')!; expect(area.value).toBe('First words')
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, 'Better words'); area.dispatchEvent(new Event('input', { bubbles: true })) })
  await act(async () => { area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })) }); await draw()
  expect(said(mine.id).querySelector('p')!.textContent).toBe('Better words (changed)'); expect(document.activeElement).toBe(more(mine.id))
  await act(async () => (document.activeElement as HTMLElement | null)?.blur())
  const bin = (await press(mine.id)).find((one) => one.textContent === 'Delete')!; await act(async () => bin.click()); expect(box.one('remark', mine.id)).toBeUndefined()
  // An answered one keeps its place, so the answers still make sense.
  box.put('remark', mine); box.put('remark', { id: 'sub', on, under: mine.id, by: 'ben', at: 3, words: 'Yes' }); await draw()
  expect((await press(mine.id)).map((one) => one.textContent)).toEqual(['Change'])
  await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals()
})
it('the box names people behind an "@", says who will hear, and keeps what was begun', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.body.appendChild(document.createElement('div')), sent = vi.fn(); let root = createRoot(host)
  const draw = () => act(async () => root.render(<BoxContext value={box}><Say on={on} label="Say something" onSay={sent} /></BoxContext>)), area = () => host.querySelector('textarea')!
  const type = (words: string) => act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area(), words); area().setSelectionRange(words.length, words.length); area().dispatchEvent(new Event('input', { bubbles: true })) })
  const key = (name: string) => act(async () => { area().dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) })
  await draw(); await type('@'); expect(host.querySelector('[role=option]')?.textContent).toBe('Ana Lopez')
  await type('Look @b')
  expect([...host.querySelectorAll('[role=option]')].map((one) => one.textContent)).toEqual(['Ben Wood'])
  await key('Enter'); expect(area().value).toBe('Look @Ben Wood '); expect(sent).not.toHaveBeenCalled()
  expect(host.querySelector('p')?.textContent).toContain('Ben and Ana will hear of this')
  await act(async () => root.unmount()); root = createRoot(host); await draw(); expect(area().value).toBe('Look @Ben Wood ')
  await key('Enter'); expect(sent).toHaveBeenCalledWith('Look @[person:ben] '); expect(area().value).toBe('')
  await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals()
})
afterEach(() => { localStorage.clear() })
