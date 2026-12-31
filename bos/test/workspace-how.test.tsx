// @vitest-environment jsdom
// How a page is used, shown on the page: the light finds what a step names, by the words that stand there.
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'
import { Tour } from '@siso-blocks/ui'
import { namedAt } from '../workspace/src/base/pressed-at.ts'
import { howOver, namesIn, showHow, useHow } from '../workspace/src/every-page/how.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
beforeEach(() => {
  document.body.innerHTML = ''
  HTMLElement.prototype.checkVisibility = function () { return !this.closest('[hidden]') }
  HTMLElement.prototype.getBoundingClientRect = () => ({ width: 10, height: 10, left: 5, right: 15, top: 5, bottom: 15, x: 5, y: 5, toJSON: () => ({}) })
})
const page = (html: string) => { document.body.innerHTML = `<main>${html}</main>`; return document.querySelector('main')! }

it('takes the names out of a step', () => {
  expect(namesIn('“Later” puts a chat aside. “Done” takes it off the list.')).toEqual(['Later', 'Done'])
  expect(namesIn('Press a name to read and answer.')).toEqual([])
})

it('finds the button first, with or without a number on it, then the head of a list, then the words', () => {
  const root = page('<p>Later</p><small id="tile">Need you now</small><h2 id="head">Need you now <i>34</i></h2><button id="tab">To do 7</button><button id="late">Later</button><button hidden>Bring a list</button><b id="only">Receipt missing</b>')
  expect(namedAt(root, ['Later'])!.id).toBe('late'); expect(namedAt(root, ['To do'])!.id).toBe('tab')
  expect(namedAt(root, ['Need you now'])!.id).toBe('head'); expect(namedAt(root, ['Receipt missing'])!.id).toBe('only')
  expect(namedAt(root, ['Bring a list'])).toBeUndefined(); expect(namedAt(root, [])).toBeUndefined()
})

it('passes over a button that waits behind the edge of its row', () => {
  const root = page('<button aria-hidden="true" id="behind">Later</button><button id="here">Later</button>'); expect(namedAt(root, ['Later'])!.id).toBe('here')
  expect(namedAt(page('<button aria-hidden="true">Later</button>'), ['Later'])).toBeUndefined()
})

it('is asked for by page, and is over for everybody who heard of it', () => {
  const seen: (string | undefined)[] = [], root = createRoot(document.body.appendChild(document.createElement('div')))
  function Hears() { seen.push(useHow()); return null }
  act(() => root.render(<Hears />)); act(() => showHow('orders')); act(() => howOver()); expect(seen).toEqual([undefined, 'orders', undefined]); act(() => root.unmount())
})

it('reads a step that has no place on the page in the middle of it, and goes on', async () => {
  const root = createRoot(document.body.appendChild(document.createElement('div'))), done = vi.fn()
  document.body.insertAdjacentHTML('beforeend', '<button id="there">Filter</button>')
  act(() => root.render(<Tour open onOpenChange={done} steps={[{ title: 'Orders', body: 'Press a name' }, { title: 'Orders', body: 'Then filter', element: () => document.querySelector('#there')! }]} />))
  await vi.waitFor(() => expect(document.querySelector('.driver-popover-description')?.textContent).toBe('Press a name'))
  act(() => document.querySelector<HTMLElement>('.driver-popover-next-btn')!.click())
  await vi.waitFor(() => expect(document.querySelector('.driver-popover-description')?.textContent).toBe('Then filter'))
  expect(document.querySelector('#there')!.classList.contains('driver-active-element')).toBe(true); act(() => root.unmount())
})
