// @vitest-environment jsdom
// Where a carried thing lands, with the keys and from its menu; what a stage refuses; and what happens when the server says no.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { nextOf, placed, stepped } from '../src/moves/lift.ts'
import { SortList } from '../src/moves/sort-list.tsx'
import { StageBoard, standing, type StageCard } from '../src/moves/stage-board.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
Object.assign(globalThis.CSS ??= {} as typeof CSS, { escape: (text: string) => text })
let box: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { setLocale('en'); box = document.body.appendChild(document.createElement('div')); root = createRoot(box) })
afterEach(() => { act(() => root.unmount()); box.remove() })
const draw = (node: ReturnType<typeof h>) => act(() => root.render(node))
const stages = [{ id: 'new', label: 'New' }, { id: 'quote', label: 'Quoted' }, { id: 'done', label: 'Done' }]
const cards: StageCard[] = [{ id: 'a', stage: 'new', title: 'Apple' }, { id: 'b', stage: 'new', title: 'Bread' }, { id: 'c', stage: 'quote', title: 'Cheese' }]
const column = (name: string) => [...box.querySelectorAll(`section[aria-label="${name}"] [data-lift]`)].map((card) => card.getAttribute('data-lift')).join('')
const handle = (id: string) => box.querySelector<HTMLElement>(`[data-lift="${id}"] [data-lift-handle]`)!
const key = (name: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) })

it('puts one before another, at the end, and back where it was', () => {
  expect(placed(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']); expect(placed(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a'])
  expect(placed(['a', 'b'], 'x', 'b')).toEqual(['a', 'x', 'b']); expect(placed(['a', 'b', 'c'], 'b', nextOf(['a', 'b', 'c'], 'b'))).toEqual(['a', 'b', 'c'])
})
it('steps with the arrows and stops at the edges', () => {
  const has = { lists: ['l', 'm', 'r'], order: { l: ['a', 'b', 'c'], m: ['x'], r: [] } }
  expect(stepped(has, 'b', { list: 'l', before: 'c' }, 'ArrowUp')).toEqual({ list: 'l', before: 'a' }); expect(stepped(has, 'b', { list: 'l', before: 'a' }, 'ArrowUp')).toEqual({ list: 'l', before: 'a' })
  expect(stepped(has, 'b', { list: 'l', before: 'c' }, 'ArrowDown')).toEqual({ list: 'l', before: null }); expect(stepped(has, 'b', { list: 'l', before: null }, 'ArrowRight')).toEqual({ list: 'm', before: null })
  expect(stepped(has, 'b', { list: 'l', before: 'c' }, 'ArrowLeft')).toEqual({ list: 'l', before: 'c' })
})
it('lays a move over the cards and drops a card whose stage is gone', () => {
  expect(standing(stages, [...cards, { id: 'z', stage: 'nowhere', title: 'Z' }], new Map([['a', { list: 'quote', before: 'c' }]]))).toEqual({ new: ['b'], quote: ['a', 'c'], done: [] })
})
it('carries a card with the keys, says where it is, and gives back stage and place', () => {
  const move = vi.fn(); draw(h(StageBoard, { stages, cards, onMove: move }))
  act(() => handle('a').focus()); key(' '); key('ArrowRight'); expect(column('Quoted')).toBe('ac'); expect(box.querySelector('[role=status]')?.textContent).toBe('Apple: Quoted, place 1.')
  key('ArrowDown'); expect(column('Quoted')).toBe('ca'); key(' '); expect(move).toHaveBeenCalledWith(cards[0], 'quote', null); expect(document.activeElement).toBe(handle('a'))
})
it('puts it back on Escape, and does nothing when it lands where it stood', () => {
  const move = vi.fn(); draw(h(StageBoard, { stages, cards, onMove: move }))
  act(() => handle('a').focus()); key(' '); key('ArrowRight'); key('Escape'); expect(column('New')).toBe('ab')
  key(' '); key(' '); expect(move).not.toHaveBeenCalled()
})
it('refuses a stage out loud and never sends the card there', () => {
  const move = vi.fn(); draw(h(StageBoard, { stages, cards, onMove: move, mayMove: (_, to) => (to === 'done' ? 'It is not paid.' : true) }))
  act(() => handle('c').focus()); key(' '); key('ArrowRight'); expect(box.querySelector('[role=status]')?.textContent).toBe('Cheese cannot go to Done. It is not paid.')
  key(' '); expect(move).not.toHaveBeenCalled(); expect(column('Quoted')).toBe('c')
})
it('puts the card back and says so when the server turns the move down', async () => {
  draw(h(StageBoard, { stages, cards, onMove: () => Promise.reject(new Error('no')) }))
  act(() => handle('a').focus()); key(' '); key('ArrowRight'); await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })) })
  expect(column('New')).toBe('ab'); expect(box.querySelector('[role=alert]')?.textContent).toBe('Apple could not be moved. It is back where it was.')
})
it('is only for reading without a way to move, and a locked card stays put', () => {
  draw(h(StageBoard, { stages, cards })); expect(box.querySelector('[data-lift-handle]')).toBeNull()
  draw(h(StageBoard, { stages, cards: [{ ...cards[0]!, locked: 'Waiting' }, cards[1]!], onMove: () => {} })); expect(box.querySelectorAll('[data-lift-handle]')).toHaveLength(1)
})
it('gives back the whole order of a list, by keys and by its key to the top', () => {
  const sorted = vi.fn(), rows = ['a', 'b', 'c'].map((id) => ({ id, title: id })); draw(h(SortList, { rows, onSort: sorted, toTop: true, numbered: true }))
  act(() => handle('a').focus()); key(' '); key('ArrowDown'); key(' '); expect(sorted).toHaveBeenLastCalledWith(['b', 'a', 'c'])
  act(() => box.querySelector<HTMLButtonElement>('[data-lift="c"] .bos-sort-top')!.click()); expect(sorted).toHaveBeenLastCalledWith(['c', 'b', 'a'])
  expect([...box.querySelectorAll('.bos-sort-place')].map((place) => place.textContent)).toEqual(['1', '2', '3'])
})
