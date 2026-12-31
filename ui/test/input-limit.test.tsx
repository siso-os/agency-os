// @vitest-environment jsdom
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Input } from '../src/input/input.tsx'
import { unfit } from '../src/input/room.tsx'
import { Textarea } from '../src/textarea/textarea.tsx'
import { setLocale } from '../src/i18n/i18n.ts'

let host: HTMLElement, root: Root
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  setLocale('en')
})
afterEach(() => { act(() => root.unmount()); host.remove(); setLocale('vi'); vi.unstubAllGlobals() })

test('capacity follows actual typed text, preserves the caller and clears on blur', async () => {
  const ref = createRef<HTMLInputElement>(), onChange = vi.fn(), onBlur = vi.fn()
  act(() => root.render(<Input ref={ref} maxLength={12} aria-describedby="help" defaultValue="BRIEF-2026" onChange={onChange} onBlur={onBlur}/>))
  const input=ref.current!
  expect(input.parentElement).toBe(host)
  await act(async () => input.focus())
  const count=()=>document.querySelector('[data-input-count]')?.textContent
  expect(count()).toContain('10 / 12')
  expect(input.getAttribute('aria-describedby')?.split(' ')).toContain('help')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,'BRIEF-2026AB')
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  expect(count()).toContain('12 / 12')
  expect(onChange).toHaveBeenCalledOnce()
  await act(async () => input.blur())
  expect(onBlur).toHaveBeenCalledOnce()
  expect(input.getAttribute('aria-describedby')).toBe('help')
  expect(count()).toBeUndefined()
})

test('controlled edits and changes in locale use the actual input limit', async () => {
  const draw=(value:string)=>act(() => root.render(<Input value={value} onChange={()=>{}} maxLength={4}/>))
  draw('Vi')
  await act(async () => host.querySelector('input')!.focus())
  draw('Việt')
  act(() => setLocale('vi'))
  expect(document.querySelector('[data-input-count]')?.textContent).toContain('4 / 4')
  expect(document.querySelector('[data-input-count]')?.textContent).toContain('ký tự')
})

test('says nothing while there is room, and speaks before the end', async () => {
  const draw=(value:string)=>act(() => root.render(<Input value={value} onChange={()=>{}} maxLength={80}/>)), count=()=>document.querySelector('[data-input-count]')?.textContent
  draw('')
  await act(async () => host.querySelector('input')!.focus())
  expect(count()).toBeUndefined()
  draw('a'.repeat(63)); expect(count()).toBeUndefined()
  draw('a'.repeat(64)); expect(count()).toContain('64 / 80')
})

test.each(['password','number','date'])('no character counter for %s', async type => {
  act(() => root.render(<Input type={type} maxLength={12}/>))
  await act(async () => host.querySelector('input')!.focus())
  expect(document.querySelector('[data-input-count]')).toBeNull()
})

test('a note with a limit says the same, and keeps its own hint, ref and height', async () => {
  const ref = createRef<HTMLTextAreaElement>(), draw=(value:string)=>act(() => root.render(<Textarea ref={ref} value={value} aria-describedby="help" onChange={()=>{}} maxLength={20}/>)), count=()=>document.querySelector('[data-input-count]')?.textContent
  draw('Short')
  await act(async () => ref.current!.focus())
  expect(count()).toBeUndefined(); expect(ref.current!.getAttribute('aria-describedby')).toBe('help')
  draw('A longer note'); expect(count()).toContain('13 / 20'); expect(ref.current!.getAttribute('aria-describedby')?.split(' ')).toHaveLength(2)
  await act(async () => ref.current!.blur()); expect(count()).toBeUndefined()
})

const put = (el: HTMLTextAreaElement | HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
})
const paste = (el: HTMLElement, words: string) => act(async () => {
  el.dispatchEvent(Object.assign(new Event('paste', { bubbles: true, cancelable: true }), { clipboardData: { getData: () => words } }))
})
const label = () => document.querySelector('[data-input-count] > [aria-hidden]')?.textContent

test('in a form a text that is too long is kept whole, and the form waits until it fits', async () => {
  const sent = vi.fn((event: Event) => event.preventDefault())
  host.addEventListener('submit', sent)
  await act(async () => root.render(<form><Textarea aria-label="Note" maxLength={20} defaultValue="" /><button>Save</button></form>))
  const box = host.querySelector('textarea')!, save = host.querySelector('button')!
  expect(box.maxLength).toBe(-1)
  await act(async () => box.focus())
  await put(box, 'a'.repeat(23))
  expect(box.value).toHaveLength(23); expect(label()).toBe('3 characters too many')
  expect(box.getAttribute('aria-invalid')).toBe('true'); expect(box.validationMessage).toBe('3 characters too many')
  await act(async () => save.click()); expect(sent).not.toHaveBeenCalled()
  await put(box, 'a'.repeat(20))
  expect(box.hasAttribute('aria-invalid')).toBe(false); expect(label()).toBe('20 / 20')
  await act(async () => save.click()); expect(sent).toHaveBeenCalledOnce()
})

test('outside a form the box stops at its limit and says how much of a pasted text did not fit', async () => {
  await act(async () => root.render(<Textarea aria-label="Note" maxLength={20} defaultValue="0123456789" />))
  const box = host.querySelector('textarea')!
  expect(box.maxLength).toBe(20)
  await act(async () => box.focus()); box.setSelectionRange(10, 10)
  await paste(box, 'one\r\ntwo'); expect(label()).toBe('10 / 20')
  await paste(box, 'x'.repeat(13)); await put(box, '0123456789xxxxxxxxxx')
  expect(label()).toBe('3 characters did not fit'); expect(box.validationMessage).toBe('')
  await put(box, '0123456789xxxxxxxxx'); expect(label()).toBe('19 / 20')
})

test('what is chosen makes room for what is pasted, and a field that hides its cursor stays quiet', () => {
  const box = { value: 'x'.repeat(18), selectionStart: 0, selectionEnd: 10, tagName: 'INPUT' }
  expect(unfit(box, 'a'.repeat(12), 20)).toBe(0); expect(unfit(box, 'a'.repeat(15), 20)).toBe(3); expect(unfit(box, 'a'.repeat(12) + '\n', 20)).toBe(0)
  expect(unfit({ ...box, value: 'x'.repeat(30), selectionEnd: 0 }, 'abc', 20)).toBe(3)
  expect(unfit({ ...box, selectionStart: null, selectionEnd: null }, 'a'.repeat(50), 20)).toBe(0)
})
