// @vitest-environment jsdom
// "Undo" on a message takes back what that message tells of, and not whatever was done last.
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider, useToast } from '@siso-blocks/bos/ui'
import { Box } from '../workspace/src/base/box.ts'
import { bare } from '../workspace/src/bare.ts'
import { ownUndo } from '../workspace/src/base/own-undo.ts'
import { memorySource } from '../workspace/src/base/browser.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let box: Box, root: Root, late: () => void
const has = (id: string) => !!box.one('doc', id) && !box.one('doc', id)!.bin
const doc = (id: string, title: string) => ({ id, title, order: 1, at: 1, by: 'me', words: '' }) as never
function Page() {
  const { toast } = useToast(), say = (title: string) => toast({ type: 'info', title, action: { label: `Undo ${title}`, onClick: () => { box.undo() } } })
  const bin = (id: string) => box.patch('doc', id, { bin: 5 })
  late = () => { say('late'); bin('c') }
  return <>{['a', 'b'].map((id) => <button key={id} type="button" onClick={() => { bin(id); say(id) }}>Bin {id}</button>)}<button type="button" onClick={late}>Bin late</button></>
}
const press = async (words: string) => { const at = await vi.waitFor(() => { const found = [...document.querySelectorAll('button')].find((one) => one.textContent === words); if (!found) throw new Error(`No button ${words}`); return found }); await act(async () => { at.click() }) }
beforeEach(async () => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never
  const data = { ...bare({ name: 'Paper Moon', currency: 'GBP' }), doc: ['a', 'b', 'c'].map((id) => doc(id, id)) }
  box = new Box(memorySource(data), data); root = createRoot(document.body.appendChild(document.createElement('div')))
  await act(async () => root.render(<ToastProvider bind={ownUndo(box)}><Page /></ToastProvider>))
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = '' })

it('brings back the first of two things, and leaves the second as it was put', async () => {
  await press('Bin a'); await press('Bin b'); expect([has('a'), has('b')]).toEqual([false, false])
  await press('Undo a'); expect([has('a'), has('b')]).toEqual([true, false])
  await press('Undo b'); expect([has('a'), has('b')]).toEqual([true, true])
})
it('means its own change too when the message came first', async () => {
  await press('Bin a'); await press('Bin late'); expect(has('c')).toBe(false)
  await press('Undo late'); expect([has('a'), has('c')]).toEqual([false, true])
})
it('takes back nothing else when it was taken back already by the keyboard', async () => {
  await press('Bin a'); await press('Bin b'); act(() => { box.undo() }); expect([has('a'), has('b')]).toEqual([false, true])
  await press('Undo b'); expect([has('a'), has('b')]).toEqual([false, true])
})
it('says so when somebody has changed the same thing since, and leaves it as they have it', async () => {
  await press('Bin a'); act(() => box.together(() => box.patch('doc', 'a', { bin: 9 }), { separate: true }))
  await press('Undo a'); expect(box.one('doc', 'a')!.bin).toBe(9); await vi.waitFor(() => expect(document.body.textContent).toContain('Somebody changed that since'))
})
it('leaves the keyboard its own order: the last thing first', () => {
  for (const id of ['a', 'b', 'c']) box.patch('doc', id, { bin: 5 })
  box.aimed(() => { box.undo() })(); expect([has('a'), has('b'), has('c')]).toEqual([false, false, true])
  box.undo(); expect([has('a'), has('b')]).toEqual([false, true]); expect(box.redo()).toBe('done'); expect(has('b')).toBe(false)
})
