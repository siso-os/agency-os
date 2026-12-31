// @vitest-environment jsdom
// The box over a list says "some of them" (src/checkbox/checkbox.tsx), also after a press that left it at some.
import { act, createElement as h, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { Checkbox } from '../src/checkbox/checkbox.tsx'

let root: Root | null = null, host: HTMLElement
beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true })
afterEach(() => { act(() => root?.unmount()); root = null; host.remove() })

function Over() {
  const [picked, setPicked] = useState(1), [locked, setLocked] = useState(0)
  return h('div', null,
    h(Checkbox, { label: 'All three', checked: picked === 3, some: picked > 0 && picked < 3, onCheckedChange: (on: boolean) => setPicked(on ? 3 : 0) }),
    h(Checkbox, { label: `Two of three, pressed ${locked}`, checked: false, some: true, onCheckedChange: () => setLocked(locked + 1) }))
}
const boxes = () => [...host.querySelectorAll<HTMLInputElement>('input[type=checkbox]')]

it('stands at some, goes to all and to none, and stays at some when a press changes nothing', () => {
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
  act(() => root!.render(h(Over)))
  const [all, two] = boxes() as [HTMLInputElement, HTMLInputElement]
  expect([all.indeterminate, all.checked]).toEqual([true, false])
  act(() => all.click()); expect([all.indeterminate, all.checked]).toEqual([false, true])
  act(() => all.click()); expect([all.indeterminate, all.checked]).toEqual([false, false])
  act(() => two.click()); expect(host.textContent).toContain('pressed 1'); expect(two.indeterminate).toBe(true)
})
