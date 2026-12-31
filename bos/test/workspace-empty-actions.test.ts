// @vitest-environment jsdom
import { createElement as h } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { BarContext } from '../workspace/src/base/bar.ts'
import { Do } from '../workspace/src/base/do.tsx'
import { Nothing } from '../workspace/src/base/nothing.tsx'

vi.mock('../workspace/src/base/art.tsx', () => ({ ClaySpot: () => null }))

it.each([false, true])('keeps a single action in the empty state until rows arrive (portal %s)', portal => {
  const host = document.createElement('div'), bar = document.createElement('div'), root = createRoot(host)
  const called = vi.fn(), head = portal ? bar : host
  const show = (label: string, empty = true, disabled = false, alternate = 'Export') => {
    const commands = h('div', { className: 'ws-head-do' },
      h(Do, { icon: null, label, onClick: called }),
      h(Do, { icon: null, label: alternate }))
    flushSync(() => root.render(h(BarContext.Provider, { value: portal ? { name: null, does: bar, low: true } : null },
      h('div', { className: 'ws-sheet' },
        portal ? createPortal(commands, bar) : h('header', { className: 'ws-head' }, commands),
        empty ? h(Nothing, { scene: 'payday', title: 'No invoices' }, h('button', { onClick: called, disabled }, label)) : h('p', null, 'Invoice 1')))))
  }
  try {
    for (const name of ['New invoice', 'Tạo hoá đơn']) {
      show(name)
      expect(head.querySelector('[data-in-empty]')?.textContent).toBe(name)
      expect(head.querySelectorAll('[data-in-empty]')).toHaveLength(1)
      host.querySelector<HTMLButtonElement>('.ws-nothing button')!.click()
      expect(called).toHaveBeenCalledOnce()
      called.mockClear()
      show(name, true, false, name)
      expect(head.querySelector('[data-in-empty]')).toBeNull()
      show(name, true, true)
      expect(head.querySelector('[data-in-empty]')).toBeNull()
      show(name)
      show(name, false)
      expect(head.querySelector('[data-in-empty]')).toBeNull()
      expect(host.querySelector('.ws-nothing')).toBeNull()
    }
  } finally {
    root.unmount()
  }
})
