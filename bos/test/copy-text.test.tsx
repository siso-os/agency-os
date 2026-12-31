// @vitest-environment jsdom
// A number that copies itself: what lands on the clipboard, what is said, and what is left when the browser refuses.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { CopyText, Facts, Paper, PaperHead } from '../src/parts/index.ts'

let host: HTMLElement, root: Root, held: string, refuse: boolean
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.useFakeTimers(); held = ''; refuse = false
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (words: string) => { if (refuse) throw new Error('no'); held = words } } })
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host); setLocale('en')
})
afterEach(() => { act(() => root.unmount()); host.remove(); setLocale('vi'); Reflect.deleteProperty(navigator, 'clipboard'); vi.useRealTimers(); vi.unstubAllGlobals() })
const button = () => host.querySelector('button')!, said = () => host.querySelector('[role=status]')!.textContent
const press = () => act(async () => { button().click() })

test('one press copies the words, says so, and is quiet again a moment later', async () => {
  act(() => root.render(<CopyText text="+44 20 7946 0103"><a href="tel:+442079460103">Ring</a></CopyText>))
  expect(button().getAttribute('aria-label')).toBe('Copy +44 20 7946 0103'); expect(said()).toBe('')
  await press(); expect(held).toBe('+44 20 7946 0103'); expect(said()).toBe('Copied'); expect(button().dataset.did).toBe('copied')
  act(() => { vi.advanceTimersByTime(1700) }); expect(said()).toBe(''); expect(button().dataset.did).toBeUndefined()
})
test('a browser that will not copy is never called a success: the words are chosen, and it says which keys', async () => {
  refuse = true; act(() => root.render(<CopyText text="INV-1387" />))
  await press(); expect(held).toBe(''); expect(getSelection()!.toString()).toBe('INV-1387'); expect(said()).toContain('press Ctrl C')
})
test('a paper is called by the name on it, and a long fact takes the whole line', () => {
  act(() => root.render(<Paper><PaperHead name="Vik Abbot" /><Facts rows={[['Phone', '0103'], ['Note', 'Leave it with the neighbour at number 12, not at the door'], ['Tax code', '']]} /></Paper>))
  const paper = host.querySelector('.ds-paper')!; expect(document.getElementById(paper.getAttribute('aria-labelledby')!)!.textContent).toBe('Vik Abbot')
  expect([...host.querySelectorAll('.ds-facts > div')].map((one) => one.hasAttribute('data-wide'))).toEqual([false, true])
})
