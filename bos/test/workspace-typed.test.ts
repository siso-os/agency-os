// @vitest-environment jsdom
// What somebody typed is kept, however they leave: into the next field in the same moment, by the way back, or with the tab.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EditName } from '../workspace/src/base/parts.tsx'
import { keepTyped, stepBack } from '../workspace/src/base/typed.ts'

let root: Root, stop = () => {}, had: string[] = []
const field = (n = 0) => document.querySelectorAll('textarea')[n]!
/** As a machine types it: the words are there at once, and React hears of them. */
const type = (at: HTMLTextAreaElement, words: string) => { at.focus(); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(at, words); at.dispatchEvent(new Event('input', { bubbles: true })) }
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); had = []; document.body.innerHTML = '<div></div>'; root = createRoot(document.body.firstElementChild!); stop = keepTyped()
  act(() => { root.render([0, 1].map((n) => createElement(EditName, { key: n, value: '', label: 'Name', placeholder: 'Untitled', onChange: (name: string) => { had.push(`${n} ${name}`) } }))) })
})
afterEach(() => { stop(); act(() => { root.unmount() }) })

it('is kept when the next field is filled in the same moment', () => {
  act(() => { type(field(0), 'Pickle, nails'); type(field(1), 'Biscuit'); field(1).blur() })
  expect(had).toEqual(['0 Pickle, nails', '1 Biscuit'])
})
it.each(['hashchange', 'popstate', 'pagehide'])('is kept when the page goes: %s', (how) => {
  act(() => { type(field(0), 'Pickle') }); act(() => { window.dispatchEvent(new Event(how)) })
  expect(had).toEqual(['0 Pickle'])
})
it('stays under the fingers when a sheet that opened it closes itself, once', () => {
  const go = vi.spyOn(history, 'go').mockImplementation(() => {}), turn = () => act(() => { window.dispatchEvent(new Event('popstate')) })
  act(() => { type(field(0), 'Pic') }); stepBack(-1); expect(go).toHaveBeenCalledWith(-1); turn(); expect(document.activeElement).toBe(field(0)); expect(had).toEqual([])
  turn(); expect(had).toEqual(['0 Pic']); go.mockRestore()
})
it('is kept when the phone locks, and whoever comes back goes on typing there', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  act(() => { type(field(0), 'Pic') }); act(() => { document.dispatchEvent(new Event('visibilitychange')) }); expect(had).toEqual(['0 Pic'])
  hidden.mockReturnValue(false); act(() => { document.dispatchEvent(new Event('visibilitychange')) }); expect(document.activeElement).toBe(field(0)); hidden.mockRestore()
})
it('is kept when the page is drawn anew under it', () => {
  act(() => { type(field(0), 'Pickle') }); act(() => { root.render(null) }); expect(had).toEqual(['0 Pickle'])
})
it('is left alone when nothing was typed, or it was given up with Escape', async () => {
  act(() => { field(0).focus() }); act(() => { field(0).blur() })
  await act(async () => { type(field(0), 'No'); field(0).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(had).toEqual([])
})
