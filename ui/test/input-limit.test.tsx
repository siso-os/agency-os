// @vitest-environment jsdom
import { act, createRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Input } from '../src/input/input.tsx'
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
