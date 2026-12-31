// @vitest-environment jsdom
// A question asked from inside a drawer (bos/src/desk/screen/confirm.tsx). The screen saves the answer and closes the
// drawer in one go; the question must be gone with it. Before, an empty box stayed over the page until a reload. A
// refused answer keeps the question open with the reason.
import { createElement as h, useState } from 'react'
import { beforeEach, expect, it } from 'vitest'
import { $, $$, click, draw, ui, wait } from './desk-fixture.ts'

// A browser keeps a closing box until its animation ends. Inside a drawer that is gone the end never comes.
const running = { pending: true, playState: 'running', finished: new Promise(() => {}) }
beforeEach(() => { Object.defineProperty(window.HTMLElement.prototype, 'getAnimations', { configurable: true, value: () => [running] }) })

/** A drawer with one button that asks; the answer closes the drawer, as the screens do. */
function Screen({ save }: { save: () => Promise<void> }) {
  const [open, setOpen] = useState(true)
  const [asking, setAsking] = useState(false)
  return h('div', null,
    open ? h(ui.Drawer, { open: true, onClose: () => setOpen(false), title: 'Có phải cùng một sản phẩm?', closeLabel: 'Đóng', children: h(ui.Button, { onClick: () => setAsking(true) }, 'Duyệt') }) : null,
    h(ui.ConfirmDialog, { open: asking, onOpenChange: setAsking, title: 'Duyệt khớp mã?', confirmLabel: 'Duyệt khớp mã', onConfirm: async () => { await save(); setOpen(false) } }))
}
const boxes = () => $$('[data-slot="dialog-content"], [data-slot="dialog-overlay"]').length
const button = (name: string) => {
  const b = $$('button').find((x) => x.textContent === name)
  if (!b) throw new Error(`no button "${name}"`)
  return b
}

it('the answer that closes the drawer takes the question away too', async () => {
  await draw(h(Screen, { save: async () => {} }))
  await click(button('Duyệt'))
  expect(boxes()).toBe(2)
  await click(button('Duyệt khớp mã')); await wait(50)
  expect(boxes()).toBe(0)
  expect($$('dialog[open]')).toEqual([])
})

it('a refused answer stays, with the reason', async () => {
  await draw(h(Screen, { save: async () => { throw new Error('Mã này đã khớp rồi') } }))
  await click(button('Duyệt'))
  await click(button('Duyệt khớp mã')); await wait(50)
  expect(boxes()).toBe(2)
  expect($('[role="alert"]').textContent).toBe('Mã này đã khớp rồi')
})
