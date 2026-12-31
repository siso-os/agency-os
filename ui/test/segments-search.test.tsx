// @vitest-environment jsdom
// Two controls that stand above most lists: segments with one that cannot be chosen now, and a search field that nobody may change.
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SegmentedControl, type Segment } from '../src/segmented-control/segmented-control.tsx'
import { SearchInput } from '../src/toolbar/toolbar.tsx'

let host: HTMLElement, root: Root
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() })
const press = (el: Element, key: string) => act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })
const all: Segment[] = [{ value: 'day', label: 'Day', disabled: true, why: 'No hours today' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month', disabled: true }, { value: 'year', label: 'Year' }]
function Try({ start, picked }: { start: string; picked: (one: string) => void }) {
  const [value, set] = useState(start)
  return <SegmentedControl label="Show" options={all} value={value} onValueChange={(one) => { set(one); picked(one) }} />
}
const at = () => (document.activeElement as HTMLElement).textContent

test('the arrow keys, Home and End walk past an option that is locked, both ways and round the end', async () => {
  const picked = vi.fn(); await act(async () => root.render(<Try start="week" picked={picked} />))
  const button = (name: string) => [...host.querySelectorAll('button')].find((one) => one.textContent === name)!
  act(() => button('Week').focus())
  await press(button('Week'), 'ArrowRight'); expect(at()).toBe('Year')
  await press(button('Year'), 'ArrowRight'); expect(at()).toBe('Week')
  await press(button('Week'), 'ArrowLeft'); expect(at()).toBe('Year')
  await press(button('Year'), 'Home'); expect(at()).toBe('Week')
  await press(button('Week'), 'End'); expect(at()).toBe('Year')
  act(() => button('Day').click()); expect(picked.mock.calls.flat()).toEqual(['year', 'week', 'year', 'week', 'year'])
  expect(button('Day').title).toBe('No hours today'); expect(button('Month').getAttribute('title')).toBeNull()
})
test('when what is chosen is locked, the first one that can be chosen is where Tab lands', async () => {
  await act(async () => root.render(<Try start="day" picked={() => {}} />))
  expect([...host.querySelectorAll('button')].filter((one) => one.tabIndex === 0).map((one) => one.textContent)).toEqual(['Week'])
})
test('a search field nobody may change has no way to empty it, and a page with its own keys keeps Escape', async () => {
  const changed = vi.fn(), key = vi.fn(), draw = (readOnly: boolean) => act(async () => root.render(<SearchInput label="Find" value="oak" readOnly={readOnly} onKeyDown={key} onValueChange={changed} />)), input = () => host.querySelector('input')!
  await draw(true); expect(host.querySelector('.kit-search-clear')).toBeNull(); await press(input(), 'Escape'); expect(changed).not.toHaveBeenCalled()
  await draw(false); expect(host.querySelector('.kit-search-clear')).not.toBeNull(); await press(input(), 'Escape'); expect(changed).toHaveBeenCalledWith(''); expect(key).toHaveBeenCalledTimes(2)
})
