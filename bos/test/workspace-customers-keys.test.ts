// @vitest-environment jsdom
// Fault 5: Customers page must never trigger React duplicate-key warnings, even when:
//  - a waiting inbox thread links to a binned customer row (so waits & ring collide on thread.id)
//  - a waiting customer has multiple open threads or a thread and another due reason
//  - a customer table has a custom field whose display name matches a built-in fact (e.g. "Note", "Channels")
//  - a customer has an order and a bill sharing an id, or call/remark/turn sharing an id, or duplicate phone numbers
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import Customers from '../workspace/src/customers/customers.tsx'
import { needToday } from '../workspace/src/customers/today.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
}
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  HTMLDialogElement.prototype.close ??= function () { this.open = false }
}

let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => {
  act(() => { root?.unmount() })
  host?.remove()
  root = null; host = null
})

function fixture(): Held {
  const now = Date.now(), day = 86_400_000, ago3d = now - 3 * day
  const base = bare({ name: 'Co', currency: 'GBP', zone: 'UTC' }, { id: 'ann', name: 'Ann', access: 'owner' })
  return {
    ...base,
    table: [{
      id: 'cust', name: 'Customers', one: 'customer', icon: 'Users', order: 1, by: 'ann', at: ago3d,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'phone', name: 'Phone', type: 'phone' },
        { id: 'email', name: 'Email', type: 'email' },
        { id: 'notes', name: 'Notes', type: 'long' },
        // A second custom field whose display name collides with built-in "Note" / "Channels" in About facts
        { id: 'extra_channels', name: 'Channels', type: 'text' },
      ],
      views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }],
    }],
    row: [
      {
        id: 'c-active', table: 'cust', order: 1, by: 'ann', at: ago3d, made: ago3d,
        values: { name: 'Ada Lovelace', phone: '+44 20 7946 0101 / +44 20 7946 0101', email: 'ada@example.test', notes: 'VIP', extra_channels: 'Direct' },
      },
      {
        // Binned customer row still referenced by an open thread that also has an unsigned paper -> waits & ring both emit id = 'th-1'
        id: 'c-binned', table: 'cust', order: 2, by: 'ann', at: ago3d, made: ago3d, bin: ago3d,
        values: { name: 'Old Record', phone: '+44 20 7946 0102', email: 'old@example.test' },
      },
    ],
    thread: [
      {
        id: 'th-1', wire: 'email', who: { name: 'Old Record', handle: 'old@example.test' },
        row: 'c-binned', state: 'open', since: ago3d, at: ago3d, made: ago3d, read: {},
        papers: { p1: { title: 'Quote #1', body: [], at: ago3d, by: 'ann' } },
      },
      {
        id: 'th-2', wire: 'email', who: { name: 'Ada Lovelace', handle: 'ada@example.test' },
        row: 'c-active', state: 'open', since: ago3d, at: ago3d, made: ago3d, read: {},
      },
      {
        id: 'th-3', wire: 'email', who: { name: 'Ada Lovelace', handle: 'ada@example.test' },
        row: 'c-active', state: 'open', since: ago3d + 1000, at: ago3d + 1000, made: ago3d + 1000, read: {},
      },
    ],
    turn: [
      { id: 'shared-1', thread: 'th-2', way: 'in', by: '', words: 'Hello there', at: ago3d },
    ],
    call: [
      { id: 'shared-1', to: 'c-active', name: 'Ada Lovelace', why: 'again', how: 'spoke', by: 'ann', at: ago3d + 60_000, words: 'Called back' },
    ],
    remark: [
      { id: 'shared-1', on: { of: 'row', id: 'c-active' }, by: 'ann', at: ago3d + 120_000, words: 'Follow up noted' },
    ],
    order: [
      {
        id: 'sale-1', number: 'ORD-1', who: 'Ada Lovelace', row: 'c-active', currency: 'GBP', day: '2026-06-01',
        state: 'over', lines: [{ id: 'l1', words: 'Chair', count: 1, price: 10000, tax: '' }], steps: [{ id: 's1', to: 'over', by: 'ann', at: ago3d }], by: 'ann', at: ago3d,
      },
    ],
    bill: [
      {
        id: 'sale-1', way: 'in', number: 'INV-1', who: 'Ada Lovelace', row: 'c-active', currency: 'GBP',
        sent: '2026-06-01', due: '2026-06-02', state: 'sent', tax: '', lines: [{ id: 'l1', words: 'Service', count: 1, price: 5000 }], by: 'ann', at: ago3d,
      },
    ],
  }
}

async function renderPath(box: Box, path: string[]) {
  setLocale('en')
  const warnings: string[] = []
  const origError = console.error, origWarn = console.warn
  console.error = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')) }
  console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')) }
  try {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    await act(async () => {
      root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, h(Customers, { path })))))
    })
  } finally {
    console.error = origError
    console.warn = origWarn
  }
  const dupKeys = warnings.filter((w) => /same key|unique "key"/i.test(w))
  act(() => { root?.unmount() }); host?.remove(); root = null; host = null
  return dupKeys
}

describe('Customers page React keys', () => {
  it('renders Customers list and Needs without duplicate keys when a waiting thread references a binned row', async () => {
    const held = fixture()
    const box = new Box(memorySource(held), held)
    const items = needToday(box, Date.now(), true, 'en')
    const ids = items.map((one) => `${one.why === 'waits' ? 'wait' : 'due'}:${one.id}`)
    expect(new Set(ids).size).toBe(ids.length)
    // th-1 must not appear twice (once in waits, once in ring)
    expect(items.filter((one) => one.id === 'th-1').length).toBe(1)
    expect(await renderPath(box, [])).toEqual([])
  })

  it('renders Customer detail page without duplicate keys across About facts, Said timeline, Owing/Deals, and Reach phones', async () => {
    const held = fixture()
    const box = new Box(memorySource(held), held)
    expect(await renderPath(box, ['c-active'])).toEqual([])
  })
})
