// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Button } from '../src/button/button.tsx'
import { setLocale } from '../src/i18n/i18n.ts'

let root: Root, host: HTMLElement
const button = () => host.querySelector('button')!
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const click = () => act(async () => { button().click() })
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  setLocale('en')
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

test('Undo belongs to the same button and expires after eight seconds', async () => {
  const back = vi.fn(), save = vi.fn(async () => true)
  act(() => root.render(<Button act={save} back={back}>Save</Button>))
  const original = button()
  await click(); expect(button()).toBe(original); expect(button().textContent).toContain('Undo')
  await click(); expect(back).toHaveBeenCalledOnce(); expect(button().textContent).toBe('Save')
  await click(); await tick(7999); expect(button().textContent).toContain('Undo')
  await tick(1); expect(button().textContent).toBe('Save'); expect(save).toHaveBeenCalledTimes(2)
})
test('no duplicate work while waiting, no undo on failure', async () => {
  let finish!: (v: string) => void
  const save = vi.fn(() => new Promise<string>(resolve => { finish = resolve }))
  act(() => root.render(<Button act={save} back={() => true}>Approve</Button>))
  await click(); await click(); expect(save).toHaveBeenCalledOnce(); expect(button().getAttribute('aria-busy')).toBe('true')
  await act(async () => finish('Try again')); expect(button().textContent).toContain('Try again')
})
test('release and cancellation stop the hold, a completed hold consumes its click', async () => {
  const save = vi.fn(() => true)
  act(() => root.render(<Button hold act={save}>Send</Button>))
  const pointer = (type: string) => act(() => { button().dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, detail: 1 })) })
  pointer('pointerdown'); await tick(649); pointer('pointerup'); pointer('click'); expect(save).not.toHaveBeenCalled()
  pointer('pointerdown'); pointer('pointercancel'); await tick(700); expect(save).not.toHaveBeenCalled()
  pointer('pointerdown'); await tick(650); pointer('pointerup'); pointer('click'); expect(save).toHaveBeenCalledOnce()
})
test('keyboard activation asks before acting', async () => {
  const save = vi.fn(() => true), confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  act(() => root.render(<Button hold act={save}>Pay</Button>))
  await click(); expect(save).not.toHaveBeenCalled(); await click(); expect(save).toHaveBeenCalledOnce(); expect(confirm).toHaveBeenCalledTimes(2)
})

test('the original width stays through progress and Undo, then releases for the next label', async () => {
  let finish!: (v: boolean) => void
  act(() => root.render(<Button act={() => new Promise<boolean>(resolve => { finish = resolve })} back={() => true}>Approve request</Button>))
  button().style.width = '128.5px'
  const width = () => button().style.getPropertyValue('--kit-act-width')
  await click(); expect(width()).toBe('128.5px')
  await act(async () => finish(true)); expect(width()).toBe('128.5px')
  await click(); expect(width()).toBe('')
  expect(button().style.width).toBe('128.5px')
})

test.each([false, true])('an expired reversal never offers a retry of the forward action (late=%s)', async late => {
  let refuse!: (v: string) => void
  const save = vi.fn(() => true)
  act(() => root.render(<Button act={save} back={() => new Promise<string>(resolve => { refuse = resolve })}>Approve</Button>))
  await click(); await click()
  if (late) await tick(8000)
  await act(async () => refuse('Could not undo'))
  if (!late) { expect(button().textContent).toContain('Could not undo'); await tick(8000) }
  expect(button().textContent).toBe('Approve')
  expect(save).toHaveBeenCalledOnce()
})
