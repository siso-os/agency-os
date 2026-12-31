// @vitest-environment jsdom
// A row of buttons is one stop for Tab; the arrows walk along it. jsdom does not move the focus on Tab, so what is read is
// which stops are left for the browser at that moment.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ToolRow } from '../src/toolbar/tool-row.tsx'

let host: HTMLElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const press = (key: string) => { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }); act(() => { document.activeElement!.dispatchEvent(event) }); return event }
const on = () => document.activeElement?.textContent || document.activeElement?.tagName
const stops = () => [...host.querySelectorAll<HTMLElement>('button, input')].filter((one) => one.tabIndex >= 0 && !one.matches(':disabled')).map((one) => one.textContent || one.tagName)
const draw = () => act(() => root.render(<ToolRow label="3 chosen" className="mine"><input /><button>Hand on</button><button disabled>Copy</button><button>Bin</button><button tabIndex={0}>Stop</button>{createPortal(<button>Elsewhere</button>, document.body)}</ToolRow>))
const focus = (text: string) => act(() => [...document.querySelectorAll('button')].find((one) => one.textContent === text)!.focus())

test('the arrows go round the row past what is switched off, and Home and End to its ends', () => {
  draw(); expect(host.querySelector('[role=toolbar]')?.getAttribute('aria-label')).toBe('3 chosen')
  focus('Hand on'); press('ArrowRight'); expect(on()).toBe('Bin'); press('ArrowRight'); press('ArrowRight'); expect(on()).toBe('Hand on')
  press('ArrowLeft'); expect(on()).toBe('Stop'); press('Home'); expect(on()).toBe('Hand on'); press('End'); expect(on()).toBe('Stop')
  expect(press('ArrowDown').defaultPrevented).toBe(false)
})
test('Tab leaves the row at once, a field in it stays a stop, and all is as it was a moment later', () => {
  draw(); const before = host.innerHTML
  focus('Hand on'); expect(press('Tab').defaultPrevented).toBe(false); expect(stops()).toEqual(['INPUT', 'Hand on'])
  act(() => vi.runAllTimers()); expect(host.innerHTML).toBe(before); expect(stops()).toEqual(['INPUT', 'Hand on', 'Bin', 'Stop'])
})
test('a field keeps its own arrows, and keys pressed in what a button opened are not the row\'s', () => {
  draw(); act(() => host.querySelector('input')!.focus()); expect(press('ArrowRight').defaultPrevented).toBe(false); expect(on()).toBe('INPUT')
  focus('Elsewhere'); expect(press('ArrowRight').defaultPrevented).toBe(false); expect(on()).toBe('Elsewhere')
})
