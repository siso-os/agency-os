// @vitest-environment jsdom
// One press shuts a sheet and opens something: what it opens stays when the sheet is gone (ui/src/use-host.ts). For each sheet of ours, and each thing the kit opens.
import { act, createElement as h, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { BottomSheet } from '../../ui/src/bottom-sheet/bottom-sheet.tsx'
import { Dialog, DialogContent, DialogTitle } from '../../ui/src/dialog/dialog.tsx'
import { Drawer } from '../../ui/src/drawer/drawer.tsx'
import { Sheet as Side, SheetContent, SheetTitle } from '../../ui/src/sheet/sheet.tsx'
import { Sheet as DeskSheet } from '../src/desk/parts/sheet.tsx'
import { Sheet } from '../src/parts/sheet.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch); vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [] })
  Object.assign(HTMLDialogElement.prototype, { showModal(this: HTMLDialogElement) { this.open = true }, close(this: HTMLDialogElement) { this.open = false } })
})
let box: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { box = document.body.appendChild(document.createElement('div')); root = createRoot(box) })
afterEach(async () => { await act(async () => root.unmount()); box.remove() })
const wait = (ms: number) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)) })
const press = (id: string) => act(async () => { document.getElementById(id)!.click() })

type Shut = { open: boolean; onClose: () => void; children: ReactNode }
const SHEETS: Record<string, (of: Shut) => ReactNode> = {
  'the drawer': (of) => h(Drawer, { ...of, title: 'One', closeLabel: 'Close' }),
  'the sheet': (of) => h(Sheet, { ...of, title: 'One' }),
  'the desk sheet': (of) => h(DeskSheet, { ...of, title: 'One' }),
}
type Come = { open: boolean; onOpenChange: (open: boolean) => void }
const field = h('input', { id: 'field' })
const OPENS: Record<string, (of: Come) => ReactNode> = {
  'a dialog': (of) => h(Dialog, of, h(DialogContent, null, h(DialogTitle, null, 'Two'), field)),
  'a side sheet': (of) => h(Side, of, h(SheetContent, null, h(SheetTitle, null, 'Two'), field)),
  'a bottom sheet': (of) => h(BottomSheet, { ...of, title: 'Two', children: field }),
}
function App({ sheet, opens, stays }: { sheet: string; opens: string; stays?: boolean }) {
  const [open, setOpen] = useState(false), [found, setFound] = useState(false)
  return h('div', null, h('button', { id: 'open', onClick: () => setOpen(true) }),
    SHEETS[sheet]!({ open, onClose: () => setOpen(false), children: h('button', { id: 'find', onClick: () => { if (!stays) setOpen(false); setFound(true) } }) }),
    OPENS[opens]!({ open: found, onOpenChange: setFound }))
}

describe.each(Object.keys(SHEETS))('%s, shut by the press that opens', (sheet) => {
  it.each(Object.keys(OPENS))('%s: that stays, and the sheet is out of its way at once', async (opens) => {
    await act(async () => { root.render(h(App, { sheet, opens })) }); await press('open'); expect(document.querySelector('dialog')!.open).toBe(true)
    await press('find'); expect(document.querySelectorAll('dialog[open]')).toHaveLength(0)
    await wait(260); expect(document.getElementById('field')).not.toBeNull(); expect(document.getElementById('field')!.closest('dialog')).toBeNull()
  })
  it('what opens over a sheet that stays lives inside it', async () => {
    await act(async () => { root.render(h(App, { sheet, opens: 'a dialog', stays: true })) }); await press('open'); await press('find'); await wait(260)
    expect(document.querySelector('dialog')!.open).toBe(true); expect(document.getElementById('field')!.closest('dialog')).toBe(document.querySelector('dialog'))
  })
})
